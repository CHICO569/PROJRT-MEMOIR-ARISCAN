# Agriscan+

## Description

Agriscan+ est une application React/Vite conçue pour l’agriculture intelligente en zones tropicales et sahéliennes. Elle fournit un coffre à outils terrain complet pour analyser les sols, piloter des cultures, anticiper la météo et capitaliser les savoirs locaux.

### Fonctions principales détaillées

- **Accueil interactif**
  - Tableau de bord visuel avec accès direct aux outils les plus importants
  - Cartes de navigation rapide vers l’analyse des sols, la météo, le chat IA, les archives de savoir et le calculateur de densité
  - Indicateurs synthétiques pour mesurer l’état des parcelles et l’activité du jour

- **Authentification et gestion de compte**
  - Page de connexion sécurisée via Supabase
  - Inscription multi-étapes avec vérification par email OTP
  - Réinitialisation de mot de passe avec redirection vers `/reset-password`
  - Enregistrement des données utilisateur dans Supabase avec profil, rôle, KYC et historique

- **Profil agriculteur**
  - Vue détaillée du profil utilisateur avec nom, email, badge KYC et identifiant unique
  - Historique des connexions et sessions actives
  - Présentation de la sécurité des données et de la souveraineté des informations
  - Déconnexion simple et gestion de session

- **Analyse du sol**
  - Module principal de diagnostic des sols
  - Chargement d’un modèle Teachable Machine local depuis `public/my_model/`
  - Entrée de paramètres manuels (N, P, K, pH) ou analyse visuelle par photos
  - Choix de l’outil d’analyse : smartphone, drone, bras manuel
  - Sélection de région agricole spécifique (Kaolack, Thiès, Saint-Louis, etc.)
  - Résultat enrichi avec type de sol, nivellement de confiance, conseils pratiques et recommandations de cultures adaptées

- **Carte interactive**
  - Visualisation Leaflet des parcelles et des diagnostics de sol
  - Couleurs de zone pour indiquer la fertilité, les carences et les alertes
  - Popups renseignés avec pH, culture actuelle, statut de sol et actions recommandées
  - Filtres de couches pour l’humidité, l’historique des cultures et la fertilité

- **Chat AgriBot IA**
  - Assistant conversationnel puissant pour poser des questions agricoles
  - Interface bilingue français / wolof
  - Base de connaissances locale avec familles de cultures, maladies, maladies, irrigation et pratiques culturales
  - Utilise Google GenAI et des scripts locaux pour fournir des réponses rapides et contextuelles

- **Savoirs agricoles**
  - Bibliothèque riche d’articles, tutoriels et astuces pratiques
  - Contenus sur la gestion de l’eau, les bio-pesticides, la rotation des cultures, la conservation et les techniques traditionnelles locales
  - Visualisation de ressources structurées, avec catégories et filtres

- **Météo locale**
  - Petite carte sur l'accueil : température et condition actuelles de Kaolack (Open-Meteo)
  - Mesures de température, humidité, vent, pluie et conditions climatiques
  - Conseils agricoles générés par IA pour l’irrigation, la protection contre le vent et l’atténuation de l’Harmattan

- **Calculateur de densité**
  - Outil d’optimisation des surfaces de semis
  - Paramétrage de longueur, largeur et culture
  - Calcul automatique du nombre de plants et de la masse de semence nécessaire
  - Estimation de la densité de semis et des distances entre plants
  - Recommandations de rotation et de quantité de matériel

- **Administration / Dashboard avancé**
  - Page de gestion réservée via la route `/admis`
  - Interface de suivi des contenus de formation et des modules d’apprentissage
  - Possibilité de simuler un LMS interne, avec progrès et badges de compétences
  - Enrichissement des contenus par IA pour des cours premium et des masterclasses

### Vision produit

Agriscan+ ne se limite pas à une application de suivi : c’est un assistant agronomique digital qui combine cartographie, IA, analyse de sol et savoirs locaux pour aider les agriculteurs à prendre des décisions éclairées et durables.

### Flux de travail terrain

- L’agriculteur active le GPS sur son mobile pour tracer la parcelle.
- Il marche aux quatre coins du champ : AgriScan+ enregistre automatiquement le périmètre.
- Des waypoints sont générés pour définir la trajectoire de vol du drone.
- En mode grand champ, le drone décolle, survole la parcelle et prend des photos section par section (25m×25m), puis revient au point de départ.
- En parallèle ou ensuite, l’agriculteur implante manuellement le bras mécanique et place le capteur 8-en-1 dans le sol.
- Les deux sources de données sont envoyées à Supabase.
- Le système réalise une analyse combinatoire entre les images du drone et les mesures du capteur.
- Une carte de fertilité par zone est produite et l’agriculteur reçoit une recommandation précise.

### Modes d’usage

