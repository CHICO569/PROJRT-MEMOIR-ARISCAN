"""Agent de validation de l'ITK — méthodologie AgriScan+, section 7.5.

Contrôle la cohérence entre les recommandations produites par les autres agents ITK.
Retourne toujours la liste des vérifications effectuées (jamais une validation
silencieuse) et la liste des incohérences détectées (vide si aucune) — section 7.5 :
"Il contrôle notamment que la culture choisie correspond au diagnostic, que les
recommandations de fertilisation correspondent aux données disponibles, que le
besoin hydrique est cohérent avec la culture et les conditions météorologiques, que
la densité de semis correspond à la surface, et que les différentes recommandations
ne sont pas contradictoires."

Seuils utilisés ci-dessous (score de compatibilité minimal, besoin net journalier
maximal plausible) sont des choix pragmatiques documentés en commentaire, à valider.
"""

SEUIL_SCORE_COMPATIBILITE_MIN = 0.4  # en dessous, la culture n'est pas jugée adaptée au sol diagnostiqué
SEUIL_BESOIN_NET_MM_MAX = 15.0  # au-delà, un besoin net journalier est jugé suspect (probable erreur de saisie/calcul plutôt qu'un vrai besoin)


def valider_itk(
    culture_choisie: dict,
    fertilisation: dict,
    irrigation: dict,
    semis: dict,
    surface_m2: float,
    texture_finale: str | None,
) -> dict:
    verifications_effectuees: list[str] = []
    incoherences: list[dict] = []

    # 1. Cohérence sol-culture
    verifications_effectuees.append("cohérence sol-culture (score de compatibilité de la culture choisie)")
    if culture_choisie["score_compatibilite"] < SEUIL_SCORE_COMPATIBILITE_MIN:
        incoherences.append({
            "type": "sol_culture",
            "detail": (
                f"Culture '{culture_choisie['culture']}' retenue avec un score de "
                f"compatibilité faible ({culture_choisie['score_compatibilite']}) pour "
                f"la texture diagnostiquée '{texture_finale}'."
            ),
        })

    # 2. Cohérence fertilisation — la précaution méthodologique doit être respectée
    verifications_effectuees.append("cohérence fertilisation (respect de la règle de prudence N-P-K)")
    if fertilisation["type_recommandation"] == "quantitative" and "deficits_kg_ha" not in fertilisation:
        incoherences.append({
            "type": "fertilisation_incoherente",
            "detail": "Recommandation marquée 'quantitative' mais sans détail de déficits N-P-K.",
        })
    if fertilisation["type_recommandation"] == "qualitative" and "mention" not in fertilisation:
        incoherences.append({
            "type": "fertilisation_incoherente",
            "detail": "Recommandation qualitative sans la mention de prudence attendue.",
        })

    # 3. Cohérence irrigation-climat-sol
    verifications_effectuees.append("cohérence irrigation (texture utilisée = texture du diagnostic, besoin net plausible)")
    if irrigation.get("texture_utilisee") != texture_finale:
        incoherences.append({
            "type": "irrigation_texture_incoherente",
            "detail": (
                f"L'irrigation a été calculée avec la texture '{irrigation.get('texture_utilisee')}' "
                f"différente de la texture finale du diagnostic '{texture_finale}'."
            ),
        })
    if irrigation.get("besoin_net_mm", 0) > SEUIL_BESOIN_NET_MM_MAX:
        incoherences.append({
            "type": "irrigation_besoin_suspect",
            "detail": (
                f"Besoin net journalier calculé ({irrigation.get('besoin_net_mm')} mm) "
                f"dépasse le seuil de plausibilité ({SEUIL_BESOIN_NET_MM_MAX} mm/jour)."
            ),
        })

    # 4. Cohérence densité-surface
    verifications_effectuees.append("cohérence semis (surface utilisée = surface demandée, population > 0)")
    if semis.get("surface_m2") != surface_m2:
        incoherences.append({
            "type": "semis_surface_incoherente",
            "detail": (
                f"Le calcul de semis utilise une surface ({semis.get('surface_m2')} m²) "
                f"différente de la surface demandée ({surface_m2} m²)."
            ),
        })
    if semis.get("n_plants", 0) <= 0:
        incoherences.append({
            "type": "semis_population_nulle",
            "detail": "Population de plants calculée nulle ou négative.",
        })

    # 5. Cohérence culture choisie <-> culture utilisée par fertilisation/irrigation/semis
    verifications_effectuees.append("cohérence inter-agents (même culture utilisée par fertilisation/semis)")
    culture_code = culture_choisie["culture"]
    if fertilisation.get("culture") != culture_code or semis.get("culture") != culture_code:
        incoherences.append({
            "type": "culture_incoherente_entre_agents",
            "detail": (
                f"Culture choisie '{culture_code}' ne correspond pas à celle utilisée par "
                f"fertilisation ('{fertilisation.get('culture')}') ou semis ('{semis.get('culture')}')."
            ),
        })

    return {
        "source": "validation",
        "statut": "coherent" if not incoherences else "incoherences_detectees",
        "verifications_effectuees": verifications_effectuees,
        "incoherences": incoherences,
    }
