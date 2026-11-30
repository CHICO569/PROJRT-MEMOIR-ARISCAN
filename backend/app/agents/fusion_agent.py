"""Agent de fusion et d'arbitrage — méthodologie AgriScan+, section 5.5.

Reçoit les résultats déjà produits par les agents spécialisés (SoilGrids, Pédologique,
Capteur, Drone/IA) et produit un diagnostic arbitré, avec deux hiérarchies distinctes :

1. TEXTURE / STRUCTURE : test pédologique + végétation indicatrice (MÊME niveau, ils se
   co-valident) > SoilGrids. Le capteur 8-en-1 ne mesure pas la texture et n'y participe
   jamais.
     - Les deux sources de terrain d'accord -> texture retenue, confiance "eleve" (seul cas
       où "eleve" est possible).
     - Elles divergent -> SoilGrids sert d'arbitre ; s'il ne confirme aucune des deux,
       confiance "faible" + recommandation de nouvelle mesure.
     - Une seule source de terrain -> elle l'emporte sur SoilGrids, confiance "moyen" au
       maximum (pas de co-validation).
     - SoilGrids seul -> retenu uniquement si aucune source de terrain n'est disponible,
       confiance "moyen" au maximum (estimation globale, maille 250 m).

2. pH / FERTILITÉ : SoilGrids > capteur 8-en-1. Le pH du capteur reste la mesure locale,
   affichée et comparée à SoilGrids.

Arbitrage à 3 niveaux, selon la DISTANCE DANS LE TRIANGLE TEXTURAL entre les classes :
faible (classes voisines) -> confiance maintenue ; modéré -> source la plus fiable selon la
hiérarchie, confiance "moyen" au mieux ; fort -> confiance "faible" + recommandation
concrète de nouvelle mesure. Chaque désaccord est tracé dans `divergences` (jamais masqué,
section 14).

Pas de dépendance base de données : fonction pure sur les dicts des autres agents.
"""

import math

SOURCES = ["drone_ia", "pedologique", "soilgrids", "capteur"]
SOURCES_TERRAIN = ["pedologique", "drone_ia"]

_CONFIANCE_ORDRE = {"faible": 0, "moyen": 1, "eleve": 2}
_CONFIANCE_NOM = {v: k for k, v in _CONFIANCE_ORDRE.items()}
_MOYEN = _CONFIANCE_ORDRE["moyen"]

# Point représentatif (sable %, argile %) de chaque classe, au centre de sa zone dans le
# triangle textural USDA [À VALIDER AGRONOME] : sableux = sand + loamy sand (sols "dior"),
# sablo-limoneux = sandy loam, limoneux = loam, sablo-argileux = sandy clay loam,
# argileux = clay.
TEXTURE_CENTROIDES: dict[str, tuple[float, float]] = {
    "sableux": (86, 5),
    "sablo-limoneux": (68, 10),
    "limoneux": (40, 18),
    "sablo-argileux": (60, 27),
    "argileux": (20, 60),
}

# Distance euclidienne en points de % : < 20 faible, 20-40 modéré, > 40 fort
# [À VALIDER AGRONOME].
SEUIL_DESACCORD_FAIBLE = 20.0
SEUIL_DESACCORD_FORT = 40.0

# Écart de pH capteur / SoilGrids : < 0,5 faible, 0,5-1 modéré, >= 1 fort
# [À VALIDER AGRONOME].
SEUIL_PH_MODERE = 0.5
SEUIL_PH_FORT = 1.0

RECOMMANDATION_PAR_SOURCE = {
    "pedologique": "refaire le test de la boulette (texture au toucher) et le test de sédimentation (bouteille) sur 2 ou 3 points de la parcelle",
    "drone_ia": "prendre 2 ou 3 photos de plus de la végétation dominante (arbre entier, feuilles visibles)",
    "soilgrids": "SoilGrids n'est qu'une estimation à maille de 250 m : confirmer par un test de sédimentation ou une analyse granulométrique en laboratoire",
}
RECOMMANDATION_PH = (
    "réétalonner le capteur pH avec des solutions tampons puis refaire la mesure, "
    "ou faire mesurer le pH en laboratoire"
)


