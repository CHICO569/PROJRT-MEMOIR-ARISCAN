"""Agent de fusion et d'arbitrage — méthodologie AgriScan+, section 5.5.

Reçoit les résultats déjà produits par les agents spécialisés : Agent SoilGrids,
Agent Pédologique, Agent Capteur, et Agent Drone/IA (STUB tant que le modèle CV
n'est pas entraîné — voir drone_ia_agent.py). Produit un diagnostic de texture
arbitré.

Hiérarchie méthodologique en cas de désaccord (section 5.5) :
    Drone/IA (végétation indicatrice) > Tests pédologiques manuels > SoilGrids > Capteur 8-en-1

En cas de convergence, le niveau de confiance augmente. En cas de désaccord, la
source la mieux placée dans la hiérarchie l'emporte, et la divergence est
explicitement conservée dans la sortie (jamais masquée) — cf. section 14, traçabilité.

Pas de dépendance base de données : fonction pure sur les dicts déjà produits par
les autres agents.
"""

PRIORITE = ["drone_ia", "pedologique", "soilgrids", "capteur"]

_CONFIANCE_ORDRE = {"faible": 0, "moyen": 1, "eleve": 2}
_CONFIANCE_NOM = {v: k for k, v in _CONFIANCE_ORDRE.items()}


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


def _extraire_classe_texture(nom_source: str, resultat: dict) -> str | None:
    """Dispatch par source : sait extraire une classe de texture comparable à partir
    du résultat harmonisé de chaque agent. Ajouter une branche ici pour Drone/IA et
    Capteur quand ces agents existeront."""
    if nom_source == "pedologique":
        return resultat.get("texture", {}).get("classe")
    if nom_source == "soilgrids":
        texture = resultat.get("texture", {})
        return _classifier_texture_depuis_pourcentages(
            texture.get("argile_pct"), texture.get("sable_pct"), texture.get("limon_pct")
        )
    if nom_source == "drone_ia":
        # La table espèce -> texture (drone_ia_agent.TABLE_ESPECE_TEXTURE) porte parfois
        # un qualificatif ("sableux_sale", "limoneux_fertile") : seule la classe de
        # texture (1er mot) est comparable aux autres sources. Sans ça, ces textures
        # étaient toujours vues comme un désaccord avec SoilGrids/le test pédologique.
        classe = resultat.get("texture", {}).get("classe")
        return classe.split("_")[0] if classe else None
    if nom_source == "capteur":
        # Choix méthodologique (section 4.3) : le capteur 8-en-1 ne réalise aucune
        # mesure de texture par manipulation directe — il ne peut donc jamais produire
        # de classe comparable à "sableux/argileux/...". Contrairement à SoilGrids/
        # Pédologique, on ne classe pas ses mesures physico-chimiques (humidité,
        # conductivité) en classe de texture ici : ce serait fabriquer une estimation
        # non validée. Ces deux mesures restent néanmoins utiles comme *proxy
        # secondaire* qualitatif (une conductivité élevée avec une humidité qui varie
        # peu évoque plutôt un sol argileux ; une humidité qui chute vite après
        # arrosage évoque plutôt un sol sableux) — mais ce lien n'est pas quantifié
        # ni validé, donc il n'entre pas dans l'arbitrage de texture. Il est exposé
        # séparément par fusionner_diagnostics() sous "contexte_secondaire", à titre
        # informatif seulement (n'influence ni texture_finale ni niveau_confiance_final).
        return None
    return None


def _extraire_contexte_secondaire_capteur(resultat: dict) -> dict | None:
    """Humidité/conductivité du capteur : proxy secondaire qualitatif (section 4.3),
    fourni à titre informatif — ne participe pas à l'arbitrage de texture (voir
    _extraire_classe_texture ci-dessus pour la justification)."""
    mesures = resultat.get("mesures", {})
    humidite = mesures.get("humidite_pct")
    conductivite = mesures.get("conductivite_electrique_ms_cm")
    if humidite is None and conductivite is None:
        return None
    return {
        "humidite_pct": humidite,
        "conductivite_electrique_ms_cm": conductivite,
        "note": (
            "indicatif seulement — n'influence pas texture_finale ni "
            "niveau_confiance_final"
        ),
    }


def fusionner_diagnostics(resultats: dict[str, dict | None]) -> dict:
    """resultats : dict {nom_source: résultat_agent_ou_None}, clés parmi PRIORITE.
    Les sources absentes ou None sont ignorées proprement (pas d'erreur) — permet
    d'ajouter Drone/IA et Capteur plus tard sans changer cette fonction."""

    sources_disponibles = [s for s in PRIORITE if resultats.get(s) is not None]

    contexte_secondaire = (
        _extraire_contexte_secondaire_capteur(resultats["capteur"])
        if resultats.get("capteur") is not None
        else None
    )

    if not sources_disponibles:
        return {
            "texture_finale": None,
            "niveau_confiance_final": "faible",
            "divergences": [],
            "sources_utilisees": [],
            "contexte_secondaire": contexte_secondaire,
        }

    classes_par_source = {
        s: _extraire_classe_texture(s, resultats[s]) for s in sources_disponibles
    }
    # Une source peut être "disponible" (l'agent a répondu) sans pour autant fournir
    # de classe de texture exploitable (ex. propriétés manquantes) — on ne compare
    # que celles qui en ont une.
    sources_avec_classe = [s for s in sources_disponibles if classes_par_source[s] is not None]

    divergences: list[dict] = []

    if not sources_avec_classe:
        texture_finale = None
        niveau_confiance_final = "faible"
    else:
        classes_distinctes = {classes_par_source[s] for s in sources_avec_classe}
        source_prioritaire = sources_avec_classe[0]  # sources_avec_classe suit déjà PRIORITE
        texture_finale = classes_par_source[source_prioritaire]

        confiances_sources = [
            _CONFIANCE_ORDRE[resultats[s]["niveau_confiance"]] for s in sources_avec_classe
        ]

        if len(classes_distinctes) == 1:
            # Convergence : la méthodologie dit d'augmenter le niveau de confiance.
            # On prend la meilleure confiance individuelle et on la relève d'un cran
            # (plafonnée à "eleve") s'il y a au moins 2 sources d'accord.
            base = max(confiances_sources)
            bonus = 1 if len(sources_avec_classe) >= 2 else 0
            niveau_confiance_final = _CONFIANCE_NOM[min(base + bonus, 2)]
        else:
            # Désaccord : on applique la hiérarchie (texture_finale déjà fixée sur la
            # source prioritaire) et on trace la divergence — jamais masquée.
            divergences.append({
                "propriete": "texture",
                "valeurs_par_source": {s: classes_par_source[s] for s in sources_avec_classe},
                "source_retenue": source_prioritaire,
                "raison": (
                    "désaccord entre sources : hiérarchie méthodologique appliquée "
                    "(Drone/IA > Pédologique > SoilGrids > Capteur)"
                ),
            })
            # Confiance plafonnée à "moyen" : un désaccord réel entre sources ne peut
            # pas se traduire par une confiance "eleve", même si la source prioritaire
            # est elle-même très confiante sur sa propre mesure.
            confiance_source_prioritaire = _CONFIANCE_ORDRE[resultats[source_prioritaire]["niveau_confiance"]]
            niveau_confiance_final = _CONFIANCE_NOM[min(confiance_source_prioritaire, 1)]

    return {
        "texture_finale": texture_finale,
        "niveau_confiance_final": niveau_confiance_final,
        "divergences": divergences,
        "sources_utilisees": sources_disponibles,
        "contexte_secondaire": contexte_secondaire,
    }
