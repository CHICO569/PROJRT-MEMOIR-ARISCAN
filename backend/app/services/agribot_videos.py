"""Suggestion de vidéos Access Agriculture (4e revue AgriBot, 2026-09-25) —
corpus fourni par l'utilisateur (91 vidéos, migration
supabase/migrations/008_ressources_video.sql). Matching par mots-clés
déterministe (même choix que agribot_intent.py : 91 lignes, pas la peine
d'ajouter un embedding/une recherche vectorielle pour ça), bilingue
français/wolof — les mots-clés wolof sont ceux réellement utilisés dans les
titres du corpus fourni (ex. "nduxum"=striga, "gerte"=arachide, "dugub"=mil),
pas une traduction inventée, pour rester fiables sur une vraie question wolof.

Ordre de priorité important : les thèmes les plus spécifiques (striga, une
culture précise) sont vérifiés avant les thèmes génériques (fertilité du sol)
pour qu'une question comme "Striga dans le mil" tombe sur le thème striga, pas
mil_sorgho."""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import RessourceVideo

# (mots-clés fr+wo, thème) — ordre = priorité de correspondance.
THEMES_PAR_MOTS_CLES: list[tuple[tuple[str, ...], str]] = [
    (("striga", "nduxum"), "striga"),
    (("niébé", "niebe", "nebe", "ňebe", "ñebbe", "haricot"), "niebe"),
    (("arachide", "gerte"), "arachide"),
    (("gombo", "kanjj", "kañjj", "kanja", "kandia"), "gombo"),
    (("oignon", "soble"), "oignon"),
    (("piment", "kaani"), "piment"),
    (("tomate", "tamaté", "tamaate"), "tomate"),
    (("pomme de terre", "pombiteer"), "pomme_de_terre"),
    (("riz", "ceeb"), "riz"),
    (("sésame", "sesame", "sesaam"), "sesame"),
    (("maïs", "mais", "mboq"), "mais"),
    (("mil", "sorgho", "dugub", "mbaxal"), "mil_sorgho"),
    (("manguier", "mangue", "cajou", "verger", "arbre fruitier", "maango", "darkase", "darkasse"), "arboriculture_fruits"),
    (("irrigation", "arrosage", "goutte à goutte", "goutte-à-goutte", "roose", "ndox"), "irrigation"),
    (("semence", "semis", "graine", "jiwu", "jii", "semer", "bey", "taw"), "semences_semis"),
    (("ravageur", "insecte", "chenille", "nématode", "nematode", "maladie", "gunóor", "gunoor"), "maraichage_protection"),
    (("fertilité", "fertilite", "compost", "engrais vert", "conservation du sol", "suuf", "dior", "deck", "nguer", "kad"), "fertilite_conservation_sol"),
]


def _detecter_theme(question: str) -> str | None:
    ql = question.lower()
    for mots, theme in THEMES_PAR_MOTS_CLES:
        if any(mot in ql for mot in mots):
            return theme
    return None


async def rechercher_videos_pertinentes(db: AsyncSession, question: str, langue: str, limite: int = 2) -> list[dict]:
    """Retourne jusqu'à `limite` vidéos pour le thème détecté dans `question`, dans la
    langue demandée (wolof en priorité si langue="wo" — le corpus fourni est wolof
    d'abord, avec traduction française en second, jamais l'inverse : voir
    videos_wolof_insert.sql, langue='wo' sur toutes les lignes)."""

    theme = _detecter_theme(question)
    if theme is None:
        return []

    resultat = await db.execute(
        select(RessourceVideo).where(RessourceVideo.theme == theme).order_by(RessourceVideo.id).limit(limite)
    )
    videos = resultat.scalars().all()

    return [
        {
            "titre": v.titre if langue == "wo" else (v.titre_fr or v.titre),
            "url": v.url if langue == "wo" else (v.url_fr or v.url),
            "langue": langue if (langue == "wo" or v.url_fr) else "wo",
        }
        for v in videos
    ]
