
import React, { useState, useRef, useEffect } from 'react';
import { Send, Bot, ArrowLeft, RefreshCw, Languages, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import * as ReactRouterDOM from 'react-router-dom';
import { useAuth } from '../App';

const { useNavigate, useLocation } = ReactRouterDOM as any;
const MotionDiv = motion.div as any;

type Language = 'fr' | 'wo';

interface Message {
  role: 'user' | 'model';
  text: string;
  sources?: { source: string; niveau: string }[];
  fiabilite?: string | null;
  videos?: { titre: string; url: string; langue: string }[];
}

// URL du backend FastAPI — même constante que SoilAnalysisFlow.tsx/SavoirsFormPage.tsx.
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

// Refonte AgriBot 2026-09-24 : toute l'orchestration (classification d'intention,
// contexte étiqueté par niveau de connaissance, garde-fou anti-hallucination,
// historique persisté) est désormais côté backend — voir
// backend/app/routers/agribot.py::post_repondre et le plan
// playful-wibbling-falcon.md. Ce fichier ne construit plus le prompt système
// lui-même, il transmet juste la question (+ le diagnostic de LA session en cours,
// s'il y en a un — seul cas où le frontend doit encore fournir du contexte, voir
// resume_session plus bas).

// Construit un résumé condensé du diagnostic + ITK réels de la session (reçus via
// navigate('/chat', { state: { diagnosticData } }) depuis SoilAnalysisFlow.tsx), à
// injecter dans le system prompt. Retourne null si aucun diagnostic n'est disponible
// dans cette session (utilisateur arrivé directement sur /chat sans passer par une
// analyse) — dans ce cas AgriBot répond de façon générale, sans prétendre avoir des
// données de parcelle.
function construireResumeDiagnostic(diagnosticData: any): string | null {
  if (!diagnosticData) return null;
  const fusion = diagnosticData?.fusion?.fusion;
  const itk = diagnosticData?.itk;
  if (!fusion && !itk) return null;

  const lignes: string[] = [];
  if (fusion) {
    lignes.push(`Texture du sol diagnostiquée : ${fusion.texture_finale || 'inconnue'} (confiance : ${fusion.niveau_confiance_final || 'inconnue'}, sources : ${(fusion.sources_utilisees || []).join(', ') || 'aucune'}).`);
    if (fusion.divergences?.length > 0) {
      lignes.push(`Attention : les sources de diagnostic étaient en désaccord (${fusion.divergences.map((d: any) => d.propriete).join(', ')}) — la hiérarchie méthodologique a tranché.`);
    }
  }
  if (itk?.culture_choisie) {
    lignes.push(`Culture recommandée : ${itk.culture_choisie.nom} (score de compatibilité ${Math.round((itk.culture_choisie.score_compatibilite || 0) * 100)}%).`);
  }
  if (itk?.fertilisation) {
    lignes.push(
      itk.fertilisation.type_recommandation === 'qualitative'
        ? `Fertilisation : ${itk.fertilisation.mention}`
        : `Fertilisation (déficits estimés) : ${JSON.stringify(itk.fertilisation.deficits_kg_ha)}`
    );
  }
  if (itk?.irrigation) {
    lignes.push(`Irrigation : besoin net ${itk.irrigation.besoin_net_mm}mm/jour, volume net ${itk.irrigation.volume_net_l}L, volume brut ${itk.irrigation.volume_brut_l}L pour ${itk.semis?.surface_m2 || '?'}m².`);
  }
  if (itk?.semis) {
    lignes.push(`Semis : ${itk.semis.n_plants} plants, ${itk.semis.quantite_semences_kg}kg de semences.`);
  }
  return lignes.join('\n');
}

const AIChatPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  // Diagnostic + ITK réels de la session en cours, transmis par SoilAnalysisFlow.tsx
  // après un vrai appel API (pas depuis la base de données — voir limitation ci-dessus).
  const diagnosticData = location?.state?.diagnosticData ?? null;
  const { user, isDemoMode } = useAuth();
  const [lang, setLang] = useState<Language | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  // Mémoire multi-tours (2026-10-01) : conservé pour toute la session de chat en cours
  // (reset au rechargement de la page) — renvoyé au backend sur chaque message suivant
  // pour qu'AgriBot charge l'historique de CETTE discussion plutôt que de repartir de
  // zéro. null au départ : le backend crée une nouvelle conversation au 1er message.
  const [conversationId, setConversationId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  // Bloc (pas expression) explicite : certains navigateurs/environnements renvoient
  // une Promise depuis scrollIntoView(), et un useEffect qui la laisserait remonter
  // comme "cleanup" plante au run suivant ("destroy is not a function") — corrigé en
  // garantissant que cet effet ne retourne jamais rien d'autre que undefined.
  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const startAgriBot = (selectedLang: Language) => {
    setLang(selectedLang);
    const welcomeText = selectedLang === 'wo'
      ? "Dalal jamm ci AGRIBOT 🌱\nMan la sa assistant mbay numérique. Laaj ma li la neex — sol, fertilisation, mbay, jàfe-jàfe..."
      : "Bienvenue sur AGRIBOT 🌱\nPose-moi n'importe quelle question sur ton sol, tes cultures, la fertilisation ou un problème au champ.";
    setMessages([{ role: 'model', text: welcomeText }]);
  };

  // Appelle l'endpoint orchestré (classification d'intention, contexte étiqueté par
  // niveau de connaissance, garde-fou anti-hallucination — tout est côté backend
  // depuis la refonte 2026-09-24, voir backend/app/routers/agribot.py::post_repondre).
  // Seul le diagnostic de LA session en cours doit encore venir d'ici : en Mode
  // Démo/sans compte, l'analyse n'est jamais persistée en base (voir
  // SoilAnalysisFlow.tsx::persistanceActive), donc le backend ne peut pas la
  // retrouver tout seul par user_id — resume_session comble ce cas précis.
  const genererReponseAgriBot = async (question: string): Promise<{ texte: string; sources: any[]; fiabilite: string | null; videos: any[]; conversationId: string | null }> => {
    const resumeSession = construireResumeDiagnostic(diagnosticData);

    const response = await fetch(`${API_BASE_URL}/api/agribot/repondre`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question,
        // "demo-1" (Mode Démo) n'est pas un UUID valide — le backend le rejette (422)
        // si on l'envoie tel quel ; seul un vrai compte connecté a un user_id exploitable.
        user_id: user && !isDemoMode ? user.id : null,
        langue: lang,
        resume_session: resumeSession,
        conversation_id: conversationId,
      }),
    });
    if (!response.ok) throw new Error(`Backend AgriBot HTTP ${response.status}`);
    const data = await response.json();
    return {
      texte: data?.reponse || '', sources: data?.sources || [], fiabilite: data?.fiabilite ?? null,
      videos: data?.videos || [], conversationId: data?.conversation_id ?? null,
    };
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim() || isLoading || !lang) return;
    const userText = input;
    setMessages(prev => [...prev, { role: 'user', text: userText }]);
    setInput('');
    setIsLoading(true);

    try {
      const { texte, sources, fiabilite, videos, conversationId: nouvelId } = await genererReponseAgriBot(userText);
      if (nouvelId) setConversationId(nouvelId);
      setMessages(prev => [...prev, { role: 'model', text: texte, sources, fiabilite, videos }]);
    } catch (error) {
      const erreur = lang === 'wo'
        ? "Njumtukaay bi jamewul. Wax ko beneen yoon walla wax 77 458 37 79."
        : "Erreur de connexion. Réessaie dans un instant, ou appelle le 77 458 37 79.";
      setMessages(prev => [...prev, { role: 'model', text: erreur }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-[#FDFCF8] flex flex-col z-[100]">
      <header className="flex-shrink-0 bg-white border-b border-gray-100 px-6 py-4 flex items-center justify-between shadow-sm relative z-10">
        <button onClick={() => navigate(-1)} className="p-3 bg-gray-50 rounded-2xl text-gray-900 hover:bg-gray-100 transition-all flex items-center gap-3">
          <ArrowLeft className="w-5 h-5" />
          <span className="text-[10px] font-black uppercase tracking-widest">Quitter Chat</span>
        </button>
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 bg-[#1B4332] rounded-xl flex items-center justify-center shadow-lg">
            <Bot className="w-6 h-6 text-white" />
          </div>
          <h1 className="font-black uppercase tracking-tighter text-2xl text-gray-900 leading-none">AgriBot <span className="text-[#D4A373]">Expert</span></h1>
        </div>
        <button onClick={() => { setLang(null); setMessages([]); }} className="p-3 rounded-xl bg-gray-50 text-gray-400 hover:text-red-600 transition-all">
          <RefreshCw className="w-5 h-5" />
        </button>
      </header>

      {!lang ? (
        <div className="flex-grow flex flex-col items-center justify-center p-6 bg-white overflow-y-auto">
           <div className="max-w-md w-full text-center">
              <div className="w-20 h-20 bg-[#1B4332] rounded-3xl flex items-center justify-center mx-auto mb-8 shadow-xl">
                 <Languages className="w-10 h-10 text-white" />
              </div>
              <h2 className="text-4xl font-black uppercase tracking-tighter text-gray-900 mb-2">Tànnal sa làkk</h2>
              <p className="text-gray-400 font-bold uppercase text-[10px] tracking-[0.3em] mb-12">Choisissez votre langue</p>
              <div className="grid grid-cols-1 gap-4">
                <button onClick={() => startAgriBot('wo')} className="group p-8 bg-[#1B4332] text-white rounded-[35px] shadow-2xl hover:scale-[1.02] transition-all flex flex-col items-center gap-2 border-4 border-transparent hover:border-[#D4A373]">
                   <span className="text-3xl font-black uppercase tracking-tighter">Wolof</span>
                   <span className="text-[9px] font-black opacity-40 uppercase tracking-[0.2em]">Sénégal</span>
                </button>
                <button onClick={() => startAgriBot('fr')} className="group p-8 bg-white text-[#1B4332] border-4 border-[#1B4332] rounded-[35px] shadow-2xl hover:scale-[1.02] transition-all flex flex-col items-center gap-2 hover:bg-gray-50">
                   <span className="text-3xl font-black uppercase tracking-tighter">Français</span>
                   <span className="text-[9px] font-black opacity-40 uppercase tracking-[0.2em]">Expertise</span>
                </button>
              </div>
           </div>
        </div>
      ) : (
        <>
          <div className="flex-grow overflow-y-auto px-6 md:px-12 py-10 space-y-10 bg-white no-scrollbar">
            <div className="max-w-[1200px] mx-auto space-y-10">
              <AnimatePresence initial={false}>
                {messages.map((m, i) => (
                  <MotionDiv key={i} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`relative max-w-[95%] md:max-w-[80%] p-8 rounded-[40px] shadow-sm ${
                      m.role === 'user' ? 'bg-[#1B4332] text-white rounded-br-none' : 'bg-[#F8F9FA] text-gray-900 rounded-bl-none border border-gray-100'
                    }`}>
                      <div className={`text-xl md:text-2xl leading-relaxed whitespace-pre-wrap ${m.role === 'user' ? 'font-bold' : 'font-medium text-gray-800'}`}>
                        {m.text}
                      </div>
                      {m.role === 'model' && (m.sources?.length || m.fiabilite) && (
                        <div className="mt-4 pt-4 border-t border-gray-200 flex flex-wrap items-center gap-x-3 gap-y-1">
                          {m.fiabilite && (
                            <span className={`text-[9px] font-black uppercase tracking-widest ${
                              m.fiabilite === 'elevee' ? 'text-[#2D6A4F]' : m.fiabilite === 'moyenne' ? 'text-[#D4A373]' : 'text-gray-400'
                            }`}>
                              Fiabilité {m.fiabilite === 'elevee' ? 'élevée' : m.fiabilite}
                            </span>
                          )}
                          {m.sources && m.sources.length > 0 && (
                            <span className="text-[9px] font-bold uppercase tracking-widest text-gray-400">
                              Sources : {Array.from(new Set(m.sources.map(s => s.source))).join(', ')}
                            </span>
                          )}
                        </div>
                      )}
                      {m.role === 'model' && m.videos && m.videos.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {m.videos.map((v, vi) => (
                            <a
                              key={vi}
                              href={v.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-xs font-bold px-4 py-2 rounded-full bg-[#2D6A4F]/10 text-[#2D6A4F] hover:bg-[#2D6A4F]/20 transition-colors"
                            >
                              🎥 {v.langue === 'wo'
                                ? (lang === 'wo' ? 'Xoolal widewo bi' : 'Voir la vidéo (wolof)')
                                : 'Voir la vidéo'}
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  </MotionDiv>
                ))}
              </AnimatePresence>
              {isLoading && (
                <div className="flex justify-start">
                  <div className="bg-gray-50 p-6 rounded-[30px] border border-gray-100 flex items-center gap-4">
                    <Loader2 className="w-5 h-5 animate-spin text-[#1B4332]" />
                    <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">AgriBot...</span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} className="h-10" />
            </div>
          </div>
          <div className="flex-shrink-0 bg-white border-t border-gray-100 p-6 md:p-10">
            <form onSubmit={handleSendMessage} className="max-w-[1000px] mx-auto relative group">
              <input type="text" value={input} onChange={(e) => setInput(e.target.value)} placeholder={lang === 'wo' ? "Laaj liy say xalaat..." : "Posez votre question (ex: Traitement Mildiou)..."} className="w-full bg-gray-50 border-4 border-transparent focus:border-[#1B4332] rounded-full pl-10 pr-28 py-6 text-xl font-bold outline-none shadow-inner" />
              <button type="submit" disabled={isLoading || !input.trim()} className="absolute right-3 top-1/2 -translate-y-1/2 bg-[#1B4332] text-white p-5 rounded-full shadow-xl hover:bg-[#2D6A4F] disabled:opacity-20"><Send className="w-6 h-6" /></button>
            </form>
          </div>
        </>
      )}
    </div>
  );
};

export default AIChatPage;
