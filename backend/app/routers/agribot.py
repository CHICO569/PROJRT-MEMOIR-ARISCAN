import re
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import delete, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import Conversation, MessageAgriBot
from app.schemas import AgriBotChatRequest, AgriBotRepondreRequest
from app.services.agribot_contexte import analyser_texte_parcelle, recuperer_contexte_parcelle
from app.services.agribot_conversation import charger_ou_creer_conversation
from app.services.agribot_intent import detecter_intention
from app.services.agribot_postcontrole import (
    contient_attribution_savoir_local,
    contient_dose_chiffree,
    contient_rendement_chiffre,
    contient_repetition_suspecte,
    nettoyer_markdown,
    retirer_phrases_suspectes,
    retirer_semis_pluvial_incoherent,
    verifier_chiffres,
)
from app.services.agribot_cartes import (
    CLOTURE_CARTES,
    INTRO_CARTES,
    extraire_cartes_varietes,
    question_sur_varietes,
)
from app.config import settings
from app.services.agribot_prompt import PREFIXE_CONSEIL_GENERAL, construire_prompt_systeme
from app.services.agribot_videos import rechercher_videos_pertinentes
from app.services.embeddings import EmbeddingError, EmbeddingIndisponibleError, generer_embedding
from app.services.mistral_chat import ChatError, ChatIndisponibleError, generer_reponse_chat
from app.services.rag import (
    rechercher_references_par_mots_cles,
    rechercher_references_pertinentes,
    rechercher_savoirs_pertinents,
)

router = APIRouter(prefix="/api/agribot", tags=["agribot"])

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

MESSAGE_DOSE_SANS_SOURCE = {
    "fr": f"{PREFIXE_CONSEIL_GENERAL} une dose précise d'engrais ou de pesticide dépend du sol, de la culture et des conditions locales — je ne peux pas donner de quantité chiffrée sans données réelles. Faites une analyse de sol ou consultez un technicien agricole pour une dose adaptée.",
    "wo": "Dose bu wóor war na xam-xam ci suuf gi ak jëf yi — mënuma jox limu wóor lu ne baax. Def ab analyse sol walla laajal ab tekinisiye mbay.",
}

MESSAGE_DATE_SEMIS = (
    "Pour la date de semis exacte, consultez le calendrier de votre itinéraire technique "
    "AgriScan+ ou un agent ISRA/DRDR."
)

MESSAGE_RENDEMENT_NON_FIABLE = {
    "fr": f"{PREFIXE_CONSEIL_GENERAL} le rendement dépend de trop de facteurs (variété, saison, pratiques) pour être chiffré sans données réelles. Rapprochez-vous d'un technicien agricole ou consultez les statistiques DAPSA de votre région pour un ordre de grandeur fiable.",
    "wo": "Rendement bi war na ay xalaat yu bare (rawaan, jamono, jëf) ngir man a jox limu wóor. Laajal ab tekinisiye mbay.",
}


def _libelle_source(r: dict) -> str:
    """4e revue (2026-09-25) : le corpus institutionnel couvre des documents hors
    Sénégal (RECA Niger, ICRISAT Afrique, CIRAD Afrique de l'Ouest...) — la source
    affichée précise la zone dans ce cas (ex. "RECA Niger (Niger (Sahel))"), pour ne
    pas laisser croire qu'une pratique validée ailleurs s'applique telle quelle au
    bassin arachidier."""

    base = r["organisme"] or r["document_source"]
    zone = r.get("zone")
    if zone and zone.strip().lower() not in ("sénégal", "senegal"):
        return f"{base} ({zone})"
    return base


def _avertissement_zone(r: dict) -> str:
    zone = (r.get("zone") or "").strip().lower()
    if zone and zone not in ("sénégal", "senegal") and "afrique de l'ouest" not in zone:
        return " ATTENTION=source hors Sénégal, ses dates, calendriers, variétés et doses ne s'appliquent pas tels quels au Sénégal"
    return ""