def _classifier_texture_depuis_pourcentages(
    argile_pct: float | None, sable_pct: float | None, limon_pct: float | None
) -> str | None:
    """Classification simplifiée (pas le triangle textural USDA complet — suffisant
    pour comparer une estimation SoilGrids à une observation de terrain qualitative,
    pas pour un usage scientifique de précision)."""
    if argile_pct is None or sable_pct is None or limon_pct is None:
        return None
    if argile_pct >= 35:
        return "argileux"
    if argile_pct >= 20 and sable_pct >= 45:
        return "sablo-argileux"
    if sable_pct >= 65:
        return "sableux"
    if limon_pct >= 40:
        return "limoneux"
    return "sablo-limoneux"


def _extraire_texture(nom_source: str, resultat: dict) -> tuple[str, tuple[float, float]] | None:
    """(classe, point (sable %, argile %)) comparable entre sources, ou None.

    SoilGrids fournit des % réels : ils remplacent le centroïde de sa classe. La table
    espèce -> texture du Drone/IA porte parfois un qualificatif ("sableux_sale",
    "limoneux_fertile") : seule la classe (1er mot) est comparable. Le capteur ne mesure
    pas la texture (section 4.3) : jamais de classe pour lui."""
    if nom_source == "soilgrids":
        t = resultat.get("texture", {})
        classe = _classifier_texture_depuis_pourcentages(t.get("argile_pct"), t.get("sable_pct"), t.get("limon_pct"))
        return (classe, (t["sable_pct"], t["argile_pct"])) if classe else None
    if nom_source in SOURCES_TERRAIN:
        classe = resultat.get("texture", {}).get("classe")
        if nom_source == "drone_ia" and classe:
            classe = classe.split("_")[0]
        if classe in TEXTURE_CENTROIDES:
            return classe, TEXTURE_CENTROIDES[classe]
    return None


def distance_texture(point_a: tuple[float, float], point_b: tuple[float, float]) -> float:
    return round(math.dist(point_a, point_b), 1)


def niveau_desaccord_texture(distance: float) -> str:
    if distance < SEUIL_DESACCORD_FAIBLE:
        return "faible"
    if distance <= SEUIL_DESACCORD_FORT:
        return "modere"
    return "fort"


def _recommandation(sources: list[str]) -> str:
    morceaux = [RECOMMANDATION_PAR_SOURCE[s] for s in RECOMMANDATION_PAR_SOURCE if s in sources]
    return "Nouvelle mesure conseillée : " + " ; ".join(morceaux) + "."


def _plafond(confiance: str, maximum: int = _MOYEN) -> str:
    return _CONFIANCE_NOM[min(_CONFIANCE_ORDRE[confiance], maximum)]


def _divergence_texture(valeurs: dict[str, str], retenue: str | None, distance: float, niveau: str,
                        raison: str, recommandation: str | None) -> dict:
    return {
        "propriete": "texture",
        "valeurs_par_source": valeurs,
        "source_retenue": retenue,
        "distance": distance,
        "niveau_desaccord": niveau,
        "raison": raison,
        "recommandation": recommandation,
    }


