
import React, { useState, useMemo, useEffect } from 'react';
import * as ReactRouterDOM from 'react-router-dom';
import { 
  Calculator, Ruler, Map as MapIcon, ChevronRight, 
  CheckCircle, Zap, Info, Target, ShoppingBag, 
  ArrowRight, Maximize2, Layers, MoveRight, Grid3X3, Play, X, Weight,
  RefreshCw, ShoppingCart
} from 'lucide-react';
import { CROPS } from '../constants';
import { motion, AnimatePresence } from 'framer-motion';
import BackButton from '../components/BackButton';

const { Link, useLocation, useNavigate } = ReactRouterDOM as any;
const MotionDiv = motion.div as any;

const DensityCalculatorPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [length, setLength] = useState<number>(20);
  const [width, setWidth] = useState<number>(10);
  const [selectedCropId, setSelectedCropId] = useState<string>('');
  const [showVideo, setShowVideo] = useState(false);

  useEffect(() => {
    if (location?.state?.cropId) {
      setSelectedCropId(location.state.cropId);
    } else if (CROPS.length > 0) {
      setSelectedCropId(CROPS[0].id);
    }
  }, [location]);

  const selectedCrop = useMemo(() => {
    const crop = CROPS.find(c => c.id === selectedCropId);
    return crop || CROPS[0] || { 
      id: 'default', 
      name: 'Culture non sélectionnée', 
      spacingLine: 0.5, 
      spacingPlant: 0.5, 
      yieldTarget: 'N/A',
      seedWeightPerPlant: 0.1
    };
  }, [selectedCropId]);
  
  const surface = useMemo(() => (length || 0) * (width || 0), [length, width]);
  
  const spacingArea = useMemo(() => {
    const area = (selectedCrop.spacingLine || 0.5) * (selectedCrop.spacingPlant || 0.5);
    return area > 0 ? area : 0.04;
  }, [selectedCrop]);

  const plants = useMemo(() => {
    if (spacingArea <= 0) return 0;
    return Math.floor(surface / spacingArea);
  }, [surface, spacingArea]);
  
  const seedMassKg = useMemo(() => {
    const totalGrams = plants * (selectedCrop.seedWeightPerPlant || 0.1) * 1.1;
    return (totalGrams / 1000).toFixed(2);
  }, [plants, selectedCrop]);

  const handleOrderIntrants = () => {
    // Redirection vers le marché avec le nom de la culture en paramètre de recherche
    navigate('/marketplace', { state: { search: selectedCrop.name.split(' ')[0] } });
  };

  if (!selectedCropId && CROPS.length > 0) {
     return <div className="flex items-center justify-center min-h-screen"><RefreshCw className="animate-spin text-[#D4A373]" /></div>;
  }

  return (
    <div className="max-w-[1500px] mx-auto px-6 py-20 min-h-screen bg-[#FDFCF8]">
      <BackButton />
      
      <div className="flex flex-col lg:flex-row justify-between items-start mb-16 gap-12">
        <div className="max-w-3xl">
          <div className="flex items-center gap-3 mb-6">
            <div className="bg-[#1B4332] p-2 rounded-lg text-white">
              <Calculator className="w-5 h-5" />
            </div>
            <span className="text-[10px] font-black uppercase tracking-[0.4em] text-gray-400">Expertise Agrosystème</span>
          </div>
          <h1 className="text-6xl md:text-8xl font-black text-[#1B4332] mb-6 uppercase tracking-tighter leading-[0.85]">
            Calcul <br /><span className="text-[#D4A373]">Densité.</span>
          </h1>
          <p className="text-xl font-bold text-gray-400 uppercase tracking-widest leading-relaxed max-w-xl">
            Optimisez l'occupation de votre sol pour des rendements records.
          </p>
        </div>

        <div className="bg-white border-2 border-[#1B4332]/5 p-10 rounded-[60px] shadow-sm flex items-center gap-8">
           <div className="w-20 h-20 bg-[#F8F6F2] rounded-[30px] flex items-center justify-center">
              <Grid3X3 className="w-10 h-10 text-[#1B4332]" />
           </div>
           <div>
              <p className="text-[9px] font-black uppercase text-gray-400 tracking-widest mb-1">Parcelle Active</p>
              <p className="text-2xl font-black uppercase text-[#1B4332]">{surface} m² Total</p>
           </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-4 space-y-8">
          <div className="bg-white p-10 rounded-[55px] shadow-xl border border-gray-100 space-y-10">
            <h3 className="text-[11px] font-black uppercase tracking-[0.3em] text-[#1B4332]">Paramètres</h3>
            
            <div className="space-y-8">
              <div className="space-y-3">
                <label className="text-[9px] font-black uppercase text-gray-400 tracking-widest ml-4">Culture</label>
                <select 
                  value={selectedCropId}
                  onChange={(e) => setSelectedCropId(e.target.value)}
                  className="w-full bg-gray-50 border-4 border-transparent focus:border-[#D4A373]/20 px-8 py-6 rounded-[30px] outline-none font-black uppercase text-xs appearance-none cursor-pointer"
                >
                  {CROPS.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-3">
                  <label className="text-[9px] font-black uppercase text-gray-400 tracking-widest ml-4">Longueur (m)</label>
                  <input type="number" value={length} onChange={(e) => setLength(Number(e.target.value))} className="w-full bg-gray-50 border-4 border-transparent focus:border-[#1B4332]/10 px-8 py-6 rounded-[30px] outline-none font-black text-xl" />
                </div>
                <div className="space-y-3">
                  <label className="text-[9px] font-black uppercase text-gray-400 tracking-widest ml-4">Largeur (m)</label>
                  <input type="number" value={width} onChange={(e) => setWidth(Number(e.target.value))} className="w-full bg-gray-50 border-4 border-transparent focus:border-[#1B4332]/10 px-8 py-6 rounded-[30px] outline-none font-black text-xl" />
                </div>
              </div>
            </div>
          </div>

          <div className="bg-[#1B4332] p-10 rounded-[55px] text-white flex flex-col justify-between h-64 shadow-2xl relative overflow-hidden group">
             <div className="relative z-10">
                <Layers className="w-10 h-10 text-[#D4A373] mb-6" />
                <p className="text-[9px] font-black uppercase tracking-[0.3em] text-[#D4A373] mb-2">Rendement Théorique</p>
                <h4 className="text-3xl font-black uppercase tracking-tighter leading-none">{selectedCrop.yieldTarget}</h4>
             </div>
          </div>
        </div>

        <div className="lg:col-span-8 space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <AnimatePresence mode="wait">
              <MotionDiv 
                key={`${plants}-${selectedCropId}`}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="md:col-span-2 bg-[#1B4332] p-12 md:p-16 rounded-[70px] shadow-2xl border border-white/5 flex flex-col md:flex-row items-center gap-12 relative overflow-hidden"
              >
                <div className="absolute top-0 right-0 p-20 opacity-5 pointer-events-none text-white">
                   <Target className="w-96 h-96" />
                </div>
                
                <div className="relative z-10 flex-grow text-center md:text-left text-white">
                  <p className="text-[10px] font-black uppercase tracking-[0.4em] text-[#D4A373] mb-6 flex items-center justify-center md:justify-start gap-3">
                    <Target className="w-4 h-4" /> Population Totale
                  </p>
                  <h2 className="text-8xl md:text-[130px] font-black uppercase tracking-tighter leading-none tabular-nums mb-2">
                    {plants.toLocaleString()}
                  </h2>
                  <p className="text-xl font-bold uppercase tracking-widest opacity-40">Plants Estimés</p>
                </div>
                
                <div className="w-full md:w-80 bg-white/5 backdrop-blur-md border border-white/10 p-10 rounded-[50px] flex flex-col items-center text-center text-white">
                   <Weight className="w-10 h-10 text-[#D4A373] mb-6" />
                   <p className="text-[9px] font-black uppercase text-[#D4A373] tracking-widest mb-4">Semences (kg)</p>
                   <p className="text-5xl font-black mb-2">{seedMassKg}</p>
                   <p className="text-[8px] font-black uppercase opacity-30 tracking-widest">(Marge 10% incluse)</p>
                </div>
              </MotionDiv>
            </AnimatePresence>

            {/* BOUTON ACHAT DIRECT MARCHE */}
            <button 
              onClick={handleOrderIntrants}
              className="bg-[#D4A373] p-12 rounded-[60px] flex flex-col justify-between group shadow-4xl hover:bg-[#c69466] transition-all relative overflow-hidden text-white"
            >
               <div className="relative z-10 flex justify-between items-start mb-12">
                  <div className="w-16 h-16 bg-white/20 rounded-3xl flex items-center justify-center">
                     <ShoppingCart className="w-8 h-8" />
                  </div>
                  <ArrowRight className="w-8 h-8 group-hover:translate-x-3 transition-transform" />
               </div>
               <div className="relative z-10">
                  <h4 className="text-4xl font-black uppercase tracking-tighter leading-none mb-4">Acheter les <br/>Intrants.</h4>
                  <p className="text-[10px] font-black uppercase tracking-widest opacity-60">Semences & Engrais pour {selectedCrop.name}</p>
               </div>
            </button>

            <div className="bg-white p-10 rounded-[60px] shadow-sm border border-gray-100 flex flex-col h-full">
              <div className="flex justify-between items-center mb-10">
                <h4 className="text-[10px] font-black uppercase tracking-widest text-gray-400">Schéma de Semis</h4>
                <Maximize2 className="w-4 h-4 text-gray-300" />
              </div>
              <div className="flex-grow grid grid-cols-10 gap-2 p-6 bg-gray-50 rounded-[40px] opacity-80 border border-gray-100 shadow-inner overflow-hidden max-h-[250px]">
                {[...Array(100)].map((_, i) => (
                  <div key={i} className={`aspect-square rounded-full ${i < 60 ? 'bg-[#1B4332]' : 'bg-gray-200'}`} />
                ))}
              </div>
              <p className="mt-6 text-[9px] font-black uppercase tracking-widest text-center text-gray-400">Répartition théorique au m²</p>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-24 p-16 bg-white rounded-[80px] border border-gray-100 text-center shadow-sm relative overflow-hidden">
        <CheckCircle className="w-16 h-16 text-[#1B4332] mb-8 mx-auto" />
        <h3 className="text-4xl md:text-5xl font-black uppercase tracking-tighter mb-8 text-[#1B4332]">Prêt pour le Semis ?</h3>
        <p className="text-lg text-gray-400 font-bold max-w-2xl mx-auto leading-relaxed mb-12 uppercase tracking-widest">
          Respectez les écartements de <span className="text-[#1B4332] font-black">{Math.round(selectedCrop.spacingLine * 100)}cm x {Math.round(selectedCrop.spacingPlant * 100)}cm</span> pour une santé optimale des plants.
        </p>
        <button 
          onClick={() => setShowVideo(true)}
          className="bg-[#1B4332] text-white px-10 py-6 rounded-full font-black uppercase text-[10px] tracking-widest hover:bg-[#2D6A4F] transition-all flex items-center gap-3 shadow-xl"
        >
          <Play className="w-4 h-4" /> Guide de Traçage Expert
        </button>
      </div>

      <AnimatePresence>
        {showVideo && (
          <div className="fixed inset-0 z-[2000] flex items-center justify-center p-6 bg-black/90 backdrop-blur-xl">
             <MotionDiv initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="relative bg-[#081c15] w-full max-w-5xl rounded-[60px] overflow-hidden shadow-5xl border border-white/10">
                <div className="p-8 border-b border-white/5 flex justify-between items-center text-white">
                   <h2 className="text-2xl font-black uppercase tracking-tighter">Technique de Semis de Précision</h2>
                   <button onClick={() => setShowVideo(false)} className="p-4 bg-white/5 rounded-full text-white hover:bg-white/10 transition-all"><X className="w-6 h-6" /></button>
                </div>
                <div className="aspect-video bg-black relative">
  <iframe
    className="w-full h-full"
    src="https://www.youtube.com/embed/RMrbDSPJ5Q4"
    title="YouTube video player"
    frameBorder="0"
    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
    allowFullScreen
  ></iframe>
</div>

             </MotionDiv>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default DensityCalculatorPage;
