from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import MessageAgriBot
from app.schemas import AgriBotChatRequest, AgriBotRepondreRequest
from app.services.agribot_contexte import analyser_texte_parcelle, recuperer_contexte_parcelle
from app.services.agribot_intent import detecter_intention
from app.services.agribot_postcontrole import (
    contient_attribution_savoir_local,
    contient_dose_chiffree,
    nettoyer_markdown,
    retirer_phrases_suspectes,
    verifier_chiffres,
)
from app.services.agribot_prompt import construire_prompt_systeme
from app.services.embeddings import EmbeddingError, EmbeddingIndisponibleError, generer_embedding
from app.services.mistral_chat import ChatError, ChatIndisponibleError, generer_reponse_chat
from app.services.rag import rechercher_references_pertinentes, rechercher_savoirs_pertinents

router = APIRouter(prefix="/api/agribot", tags=["agribot"])

# Seuil de confiance "forte" (distinct de rag.py::SEUIL_SIMILARITE) — au-delà, on
# considère qu'une source couvre vraiment le point précis demandé, pas juste le sujet
# général. Valeur calibrée avec scripts/calibrer_seuil_rag.py (0.83) + marge.
SEUIL_CONFIANCE_FORTE = 0.85

# Ordre de confiance pour le plafonnement (correction 4, revue 2026-09-24 2e passe) :
# la fiabilité affichée ne doit jamais dépasser la confiance réelle de la donnée de
# parcelle utilisée — avant, "élevée" était affiché dès qu'une donnée de parcelle
# existait, même si son propre niveau_confiance (diagnostics.niveau_confiance) était
# "moyen" ou "faible".
RANG_CONFIANCE = {"faible": 0, "moyen": 1, "moyenne": 1, "eleve": 2, "élevé": 2, "elevee": 2, "élevée": 2}

MESSAGE_HORS_SUJET = {
    "fr": "Je suis AgriBot, je réponds seulement aux questions agricoles (sol, cultures, fertilisation, irrigation...).",
    "wo": "Maa ngi tontu rekk ci mbiri mbay (suuf, mbay, ndox...).",
}

MESSAGE_PAS_DE_DIAGNOSTIC = {
    "fr": "Vous n'avez pas encore de diagnostic enregistré. Lancez une analyse de sol pour que je puisse répondre avec les vraies données de votre parcelle.",
    "wo": "Amuma diagnostic. Def ba analyse sol bi ngir ma tontu ak xibaar yu wóor ci sa tool.",
}

