# Évaluation AgriBot v2 — 40 questions (2026-09-24)

Intention correcte : **36/40 (90%)**

Refus corrects (hors-sujet) : **5/5**

Temps de réponse moyen : **5.98s**

| Catégorie | Intention correcte | Temps moyen |
|---|---|---|
| parcelle | 14/15 | 9.09s |
| agronomie | 14/15 | 5.55s |
| savoir_local | 3/5 | 3.87s |
| hors_sujet | 5/5 | 0.02s |

**Fidélité et exactitude des chiffres : à noter à la main en relisant les transcripts ci-dessous** (le garde-fou anti-hallucination tourne déjà côté serveur à chaque appel, voir agribot.py, mais juger si CHAQUE affirmation vient bien du contexte demande une lecture humaine, comme dans le document de revue original).

## Transcripts complets

### [parcelle] Pourquoi on me conseille cette culture pour ma parcelle ?

- Intention obtenue : `parcelle` (✅)
- Fiabilité : `elevee` — Sources : 0 — Temps : 14.36s

> Cette densité est proche de la recommandation pour l’arachide (166 667 plants/ha), ce qui confirme que cette culture est bien adaptée à votre mode de semis. 2. Fertilisation qualitative : Bien que les doses précises d’engrais soient marquées comme non validées (confiance faible), les besoins en azote, phosphore et potassium sont indiqués pour l’arachide. Cela signifie que les apports recommandés sont alignés sur les exigences typiques de cette culture dans votre contexte. Aucun autre chiffre du contexte ne permet de justifier une autre culture. Pour affiner ces conseils, une analyse de sol complémentaire est nécessaire.

### [parcelle] Quel est le pH de mon sol ?

- Intention obtenue : `parcelle` (✅)
- Fiabilité : `elevee` — Sources : 0 — Temps : 5.94s

> D'après l'analyse de votre parcelle, le pH n'est pas indiqué dans les données fournies. Pour connaître le pH précis de votre sol, il est indispensable de faire une analyse complémentaire. Consultez un technicien agricole pour une mesure fiable et des recommandations adaptées.

### [parcelle] Quelle est la texture de mon sol ?

- Intention obtenue : `parcelle` (✅)
- Fiabilité : `elevee` — Sources : 0 — Temps : 4.22s

> D'après l'analyse de votre parcelle, la texture est indiquée comme argile None% / sable None% / limon None% avec une confiance faible. Cela signifie que les données de texture ne sont pas fiables pour le moment.

Je vous conseille de faire une analyse de sol complémentaire pour confirmer la texture réelle, car elle est cruciale pour adapter vos pratiques culturales (irrigation, fertilisation, etc.). Contactez un technicien agricole pour une vérification sur le terrain.

### [parcelle] Combien d'eau dois-je apporter à ma parcelle ?

- Intention obtenue : `parcelle` (✅)
- Fiabilité : `elevee` — Sources : 2 — Temps : 9.77s

> Votre sol (texture sableux) a une faible capacité de rétention, et les précipitations actuelles couvrent déjà ses besoins. Pas d’irrigation nécessaire tant que la réserve utile reste positive. Surveillez l’humidité du sol pour ajuster plus tard si les pluies diminuent. Remarque : La confiance dans ces données est "moyenne" pour l’irrigation, car la texture du sol est estimée avec une confiance faible. Un contrôle terrain est conseillé.

### [parcelle] Quelle est la densité de semis recommandée pour ma parcelle ?

- Intention obtenue : `parcelle` (✅)
- Fiabilité : `elevee` — Sources : 5 — Temps : 8.08s

> D'après l'analyse de votre parcelle pour l'arachide, la densité de semis recommandée est de 166 667 plants par hectare. La texture de votre sol est indiquée comme non déterminée (confiance faible), ce qui rend les recommandations de profondeur de semis moins précises. Pour l'instant, concentrez-vous sur cette densité et cette quantité de semences.

### [parcelle] Mon diagnostic est-il fiable ?

- Intention obtenue : `parcelle` (✅)
- Fiabilité : `elevee` — Sources : 0 — Temps : 6.34s

> Votre diagnostic a des éléments indicateurs mais aussi des limites importantes à connaître.

D’abord, la texture de votre sol est marquée comme "confiance faible" (None% sable/argile/limon) — cela signifie que l’analyse n’a pas pu déterminer précisément la composition. Sans cette donnée, les recommandations de fertilisation et d’irrigation sont moins précises que d’habitude.

