
import React, { useState, useRef, useEffect } from 'react';
import { GoogleGenAI } from "@google/genai";
import { 
  Send, Bot, ArrowLeft, RefreshCw, AlertTriangle, Key, Database, 
  ChevronRight, Sprout, TreePine, LayoutGrid, HelpCircle, Bug, Droplets, 
  TrendingUp, TrendingDown, Wheat, X, Zap, Layers, LogOut, RotateCcw, ShieldCheck,
  Languages, Loader2, Info, CheckCircle2, FlaskConical, Calendar, Wind, User, Phone, ClipboardList, CloudRain, Thermometer,
  MessageCircle, Leaf
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import * as ReactRouterDOM from 'react-router-dom';
import { useAuth } from '../App';

const { useNavigate, useLocation } = ReactRouterDOM as any;
const MotionDiv = motion.div as any;

type Language = 'fr' | 'wo';

interface Message { 
  role: 'user' | 'model'; 
  text: string; 
  isMenu?: boolean;
  isFinalChoice?: boolean; 
}

// BASE DE DONNÉES ITK EXHAUSTIVE ET 100% OPÉRATIONNELLE
export const AGRIBOT_DB: Record<Language, Record<string, string>> = {
  fr: {
    // --- ARBORICULTURE ---
    'mangue_itk': '🌳 ITK COMPLET – MANGUE (Sénégal)\n• Sol: Profond, drainé, pH 5.5-7.\n• Eau: Modéré, irrigation en saison sèche cruciale pour la floraison.\n• Fertilisation: Fumier (20kg) + NPK 15-15-15 (1kg/arbre adulte) + Urée après la nouaison.\n• Plantation: Trous 60x60x60cm, espacement 10m x 10m.\n• Maladies: Mouche des fruits (Ceratitis), Anthracnose. Utiliser des pièges à phéromones.\n• Rendement: 50-150kg/arbre selon l\'âge.',
    'mangue_sol': '🌱 SOL (MANGUE) : Sol profond (>1.5m), bien drainé, sablo-limoneux. pH idéal entre 5.5 et 7. Supporte mal les sols salés.',
    'mangue_eau': '💧 EAU (MANGUE) : Arrosage 2 fois/semaine pour les jeunes plants. Pour les adultes, irrigation de soutien de décembre à mai.',
    'mangue_maladies': '🦠 MALADIES/RAVAGEURS (MANGUE) : Mouche des fruits, Cochenilles farineuses, Anthracnose. Solution : Neem ou traitement cuprique.',
    'mangue_rendement': '📈 RENDEMENT (MANGUE) : Verger moderne : 15 à 25 tonnes par hectare selon la densité.',

    'anacarde_itk': '🥜 ITK ANACARDE : Sols Dior (sableux). 8m x 8m. Très rustique. \n• Entretien : Taille de formation les 3 premières années, puis nettoyage sous le houppier.\n• Rendement : 10-15kg de noix brutes par arbre après 5-6 ans.',
    'anacarde_sol': '🌱 SOL (ANACARDE) : Très tolérant, préfère les sols sablo-limoneux bien drainés. Éviter les bas-fonds inondables.',
    'anacarde_eau': '💧 EAU (ANACARDE) : Besoins très faibles après établissement. Résiste bien à la sécheresse prolongée.',
    'anacarde_maladies': '🦠 MALADIES/RAVAGEURS (ANACARDE) : Punaises des pousses, Anthracnose des inflorescences. Traitement au soufre.',
    'anacarde_rendement': '📈 RENDEMENT (ANACARDE) : Environ 800kg à 1200kg par hectare en culture pure.',

    'agrumes_itk': '🍋 ITK AGRUMES : Sol fertile, pH 6-7. Greffage sur Citrange Carrizo ou Volkameriana. 6m x 4m.\n• Fertilisation : Riche en Potasse et Magnésium.\n• Rendement : 20-40 tonnes/ha.',
    'agrumes_sol': '🌱 SOL (AGRUMES) : Limono-sableux, riche en humus, sans calcaire actif excessif.',
    'agrumes_eau': '💧 EAU (AGRUMES) : Besoins réguliers toute l\'année. Irrigation goutte-à-goutte recommandée (60-80L/jour/arbre en saison chaude).',
    'agrumes_maladies': '🦠 MALADIES/RAVAGEURS (AGRUMES) : Cochenilles, Mineuse des feuilles, Tristeza. Traiter à l\'huile blanche bio.',
    'agrumes_rendement': '📈 RENDEMENT (AGRUMES) : 25 tonnes/ha en moyenne dans les Niayes.',

    'papaye_itk': '🍈 ITK PAPAYE : Semis pépinière (45j). 2m x 3m. Cycle court (récolte à 8-10 mois).\n• Fertilisation : Très exigeant en Azote et Potasse.\n• Rendement : 40-60 tonnes/ha.',
    'papaye_sol': '🌱 SOL (PAPAYE) : Très meuble, riche en matière organique, drainage parfait obligatoire (sensible à l\'asphyxie racinaire).',
    'papaye_eau': '💧 EAU (PAPAYE) : Besoins élevés et constants. Ne supporte pas le stress hydrique (chute des fleurs).',
    'papaye_maladies': '🦠 MALADIES/RAVAGEURS (PAPAYE) : Virose de la mosaïque (pucerons), Pourriture du collet.',
    'papaye_rendement': '📈 RENDEMENT (PAPAYE) : 30 à 50 fruits par plant par an.',

    'banane_itk': '🍌 ITK BANANE : Riche, profond. 3m x 2m. Gros apports de compost (40t/ha). \n• Entretien : Oeilleonnage régulier pour garder un seul rejet.\n• Rendement : 30-40 tonnes/ha.',
    'banane_sol': '🌱 SOL (BANANE) : Alluvial, profond, riche en humus, avec une bonne rétention en eau.',
    'banane_eau': '💧 EAU (BANANE) : Très gourmand. Irrigation quotidienne ou par submersion contrôlée (2000mm/an).',
    'banane_maladies': '🦠 MALADIES/RAVAGEURS (BANANE) : Cercosporiose (taches noires), Nématodes, Charançon du tronc.',
    'banane_rendement': '📈 RENDEMENT (BANANE) : 1 régime de 15-25kg par pied par cycle.',

    'cocotier_itk': '🥥 ITK COCOTIER : Sols sableux littoraux. 8m x 8m. Trou de 1m3 avec fumier.\n• Rendement : 50-100 noix/arbre/an selon la variété (Nain ou Grand).',
    'cocotier_sol': '🌱 SOL (COCOTIER) : Sableux, profond, nappe phréatique accessible (moins de 4m).',
    'cocotier_eau': '💧 EAU (COCOTIER) : Supporte les embruns, mais a besoin d\'eau douce pour une production optimale.',
    'cocotier_maladies': '🦠 MALADIES/RAVAGEURS (COCOTIER) : Jaunissement mortel, Oryctes (scarabée rhinocéros).',
    'cocotier_rendement': '📈 RENDEMENT (COCOTIER) : 8000 à 12000 noix par hectare.',

    // --- MARAICHAGE ---
    'tomate_itk': '🍅 ITK TOMATE : Pépinière (25j), repiquage 50x80cm. Tuteurage obligatoire.\n• Fertilisation : NPK 15-15-15 (400kg/ha) + Potasse lors de la nouaison.\n• Rendement : 30-60 tonnes/ha.',
    'tomate_sol': '🌱 SOL (TOMATE) : Léger, riche en humus, pH 6-6.8. Rotation de 3 ans recommandée.',
    'tomate_eau': '💧 EAU (TOMATE) : Régulier mais sans excès sur les feuilles (risque de maladies fongiques).',
    'tomate_maladies': '🦠 MALADIES/RAVAGEURS (TOMATE) : Mildiou, Tuta Absoluta, Bactériose. Utiliser du Neem et Bacillus thuringiensis.',
    'tomate_rendement': '📈 RENDEMENT (TOMATE) : 3kg à 5kg par pied en conditions optimales.',

    'oignon_itk': '🧅 ITK OIGNON : Pépinière (45j). 10x15cm. Pas de fumure organique fraîche.\n• Fertilisation : NPK 10-10-20 + Urée fractionnée.\n• Rendement : 35-50 tonnes/ha.',
    'oignon_sol': '🌱 SOL (OIGNON) : Limono-sableux, très fin, sans obstacles physiques. pH 6.5.',
    'oignon_eau': '💧 EAU (OIGNON) : Modéré. Arrêt total de l\'arrosage 15-20 jours avant récolte pour le séchage des bulbes.',
    'oignon_maladies': '🦠 MALADIES/RAVAGEURS (OIGNON) : Thrips, Pourriture basale, Mildiou.',
    'oignon_rendement': '📈 RENDEMENT (OIGNON) : 40 tonnes/ha en moyenne dans les Niayes.',

    'piment_itk': '🌶️ ITK PIMENT : Semis pépinière 40j. 50x50cm. \n• Entretien : Sarclage fréquent. \n• Rendement : 10-15 tonnes/ha (frais).',
    'piment_sol': '🌱 SOL (PIMENT) : Riche, chaud, bien drainé. Sensible au flétrissement bactérien en sol lourd.',
    'piment_eau': '💧 EAU (PIMENT) : Régulier. Un stress hydrique provoque la chute précoce des fleurs.',
    'piment_maladies': '🦠 MALADIES/RAVAGEURS (PIMENT) : Pucerons, Mouches blanches, Virose de la mosaïque.',
    'piment_rendement': '📈 RENDEMENT (PIMENT) : 12 tonnes/ha en moyenne annuelle.',

    'chou_itk': '🥬 ITK CHOU : Pépinière 30j. 50x50cm. Gros besoins en Azote.\n• Cycle : 90-120 jours.\n• Rendement : 40-70 tonnes/ha.',
    'chou_sol': '🌱 SOL (CHOU) : Riche, argilo-sableux, frais, retenant bien l\'humidité.',
    'chou_eau': '💧 EAU (CHOU) : Très élevé. Le sol doit rester humide pour la formation de la pomme.',
    'chou_maladies': '🦠 MALADIES/RAVAGEURS (CHOU) : Teigne du chou (chenilles), Limaces.',
    'chou_rendement': '📈 RENDEMENT (CHOU) : 2kg par pomme en moyenne.',

    'gombo_itk': '🥗 ITK GOMBO : Semis direct (3 graines/trou). 50x50cm. Récolte tous les 2 jours.\n• Rendement : 12-18 tonnes/ha.',
    'gombo_sol': '🌱 SOL (GOMBO) : Tout type, mais préfère les sols profonds et chauds (Dior-Dek).',
    'gombo_eau': '💧 EAU (GOMBO) : Régulier pendant la fructification pour garder les fruits tendres.',
    'gombo_maladies': '🦠 MALADIES/RAVAGEURS (GOMBO) : Oïdium, Cicadelles.',
    'gombo_rendement': '📈 RENDEMENT (GOMBO) : Jusqu\'à 20 tonnes en culture intensive.',

    'carotte_itk': '🥕 ITK CAROTTE : Semis direct en lignes (20cm). Éclaircir à 5cm.\n• Sol : Sableux, très meuble. \n• Rendement : 25-40 tonnes/ha.',
    'carotte_sol': '🌱 SOL (CAROTTE) : Sableux ou limono-sableux, sans cailloux pour éviter les racines fourchues.',
    'carotte_eau': '💧 EAU (CAROTTE) : Humidité constante indispensable pour éviter l\'éclatement des racines.',
    'carotte_maladies': '🦠 MALADIES/RAVAGEURS (CAROTTE) : Alternariose, Mouche de la carotte.',
    'carotte_rendement': '📈 RENDEMENT (CAROTTE) : 30 tonnes par hectare en moyenne.',

    'laitue_itk': '🥗 ITK LAITUE : Cycle ultra-court (30-45j). 25x25cm. Ombrage nécessaire si >30°C.\n• Rendement : 15-25 tonnes/ha.',
    'laitue_sol': '🌱 SOL (LAITUE) : Très riche en humus, très frais et léger.',
    'laitue_eau': '💧 EAU (LAITUE) : Très fréquent (matin et soir par temps chaud).',
    'laitue_maladies': '🦠 MALADIES/RAVAGEURS (LAITUE) : Escargots, Limaces, Pucerons.',
    'laitue_rendement': '📈 RENDEMENT (LAITUE) : 20 tonnes par hectare.',

    'aubergine_itk': '🍆 ITK AUBERGINE : Pépinière 30j. 50x100cm. \n• Fertilisation : Forte dose de Potassium.\n• Rendement : 30-50 tonnes/ha.',
    'aubergine_sol': '🌱 SOL (AUBERGINE) : Riche, profond, frais. Supporte bien les chaleurs des Niayes.',
    'aubergine_eau': '💧 EAU (AUBERGINE) : Très régulier. Un manque d\'eau rend les fruits amers.',
    'aubergine_maladies': '🦠 MALADIES/RAVAGEURS (AUBERGINE) : Acariens, Flétrissement bactérien, Pucerons.',
    'aubergine_rendement': '📈 RENDEMENT (AUBERGINE) : 35 tonnes/ha.',

    'pomme_de_terre_itk': '🥔 ITK POMME DE TERRE : Semis tubercules 30x75cm. Buttage à 20 et 40 jours.\n• Cycle : 90-110 jours.\n• Rendement : 25-35 tonnes/ha.',
    'pomme_de_terre_sol': '🌱 SOL (P.D.T) : Sablo-limoneux (Dek-Dior), léger, sans stagnation d\'eau. pH 5.5-6.',
    'pomme_de_terre_eau': '💧 EAU (P.D.T) : Modéré mais régulier. Critique lors de la tubérisation.',
    'pomme_de_terre_maladies': '🦠 MALADIES/RAVAGEURS (P.D.T) : Mildiou, Gale commune, Teigne.',
    'pomme_de_terre_rendement': '📈 RENDEMENT (P.D.T) : 30 tonnes/ha.',

    'pasteque_itk': '🍉 ITK PASTÈQUE : Semis direct (2-3 graines/trou). 2m x 1m. Pincer les tiges.\n• Cycle : 80 jours.\n• Rendement : 20-35 tonnes/ha.',
    'pasteque_sol': '🌱 SOL (PASTÈQUE) : Sableux, chaud, bien exposé. Très adapté au bassin arachidier.',
    'pasteque_eau': '💧 EAU (PASTÈQUE) : Importante au début, à réduire lors de la maturation pour le sucre.',
    'pasteque_maladies': '🦠 MALADIES/RAVAGEURS (PASTÈQUE) : Oïdium, Mouches des fruits.',
    'pasteque_rendement': '📈 RENDEMENT (PASTÈQUE) : 25 tonnes/ha.',

    // --- GRANDES CULTURES ---
    'mil_itk': '🌾 ITK MIL (Souna 3) : Semis après 20mm de pluie. 1m x 1m. \n• Fertilisation : Urée à 15j et 45j.\n• Rendement : 1-1.5 tonne/ha.',
    'mil_sol': '🌱 SOL (MIL) : Sols sableux (Dior), pauvres. Très tolérant à la sécheresse.',
    'mil_eau': '💧 EAU (MIL) : Très faible. 300-500mm/an suffisent.',
    'mil_maladies': '🦠 MALADIES/RAVAGEURS (MIL) : Raghuva (chenille mineuse des épis), Mildiou.',
    'mil_rendement': '📈 RENDEMENT (MIL) : 1.2 tonne/ha en moyenne pluviale.',

    'sorgho_itk': '🌾 ITK SORGHO : Semis 40x80cm. Plus exigeant que le mil.\n• Entretien : Sarclage impératif.\n• Rendement : 1.5-3 tonnes/ha.',
    'sorgho_sol': '🌱 SOL (SORGHO) : Sols plus lourds (Dek), argilo-sableux.',
    'sorgho_eau': '💧 EAU (SORGHO) : Modéré. Mieux que le maïs en cas de stress hydrique court.',
    'sorgho_maladies': '🦠 MALADIES/RAVAGEURS (SORGHO) : Pucerons jaunes, Charbon de l\'épi.',
    'sorgho_rendement': '📈 RENDEMENT (SORGHO) : 2 tonnes/ha.',

    'maïs_itk': '🌽 ITK MAÏS : 75cm x 25cm. Hybrides ou composites.\n• Fertilisation : Fort besoin en Azote (NPK + Urée massive).\n• Rendement : 3-5t (pluvial), 8-10t (irrigué).',
    'maïs_sol': '🌱 SOL (MAÏS) : Riche, profond, bien drainé. Déteste les sols squelettiques.',
    'maïs_eau': '💧 EAU (MAÏS) : Élevé. Besoins critiques au moment de la floraison.',
    'maïs_maladies': '🦠 MALADIES/RAVAGEURS (MAÏS) : Chenille légionnaire d\'automne, Helminthosporiose.',
    'maïs_rendement': '📈 RENDEMENT (MAÏS) : 4 tonnes/ha en moyenne.',

    'riz_itk': '🍚 ITK RIZ (Irrigué) : Repiquage 20x20cm. Lame d\'eau de 5cm.\n• Entretien : Gestion rigoureuse des adventices.\n• Rendement : 6-10 tonnes/ha.',
    'riz_sol': '🌱 SOL (RIZ) : Argileux (Dek) pour retenir l\'eau de submersion.',
    'riz_eau': '💧 EAU (RIZ) : Très élevé. Submersion contrôlée indispensable.',
    'riz_maladies': '🦠 MALADIES/RAVAGEURS (RIZ) : Pyriculariose, Oiseaux granivores.',
    'riz_rendement': '📈 RENDEMENT (RIZ) : 7 tonnes/ha dans la Vallée du Fleuve.',

    'arachide_itk': '🥜 ITK ARACHIDE : Semences traitées. 40x15cm. Semis fin juin.\n• Fertilisation : Engrais spécifique Arachide (riche en Phosphore).\n• Rendement : 1.5-2.5 tonnes/ha.',
    'arachide_sol': '🌱 SOL (ARACHIDE) : Sableux (Dior) pour faciliter la pénétration des fruits.',
    'arachide_eau': '💧 EAU (ARACHIDE) : Modéré. Sensible au manque d\'eau en fin de cycle (Aflatoxine).',
    'arachide_maladies': '🦠 MALADIES/RAVAGEURS (ARACHIDE) : Rosette (pucerons), Aflatoxine, Cercosporiose.',
    'arachide_rendement': '📈 RENDEMENT (ARACHIDE) : 1.5 tonne de coques/ha.',

    'niebe_itk': '🥘 ITK NIÉBÉ : 40x20cm. Culture hâtive (60-75j).\n• Entretien : Protection insecticide cruciale à la floraison.\n• Rendement : 0.8-1.5 tonne/ha.',
    'niebe_sol': '🌱 SOL (NIÉBÉ) : Peu exigeant. Fixe l\'azote et améliore le sol pour le mil.',
    'niebe_eau': '💧 EAU (NIÉBÉ) : Très faible. Idéal pour les zones arides.',
    'niebe_maladies': '🦠 MALADIES/RAVAGEURS (NIÉBÉ) : Thrips, Pucerons, Bruches (stockage).',
    'niebe_rendement': '📈 RENDEMENT (NIÉBÉ) : 1 tonne de grains/ha.',

    'sesame_itk': '🌱 ITK SÉSAME : Semis en lignes (50cm). Cycle 90 jours.\n• Entretien : Éclaircissage précoce.\n• Rendement : 0.6-1 tonne/ha.',
    'sesame_sol': '🌱 SOL (SÉSAME) : Léger, drainé. Ne supporte pas l\'excès d\'humidité stagnante.',
    'sesame_eau': '💧 EAU (SÉSAME) : Très faible après établissement.',
    'sesame_maladies': '🦠 MALADIES/RAVAGEURS (SÉSAME) : Punaises, Phyllodie.',
    'sesame_rendement': '📈 RENDEMENT (SÉSAME) : 800kg/ha.',

    // --- FOURRAGERES ---
    'niebe_fourrager_itk': '🌿 ITK NIÉBÉ FOURRAGER : Variété 66-35. Semis serré.\n• Usage : Foin pour le bétail (Tabaski).\n• Rendement : 15-20t biomasse verte/ha.',
    'niebe_fourrager_sol': '🌱 SOL (FOURRAGE) : S\'adapte partout. Améliore la fertilité du sol.',
    'niebe_fourrager_eau': '💧 EAU (FOURRAGE) : Faible.',
    'niebe_fourrager_maladies': '🦠 MALADIES (FOURRAGE) : Pucerons.',
    'niebe_fourrager_rendement': '📈 RENDEMENT (FOURRAGE) : 6 tonnes de matière sèche/ha.',

    'stylosanthes_itk': '🌱 ITK STYLOSANTHES : Légumineuse pérenne. Semis à la volée.\n• Rendement : 8-12 tonnes matière sèche/ha.',
    'stylosanthes_sol': '🌱 SOL (STYLO) : Accepte les sols acides et pauvres de Casamance.',
    'stylosanthes_eau': '💧 EAU (STYLO) : Faible une fois établi.',
    'stylosanthes_maladies': '🦠 MALADIES (STYLO) : Anthracnose foliaire.',
    'stylosanthes_rendement': '📈 RENDEMENT (STYLO) : 10 tonnes MS/ha.',

    'brachiaria_itk': '🌿 ITK BRACHIARIA : Graminée robuste. Semis ou éclats de souche.\n• Rendement : 15-25 tonnes matière sèche/ha.',
    'brachiaria_sol': '🌱 SOL (BRACHIA) : Préfère les sols fertiles et profonds.',
    'brachiaria_eau': '💧 EAU (BRACHIA) : Modéré. Répond bien à l\'irrigation de complément.',
    'brachiaria_maladies': '🦠 MALADIES (BRACHIA) : Rarement attaqué.',
    'brachiaria_rendement': '📈 RENDEMENT (BRACHIA) : Très élevé sous fertilisation azotée.',

    // --- TYPES DE CULTURES ---
    'types_vivrieres': '🍚 VIVRIÈRES : Mil, Riz, Maïs, Sorgho, Fonio. Base de la sécurité alimentaire.',
    'types_rente': '💰 RENTE : Arachide, Coton, Anacarde, Sésame. Revenus monétaires majeurs.',
    'types_maraicheres': '🥕 MARAÎCHÈRES : Oignon, Tomate, Piment, Carotte, Chou. Niayes et périmètres irrigués.',
    'types_fruitieres': '🌳 FRUITIÈRES : Mangue, Citron, Papaye, Banane. Investissement long terme.',
    'types_fourrageres': '🌿 FOURRAGÈRES : Niébé fourrager, Stylosanthes, Brachiaria. Pour l\'élevage intensif.',

    // --- PROBLEMES ---
    'manque_eau': '💧 MANQUE D\'EAU / SÉCHERESSE\n🛠 SOLUTIONS : Paillage massif, irrigation de nuit, variétés hâtives, cuvettes de rétention.',
    'exces_eau': '🌊 EXCÈS D\'EAU / INONDATION\n🛠 SOLUTIONS : Canaux de drainage, buttage élevé, arrêt des fertilisants.',
    'mauvaise_irrigation': '🚿 MAUVAISE IRRIGATION\n🛠 CONSEIL : Le goutte-à-goutte réduit la consommation d\'eau de 50% par rapport à l\'aspersion.',
    'qualite_eau': '🧪 QUALITÉ D\'EAU\n🛠 ATTENTION : L\'eau salée brûle les racines. Faites tester votre puits.',
    'secheresse_climat': '☀️ SÉCHERESSE PROLONGÉE\n🛠 ACTIONS : Semences à cycle court, brise-vents, agroforesterie.',
    'pluies_climat': '🌧️ PLUIES EXCESSIVES\n🛠 ACTIONS : Drainage, serres pour maraîchage sensible.',
    'vents_climat': '💨 VENTS FORTS (HARMATTAN)\n🛠 ACTIONS : Brise-vents (Filao, Eucalyptus), tuteurage.',
    'thermique_climat': '🌡️ CHOCS THERMIQUES\n🛠 ACTIONS : Ombrage partiel, irrigation de refroidissement.',
    'criquet': '🦗 CRIQUET PÈLERIN\n🛠 ACTIONS : Signalement DPV, traitement collectif, lutte mécanique.',
    'chenille_legionnaire': '🐛 CHENILLE LÉGIONNAIRE\n🛠 ACTIONS : Neem, Bacillus thuringiensis, ramassage manuel précoce.',
    'mouche_fruits': '🦟 MOUCHE DES FRUITS\n🛠 ACTIONS : Pièges à phéromones, destruction des fruits tombés.',
    'pucerons': '🦠 PUCERONS / ACARIENS\n🛠 ACTIONS : Savon noir, huile de Neem, coccinelles.',
    'mildiou': '🍄 MILDIOU\n🛠 SOLUTIONS : Fongicide cuprique, aération des plants.',
    'oidium': '⚪ OÏDIUM\n🛠 SOLUTIONS : Soufrage, solution de lait (10%).',
    'nematodes': '🐍 NÉMATODES\n🛠 SOLUTIONS : Rotation, feuilles de papayer au sol, solarisation.',

    // --- INFOS ---
    'calendrier': '📅 CALENDRIER SÉNÉGAL :\n• Hivernage : Juin - Octobre.\n• Contre-saison froide : Novembre - Février.\n• Contre-saison chaude : Mars - Juin.',
    'conseils_rotation': '🔄 ROTATION : Légumineuse (Arachide) -> Céréale (Mil) -> Maraîchage. Repose le sol et réduit les parasites.',
    'conseils_fertilisation': '🧪 FERTILISATION : Privilégier le fumier décomposé. L\'urée s\'applique uniquement sur sol humide.',
    'aide_usage': '💡 USAGE : Cliquez sur les briques du menu ou posez une question précise sur une culture. AgriBot analyse aussi vos photos.',
    'aide_contact': '📞 CONTACT : Support AgriScan+ au +221 77 458 37 79 (WhatsApp).'
  },
  wo: {
    // --- WOLOF (Version Complète) ---
    'mangue_itk': '🌳 YOONU MBAY MU MAT – MÀNGO\n• SUUF : Na xoot, pH 5,5–7.\n• NDOX : Diggenté, roose ko bu baax.\n• JI BI : Nawét, 10m ci 10m.\n• TAWAT : Weñi meññéef yi.',
    'tomate_itk': '🍅 YOONU TOMATE : Pépinière (25 fann), ji ko 50cm ci 80cm.',
    'mil_itk': '🌾 YOONU DUGUB : Suuf si na am séll (Dior), 1m ci 1m. Muñ na wow.',
    'arachide_itk': '🥜 YOONU GERTÉ : Ji ko ci suuf si (Dior), 50cm ci 15cm.',
    'manque_eau': '💧 ÑÀKK NDOX / WOW\n🛠 FAJ BI : Defal détt (paillage), roose ci ngoon, ji pepp yu gaaw.',
    'exces_eau': '🌊 NDOX MU BARI / INONDATION\n🛠 FAJ BI : Defal ay raaya (drainage) ngir ndox mi génn.',
    'criquet': '🦗 NJEER : Jëflandiko ndoxu Neem walla wax ko boroom réew mi (DPV).',
    'aide_usage': '💡 NI ÑUY JËFANDIKO : Cuqal buntu yi wala nga laaj lila neex.',
    'aide_contact': '📞 WHATSAPP : 77 458 37 79.'
  }
};

// Résumé statique des références FAO/ISRA/DAPSA citées dans la méthodologie
// AgriScan+, codé en dur pour l'instant. LIMITATION TEMPORAIRE ASSUMÉE : ce n'est
// PAS du RAG (pas de recherche/embedding, pas de pgvector) — juste un extrait
// condensé injecté tel quel dans le system prompt à chaque appel. À remplacer par
// une vraie recherche vectorielle (pgvector côté Supabase) une fois la connexion DB
// confirmée stable ; voir méthodologie section 8/9 pour l'architecture cible.
const REFERENCES_METHODOLOGIQUES = `
RÉFÉRENCES INSTITUTIONNELLES CONDENSÉES (FAO / ISRA / DAPSA — bassin arachidier Kaolack-Saloum) :
- FAO Penman-Monteith (FAO Irrigation and Drainage Paper 56) : ETc = ET0 × Kc. Kc arachide ≈ 1.15 en mi-saison, mil/sorgho ≈ 1.0-1.1, maïs ≈ 1.2, niébé ≈ 1.05.
- ISRA-CNRA Bambey / CIRAD : essais sur Guiera senegalensis et Piliostigma reticulatum comme bio-indicateurs de sol sableux "Dior" ; Faidherbia albida associé à une forte fertilité (+46% carbone, +73% rendement mil sous couvert).
- Types de sols du bassin arachidier : Dior (sableux, filtrant, pauvre), Deck (argilo-limoneux, plus fertile), Deck-Dior (intermédiaire).
- DAPSA : contextualisation des recommandations à l'échelle du Sénégal, données de production par région.
- Cultures principales du bassin arachidier : arachide, mil, sorgho, niébé, maïs — voir référentiel agronomique de la plateforme pour les besoins N-P-K et densités de semis indicatifs.
`.trim();

// Construit un résumé condensé du diagnostic + ITK réels de la session (reçus via
// navigate('/chat', { state: { diagnosticData } }) depuis SoilAnalysisFlow.tsx), à
// injecter dans le system prompt. Retourne null si aucun diagnostic n'est disponible
// dans cette session (utilisateur arrivé directement sur /chat sans passer par une
// analyse) — dans ce cas AgriBot répond de façon générale, sans prétendre avoir des
// données de parcelle.
function construireResumeDiagnostic(diagnosticData: any): string | null {
  if (!diagnosticData) return null;
  const fusion = diagnosticData?.fusion?.fusion;
  const itk = diagnosticData?.itk;
  if (!fusion && !itk) return null;

  const lignes: string[] = [];
  if (fusion) {
    lignes.push(`Texture du sol diagnostiquée : ${fusion.texture_finale || 'inconnue'} (confiance : ${fusion.niveau_confiance_final || 'inconnue'}, sources : ${(fusion.sources_utilisees || []).join(', ') || 'aucune'}).`);
    if (fusion.divergences?.length > 0) {
      lignes.push(`Attention : les sources de diagnostic étaient en désaccord (${fusion.divergences.map((d: any) => d.propriete).join(', ')}) — la hiérarchie méthodologique a tranché.`);
    }
  }
  if (itk?.culture_choisie) {
    lignes.push(`Culture recommandée : ${itk.culture_choisie.nom} (score de compatibilité ${Math.round((itk.culture_choisie.score_compatibilite || 0) * 100)}%).`);
  }
  if (itk?.fertilisation) {
    lignes.push(
      itk.fertilisation.type_recommandation === 'qualitative'
        ? `Fertilisation : ${itk.fertilisation.mention}`
        : `Fertilisation (déficits estimés) : ${JSON.stringify(itk.fertilisation.deficits_kg_ha)}`
    );
  }
  if (itk?.irrigation) {
    lignes.push(`Irrigation : besoin net ${itk.irrigation.besoin_net_mm}mm/jour, volume net ${itk.irrigation.volume_net_l}L, volume brut ${itk.irrigation.volume_brut_l}L pour ${itk.semis?.surface_m2 || '?'}m².`);
  }
  if (itk?.semis) {
    lignes.push(`Semis : ${itk.semis.n_plants} plants, ${itk.semis.quantite_semences_kg}kg de semences.`);
  }
  return lignes.join('\n');
}

const AIChatPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  // Diagnostic + ITK réels de la session en cours, transmis par SoilAnalysisFlow.tsx
  // après un vrai appel API (pas depuis la base de données — voir limitation ci-dessus).
  const diagnosticData = location?.state?.diagnosticData ?? null;
  const [lang, setLang] = useState<Language | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [menuPath, setMenuPath] = useState<string[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  useEffect(() => scrollToBottom(), [messages]);

  const startAgriBot = (selectedLang: Language) => {
    setLang(selectedLang);
    const welcomeText = selectedLang === 'wo' 
      ? "Dalal jamm ci AGRIBOT 🌱\nMan la sa assistant mbay numérique. Tànnal li la neex :" 
      : "Bienvenue sur AGRIBOT 🌱\nExpertise agronomique instantanée. Choisissez une option :";
    setMessages([{ role: 'model', text: welcomeText, isMenu: true }]);
  };

  const handleMenuClick = (option: string, label: string) => {
    if (!lang) return;

    if (option === 'FIN_CONTINUER' || option === 'MAIN_MENU') {
      setMenuPath([]);
      const text = lang === 'wo' ? "Tànnal sa mbir :" : "Choisissez une option :";
      setMessages(prev => [...prev, { role: 'user', text: label }, { role: 'model', text: text, isMenu: true }]);
      return;
    }

    if (option === 'QUIT' || option === '6') {
      const text = lang === 'wo' ? "Jerejef ! Ba beneen yoon ci AgriScan+ 🌱" : "Merci d'avoir utilisé AGRIBOT ! À bientôt 🌱";
      setMessages(prev => [...prev, { role: 'user', text: label }, { role: 'model', text: text }]);
      setMenuPath([]);
      return;
    }

    if (option === 'BACK') {
      const newPath = menuPath.slice(0, -1);
      setMenuPath(newPath);
      const text = lang === 'wo' ? "Dellu nañu. Tànnalat :" : "Retour effectué. Choisissez à nouveau :";
      setMessages(prev => [...prev, { role: 'user', text: label }, { role: 'model', text: text, isMenu: true }]);
      return;
    }

    if (option === 'WHATSAPP') {
       window.open(`https://wa.me/221774583779`, '_blank');
       return;
    }

    const newPath = [...menuPath, option];
    setMenuPath(newPath);
    setMessages(prev => [...prev, { role: 'user', text: label }]);

    let responseText = "";
    let isMenu = true;
    let isFinalChoice = false;

    if (newPath.length === 1) {
      if (option === '1') responseText = lang === 'wo' ? "Tànnal yoonu mbay (ITK) :" : "Choisissez un système de culture :";
      else if (option === '2') responseText = lang === 'wo' ? "Tànnal xeetu mbay :" : "Choisissez un type de culture :";
      else if (option === '3') responseText = lang === 'wo' ? "Lan moy jàfe-jàfe bi ?" : "Quel est le problème ?";
      else if (option === '4') responseText = lang === 'wo' ? "Xibaar ak digglé :" : "Informations & Conseils :";
      else if (option === '5') responseText = lang === 'wo' ? "Ndëmsin / Aide :" : "Aide & Support :";
    } 
    else if (newPath.length === 2) {
      if (newPath[0] === '1') responseText = lang === 'wo' ? "Tànnal sa mbay :" : "Choisissez votre culture :";
      else if (newPath[0] === '3') responseText = lang === 'wo' ? "Tànnal jàfe-jàfe bi :" : "Précisez le problème :";
      else {
        const dbKey = `${option}`.toLowerCase();
        responseText = AGRIBOT_DB[lang][dbKey] || AGRIBOT_DB[lang][`${newPath[0]}_${option}`] || (lang === 'wo' ? "Xibaar bi amagul." : "Information non encore disponible.");
        isMenu = false; isFinalChoice = true;
      }
    }
    else if (newPath.length === 3 && newPath[0] === '1') {
       responseText = lang === 'wo' ? "Lan nga bëgg xam ?" : "Que souhaitez-vous savoir sur cette culture ?";
    }
    else {
      const dbKey = `${option}`.toLowerCase();
      responseText = AGRIBOT_DB[lang][dbKey] || (lang === 'wo' ? "Xibaar bi amagul." : "Donnée non encore disponible.");
      isMenu = false;
      isFinalChoice = true;
    }

    setTimeout(() => {
      setMessages(prev => [...prev, { role: 'model', text: responseText, isMenu, isFinalChoice }]);
    }, 300);
  };

  const getMenuItems = (isFinal?: boolean) => {
    if (!lang) return [];
    const backBtn = { id: 'BACK', label: lang === 'wo' ? '🔙 Dellu' : '🔙 Retour', icon: ArrowLeft };

    if (isFinal) {
      return [
        backBtn, 
        { id: 'FIN_CONTINUER', label: lang === 'wo' ? '🔄 Wéyal' : '🔄 Continuer', icon: RotateCcw },
        { id: 'MAIN_MENU', label: lang === 'wo' ? '🏠 Menu' : '🏠 Menu Principal', icon: LayoutGrid },
        { id: 'QUIT', label: lang === 'wo' ? '🚪 Génn' : '🚪 Quitter', icon: LogOut },
      ];
    }

    if (menuPath.length === 0) {
      return [
        { id: '1', label: lang === 'wo' ? '1️⃣ Yoonu mbay (ITK)' : '1️⃣ Itinéraires (ITK)', icon: Sprout },
        { id: '2', label: lang === 'wo' ? '2️⃣ Xeetu mbay' : '2️⃣ Types de cultures', icon: Wheat },
        { id: '3', label: lang === 'wo' ? '3️⃣ Jàfe-jàfe mbay' : '3️⃣ Problèmes agricoles', icon: AlertTriangle },
        { id: '4', label: lang === 'wo' ? '4️⃣ Xibaar & Digglé' : '4️⃣ Infos & Conseils', icon: Info },
        { id: '5', label: lang === 'wo' ? '5️⃣ Ndëmsin / Aide' : '5️⃣ Aide & Support', icon: HelpCircle },
        { id: '6', label: lang === 'wo' ? '6️⃣ Génn / Quitter' : '6️⃣ Quitter', icon: X },
      ];
    }

    if (menuPath.length === 1 && menuPath[0] === '1') {
      return [
        { id: '1a', label: '🌳 Arboriculture', icon: TreePine },
        { id: '1b', label: '🥕 Maraîchage', icon: Sprout },
        { id: '1c', label: '🌾 Grandes cultures', icon: Wheat },
        { id: '1d', label: '🌿 Cultures fourragères', icon: LayoutGrid },
        backBtn
      ];
    }

    if (menuPath.length === 2 && menuPath[0] === '1') {
      const sub = menuPath[1];
      if (sub === '1a') return [
        { id: 'mangue', label: '🥭 Mangue', icon: ChevronRight },
        { id: 'anacarde', label: '🥜 Anacarde', icon: ChevronRight },
        { id: 'agrumes', label: '🍋 Agrumes', icon: ChevronRight },
        { id: 'papaye', label: '🍈 Papaye', icon: ChevronRight },
        { id: 'banane', label: '🍌 Banane', icon: ChevronRight },
        { id: 'cocotier', label: '🥥 Cocotier', icon: ChevronRight },
        backBtn
      ];
      if (sub === '1b') return [
        { id: 'tomate', label: '🍅 Tomate', icon: ChevronRight },
        { id: 'oignon', label: '🧅 Oignon', icon: ChevronRight },
        { id: 'piment', label: '🌶️ Piment', icon: ChevronRight },
        { id: 'chou', label: '🥬 Chou', icon: ChevronRight },
        { id: 'gombo', label: '🥗 Gombo', icon: ChevronRight },
        { id: 'carotte', label: '🥕 Carotte', icon: ChevronRight },
        { id: 'laitue', label: '🥗 Laitue', icon: ChevronRight },
        { id: 'aubergine', label: '🍆 Aubergine', icon: ChevronRight },
        { id: 'pomme_de_terre', label: '🥔 P. de Terre', icon: ChevronRight },
        { id: 'pasteque', label: '🍉 Pastèque', icon: ChevronRight },
        backBtn
      ];
      if (sub === '1c') return [
        { id: 'mil', label: '🌾 Mil', icon: ChevronRight },
        { id: 'sorgho', label: '🌾 Sorgho', icon: ChevronRight },
        { id: 'maïs', label: '🌽 Maïs', icon: ChevronRight },
        { id: 'riz', label: '🍚 Riz', icon: ChevronRight },
        { id: 'arachide', label: '🥜 Arachide', icon: ChevronRight },
        { id: 'niebe', label: '🥘 Niébé', icon: ChevronRight },
        { id: 'sesame', label: '🌱 Sésame', icon: ChevronRight },
        backBtn
      ];
      if (sub === '1d') return [
        { id: 'niebe_fourrager', label: '🌿 Niébé fourrager', icon: ChevronRight },
        { id: 'stylosanthes', label: '🌱 Stylosanthes', icon: ChevronRight },
        { id: 'brachiaria', label: '🌿 Brachiaria', icon: ChevronRight },
        backBtn
      ];
    }

    if (menuPath.length === 3 && menuPath[0] === '1') {
      const crop = menuPath[2];
      return [
        { id: `${crop}_itk`, label: '1️⃣ ITK complet', icon: ClipboardList },
        { id: `${crop}_sol`, label: '2️⃣ Exigences du sol', icon: Layers },
        { id: `${crop}_eau`, label: '3️⃣ Besoins en eau', icon: Droplets },
        { id: `${crop}_maladies`, label: '4️⃣ Maladies & Ravageurs', icon: Bug },
        { id: `${crop}_rendement`, label: '5️⃣ Rendement moyen', icon: TrendingUp },
        backBtn
      ];
    }

    if (menuPath.length === 1 && menuPath[0] === '3') {
      return [
        { id: 'eau', label: '💧 Problèmes d\'eau', icon: Droplets },
        { id: 'climat', label: '🌦️ Problèmes de climat', icon: CloudRain },
        { id: 'ravageurs', label: '🦠 Maladies / Ravageurs', icon: Bug },
        backBtn
      ];
    }

    if (menuPath.length === 2 && menuPath[0] === '3') {
       const sub = menuPath[1];
       if (sub === 'eau') return [
          { id: 'manque_eau', label: '1️⃣ Manque / Sécheresse', icon: Droplets },
          { id: 'exces_eau', label: '2️⃣ Excès / Inondation', icon: CloudRain },
          { id: 'mauvaise_irrigation', label: '3️⃣ Mauvaise irrigation', icon: RefreshCw },
          { id: 'qualite_eau', label: '4️⃣ Eau sale / salée', icon: FlaskConical },
          backBtn
       ];
       if (sub === 'climat') return [
          { id: 'secheresse_climat', label: '1️⃣ Sécheresse prolongée', icon: Zap },
          { id: 'pluies_climat', label: '2️⃣ Pluies excessives', icon: CloudRain },
          { id: 'vents_climat', label: '3️⃣ Vents forts', icon: Wind },
          { id: 'thermique_climat', label: '4️⃣ Chocs thermiques', icon: Thermometer },
          backBtn
       ];
       if (sub === 'ravageurs') return [
          { id: 'criquet', label: '1️⃣ Criquet Pèlerin', icon: Bug },
          { id: 'chenille_legionnaire', label: '2️⃣ Chenille Légionnaire', icon: Bug },
          { id: 'mouche_fruits', label: '3️⃣ Mouche des Fruits', icon: Bug },
          { id: 'pucerons', label: '4️⃣ Pucerons / Acariens', icon: Bug },
          { id: 'mildiou', label: '5️⃣ Mildiou', icon: Bug },
          { id: 'oidium', label: '6️⃣ Oïdium', icon: Bug },
          { id: 'nematodes', label: '7️⃣ Nématodes', icon: Bug },
          backBtn
       ];
    }

    if (menuPath.length === 1) {
      if (menuPath[0] === '2') return [
        { id: 'types_vivrieres', label: '1️⃣ Vivrières', icon: Wheat },
        { id: 'types_rente', label: '2️⃣ Rente', icon: TrendingUp },
        { id: 'types_maraicheres', label: '3️⃣ Maraîchères', icon: Sprout },
        { id: 'types_fruitieres', label: '4️⃣ Fruitières', icon: TreePine },
        { id: 'types_fourrageres', label: '5️⃣ Fourragères', icon: LayoutGrid },
        backBtn
      ];
      if (menuPath[0] === '4') return [
        { id: 'calendrier', label: '1️⃣ Calendrier agricole', icon: Calendar },
        { id: 'conseils_rotation', label: '2️⃣ Rotation cultures', icon: RotateCcw },
        { id: 'conseils_fertilisation', label: '3️⃣ Fertilisation', icon: FlaskConical },
        backBtn
      ];
      if (menuPath[0] === '5') return [
        { id: 'aide_usage', label: '1️⃣ Comment utiliser', icon: HelpCircle },
        { id: 'WHATSAPP', label: '2️⃣ WhatsApp Support (Direct)', icon: MessageCircle },
        backBtn
      ];
    }

    return [backBtn];
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim() || isLoading || !lang) return;
    const userText = input;
    setMessages(prev => [...prev, { role: 'user', text: userText }]);
    setInput('');
    setIsLoading(true);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const resumeDiagnostic = construireResumeDiagnostic(diagnosticData);
      const systemInstruction = [
        `Tu es AgriBot Expert. Réponds en ${lang === 'wo' ? 'WOLOF' : 'FRANÇAIS'}. Sois extrêmement précis sur les itinéraires techniques au Sénégal. Support WhatsApp : 77 458 37 79.`,
        REFERENCES_METHODOLOGIQUES,
        resumeDiagnostic
          ? `DIAGNOSTIC RÉEL DE LA PARCELLE ANALYSÉE DANS CETTE SESSION (utilise ces données précises pour répondre, ne donne pas une réponse générique si la question porte sur cette parcelle) :\n${resumeDiagnostic}`
          : `Aucun diagnostic de parcelle n'a été réalisé dans cette session — si la question suppose une parcelle déjà analysée, précise-le et invite l'utilisateur à faire d'abord une analyse de sol.`,
      ].join('\n\n');

      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: [{ role: 'user', parts: [{ text: userText }] }],
        config: { systemInstruction }
      });
      setMessages(prev => [...prev, { role: 'model', text: response.text || "", isFinalChoice: true }]);
    } catch (error) {
      setMessages(prev => [...prev, { role: 'model', text: "Erreur de connexion. Veuillez utiliser les menus ou appeler le 77 458 37 79.", isFinalChoice: true }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-[#FDFCF8] flex flex-col z-[100]">
      <header className="flex-shrink-0 bg-white border-b border-gray-100 px-6 py-4 flex items-center justify-between shadow-sm relative z-10">
        <button onClick={() => navigate(-1)} className="p-3 bg-gray-50 rounded-2xl text-gray-900 hover:bg-gray-100 transition-all flex items-center gap-3">
          <ArrowLeft className="w-5 h-5" />
          <span className="text-[10px] font-black uppercase tracking-widest">Quitter Chat</span>
        </button>
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 bg-[#1B4332] rounded-xl flex items-center justify-center shadow-lg">
            <Bot className="w-6 h-6 text-white" />
          </div>
          <h1 className="font-black uppercase tracking-tighter text-2xl text-gray-900 leading-none">AgriBot <span className="text-[#D4A373]">Expert</span></h1>
        </div>
        <button onClick={() => { setLang(null); setMessages([]); setMenuPath([]); }} className="p-3 rounded-xl bg-gray-50 text-gray-400 hover:text-red-600 transition-all">
          <RefreshCw className="w-5 h-5" />
        </button>
      </header>

      {!lang ? (
        <div className="flex-grow flex flex-col items-center justify-center p-6 bg-white overflow-y-auto">
           <div className="max-w-md w-full text-center">
              <div className="w-20 h-20 bg-[#1B4332] rounded-3xl flex items-center justify-center mx-auto mb-8 shadow-xl">
                 <Languages className="w-10 h-10 text-white" />
              </div>
              <h2 className="text-4xl font-black uppercase tracking-tighter text-gray-900 mb-2">Tànnal sa làkk</h2>
              <p className="text-gray-400 font-bold uppercase text-[10px] tracking-[0.3em] mb-12">Choisissez votre langue</p>
              <div className="grid grid-cols-1 gap-4">
                <button onClick={() => startAgriBot('wo')} className="group p-8 bg-[#1B4332] text-white rounded-[35px] shadow-2xl hover:scale-[1.02] transition-all flex flex-col items-center gap-2 border-4 border-transparent hover:border-[#D4A373]">
                   <span className="text-3xl font-black uppercase tracking-tighter">Wolof</span>
                   <span className="text-[9px] font-black opacity-40 uppercase tracking-[0.2em]">Sénégal</span>
                </button>
                <button onClick={() => startAgriBot('fr')} className="group p-8 bg-white text-[#1B4332] border-4 border-[#1B4332] rounded-[35px] shadow-2xl hover:scale-[1.02] transition-all flex flex-col items-center gap-2 hover:bg-gray-50">
                   <span className="text-3xl font-black uppercase tracking-tighter">Français</span>
                   <span className="text-[9px] font-black opacity-40 uppercase tracking-[0.2em]">Expertise</span>
                </button>
              </div>
           </div>
        </div>
      ) : (
        <>
          <div className="flex-grow overflow-y-auto px-6 md:px-12 py-10 space-y-10 bg-white no-scrollbar">
            <div className="max-w-[1200px] mx-auto space-y-10">
              <AnimatePresence initial={false}>
                {messages.map((m, i) => (
                  <MotionDiv key={i} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`relative max-w-[95%] md:max-w-[80%] p-8 rounded-[40px] shadow-sm ${
                      m.role === 'user' ? 'bg-[#1B4332] text-white rounded-br-none' : 'bg-[#F8F9FA] text-gray-900 rounded-bl-none border border-gray-100'
                    }`}>
                      <div className={`text-xl md:text-2xl leading-relaxed whitespace-pre-wrap ${m.role === 'user' ? 'font-bold' : 'font-medium text-gray-800'}`}>
                        {m.text}
                      </div>
                      {(m.isMenu || m.isFinalChoice) && i === messages.length - 1 && (
                        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                          {getMenuItems(m.isFinalChoice).map((item) => (
                            <button key={item.id} onClick={() => handleMenuClick(item.id, item.label)} className={`flex items-center gap-4 p-5 rounded-3xl text-[11px] font-black uppercase tracking-widest transition-all active:scale-95 border ${m.isFinalChoice ? item.id === 'QUIT' ? 'bg-red-50 text-red-600 border-red-100' : 'bg-[#2D6A4F] text-white border-transparent' : 'bg-white border-gray-100 text-[#1B4332] hover:border-[#D4A373]'}`}>
                              <item.icon className="w-5 h-5" />
                              <span className="truncate">{item.label}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </MotionDiv>
                ))}
              </AnimatePresence>
              {isLoading && (
                <div className="flex justify-start">
                  <div className="bg-gray-50 p-6 rounded-[30px] border border-gray-100 flex items-center gap-4">
                    <Loader2 className="w-5 h-5 animate-spin text-[#1B4332]" />
                    <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">AgriBot...</span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} className="h-10" />
            </div>
          </div>
          <div className="flex-shrink-0 bg-white border-t border-gray-100 p-6 md:p-10">
            <form onSubmit={handleSendMessage} className="max-w-[1000px] mx-auto relative group">
              <input type="text" value={input} onChange={(e) => setInput(e.target.value)} placeholder={lang === 'wo' ? "Laaj liy say xalaat..." : "Posez votre question (ex: Traitement Mildiou)..."} className="w-full bg-gray-50 border-4 border-transparent focus:border-[#1B4332] rounded-full pl-10 pr-28 py-6 text-xl font-bold outline-none shadow-inner" />
              <button type="submit" disabled={isLoading || !input.trim()} className="absolute right-3 top-1/2 -translate-y-1/2 bg-[#1B4332] text-white p-5 rounded-full shadow-xl hover:bg-[#2D6A4F] disabled:opacity-20"><Send className="w-6 h-6" /></button>
            </form>
          </div>
        </>
      )}
    </div>
  );
};

export default AIChatPage;
