import React, { useState, useRef, useEffect } from 'react';
import { Camera, X, RefreshCw, Scan, ShieldCheck, AlertTriangle, Bug, Zap, History, Info, ChevronRight, Upload, Languages, Sparkles, CheckCircle2, Volume2, Loader2, Square, Play, Video } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import * as ReactRouterDOM from 'react-router-dom';
import { GoogleGenAI, Type } from "@google/genai";
import BackButton from '../components/BackButton';
import { useAuth } from '../App';

const { useNavigate } = ReactRouterDOM as any;
const MotionDiv = motion.div as any;

interface VisionResult {
  isPlant: boolean;
  rejectionReason?: string;
  detected: boolean;
  threatName: string;
  threatNameWolof?: string;
  threatType: 'Pest' | 'Disease' | 'Deficiency' | 'Healthy' | 'None';
  severity: 'Low' | 'Medium' | 'High' | 'None';
  confidence: number;
  description: string;
  descriptionWolof?: string;
  treatmentBio: string;
  treatmentBioWolof?: string;
  prevention: string;
}

const PestDetectionPage: React.FC = () => {
  const navigate = useNavigate();
  const { isDemoMode } = useAuth();
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [result, setResult] = useState<VisionResult | null>(null);
  const [showCamera, setShowCamera] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isFlash, setIsFlash] = useState(false);
  const [language, setLanguage] = useState<'fr' | 'wo'>('fr');
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // CORRECTION: Gestion robuste du cycle de vie de la caméra
  useEffect(() => {
    let currentStream: MediaStream | null = null;

    if (showCamera) {
      const startCamera = async () => {
        try {
          // Ajout de préférences de résolution pour une meilleure image
          const stream = await navigator.mediaDevices.getUserMedia({ 
            video: { 
              facingMode: "environment",
              width: { ideal: 1920 },
              height: { ideal: 1080 }
            } 
          });
          
          currentStream = stream;
          streamRef.current = stream;

          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            // Attendre que les métadonnées soient chargées avant de lancer la lecture
            videoRef.current.onloadedmetadata = () => {
              videoRef.current?.play().catch(e => console.error("Erreur lecture vidéo:", e));
            };
          }
        } catch (err) {
          console.error("Erreur accès caméra:", err);
          setError("Accès caméra refusé. Vérifiez vos permissions.");
          setShowCamera(false);
        }
      };

      startCamera();
    }

    // Fonction de nettoyage appelée quand le composant démonte ou quand showCamera passe à false
    return () => {
      if (currentStream) {
        currentStream.getTracks().forEach(track => track.stop());
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
        streamRef.current = null;
      }
    };
  }, [showCamera]);

  const handleCapture = () => {
    if (videoRef.current && canvasRef.current && !isAnalyzing) {
      // Vérification que la vidéo est bien prête
      if (videoRef.current.readyState === 4) {
        setIsFlash(true);
        setTimeout(() => setIsFlash(false), 200);
        
        const ctx = canvasRef.current.getContext('2d');
        if (!ctx) return;
        
        canvasRef.current.width = videoRef.current.videoWidth;
        canvasRef.current.height = videoRef.current.videoHeight;
        ctx.drawImage(videoRef.current, 0, 0);
        
        const base64 = canvasRef.current.toDataURL('image/jpeg', 0.8).split(',')[1];
        stopCameraDirectly(); // Ferme la caméra visuellement
        analyze(base64);
      }
    }
  };

  const stopCameraDirectly = () => {
    setShowCamera(false);
    // Le nettoyage est géré automatiquement par le return du useEffect
  };

  const analyze = async (base64: string) => {
    setIsAnalyzing(true);
    setResult(null);
    setError(null);

    if (isDemoMode) {
      setTimeout(() => {
        setResult({
          isPlant: true,
          detected: true,
          threatName: "Sésamie du Maïs (Foreur)",
          threatNameWolof: "Gunnu-kàmbou",
          threatType: 'Pest',
          severity: 'High',
          confidence: 0.89,
          description: "Le foreur des tiges (Sésamie) creuse des galeries dans la tige de la plante, bloquant la sève.",
          descriptionWolof: "Gunnu bi day sànni ànd bi ci dëndu mbox mi, ba mbox mi du mën a màgg.",
          treatmentBio: "Utilisez du sable mélangé à des cendres ou du poivre noir dans le cornet de la plante.",
          treatmentBioWolof: "Sannil suuf ak dënn walla kaani ci xolou mbox mi.",
          prevention: "Rotation des cultures et semis précoce."
        });
        setIsAnalyzing(false);
      }, 3000);
      return;
    }

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY || "" });
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: [{
          parts: [
            { text: `ANALYSE PHYTO SÉNÉGAL. Analysez cette image pour détecter des ravageurs ou maladies sur les cultures sénégalaises.
            Répondez strictement selon le schéma JSON. Incluez les noms et descriptions en Wolof.` },
            { inlineData: { mimeType: "image/jpeg", data: base64 } }
          ]
        }],
        config: { 
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              isPlant: { type: Type.BOOLEAN },
              rejectionReason: { type: Type.STRING },
              detected: { type: Type.BOOLEAN },
              threatName: { type: Type.STRING },
              threatNameWolof: { type: Type.STRING },
              threatType: { type: Type.STRING, description: "Pest, Disease, Deficiency, Healthy, or None" },
              severity: { type: Type.STRING, description: "Low, Medium, High, or None" },
              confidence: { type: Type.NUMBER },
              description: { type: Type.STRING },
              descriptionWolof: { type: Type.STRING },
              treatmentBio: { type: Type.STRING },
              treatmentBioWolof: { type: Type.STRING },
              prevention: { type: Type.STRING }
            },
            required: ["isPlant", "detected", "threatName"]
          }
        }
      });

      const data = JSON.parse(response.text || "{}") as VisionResult;
      setResult(data);
    } catch (e: any) {
      console.error(e);
      setError("Échec de l'analyse IA. Vérifiez votre infrastructure ou clé API.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-16 min-h-screen bg-[#FDFCF8]">
      <canvas ref={canvasRef} className="hidden" />
      <BackButton />

      <div className="text-center mb-16">
        <h1 className="text-5xl lg:text-8xl font-black mb-6 uppercase tracking-tighter text-gray-900 leading-[0.8]">
          Scanner <br /><span className="text-[#D4A373]">Ravageurs.</span>
        </h1>
        <p className="text-[10px] font-black uppercase text-gray-400 tracking-[0.4em]">Détection visuelle intelligente</p>
      </div>

      {!result && !isAnalyzing && !showCamera && (
        <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-10">
          <button onClick={() => setShowCamera(true)} className="bg-[#081c15] text-white p-16 rounded-[60px] flex flex-col items-center shadow-4xl hover:bg-[#2D6A4F] transition-all group">
            <Camera className="w-10 h-10 mb-8 text-[#D4A373] group-hover:scale-110 transition-transform" />
            <span className="font-black text-2xl uppercase tracking-tighter">Lancer Caméra</span>
          </button>
          <div className="bg-white border-4 border-dashed border-gray-100 p-16 rounded-[60px] flex flex-col items-center justify-center text-gray-200">
             <Bug className="w-16 h-16 mb-4" />
             <span className="font-black text-xl uppercase tracking-widest">En attente...</span>
          </div>
        </div>
      )}

      {isAnalyzing && (
        <div className="flex flex-col items-center justify-center py-32">
          <div className="relative mb-10">
            <RefreshCw className="w-20 h-20 text-[#D4A373] animate-spin" />
            <Sparkles className="absolute -top-2 -right-2 w-8 h-8 text-[#2D6A4F] animate-pulse" />
          </div>
          <h3 className="text-4xl font-black uppercase tracking-tighter text-gray-900">Analyse IA en cours...</h3>
          <p className="text-[10px] font-black uppercase text-gray-400 tracking-[0.4em] mt-4">Identification des pathologies tropicales</p>
        </div>
      )}

      {result && (
        <MotionDiv initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="max-w-5xl mx-auto pb-20">
          <div className="bg-white rounded-[70px] shadow-4xl border border-gray-100 overflow-hidden">
            <div className={`p-10 md:p-16 text-white relative flex flex-col items-center text-center ${result.severity === 'High' ? 'bg-red-600 shadow-[inset_0_0_100px_rgba(0,0,0,0.2)]' : 'bg-[#2D6A4F]'}`}>
              <div className="flex gap-2 mb-8 relative z-10">
                <button onClick={() => setLanguage('fr')} className={`px-5 py-2 rounded-full text-[10px] font-black uppercase tracking-widest border transition-all ${language === 'fr' ? 'bg-white text-gray-900' : 'border-white/30 text-white hover:bg-white/10'}`}>Français</button>
                <button onClick={() => setLanguage('wo')} className={`px-5 py-2 rounded-full text-[10px] font-black uppercase tracking-widest border transition-all ${language === 'wo' ? 'bg-white text-gray-900' : 'border-white/30 text-white hover:bg-white/10'}`}>Wolof</button>
              </div>

              <div className="mb-6">
                <span className="bg-white/20 px-4 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest mb-4 inline-block">Diagnostic Confiance : {(result.confidence * 100).toFixed(0)}%</span>
                <h2 className="text-4xl md:text-6xl font-black uppercase tracking-tighter leading-tight max-w-2xl mb-6">
                  {language === 'wo' && result.threatNameWolof ? result.threatNameWolof : result.threatName}
                </h2>
              </div>
              
              <p className="text-lg md:text-2xl font-bold opacity-90 leading-relaxed italic max-w-2xl mb-12">
                "{language === 'wo' && result.descriptionWolof ? result.descriptionWolof : result.description}"
              </p>

              <button 
                onClick={() => setError('Tutoriel vidéo indisponible après suppression du module Académie.')}
                className="bg-white text-gray-900 px-10 py-5 rounded-[30px] font-black uppercase text-[10px] tracking-widest flex items-center gap-4 hover:bg-gray-100 transition-all shadow-xl group/vid"
              >
                <Video className="w-5 h-5 text-[#D4A373] group-hover/vid:scale-110 transition-transform" />
                Tutoriel vidéo non disponible
              </button>
            </div>

            <div className="p-10 md:p-16 grid grid-cols-1 md:grid-cols-2 gap-10">
              <div className="space-y-8">
                <h4 className="font-black text-2xl uppercase tracking-tighter text-[#D4A373] flex items-center gap-3">
                   <Zap className="w-6 h-6" /> Traitement Bio
                </h4>
                <div className="bg-green-50 p-10 rounded-[45px] border border-green-100 shadow-inner">
                  <p className="text-gray-800 font-bold text-xl leading-relaxed">
                    {language === 'wo' && result.treatmentBioWolof ? result.treatmentBioWolof : result.treatmentBio}
                  </p>
                </div>
                <button onClick={() => setResult(null)} className="w-full bg-gray-950 text-white py-8 rounded-[35px] font-black uppercase text-sm tracking-widest hover:bg-[#2D6A4F] transition-all shadow-2xl">Nouveau Scan</button>
              </div>

              <div className="space-y-8">
                <h4 className="font-black text-2xl uppercase tracking-tighter text-gray-400 flex items-center gap-3">
                  <ShieldCheck className="w-6 h-6" /> Prévention
                </h4>
                <div className="bg-gray-50 p-10 rounded-[45px] border border-gray-100">
                  <p className="text-gray-600 font-bold text-xl leading-relaxed">{result.prevention}</p>
                </div>
                <div className="p-8 bg-orange-50 rounded-[40px] border border-orange-100">
                  <div className="flex items-center gap-4 mb-3 text-orange-600">
                    <AlertTriangle className="w-5 h-5" />
                    <span className="font-black uppercase text-[10px] tracking-widest">Alerte Proximité</span>
                  </div>
                  <p className="text-[11px] font-bold text-orange-900/60 leading-relaxed uppercase">Signalez cette détection à la base de données souveraine pour alerter les voisins.</p>
                </div>
              </div>
            </div>
          </div>
        </MotionDiv>
      )}

      <AnimatePresence>
        {showCamera && (
          <MotionDiv initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[5000] bg-black flex flex-col overflow-hidden">
            <div className="absolute top-10 inset-x-0 z-20 flex justify-between px-10 items-center">
              <span className="text-white text-2xl font-black uppercase tracking-tighter">Viseur Phyto</span>
              <button onClick={stopCameraDirectly} className="p-6 bg-white/10 rounded-full text-white hover:bg-white/20 transition-all"><X className="w-8 h-8" /></button>
            </div>
            <div className="flex-grow relative flex items-center justify-center">
              <video ref={videoRef} className="absolute inset-0 w-full h-full object-cover" playsInline muted autoPlay />
              {isFlash && <div className="absolute inset-0 bg-white z-[60] animate-pulse" />}
              <div className="relative w-80 h-80 z-10 border-4 border-[#D4A373] rounded-[40px] shadow-[0_0_50px_rgba(212,163,115,0.4)]">
                 <MotionDiv animate={{ top: ['5%', '95%', '5%'] }} transition={{ duration: 2, repeat: Infinity }} className="absolute left-4 right-4 h-1 bg-[#D4A373] shadow-[0_0_20px_#D4A373]" />
              </div>
            </div>
            <div className="h-48 bg-[#081c15] flex items-center justify-center relative flex-shrink-0">
               <button onClick={handleCapture} className="w-24 h-24 bg-white rounded-full border-[10px] border-white/30 shadow-2xl flex items-center justify-center active:scale-90 transition-all" />
            </div>
          </MotionDiv>
        )}
      </AnimatePresence>

      {error && (
        <div className="max-w-2xl mx-auto mt-12 bg-red-50 p-12 rounded-[60px] border border-red-100 text-center shadow-2xl">
          <AlertTriangle className="w-16 h-16 text-red-500 mx-auto mb-6" />
          <h3 className="text-2xl font-black uppercase tracking-tighter text-red-900 mb-4">Erreur de Système</h3>
          <p className="text-red-700 font-bold mb-8">{error}</p>
          <button onClick={() => { setError(null); setShowCamera(false); }} className="bg-red-600 text-white px-12 py-5 rounded-full font-black uppercase text-xs tracking-widest shadow-xl">Recommencer</button>
        </div>
      )}
    </div>
  );
};

export default PestDetectionPage;