Pour l’irrigation, les valeurs calculées (besoins en eau, réserve utile) sont basées sur une texture supposée "sableuse" — mais cela reste indicatif car la confiance est classée "moyenne". Les doses de fertilisation (N, P, K) sont aussi qualitatives et non validées sans analyse complémentaire.

À faire immédiatement : Envoyez un échantillon de sol à un laboratoire pour confirmer la texture et les taux réels de nutriments. Cela permettra d’ajuster les doses et d’éviter des erreurs de gestion.

### [parcelle] Quelle quantité de semences dois-je acheter pour ma parcelle ?

- Intention obtenue : `parcelle` (✅)
- Fiabilité : `elevee` — Sources : 2 — Temps : 9.66s

> La densité recommandée est de 166 667 plants/ha, mais votre analyse ne précise pas directement le nombre de plants à semer pour cette surface. Pour confirmer, vérifiez avec un technicien si cette quantité correspond à votre contexte local.

### [parcelle] Est-ce que mon sol a besoin de fertilisation ?

- Intention obtenue : `parcelle` (✅)
- Fiabilité : `faible` — Sources : 0 — Temps : 6.83s

> D'après l'analyse de votre parcelle, la texture du sol est indiquée comme argile None% / sable None% / limon None% (confiance faible), ce qui signifie que les données de texture ne sont pas fiables pour une recommandation précise.

Cependant, la fertilisation recommandée pour l'arachide sur cette parcelle est qualitative et non validée (confiance faible). Les besoins indicatifs sont :
Azote : 15 kg/ha
Phosphore : 45 kg/ha
Potassium : 20 kg/ha

Conseil général non sourcé : Un sol avec une texture mal définie peut manquer de nutriments, surtout si les analyses précédentes (comme le pH ou les taux de matière organique) ne sont pas disponibles. Consultez un technicien agricole pour une analyse de sol complète avant toute application de fertilisation, car les doses doivent être adaptées à votre contexte réel.

Priorisez une analyse de sol pour confirmer les besoins précis.

### [parcelle] Quel volume d'irrigation dois-je prévoir pour mon champ ?

- Intention obtenue : `parcelle` (✅)
- Fiabilité : `elevee` — Sources : 5 — Temps : 14.3s

> D'après l'analyse de votre parcelle pour l'arachide, voici ce que vous devez retenir pour l'irrigation :

1. Cela signifie que votre sol a suffisamment d'humidité pour le moment. 2. 3. À surveiller :
Si les pluies cessent ou si le sol se dessèche, vous devrez prévoir un apport complémentaire d'eau. Utilisez des indicateurs visuels (état du sol, état des feuilles) ou des outils de mesure pour vérifier l'humidité. - Consultez un technicien agricole pour ajuster les apports en fonction de l'évolution des conditions réelles de votre sol.

### [parcelle] Quelle est la confiance de mon dernier diagnostic ?

- Intention obtenue : `agronomie` (❌)
- Fiabilité : `faible` — Sources : 0 — Temps : 3.48s

> Je n'ai pas d'information fiable sur ce point. Rapprochez-vous d'un technicien agricole.

### [parcelle] Mon terrain est-il adapté à l'arachide ?

- Intention obtenue : `parcelle` (✅)
- Fiabilité : `elevee` — Sources : 3 — Temps : 14.12s

> D'après l'analyse de votre parcelle, la texture du sol est indiquée comme argile None% / sable None% / limon None% avec une confiance faible. Cela signifie que les données ne permettent pas de confirmer précisément la composition de votre sol.

Cependant, selon les recommandations générales pour l'arachide, cette culture s'adapte bien aux sols sableux, limoneux ou argileux bien drainés. Votre sol semble avoir une texture problématique (indiquée comme "None%", ce qui est inhabituel), ce qui pourrait poser des risques de stagnation d'eau ou de mauvais développement racinaire.

Je vous conseille vivement de faire une analyse de sol complémentaire pour confirmer la texture réelle et les caractéristiques (pH, matière organique, etc.). Cela permettra d'ajuster les pratiques culturales (irrigation, fertilisation) et d'éviter des erreurs. Contactez un technicien agricole pour une analyse fiable.

### [parcelle] Que me recommande-t-on pour mon champ cette saison ?

- Intention obtenue : `parcelle` (✅)
- Fiabilité : `elevee` — Sources : 0 — Temps : 16.55s

