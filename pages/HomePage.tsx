
import React, { useState, useEffect } from 'react';
import * as ReactRouterDOM from 'react-router-dom';
import { motion } from 'framer-motion';
import { 
  CloudSun, Microscope, Scan, Bot, ArrowUpRight,
  Sparkles, TrendingUp, ChevronRight, Lightbulb,
  BrainCircuit
} from 'lucide-react';
import { useAuth } from '../App';

const { Link } = ReactRouterDOM as any;
const MotionDiv = motion.div as any;

export const AgriScanLogo: React.FC<{ className?: string }> = ({ className }) => (
  <div className={`bg-[#1B4332] rounded-2xl flex items-center justify-center shadow-xl ${className}`}>
    <Scan className="w-1/2 h-1/2 text-[#D4A373]" />
  </div>
);

// Petite carte météo (remplace l'ancien module /meteo, supprimé à la demande de
// l'utilisateur) : température et condition actuelles de Kaolack, via Open-Meteo
// (gratuit, sans clé). L'ancienne carte affichait un "34" écrit en dur marqué "Live".
const METEO_URL =
  'https://api.open-meteo.com/v1/forecast?latitude=14.15&longitude=-16.07&current=temperature_2m,weather_code&timezone=Africa%2FDakar';

const conditionMeteo = (code: number): string => {
  if (code <= 1) return 'Ensoleillé';
  if (code === 2) return 'Partiellement nuageux';
  if (code === 3) return 'Nuageux';
  if (code === 45 || code === 48) return 'Brouillard';
  if (code >= 51 && code <= 57) return 'Bruine';
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'Pluie';
  if (code >= 95) return 'Orage';
  return 'Variable';
};

const CarteMeteo: React.FC = () => {
  const [meteo, setMeteo] = useState<{ temp: number; condition: string } | 'erreur' | null>(null);

  useEffect(() => {
    const controle = new AbortController();
    fetch(METEO_URL, { signal: controle.signal })
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(d => setMeteo({ temp: Math.round(d.current.temperature_2m), condition: conditionMeteo(d.current.weather_code) }))
      .catch(() => { if (!controle.signal.aborted) setMeteo('erreur'); });
    return () => controle.abort();
  }, []);

  return (
    <div className="md:col-span-1 bg-[#7B4B2A] rounded-[40px] md:rounded-[50px] p-8 flex flex-col justify-between text-white">
      <div className="flex justify-between items-start">
        <CloudSun className="w-10 h-10 text-white/60" />
        <span className="text-xs font-bold text-[#D4A373]">Aujourd'hui</span>
      </div>
      <div className="mt-8">
        {meteo && meteo !== 'erreur' ? (
          <>
            <div className="text-6xl md:text-7xl font-black leading-none tracking-tighter mb-2">{meteo.temp}°C</div>
            <p className="text-sm font-semibold text-white/80">{meteo.condition} · Kaolack</p>
          </>
        ) : (
          <p className="text-sm font-semibold text-white/80">
            {meteo === 'erreur' ? 'Météo indisponible pour le moment' : 'Chargement de la météo…'}
          </p>
        )}
      </div>
    </div>
  );
};

