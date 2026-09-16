"""Référentiel agronomique partagé pour les cultures principales du bassin arachidier
(méthodologie, section 1 et 7.1) : arachide, mil, sorgho, niébé, maïs.

IMPORTANT — à valider par un agronome avant tout usage réel : ces valeurs (textures
tolérées, pH, coefficients culturaux Kc, densités, PMG, taux de germination, besoins
N-P-K) sont des ordres de grandeur tirés de références agronomiques générales pour le
Sahel/bassin arachidier, pas des mesures locales calibrées. Elles servent à faire
fonctionner le pipeline ITK de bout en bout ; chaque valeur reste un choix pragmatique
documenté, à confronter aux données réelles de terrain (section 8.2 de la méthodologie).

Kc (coefficients culturaux ini/mi-saison/fin) : ordres de grandeur FAO-56. La valeur
Kc_mid de l'arachide (1.15) correspond exactement à l'exemple chiffré de la
méthodologie (section 13), ce qui a été utilisé comme point de recoupement.
"""

CULTURES: dict[str, dict] = {
    "arachide": {
        "nom": "Arachide",
        "textures_compatibles": ["sableux", "sablo-limoneux"],
        "textures_tolerees": ["sablo-argileux"],
        "ph_min": 5.5,
        "ph_max": 7.0,
        "saisons_favorables": ["hivernage"],
        "kc_ini": 0.4,
        "kc_mid": 1.15,
        "kc_end": 0.6,
        "cycle_jours": 95,
        "densite_recommandee_ha": 166_667,  # cohérent avec spacing 0.40m x 0.15m (constants.tsx frontend)
        "pmg_g": 400,
        "taux_germination": 0.85,
        "besoin_npk_kg_ha": {"azote": 15, "phosphore": 45, "potassium": 20},
    },
    "mil": {
        "nom": "Mil",
        "textures_compatibles": ["sableux"],
        "textures_tolerees": ["sablo-limoneux"],
        "ph_min": 5.0,
        "ph_max": 7.5,
        "saisons_favorables": ["hivernage"],
        "kc_ini": 0.3,
        "kc_mid": 1.0,
        "kc_end": 0.3,
        "cycle_jours": 105,
        "densite_recommandee_ha": 31_250,  # espacement large type 0.8m x 0.4m, poquets
        "pmg_g": 8,
        "taux_germination": 0.80,
        "besoin_npk_kg_ha": {"azote": 30, "phosphore": 15, "potassium": 15},
    },
    "sorgho": {
        "nom": "Sorgho",
        "textures_compatibles": ["sablo-limoneux", "limoneux"],
        "textures_tolerees": ["sableux", "sablo-argileux"],
        "ph_min": 5.5,
        "ph_max": 7.5,
        "saisons_favorables": ["hivernage"],
        "kc_ini": 0.3,
        "kc_mid": 1.05,
        "kc_end": 0.55,
        "cycle_jours": 115,
        "densite_recommandee_ha": 62_500,  # 0.8m x 0.2m
        "pmg_g": 27,
        "taux_germination": 0.80,
        "besoin_npk_kg_ha": {"azote": 40, "phosphore": 20, "potassium": 20},
    },
    "niebe": {
        "nom": "Niébé",
        "textures_compatibles": ["sableux", "sablo-limoneux"],
        "textures_tolerees": [],
        "ph_min": 5.5,
        "ph_max": 7.0,
        "saisons_favorables": ["hivernage", "contre-saison"],
        "kc_ini": 0.4,
        "kc_mid": 1.05,
        "kc_end": 0.6,
        "cycle_jours": 70,
        "densite_recommandee_ha": 125_000,  # 0.4m x 0.2m
        "pmg_g": 150,
        "taux_germination": 0.85,
        "besoin_npk_kg_ha": {"azote": 10, "phosphore": 30, "potassium": 20},
    },
    "mais": {
        "nom": "Maïs",
        "textures_compatibles": ["limoneux", "sablo-limoneux"],
        "textures_tolerees": ["sablo-argileux"],
        "ph_min": 5.5,
        "ph_max": 7.5,
        "saisons_favorables": ["hivernage"],
        "kc_ini": 0.3,
        "kc_mid": 1.2,
        "kc_end": 0.35,
        "cycle_jours": 100,
        "densite_recommandee_ha": 50_000,  # 0.8m x 0.25m
        "pmg_g": 300,
        "taux_germination": 0.85,
        "besoin_npk_kg_ha": {"azote": 80, "phosphore": 40, "potassium": 40},
    },
}

# Réserve utile en eau estimée par classe de texture (mm, disponible pour la plante,
# ordre de grandeur simplifié — pas une mesure de terrain). La valeur "sableux" est
# calée sur l'exemple chiffré de la méthodologie (section 13 : réserve = 2mm) pour
# rester cohérente avec le cas de test déjà validé par l'utilisateur.
RESERVE_UTILE_MM_PAR_TEXTURE: dict[str, float] = {
    "sableux": 2.0,
    "sablo-limoneux": 4.0,
    "limoneux": 6.0,
    "sablo-argileux": 7.0,
    "argileux": 9.0,
}
RESERVE_UTILE_MM_DEFAUT = 4.0  # texture inconnue : valeur médiane prudente