- **Pilotage automatique** : le drone vole selon les waypoints générés par le tracé GPS et couvre toute la parcelle de manière systématique.
- **Pilotage manuel** : l’agriculteur pilote lui-même le drone avec sa télécommande, prend les photos des zones précises qui l’intéressent, et choisit les points à analyser.
- **Petite parcelle / surface réduite** : pas besoin d’un drone ni de bras mécanique complexe. L’agriculteur peut prendre seulement quelques photos de la parcelle et implanter le capteur 8-en-1 là où il veut pour obtenir une analyse rapide.
- La logique reste la même : regroupement des informations, analyse combinatoire, recommandations.

L’application est conçue pour être exécutée localement avec Vite sur le port `3001`.

---

## État actuel

- Application démarrée avec succès localement.
- URL locale active : `http://localhost:3001/`
- Dépendances installées avec : `npm install --legacy-peer-deps`
- Configuration de port fournie par `vite.config.ts`.

---

## Prérequis

1. Node.js 18+ (testé avec `v22.19.0`)
2. npm 10+ (testé avec `10.9.3`)
3. Accès internet pour télécharger les dépendances et utiliser Supabase/GenAI

---

## Installation locale

1. Ouvrez un terminal dans le dossier du projet `c:\agriscan+`
2. Installez les dépendances :

   ```bash
   npm install --legacy-peer-deps
   ```

   > Ce projet utilise `--legacy-peer-deps` pour contourner un conflit de dépendances entre `@teachablemachine/image` et `@tensorflow/tfjs`.

3. Créez ou mettez à jour le fichier `.env.local` à la racine du projet.
4. Ajoutez les variables suivantes :

   ```env
   VITE_GEMINI_API_KEY=your_google_genai_api_key
   VITE_GEMINI_PROJECT_ID=your_google_project_id
   VITE_SUPABASE_URL=https://your-instance.supabase.co
   VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
   ```

5. Lancez le serveur local :

   ```bash
   npm run dev
   ```

6. Ouvrez `http://localhost:3001/` dans votre navigateur.

---

## Scripts disponibles

- `npm run dev` : démarre le serveur de développement Vite
- `npm run build` : construit l’application pour la production
- `npm run preview` : prévisualise la build localement

---

## Variables d’environnement utilisées

Le projet charge les variables via Vite et `vite.config.ts` :

- `VITE_GEMINI_API_KEY` ou `VITE_API_KEY` : clé Google GenAI
- `VITE_GEMINI_PROJECT_ID` : identifiant du projet Google
- `VITE_SUPABASE_URL` : URL de l’instance Supabase
- `VITE_SUPABASE_ANON_KEY` : clé publique Supabase

`vite.config.ts` expose également :
- `process.env.API_KEY`
- `process.env.VITE_API_KEY`
- `__API_KEY__`

---

## Structure principale

- `App.tsx` : application principale et routage
- `index.tsx` : montage React
- `supabaseClient.ts` : configuration client Supabase
- `vite.config.ts` : configuration Vite et définition des clés
- `pages/` : pages de l’application
- `components/` : composants réutilisables
- `public/my_model/` : modèle local pour certaines détections
- `server/`, `frontend/backend/`, `utils/` : backends de support et utilitaires

---

## Routes principales

L’application expose les pages suivantes :

- `/` : Accueil
- `/auth` : Authentification
- `/reset-password` : Réinitialisation de mot de passe
- `/savoirs` : Connaissances agricoles
- `/analyse-sol` : Analyse du sol
- `/profile` : Profil utilisateur
- `/chat` : Chat IA
- `/carte` : Carte interactive
- `/calculateur` : Calculateur de densité
- `/admis` : Tableau de bord administrateur

---

## Fonctionnalités clés

- Authentification et session avec Supabase
- Chat IA via Google GenAI
- Analyse de sol et sauvegarde des données
- Carte interactive Leaflet avec React Leaflet
- Scanner QR/code-barres via `html5-qrcode`
- Animations et transitions avec `framer-motion`
- Composant assistant vocal

---

## Problèmes connus

- `npm install` peut requérir `--legacy-peer-deps` à cause du conflit `@teachablemachine/image` / `@tensorflow/tfjs`.
- Si le serveur n’ouvre pas `http://localhost:3001/`, vérifiez que le port est libre.
- Si Supabase ne se connecte pas, vérifiez les valeurs `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY`.

---

## Sécurité

- Ne publiez jamais votre `.env.local` dans un dépôt public.
- Les clés présentes dans `.env.local` sont sensibles et doivent rester privées.
- Ajoutez `.env.local` au `.gitignore` si nécessaire.

---

## Déploiement

1. Construisez le projet :
   ```bash
   npm run build
   ```
2. Prévisualisez la build :
   ```bash
   npm run preview
   ```

Servez ensuite le dossier `dist` sur un serveur de fichiers statique ou une plateforme d’hébergement.

---

## Résumé immédiat

- Application locale accessible à `http://localhost:3001/`
- Dépendances installées avec succès via `npm install --legacy-peer-deps`
- Le projet est prêt à être modifié et déployé
