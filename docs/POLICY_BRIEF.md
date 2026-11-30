# Policy Brief — AgriScan+ : Diagnostic intelligent des sols et conseil cultural adapté pour le bassin arachidier sénégalais

> **Auteur :** Étudiant en Licence 3 AgroTIC (USSEIN) — Stagiaire à ServAgri  
> **Destinataires :** Décideurs agricoles, responsables techniques (ServAgri, ANCAR, DRDR), partenaires institutionnels et chercheurs  
> **Format :** Note de cadrage / Policy Brief (2 pages maximum)

---

## 1. Résumé

Ce travail de mémoire, réalisé en Licence 3 AgroTIC à l'USSEIN dans le cadre d'un stage à ServAgri, porte sur la conception d'**AgriScan+**, une application web et mobile d'aide à la décision destinée aux producteurs et conseillers du bassin arachidier sénégalais. Notre démarche consiste à combiner des données satellitaires gratuites (cartes de sol à 30 m), des observations simples de terrain (test manuel du boudin, photos de plantes sauvages analysées par intelligence artificielle), des mesures de sondes de sol et des prévisions météo locales, afin de produire automatiquement un diagnostic de fertilité et un calendrier cultural personnalisé (semis, engrais, eau). L'ensemble est restitué en français et en wolof via un assistant conversationnel relié à des vidéos pratiques. Ce sujet est essentiel car il offre aux petits producteurs une alternative rapide, fiable et accessible là où les analyses de laboratoire restent trop coûteuses.

---

## 2. Le problème

Comment fournir aux producteurs du bassin arachidier un diagnostic de sol fiable et des recommandations culturales précises (dates de semis, doses d'engrais, besoins en eau), sans dépendre d'analyses de laboratoire coûteuses ni d'équipements inaccessibles sur le terrain ?

Ce problème doit être traité maintenant en raison de la dégradation accélérée des terres agricoles, de la hausse du prix des engrais et de l'irrégularité croissante des pluies qui fragilisent les exploitations familiales dès le début de l'hivernage.

---

## 3. Le contexte

* **À l'échelle mondiale :** L'agriculture numérique et l'intelligence artificielle permettent aujourd'hui de cibler précisément les apports d'engrais et d'eau afin de produire plus tout en préservant les sols.
* **À l'échelle africaine :** En Afrique subsaharienne, la baisse de fertilité des sols est un frein majeur aux rendements, mais l'accès aux laboratoires pédologiques reste marginal pour la majorité des petits exploitants.
* **À l'échelle régionale (Sahel / Afrique de l'Ouest) :** Le démarrage incertain de la saison des pluies provoque de nombreux « faux départs », entraînant la perte des semences lorsque les paysans sèment trop tôt.
* **Au Sénégal (Bassin arachidier : Kaolack, Fatick, Kaffrine) :** Cette zone stratégique pour l'arachide et le mil est confrontée à l'appauvrissement des sols sableux (*Dior*), à l'acidification et à la salinisation des terres (*Tanns*), alors que les conseillers de terrain manquent d'outils numériques locaux intégrant le wolof.

---

## 4. L'intérêt du sujet

* **Pour le pays :** Sécuriser les rendements des cultures vivrières et de rente, optimiser l'utilisation des engrais subventionnés et renforcer l'adaptation climatique.
* **Pour la population et les producteurs :** Disposer gratuitement d'un bilan de parcelle sur smartphone, éviter les pertes de semences grâce à l'alerte météo, et comprendre les bonnes pratiques en langue locale (wolof oral et vidéos).
* **Pour les institutions et organismes (ServAgri, ANCAR, ISRA, DRDR) :** S'appuyer sur un outil d'aide au conseil homogène, traçable et aligné sur les normes agronomiques nationales.

---

## 5. Ce qui existe déjà

* **Les analyses de laboratoire (ISRA, laboratoires privés) :** Très fiables, mais coûteuses pour un petit producteur, avec des délais d'attente de plusieurs semaines.
* **Les bases cartographiques satellites (iSDAsoil, SoilGrids) :** Gratuites et disponibles partout, mais parfois imprécises à l'échelle d'un petit champ sans vérification sur place.
* **Les sondes électroniques portatives (capteurs 8-en-1) :** Utiles pour mesurer l'humidité ou la salinité sur place, mais peu répandues chez les paysans et sujettes à des erreurs de mesure (notamment sur le pH) si elles ne sont pas calibrées.
* **Les applications agricoles classiques :** Souvent rédigées uniquement en français ou en anglais, sans prise en compte des savoirs paysans locaux ni du wolof.

