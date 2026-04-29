
import React, { useState, useMemo } from 'react';
import { Sprout, Calendar, ShieldCheck, Thermometer, Droplets, ChevronRight, Search, Loader2, Sparkles, AlertCircle } from 'lucide-react';
import { CROPS } from '../constants';
import { CropInfo } from '../types';
import { motion, AnimatePresence } from 'framer-motion';
import { GoogleGenAI, Type } from "@google/genai";
import BackButton from '../components/BackButton';

const RecommendationsPage: React.FC = () => {
  const [activeCategory, setActiveCategory] = useState<'Maraîchage' | 'Arboriculture'>('Maraîchage');
  const [searchTerm, setSearchTerm] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [aiCrop, setAiCrop] = useState<CropInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  const localCrops = useMemo(() => {
    return CROPS.filter(c => 
      c.category === activeCategory && 
      c.name.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [activeCategory, searchTerm]);

  const [selectedCrop, setSelectedCrop] = useState<CropInfo>(CROPS[0]);

  // Génération d'ITK par AgriBot
  const generateITK = async (name: string) => {
    setIsGenerating(true);
    setError(null);
    setAiCrop(null);
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: `Génère un itinéraire technique (ITK) détaillé pour la culture sénégalaise: "${name}". Inclus étapes, cycle, préparation, maintenance, protection bio. Format JSON.`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              category: { type: Type.STRING },
              spacingLine: { type: Type.NUMBER },
              spacingPlant: { type: Type.NUMBER },
              cycle: { type: Type.STRING },
              steps: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    desc: { type: Type.STRING }
                  }
                }
              },
              itinerary: {
                type: Type.OBJECT,
                properties: {
                  preparation: { type: Type.STRING },
                  maintenance: { type: Type.STRING },
                  protection: { type: Type.STRING }
                }
              }
            }
          }
        }
      });
      const data = JSON.parse(response.text || "{}");
      const completeData = { ...data, id: 'ai_' + Date.now() };
      setAiCrop(completeData);
      setSelectedCrop(completeData);
    } catch (e) {
      setError("Impossible de générer le guide pour cette culture.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSearchClick = () => {
    if (searchTerm.trim() && localCrops.length === 0) {
      generateITK(searchTerm);
    }
  };

  const displayCrop = aiCrop || selectedCrop;

  return (
    <div className="max-w-7xl mx-auto px-4 py-16">
      <BackButton />
      <div className="text-center mb-16">
        <h1 className="text-5xl font-black mb-4 uppercase tracking-tighter">Itinéraires Techniques (ITK)</h1>
        <p className="text-gray-500 font-bold uppercase text-[10px] tracking-widest">Guide Certifié AgriBot Expert</p>
      </div>

      <div className="flex flex-col lg:flex-row gap-12">
        <div className="lg:w-80 space-y-6">
          <div className="relative group">
            <input 
              type="text" 
              placeholder="Chercher une culture..." 
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full bg-gray-50 border-4 border-transparent focus:border-[#2D6A4F] rounded-[30px] pl-12 pr-4 py-5 text-sm font-black uppercase tracking-tight outline-none shadow-sm transition-all"
            />
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 group-focus-within:text-[#2D6A4F]" />
            {searchTerm && localCrops.length === 0 && !isGenerating && (
              <button 
                onClick={handleSearchClick}
                className="mt-4 w-full bg-[#D4A373]/10 text-[#7B4B2A] py-4 rounded-2xl text-[10px] font-black uppercase flex items-center justify-center gap-3 border border-[#D4A373]/30 hover:bg-[#D4A373]/20 transition-all"
              >
                <Sparkles className="w-4 h-4" /> Demander à AgriBot
              </button>
            )}
          </div>

          <div className="flex gap-2">
            <button onClick={() => { setActiveCategory('Maraîchage'); setAiCrop(null); }} className={`flex-1 py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest transition-all ${activeCategory === 'Maraîchage' ? 'bg-[#2D6A4F] text-white shadow-xl' : 'bg-gray-100 text-gray-400'}`}>Maraîchage</button>
            <button onClick={() => { setActiveCategory('Arboriculture'); setAiCrop(null); }} className={`flex-1 py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest transition-all ${activeCategory === 'Arboriculture' ? 'bg-[#7B4B2A] text-white shadow-xl' : 'bg-gray-100 text-gray-400'}`}>Arbres</button>
          </div>

          <div className="space-y-2 max-h-[400px] overflow-y-auto pr-2">
            {localCrops.map(c => (
              <button key={c.id} onClick={() => { setSelectedCrop(c); setAiCrop(null); }} className={`w-full text-left px-8 py-5 rounded-[24px] font-black text-sm flex justify-between items-center transition-all ${selectedCrop.id === c.id && !aiCrop ? 'bg-[#2D6A4F] text-white shadow-xl translate-x-2' : 'bg-gray-50 hover:bg-gray-100'}`}>
                {c.name}
                <ChevronRight className="w-4 h-4 opacity-30" />
              </button>
            ))}
          </div>
        </div>

        <div className="flex-grow min-h-[700px] relative">
          <AnimatePresence mode="wait">
            {isGenerating ? (
              <motion.div key="loader" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 flex flex-col items-center justify-center bg-gray-50 rounded-[60px] border border-gray-100">
                <Loader2 className="w-20 h-20 animate-spin text-[#D4A373] mb-8" />
                <p className="font-black text-3xl uppercase tracking-tighter">Rédaction AgriBot...</p>
                <p className="text-gray-400 text-[10px] font-bold uppercase tracking-[0.3em] mt-4">Analyse des cycles saisonniers</p>
              </motion.div>
            ) : error ? (
              <motion.div key="error" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="absolute inset-0 flex flex-col items-center justify-center bg-red-50 rounded-[60px] border border-red-100 p-12 text-center">
                <AlertCircle className="w-20 h-20 text-red-500 mb-8" />
                <h3 className="text-3xl font-black text-red-900 mb-2 uppercase tracking-tighter">Culture Inconnue</h3>
                <p className="text-red-700 font-medium">{error}</p>
              </motion.div>
            ) : displayCrop && (
              <motion.div key={displayCrop.id} initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="bg-white rounded-[60px] shadow-4xl border border-gray-50 overflow-hidden h-full flex flex-col">
                <div className={`p-16 text-white ${displayCrop.id.startsWith('ai_') ? 'bg-[#1b4332]' : (displayCrop.category === 'Maraîchage' ? 'bg-[#2D6A4F]' : 'bg-[#7B4B2A]')}`}>
                  <div className="flex items-center gap-6 mb-8">
                    <span className="bg-white/20 px-6 py-2 rounded-full text-[10px] font-black uppercase tracking-widest">{displayCrop.category}</span>
                    {displayCrop.id.startsWith('ai_') && <span className="bg-[#D4A373] text-gray-900 px-6 py-2 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-3"><Sparkles className="w-4 h-4" /> AgriBot Expert</span>}
                  </div>
                  <h2 className="text-7xl lg:text-[6rem] font-black tracking-tighter leading-none mb-10">{displayCrop.name}</h2>
                  <div className="flex flex-wrap gap-12 opacity-80 font-black uppercase text-[11px] tracking-widest">
                    <span className="flex items-center gap-3"><Calendar className="w-5 h-5" /> Cycle : {displayCrop.cycle}</span>
                    <span className="flex items-center gap-3"><Droplets className="w-5 h-5" /> {displayCrop.spacingLine}m x {displayCrop.spacingPlant}m</span>
                  </div>
                </div>

                <div className="p-16 flex-grow">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-10 mb-20">
                    {displayCrop.steps.map((s, i) => (
                      <div key={i} className="bg-gray-50 p-10 rounded-[40px] border-2 border-transparent hover:border-[#2D6A4F]/20 transition-all flex flex-col">
                        <span className="text-[10px] font-black text-[#2D6A4F] mb-6 block uppercase tracking-widest">Étape {i+1}</span>
                        <h4 className="font-black text-2xl mb-6 tracking-tighter uppercase leading-none">{s.title}</h4>
                        <p className="text-gray-500 text-sm leading-relaxed font-medium flex-grow">{s.desc}</p>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-12 pt-16 border-t border-gray-100">
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
                      <div className="bg-green-50/50 p-12 rounded-[50px]">
                        <h4 className="flex items-center gap-4 font-black text-3xl uppercase tracking-tighter mb-8 text-[#2D6A4F]">
                          <Thermometer className="w-8 h-8" /> Entretien (ITK)
                        </h4>
                        <p className="text-gray-700 font-bold text-lg leading-relaxed">{displayCrop.itinerary.maintenance}</p>
                      </div>
                      <div className="bg-red-50/50 p-12 rounded-[50px]">
                        <h4 className="flex items-center gap-4 font-black text-3xl uppercase tracking-tighter mb-8 text-red-600">
                          <ShieldCheck className="w-8 h-8" /> Protection Bio
                        </h4>
                        <p className="text-gray-700 font-bold text-lg leading-relaxed">{displayCrop.itinerary.protection}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};

export default RecommendationsPage;
