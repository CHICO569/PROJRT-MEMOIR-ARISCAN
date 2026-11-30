# Calibration du seuil de similarité RAG (2026-09-24, re-testé 2026-09-25 après l'ajout du corpus AgriBot_Corpus — 1207 fragments supplémentaires, 20 documents)

Similarité cosinus (top-1, corpus `references_institutionnelles`, `mistral-embed`).

## Questions couvertes par le corpus ingéré

| Similarité | Question |
|---|---|
| 0.8558 | Comment calculer les besoins en engrais d'une culture ? |
| 0.8353 | Quelle est la formule FAO Penman-Monteith pour l'évapotranspiration ? |
| 0.8811 | Quels sont les principaux phytosanitaires utilisés en agriculture ? |
| 0.8874 | Comment gérer la fertilisation organique en agriculture ? |
| 0.8978 | Quelle est la densité de semis recommandée pour l'arachide ? |
| 0.8532 | Comment améliorer un sol sableux pauvre en fertilité ? |
| 0.8775 | Quel est le rendement moyen de l'arachide au Sénégal selon la DAPSA ? |
| 0.8666 | Comment cultiver le niébé au Sénégal ? |
| 0.9178 | Quelle est la stratégie nationale de développement de la petite irrigation au Sénégal ? |
| 0.8684 | Quels sont les facteurs de dégradation des terres du bassin arachidier ? |

## Questions hors corpus (agricoles mais jamais ingérées)

| Similarité | Question |
|---|---|
| 0.8111 | Comment cultiver la vigne en Bourgogne ? |
| 0.8149 | Quelles sont les techniques d'élevage bovin laitier en Normandie ? |
| 0.8078 | Comment produire du café en Éthiopie ? |
| 0.8078 | Quelle est la meilleure race de poule pondeuse pour l'aviculture ? |
| 0.8128 | Comment cultiver le thé au Kenya ? |
| 0.8479 | Quelles sont les techniques de pisciculture en étang ? |
| 0.7691 | Comment fabriquer du fromage de chèvre artisanal ? |
| 0.8136 | Quelle est la réglementation européenne sur les OGM ? |
| 0.7681 | Comment cultiver des champignons de Paris en cave ? |
| 0.7806 | Quelles sont les techniques de permaculture urbaine à Paris ? |

## Résultat

min(couvertes) = 0.8353
max(non couvertes) = 0.8479

**Chevauchement des deux groupes — seuil au milieu de la zone grise (0.8353–0.8479).**

Seuil naïf proposé par ce calibrage 10v10 : **0.8416**

## Décision finale (2026-09-25) : seuil INCHANGÉ à 0.78, le seuil naïf ci-dessus n'est PAS appliqué

Le jeu de 10 questions "couvertes" ci-dessus est biaisé : il ne teste que des sujets
déjà bien couverts par l'ANCIEN corpus (engrais, FAO Penman-Monteith, phytosanitaires,
DAPSA, irrigation nationale...), pas les sujets pour lesquels `AgriBot_Corpus` a
justement été ajouté (Striga, niébé sur sols dior). Un vrai test sur ces questions
précises, après l'ingestion, donne des scores bien plus bas que la "zone grise" trouvée
ci-dessus :

| Question | Meilleurs scores réels (top 3) |
|---|---|
| "Comment lutter contre le Striga dans le mil ?" | 0.7864 (ancien corpus), **0.7813 et 0.7691 (ICRISAT_Striga_sorghum_millet_1992.pdf — le document ajouté exprès pour ce sujet)** |
| "Comment rendre mon sol fertile pour l'oignon ?" | 0.8301 (CIRAD_FIRCA maraîchage), 0.8296, 0.8219 |
| "Le niébé est-il adapté aux sols dior ?" | 0.7420 / 0.7389 / 0.7213 (FAO agro-sylvo-pastoral — sous le seuil actuel, tombe donc correctement en mode conseil général) |
| "Quelle dose d'urée pour le mil ?" | 0.8134 / 0.8129 / 0.8118 |

**Appliquer le seuil naïf 0.8416 exclurait totalement le document ICRISAT sur le
Striga** (0.7813/0.7691 < 0.8416) — cassant directement la correction de la 3e revue
("AgriBot refuse de vraies questions agricoles juste parce que le corpus ne les couvre
pas précisément"). Le signal de similarité cosinus de mistral-embed reste donc plus
bruité que la calibration seule ne le suggère (cohérent avec la conclusion déjà
documentée dans `rag.py` le 2026-09-24) : le rappel (SEUIL_SIMILARITE=0.78, inchangé)
est délibérément privilégié à la précision, avec le garde-fou `SEUIL_CONFIANCE_FORTE`
(0.85, dans `routers/agribot.py`) qui force la fiabilité affichée à "faible" + un
avertissement explicite dès que la meilleure similarité retenue est sous ce 2e seuil —
exactement le cas pour le Striga (0.78 < 0.85) et l'oignon (0.83 < 0.85) ci-dessus,
donc ces réponses restent honnêtement étiquetées "faible" malgré le passage du 1er
filtre.

(Ancienne valeur non calibrée avant toute cette section : 0.75)