def _formater_references(refs: list[dict]) -> str | None:
    if not refs:
        return None
    blocs = [f"[SCIENTIFIQUE] source={_libelle_source(r)}{_avertissement_zone(r)}\n{r['contenu']}" for r in refs]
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
            "sources": [], "intention": intention, "fiabilite": None, "videos": [],
            "conversation_id": str(payload.conversation_id) if payload.conversation_id else None,
        }

    blocs: list[str] = []
    a_contexte_parcelle = False
    fertilisation_validee = True
    niveau_confiance_parcelle: str | None = None

    # fertilisation_validee/niveau_confiance_parcelle sont calculés dès qu'un
    # resume_session ou un user_id existe, indépendamment de l'intention détectée —
    # le garde-fou "pas de dose chiffrée" en a besoin quelle que soit l'intention (voir
    # plus bas). Seule l'INJECTION du bloc [DONNÉES_PARCELLE] dans le prompt reste
    # réservée à l'intention "parcelle", pour ne pas polluer les questions générales.
    infos_parcelle: dict | None = None
    if payload.resume_session:
        infos_parcelle = analyser_texte_parcelle(payload.resume_session)
    elif payload.user_id:
        infos_parcelle = await recuperer_contexte_parcelle(db, payload.user_id, payload.parcelle_id)

    if infos_parcelle:
        fertilisation_validee = infos_parcelle["fertilisation_validee"]
        niveau_confiance_parcelle = infos_parcelle["niveau_confiance"]
        if intention == "parcelle":
            blocs.append(infos_parcelle["texte"])
            a_contexte_parcelle = True

    # Revue 2026-09-24 (4e passe) : intention "parcelle" mais aucune donnée trouvée —
    # avant, court-circuit immédiat sur un message "lancez un diagnostic" SANS conseil
    # utile. Changé : on garde l'invitation à faire un diagnostic (pas de mensonge sur
    # l'existence d'une parcelle), mais on continue quand même vers un conseil général
    # sur la question sous-jacente plutôt que de laisser l'utilisateur sans rien.
    pas_de_diagnostic = intention == "parcelle" and not a_contexte_parcelle

    references: list[dict] = []
    savoirs: list[dict] = []
    try:
        embedding_question = await generer_embedding(payload.question, task_type="RETRIEVAL_QUERY")
        references = await rechercher_references_pertinentes(db, embedding_question)
        if intention == "savoir_local":
            savoirs = await rechercher_savoirs_pertinents(db, embedding_question)
    except (EmbeddingIndisponibleError, EmbeddingError):
        # Repli lexical PostgreSQL quand l'API d'embeddings est indisponible (ex: quota Mistral)
        references = await rechercher_references_par_mots_cles(db, payload.question)
        if not references and not a_contexte_parcelle and not settings.groq_api_key:
            raise HTTPException(status_code=503, detail="Service momentanément indisponible, réessayez.")

    blocs.append(_formater_references(references))
    blocs.append(_formater_savoirs(savoirs))

    contexte_complet = "\n\n".join(b for b in blocs if b)

    # Changement de principe (revue 2026-09-24, 4e passe) : AgriBot refusait par défaut
    # ("je n'ai pas d'information fiable") dès que rien n'était trouvé — constaté que
    # ça rend le bot inutile sur de vraies questions agricoles (Striga, niébé sur sol
    # dior...) juste parce que le corpus RAG ne les couvre pas. Il répond maintenant
    # TOUJOURS en mode "conseil général" (niveau 4 du prompt, voir agribot_prompt.py),
    # sauf si la question n'est en fait pas du tout agricole (seul vrai refus qui reste).
    mode_conseil_general = not contexte_complet
    if mode_conseil_general and intention != "parcelle" and await _est_hors_sujet_llm(payload.question):
        return {
            "reponse": MESSAGE_HORS_SUJET[payload.langue],
            "sources": [], "intention": "hors_sujet", "fiabilite": None, "videos": [],
            "conversation_id": str(payload.conversation_id) if payload.conversation_id else None,
        }

    # Mémoire multi-tours (2026-10-01) : bug réel confirmé en lisant ce fichier —
    # messages_agribot était écrit mais jamais relu nulle part, donc AgriBot ne se
    # souvenait de rien d'un message à l'autre dans une même discussion ("et pour le
    # piment ?" repartait de zéro). Seulement pour un utilisateur connecté
    # (payload.user_id) : pas de persistance en Mode Démo, donc pas de conversation à
    # charger non plus — cohérent avec la persistance messages_agribot déjà existante.
    conversation_id = None
    historique: list[dict] = []
    if payload.user_id:
        conversation_id, historique = await charger_ou_creer_conversation(
            db, payload.user_id, payload.conversation_id, payload.question
        )

    system_prompt = construire_prompt_systeme(payload.langue, blocs)
    messages = [
        {"role": "system", "content": system_prompt},
        *historique,
        {"role": "user", "content": payload.question},
    ]

    try:
        reponse = await generer_reponse_chat(messages)
    except ChatIndisponibleError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ChatError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    # Bug réel trouvé en testant une question en wolof (4e revue, re-test 2026-09-25) :
    # le modèle est parti en boucle sur un seul mot répété des dizaines de fois. Une
    # seule tentative de régénération (fraîche, pas une correction comme le garde-fou
    # chiffres ci-dessous — la dégénérescence n'a rien à corriger dans le contenu, juste
    # à re-tirer), puis repli honnête si le problème persiste (pas de garbage renvoyé à
    # l'utilisateur, jamais).
    reponse_degeneree = False
    if contient_repetition_suspecte(reponse):
        try:
            messages_courts = [
                *messages,
                {
                    "role": "user",
                    "content": "Réponds de façon très courte et claire en 3 phrases maximum sans répéter les mêmes mots.",
                },
            ]
            reponse_reessai = await generer_reponse_chat(messages_courts)
            if contient_repetition_suspecte(reponse_reessai):
                reponse_degeneree = True
                reponse = (
                    "Je n'arrive pas à formuler une réponse claire à cette question pour le moment — "
                    "réessayez en français, ou reposez la question autrement."
                    if payload.langue == "wo"
                    else "Je n'arrive pas à formuler une réponse claire à cette question pour le moment — reposez-la autrement."
                )
            else:
                reponse = reponse_reessai
        except (ChatIndisponibleError, ChatError):
            pass  # on garde la première réponse (dégénérée) plutôt que d'échouer

    # Garde-fou anti-hallucination sur les chiffres : une tentative de régénération
    # (consigne explicite de ne pas faire référence à la correction précédente, sinon
    # le modèle ouvre parfois par "Vous avez raison, je me suis écarté du contexte" —
    # incompréhensible pour l'utilisateur final qui ne voit jamais le message
    # intermédiaire), puis repli sûr si des chiffres suspects persistent. Sauté en mode
    # conseil général (revue 2026-09-24, 4e passe) : par définition contexte_complet
    # est vide dans ce mode, donc TOUT nombre de bon sens ("dans 3 mois", "tous les 2
    # ans"...) serait signalé à tort — les vrais risques (doses, rendements) ont leurs
    # propres garde-fous dédiés juste en dessous, spécifiques à ce mode.
    if not mode_conseil_general and verifier_chiffres(reponse, contexte_complet):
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
    # Bug réel trouvé en re-testant le mode conseil général (4e passe) : ce garde-fou
    # ne se déclenchait que si `not fertilisation_validee`, qui vaut False PAR DÉFAUT
    # quand il n'y a AUCUNE parcelle du tout (pas de user_id, pas de resume_session) —
    # donc une question purement générale ("quelle dose d'urée pour le mil ?", sans
    # aucun compte) échappait totalement au garde-fou : une dose "174 à 324 kg
    # d'urée/ha" est sortie sans aucune source pour la justifier. La règle du mode
    # conseil général est plus large que celle de la parcelle non validée : AUCUNE
    # dose chiffrée n'est jamais acceptable sans source réelle, avec ou sans parcelle.
    dose_bloquee = contient_dose_chiffree(reponse) and (not fertilisation_validee or mode_conseil_general)
    if dose_bloquee:
        reponse = MESSAGE_DOSE_NON_VALIDEE[payload.langue] if a_contexte_parcelle else MESSAGE_DOSE_SANS_SOURCE[payload.langue]

    # Revue 2026-09-24 (4e passe) : en mode "conseil général" (aucune source réelle),
    # un rendement chiffré n'est pas plus fiable qu'une dose chiffrée — dépend de la
    # variété, de la saison, des pratiques. Pas appliqué hors de ce mode : une vraie
    # statistique DAPSA correctement citée avec sa source reste autorisée.
    rendement_bloque = not dose_bloquee and mode_conseil_general and contient_rendement_chiffre(reponse)
    if rendement_bloque:
        reponse = MESSAGE_RENDEMENT_NON_FIABLE[payload.langue]

    # CRITIQUE 2 : aucune source [SAVOIR_LOCAL] réellement récupérée -> toute
    # attribution à un "savoir local"/"les anciens"/"la tradition" est fabriquée.
    # Remplacement complet (même logique que dose_bloquee ci-dessus, pas un simple
    # avertissement collé devant) : préfixer la réponse sans retirer l'affirmation
    # fabriquée laisserait quand même passer l'invention au lecteur.
    attribution_fabriquee = (
        not dose_bloquee and not rendement_bloque and not savoirs and contient_attribution_savoir_local(reponse)
    )
    if attribution_fabriquee:
        reponse = (
            "Je n'ai pas de savoir local enregistré sur ce sujet précis."
            if payload.langue == "fr"
            else "Amuma xam-xam yu réew ci mbir mii."
        )

    # Revue 2026-09-24 (4e passe) : même leçon que le Markdown et l'ancien "conseil non
    # sourcé" — le modèle ne préfixe pas toujours fidèlement par PREFIXE_CONSEIL_GENERAL
    # malgré la consigne. Garanti ici plutôt que simplement espéré, sauf si la réponse a
    # déjà été remplacée par un des refus/replis ci-dessus (qui portent leur propre label).
    blocage_actif = dose_bloquee or rendement_bloque or attribution_fabriquee or reponse_degeneree
    if mode_conseil_general and not blocage_actif and PREFIXE_CONSEIL_GENERAL.lower() not in reponse.lower():
        reponse = f"{PREFIXE_CONSEIL_GENERAL} {reponse}"

    # Bug réel trouvé en testant les vidéos (4e revue, re-test) : le modèle imite
    # parfois le préfixe CONSEIL_GENERAL même quand du vrai contexte [SCIENTIFIQUE]/
    # [SAVOIR_LOCAL] a été trouvé (mode_conseil_general=False) — la réponse citait "Selon
    # UASZ/ISRA" tout en commençant par "Conseil agronomique général (non vérifié dans
    # les sources AgriScan+)", contradiction directe. Retiré déterministiquement dans ce
    # cas : un préfixe "non vérifié" n'a pas sa place sur une réponse qui a une vraie
    # source citée.
    if not mode_conseil_general and reponse.lower().startswith(PREFIXE_CONSEIL_GENERAL.lower()):
        reponse = re.sub(rf"^{re.escape(PREFIXE_CONSEIL_GENERAL)}\s*", "", reponse, flags=re.IGNORECASE).strip()

    semis_corrige = False
    if not blocage_actif:
        reponse, semis_corrige = retirer_semis_pluvial_incoherent(reponse)
        if semis_corrige:
            reponse = f"{reponse} {MESSAGE_DATE_SEMIS}".strip()

    reponse = nettoyer_markdown(reponse)

    # Revue 2026-09-24 (4e passe) : intention "parcelle" sans diagnostic -> on ne
    # renvoie plus SEULEMENT l'invitation à faire une analyse (avant, aucun conseil du
    # tout) ; le conseil général généré ci-dessus sur la question sous-jacente est
    # gardé, avec l'invitation en préambule.
    if pas_de_diagnostic:
        reponse = f"{MESSAGE_PAS_DE_DIAGNOSTIC[payload.langue]} {reponse}"

    sources = [
        {"source": _libelle_source(r), "niveau": "scientifique"} for r in references
    ] + [
        {"source": f"savoir local ({s['score_votes']} votes)", "niveau": "savoir_local"} for s in savoirs
    ]

    if a_contexte_parcelle:
        fiabilite = "elevee"
    elif references or savoirs:
        fiabilite = "moyenne"
    else:
        fiabilite = "faible"  # couvre notamment le mode conseil général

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

    # 2026-10-08 (demande utilisateur) : une simple similarité sous 0.85 ne force plus "faible"
    # — ce seuil classait presque toute réponse documentaire en "faible" (la similarité
    # mistral-embed dépasse rarement 0.85 même pour une bonne source), ce qui alarmait à
    # tort. Une réponse sourcée reste "moyenne" ; "élevée" est réservée aux données de
    # parcelle ; "faible" ne signale plus que les vrais risques (ci-dessous et mode
    # conseil général sans aucune source).
    if dose_bloquee or rendement_bloque or attribution_fabriquee or reponse_degeneree or semis_corrige:
        fiabilite = "faible"

    # Cartes de variétés (2026-10-08) : pour une question sur les variétés, la réponse est
    # présentée en cartes construites depuis les fiches ISRA citées (voir
    # agribot_cartes.py) — jamais pour un refus/repli, ni en wolof.
    cartes: list[dict] = []
    if not blocage_actif and not semis_corrige and payload.langue == "fr" and question_sur_varietes(payload.question):
        cartes = extraire_cartes_varietes(references, reponse)
        if cartes:
            reponse = f"{INTRO_CARTES}\n\n{CLOTURE_CARTES}"

    # 4e revue (2026-09-25) : suggestion vidéo Access Agriculture, jamais pour un
    # refus hors-sujet (déjà retourné plus haut avant ce point) — voir
    # agribot_videos.py pour le matching par mots-clés fr/wo.
    videos = await rechercher_videos_pertinentes(
        db, payload.question, payload.langue, limite=3 if payload.langue == "wo" else 2
    )

    if payload.langue == "wo" and videos and not a_contexte_parcelle:
        reponse = (
            "Nanga def ! Gis nañu ay widewo yu baax ci wolof ngir sa laaj. "
            "Bësal ci widewo yi ci suuf ngir dégg te gis li ñu koy defe ci tool bi."
        )

    if payload.user_id:
        db.add_all([
            MessageAgriBot(
                user_id=payload.user_id, conversation_id=conversation_id,
                role="user", contenu=payload.question,
            ),
            MessageAgriBot(
                user_id=payload.user_id, conversation_id=conversation_id,
                role="assistant", contenu=reponse,
                intention=intention, sources={"sources": sources, "cartes": cartes}, videos=videos, fiabilite=fiabilite,
            ),
        ])
        await db.execute(
            update(Conversation).where(Conversation.id == conversation_id).values(updated_at=func.now())
        )
        await db.commit()

    return {
        "reponse": reponse, "sources": sources, "intention": intention, "fiabilite": fiabilite,
        "videos": videos, "cartes": cartes, "conversation_id": str(conversation_id) if conversation_id else None,
    }


