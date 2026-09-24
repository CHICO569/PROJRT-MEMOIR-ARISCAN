# Calibration du seuil de similarité RAG (2026-09-24)

Similarité cosinus (top-1, corpus `references_institutionnelles`, `mistral-embed`).

## Questions couvertes par le corpus ingéré

| Similarité | Question |
|---|---|
| 0.8558 | Comment calculer les besoins en engrais d'une culture ? |
| 0.8353 | Quelle est la formule FAO Penman-Monteith pour l'évapotranspiration ? |
| 0.8807 | Quels sont les principaux phytosanitaires utilisés en agriculture ? |
| 0.8494 | Comment gérer la fertilisation organique en agriculture ? |
| 0.8411 | Quelle est la densité de semis recommandée pour l'arachide ? |
| 0.8532 | Comment améliorer un sol sableux pauvre en fertilité ? |
| 0.8775 | Quel est le rendement moyen de l'arachide au Sénégal selon la DAPSA ? |
| 0.8666 | Comment cultiver le niébé au Sénégal ? |
| 0.9178 | Quelle est la stratégie nationale de développement de la petite irrigation au Sénégal ? |
| 0.8617 | Quels sont les facteurs de dégradation des terres du bassin arachidier ? |

## Questions hors corpus (agricoles mais jamais ingérées)

| Similarité | Question |
|---|---|
| 0.8039 | Comment cultiver la vigne en Bourgogne ? |
| 0.7857 | Quelles sont les techniques d'élevage bovin laitier en Normandie ? |
| 0.7970 | Comment produire du café en Éthiopie ? |
| 0.8073 | Quelle est la meilleure race de poule pondeuse pour l'aviculture ? |
| 0.8091 | Comment cultiver le thé au Kenya ? |
| 0.8225 | Quelles sont les techniques de pisciculture en étang ? |
| 0.7641 | Comment fabriquer du fromage de chèvre artisanal ? |
| 0.7883 | Quelle est la réglementation européenne sur les OGM ? |
| 0.7681 | Comment cultiver des champignons de Paris en cave ? |
| 0.7741 | Quelles sont les techniques de permaculture urbaine à Paris ? |

## Résultat

min(couvertes) = 0.8353
max(non couvertes) = 0.8225

**Séparation nette entre les deux groupes.**

Seuil proposé : **0.8289**

(Ancienne valeur non calibrée dans rag.py::SEUIL_SIMILARITE : 0.75)
