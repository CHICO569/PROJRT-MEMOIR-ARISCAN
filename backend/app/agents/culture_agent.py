"""Agent de sélection de culture — méthodologie AgriScan+, sections 7.1 et 10.1.

Reçoit le diagnostic pédologique fusionné (texture, pH) + la saison + des données
climatiques (stub pour l'instant — vraie intégration Open-Meteo à l'Agent Irrigation,
section 5) et retourne les cultures du référentiel (cultures_reference.py) classées
par score de compatibilité.

Formule de score — choix pragmatique à valider (la méthodologie donne la direction :
"croise le type de sol, la structure fonctionnelle, les caractéristiques de fertilité,
les conditions agroclimatiques, la saison et les besoins de la culture", sans formule
précise) :

    score = 0.5 * score_texture + 0.3 * score_ph + 0.2 * score_saison

- score_texture : 1.0 si la texture diagnostiquée est dans "textures_compatibles" de
  la culture, 0.5 si dans "textures_tolerees", 0.0 sinon. 0.5 (neutre) si la texture
  du diagnostic est inconnue — on ne pénalise pas une culture pour un diagnostic
  incomplet.
- score_ph : 1.0 si dans [ph_min, ph_max] de la culture, dégrade linéairement jusqu'à
  0.0 à 1 unité de pH en dehors de cette plage. 0.5 (neutre) si le pH est inconnu.
- score_saison : 1.0 si la saison demandée est dans "saisons_favorables" de la
  culture, sinon 0.2 (culture possible mais non recommandée hors de sa saison
  favorable, pas totalement exclue).

Pondération 0.5/0.3/0.2 : la texture du sol est jugée le facteur le plus déterminant
et le plus directement issu du diagnostic fusionné (donc le plus fiable), la saison
le facteur le moins discriminant ici puisqu'aujourd'hui presque toutes les cultures du
référentiel partagent la même saison favorable (hivernage) dans le bassin arachidier.

Les données climatiques ne sont pas encore exploitées dans le score (paramètre
accepté pour la signature future, ignoré pour l'instant) : leur usage réel arrive
avec l'intégration Open-Meteo de l'Agent Irrigation (étape 5) ; les intégrer ici
avant d'avoir une vraie donnée reviendrait à pondérer sur un stub.
"""

from app.agents.cultures_reference import CULTURES


def _score_texture(culture: dict, texture_finale: str | None) -> float:
    if texture_finale is None:
        return 0.5
    if texture_finale in culture["textures_compatibles"]:
        return 1.0
    if texture_finale in culture["textures_tolerees"]:
        return 0.5
    return 0.0


def _score_ph(culture: dict, ph: float | None) -> float:
    if ph is None:
        return 0.5
    if culture["ph_min"] <= ph <= culture["ph_max"]:
        return 1.0
    ecart = culture["ph_min"] - ph if ph < culture["ph_min"] else ph - culture["ph_max"]
    return max(0.0, 1.0 - ecart)  # dégradation linéaire, 0 atteint à 1 unité de pH d'écart


def _score_saison(culture: dict, saison: str) -> float:
    return 1.0 if saison in culture["saisons_favorables"] else 0.2


def recommander_cultures(
    texture_finale: str | None,
    saison: str,
    ph: float | None = None,
    donnees_climatiques: dict | None = None,  # accepté pour la signature future, non utilisé (voir docstring)
) -> list[dict]:
    resultats = []
    for code, culture in CULTURES.items():
        s_texture = _score_texture(culture, texture_finale)
        s_ph = _score_ph(culture, ph)
        s_saison = _score_saison(culture, saison)
        score = round(0.5 * s_texture + 0.3 * s_ph + 0.2 * s_saison, 3)

        donnees_manquantes = []
        if texture_finale is None:
            donnees_manquantes.append("texture")
        if ph is None:
            donnees_manquantes.append("ph")

        resultats.append({
            "culture": code,
            "nom": culture["nom"],
            "score_compatibilite": score,
            "details_score": {"texture": s_texture, "ph": s_ph, "saison": s_saison},
            "donnees_manquantes": donnees_manquantes,
        })

    resultats.sort(key=lambda r: r["score_compatibilite"], reverse=True)
    return resultats