# Historique AgriBot, étape 2/2 (2026-10-01) — panneau latéral de navigation entre
# discussions, après la mémoire multi-tours (étape 1, déjà en place ci-dessus).
# Même pattern de confiance que TOUTES les autres routes de ce projet : user_id est un
# paramètre de requête, pas un JWT Supabase vérifié côté serveur (aucune route de ce
# backend ne le fait aujourd'hui — voir le TODO déjà existant sur
# schemas.ParcelleCreate.user_id). La politique RLS posée en migration 011
# (auth.uid() = user_id) protège un accès direct via l'API Supabase/PostgREST, pas ce
# backend qui se connecte en direct à Postgres — cohérent avec l'état actuel du projet,
# pas une régression introduite ici.

@router.get("/conversations")
async def lister_conversations(
    user_id: uuid.UUID = Query(...), db: AsyncSession = Depends(get_db)
) -> list[dict]:
    resultat = await db.execute(
        select(Conversation).where(Conversation.user_id == user_id).order_by(Conversation.updated_at.desc())
    )
    return [
        {"id": str(c.id), "titre": c.titre, "updated_at": c.updated_at.isoformat()}
        for c in resultat.scalars().all()
    ]


@router.get("/conversations/{conversation_id}/messages")
async def lire_messages_conversation(
    conversation_id: uuid.UUID, user_id: uuid.UUID = Query(...), db: AsyncSession = Depends(get_db)
) -> list[dict]:
    # Vérifie l'appartenance AVANT de lire les messages — un conversation_id qui
    # n'appartient pas à user_id renvoie 404, jamais le contenu d'un autre utilisateur
    # (même logique de non-confiance que agribot_conversation.py::charger_ou_creer_conversation).
    proprietaire = await db.execute(
        select(Conversation.id).where(Conversation.id == conversation_id, Conversation.user_id == user_id)
    )
    if proprietaire.first() is None:
        raise HTTPException(status_code=404, detail="Conversation introuvable.")

    resultat = await db.execute(
        select(MessageAgriBot)
        .where(MessageAgriBot.conversation_id == conversation_id)
        .order_by(MessageAgriBot.created_at)
    )
    return [
        {
            "role": m.role,
            "contenu": m.contenu,
            "intention": m.intention,
            "sources": (m.sources or {}).get("sources", []),
            "cartes": (m.sources or {}).get("cartes", []),
            "videos": m.videos or [],
            "fiabilite": m.fiabilite,
        }
        for m in resultat.scalars().all()
    ]


@router.delete("/conversations/{conversation_id}")
async def supprimer_conversation(
    conversation_id: uuid.UUID, user_id: uuid.UUID = Query(...), db: AsyncSession = Depends(get_db)
) -> dict:
    # delete ... where user_id=... (pas un select puis delete par id seul) : empêche un
    # utilisateur de supprimer la conversation d'un autre en devinant son id.
    resultat = await db.execute(
        delete(Conversation).where(Conversation.id == conversation_id, Conversation.user_id == user_id)
    )
    await db.commit()
    if resultat.rowcount == 0:
        raise HTTPException(status_code=404, detail="Conversation introuvable.")
    return {"ok": True}
