
export interface SoilResult {
  texture: string;
  ph: number;
  nitrogen: 'Faible' | 'Moyen' | 'Elevé';
  phosphorus: 'Faible' | 'Moyen' | 'Elevé';
  potassium: 'Faible' | 'Moyen' | 'Elevé';
  humidity: string;
  recommendation: string;
}

export interface RegisteredUser {
  id: string;
  name: string;
  email: string;
  password?: string;
  role: 'user' | 'admin';
  kycLevel: string;
  createdAt: string;
  lastLogin: string;
  location: string;
  academyProgress?: number;
  favoriteCrops?: string[];
}

export interface CropInfo {
  id: string;
  name: string;
  category: 'Maraîchage' | 'Arboriculture' | 'Céréales' | string;
  spacingLine: number; 
  spacingPlant: number;
  cycle: string;
  yieldTarget: string;
  seedWeightPerPlant?: number; // Poids moyen d'une semence en grammes pour calcul de masse
  steps?: { title: string; desc: string; timing?: string }[];
  itinerary?: {
    preparation: string;
    maintenance: string;
    protection: string;
    fertilization: string;
  };
}

export interface MarketplaceItem {
  id: string;
  title: string;
  type: 'troc' | 'vente';
  author: string;
  location: string;
  description: string;
  price?: string;
  exchangeFor?: string;
  image: string;
}

export interface AcademyVideo {
  id: string;
  title: string;
  category: 'Sol' | 'Irrigation' | 'Fertilisation' | 'Ravageurs' | 'Cultures' | 'Tech' | 'Business' | 'Bio';
  duration: string;
  thumbnail: string;
  videoUrl: string; 
  level: 'Débutant' | 'Intermédiaire' | 'Avancé';
  summary: string;
  transcription: boolean;
  progress?: number;
}
