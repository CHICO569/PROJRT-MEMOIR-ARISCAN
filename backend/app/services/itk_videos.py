"""Suggestion vidéo contextuelle pour l'ITK (2026-10-02) — chaque vidéo est rattachée
à une recommandation réelle de l'ITK plutôt que proposée comme un catalogue à part,
sur demande explicite de l'utilisateur après relecture d'un document externe pointant
ce problème ("une vidéo doit apparaître au moment où la plateforme recommande une
action, pas être une bibliothèque à côté").

Adapté au vrai pipeline ITK, pas au document original (Flask/Supabase direct, champs
"mo"/"pente"/"degradation"/"besoin_irrigation_mm" inexistants dans ce schéma — vérifié
par investigation du code réel avant d'écrire ce module) : seules les 3 sections ITK
qui existent réellement reçoivent une vidéo (fertilisation, irrigation, semis), avec
les vrais champs disponibles (type_recommandation, texture_finale, besoin_net_mm,
culture_recommandee) comme déclencheur. Pas de section "conservation du sol" (aucun
signal pente/dégradation n'existe dans le pipeline) ni "récolte/stockage" (aucune
étape ITK de ce type n'existe) — décision explicite de l'utilisateur de ne pas
inventer ces signaux dans cette passe plutôt que de les simuler."""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import RessourceVideo

# Sols sableux/"dior" : les pratiques génériques d'amélioration du sol (compost,
# paillis, engrais vert) sont pertinentes, que la fertilisation soit qualitative ou non.
TEXTURES_SABLEUSES = {"sableux", "sablo-limoneux"}

# Cultures couvertes à la fois par le référentiel ITK (agents/cultures_reference.py)
# et par le corpus vidéo (migration 008_ressources_video.sql) — pas toutes les cultures
# du corpus vidéo n'ont un équivalent ITK (ex. tomate/riz ne sont pas dans
# cultures_reference.py), donc pas de video "semis" pour elles ici.
THEME_VIDEO_PAR_CULTURE = {
    "arachide": "arachide",
    "mil": "mil_sorgho",
    "sorgho": "mil_sorgho",
    "niebe": "niebe",
    "sesame": "sesame",
    "oignon": "oignon",
    "piment": "piment",
    "gombo": "gombo",
    "mais": "mais",
}

MOTS_CLES_SEMIS = ("pepiniere", "pépinière", "semis", "semence")


def _formater(v: RessourceVideo, langue: str) -> dict:
    return {
        "titre": v.titre if langue == "wo" else (v.titre_fr or v.titre),
        "url": v.url if langue == "wo" else (v.url_fr or v.url),
        "langue": langue if (langue == "wo" or v.url_fr) else "wo",
    }


async def _premiere_video(
    db: AsyncSession, theme: str, langue: str, mots_cles_preferes: tuple[str, ...] = ()
) -> dict | None:
    resultat = await db.execute(
        select(RessourceVideo).where(RessourceVideo.theme == theme).order_by(RessourceVideo.id)
    )
    videos = resultat.scalars().all()
    if not videos:
        return None
    if mots_cles_preferes:
        for v in videos:
            titre_bas = (v.titre_fr or v.titre).lower()
            if any(m in titre_bas for m in mots_cles_preferes):
                return _formater(v, langue)
    return _formater(videos[0], langue)


async def video_fertilisation(
    db: AsyncSession, fertilisation: dict | None, texture_finale: str | None, langue: str
) -> dict | None:
    """Déclenché quand la recommandation est qualitative (NPK non validé — cas quasi
    systématique aujourd'hui, voir agents/fertilisation_agent.py, capteur_agent.py met
    toujours indicatif_non_valide=True) OU sur un sol sableux/dior : les deux cas où
    une pratique générique d'amélioration du sol est pertinente, pas une dose chiffrée."""

    if fertilisation is None:
        return None
    if fertilisation.get("type_recommandation") != "qualitative" and (texture_finale or "").lower() not in TEXTURES_SABLEUSES:
        return None
    return await _premiere_video(db, "fertilite_conservation_sol", langue)


async def video_irrigation(db: AsyncSession, irrigation: dict | None, langue: str) -> dict | None:
    if not irrigation or not irrigation.get("besoin_net_mm"):
        return None
    return await _premiere_video(db, "irrigation", langue)


async def video_semis(db: AsyncSession, culture_recommandee: str | None, langue: str) -> dict | None:
    theme = THEME_VIDEO_PAR_CULTURE.get((culture_recommandee or "").lower())
    if not theme:
        return None
    return await _premiere_video(db, theme, langue, mots_cles_preferes=MOTS_CLES_SEMIS)