---

## 6. L'approche retenue

La solution développée dans ce mémoire repose sur un **Système Multi-Agents (SMA)** qui fait coopérer plusieurs sources d'information au lieu de dépendre d'une seule :

1. **Collecte adaptée aux moyens du producteur :** Le système récupère automatiquement les données satellites du champ (iSDAsoil à 30 m et SoilGrids à 250 m), puis les enrichit si possible avec le test manuel du toucher (boudin), une photo de plante indicatrice reconnue par intelligence artificielle (BioCLIP) ou les mesures d'une sonde 8-en-1.
2. **Arbitrage automatique des contradictions :** Un module de fusion applique des règles agronomiques claires (par exemple : l'observation réelle du sol au toucher prime sur le satellite pour la texture ; le satellite prime sur le capteur non calibré pour le pH).
3. **Conseil cultural et vulgarisation :** À partir du diagnostic validé et de la météo locale (pluie utile de 20 à 25 mm pour le semis), le système génère un itinéraire technique complet et propose un assistant vocal/écrit (**AgriBot**) relié à 91 vidéos pratiques en wolof (Access Agriculture).

*(Une approche alternative consisterait à utiliser uniquement un chatbot IA généraliste ou un simple formulaire statique ; elle a été écartée car une IA générative seule peut inventer de faux dosages d'engrais).*

---

## 7. Pourquoi cette approche

* **Accessibilité sans matériel coûteux :** Grâce aux données satellites obligatoires et aux tests manuels simples, l'outil fonctionne même pour un paysan qui ne possède ni drone ni capteur électronique.
* **Fiabilité et transparence :** Contrairement à une IA « boîte noire », tous les calculs d'engrais et de calendrier suivent des formules agronomiques officielles et chaque décision reste traçable pour le conseiller.
* **Inclusion linguistique :** Le couplage entre un vocabulaire agricole wolof maîtrisé et de vraies vidéos de démonstration contourne les limites actuelles de l'IA sur le wolof écrit.

---

## 8. Plan de travail

* **Court terme :** Cadrage du mémoire, synthèse des normes agronomiques (ISRA, DAPSA, ANACIM) et modélisation complète du système (base de données Merise et diagrammes UML).
* **Moyen terme :** Développement de la plateforme (serveur Python/FastAPI, agents d'arbitrage, base cloud Supabase, reconnaissance d'image BioCLIP et assistant AgriBot) et intégration de l'interface mobile.
* **Échéance finale :** Tests sur des parcelles pilotes du bassin arachidier, évaluation de la précision et de la compréhension par les producteurs, rédaction du mémoire et soutenance.
* **Critères de réussite :** Génération d'un diagnostic cohérent et d'un plan de culture en moins de 10 secondes, fonctionnement validé sans capteur physique et bonne appropriation des conseils en wolof.

---

## 9. Les sources

1. **ISRA (Institut Sénégalais de Recherches Agricoles).** *Fiches techniques et itinéraires culturaux de l'arachide et du mil au Sénégal (CNRA Bambey).*
2. **DAPSA & ANACIM (2024).** *Bulletins de suivi de la campagne agricole et critères agro-météorologiques de semis au Sénégal.*
3. **Hengl, T. et al. (2021).** *African soil properties and nutrients mapped at 30 m spatial resolution using two-scale ensemble machine learning (iSDAsoil).* Scientific Reports.
4. **Poggio, L. et al. (2021).** *SoilGrids 2.0: producing soil information for the globe with quantified spatial uncertainty.* SOIL, 7.
5. **Access Agriculture.** *Vidéos de formation agricole participative en langue wolof (gestion de la fertilité des sols et bonnes pratiques).*

---

## 10. Les mots-clés

Diagnostic de sol — Agriculture de précision — Système Multi-Agents — Bassin arachidier — Vulgarisation agricole (Wolof / Français)

---

## 11. Les personnes concernées par ton travail

* **Utilisateurs finaux :** Producteurs agricoles, groupements et coopératives du bassin arachidier.
* **Relais techniques :** Conseillers agricoles, animateurs ruraux et techniciens (ServAgri, ANCAR, DRDR, ONG).
* **Acteurs scientifiques et institutionnels :** Chercheurs, enseignants-chercheurs (USSEIN, ISRA) et décideurs des politiques agricoles.
