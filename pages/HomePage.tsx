
import React, { useState, useEffect } from 'react';
import * as ReactRouterDOM from 'react-router-dom';
import { motion } from 'framer-motion';
import { 
  Microscope, Scan, Bot, ArrowUpRight,
  Sparkles, TrendingUp, ChevronRight, Lightbulb,
  BrainCircuit
} from 'lucide-react';
import { useAuth } from '../App';

const { Link } = ReactRouterDOM as any;
const MotionDiv = motion.div as any;

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000';

interface DernierDiagnostic {
  parcelle_nom: string | null;
  date_diagnostic: string;
  itk?: { culture_recommandee?: string | null } | null;
}

export const AgriScanLogo: React.FC<{ className?: string }> = ({ className }) => (
  <div className={`bg-[#1B4332] rounded-2xl flex items-center justify-center shadow-xl ${className}`}>
    <Scan className="w-1/2 h-1/2 text-[#D4A373]" />
  </div>
);

export default function HomePage() {
  const { user, isDemoMode } = useAuth();
  const compteReel = !!user && !isDemoMode;
  const [dernier, setDernier] = useState<DernierDiagnostic | null>(null);

  // "Reprendre ma dernière analyse" : uniquement pour un vrai compte qui a déjà une
  // analyse enregistrée (même endpoint que l'écran d'analyse du sol) — aucune carte,
  // donc aucune fausse donnée, sinon.
  useEffect(() => {
    if (!compteReel || !user) { setDernier(null); return; }
    const controle = new AbortController();
    fetch(`${API_BASE_URL}/api/historique/dernier-diagnostic?user_id=${user.id}`, { signal: controle.signal })
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(d => setDernier(d?.trouve ? d : null))
      .catch(() => { if (!controle.signal.aborted) setDernier(null); });
    return () => controle.abort();
  }, [compteReel, user?.id]);

  const prenom = compteReel ? user!.name.split(' ')[0] : null;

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
              <span className="text-[11px] font-black uppercase tracking-[0.5em] text-[#D4A373]">
                {user ? 'Bassin Arachidier • Sénégal' : 'Innovation Souveraine'}
              </span>
            </div>
            <h1 className="text-4xl min-[400px]:text-5xl md:text-7xl font-black text-[#1B4332] tracking-tighter uppercase leading-none">
              {user ? (
                prenom ? (
                  <>Dalal jàmm, <br/><span className="text-[#D4A373] italic">"{prenom}"</span>.</>
                ) : (
                  <>Dalal jàmm<span className="text-[#D4A373]">.</span></>
                )
              ) : (
                <>AgriScan<span className="text-[#D4A373]">+</span></>
              )}
            </h1>
            <p className="text-gray-500 font-bold text-xs md:text-sm uppercase tracking-widest mt-2 max-w-xl">
              {user ? 'Votre tableau de bord agronomique intelligent est prêt.' : 'Laboratoire numérique de terrain.'}
            </p>
          </motion.div>
        </div>

        {dernier && (
          <Link
            to="/analyse-sol-v2"
            className="mb-4 md:mb-6 bg-white rounded-[40px] md:rounded-[50px] p-6 md:px-12 md:py-8 flex items-center justify-between gap-6 group border border-gray-100 hover:shadow-xl transition-all"
          >
            <div className="min-w-0">
              <p className="text-[11px] font-black uppercase tracking-widest text-[#D4A373] mb-1">Dernière analyse</p>
              <h4 className="text-2xl md:text-3xl font-black uppercase tracking-tighter text-[#1B4332] leading-none mb-2 truncate">
                {dernier.parcelle_nom || 'Ma parcelle'}
              </h4>
              <p className="text-xs md:text-sm font-bold uppercase tracking-wider text-gray-500">
                Diagnostic du {new Date(dernier.date_diagnostic).toLocaleDateString('fr-FR')}
                {dernier.itk?.culture_recommandee ? ` · Culture recommandée : ${dernier.itk.culture_recommandee}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-2 text-[#1B4332] font-black uppercase tracking-widest text-xs flex-shrink-0">
              <span className="hidden sm:inline">Reprendre</span>
              <ChevronRight className="w-8 h-8 text-gray-300 group-hover:text-[#D4A373] group-hover:translate-x-2 transition-all" />
            </div>
          </Link>
        )}

        {/* GRID PRINCIPALE BENTO (9 BLOCS) */}
        {/* Les gros textes se calent sur la largeur de leur carte (unités cqw des container
            queries) : avec des tailles fixes, "ANALYSE" / "AGRIBOT" / "30°C" débordaient
            de leur carte en tablette (768) et petit portable (1024). */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6 lg:auto-rows-[minmax(240px,_auto)]">

          {/* 1. ANALYSE SOLS (2x2) */}
          <Link
            to="/analyse-sol-v2"
            className="[container-type:inline-size] md:col-span-2 lg:row-span-2 bg-white rounded-[40px] md:rounded-[60px] p-8 md:p-16 flex flex-col justify-between group shadow-[0_4px_30px_rgba(0,0,0,0.02)] hover:shadow-2xl transition-all duration-500 relative border border-gray-50 overflow-hidden"
          >
            <div className="absolute top-[-50px] right-[-50px] opacity-[0.03] group-hover:opacity-[0.07] transition-opacity pointer-events-none">
              <Microscope className="w-96 h-96" />
            </div>

            <div className="space-y-6 relative z-10">
               <div className="flex items-center gap-3 bg-[#F0F4F2] px-5 py-2.5 rounded-full w-fit">
                  <div className="w-2 h-2 bg-[#2D6A4F] rounded-full animate-pulse"></div>
                  <span className="text-[11px] font-black uppercase tracking-widest text-[#2D6A4F]">Diagnostic NPK</span>
               </div>
               <h1 className="text-[length:min(21cqw,8rem)] font-black uppercase tracking-tighter leading-[0.8] text-[#1B4332]">
                  Analyse<br/>
                  <span className="text-[#D4A373]">Sols.</span>
               </h1>
               <p className="text-gray-500 font-bold text-sm md:text-base max-w-sm leading-tight uppercase tracking-wider">
                  Vision spectrale instantanée pour optimiser vos fertilisants.
               </p>
            </div>

            <div className="mt-12 flex items-end justify-end relative z-10">
               <div className="w-16 h-16 md:w-24 md:h-24 bg-[#1B4332] rounded-[24px] md:rounded-[40px] flex items-center justify-center text-white group-hover:bg-[#D4A373] group-hover:text-gray-950 transition-all duration-500 shadow-xl group-hover:rotate-12">
                  <ArrowUpRight className="w-8 h-8 md:w-12 md:h-12" />
               </div>
            </div>
          </Link>

          {/* 6. AGRIBOT (2x1) */}
          <Link 
            to="/chat"
            className="[container-type:inline-size] md:col-span-2 bg-[#1B4332] rounded-[40px] md:rounded-[50px] p-8 flex flex-col justify-between group hover:brightness-110 transition-all text-white shadow-lg"
          >
            <div className="flex justify-between items-start">
               <Bot className="w-10 h-10 text-[#D4A373] group-hover:rotate-12 transition-transform" />
               <BrainCircuit className="w-4 h-4 text-white/20 animate-pulse" />
            </div>
            <div className="mt-12">
               <h4 className="text-[length:min(14cqw,2.5rem)] font-black uppercase tracking-tighter mb-1 leading-none">AgriBot</h4>
               <p className="text-[11px] font-black uppercase tracking-widest text-white/70">Expert IA</p>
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
                  <p className="text-[11px] font-black uppercase tracking-widest text-gray-500">Patrimoine & Terroir</p>
               </div>
            </div>
            <ChevronRight className="w-8 h-8 text-gray-200 group-hover:text-[#D4A373] group-hover:translate-x-2 transition-all" />
          </Link>

        </div>

        {/* FOOTER */}
        <div className="mt-16 flex flex-wrap gap-12 opacity-50 items-center justify-center md:justify-start">
           <span className="text-[10px] font-black uppercase tracking-[0.4em] text-gray-900">© {new Date().getFullYear()} AGRISCAN+</span>
        </div>
      </div>

    </div>
  );
}