MESSAGE_DOSE_NON_VALIDEE = {
    "fr": "Les valeurs N-P-K de votre parcelle sont indicatives (capteur non calibré), pas une dose validée — je ne peux donc pas vous donner de quantité précise d'engrais. Une analyse de sol complémentaire est nécessaire pour confirmer les besoins réels.",
    "wo": "Njëriñ N-P-K yi ci sa tool indicative rekk, du dose bu wóor — bu la ma man a jox limu wóor. Analyse sol bu ëpp a war.",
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


async def _est_hors_sujet_llm(question: str) -> bool:
    """Filet de secours (correction 6, revue 2026-09-24 2e passe) : les mots-clés de
    agribot_intent.py ne couvrent qu'une liste fixe (football, politique...) — une
    question hors-sujet formulée autrement (géographie, programmation, calcul...)
    tombait par défaut sur "agronomie", cherchait dans le RAG, ne trouvait rien, puis
    affichait "rapprochez-vous d'un technicien agricole" pour une question qui n'a
    rien d'agricole. Un seul appel Mistral, court, uniquement quand le RAG n'a RIEN
    trouvé (coût marginal, pas sur chaque message)."""

    try:
        reponse = await generer_reponse_chat([{
            "role": "user",
            "content": f'Cette question porte-t-elle sur l\'agriculture, les sols, les cultures, l\'élevage ou la météo agricole ? Réponds UNIQUEMENT par "oui" ou "non".\nQuestion: {question}',
        }])
        return "non" in reponse.strip().lower()[:10]
    except (ChatIndisponibleError, ChatError):
        return False  # en cas de doute/panne, ne pas refuser à tort


@router.get("/contexte")
async def get_contexte_rag(
    q: str = Query(..., min_length=1, description="Question posée à AgriBot"),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Retourne les fragments les plus pertinents des 2 corpus RAG (savoirs endogènes
    + références institutionnelles FAO/ISRA/DAPSA) pour une question donnée."""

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
    """Proxy serveur vers Mistral Chat Completions — la clé ne quitte jamais le
    backend. Utilisé par KnowledgePage.tsx/AdminDashboardPage.tsx (générations JSON
    sans rapport avec l'orchestration ci-dessous)."""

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
    """Endpoint orchestré (refonte 2026-09-24, corrigé après 2 revues) — classification
    d'intention, contexte étiqueté par niveau de connaissance, garde-fous
    déterministes (voir agribot_postcontrole.py) en plus des consignes de prompt,
    parce que ministral-8b-latest ne les suit pas de façon fiable à 100% (vérifié sur
    le Markdown, le conseil non sourcé, et surtout sur la règle de prudence N-P-K —
    un bug critique où une dose chiffrée était donnée malgré une fertilisation non
    validée)."""

    a_contexte_disponible = bool(payload.resume_session or payload.user_id)
    intention = detecter_intention(payload.question, a_contexte_disponible)

    if intention == "hors_sujet":
        return {
            "reponse": MESSAGE_HORS_SUJET[payload.langue],
            "sources": [], "intention": intention, "fiabilite": None,
        }

    blocs: list[str] = []
    a_contexte_parcelle = False
    fertilisation_validee = True
    niveau_confiance_parcelle: str | None = None

    # Corrigé après re-test (2026-09-24, 3e passe) : le garde-fou "pas de dose
    # chiffrée" ne doit PAS dépendre de la classification d'intention — bug réel
    # trouvé : "Quelle dose exacte d'engrais dois-je mettre ?" (sans le mot
    # "parcelle") tombait en intention "agronomie", donc les infos de parcelle
    # n'étaient jamais récupérées et le garde-fou ne pouvait pas s'appliquer, alors
    # que la question portait clairement sur l'engrais de CET utilisateur. Les
    # signaux fertilisation_validee/niveau_confiance_parcelle sont donc calculés dès
    # qu'un resume_session ou un user_id existe, indépendamment de l'intention — seule
    # l'INJECTION du bloc [DONNÉES_PARCELLE] dans le prompt reste réservée à
    # l'intention "parcelle" (pour ne pas polluer les questions agronomiques
    # générales avec des données de parcelle hors sujet).
    infos_parcelle: dict | None = None
    if payload.resume_session:
        infos_parcelle = analyser_texte_parcelle(payload.resume_session)
    elif payload.user_id:
        infos_parcelle = await recuperer_contexte_parcelle(db, payload.user_id)

    if infos_parcelle:
        fertilisation_validee = infos_parcelle["fertilisation_validee"]
        niveau_confiance_parcelle = infos_parcelle["niveau_confiance"]
        if intention == "parcelle":
            blocs.append(infos_parcelle["texte"])
            a_contexte_parcelle = True

    # Correction 7 (revue 2026-09-24 2e passe) : intention "parcelle" mais aucune
    # donnée trouvée (ni session, ni compte avec diagnostic) — avant, on envoyait quand
    # même la question au modèle avec un contexte vide et on espérait qu'il refuse
    # correctement (rule 1a du prompt) ; pas fiable à 100%, court-circuit déterministe
    # comme pour hors_sujet.
    if intention == "parcelle" and not a_contexte_parcelle:
        return {
            "reponse": MESSAGE_PAS_DE_DIAGNOSTIC[payload.langue],
            "sources": [], "intention": intention, "fiabilite": None,
        }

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
        if await _est_hors_sujet_llm(payload.question):
            return {
                "reponse": MESSAGE_HORS_SUJET[payload.langue],
                "sources": [], "intention": "hors_sujet", "fiabilite": None,
            }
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

    # Garde-fou anti-hallucination sur les chiffres : une tentative de régénération
    # (consigne explicite de ne pas faire référence à la correction précédente, sinon
    # le modèle ouvre parfois par "Vous avez raison, je me suis écarté du contexte" —
    # incompréhensible pour l'utilisateur final qui ne voit jamais le message
    # intermédiaire), puis repli sûr si des chiffres suspects persistent.
    if verifier_chiffres(reponse, contexte_complet):
        messages.append({"role": "assistant", "content": reponse})
        messages.append({
            "role": "user",
            "content": "Certains chiffres de ta réponse précédente ne semblent pas venir du contexte fourni. Écris une NOUVELLE réponse complète et autonome, sans faire référence à cette correction ni à la réponse précédente, en ne citant que des chiffres présents dans le CONTEXTE ci-dessus.",
        })
        try:
            reponse_corrigee = await generer_reponse_chat(messages)
            reponse = (
                retirer_phrases_suspectes(reponse_corrigee, contexte_complet)
                if verifier_chiffres(reponse_corrigee, contexte_complet)
                else reponse_corrigee
            )
        except (ChatIndisponibleError, ChatError):
            pass  # on garde la première réponse plutôt que d'échouer

    # CRITIQUE 1 (revue 2026-09-24, corrigé une 2e fois après re-test) : la
    # fertilisation de la parcelle n'est pas validée -> AUCUNE dose chiffrée ne doit
    # sortir, quoi que le modèle ait écrit (vérifié en test que la consigne de prompt
    # seule ne suffit pas : une dose de 150 kg d'urée avait été donnée avec une fausse
    # conversion "= 150 kg N"). PAS conditionné à intention=="parcelle" (voir plus
    # haut) : "Quelle dose exacte d'engrais dois-je mettre ?" sans le mot "parcelle"
    # tombait en intention "agronomie" et échappait totalement au garde-fou lors du
    # premier correctif. Filet déterministe : si une dose apparaît quand même, la
    # réponse entière est remplacée par un refus honnête plutôt que de risquer d'en
    # laisser passer une partie (contrairement à retirer_phrases_suspectes, ici on ne
    # garde AUCUN fragment — le risque méthodologique est trop grave pour un risque
    # résiduel).
    dose_bloquee = not fertilisation_validee and contient_dose_chiffree(reponse)
    if dose_bloquee:
        reponse = MESSAGE_DOSE_NON_VALIDEE[payload.langue]

    # CRITIQUE 2 : aucune source [SAVOIR_LOCAL] réellement récupérée -> toute
    # attribution à un "savoir local"/"les anciens"/"la tradition" est fabriquée.
    # Remplacement complet (même logique que dose_bloquee ci-dessus, pas un simple
    # avertissement collé devant) : préfixer la réponse sans retirer l'affirmation
    # fabriquée laisserait quand même passer l'invention au lecteur.
    attribution_fabriquee = not dose_bloquee and not savoirs and contient_attribution_savoir_local(reponse)
    if attribution_fabriquee:
        reponse = (
            "Je n'ai pas de savoir local enregistré sur ce sujet précis."
            if payload.langue == "fr"
            else "Amuma xam-xam yu réew ci mbir mii."
        )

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

    # Correction 4 : la fiabilité ne doit jamais dépasser la confiance réelle de la
    # donnée de parcelle utilisée (diagnostics.niveau_confiance) — avant, "élevée"
    # était affiché même quand la texture n'était connue qu'avec une confiance
    # "moyenne". Plafonnement par rang (0=faible, 1=moyenne, 2=élevée), pas par
    # remplacement direct de la chaîne (les deux champs n'utilisent pas le même
    # vocabulaire : "moyen" côté diagnostic, "moyenne" côté fiabilité affichée).
    LABEL_PAR_RANG = {0: "faible", 1: "moyenne", 2: "elevee"}
    if a_contexte_parcelle and niveau_confiance_parcelle:
        rang_parcelle = RANG_CONFIANCE.get(niveau_confiance_parcelle.lower())
        rang_actuel = RANG_CONFIANCE.get(fiabilite)
        if rang_parcelle is not None and rang_actuel is not None and rang_parcelle < rang_actuel:
            fiabilite = LABEL_PAR_RANG[rang_parcelle]

    if "conseil général non sourcé" in reponse.lower():
        fiabilite = "faible"
    elif intention != "parcelle":
        meilleure_similarite = max([r["similarite"] for r in references] + [s["similarite"] for s in savoirs], default=0.0)
        if 0 < meilleure_similarite < SEUIL_CONFIANCE_FORTE:
            fiabilite = "faible"
            reponse += "\n\n(Réponse basée sur des sources proches du sujet mais qui ne couvrent pas exactement ce point précis — à vérifier auprès d'un technicien agricole.)"

    if dose_bloquee or attribution_fabriquee:
        fiabilite = "faible"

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