export default function HomePage() {
  const { user } = useAuth();

  return (
    <div className="relative bg-[#FDFCF8] min-h-screen p-4 md:p-8 lg:p-12 overflow-x-hidden">
      <div className="max-w-[1400px] mx-auto">
        
        {/* MESSAGE DE BIENVENUE */}
        <div className="mb-12 md:mb-16">
          <motion.div 
            initial={{ opacity: 0, y: 20 }} 
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col gap-3"
          >
            <div className="flex items-center gap-3">
              <span className="w-12 h-[2px] bg-[#D4A373]"></span>
              <span className="text-[10px] font-black uppercase tracking-[0.5em] text-[#D4A373]">
                {user ? 'Bassin Arachidier • Sénégal' : 'Innovation Souveraine'}
              </span>
            </div>
            <h1 className="text-5xl md:text-7xl font-black text-[#1B4332] tracking-tighter uppercase leading-none">
              {user ? (
                <>Dalal jàmm, <br/><span className="text-[#D4A373] italic">"{user.name.split(' ')[0]}"</span>.</>
              ) : (
                <>AgriScan<span className="text-[#D4A373]">+</span></>
              )}
            </h1>
            <p className="text-gray-400 font-bold text-xs md:text-sm uppercase tracking-widest mt-2 max-w-xl">
              {user ? 'Votre tableau de bord agronomique intelligent est prêt.' : 'Laboratoire numérique de terrain.'}
            </p>
          </motion.div>
        </div>

        {/* GRID PRINCIPALE BENTO (9 BLOCS) */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 md:gap-6 lg:auto-rows-[minmax(240px,_auto)]">
          
          {/* 1. ANALYSE SOLS (2x2) */}
          <Link
            to="/analyse-sol-v2"
            className="md:col-span-2 md:row-span-2 bg-white rounded-[40px] md:rounded-[60px] p-8 md:p-16 flex flex-col justify-between group shadow-[0_4px_30px_rgba(0,0,0,0.02)] hover:shadow-2xl transition-all duration-500 relative border border-gray-50 overflow-hidden"
          >
            <div className="absolute top-[-50px] right-[-50px] opacity-[0.03] group-hover:opacity-[0.07] transition-opacity pointer-events-none">
              <Microscope className="w-96 h-96" />
            </div>

            <div className="space-y-6 relative z-10">
               <div className="flex items-center gap-3 bg-[#F0F4F2] px-5 py-2.5 rounded-full w-fit">
                  <div className="w-2 h-2 bg-[#2D6A4F] rounded-full animate-pulse"></div>
                  <span className="text-[9px] font-black uppercase tracking-widest text-[#2D6A4F]">Diagnostic NPK</span>
               </div>
               <h1 className="text-6xl md:text-8xl lg:text-8xl 2xl:text-9xl font-black uppercase tracking-tighter leading-[0.8] text-[#1B4332]">
                  Analyse<br/>
                  <span className="text-[#D4A373]">Sols.</span>
               </h1>
               <p className="text-gray-400 font-bold text-sm md:text-base max-w-sm leading-tight uppercase tracking-wider">
                  Vision spectrale instantanée pour optimiser vos fertilisants.
               </p>
            </div>

            <div className="mt-12 flex items-end justify-end relative z-10">
               <div className="w-16 h-16 md:w-24 md:h-24 bg-[#1B4332] rounded-[24px] md:rounded-[40px] flex items-center justify-center text-white group-hover:bg-[#D4A373] group-hover:text-gray-950 transition-all duration-500 shadow-xl group-hover:rotate-12">
                  <ArrowUpRight className="w-8 h-8 md:w-12 md:h-12" />
               </div>
            </div>
          </Link>

          {/* 2. MÉTÉO (1x1) */}
          <CarteMeteo />

          {/* 6. AGRIBOT (1x1) */}
          <Link 
            to="/chat"
            className="md:col-span-1 bg-[#1B4332] rounded-[40px] md:rounded-[50px] p-8 flex flex-col justify-between group hover:brightness-110 transition-all text-white shadow-lg"
          >
            <div className="flex justify-between items-start">
               <Bot className="w-10 h-10 text-[#D4A373] group-hover:rotate-12 transition-transform" />
               <BrainCircuit className="w-4 h-4 text-white/20 animate-pulse" />
            </div>
            <div className="mt-12">
               <h4 className="text-3xl font-black uppercase tracking-tighter mb-1 leading-none">AgriBot</h4>
               <p className="text-[9px] font-black uppercase tracking-widest text-white/40">Expert IA</p>
            </div>
          </Link>

          {/* 9. SAVOIRS LOCAUX (2x1) */}
          <Link 
            to="/savoirs"
            className="md:col-span-2 bg-white rounded-[40px] md:rounded-[50px] p-8 md:px-12 flex items-center justify-between group border border-gray-100 hover:shadow-xl transition-all relative overflow-hidden"
          >
            <div className="flex items-center gap-8">
               <div className="w-16 h-16 bg-[#2D6A4F]/10 rounded-3xl flex items-center justify-center text-[#2D6A4F] group-hover:bg-[#2D6A4F] group-hover:text-white transition-all">
                  <Lightbulb className="w-8 h-8" />
               </div>
               <div>
                  <h4 className="text-4xl font-black uppercase tracking-tighter text-[#1B4332] leading-none mb-1">Savoirs Locaux</h4>
                  <p className="text-[10px] font-black uppercase tracking-widest text-gray-400">Patrimoine & Terroir</p>
               </div>
            </div>
            <ChevronRight className="w-8 h-8 text-gray-200 group-hover:text-[#D4A373] group-hover:translate-x-2 transition-all" />
          </Link>

        </div>

        {/* FOOTER */}
        <div className="mt-16 flex flex-wrap gap-12 opacity-30 items-center justify-center md:justify-start">
           <span className="text-[9px] font-black uppercase tracking-[0.4em] text-gray-900">© {new Date().getFullYear()} AGRISCAN+</span>
        </div>
      </div>

    </div>
  );
}
