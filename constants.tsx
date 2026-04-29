
import { CropInfo, MarketplaceItem } from './types';

export const COLORS = {
  primary: '#2D6A4F',
  secondary: '#7B4B2A',
  light: '#F8F9FA',
  accent: '#D4A373'
};

export const CROPS: CropInfo[] = [
  {
    id: 'riz-sahel',
    name: 'Riz (Sahel 108)',
    category: 'Céréales',
    spacingLine: 0.20,
    spacingPlant: 0.20,
    cycle: '110-120 jours',
    yieldTarget: '7-9 t/ha'
  },
  {
    id: 'tomate-roma',
    name: 'Tomate (Roma VF)',
    category: 'Maraîchage',
    spacingLine: 0.80,
    spacingPlant: 0.40,
    cycle: '90 jours',
    yieldTarget: '45-60 t/ha'
  },
  {
    id: 'arachide-73',
    name: 'Arachide (73-33)',
    category: 'Oléagineux',
    spacingLine: 0.40,
    spacingPlant: 0.15,
    cycle: '90-100 jours',
    yieldTarget: '1.5-2.5 t/ha'
  },
  {
    id: 'oignon-galmi',
    name: 'Oignon (Violet de Galmi)',
    category: 'Maraîchage',
    spacingLine: 0.20,
    spacingPlant: 0.10,
    cycle: '120-140 jours',
    yieldTarget: '30-40 t/ha'
  }
];