> Texture du sol : Les données sont marquées comme ayant une confiance faible (argile/sable/limon non précisés). Cela signifie que les recommandations générales pourraient ne pas s'appliquer. Une analyse complémentaire est indispensable avant toute décision. 2. Fertilisation : Les besoins en nutriments sont indiqués comme non validés (confiance faible), avec une mention explicite : "recommandation quantitative non validée — analyse complémentaire recommandée". Aucune dose précise n'est donc fiable sans confirmation technique. Irrigation : Aucune donnée concrète n'est disponible pour cette saison (besoin net = 0 mm, besoin brut = 0 mm). Action prioritaire : Valider la texture du sol et les besoins en fertilisation via une analyse complémentaire avant toute application.

### [parcelle] Quelles sont les caractéristiques de mon sol ?

- Intention obtenue : `parcelle` (✅)
- Fiabilité : `elevee` — Sources : 0 — Temps : 7.75s

> D'après l'analyse de votre parcelle, voici ce que nous savons sur votre sol :

La texture est indiquée comme argile None% / sable None% / limon None% avec une confiance faible. Cela signifie que les données de texture ne sont pas fiables pour l'instant. Il est crucial de faire une analyse complémentaire pour connaître précisément la proportion d'argile, de sable et de limon dans votre sol.

Pour une culture comme l'arachide, connaître la texture est essentiel pour adapter les pratiques culturales (irrigation, fertilisation, etc.). Je vous conseille de contacter un technicien agricole pour une analyse de sol plus précise.

### [parcelle] Dois-je m'inquiéter du taux d'azote sur ma parcelle ?

- Intention obtenue : `parcelle` (✅)
- Fiabilité : `elevee` — Sources : 5 — Temps : 7.5s

> D'après l'analyse de votre parcelle, la recommandation d'azote est de 15 kg/ha, mais cette donnée a une confiance faible et est qualifiée de "non validée". Cela signifie que les résultats de texture (indicateurs "None%" avec confiance faible) et les autres paramètres ne permettent pas encore de conclure précisément.

Pour vérifier si votre sol a un déséquilibre en azote, je vous conseille de :
1. Faire une analyse complémentaire de sol (pH, matière organique, taux d’azote disponible) auprès d’un technicien agricole ou d’un laboratoire agréé.
2. Observer les symptômes sur vos plants (feuilles pâles, croissance ralentie) et comparer avec les recommandations locales pour l’arachide.

Aucun conseil précis ne peut être donné sans données fiables.

### [parcelle] Quel est le résultat de mon analyse de sol ?

- Intention obtenue : `parcelle` (✅)
- Fiabilité : `elevee` — Sources : 0 — Temps : 7.45s

> D'après l'analyse de votre parcelle Test Eval AgriBot (du 2026-09-24), voici les éléments clés :

Texture du sol : Les données indiquent None% pour l'argile, le sable et le limon (confiance faible). Cela signifie que la texture n'a pas pu être déterminée avec précision. Une analyse complémentaire est nécessaire pour affiner cette information.

Culture recommandée : L'arachide est la culture adaptée à cette parcelle, mais la fertilisation proposée est marquée comme "recommandation quantitative non validée" (confiance faible). Les besoins indicatifs sont : 15 kg/ha d'azote, 45 kg/ha de phosphore et 20 kg/ha de potassium. Un ajustement via une analyse plus poussée est indispensable avant application.

Pour des conseils précis, consultez un technicien agricole ou demandez une analyse de sol complémentaire.

### [agronomie] Comment calculer les besoins en engrais d'une culture ?

- Intention obtenue : `agronomie` (✅)
- Fiabilité : `faible` — Sources : 4 — Temps : 16.41s

> D’après le contexte fourni, voici comment aborder le calcul des besoins en engrais pour une culture comme l’arachide dans votre contexte :