def _arbitrer_texture(textures: dict[str, tuple[str, tuple[float, float]]], confiances: dict[str, str]) -> dict:
    """Hiérarchie texture/structure (voir docstring module). Retourne texture_finale,
    niveau_confiance_final, regle_appliquee, divergences, recommandations (liste)."""
    terrain = [s for s in SOURCES_TERRAIN if s in textures]
    sg = textures.get("soilgrids")
    divergences: list[dict] = []
    recommandations: list[str] = []

    if len(terrain) == 2:
        (c_ped, p_ped), (c_veg, p_veg) = textures["pedologique"], textures["drone_ia"]
        if c_ped == c_veg:
            if sg and sg[0] != c_ped:
                d = distance_texture(p_ped, sg[1])
                divergences.append(_divergence_texture(
                    {"pedologique": c_ped, "drone_ia": c_veg, "soilgrids": sg[0]}, "pedologique",
                    d, niveau_desaccord_texture(d),
                    "test pédologique et végétation co-validés : ils l'emportent sur SoilGrids", None,
                ))
            return {"texture_finale": c_ped, "niveau_confiance_final": "eleve",
                    "regle_appliquee": "co-validation terrain (test pédologique + végétation d'accord)",
                    "divergences": divergences, "recommandations": recommandations}

        d = distance_texture(p_ped, p_veg)
        niveau = niveau_desaccord_texture(d)
        valeurs = {"pedologique": c_ped, "drone_ia": c_veg}
        if sg:
            valeurs["soilgrids"] = sg[0]
            # SoilGrids arbitre : la source de terrain la plus proche de son point (% réels).
            retenue = min(terrain, key=lambda s: math.dist(textures[s][1], sg[1]))
            confirmee = sg[0] == textures[retenue][0]
        else:
            # Pas d'arbitre : source de terrain la plus confiante (égalité -> test pédologique,
            # observation par manipulation directe du sol).
            retenue = max(terrain, key=lambda s: (_CONFIANCE_ORDRE[confiances[s]], s == "pedologique"))
            confirmee = False

        if niveau == "faible":
            confiance = _plafond(confiances[retenue])
            regle = "désaccord faible (classes voisines) : " + ("SoilGrids départage" if sg else "source de terrain la plus confiante")
            reco = None
        elif niveau == "modere" and confirmee:
            confiance = _plafond(confiances[retenue])
            regle = "désaccord modéré : SoilGrids confirme une des deux sources de terrain"
            reco = None
        else:
            confiance = "faible"
            regle = ("désaccord fort entre les sources de terrain" if niveau == "fort"
                     else "désaccord modéré sans confirmation par SoilGrids")
            reco = _recommandation(terrain)
            recommandations.append(reco)
        divergences.append(_divergence_texture(valeurs, retenue, d, niveau, regle, reco))
        return {"texture_finale": textures[retenue][0], "niveau_confiance_final": confiance,
                "regle_appliquee": regle, "divergences": divergences, "recommandations": recommandations}

    if len(terrain) == 1:
        source = terrain[0]
        classe, point = textures[source]
        base = confiances[source]
        if not sg:
            return {"texture_finale": classe, "niveau_confiance_final": _plafond(base),
                    "regle_appliquee": "une seule source de terrain, sans SoilGrids",
                    "divergences": [], "recommandations": []}
        if sg[0] == classe:
            # Corroboration par SoilGrids : +1 cran, mais "moyen" au maximum sans co-validation.
            confiance = _CONFIANCE_NOM[min(_CONFIANCE_ORDRE[base] + 1, _MOYEN)]
            return {"texture_finale": classe, "niveau_confiance_final": confiance,
                    "regle_appliquee": "une seule source de terrain, confirmée par SoilGrids",
                    "divergences": [], "recommandations": []}
        d = distance_texture(point, sg[1])
        niveau = niveau_desaccord_texture(d)
        if niveau == "fort":
            confiance = "faible"
            reco = _recommandation([source, "soilgrids"])
            recommandations.append(reco)
        else:
            confiance = _plafond(base)
            reco = None
        regle = f"désaccord {'modéré' if niveau == 'modere' else niveau} avec SoilGrids : la source de terrain l'emporte"
        divergences.append(_divergence_texture({source: classe, "soilgrids": sg[0]}, source, d, niveau, regle, reco))
        return {"texture_finale": classe, "niveau_confiance_final": confiance, "regle_appliquee": regle,
                "divergences": divergences, "recommandations": recommandations}

    if sg:
        return {"texture_finale": sg[0], "niveau_confiance_final": _plafond(confiances["soilgrids"]),
                "regle_appliquee": "SoilGrids seul (aucune source de terrain disponible)",
                "divergences": [], "recommandations": []}

    reco = _recommandation(["pedologique", "drone_ia"])
    return {"texture_finale": None, "niveau_confiance_final": "faible",
            "regle_appliquee": "aucune source de texture disponible",
            "divergences": [], "recommandations": [reco]}


