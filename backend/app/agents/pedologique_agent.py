"""Agent Pédologique — méthodologie AgriScan+, section 5.4.

Rôle : reçoit les résultats des tests pédologiques manuels réalisés par l'agriculteur
sur le terrain (texture par manipulation, sédimentation, infiltration Porchet,
ressuyage, couleur du sol) et les transforme en un résultat harmonisé, du même type
que celui de l'Agent SoilGrids (agents/soilgrids_agent.py) — clé "texture" et
"niveau_confiance" — afin que l'Agent de fusion (fusion_agent.py) puisse les comparer.

Pas de dépendance base de données ni réseau : fonction pure.
"""

TEXTURES_VALIDES = {"sableux", "limoneux", "argileux", "sablo-argileux"}
RESSUYAGES_VALIDES = {"rapide", "moyen", "lent"}


class PedologiqueError(Exception):
    """Entrée invalide (valeur hors des catégories attendues)."""


def evaluer_test_pedologique(
    texture_manuelle: str,
    sedimentation_pct: float | None = None,
    infiltration_mm_h: float | None = None,
    ressuyage: str | None = None,
    couleur_sol: str | None = None,
) -> dict:
    """Harmonise un test pédologique manuel. Lève PedologiqueError si texture_manuelle
    ou ressuyage ne correspondent pas aux catégories attendues."""

    if texture_manuelle not in TEXTURES_VALIDES:
        raise PedologiqueError(
            f"texture_manuelle invalide : {texture_manuelle!r} "
            f"(attendu : {sorted(TEXTURES_VALIDES)})"
        )
    if ressuyage is not None and ressuyage not in RESSUYAGES_VALIDES:
        raise PedologiqueError(
            f"ressuyage invalide : {ressuyage!r} (attendu : {sorted(RESSUYAGES_VALIDES)})"
        )

    # Observations complémentaires au test de texture de base — plus il y en a,
    # plus l'observation de terrain est étayée.
    complements = {
        "sedimentation_pct": sedimentation_pct,
        "infiltration_mm_h": infiltration_mm_h,
        "ressuyage": ressuyage,
        "couleur_sol": couleur_sol,
    }
    proprietes_manquantes = [nom for nom, valeur in complements.items() if valeur is None]

    manquantes = len(proprietes_manquantes)
    if manquantes == 0:
        niveau_confiance = "eleve"
    elif manquantes <= 2:
        niveau_confiance = "moyen"
    else:
        niveau_confiance = "faible"

    return {
        "source": "pedologique",
        "texture": {
            # "classe" est la donnée qualitative de base, directement issue de
            # l'observation terrain — comparable à la classe dérivée des pourcentages
            # SoilGrids par l'Agent de fusion.
            "classe": texture_manuelle,
            # Estimation grossière du taux d'argile via le test de sédimentation, si
            # réalisé — reste optionnelle et non comparable directement aux pourcentages
            # SoilGrids (méthode différente, incertitude plus grande).
            "argile_pct_estime": sedimentation_pct,
        },
        "infiltration_mm_h": infiltration_mm_h,
        "ressuyage": ressuyage,
        "couleur_sol": couleur_sol,
        "proprietes_manquantes": proprietes_manquantes,
        "niveau_confiance": niveau_confiance,
    }