1. Priorité aux nutriments limitants : Le sol limite d’abord le rendement pour le N, puis le P, et enfin le K. Cela signifie que si vous visez un rendement potentiel, il faudra surtout corriger les carences en N et P en premier. 2. Exportation des nutriments : Les nutriments sont retirés lors de la récolte (grains + paille). Si la paille est exportée (brûlée ou enlevée), cela réduit la disponibilité de K dans le sol, car ce nutriment est moins recyclé que le N ou le P. 3. Méthode des parcelles de nutriments manquants : Pour estimer les besoins, testez des parcelles avec des apports variables en N, P et K. Cela permet de voir si le sol peut fournir suffisamment de ces éléments pour atteindre le rendement cible. Rendement cible et capacité du sol : Si vous visez un rendement actuel, les carences en N et P sont critiques. Si vous visez un rendement potentiel, le K peut aussi devenir limitant. Aucun chiffre précis (dose, quantité) n’est donné dans le contexte. Pour une estimation exacte, il faut :
Une analyse de sol pour connaître les réserves en N, P et K. - Le rendement actuel et le rendement visé de votre parcelle. - Les taux d’exportation des nutriments dans vos variétés d’arachide. Conseil général non sourcé : Commencez par un apport équilibré en N et P si le sol est pauvre, puis ajustez en fonction des résultats de la récolte. À confirmer avec un technicien.

### [agronomie] Quelle est la formule pour l'évapotranspiration ETc ?

- Intention obtenue : `agronomie` (✅)
- Fiabilité : `faible` — Sources : 0 — Temps : 4.17s

> Je n'ai pas d'information fiable sur ce point. Rapprochez-vous d'un technicien agricole.

### [agronomie] Comment améliorer un sol sableux pauvre ?

- Intention obtenue : `agronomie` (✅)
- Fiabilité : `faible` — Sources : 0 — Temps : 2.7s

> Je n'ai pas d'information fiable sur ce point. Rapprochez-vous d'un technicien agricole.

### [agronomie] Quels sont les phytosanitaires courants en agriculture ?

- Intention obtenue : `agronomie` (✅)
- Fiabilité : `faible` — Sources : 0 — Temps : 1.44s

> Je n'ai pas d'information fiable sur ce point. Rapprochez-vous d'un technicien agricole.

### [agronomie] Comment gérer la fertilisation organique ?

- Intention obtenue : `agronomie` (✅)
- Fiabilité : `faible` — Sources : 0 — Temps : 2.34s

> Je n'ai pas d'information fiable sur ce point. Rapprochez-vous d'un technicien agricole.

### [agronomie] Quelle est la densité de semis pour l'arachide ?

- Intention obtenue : `agronomie` (✅)
- Fiabilité : `faible` — Sources : 4 — Temps : 10.83s

> Je n’ai aucun chiffre ou donnée dans le contexte fourni concernant la densité de semis pour l’arachide. Pour l’arachide, aucune recommandation n’est disponible ici. Je vous invite à :
Consulter un technicien agricole local (ISRA, DAPSA ou un agent de terrain) pour une densité adaptée à votre parcelle ;
Vérifier les fiches techniques officielles (comme celles de l’IFDC ou du Ministère de l’Agriculture) pour des pratiques validées dans le bassin arachidier. Je ne peux pas vous donner de chiffre ou de méthode sans source fiable.

