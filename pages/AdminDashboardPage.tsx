
import React, { useState, useMemo, useEffect } from 'react';
import * as ReactRouterDOM from 'react-router-dom';
import { 
  Video, Play, ShieldCheck, BookOpen, 
  Clock, ChevronRight, Search, Sparkles, 
  Filter, X, Info, Layers, Zap, Hand, Loader2, Download, Award, BarChart, CheckCircle2, Bookmark, Flame,
  CheckCircle, CircleDashed, FileText, Share2, Star, Cpu, Globe, Rocket, DollarSign, BrainCircuit
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import BackButton from '../components/BackButton';
import { AcademyVideo } from '../types';
import { useAuth } from '../App';
import { LabStepsExplorer } from '../components/LabSteps';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

const { useLocation } = ReactRouterDOM as any;
const MotionDiv = motion.div as any;

interface AICourse {
  title: string;
  summary: string;
  sections: { subtitle: string; content: string }[];
  practicalTip: string;
  difficulty: 'Débutant' | 'Intermédiaire' | 'Expert';
  learningObjectives: string[];
}

const AcademyPage: React.FC = () => {
  const { user } = useAuth();
  const location = useLocation();
  const [activeCategory, setActiveCategory] = useState<string>('Tous');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedVideo, setSelectedVideo] = useState<AcademyVideo | null>(null);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiCourse, setAiCourse] = useState<AICourse | null>(null);
  const [localProgress, setLocalProgress] = useState<Record<string, number>>({});

  const categories = ['Tous', 'Tech', 'Business', 'Irrigation', 'Bio', 'Cultures'];

  useEffect(() => {
    if (location.state?.topic) {
      setSearchTerm(location.state.topic);
      generateAICourse(location.state.topic);
    }
  }, [location]);

  // Fix: AcademyVideo categories updated in types.ts to include 'Tech', 'Business', 'Bio'
  const allVideos: AcademyVideo[] = [
    { 
      id: 'drone-01', title: "Pilote de Drone : Diagnostic Aérien", category: 'Tech', duration: "24:15", 
      thumbnail: "https://images.unsplash.com/photo-1508614589041-895b88991e3e?auto=format&fit=crop&q=80&w=800",
      videoUrl: "https://www.youtube.com/embed/9w2Z_G4Ev9o", 
      level: "Avancé", summary: "Utilisez la télédétection pour identifier les carences en azote avant qu'elles ne soient visibles à l'œil nu.", transcription: true, progress: 0
    },
    { 
      id: 'hydro-02', title: "Hydroponie : Cultiver sans terre au Sénégal", category: 'Tech', duration: "15:40", 
      thumbnail: "https://images.unsplash.com/photo-1558449028-b53a39d100fc?auto=format&fit=crop&q=80&w=800",
      videoUrl: "https://www.youtube.com/embed/S_8q0P9S6Dk",
      level: "Intermédiaire", summary: "Économisez 90% d'eau en cultivant vos laitues et fraises hors-sol dans des systèmes NFT.", transcription: true, progress: 45
    },
    { 
      id: 'solar-03', title: "Masterclass Pompage Solaire Automatisé", category: 'Irrigation', duration: "12:10", 
      thumbnail: "https://images.unsplash.com/photo-1508514177221-188b1cf16e9d?auto=format&fit=crop&q=80&w=800",
      videoUrl: "https://www.youtube.com/embed/5U7zB1G9Vxw",
      level: "Intermédiaire", summary: "Dimensionner son installation solaire et coupler avec des capteurs d'humidité LoRa.", transcription: true, progress: 10
    },
    { 
      id: 'export-04', title: "Exporter vers l'Europe : Certification Bio", category: 'Business', duration: "32:00", 
      thumbnail: "https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&q=80&w=800",
      videoUrl: "https://www.youtube.com/embed/qYpYjX6x_E8",
      level: "Avancé", summary: "Comprendre les normes GlobalGAP et Bio-Suisse pour maximiser vos revenus à l'export.", transcription: true, progress: 0
    },
    { 
      id: 'vermi-05', title: "L'Or Noir : Le Vermicompostage", category: 'Bio', duration: "09:30", 
      thumbnail: "https://images.unsplash.com/photo-1592982537447-7440770cbfc9?auto=format&fit=crop&q=80&w=800",
      videoUrl: "https://www.youtube.com/embed/mG33mFq_e8Y",
      level: "Débutant", summary: "Élevez des vers de terre pour produire l'engrais le plus puissant du monde à partir de vos déchets.", transcription: true, progress: 100
    }
  ];

  const generateAICourse = async (topic?: string) => {
    const query = topic || searchTerm;
    if (!query.trim()) return;
    setIsAiLoading(true);
    setAiCourse(null);
    
    try {
      // Génération via le backend (POST /api/agribot/chat, Mistral) depuis le
      // 2026-09-20 — l'appel Gemini direct depuis le navigateur est mort (compte
      // banni côté API Generative Language) ET exposait de toute façon une clé en
      // clair dans le bundle JS public. Mistral n'a pas d'équivalent au
      // responseSchema strict de Gemini : la forme JSON attendue est décrite dans
      // le prompt (même pattern que KnowledgePage.tsx::askAgriBot), avec
      // json_object pour forcer un JSON valide.
      const response = await fetch(`${API_BASE_URL}/api/agribot/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [{
            role: 'user',
            content: `Génère une Masterclass d'agriculture futuriste pour : "${query}". Focus sur les technologies disruptives et le profit élevé. Réponds UNIQUEMENT avec un objet JSON valide, sans texte autour, avec exactement ces clés : title (string), summary (string), learningObjectives (tableau de 4 strings), sections (tableau de 3 objets {subtitle, content} d'environ 200 mots chacun), practicalTip (string, un conseil de "Génie du Champ"), difficulty (string : "Débutant", "Intermédiaire" ou "Expert").`,
          }],
          json_object: true,
        }),
      });
      if (!response.ok) throw new Error(`Backend AgriBot HTTP ${response.status}`);
      const payload = await response.json();
      setAiCourse(JSON.parse(payload?.reponse || "{}"));
    } catch (e) {
      alert("Erreur AgriBot : Impossible de générer le contenu.");
    } finally {
      setIsAiLoading(false);
    }
  };

  const handleMarkAsComplete = (id: string) => {
    setLocalProgress(prev => ({ ...prev, [id]: 100 }));
    alert("🚀 Module Maîtrisé ! Vos badges de compétence ont été mis à jour.");
    setSelectedVideo(null);
  };

  const filteredVideos = useMemo(() => {
    return allVideos.filter(v => {
      const matchesCat = activeCategory === 'Tous' || v.category === activeCategory;
      const matchesSearch = v.title.toLowerCase().includes(searchTerm.toLowerCase());
      return matchesCat && matchesSearch;
    });
  }, [activeCategory, searchTerm]);

  return (
    <div className="max-w-7xl mx-auto px-4 py-20 min-h-screen bg-[#FDFCF8]">
      <BackButton />
      
      {/* Header Premium LMS */}
      <div className="flex flex-col lg:flex-row justify-between items-start mb-24 gap-12">
        <div className="max-w-3xl">
          <div className="flex items-center gap-3 mb-8">
            <span className="bg-[#1B4332] text-[#D4A373] px-5 py-2 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-2 shadow-xl border border-[#D4A373]/20">
              <Rocket className="w-4 h-4" /> Académie Agri-Elite
            </span>
            <span className="bg-orange-500 text-white px-4 py-2 rounded-full text-[9px] font-black uppercase animate-pulse">Live</span>
          </div>
          <h1 className="text-6xl md:text-8xl font-black mb-8 uppercase tracking-tighter text-gray-950 leading-[0.85]">
            Hacker le <br /><span className="text-[#D4A373]">Champ.</span>
          </h1>
          <p className="text-xl text-gray-400 font-bold uppercase tracking-widest max-w-xl leading-relaxed">
            Ne cultivez pas seulement. Gérez une entreprise technologique de souveraineté alimentaire.
          </p>
        </div>

        {/* User Stats Card Premium */}
        <div className="bg-[#1B4332] p-10 rounded-[60px] shadow-5xl border border-white/5 text-white flex flex-col gap-8 min-w-[300px]">
           <div className="flex justify-between items-center border-b border-white/10 pb-6">
              <div>
                <p className="text-[9px] font-black uppercase text-[#D4A373] tracking-widest">Niveau Master</p>
                <p className="text-2xl font-black uppercase tracking-tighter">Agri-Innovateur</p>
              </div>
              <Award className="w-10 h-10 text-[#D4A373]" />
           </div>
           <div className="grid grid-cols-2 gap-6">
              <div>
                <p className="text-[8px] font-black uppercase text-white/40 mb-1">Modules</p>
                <p className="text-3xl font-black tabular-nums">04/12</p>
              </div>
              <div>
                <p className="text-[8px] font-black uppercase text-white/40 mb-1">XP Points</p>
                <p className="text-3xl font-black tabular-nums text-[#D4A373]">2,450</p>
              </div>
           </div>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-12 mb-32">
        {/* Sidebar */}
        <aside className="lg:w-80 space-y-8 shrink-0">
          <div className="relative group">
            <input 
              type="text" placeholder="Intelligence, Drone, Bio..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)}
              className="w-full bg-white border-4 border-transparent focus:border-[#D4A373]/20 rounded-[30px] pl-14 pr-14 py-6 text-[11px] font-black uppercase outline-none shadow-sm transition-all"
            />
            <Search className="absolute left-6 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-300" />
          </div>

          <div className="bg-white border border-gray-100 rounded-[50px] p-10 shadow-sm">
            <h3 className="font-black text-[10px] uppercase tracking-widest text-gray-300 mb-8 flex items-center gap-3"><Filter className="w-4 h-4" /> Spécialisations</h3>
            <div className="space-y-2">
              {categories.map(cat => (
                <button 
                  key={cat} onClick={() => setActiveCategory(cat)}
                  className={`w-full text-left px-8 py-5 rounded-[25px] font-black text-[11px] uppercase tracking-widest transition-all ${activeCategory === cat ? 'bg-[#1B4332] text-white shadow-2xl' : 'text-gray-400 hover:bg-gray-50'}`}
                >
                  <div className="flex items-center justify-between">
                    <span>{cat}</span>
                    {cat === 'Tech' && <Cpu className="w-3 h-3 opacity-50" />}
                    {cat === 'Business' && <DollarSign className="w-3 h-3 opacity-50" />}
                  </div>
                </button>
              ))}
            </div>
          </div>
          
          <button 
            onClick={() => generateAICourse()} disabled={!searchTerm || isAiLoading}
            className="w-full bg-[#D4A373] text-[#1B4332] p-10 rounded-[50px] flex flex-col items-center justify-center text-center group hover:bg-gray-950 hover:text-[#D4A373] transition-all shadow-xl disabled:opacity-50"
          >
             <div className="w-16 h-16 bg-white rounded-3xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform shadow-inner">
               {isAiLoading ? <Loader2 className="w-8 h-8 animate-spin" /> : <BrainCircuit className="w-8 h-8" />}
             </div>
             <p className="text-[10px] font-black uppercase tracking-widest">IA : Générer Masterclass Futuriste</p>
          </button>
        </aside>

        {/* Content */}
        <div className="flex-grow">
          {isAiLoading ? (
            <div className="h-[600px] flex flex-col items-center justify-center bg-white rounded-[70px] border-4 border-dashed border-gray-100">
               <Loader2 className="w-20 h-20 animate-spin text-[#D4A373] mb-6" />
               <p className="font-black text-gray-900 uppercase tracking-widest text-2xl mb-2">Décryptage des tendances mondiales...</p>
               <p className="text-[10px] font-black uppercase text-gray-300 tracking-[0.4em]">AgriBot compile les données de la Silicon Valley et d'Israël</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
              {filteredVideos.map((video) => (
                <MotionDiv 
                  key={video.id} whileHover={{ y: -8 }} onClick={() => setSelectedVideo(video)}
                  className="cursor-pointer bg-white border border-gray-100 rounded-[65px] overflow-hidden shadow-sm hover:shadow-4xl transition-all flex flex-col group relative"
                >
                  <div className="relative aspect-video">
                    <img src={video.thumbnail} className="w-full h-full object-cover group-hover:scale-110 transition-all duration-[2000ms]" />
                    
                    {/* Badge Durée */}
                    <div className="absolute bottom-6 right-8 bg-gray-950/80 backdrop-blur-md text-white px-4 py-2 rounded-full text-[10px] font-black flex items-center gap-3">
                       <Clock className="w-3 h-3 text-[#D4A373]" /> {video.duration}
                    </div>

                    {/* Tag PREMIUM */}
                    <div className="absolute top-6 left-8 bg-[#D4A373] text-[#1B4332] px-4 py-1 rounded-full text-[8px] font-black uppercase tracking-widest shadow-xl">
                      Premium
                    </div>

                    <div className="absolute inset-0 bg-[#1B4332]/0 group-hover:bg-[#1B4332]/40 transition-all flex items-center justify-center backdrop-blur-0 group-hover:backdrop-blur-sm">
                       <div className="w-20 h-20 bg-white/20 backdrop-blur-xl rounded-full border border-white/30 flex items-center justify-center scale-0 group-hover:scale-100 transition-all duration-500">
                          <Play className="w-8 h-8 text-white fill-white" />
                       </div>
                    </div>
                  </div>

                  <div className="p-12 flex flex-col flex-grow">
                    <div className="flex justify-between items-start mb-6">
                      <span className="text-[9px] font-black uppercase text-[#D4A373] bg-[#1B4332] px-5 py-2 rounded-full shadow-lg">{video.category}</span>
                      <div className="flex gap-1">
                        {[...Array(3)].map((_, i) => (
                          <Star key={i} className={`w-3 h-3 ${i < 2 ? 'text-[#D4A373] fill-[#D4A373]' : 'text-gray-200'}`} />
                        ))}
                      </div>
                    </div>

                    <h3 className="text-3xl font-black uppercase tracking-tighter mb-8 text-gray-950 leading-[0.9] group-hover:text-[#D4A373] transition-colors">{video.title}</h3>
                    
                    <div className="mt-auto pt-8 border-t border-gray-50">
                       <div className="flex justify-between items-center text-[9px] font-black uppercase tracking-widest mb-4">
                         <div className="flex items-center gap-2">
                           {(video.progress === 100 || localProgress[video.id] === 100) ? (
                             <CheckCircle2 className="w-4 h-4 text-green-500" />
                           ) : (
                             <Zap className="w-4 h-4 text-[#D4A373] animate-pulse" />
                           )}
                           <span className={(video.progress === 100 || localProgress[video.id] === 100) ? 'text-green-600' : 'text-gray-400'}>
                             Maîtrise : {localProgress[video.id] || video.progress || 0}%
                           </span>
                         </div>
                       </div>

                       <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden">
                          <MotionDiv 
                            initial={{ width: 0 }} 
                            animate={{ width: `${localProgress[video.id] || video.progress || 0}%` }} 
                            transition={{ duration: 1.5, ease: "easeOut" }}
                            className={`h-full ${(localProgress[video.id] === 100 || video.progress === 100) ? 'bg-green-500' : 'bg-[#D4A373]'}`} 
                          />
                       </div>
                    </div>
                  </div>
                </MotionDiv>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Laboratoire de poche (2026-10-02) : déplacé depuis KnowledgePage.tsx ("Savoirs
          Locaux", qui reste un flux communautaire pur) — même composant que la modale
          "Comment faire ce test ?" du flow de diagnostic (components/LabSteps.tsx), pas
          de contenu dupliqué. Lecture libre, cohérent avec le retrait de la restriction
          role==='admin' sur cette route (voir App.tsx). */}
      <section className="mb-32">
        <div className="bg-white rounded-[40px] md:rounded-[80px] border border-gray-100 shadow-5xl p-6 md:p-20 relative overflow-hidden">
          <div className="max-w-4xl relative z-10 mb-10 md:mb-20">
            <div className="flex items-center gap-4 bg-[#F8F6F2] px-6 py-3 rounded-full w-fit mb-6 md:mb-8 shadow-sm">
              <Hand className="w-6 h-6 text-[#7B4B2A]" />
              <span className="text-[10px] font-black uppercase tracking-widest text-[#7B4B2A]">Expertise Terrain (Sans Capteur)</span>
            </div>
            <h2 className="text-4xl md:text-8xl font-black uppercase tracking-tighter leading-[0.85] mb-6 md:mb-8 text-gray-950">
              Laboratoire <br /> <span className="text-[#D4A373]">de Poche.</span>
            </h2>
            <p className="text-base md:text-xl font-medium text-gray-500 leading-relaxed max-w-2xl">
              Analysez la santé et la texture de votre sol manuellement grâce à ces 7 tests d'expertise pédologique simplifiés.
            </p>
          </div>
          <LabStepsExplorer />
        </div>
      </section>

      {/* Video Player Modal Immersive Cinema Mode */}
      <AnimatePresence>
        {selectedVideo && (
          <div className="fixed inset-0 z-[4000] flex items-center justify-center p-4">
            <MotionDiv initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSelectedVideo(null)} className="absolute inset-0 bg-black/98 backdrop-blur-2xl" />
            <MotionDiv initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} className="relative bg-[#051610] w-full max-w-7xl rounded-[60px] overflow-hidden flex flex-col shadow-5xl border border-white/10">
              
              <div className="flex flex-col lg:flex-row h-full max-h-[90vh]">
                {/* Lecteur Vidéo */}
                <div className="flex-grow bg-black flex items-center justify-center relative">
                   <iframe 
                      className="w-full aspect-video shadow-[0_0_100px_rgba(212,163,115,0.2)]"
                      src={`${selectedVideo.videoUrl}?autoplay=1&modestbranding=1&rel=0&iv_load_policy=3`}
                      title={selectedVideo.title}
                      frameBorder="0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                   ></iframe>
                   <button onClick={() => setSelectedVideo(null)} className="absolute top-10 left-10 p-5 bg-white/5 rounded-full text-white hover:bg-white/20 transition-all z-20 backdrop-blur-xl border border-white/10 group">
                     <X className="w-8 h-8 group-hover:rotate-90 transition-transform" />
                   </button>
                </div>

                {/* Sidebar Infos Cours Premium */}
                <div className="lg:w-[480px] p-16 overflow-y-auto bg-[#081c15] text-white flex flex-col border-l border-white/5">
                   <div className="mb-12">
                      <div className="flex items-center gap-4 mb-8">
                        <span className="bg-[#D4A373] text-[#1B4332] px-4 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest shadow-xl">Masterclass</span>
                        <span className="text-[9px] font-black text-white/30 uppercase tracking-widest flex items-center gap-2"><Globe className="w-3 h-3" /> Impact National</span>
                      </div>
                      <h2 className="text-5xl font-black uppercase tracking-tighter text-white leading-[0.85] mb-8">{selectedVideo.title}</h2>
                      <p className="text-xl font-bold text-[#D4A373] italic leading-relaxed opacity-80">"{selectedVideo.summary}"</p>
                   </div>

                   <div className="space-y-10 mb-16">
                      <div className="p-8 bg-white/5 rounded-[40px] border border-white/5 flex items-center gap-6 group hover:bg-white/10 transition-all">
                         <div className="w-14 h-14 bg-[#D4A373]/20 rounded-2xl flex items-center justify-center shadow-lg text-[#D4A373] group-hover:scale-110 transition-transform"><FileText className="w-7 h-7" /></div>
                         <div className="flex-grow">
                            <h4 className="text-sm font-black uppercase tracking-tight text-white">Livrable Technique</h4>
                            <p className="text-[10px] font-bold text-white/30 uppercase tracking-widest mt-1">Fiche PDF Optimisée IA</p>
                         </div>
                         <button className="p-4 bg-white/5 rounded-2xl text-[#D4A373] hover:bg-[#D4A373] hover:text-gray-950 transition-all"><Download className="w-6 h-6" /></button>
                      </div>

                      <div className="space-y-6">
                         <h5 className="text-[10px] font-black uppercase tracking-widest text-white/20 border-b border-white/5 pb-4">Objectifs de Performance</h5>
                         <div className="grid grid-cols-1 gap-4">
                            {[
                              "Optimisation des coûts opérationnels",
                              "Maîtrise des protocoles technologiques",
                              "Certification souveraine AgriScan+"
                            ].map((obj, i) => (
                              <div key={i} className="flex items-center gap-4 group">
                                 <div className="w-6 h-6 bg-green-500/20 rounded-lg flex items-center justify-center group-hover:bg-green-500 transition-colors">
                                   <CheckCircle className="w-4 h-4 text-green-500 group-hover:text-white" />
                                 </div>
                                 <span className="text-[11px] font-black uppercase text-white/60 group-hover:text-white transition-colors">{obj}</span>
                              </div>
                            ))}
                         </div>
                      </div>
                   </div>

                   <div className="mt-auto pt-10 border-t border-white/5 space-y-4">
                      <button 
                        onClick={() => handleMarkAsComplete(selectedVideo.id)}
                        className="w-full bg-[#D4A373] text-[#1B4332] py-8 rounded-[35px] font-black uppercase text-xs tracking-widest shadow-[0_20px_50px_rgba(212,163,115,0.3)] flex items-center justify-center gap-4 hover:scale-[1.02] transition-all"
                      >
                         <Award className="w-6 h-6" /> Certifier ma Maîtrise
                      </button>
                      <button className="w-full bg-white/5 text-white/40 py-8 rounded-[35px] font-black uppercase text-xs tracking-widest flex items-center justify-center gap-4 hover:bg-white/10 transition-all">
                         <Share2 className="w-6 h-6" /> Partager l'Expertise
                      </button>
                   </div>
                </div>
              </div>
            </MotionDiv>
          </div>
        )}
      </AnimatePresence>

      {/* Course Modal View (Généré par IA) */}
      <AnimatePresence>
        {aiCourse && (
          <div className="fixed inset-0 z-[3000] flex items-center justify-center p-4">
            <MotionDiv initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setAiCourse(null)} className="absolute inset-0 bg-black/95 backdrop-blur-3xl" />
            <MotionDiv initial={{ scale: 0.9, opacity: 0, y: 50 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.9, opacity: 0, y: 50 }} className="relative bg-white w-full max-w-6xl max-h-[92vh] rounded-[75px] overflow-hidden flex flex-col shadow-4xl">
              <button onClick={() => setAiCourse(null)} className="absolute top-10 right-10 z-50 bg-white p-5 rounded-full text-gray-400 hover:text-black transition-all shadow-xl"><X className="w-8 h-8" /></button>
              
              <div className="flex flex-col lg:flex-row h-full">
                <div className="lg:w-[450px] bg-gray-50 p-16 overflow-y-auto border-r border-gray-100 flex-shrink-0">
                  <span className="bg-[#1B4332] text-[#D4A373] px-6 py-2 rounded-full text-[10px] font-black uppercase tracking-widest mb-10 inline-block shadow-sm">Protocoles Disruptifs AgriBot</span>
                  <h2 className="text-5xl font-black uppercase tracking-tighter leading-[0.85] mb-8">{aiCourse.title}</h2>
                  <p className="text-sm font-bold text-gray-400 uppercase tracking-widest leading-relaxed mb-12">{aiCourse.summary}</p>
                  
                  <div className="space-y-8">
                     <h5 className="text-[11px] font-black uppercase tracking-widest text-gray-900 border-b border-gray-200 pb-4 flex items-center gap-3">
                       <Bookmark className="w-5 h-5 text-[#D4A373]" /> Objectifs de Domination
                     </h5>
                     <div className="space-y-4">
                       {aiCourse.learningObjectives.map((obj, i) => (
                         <div key={i} className="flex gap-4">
                            <div className="w-5 h-5 bg-[#D4A373] rounded-full flex items-center justify-center text-[#1B4332] font-black text-[9px] shrink-0 shadow-md">{i+1}</div>
                            <p className="text-[11px] font-black uppercase tracking-tight text-gray-600 leading-snug">{obj}</p>
                         </div>
                       ))}
                     </div>
                  </div>
                </div>

                <div className="flex-grow p-16 lg:p-24 overflow-y-auto bg-white">
                  <div className="max-w-3xl mx-auto space-y-24">
                    {aiCourse.sections.map((sec, i) => (
                      <div key={i} className="space-y-10 group">
                         <div className="flex items-center gap-8">
                            <span className="text-9xl font-black text-gray-50 group-hover:text-[#D4A373]/20 transition-colors">0{i+1}</span>
                            <h4 className="text-4xl font-black uppercase tracking-tighter text-gray-900 leading-none">{sec.subtitle}</h4>
                         </div>
                         <p className="text-2xl font-medium text-gray-500 leading-relaxed first-letter:text-6xl first-letter:font-black first-letter:text-[#D4A373] first-letter:mr-4">{sec.content}</p>
                      </div>
                    ))}

                    <div className="bg-[#1B4332] p-16 rounded-[65px] text-white relative overflow-hidden shadow-2xl">
                       <Zap className="absolute -top-10 -left-10 w-64 h-64 opacity-5" />
                       <div className="relative z-10 flex flex-col md:flex-row items-center gap-12">
                          <Rocket className="w-24 h-24 text-[#D4A373] shrink-0 animate-bounce" />
                          <div>
                             <h4 className="font-black text-3xl uppercase tracking-tighter mb-4 text-[#D4A373]">Conseil du Génie</h4>
                             <p className="text-3xl font-black italic leading-tight text-white/90">"{aiCourse.practicalTip}"</p>
                          </div>
                       </div>
                    </div>
                  </div>
                </div>
              </div>
            </MotionDiv>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default AcademyPage;