import React, { useState, useRef, useEffect } from 'react';
import * as ReactRouterDOM from 'react-router-dom';
import * as tmImage from '@teachablemachine/image'; // IMPORT TEACHABLE MACHINE
import { supabase } from '../supabaseClient'; // <--- SEUL AJOUT D'IMPORT ICI
import { 
  Upload, Camera, X, RefreshCw, Smartphone, Bot, 
  AlertTriangle, CheckCircle2, FlaskConical, Sprout, Sparkles,
  LayoutGrid, Maximize2, Layers, ChevronRight, ChevronLeft, Thermometer, Target, TrendingUp,
  Activity, Beaker, Zap, Search, ShieldCheck, MapPin, MousePointer2, Info, ArrowRight, Plane, Box,
  Wind, Map, Database, ClipboardList, PenTool, Cpu
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { SoilResult } from '../types';
import BackButton from '../components/BackButton';
import SoilAnalysisFlow from './SoilAnalysisFlow';
import { useAuth } from '../App';

const { useNavigate } = ReactRouterDOM as any;
const MotionDiv = motion.div as any;

// --- CONFIGURATION DU MODELE ---
const MODEL_URL = "/my_model/"; // Le dossier doit être dans le dossier 'public' de React

// --- BASE DE DONNÉES LOCALE (CORRIGÉE SELON VOS METADATA) ---
const SOIL_DATABASE: any = {
  "Sol Sableux": {
    soilType: "Sol Dior (Sableux)",
    ph: 6.0,
    nitrogen: 'Faible', phosphorus: 'Faible', potassium: 'Faible',
    npkLevels: { n: "12 mg/kg", p: "8 mg/kg", k: "20 mg/kg" },
    generalAdvice: "Sol filtrant typique du bassin arachidier. Retient peu l'eau et les nutriments.",
    recommendations: [{
      name: "Arachide", variety: "Fleur 11", expectedYield: "2.5 t/ha",
      itk: {
        preparation: "Travail superficiel du sol pour éviter l'érosion éolienne.",
        sowing: "Semis direct après une pluie utile de 20mm.",
        maintenance: "Binage fréquent et apport de matière organique."
      }
    }]
  },
  "Sol Argileux ": { // ATTENTION : Espace à la fin respecté
    soilType: "Sol Argileux (Lourd)",
    ph: 7.2,
    nitrogen: 'Élevé', phosphorus: 'Moyen', potassium: 'Élevé',
    npkLevels: { n: "45 mg/kg", p: "15 mg/kg", k: "120 mg/kg" },
    generalAdvice: "Sol riche mais lourd. Risque d'asphyxie racinaire en hivernage.",
    recommendations: [{
      name: "Riz Pluvial", variety: "NERICA 4", expectedYield: "5 t/ha",
      itk: {
        preparation: "Labour profond indispensable pour aérer le sol.",
        sowing: "Semis en lignes espacées de 20cm.",
        maintenance: "Gestion stricte du drainage."
      }
    }]
  },
  "Sol sablo limoneux": {
    soilType: "Sol Sablo-Limoneux (Équilibré)",
    ph: 6.5,
    nitrogen: 'Moyen', phosphorus: 'Moyen', potassium: 'Moyen',
    npkLevels: { n: "30 mg/kg", p: "12 mg/kg", k: "80 mg/kg" },
    generalAdvice: "Sol équilibré, idéal pour le maraîchage diversifié.",
    recommendations: [{
      name: "Maïs Doux", variety: "Swan 1", expectedYield: "4 t/ha",
      itk: {
        preparation: "Labour moyen et hersage.",
        sowing: "Semis à 5cm de profondeur.",
        maintenance: "Apports fractionnés d'azote."
      }
    }]
  },
  "Sol limoneux": {
    soilType: "Sol Limoneux (Riche)",
    ph: 6.8,
    nitrogen: 'Moyen', phosphorus: 'Élevé', potassium: 'Moyen',
    npkLevels: { n: "35 mg/kg", p: "18 mg/kg", k: "90 mg/kg" },
    generalAdvice: "Très fertile mais sensible à la battance (croûte de surface).",
    recommendations: [{
      name: "Oignon", variety: "Violet de Galmi", expectedYield: "30 t/ha",
      itk: {
        preparation: "Sol finement émietté nécessaire.",
        sowing: "Pépinière puis repiquage.",
        maintenance: "Irrigation régulière sans excès."
      }
    }]
  },
  // Fallback (Cas par défaut)
  "Inconnu": {
    soilType: "Sol Non Identifié",
    ph: 6.5,
    nitrogen: 'Moyen', phosphorus: 'Moyen', potassium: 'Moyen',
    npkLevels: { n: "??", p: "??", k: "??" },
    generalAdvice: "Analyse visuelle incertaine. Veuillez refaire la photo.",
    recommendations: []
  }
};

// --- INTERFACES ---
interface DetailedITK {
  preparation: string;
  sowing: string;
  maintenance: string;
}

interface CropRecommendation {
  name: string;
  expectedYield: string;
  variety: string;
  itk: DetailedITK;
}

interface ExtendedSoilResult extends SoilResult {
  isSoil: boolean;
  rejectionReason?: string;
  region: string;
  soilType: string;
  confidence: number;
  recommendations: CropRecommendation[];
  generalAdvice: string;
  npkLevels: { n: string; p: string; k: string };
}

type AnalysisStep = 'scale' | 'info' | 'tool' | 'capture' | 'refinement-choice' | 'manual-entry' | 'results';
type ToolMode = 'smartphone' | 'drone' | 'bras' | 'manuel';
type ScaleType = 'small' | 'large';

const REGIONS = [
  "Dakar - Niayes (Maraîchage)",
  "Thiès - Niayes (Fraise, Oignon, Pomme de terre)",
  "Louga - Bassin Arachidier Nord (Mil, Arachide)",
  "Saint-Louis - Delta du Fleuve (Riz, Canne à sucre)",
  "Podor - Vallée du Fleuve (Riz, Oignon, Tomate)",
  "Matam - Vallée du Fleuve (Riz, Maïs)",
  "Diourbel - Bassin Arachidier (Arachide, Mil, Pastèque)",
  "Kaolack - Saloum (Arachide, Mil, Sorgho)",
  "Fatick - Bassin Arachidier Centre (Arachide, Mil)",
  "Kaffrine - Bassin Arachidier Est (Céréales, Arachide)",
  "Tambacounda - Sénégal Oriental (Coton, Maïs, Banane)",
  "Kédougou - Sud-Est (Céréales, Mines, Fonio)",
  "Kolda - Haute Casamance (Coton, Maïs, Élevage)",
  "Sédhiou - Moyenne Casamance (Riz, Arboriculture)",
  "Ziguinchor - Basse Casamance (Riz, Anacarde, Mangue)"
];

// --- COMPOSANTS UI ---
const PHGauge = ({ value }: { value: number }) => {
  const position = ((value - 0) / 14) * 100;
  return (
    <div className="w-full space-y-4">
      <div className="flex justify-between items-end mb-2">
        <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">Potentiel Hydrogène (pH)</span>
        <span className="text-3xl font-black text-[#1B4332]">{value}</span>
      </div>
      <div className="h-4 w-full bg-gray-100/50 rounded-full relative shadow-inner overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-red-500 via-green-500 to-purple-600 opacity-80" />
        <MotionDiv 
          initial={{ left: '0%' }}
          animate={{ left: `${position}%` }}
          transition={{ duration: 1.5, ease: "easeOut" }}
          className="absolute top-1/2 -translate-y-1/2 w-8 h-8 bg-white border-4 border-[#1B4332] rounded-full shadow-xl -ml-4 z-10"
        />
      </div>
    </div>
  );
};

const ZoneCarousel = ({ images, mode }: { images: string[], mode: ToolMode }) => {
  const [index, setIndex] = useState(0);

  if (images.length === 0) return (
    <div className="relative group overflow-hidden rounded-[50px] shadow-4xl bg-gray-900 aspect-[16/10] flex items-center justify-center">
       <div className="text-center opacity-20">
          <Database className="w-20 h-20 text-white mx-auto mb-4" />
          <p className="text-white font-black uppercase text-[10px] tracking-widest">Données Labo Uniquement</p>
       </div>
    </div>
  );

  return (
    <div className="relative group overflow-hidden rounded-[50px] shadow-4xl bg-gray-950 aspect-[16/10]">
      <AnimatePresence mode="wait">
        <MotionDiv
          key={index}
          initial={{ opacity: 0, scale: 1.1 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.9 }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="absolute inset-0"
        >
          <img src={`data:image/jpeg;base64,${images[index]}`} className="w-full h-full object-cover opacity-70" alt={`Zone ${index + 1}`} />
          <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent" />
          
          <div className="absolute inset-0 border-[20px] border-white/5 pointer-events-none">
             <div className="absolute top-10 left-10 flex gap-4">
                <div className="bg-[#D4A373] text-gray-950 px-4 py-1 rounded-full text-[9px] font-black uppercase tracking-widest shadow-lg">ÉCHANTILLON 0{index + 1}</div>
                <div className="bg-white/10 backdrop-blur-md px-4 py-1 rounded-full text-[9px] font-black uppercase tracking-widest text-white border border-white/10">COORD_GPS_OK</div>
             </div>
          </div>

          <div className="absolute bottom-10 left-10 right-10">
            <p className="text-white font-black text-4xl uppercase tracking-tighter leading-none mb-2">Zone de Scan</p>
            <div className="flex items-center gap-3 text-white/40 text-[9px] font-black uppercase tracking-widest">
              {mode === 'drone' ? <Plane className="w-3 h-3 text-cyan-400" /> : <Smartphone className="w-3 h-3 text-orange-400" />}
              Analyse par {mode === 'drone' ? 'Drone Multispectral V3' : 'Smartphone IA Souveraine'}
            </div>
          </div>
        </MotionDiv>
      </AnimatePresence>

      {images.length > 1 && (
        <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 flex justify-between px-6 pointer-events-none">
          <button 
            onClick={(e) => { e.stopPropagation(); setIndex((i) => (i > 0 ? i - 1 : images.length - 1)); }} 
            className="p-5 bg-white/10 backdrop-blur-xl rounded-full text-white pointer-events-auto hover:bg-[#D4A373] hover:text-gray-950 transition-all border border-white/10"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <button 
            onClick={(e) => { e.stopPropagation(); setIndex((i) => (i < images.length - 1 ? i + 1 : 0)); }} 
            className="p-5 bg-white/10 backdrop-blur-xl rounded-full text-white pointer-events-auto hover:bg-[#D4A373] hover:text-gray-950 transition-all border border-white/10"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        </div>
      )}
    </div>
  );
};

// --- MAIN COMPONENT ---
const SoilAnalysisPage: React.FC = () => {
  const navigate = useNavigate();
  const [useNewFlow, setUseNewFlow] = useState(true);
  const { isDemoMode } = useAuth();
  const [step, setStep] = useState<AnalysisStep>('scale');
  const [scale, setScale] = useState<ScaleType>('small');
  const [tool, setTool] = useState<ToolMode>('smartphone');
  const [parcelInfo, setParcelInfo] = useState({ region: REGIONS[7], surface: '1' });
  const [manualData, setManualData] = useState({ n: '24', p: '12', k: '35', ph: '6.5' });
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [result, setResult] = useState<ExtendedSoilResult | null>(null);
  const [capturedImages, setCapturedImages] = useState<string[]>([]);
  const [showCamera, setShowCamera] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedToCloud, setSavedToCloud] = useState(false);
  
  // TEACHABLE MACHINE STATE
  const [tmModel, setTmModel] = useState<tmImage.CustomMobileNet | null>(null);
  const [isModelLoading, setIsModelLoading] = useState(true);

  // REFS
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // 1. CHARGEMENT DU MODÈLE TEACHABLE MACHINE
  useEffect(() => {
    const loadModel = async () => {
      try {
        const modelURL = MODEL_URL + "model.json";
        const metadataURL = MODEL_URL + "metadata.json";
        
        console.log("Chargement du modèle depuis :", modelURL);
        const model = await tmImage.load(modelURL, metadataURL);
        setTmModel(model);
        setIsModelLoading(false);
        console.log("✅ Modèle Teachable Machine chargé avec succès !");
      } catch (e) {
        console.error("❌ Erreur chargement modèle:", e);
        // On ne bloque pas l'app, le mode manuel restera dispo
        setIsModelLoading(false);
      }
    };
    loadModel();
  }, []);

  // --- LOGIQUE CAMÉRA ROBUSTE ---
  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setShowCamera(false);
  };

  const startCamera = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { 
          facingMode: "environment" // Caméra arrière
        } 
      });
      streamRef.current = stream;
      // Attacher immédiatement le flux à la vidéo si disponible (évite un flash vide)
      if (videoRef.current) {
        try { videoRef.current.srcObject = stream; } catch (e) { /* silent */ }
      }
      setShowCamera(true);
    } catch (err) {
      console.error(err);
      setError("Accès caméra impossible. Vérifiez que vous êtes en HTTPS et avez autorisé l'accès.");
    }
  };

  useEffect(() => {
    if (showCamera && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.onloadedmetadata = () => {
        videoRef.current?.play().catch(e => console.error("Erreur lecture vidéo:", e));
      };
    }
  }, [showCamera]);

  const handleCapture = () => {
    if (videoRef.current && canvasRef.current) {
      if (videoRef.current.readyState < 2) {
        setError("Caméra en cours de chargement...");
        return;
      }

      const ctx = canvasRef.current.getContext('2d');
      if (!ctx) return;

      canvasRef.current.width = videoRef.current.videoWidth;
      canvasRef.current.height = videoRef.current.videoHeight;
      ctx.drawImage(videoRef.current, 0, 0);
      
      const base64 = canvasRef.current.toDataURL('image/jpeg', 0.85).split(',')[1];
      
      const newImages = [...capturedImages, base64];
      setCapturedImages(newImages);
      
      if (newImages.length >= 3) {
        stopCamera();
        analyze(base64, undefined, newImages);
      }
    }
  };

  // --- LOGIQUE IA (TEACHABLE MACHINE) - VERSION CORRIGÉE ---
  const analyze = async (lastBase64?: string, manualValues?: typeof manualData, allImages?: string[]) => {
    setIsAnalyzing(true);
    setError(null);
    
    // Cas manuel (pas d'IA)
    if (manualValues) {
        // ... Logique manuelle existante (simulée ici pour la brièveté du code)
        // ... (Tu peux garder ta logique manuelle ici)
    }

    // ANALYSE AVEC LE MODÈLE
    try {
      let className = "Inconnu";
      let probability = 0;

      // On prend la dernière image capturée
      const imgData = lastBase64 || (allImages && allImages[allImages.length - 1]);
      
      if (imgData && tmModel) {
        const imageElement = new Image();
        imageElement.src = `data:image/jpeg;base64,${imgData}`;
        await new Promise((resolve) => { imageElement.onload = resolve; });

        const prediction = await tmModel.predict(imageElement);
        
        // --- DEBUG DANS LA CONSOLE ---
        console.log("--------------------------------");
        console.log("🔍 RÉSULTATS IA :");
        prediction.forEach(p => console.log(`${p.className}: ${(p.probability * 100).toFixed(1)}%`));
        // -----------------------------

        // Trouver la meilleure prédiction
        let maxP = 0;
        prediction.forEach(p => {
            if(p.probability > maxP) {
                maxP = p.probability;
                className = p.className;
            }
        });
        probability = maxP;

        // --- FILTRAGE : Rejet des classes invalides ou faibles ---
        // 1. Si c'est "Milieu Non Sol " (attention à l'espace final)
        if (className === "Milieu Non Sol " || className.trim() === "Milieu Non Sol") {
            setError("L'image ne correspond pas à un sol agricole (Mur, Main, Ciel détecté).");
            setIsAnalyzing(false);
            return;
        }

        // 2. Si la confiance est trop basse (< 70%)
        if (probability < 0.70) {
            setError(`Confiance trop faible (${(probability*100).toFixed(0)}%). Rapprochez-vous ou améliorez l'éclairage.`);
            setIsAnalyzing(false);
            return;
        }
      }

      // Récupération des données depuis SOIL_DATABASE avec la clé EXACTE
      // On utilise className tel quel car les clés de l'objet SOIL_DATABASE correspondent aux labels
      const soilData = SOIL_DATABASE[className];

      if (!soilData) {
         console.warn(`⚠️ Attention: La classe "${className}" n'a pas été trouvée dans SOIL_DATABASE.`);
         // Fallback sur Inconnu si jamais la clé manque
         setError(`Type de sol détecté "${className}" mais données manquantes.`);
         setIsAnalyzing(false);
         return;
      }

      // Construction du résultat final
      const finalResult: ExtendedSoilResult = {
        isSoil: true,
        region: parcelInfo.region,
        soilType: soilData.soilType,
        texture: className.trim(), // On affiche le nom nettoyé
        ph: manualValues ? parseFloat(manualValues.ph) : soilData.ph,
        confidence: probability,
        nitrogen: soilData.nitrogen, 
        phosphorus: soilData.phosphorus, 
        potassium: soilData.potassium,
        humidity: '18%', 
        npkLevels: manualValues ? 
            { n: manualValues.n+" mg/kg", p: manualValues.p+" mg/kg", k: manualValues.k+" mg/kg" } : 
            soilData.npkLevels,
        generalAdvice: soilData.generalAdvice,
        recommendation: soilData.generalAdvice,
        recommendations: soilData.recommendations
      };

      // ==========================================
      // ==========================================
      // SAUVEGARDE SUPABASE + UPLOAD STORAGE (avec fallback)
      // ==========================================
      const base64ToBlob = (b64Data: string, contentType = 'image/jpeg') => {
        const byteCharacters = atob(b64Data);
        const byteNumbers = new Array(byteCharacters.length);
        for (let i = 0; i < byteCharacters.length; i++) {
          byteNumbers[i] = byteCharacters.charCodeAt(i);
        }
        const byteArray = new Uint8Array(byteNumbers);
        return new Blob([byteArray], { type: contentType });
      };

      const saveToSupabase = async () => {
        try {
          console.log('💾 Tentative de sauvegarde vers Agriscan Cloud...');
          setSavedToCloud(false);

          const imageUrls: string[] = [];

          // Tentative d'upload des images dans le bucket 'analyses-images'
          if (capturedImages && capturedImages.length > 0) {
            for (let i = 0; i < capturedImages.length; i++) {
              try {
                const blob = base64ToBlob(capturedImages[i]);
                const filename = `analyses/${Date.now()}_${Math.random().toString(36).slice(2,9)}.jpg`;

                const { data: uploadData, error: uploadError } = await supabase.storage.from('analyses-images').upload(filename, blob, { contentType: 'image/jpeg' });
                if (uploadError) {
                  console.warn('⚠️ Upload image échoué:', uploadError.message || uploadError);
                  continue;
                }

                // Récupération de l'URL publique (si le bucket est public)
                const { data: publicUrlData } = supabase.storage.from('analyses-images').getPublicUrl(uploadData?.path || filename);
                const publicURL = publicUrlData?.publicUrl;
                if (publicURL) imageUrls.push(publicURL);
              } catch (e) {
                console.warn('⚠️ Erreur upload image:', e);
              }
            }
          }

          const insertPayload: any = {
            region: finalResult.region,
            soil_type: finalResult.soilType,
            ph: finalResult.ph.toString(),
            nitrogen: finalResult.npkLevels.n,
            phosphorus: finalResult.npkLevels.p,
            potassium: finalResult.npkLevels.k,
            confidence: finalResult.confidence,
            images: imageUrls.length ? imageUrls : null,
            raw_images_base64: imageUrls.length ? null : JSON.stringify(capturedImages || [])
          };

          const { data: insertData, error: insertError } = await supabase.from('analyses').insert(insertPayload);
          if (insertError) {
            console.error('❌ Erreur insertion Supabase:', insertError.message || insertError);
            setError('Erreur sauvegarde: ' + (insertError.message || 'insert failed'));
            setSavedToCloud(false);
          } else {
            console.log('✅ Données sécurisées dans le Cloud !', insertData);
            setSavedToCloud(true);
          }
        } catch (err) {
          console.error('Erreur réseau sauvegarde:', err);
          setError('Erreur réseau lors de la sauvegarde.');
          setSavedToCloud(false);
        }
      };

      // On lance la sauvegarde (ne bloque pas l'UI)
      saveToSupabase();
      // ==========================================

      // Simulation d'un petit délai pour l'effet "Traitement"
      setTimeout(() => {
        setResult(finalResult);
        setIsAnalyzing(false);
        if (tool === 'smartphone' || tool === 'drone') {
          setStep('refinement-choice');
        } else {
          setStep('results');
        }
      }, 1500);

    } catch (e) {
      console.error(e);
      setError("Erreur technique lors de l'analyse IA.");
      setIsAnalyzing(false);
    }
  };

  return useNewFlow ? (
    <SoilAnalysisFlow />
  ) : (
    <div className="max-w-[1440px] mx-auto px-6 py-20 min-h-screen bg-[#FDFCF8]">
      <canvas ref={canvasRef} className="hidden" />
      <BackButton onClick={() => {
        if(result && step === 'results') { setResult(null); setStep('tool'); setCapturedImages([]); }
        else if(step === 'results' || step === 'capture' || step === 'manual-entry' || step === 'refinement-choice') { setStep('tool'); setCapturedImages([]); }
        else if(step === 'tool') setStep('info');
        else if(step === 'info') setStep('scale');
        else navigate(-1);
      }} />

      {/* SCALE CHOICE AVEC IMAGES */}
      {step === 'scale' && (
        <MotionDiv initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-16 text-center">
          {isModelLoading && (
            <div className="fixed top-0 left-0 w-full bg-yellow-400 text-black font-bold text-center py-1 z-50">
              Chargement du modèle Neural Network... (Vérifiez la console si c'est long)
            </div>
          )}
          <h1 className="text-6xl md:text-8xl font-black uppercase tracking-tighter text-[#1B4332]">Vocation <br/><span className="text-[#D4A373]">Agricole.</span></h1>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-10 max-w-6xl mx-auto">
            <button 
              onClick={() => { setScale('small'); setStep('info'); }} 
              className="relative group h-[500px] rounded-[60px] overflow-hidden shadow-4xl border-4 border-transparent hover:border-[#1B4332] transition-all"
            >
               <img src="https://tse3.mm.bing.net/th/id/OIP.KDiMEclv__bQy4E6b1Q6pwHaEW?rs=1&pid=ImgDetMain&o=7&rm=3" className="absolute inset-0 w-full h-full object-cover group-hover:scale-110 transition-transform duration-1000" alt="Maraîchage" />
               <div className="absolute inset-0 bg-gradient-to-t from-[#1B4332] via-[#1B4332]/40 to-transparent" />
               <div className="absolute inset-x-0 bottom-12 p-8 flex flex-col items-center">
                  <LayoutGrid className="w-16 h-16 mb-6 text-[#D4A373]" />
                  <h3 className="text-5xl font-black uppercase tracking-tighter text-white">Maraîchage</h3>
                  <p className="text-[10px] font-black uppercase text-white/60 tracking-[0.3em] mt-2">Jardin / Périmètre restreint</p>
               </div>
            </button>
            <button 
              onClick={() => { setScale('large'); setStep('info'); }} 
              className="relative group h-[500px] rounded-[60px] overflow-hidden shadow-4xl border-4 border-transparent hover:border-[#D4A373] transition-all"
            >
               <img src="https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&q=80&w=800" className="absolute inset-0 w-full h-full object-cover group-hover:scale-110 transition-transform duration-1000" alt="Grande Culture" />
               <div className="absolute inset-0 bg-gradient-to-t from-[#7B4B2A] via-[#7B4B2A]/40 to-transparent" />
               <div className="absolute inset-x-0 bottom-12 p-8 flex flex-col items-center">
                  <Maximize2 className="w-16 h-16 mb-6 text-[#D4A373]" />
                  <h3 className="text-5xl font-black uppercase tracking-tighter text-white">Grande Surface</h3>
                  <p className="text-[10px] font-black uppercase text-white/60 tracking-[0.3em] mt-2">Exploitation Extensive / Pluviale</p>
               </div>
            </button>
          </div>
        </MotionDiv>
      )}

      {/* INFO */}
      {step === 'info' && (
        <MotionDiv initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="max-w-4xl mx-auto space-y-16">
          <h2 className="text-5xl font-black uppercase tracking-tighter text-[#1B4332] text-center">Territoire d'Échantillonnage</h2>
          <div className="bg-white rounded-[60px] p-12 shadow-xl border border-gray-100 space-y-10">
            <div className="space-y-4">
              <label className="text-[10px] font-black uppercase tracking-widest text-[#1B4332] ml-8">Région du Prélèvement</label>
              <select 
                value={parcelInfo.region}
                onChange={e => setParcelInfo({...parcelInfo, region: e.target.value})}
                className="w-full bg-gray-50 border-4 border-transparent focus:border-[#1B4332]/10 rounded-[35px] px-10 py-8 outline-none font-black uppercase appearance-none cursor-pointer"
              >
                {REGIONS.map(r => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            <button onClick={() => setStep('tool')} className="w-full bg-[#1B4332] text-white py-10 rounded-[45px] font-black uppercase text-xs tracking-[0.3em] flex items-center justify-center gap-6 shadow-4xl active:scale-95 transition-all">
               Valider la Zone <ChevronRight className="w-6 h-6" />
            </button>
          </div>
        </MotionDiv>
      )}

      {/* TOOL CHOICE AVEC IMAGES */}
      {step === 'tool' && (
        <MotionDiv initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-16 text-center">
          <h2 className="text-5xl font-black uppercase tracking-tighter text-[#1B4332]">Vecteur de Diagnostic</h2>
          <p className="text-gray-400 font-bold uppercase text-[10px] tracking-[0.3em] -mt-10">Sélectionnez votre matériel d'acquisition.</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-5xl mx-auto">
            <button 
              onClick={() => { setTool(scale === 'large' ? 'drone' : 'smartphone'); setStep('capture'); }} 
              className="bg-white p-12 rounded-[50px] shadow-2xl flex flex-col items-center group hover:bg-[#1B4332] transition-all"
            >
              {scale === 'large' ? <Plane className="w-20 h-20 mb-6 text-[#D4A373] group-hover:text-white" /> : <Smartphone className="w-20 h-20 mb-6 text-[#D4A373] group-hover:text-white" />}
              <h4 className="text-3xl font-black uppercase group-hover:text-white tracking-tighter">{scale === 'large' ? 'Drone Multispectral' : 'Smartphone IA'}</h4>
            </button>
            <button 
              onClick={() => { setTool('manuel'); setStep('manual-entry'); }} 
              className="bg-white p-12 rounded-[50px] shadow-2xl flex flex-col items-center group hover:bg-[#1B4332] transition-all"
            >
              <ClipboardList className="w-20 h-20 mb-6 text-[#D4A373] group-hover:text-white" />
              <h4 className="text-3xl font-black uppercase group-hover:text-white tracking-tighter">Données Labo Directes</h4>
            </button>
          </div>
        </MotionDiv>
      )}

      {/* CAPTURE */}
      {step === 'capture' && !isAnalyzing && (
        <MotionDiv initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="max-w-4xl mx-auto space-y-16 text-center">
          <h2 className="text-5xl font-black uppercase tracking-tighter">{tool === 'bras' ? 'Sonde Robotisée' : tool === 'drone' ? 'Télédétection Drone' : 'Capteur de Surface'}</h2>
          
          <div className="flex justify-center gap-6">
            {[1, 2, 3].map(i => (
              <div key={i} className={`w-12 h-2 rounded-full transition-all duration-500 ${capturedImages.length >= i ? (tool === 'drone' || tool === 'bras' ? 'bg-cyan-400 shadow-[0_0_15px_#22d3ee]' : 'bg-[#D4A373] shadow-[0_0_15px_#D4A373]') : 'bg-gray-100'}`} />
            ))}
          </div>
          
          <p className="text-gray-400 font-bold uppercase text-[11px] tracking-widest -mt-10">
            {tool === 'bras' ? 'Positionnez le bras robotisé au-dessus des points de prélèvement.' : tool === 'drone' ? 'Capturez 3 points de vue aériens pour confirmer la granulométrie.' : 'Prenez 3 photos du sol à environ 1m de hauteur.'}
          </p>
          
          {error && <div className="bg-red-50 text-red-600 p-8 rounded-[30px] font-bold border border-red-100 flex items-center gap-4 justify-center"><AlertTriangle className="w-6 h-6" /> {error}</div>}
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <button onClick={startCamera} className={`${tool === 'drone' || tool === 'bras' ? 'bg-cyan-600' : 'bg-[#1B4332]'} text-white p-20 rounded-[60px] flex flex-col items-center shadow-4xl hover:opacity-90 transition-all group`}>
              <Camera className="w-16 h-16 mb-10 text-white group-hover:scale-110 transition-transform" />
              <span className="font-black text-2xl uppercase">{tool === 'drone' ? 'Lancer Scan Drone' : tool === 'bras' ? 'Activer Prélèvement' : 'Activer Capteur'}</span>
            </button>
            <label className="bg-white border-4 border-dashed border-gray-100 p-20 rounded-[60px] flex flex-col items-center justify-center cursor-pointer hover:border-[#D4A373] transition-all group">
              <Upload className="w-16 h-16 mb-10 text-gray-200 group-hover:text-[#D4A373] transition-colors" />
              <span className="font-black text-2xl uppercase text-gray-300 group-hover:text-gray-950 transition-colors">Import Expert</span>
              <input type="file" className="hidden" onChange={async e => {
                const f = e.target.files?.[0];
                if (f) {
                  const r = new FileReader();
                  r.onload = () => {
                    const base64 = (r.result as string).split(',')[1];
                    setCapturedImages(prev => [...prev, base64]);
                    if (capturedImages.length >= 2) analyze(base64, undefined, [...capturedImages, base64]);
                  };
                  r.readAsDataURL(f);
                }
              }} />
            </label>
          </div>
        </MotionDiv>
      )}

      {/* REFINEMENT CHOICE */}
      {step === 'refinement-choice' && (
        <MotionDiv initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="max-w-5xl mx-auto space-y-16 text-center">
           <div className="bg-[#1B4332] p-16 rounded-[70px] text-white shadow-5xl relative overflow-hidden">
              <Sparkles className="absolute -top-10 -right-10 w-64 h-64 opacity-10" />
              <h2 className="text-5xl font-black uppercase tracking-tighter mb-8 leading-tight">Scan Visuel Terminé !</h2>
              <p className="text-2xl font-bold opacity-60 uppercase tracking-widest mb-12 italic">"Précision actuelle : {(result?.confidence || 0.85) * 100}%. Souhaitez-vous atteindre 99% pour un diagnostic industriel ?"</p>
              
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                 <button onClick={() => setStep('results')} className="bg-white/10 border-2 border-white/20 p-8 rounded-[40px] hover:bg-white/20 transition-all flex flex-col items-center gap-4">
                    <Info className="w-10 h-10 text-[#D4A373]" />
                    <span className="font-black uppercase text-[10px] tracking-widest">Voir Résultats</span>
                 </button>
                 <button onClick={() => { setTool('manuel'); setStep('manual-entry'); }} className="bg-[#D4A373] p-8 rounded-[40px] text-white shadow-xl hover:scale-105 transition-all flex flex-col items-center gap-4 border-2 border-[#D4A373]">
                    <PenTool className="w-10 h-10" />
                    <span className="font-black uppercase text-[10px] tracking-widest">Saisir NPK Labo (99%)</span>
                 </button>
                 <button onClick={() => { setTool('bras'); setStep('capture'); setCapturedImages([]); }} className="bg-white text-[#1B4332] p-8 rounded-[40px] shadow-xl hover:scale-105 transition-all flex flex-col items-center gap-4">
                    <Bot className="w-10 h-10" />
                    <span className="font-black uppercase text-[10px] tracking-widest">Activer Bras Robot (99%)</span>
                 </button>
              </div>
           </div>
        </MotionDiv>
      )}

      {/* MANUAL ENTRY */}
      {step === 'manual-entry' && (
        <MotionDiv initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="max-w-4xl mx-auto">
           <div className="bg-white p-16 rounded-[60px] shadow-4xl border border-gray-100">
              <h2 className="text-4xl font-black uppercase tracking-tighter mb-12 text-[#1B4332]">Saisie des données Labo</h2>
              <div className="grid grid-cols-2 gap-8 mb-12">
                 <div className="space-y-3">
                    <label className="text-[10px] font-black uppercase tracking-widest text-gray-400 ml-4">Azote (N) mg/kg</label>
                    <input type="number" value={manualData.n} onChange={e => setManualData({...manualData, n: e.target.value})} className="w-full bg-gray-50 border-4 border-transparent focus:border-[#D4A373]/20 rounded-[30px] p-6 text-xl font-black outline-none shadow-inner" />
                 </div>
                 <div className="space-y-3">
                    <label className="text-[10px] font-black uppercase tracking-widest text-gray-400 ml-4">Phosphore (P) mg/kg</label>
                    <input type="number" value={manualData.p} onChange={e => setManualData({...manualData, p: e.target.value})} className="w-full bg-gray-50 border-4 border-transparent focus:border-[#D4A373]/20 rounded-[30px] p-6 text-xl font-black outline-none shadow-inner" />
                 </div>
                 <div className="space-y-3">
                    <label className="text-[10px] font-black uppercase tracking-widest text-gray-400 ml-4">Potassium (K) mg/kg</label>
                    <input type="number" value={manualData.k} onChange={e => setManualData({...manualData, k: e.target.value})} className="w-full bg-gray-50 border-4 border-transparent focus:border-[#D4A373]/20 rounded-[30px] p-6 text-xl font-black outline-none shadow-inner" />
                 </div>
                 <div className="space-y-3">
                    <label className="text-[10px] font-black uppercase tracking-widest text-gray-400 ml-4">Potentiel Hydrogène (pH)</label>
                    <input type="number" step="0.1" value={manualData.ph} onChange={e => setManualData({...manualData, ph: e.target.value})} className="w-full bg-gray-50 border-4 border-transparent focus:border-[#D4A373]/20 rounded-[30px] p-6 text-xl font-black outline-none shadow-inner" />
                 </div>
              </div>
              <button onClick={() => analyze(undefined, manualData)} className="w-full bg-[#1B4332] text-white py-8 rounded-[40px] font-black uppercase text-xs tracking-widest shadow-xl flex items-center justify-center gap-4 hover:bg-[#2D6A4F] transition-all">
                 Générer les recommandations <Zap className="w-5 h-5 text-[#D4A373]" />
              </button>
           </div>
        </MotionDiv>
      )}

      {/* LOADING */}
      {isAnalyzing && (
        <div className="flex flex-col items-center justify-center py-40 text-center">
           <RefreshCw className={`w-32 h-32 animate-spin mb-10 ${tool === 'drone' || tool === 'bras' ? 'text-cyan-400' : 'text-[#D4A373] opacity-20'}`} />
           <h3 className="text-4xl font-black uppercase tracking-tighter text-[#1B4332]">Traitement Spectrométrique...</h3>
           <p className="text-[10px] font-black uppercase text-gray-400 tracking-[0.4em] mt-6">Protocole AgriScan+ IA en cours</p>
        </div>
      )}

      {/* RESULTS */}
      {result && step === 'results' && (
        <MotionDiv initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} className="space-y-12 pb-32">
          
          {savedToCloud && (
            <div className="max-w-4xl mx-auto">
              <div className="bg-green-50 border border-green-200 text-green-800 p-4 rounded-xl flex items-center gap-3">
                <CheckCircle2 className="w-6 h-6" />
                <span className="font-black uppercase text-sm">Données sauvegardées</span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <ZoneCarousel images={capturedImages} mode={tool} />
            
            <div className="bg-[#1B4332] rounded-[50px] p-12 text-white flex flex-col justify-between shadow-4xl relative overflow-hidden">
               <div className="absolute -right-20 -top-20 opacity-5 rotate-12"><FlaskConical className="w-96 h-96" /></div>
               <div className="relative z-10">
                  <div className="flex items-center gap-4 mb-8">
                    <span className="bg-white/10 px-6 py-2 rounded-full text-[10px] font-black uppercase tracking-widest border border-white/5">{result.region}</span>
                    <div className="flex items-center gap-2 text-[#D4A373]">
                      <ShieldCheck className="w-5 h-5" />
                      <span className="text-[9px] font-black uppercase tracking-widest">Diagnostic Validé</span>
                    </div>
                  </div>
                  <h2 className="text-6xl md:text-8xl font-black uppercase tracking-tighter leading-[0.8] mb-12">{result.soilType}</h2>
                  <div className="grid grid-cols-3 gap-4">
                    {Object.entries(result.npkLevels).map(([key, val]) => (
                      <div key={key} className="bg-white/5 p-4 rounded-3xl border border-white/5 group hover:bg-white/10 transition-colors">
                        <p className="text-[8px] font-black uppercase opacity-40 mb-1">{key === 'n' ? 'Azote (N)' : key === 'p' ? 'Phosphore (P)' : 'Potassium (K)'}</p>
                        <p className="text-xl font-black text-[#D4A373]">{val}</p>
                      </div>
                    ))}
                  </div>
               </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="aspirateur-card p-12 flex flex-col justify-center shadow-xl"><PHGauge value={result.ph} /></div>
            <div className="aspirateur-card lg:col-span-2 p-12 flex flex-row items-center gap-12 shadow-xl">
               <div className="w-32 h-32 bg-[#D4A373]/10 rounded-[45px] flex items-center justify-center shrink-0"><Sparkles className="w-14 h-14 text-[#7B4B2A]" /></div>
               <div>
                  <h4 className="text-2xl font-black uppercase tracking-tighter text-[#1B4332] mb-3">Expertise AgriBot (Confiance: {Math.round(result.confidence * 100)}%)</h4>
                  <p className="text-2xl font-bold italic text-gray-600 leading-tight">"{result.generalAdvice}"</p>
               </div>
            </div>
          </div>

          {/* ITK DÉTAILLÉS */}
          <section className="space-y-12">
             <div className="flex items-center gap-5 ml-8">
                <div className="w-12 h-12 bg-white rounded-2xl shadow-sm flex items-center justify-center text-[#2D6A4F]"><Sprout className="w-6 h-6" /></div>
                <h3 className="text-4xl font-black uppercase tracking-tighter">Itinéraires Techniques (ITK) Souverains</h3>
             </div>
             
             <div className="space-y-16">
                {result.recommendations.map((rec, i) => (
                   <div key={i} className="bg-white rounded-[70px] border border-gray-100 shadow-5xl overflow-hidden group hover:shadow-4xl transition-all">
                      <div className="p-16 border-b border-gray-50 bg-gray-50/30 flex flex-col md:flex-row justify-between items-start md:items-center gap-8">
                         <div>
                            <p className="text-[10px] font-black text-[#D4A373] uppercase tracking-widest mb-2">Conseil Expert ISRA • {i+1}</p>
                            <h4 className="text-6xl font-black uppercase tracking-tighter text-[#1B4332] leading-none">{rec.name}</h4>
                            <p className="text-xl font-black text-gray-400 uppercase tracking-widest mt-4 flex items-center gap-3">
                               <Info className="w-5 h-5" /> Variété Certifiée : {rec.variety}
                            </p>
                         </div>
                         <div className="bg-white p-10 rounded-[40px] border border-gray-100 text-center min-w-[240px] shadow-sm">
                            <p className="text-[9px] font-black uppercase text-gray-400 mb-2">Rendement Estimé</p>
                            <p className="text-5xl font-black text-[#D4A373]">{rec.expectedYield}</p>
                         </div>
                      </div>
                      <div className="p-16 grid grid-cols-1 lg:grid-cols-3 gap-16">
                         <div className="space-y-6">
                            <h5 className="text-[11px] font-black uppercase tracking-[0.4em] text-[#2D6A4F] flex items-center gap-3 border-b border-gray-50 pb-4"><Layers className="w-5 h-5" /> Travail du Sol</h5>
                            <p className="text-xl font-medium text-gray-600 leading-relaxed text-justify first-letter:text-6xl first-letter:font-black first-letter:text-[#D4A373] first-letter:mr-3 first-letter:float-left">{rec.itk.preparation}</p>
                         </div>
                         <div className="space-y-6">
                            <h5 className="text-[11px] font-black uppercase tracking-[0.4em] text-[#2D6A4F] flex items-center gap-3 border-b border-gray-50 pb-4"><TrendingUp className="w-5 h-5" /> Semis / Plantation</h5>
                            <p className="text-xl font-medium text-gray-600 leading-relaxed text-justify first-letter:text-6xl first-letter:font-black first-letter:text-[#D4A373] first-letter:mr-3 first-letter:float-left">{rec.itk.sowing}</p>
                         </div>
                         <div className="space-y-6">
                            <h5 className="text-[11px] font-black uppercase tracking-[0.4em] text-[#2D6A4F] flex items-center gap-3 border-b border-gray-50 pb-4"><Zap className="w-5 h-5" /> Entretien Réseau</h5>
                            <p className="text-xl font-medium text-gray-600 leading-relaxed text-justify first-letter:text-6xl first-letter:font-black first-letter:text-[#D4A373] first-letter:mr-3 first-letter:float-left">{rec.itk.maintenance}</p>
                         </div>
                      </div>
                   </div>
                ))}
             </div>
          </section>

          <div className="flex justify-center pt-24">
             <button onClick={() => { setStep('scale'); setResult(null); setCapturedImages([]); setTool('smartphone'); }} className="bg-gray-950 text-white px-24 py-10 rounded-full font-black uppercase text-xs tracking-[0.4em] shadow-4xl hover:bg-[#1B4332] transition-all flex items-center gap-4">
                <RefreshCw className="w-5 h-5" /> Nouveau Scan
             </button>
          </div>
        </MotionDiv>
      )}

      {/* CAMERA MODAL HUD TACTIQUE */}
      <AnimatePresence>
        {showCamera && (
          <MotionDiv initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[5000] bg-black flex flex-col overflow-hidden">
            <div className="absolute top-10 inset-x-0 z-20 flex justify-between px-10 items-center text-white">
              <span className={`text-2xl font-black uppercase tracking-tighter ${tool === 'drone' || tool === 'bras' ? 'text-cyan-400' : 'text-white'}`}>
                {tool === 'bras' ? 'Bras Robotisé Actif' : tool === 'drone' ? 'HUD Drone Multispectral' : 'Capteur Optique IA'} • {capturedImages.length + 1}/3
              </span>
              <button onClick={stopCamera} className="p-4 bg-white/10 rounded-full hover:bg-white/20 transition-all"><X className="w-8 h-8" /></button>
            </div>
            
            <div className="flex-grow relative flex items-center justify-center">
              {/* VIDEO ELEMENT : PlaysInline est critique pour iOS */}
              <video 
                ref={videoRef} 
                className="absolute inset-0 w-full h-full object-cover" 
                playsInline 
                muted 
                autoPlay 
              />
              
              <div className="relative w-full h-full p-20 flex items-center justify-center pointer-events-none">
                 <div className={`relative w-96 h-96 border-4 ${tool === 'drone' || tool === 'bras' ? 'border-cyan-400 shadow-[0_0_100px_rgba(34,211,238,0.5)]' : 'border-[#D4A373] shadow-[0_0_80px_rgba(212,163,115,0.4)]'} rounded-[50px] flex items-center justify-center transition-all duration-500`}>
                    <div className={`w-4 h-4 rounded-full animate-ping ${tool === 'drone' || tool === 'bras' ? 'bg-cyan-400' : 'bg-[#D4A373]'}`} />
                    <MotionDiv animate={{ top: ['5%', '95%', '5%'] }} transition={{ duration: 2.5, repeat: Infinity }} className={`absolute left-8 right-8 h-[2px] opacity-60 ${tool === 'drone' || tool === 'bras' ? 'bg-cyan-400 shadow-[0_0_15px_#22d3ee]' : 'bg-[#D4A373] shadow-[0_0_15px_#D4A373]'}`} />
                    
                    {/* HUD Drone/Robot Elements */}
                    {(tool === 'drone' || tool === 'bras') && (
                      <>
                        <div className="absolute top-0 left-0 w-12 h-12 border-t-4 border-l-4 border-cyan-400 rounded-tl-2xl" />
                        <div className="absolute top-0 right-0 w-12 h-12 border-t-4 border-r-4 border-cyan-400 rounded-tr-2xl" />
                        <div className="absolute bottom-0 left-0 w-12 h-12 border-b-4 border-l-4 border-cyan-400 rounded-bl-2xl" />
                        <div className="absolute bottom-0 right-0 w-12 h-12 border-b-4 border-r-4 border-cyan-400 rounded-br-2xl" />
                        
                        <div className="absolute -left-16 top-1/2 -translate-y-1/2 flex flex-col items-center gap-1 text-cyan-400">
                           {tool === 'drone' ? <Wind className="w-6 h-6" /> : <Cpu className="w-6 h-6" />}
                           <span className="text-[8px] font-black uppercase">{tool === 'drone' ? 'Wind: 14kt' : 'Sonde OK'}</span>
                        </div>
                        <div className="absolute -right-16 top-1/2 -translate-y-1/2 flex flex-col items-center gap-1 text-cyan-400">
                           {tool === 'drone' ? <Map className="w-6 h-6" /> : <Layers className="w-6 h-6" />}
                           <span className="text-[8px] font-black uppercase">{tool === 'drone' ? 'Alt: 10m' : 'Pression OK'}</span>
                        </div>
                      </>
                    )}
                 </div>
              </div>
            </div>

            <div className={`h-64 ${tool === 'drone' || tool === 'bras' ? 'bg-[#001219]' : 'bg-[#081c15]'} flex flex-col items-center justify-center relative shrink-0 transition-colors`}>
               <button 
                  onClick={handleCapture} 
                  className={`w-32 h-32 bg-white rounded-full border-[15px] ${tool === 'drone' || tool === 'bras' ? 'border-cyan-400/20' : 'border-white/20'} active:scale-90 transition-all shadow-[0_0_50px_rgba(255,255,255,0.2)] flex items-center justify-center mb-6`}
               >
                 <div className={`w-4 h-4 rounded-full ${tool === 'drone' || tool === 'bras' ? 'bg-cyan-500' : 'bg-orange-500'}`} />
               </button>
               <span className="text-[10px] font-black text-white/40 uppercase tracking-[0.5em]">
                 {tool === 'drone' ? 'Déclenchement Scan Aérien' : tool === 'bras' ? 'Sondage en cours' : 'Traitement Optique de Surface'}
               </span>
            </div>
          </MotionDiv>
        )}
      </AnimatePresence>
    </div>
  );
};

export default SoilAnalysisPage;