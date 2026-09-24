from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import MessageAgriBot
from app.schemas import AgriBotChatRequest, AgriBotRepondreRequest
from app.services.agribot_contexte import recuperer_contexte_parcelle
from app.services.agribot_intent import detecter_intention
from app.services.agribot_postcontrole import nettoyer_markdown, retirer_phrases_suspectes, verifier_chiffres
from app.services.agribot_prompt import construire_prompt_systeme
from app.services.embeddings import EmbeddingError, EmbeddingIndisponibleError, generer_embedding
from app.services.mistral_chat import ChatError, ChatIndisponibleError, generer_reponse_chat
from app.services.rag import rechercher_references_pertinentes, rechercher_savoirs_pertinents

router = APIRouter(prefix="/api/agribot", tags=["agribot"])

# Seuil de confiance "forte" (distinct de rag.py::SEUIL_SIMILARITE, plus permissif à
# 0.75) — au-delà, on considère qu'une source couvre vraiment le point précis demandé,
# pas juste le sujet général. Valeur provisoire à affiner avec la calibration réelle
# (voir scripts/calibrer_seuil_rag.py) ; documentée séparément de SEUIL_SIMILARITE car
# les deux répondent à des questions différentes ("inclure ce fragment ?" vs "cette
# réponse est-elle fiable à 100% ?").
SEUIL_CONFIANCE_FORTE = 0.85

MESSAGE_HORS_SUJET = {
    "fr": "Je suis AgriBot, je réponds seulement aux questions agricoles (sol, cultures, fertilisation, irrigation...).",
    "wo": "Maa ngi tontu rekk ci mbiri mbay (suuf, mbay, ndox...).",
}


def _formater_references(refs: list[dict]) -> str | None:
    if not refs:
        return None
    blocs = [f"[SCIENTIFIQUE] source={r['organisme'] or r['document_source']}\n{r['contenu']}" for r in refs]
    return "\n\n".join(blocs)


def _formater_savoirs(savoirs: list[dict]) -> str | None:
    if not savoirs:
        return None
    blocs = []
    for s in savoirs:
        validation = f"{s['score_votes']} votes communauté" if s["score_votes"] else "pas encore validé par la communauté"
        blocs.append(
            f"[SAVOIR_LOCAL] statut={validation}\n"
            f"{s['culture'] or '?'} / {s['probleme'] or '?'} : {s['pratique'] or '?'} → {s['resultat'] or '?'}"
        )
    return "\n\n".join(blocs)


