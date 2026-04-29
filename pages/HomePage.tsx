
import React, { useState } from 'react';
import * as ReactRouterDOM from 'react-router-dom';
import { motion } from 'framer-motion';
import { 
  CloudSun, Microscope, Bot, BookOpen, Mic, ArrowUpRight,
  Scan, Sparkles, TrendingUp, Play, Sun, Info, Key, Settings,
  Zap, ChevronRight, LayoutGrid, Shield, Lightbulb, Calculator,
  MessageSquare, BookMarked, BrainCircuit, Globe
} from 'lucide-react';
import VoiceAssistant from '../components/VoiceAssistant';
import { useAuth } from '../App';

const { Link } = ReactRouterDOM as any;
const MotionDiv = motion.div as any;

export const AgriScanLogo: React.FC<{ className?: string }> = ({ className }) => (
  <div className={`bg-[#1B4332] rounded-2xl flex items-center justify-center shadow-xl ${className}`}>
    <Scan className="w-1/2 h-1/2 text-[#D4A373]" />
  </div>
);

export default function HomePage() {
  const [isVoiceOpen, setIsVoiceOpen] = useState(false);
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
            to="/analyse-sol"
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
               <h1 className="text-6xl md:text-8xl lg:text-9xl font-black uppercase tracking-tighter leading-[0.8] text-[#1B4332]">
                  Analyse<br/>
                  <span className="text-[#D4A373]">Sols.</span>
               </h1>
               <p className="text-gray-400 font-bold text-sm md:text-base max-w-sm leading-tight uppercase tracking-wider">
                  Vision spectrale instantanée pour optimiser vos fertilisants.
               </p>
            </div>

            <div className="mt-12 flex items-end justify-between relative z-10">
               <div className="w-16 h-16 md:w-24 md:h-24 bg-[#1B4332] rounded-[24px] md:rounded-[40px] flex items-center justify-center text-white group-hover:bg-[#D4A373] group-hover:text-gray-950 transition-all duration-500 shadow-xl group-hover:rotate-12">
                  <ArrowUpRight className="w-8 h-8 md:w-12 md:h-12" />
               </div>
               <div className="flex gap-2">
                  <span className="px-5 py-3 bg-[#F8F9FA] rounded-2xl text-[10px] font-black text-gray-400 uppercase tracking-widest hover:bg-[#1B4332] hover:text-white transition-all cursor-default">Dior</span>
                  <span className="px-5 py-3 bg-[#F8F9FA] rounded-2xl text-[10px] font-black text-gray-400 uppercase tracking-widest hover:bg-[#1B4332] hover:text-white transition-all cursor-default">Dek</span>
               </div>
            </div>
          </Link>

          {/* 2. VISION IA (1x1) */}
          <Link 
            to="/vision"
            className="md:col-span-1 bg-[#051610] rounded-[40px] md:rounded-[50px] p-8 flex flex-col justify-between group hover:brightness-110 transition-all text-white relative overflow-hidden"
          >
            <div className="flex justify-between items-start">
              <div className="w-12 h-12 bg-white/10 rounded-2xl flex items-center justify-center border border-white/5 group-hover:rotate-12 transition-transform">
                <Scan className="w-6 h-6 text-[#D4A373]" />
              </div>
              <Sparkles className="w-5 h-5 text-white/20 animate-pulse" />
            </div>
            <div className="mt-12">
              <h3 className="text-3xl font-black uppercase tracking-tighter leading-none mb-2">Vision IA</h3>
              <p className="text-[9px] font-black uppercase tracking-widest text-white/40">Ravageurs</p>
            </div>
          </Link>

          {/* 3. MÉTÉO (1x1) */}
          <Link 
            to="/meteo"
            className="md:col-span-1 bg-[#7B4B2A] rounded-[40px] md:rounded-[50px] p-8 flex flex-col justify-between group hover:brightness-110 transition-all text-white"
          >
            <div className="flex justify-between items-start">
              <CloudSun className="w-10 h-10 text-white/60 group-hover:scale-110 transition-transform" />
              <span className="text-[9px] font-black uppercase tracking-widest opacity-40">Live</span>
            </div>
            <div className="mt-8">
              <div className="flex items-baseline gap-1 mb-2">
                <span className="text-7xl font-black leading-none tracking-tighter">34</span>
                <span className="text-xl font-black text-white/40">°</span>
              </div>
              <p className="text-[9px] font-black uppercase tracking-widest text-white/40">Précision Kaolack</p>
            </div>
          </Link>

          {/* 4. MARCHÉ (1x1) */}
          <Link 
            to="/marketplace"
            className="md:col-span-1 bg-[#F9F7F2] rounded-[40px] md:rounded-[50px] p-8 flex flex-col justify-between group border border-[#D4A373]/10 hover:bg-white hover:shadow-xl transition-all"
          >
            <div className="flex justify-between items-start">
               <TrendingUp className="w-10 h-10 text-[#2D6A4F] group-hover:translate-x-1 group-hover:-translate-y-1 transition-transform" />
               <span className="bg-[#2D6A4F]/10 text-[#2D6A4F] px-3 py-1 rounded-lg text-[9px] font-black">+5.2%</span>
            </div>
            <div className="mt-12">
               <h4 className="text-3xl font-black uppercase tracking-tighter text-[#1B4332] mb-1">Marché</h4>
               <p className="text-[9px] font-black uppercase tracking-widest text-gray-400">Vente & Troc</p>
            </div>
          </Link>

          {/* 5. CALCUL DENSITÉ (1x1) */}
          <Link 
            to="/calculateur"
            className="md:col-span-1 bg-[#1B4332] rounded-[40px] md:rounded-[50px] p-8 flex flex-col justify-between group hover:brightness-125 transition-all text-white border border-white/5 shadow-xl relative overflow-hidden"
          >
            <div className="absolute -right-4 -bottom-4 opacity-10">
              <Calculator className="w-24 h-24" />
            </div>
            <div className="flex justify-between items-start">
               <Calculator className="w-10 h-10 text-[#D4A373] group-hover:scale-110 transition-transform" />
               <Zap className="w-4 h-4 text-[#D4A373] animate-pulse" />
            </div>
            <div className="mt-12 relative z-10">
               <h4 className="text-3xl font-black uppercase tracking-tighter leading-none mb-1">Densité</h4>
               <p className="text-[9px] font-black uppercase tracking-widest text-[#D4A373]/60">Calcul Semis</p>
            </div>
          </Link>

          {/* 6. CONSEIL VOCAL (2x1) */}
          <div 
            onClick={() => setIsVoiceOpen(true)}
            className="md:col-span-2 bg-[#051610] rounded-[40px] md:rounded-[50px] p-8 md:px-12 flex items-center justify-between group cursor-pointer hover:brightness-125 transition-all text-white relative overflow-hidden shadow-2xl"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
            
            <div className="relative z-10">
               <div className="bg-white/5 px-4 py-2 rounded-full w-fit mb-4 border border-white/5">
                  <span className="text-[9px] font-black uppercase tracking-widest text-white/50">Canal Audio Live</span>
               </div>
               <h3 className="text-4xl md:text-6xl font-black uppercase tracking-tighter">Conseil <br/>Vocal.</h3>
            </div>
            <div className="w-24 h-24 md:w-32 md:h-32 bg-[#D4A373] rounded-full flex items-center justify-center text-gray-950 shadow-[0_0_50px_rgba(212,163,115,0.3)] group-hover:scale-110 transition-transform relative z-10">
               <Mic className="w-10 h-10 md:w-14 md:h-14 animate-pulse" />
            </div>
          </div>

          {/* 7. ACADÉMIE (1x1) */}
          <Link 
            to="/academie"
            className="md:col-span-1 bg-white rounded-[40px] md:rounded-[50px] p-8 flex flex-col items-center justify-center group border border-gray-100 hover:shadow-2xl transition-all"
          >
             <div className="w-14 h-14 bg-gray-50 rounded-3xl flex items-center justify-center mb-5 group-hover:bg-[#D4A373] transition-colors">
               <Play className="w-8 h-8 text-[#D4A373] fill-[#D4A373] group-hover:text-white group-hover:fill-white transition-colors" />
             </div>
             <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-gray-900">Académie</h4>
          </Link>

          {/* 8. AGRIBOT (1x1) */}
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
           <span className="text-[9px] font-black uppercase tracking-[0.4em] text-gray-900">© 2025 AGRISCAN+</span>
        </div>
      </div>

      <VoiceAssistant isOpen={isVoiceOpen} onClose={() => setIsVoiceOpen(false)} />
    </div>
  );
}