export const MARKETPLACE_DATA: MarketplaceItem[] = [
  {
    id: '1',
    title: 'Semences Riz Sahel 108',
    type: 'vente',
    author: 'Coopérative Dagana',
    location: 'Saint-Louis',
    description: 'Semences certifiées à haut rendement. Idéal pour la vallée du fleuve Sénégal. Pureté 99% garantie.',
    price: '15000 FCFA / 25kg',
    image: 'https://tse1.mm.bing.net/th/id/OIP.6TPONXAWAz23isyGWskmswHaJd?rs=1&pid=ImgDetMain&o=7&rm=3'
  },
  {
    id: '2',
    title: 'Compost Bio Enrichi',
    type: 'vente',
    author: 'Fatou Diop',
    location: 'Fatick',
    description: 'Compost organique riche en azote, idéal pour le maraîchage. Fertilisant naturel premium produit localement.',
    price: '5000 FCFA / Sac',
    image: 'https://images.unsplash.com/photo-1592982537447-7440770cbfc9?auto=format&fit=crop&q=80&w=800'
  },
  {
    id: '3',
    title: 'Semences Tomate Roma VF',
    type: 'vente',
    author: 'Maraîchers Niayes',
    location: 'Sébikotane',
    description: 'Variété résistante aux maladies, gros fruits fermes. Sachet de 50g haute germination.',
    price: '2500 FCFA',
    image: 'https://tse1.mm.bing.net/th/id/OIP.rMzjNb-KDX_TdUMJZGHJFwHaHa?rs=1&pid=ImgDetMain&o=7&rm=3'
  },
  {
    id: '4',
    title: 'Motopompe 3.5HP Honda',
    type: 'troc',
    author: 'Moussa Sall',
    location: 'Podor',
    description: 'Excellent état, peu servi. Échange contre 10 sacs de mil ou 5 sacs d\'arachide.',
    exchangeFor: '10 sacs de Mil',
    image: 'https://th.bing.com/th/id/R.2b044f7e243005dffc9dfa753f2a285b?rik=uaQxnfAVbMnCcg&pid=ImgRaw&r=0'
  },
  {
    id: '5',
    title: 'Engrais NPK 15-15-15',
    type: 'vente',
    author: 'Agro-Supply SN',
    location: 'Dakar',
    description: 'Engrais minéral complet pour toutes cultures. Sac de 50kg disponible en gros.',
    price: '28000 FCFA',
    image: 'https://images.unsplash.com/photo-1628352081506-83c43123ed6d?auto=format&fit=crop&q=80&w=800'
  },
  {
    id: '6',
    title: 'Sacs de Maïs Jaune local',
    type: 'troc',
    author: 'Amadou Fall',
    location: 'Kaolack',
    description: 'Maïs jaune de qualité supérieure récolte 2024. Idéal pour alimentation animale.',
    exchangeFor: 'Arachide / Mil',
    image: 'https://images.unsplash.com/photo-1551754655-cd27e38d2076?auto=format&fit=crop&q=80&w=600'
  },
  {
    id: '7',
    title: 'Semences Oignon Galmi',
    type: 'vente',
    author: 'GIE Galmi Vision',
    location: 'Kébémer',
    description: 'Graines de Violet de Galmi. Très forte résistance au stockage.',
    price: '4500 FCFA / sachet',
    image: 'https://images.unsplash.com/photo-1618512496248-a07fe83aa8cb?auto=format&fit=crop&q=80&w=800'
  },
  {
    id: '8',
    title: 'Semences Arachide 73-33',
    type: 'vente',
    author: 'Coopérative Saloum',
    location: 'Kaffrine',
    description: 'Variété hâtive adaptée aux zones à faible pluviométrie. Taux d\'huile élevé.',
    price: '1200 FCFA / kg',
    image: 'https://tse1.mm.bing.net/th/id/OIP.GB4qDgaL_Ii5sa0suXtU_AHaFj?rs=1&pid=ImgDetMain&o=7&rm=3'
  },
  {
    id: '9',
    title: 'Pulvérisateur à dos 16L',
    type: 'vente',
    author: 'Boutique du Planteur',
    location: 'Tamba',
    description: 'Matériel robuste pour traitement phytosanitaire. Buses interchangeables.',
    price: '18500 FCFA',
    image: 'https://telecomindus.ma/wp-content/uploads/2024/09/082_2-Pulverisateur-manuel-a-dos-16L-SPRAYER.png'
  },
  {
    id: '10',
    title: 'Miel de Casamance Pur',
    type: 'vente',
    author: 'GIE Apiculture Sud',
    location: 'Ziguinchor',
    description: 'Miel de forêt certifié 100% naturel. Texture onctueuse, goût boisé intense.',
    price: '6500 FCFA / Litre',
    image: 'https://i0.wp.com/moushenco.com/wp-content/uploads/2022/11/miel-casamance-face-150g-moushenco.jpg?fit=1774%2C1774&ssl=1'
  },
  {
    id: '11',
    title: 'Kit Goutte-à-Goutte 500m²',
    type: 'vente',
    author: 'Irriga-Tech SN',
    location: 'Thiès',
    description: 'Système complet d\'irrigation de précision. Économie d\'eau jusqu\'à 80%. Facile à installer.',
    price: '45000 FCFA',
    image: 'https://www.zavlazovaci-systemy.net/data/tmp/106/0/1040_106.jpg'
  },
  {
    id: '12',
    title: 'Semences de Carotte Chantenay',
    type: 'vente',
    author: 'Agro-Pépinière Niayes',
    location: 'Kayar',
    description: 'Variété productive, racines lisses et savoureuses. Résistant à l\'éclatement.',
    price: '3200 FCFA / 100g',
    image: 'https://images.unsplash.com/photo-1598170845058-32b9d6a5da37?auto=format&fit=crop&q=80&w=800'
  },
  {
    id: '13',
    title: 'Charrue à Traction Animale',
    type: 'troc',
    author: 'Ousmane Diallo',
    location: 'Vélingara',
    description: 'Charrue robuste en bon état. Échange contre petit bétail ou semences certifiées.',
    exchangeFor: 'Bétail / Semences',
    image: 'https://tse2.mm.bing.net/th/id/OIP.-iPXXZtiJpx6BrOKWG8c0QHaHa?w=1920&h=1920&rs=1&pid=ImgDetMain&o=7&rm=3'
  },
  {
    id: '14',
    title: 'Engrais Urée 46%',
    type: 'vente',
    author: 'Société Engrais Sénégal',
    location: 'Dakar',
    description: 'Apport massif en azote pour booster la croissance végétative des céréales.',
    price: '26500 FCFA / 50kg',
    image: 'https://images.unsplash.com/photo-1628352081506-83c43123ed6d?auto=format&fit=crop&q=80&w=800'
  },
  {
    id: '15',
    title: 'Huile d\'Arachide vierge',
    type: 'vente',
    author: 'Pressage Saloum',
    location: 'Kaffrine',
    description: 'Huile pressée à froid, qualité artisanale premium.',
    price: '1500 FCFA / Litre',
    image: 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?auto=format&fit=crop&q=80&w=800'
  },
  {
    id: '16',
    title: 'Brebis Ladoum Elevage',
    type: 'troc',
    author: 'Bergerie Fass',
    location: 'Mbour',
    description: 'Brebis de race Ladoum pour reproduction. Échange contre semences ou orge.',
    exchangeFor: 'Semences / Orge',
    image: 'https://images.unsplash.com/photo-1484557985045-edf25e08da73?auto=format&fit=crop&q=80&w=800'
  },

];