@router.get("/contexte")
async def get_contexte_rag(
    q: str = Query(..., min_length=1, description="Question posée à AgriBot"),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Retourne les fragments les plus pertinents des 2 corpus RAG (savoirs endogènes
    + références institutionnelles FAO/ISRA/DAPSA) pour une question donnée. Le
    frontend (AIChatPage.tsx) appelle cet endpoint AVANT chaque appel Gemini et injecte
    le résultat dans le system prompt — remplace la string REFERENCES_METHODOLOGIQUES
    codée en dur et l'absence totale de savoirs endogènes dans AgriBot (méthodologie
    section 9/11, écart documenté). Ne calcule qu'un seul embedding pour la question,
    partagé entre les deux recherches (voir services/rag.py)."""

    try:
        embedding_question = await generer_embedding(q, task_type="RETRIEVAL_QUERY")
    except EmbeddingIndisponibleError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except EmbeddingError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    savoirs = await rechercher_savoirs_pertinents(db, embedding_question)
    references = await rechercher_references_pertinentes(db, embedding_question)

    return {
        "question": q,
        "savoirs_endogenes": savoirs,
        "references_institutionnelles": references,
    }


@router.post("/chat")
async def post_chat(payload: AgriBotChatRequest) -> dict:
    """Proxy serveur vers Mistral Chat Completions (voir services/mistral_chat.py) —
    remplace les appels directs api.mistral.ai depuis AIChatPage.tsx et
    KnowledgePage.tsx qui exposaient MISTRAL_API_KEY dans le bundle JS public
    (VITE_MISTRAL_API_KEY, lisible par quiconque ouvre l'onglet Réseau du
    navigateur). Le frontend garde la responsabilité de construire les messages
    (system prompt, contexte RAG, résumé diagnostic) — cet endpoint ne fait que
    transmettre la clé server-side."""

    try:
        reponse = await generer_reponse_chat(
            [m.model_dump() for m in payload.messages],
            json_object=payload.json_object,
        )
    except ChatIndisponibleError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ChatError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    return {"reponse": reponse}


@router.post("/repondre")
async def post_repondre(payload: AgriBotRepondreRequest, db: AsyncSession = Depends(get_db)) -> dict:
    """Endpoint orchestré (refonte 2026-09-24) — classification d'intention, contexte
    étiqueté par niveau de connaissance (parcelle/scientifique/savoir local), garde-fou
    anti-hallucination sur les chiffres, historique court persisté. Remplace la
    construction du prompt côté frontend (AIChatPage.tsx) — voir le plan
    playful-wibbling-falcon.md pour le détail des écarts assumés par rapport à
    l'architecture originale proposée."""

    intention = detecter_intention(payload.question)

    if intention == "hors_sujet":
        return {
            "reponse": MESSAGE_HORS_SUJET[payload.langue],
            "sources": [],
            "intention": intention,
            "fiabilite": None,
        }

    blocs: list[str] = []
    a_contexte_parcelle = False

    if intention == "parcelle" and payload.resume_session:
        blocs.append(f"[DONNÉES_PARCELLE] (analysée dans cette session)\n{payload.resume_session}")
        a_contexte_parcelle = True
    elif intention == "parcelle" and payload.user_id:
        contexte_parcelle = await recuperer_contexte_parcelle(db, payload.user_id)
        if contexte_parcelle:
            blocs.append(contexte_parcelle)
            a_contexte_parcelle = True

    references: list[dict] = []
    savoirs: list[dict] = []
    try:
        embedding_question = await generer_embedding(payload.question, task_type="RETRIEVAL_QUERY")
        references = await rechercher_references_pertinentes(db, embedding_question)
        if intention == "savoir_local":
            savoirs = await rechercher_savoirs_pertinents(db, embedding_question)
    except (EmbeddingIndisponibleError, EmbeddingError):
        pass  # RAG indisponible -> on répond avec ce qu'on a déjà (parcelle éventuelle), jamais une 500

    blocs.append(_formater_references(references))
    blocs.append(_formater_savoirs(savoirs))

    contexte_complet = "\n\n".join(b for b in blocs if b)
    if not contexte_complet and intention != "parcelle":
        message = (
            "Je n'ai pas d'information fiable sur ce point. Rapprochez-vous d'un technicien agricole."
            if payload.langue == "fr"
            else "Amuma xibaar bu wóor ci loolu. Laajal ab tekinisiye mbay."
        )
        return {"reponse": message, "sources": [], "intention": intention, "fiabilite": "faible"}

    system_prompt = construire_prompt_systeme(payload.langue, blocs)
    messages = [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": payload.question},
    ]

    try:
        reponse = await generer_reponse_chat(messages)
    except ChatIndisponibleError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ChatError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    # Garde-fou anti-hallucination : une seule tentative de régénération, jamais
    # d'échec dur pour l'utilisateur (voir agribot_postcontrole.py). La consigne précise
    # "ne fais AUCUNE référence à cette correction" évite un artefact réel observé en
    # test : sans elle, le modèle ouvrait sa réponse par "Vous avez raison, je me suis
    # écarté du contexte" — une phrase qui n'a aucun sens pour l'utilisateur final, qui
    # ne voit jamais le message de correction intermédiaire.
    if verifier_chiffres(reponse, contexte_complet):
        messages.append({"role": "assistant", "content": reponse})
        messages.append({
            "role": "user",
            "content": "Certains chiffres de ta réponse précédente ne semblent pas venir du contexte fourni. Écris une NOUVELLE réponse complète et autonome, sans faire référence à cette correction ni à la réponse précédente, en ne citant que des chiffres présents dans le CONTEXTE ci-dessus.",
        })
        try:
            reponse_corrigee = await generer_reponse_chat(messages)
            if verifier_chiffres(reponse_corrigee, contexte_complet):
                # Encore des chiffres suspects après la régénération : repli sûr, on
                # retire les phrases contenant un chiffre absent du contexte plutôt que
                # de renvoyer une réponse potentiellement encore fausse (voir
                # agribot_postcontrole.py::retirer_phrases_suspectes).
                reponse = retirer_phrases_suspectes(reponse_corrigee, contexte_complet)
            else:
                reponse = reponse_corrigee
        except (ChatIndisponibleError, ChatError):
            pass  # on garde la première réponse plutôt que d'échouer

    reponse = nettoyer_markdown(reponse)

    sources = [
        {"source": r["organisme"] or r["document_source"], "niveau": "scientifique"} for r in references
    ] + [
        {"source": f"savoir local ({s['score_votes']} votes)", "niveau": "savoir_local"} for s in savoirs
    ]
    if a_contexte_parcelle:
        fiabilite = "elevee"
    elif references or savoirs:
        fiabilite = "moyenne"
    else:
        fiabilite = "faible"

    # Correction 2026-09-24 (revue) : le prompt (règle 1b) autorise un conseil général
    # non issu du CONTEXTE seulement s'il est explicitement préfixé "Conseil général
    # non sourcé :" — détecté ici pour forcer la fiabilité à "faible" quoi qu'il arrive.
    # Mais vérifié en test que le modèle (ministral-8b-latest) ne suit pas cette
    # consigne de façon fiable (cas réel du Striga : réponse générale donnée sans le
    # préfixe demandé). Filet déterministe en plus de la consigne de prompt, sur le
    # même principe que nettoyer_markdown : si la meilleure similarité RAG retenue est
    # sous SEUIL_CONFIANCE_FORTE, le contexte "couvre" la question au sens large
    # (SEUIL_SIMILARITE) mais pas forcément le point précis demandé — on force la
    # fiabilité à "faible" et on ajoute nous-mêmes l'avertissement si le modèle ne l'a
    # pas déjà fait, plutôt que de compter uniquement sur son obéissance au prompt.
    if "conseil général non sourcé" in reponse.lower():
        fiabilite = "faible"
    elif intention != "parcelle":
        meilleure_similarite = max([r["similarite"] for r in references] + [s["similarite"] for s in savoirs], default=0.0)
        if 0 < meilleure_similarite < SEUIL_CONFIANCE_FORTE:
            fiabilite = "faible"
            reponse += "\n\n(Réponse basée sur des sources proches du sujet mais qui ne couvrent pas exactement ce point précis — à vérifier auprès d'un technicien agricole.)"

    if payload.user_id:
        db.add_all([
            MessageAgriBot(user_id=payload.user_id, role="user", contenu=payload.question),
            MessageAgriBot(
                user_id=payload.user_id, role="assistant", contenu=reponse,
                intention=intention, sources={"sources": sources},
            ),
        ])
        await db.commit()

    return {"reponse": reponse, "sources": sources, "intention": intention, "fiabilite": fiabilite}