def _arbitrer_ph(soilgrids: dict | None, capteur: dict | None) -> tuple[dict, dict | None, str | None]:
    """Hiérarchie fertilité/physico-chimie : SoilGrids > capteur. Retourne (bloc ph,
    divergence éventuelle, recommandation éventuelle)."""
    ph_sg = (soilgrids or {}).get("ph")
    ph_cap = ((capteur or {}).get("mesures") or {}).get("ph")
    if ph_sg is not None:
        ph_final, source = ph_sg, "soilgrids"
    elif ph_cap is not None:
        ph_final, source = ph_cap, "capteur"
    else:
        ph_final, source = None, None

    bloc = {"ph_final": ph_final, "source": source, "ph_soilgrids": ph_sg, "ph_capteur": ph_cap,
            "ecart": None, "niveau_desaccord": None}
    if ph_sg is None or ph_cap is None:
        return bloc, None, None

    ecart = round(abs(ph_sg - ph_cap), 2)
    niveau = "faible" if ecart < SEUIL_PH_MODERE else ("modere" if ecart < SEUIL_PH_FORT else "fort")
    bloc.update(ecart=ecart, niveau_desaccord=niveau)
    if niveau == "faible":
        return bloc, None, None
    reco = f"Nouvelle mesure conseillée : {RECOMMANDATION_PH}." if niveau == "fort" else None
    divergence = {
        "propriete": "ph",
        "valeurs_par_source": {"soilgrids": ph_sg, "capteur": ph_cap},
        "source_retenue": "soilgrids",
        "distance": ecart,
        "niveau_desaccord": niveau,
        "raison": "hiérarchie fertilité : SoilGrids > capteur (le capteur reste la mesure locale affichée)",
        "recommandation": reco,
    }
    return bloc, divergence, reco


def _extraire_contexte_secondaire_capteur(resultat: dict) -> dict | None:
    """Humidité/conductivité du capteur : proxy secondaire qualitatif (section 4.3),
    fourni à titre informatif — n'influence ni la texture ni la confiance."""
    mesures = resultat.get("mesures", {})
    humidite = mesures.get("humidite_pct")
    conductivite = mesures.get("conductivite_electrique_ms_cm")
    if humidite is None and conductivite is None:
        return None
    return {
        "humidite_pct": humidite,
        "conductivite_electrique_ms_cm": conductivite,
        "note": "indicatif seulement — n'influence pas texture_finale ni niveau_confiance_final",
    }


def fusionner_diagnostics(resultats: dict[str, dict | None]) -> dict:
    """resultats : dict {nom_source: résultat_agent_ou_None}, clés parmi SOURCES. Les
    sources absentes ou None sont ignorées proprement."""

    disponibles = {s: resultats[s] for s in SOURCES if resultats.get(s) is not None}
    textures = {s: t for s, r in disponibles.items() if (t := _extraire_texture(s, r)) is not None}
    confiances = {s: r.get("niveau_confiance", "faible") for s, r in disponibles.items()}

    texture = _arbitrer_texture(textures, confiances)
    ph, divergence_ph, reco_ph = _arbitrer_ph(disponibles.get("soilgrids"), disponibles.get("capteur"))

    divergences = texture["divergences"] + ([divergence_ph] if divergence_ph else [])
    recommandations = texture["recommandations"] + ([reco_ph] if reco_ph else [])

    return {
        "texture_finale": texture["texture_finale"],
        "niveau_confiance_final": texture["niveau_confiance_final"],
        "regle_appliquee": texture["regle_appliquee"],
        "divergences": divergences,
        "recommandation": " ".join(recommandations) or None,
        "ph": ph,
        "sources_utilisees": list(disponibles),
        "contexte_secondaire": (
            _extraire_contexte_secondaire_capteur(disponibles["capteur"]) if "capteur" in disponibles else None
        ),
    }