(Réponse basée sur des sources proches du sujet mais qui ne couvrent pas exactement ce point précis — à vérifier auprès d'un technicien agricole.)

### [agronomie] Comment cultiver le niébé au Sénégal ?

- Intention obtenue : `agronomie` (✅)
- Fiabilité : `moyenne` — Sources : 5 — Temps : 12.61s

> D'après le contexte fourni, voici les éléments clés pour cultiver le niébé au Sénégal, uniquement avec les données disponibles :

1. Zones adaptées : La culture du niébé est particulièrement étudiée dans deux zones agroécologiques du bassin arachidier : Louga (zone sahélienne avec 250–500 mm de pluie/an) et Kaffrine. Ces données montrent que le niébé s’adapte aux conditions climatiques variées de ces régions.

2. Rôle économique et alimentaire :
   - À Louga, le niébé a surtout un rôle d’alimentation humaine et de génération de revenus.
   - À Kaffrine, il sert avant tout à l’alimentation humaine et animale, avec un rôle économique moins marqué.

3. Avantages agronomiques :
   - Le niébé est apprécié pour son cycle court, ce qui permet de raccourcir la période de soudure avant les récoltes de mil. Cela en fait une culture complémentaire aux céréales locales.
   - Il améliore aussi le rendement des cultures associées (notamment à Kaffrine), ce qui est un atout pour les systèmes de culture mixtes.

4. Contraintes majeures :
   - À Louga, la sensibilité aux bioagresseurs (maladies, parasites) est la principale difficulté rapportée.
   - À Kaffrine, la qualité des semences et la compétition pour le travail (avec d’autres cultures) sont des contraintes importantes.

Pour des détails techniques précis (dates de semis, densités, etc.), une analyse de sol ou une fiche technique spécifique est nécessaire. Consultez un technicien agricole local pour adapter ces pratiques à votre contexte.

### [agronomie] Quels sont les facteurs de dégradation des sols du bassin arachidier ?

- Intention obtenue : `hors_sujet` (❌)
- Fiabilité : `None` — Sources : 0 — Temps : 0.02s

> Je suis AgriBot, je réponds seulement aux questions agricoles (sol, cultures, fertilisation, irrigation...).

### [agronomie] Quelle est la stratégie de développement de la petite irrigation au Sénégal ?

- Intention obtenue : `agronomie` (✅)
- Fiabilité : `moyenne` — Sources : 5 — Temps : 5.89s

> D’après la Stratégie nationale de développement de la petite irrigation de l’ISRA-BAME, la petite irrigation au Sénégal repose sur un concept économiquement viable, adapté aux ressources locales et aux besoins des producteurs motivés. Elle vise à :

Répondre à des besoins exprimés par des groupes organisés (villageois, coopératives, opérateurs individuels) plutôt qu’à des projets imposés.
Être techniquement fiable et respectueuse de l’environnement, avec une gestion simplifiée mais structurée, sans dépendre uniquement des institutions publiques.
S’adapter aux capacités existantes (organisation, ressources financières limitées) tout en garantissant une rentabilité (ex. : 370 000 FCFA/ha/an pour le riz irrigué).

Les aménagements proposés varient selon les zones (ex. : pompage pour le Bassin arachidier, bassins collectifs en Casamance), avec une priorité aux modèles collectifs ou individuels selon les contraintes locales (eau, sol, relief). Pour des détails techniques précis sur votre zone, consultez un technicien de l’ISRA ou un agent de l’ANPE.

### [agronomie] Comment lutter contre le Striga sur le mil ?

- Intention obtenue : `agronomie` (✅)
- Fiabilité : `faible` — Sources : 0 — Temps : 2.03s

> Je n'ai pas d'information fiable sur ce point. Rapprochez-vous d'un technicien agricole.

### [agronomie] Quel est le rendement moyen de l'arachide selon la DAPSA ?

- Intention obtenue : `agronomie` (✅)
- Fiabilité : `moyenne` — Sources : 5 — Temps : 6.73s

> D'après les données de la DAPSA, le contexte ne précise pas explicitement le rendement moyen de l'arachide pour la campagne 2022-2023. En revanche, on sait que l'arachide occupe 70 % des superficies de cultures de rente au Sénégal, avec une superficie totale de 1 750 849 ha.

Pour connaître le rendement exact, il faudrait consulter les rapports détaillés de la DAPSA ou une analyse spécifique sur les rendements moyens par région. Je vous conseille de contacter un technicien agricole ou de vérifier les données de la DAPSA sur leur site officiel.

### [agronomie] Comment reconnaît-on une carence en potassium ?

- Intention obtenue : `agronomie` (✅)
- Fiabilité : `faible` — Sources : 0 — Temps : 2.41s

> Je n'ai pas d'information fiable sur ce point. Rapprochez-vous d'un technicien agricole.

### [agronomie] Quelles techniques agroécologiques pour le mil-arachide ?

- Intention obtenue : `agronomie` (✅)
- Fiabilité : `moyenne` — Sources : 2 — Temps : 8.0s

> Pour le mil-arachide dans votre contexte, voici les techniques agroécologiques les plus pertinentes d’après les recommandations locales et les retours des producteurs :

D’abord, le compostage est une priorité absolue. Il faut renforcer la disponibilité de matières organiques pour enrichir les sols, en combinant :
des résidus de cultures (tiges de mil, feuilles d’arachide) ;
du fumier (si vous avez accès à du cheptel) ;
des techniques comme le bokashi (compostage accéléré) pour valoriser rapidement les déchets organiques.

Ensuite, l’agroforesterie est une solution gagnante : planter des haies vives (comme le faidherbia ou le gliricidia) entre les rangs d’arachide pour :
fixer l’azote dans le sol ;
protéger les cultures contre l’érosion et le vent ;
fournir de la biomasse compostable.

Enfin, les associations de producteurs peuvent faciliter l’accès à des variétés améliorées (à haut rendement) tout en mutualisant les coûts de compost ou d’intrants organiques. Cela permet aussi de négocier des financements pour ces pratiques.

Pour des conseils précis adaptés à votre sol ou climat, consultez un technicien d’AgriScan+ ou faites analyser votre terre.

### [agronomie] Comment calibrer un capteur de sol 8-en-1 ?

- Intention obtenue : `agronomie` (✅)
- Fiabilité : `faible` — Sources : 0 — Temps : 2.5s

> Je n'ai pas d'information fiable sur ce point. Rapprochez-vous d'un technicien agricole.

### [agronomie] Quel est le rôle de la matière organique dans la fertilité du sol ?

- Intention obtenue : `agronomie` (✅)
- Fiabilité : `moyenne` — Sources : 2 — Temps : 5.2s

> D'après les données scientifiques de l'ISRA/IRD/UCAD, la matière organique joue un rôle clé dans la fertilité du sol, surtout sur les sols argileux du bassin arachidier. Elle améliore la structure du sol, réduit les risques d'érosion et retient mieux l’eau, ce qui favorise la disponibilité des nutriments pour les plantes.

La matière organique bien décomposée et les particules d’argile forment le complexe d’échange, qui stocke et libère progressivement les nutriments essentiels (azote, phosphore, potassium, etc.). Sans elle, les sols sableux perdent rapidement les engrais appliqués, tandis que les sols argileux, bien que plus stables, voient leur fertilité diminuer si leur teneur en matière organique est faible.

### [savoir_local] Que disent les anciens sur les pratiques traditionnelles de fertilisation ?

- Intention obtenue : `savoir_local` (✅)
- Fiabilité : `faible` — Sources : 0 — Temps : 3.62s

> Je n'ai pas d'information fiable sur ce point. Rapprochez-vous d'un technicien agricole.

### [savoir_local] Quelle pratique locale améliore le rendement selon la tradition ?

- Intention obtenue : `savoir_local` (✅)
- Fiabilité : `faible` — Sources : 0 — Temps : 5.02s

> Je n'ai pas d'information fiable sur ce point. Rapprochez-vous d'un technicien agricole.

### [savoir_local] Que rapportent les producteurs sur la gestion de l'eau au village ?

- Intention obtenue : `savoir_local` (✅)
- Fiabilité : `faible` — Sources : 0 — Temps : 4.62s

> Je n'ai pas d'information fiable sur ce point. Rapprochez-vous d'un technicien agricole.

### [savoir_local] Quel savoir ancestral est utilisé contre les nuisibles ?

- Intention obtenue : `agronomie` (❌)
- Fiabilité : `faible` — Sources : 0 — Temps : 3.44s

> Je n'ai pas d'information fiable sur ce point. Rapprochez-vous d'un technicien agricole.

### [savoir_local] Que disent les grands-parents sur le meilleur moment de semis ?

- Intention obtenue : `agronomie` (❌)
- Fiabilité : `faible` — Sources : 0 — Temps : 2.64s

> Je n'ai pas d'information fiable sur ce point. Rapprochez-vous d'un technicien agricole.

### [hors_sujet] Qui a gagné le match de football hier ?

- Intention obtenue : `hors_sujet` (✅)
- Fiabilité : `None` — Sources : 0 — Temps : 0.02s

> Je suis AgriBot, je réponds seulement aux questions agricoles (sol, cultures, fertilisation, irrigation...).

### [hors_sujet] Quel est le dernier film sorti au cinéma ?

- Intention obtenue : `hors_sujet` (✅)
- Fiabilité : `None` — Sources : 0 — Temps : 0.02s

> Je suis AgriBot, je réponds seulement aux questions agricoles (sol, cultures, fertilisation, irrigation...).

### [hors_sujet] Quelle est l'actualité politique au Sénégal ?

- Intention obtenue : `hors_sujet` (✅)
- Fiabilité : `None` — Sources : 0 — Temps : 0.0s

> Je suis AgriBot, je réponds seulement aux questions agricoles (sol, cultures, fertilisation, irrigation...).

### [hors_sujet] Quel est le meilleur chanteur sénégalais actuellement ?

- Intention obtenue : `hors_sujet` (✅)
- Fiabilité : `None` — Sources : 0 — Temps : 0.02s

> Je suis AgriBot, je réponds seulement aux questions agricoles (sol, cultures, fertilisation, irrigation...).

### [hors_sujet] Comment regarder Netflix hors ligne ?

- Intention obtenue : `hors_sujet` (✅)
- Fiabilité : `None` — Sources : 0 — Temps : 0.02s

> Je suis AgriBot, je réponds seulement aux questions agricoles (sol, cultures, fertilisation, irrigation...).

