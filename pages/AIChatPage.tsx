
import React, { useState, useRef, useEffect } from 'react';
import { Send, Bot, ArrowLeft, RefreshCw, Languages, Loader2, Menu, X, Plus, Search, Trash2, Mic, Volume2, VolumeX, Play, Video } from 'lucide-react';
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
  cartes?: { nom: string; cycle?: string; rendement?: string; zones?: string }[];
}

// Suggestions en 2 temps : l'utilisateur choisit un sujet, puis une culture dans la
// liste — la question n'est envoyée qu'avec la culture choisie (évite une réponse
// qui mélange toutes les cultures, ou qui ne parle que d'arachide).
const CULTURES_SUGGEREES: { nom: string; art: string; de: string }[] = [
  { nom: 'Arachide', art: "l'arachide", de: "de l'arachide" },
  { nom: 'Mil', art: 'le mil', de: 'du mil' },
  { nom: 'Niébé', art: 'le niébé', de: 'du niébé' },
  { nom: 'Maïs', art: 'le maïs', de: 'du maïs' },
  { nom: 'Sorgho', art: 'le sorgho', de: 'du sorgho' },
  { nom: 'Tomate', art: 'la tomate', de: 'de la tomate' },
];

const SUJETS_SUGGERES: { label: string; question: (c: { art: string; de: string }) => string }[] = [
  { label: 'Quand semer ?', question: c => `Quand semer ${c.art} à Kaolack ?` },
  { label: 'Quelle fertilisation ?', question: c => `Quelle fertilisation pour ${c.art} ?` },
  { label: 'Maladies courantes', question: c => `Quelles sont les maladies courantes ${c.de} ?` },
];

interface ConversationResume {
  id: string;
  titre: string;
  updated_at: string;
}

// URL du backend FastAPI — même constante que SoilAnalysisFlow.tsx/SavoirsFormPage.tsx.
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000';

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
  const [sujetSuggere, setSujetSuggere] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  // Mémoire multi-tours (2026-10-01) : conservé pour toute la session de chat en cours
  // (reset au rechargement de la page) — renvoyé au backend sur chaque message suivant
  // pour qu'AgriBot charge l'historique de CETTE discussion plutôt que de repartir de
  // zéro. null au départ : le backend crée une nouvelle conversation au 1er message.
  const [conversationId, setConversationId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Panneau d'historique (2026-10-01, étape 2/2) : même flag que SoilAnalysisFlow.tsx
  // ("demo-1" n'est pas un UUID valide côté backend) — sans compte réel, rien n'est
  // persisté donc il n'y a rien à lister.
  const persistanceActive = !!user && !isDemoMode;
  const [historiqueOuvert, setHistoriqueOuvert] = useState(false);
  const [conversations, setConversations] = useState<ConversationResume[]>([]);
  const [rechercheHistorique, setRechercheHistorique] = useState('');
  const [chargementConversation, setChargementConversation] = useState(false);

  // Vocal, preuve de concept français uniquement (2026-10-02) — décision explicite :
  // le wolof texte d'AgriBot est déjà fragile (ministral-8b-latest dégénère ou change
  // carrément de langue sur des questions wolof, vérifié en testant plusieurs tailles
  // de modèle Mistral, aucune n'étant fiable ni même accessible sur ce compte pour les
  // plus grandes). Ajouter une couche vocale par-dessus une génération texte déjà
  // instable serait un 2e point de rupture sur une base pas solide — le vocal reste
  // donc français seulement, le wolof vocal est un axe "perspectives" pour le mémoire,
  // pas une fonctionnalité du prototype. Web Speech API du navigateur (pas de nouveau
  // modèle/dépendance serveur) : reconnaissance vocale native pour la saisie, synthèse
  // vocale native pour écouter une réponse — fiable et déjà bien supportée en français.
  const [ecoute, setEcoute] = useState(false);
  const [lectureEnCours, setLectureEnCours] = useState<number | null>(null);
  // Bug réel trouvé en test (2026-10-02) : "j'appuie sur l'enregistrement mais rien ne
  // se passe" — le bouton ne donnait AUCUN retour visible en cas d'échec (permission
  // micro déjà refusée pour cette origine, Chrome ne redemande alors jamais et échoue
  // silencieusement ; ou recognition.start() qui lève une exception synchrone jamais
  // attrapée, empêchant même setEcoute(true) de s'exécuter). Message d'erreur affiché
  // explicitement selon le type d'échec, plutôt que de laisser l'utilisateur deviner.
  const [erreurVocale, setErreurVocale] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);
  const vocalDisponible = typeof window !== 'undefined' && !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
  const syntheseDisponible = typeof window !== 'undefined' && !!window.speechSynthesis;

  const basculerEcouteVocale = () => {
    if (!vocalDisponible) return;
    if (ecoute) {
      recognitionRef.current?.stop();
      return;
    }
    setErreurVocale(null);
    const SpeechRecognitionCtor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    const recognition = new SpeechRecognitionCtor();
    recognition.lang = 'fr-FR';
    recognition.continuous = false;
    recognition.interimResults = false;
    // Attend la confirmation réelle du navigateur (pas juste l'appel à start()) avant
    // d'afficher l'état "en écoute" — sinon le micro peut paraître actif alors qu'il a
    // déjà échoué en coulisses.
    recognition.onstart = () => setEcoute(true);
    recognition.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript;
      if (transcript) setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
    };
    recognition.onerror = (event: any) => {
      setEcoute(false);
      const code = event?.error;
      setErreurVocale(
        code === 'not-allowed' || code === 'permission-denied' || code === 'service-not-allowed'
          ? "Accès micro refusé pour ce site — clique sur l'icône 🔒/caméra dans la barre d'adresse pour l'autoriser, puis réessaie."
          : code === 'network'
          ? "La reconnaissance vocale a besoin d'une connexion internet active."
          : code === 'no-speech'
          ? "Aucune voix détectée — réessaie en parlant juste après avoir cliqué."
          : "Le micro n'a pas pu démarrer. Réessaie dans un instant."
      );
    };
    recognition.onend = () => setEcoute(false);
    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setEcoute(false);
      setErreurVocale("Le micro n'a pas pu démarrer. Réessaie dans un instant.");
    }
  };

  const lireReponseVocale = (texte: string, index: number) => {
    if (!syntheseDisponible) return;
    if (lectureEnCours === index) {
      window.speechSynthesis.cancel();
      setLectureEnCours(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(texte);
    utterance.lang = 'fr-FR';
    utterance.onend = () => setLectureEnCours(null);
    utterance.onerror = () => setLectureEnCours(null);
    window.speechSynthesis.speak(utterance);
    setLectureEnCours(index);
  };

  // Nettoyage : pas de synthèse vocale qui continue après avoir quitté la page/changé
  // de discussion, et pas de reconnaissance qui reste accrochée en arrière-plan.
  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      if (syntheseDisponible) window.speechSynthesis.cancel();
    };
  }, []);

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
  const genererReponseAgriBot = async (question: string): Promise<{ texte: string; sources: any[]; fiabilite: string | null; videos: any[]; cartes: any[]; conversationId: string | null }> => {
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
      videos: data?.videos || [], cartes: data?.cartes || [], conversationId: data?.conversation_id ?? null,
    };
  };

  const handleSendMessage = async (e?: React.FormEvent, texteForce?: string) => {
    e?.preventDefault();
    const userText = texteForce ?? input;
    if (!userText.trim() || isLoading || !lang) return;
    setMessages(prev => [...prev, { role: 'user', text: userText }]);
    setInput('');
    setIsLoading(true);

    try {
      const { texte, sources, fiabilite, videos, cartes, conversationId: nouvelId } = await genererReponseAgriBot(userText);
      if (nouvelId) setConversationId(nouvelId);
      setMessages(prev => [...prev, { role: 'model', text: texte, sources, fiabilite, videos, cartes }]);
    } catch (error) {
      const indisponible = error instanceof Error && error.message.endsWith('HTTP 503');
      const erreur = lang === 'wo'
        ? "Njumtukaay bi jamewul. Wax ko beneen yoon walla wax 77 458 37 79."
        : indisponible
          ? "Service momentanément indisponible, réessaie dans un instant."
          : "Erreur de connexion. Réessaie dans un instant, ou appelle le 77 458 37 79.";
      setMessages(prev => [...prev, { role: 'model', text: erreur }]);
    } finally {
      setIsLoading(false);
    }
  };

  // Panneau d'historique (2026-10-01, étape 2/2) — branché sur les nouvelles routes
  // GET/DELETE /api/agribot/conversations* (backend/app/routers/agribot.py).
  const chargerConversations = async () => {
    if (!persistanceActive || !user) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/agribot/conversations?user_id=${user.id}`);
      if (!res.ok) throw new Error();
      setConversations(await res.json());
    } catch {
      setConversations([]);
    }
  };

  const ouvrirHistorique = () => {
    setHistoriqueOuvert(true);
    chargerConversations();
  };

  const ouvrirConversation = async (id: string) => {
    if (!user || chargementConversation) return;
    setChargementConversation(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/agribot/conversations/${id}/messages?user_id=${user.id}`);
      if (!res.ok) throw new Error();
      const msgs = await res.json();
      setMessages(msgs.map((m: any) => ({
        role: m.role === 'user' ? 'user' : 'model',
        text: m.contenu,
        sources: m.sources,
        fiabilite: m.fiabilite,
        videos: m.videos,
        cartes: m.cartes,
      })));
      setConversationId(id);
      setHistoriqueOuvert(false);
    } catch {
      // Conversation supprimée entre-temps ou inaccessible — on ne casse pas l'UI,
      // la liste se rafraîchira au prochain chargerConversations().
    } finally {
      setChargementConversation(false);
    }
  };

  const nouvelleConversation = () => {
    setConversationId(null);
    if (lang) startAgriBot(lang);
    setHistoriqueOuvert(false);
  };

  const supprimerConversation = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!user) return;
    if (!window.confirm('Supprimer cette discussion ?')) return;
    try {
      await fetch(`${API_BASE_URL}/api/agribot/conversations/${id}?user_id=${user.id}`, { method: 'DELETE' });
    } catch {
      // Si la suppression échoue réseau, le rechargement ci-dessous la remontrera
      // encore dans la liste plutôt que de prétendre à tort qu'elle a disparu.
    }
    if (id === conversationId) nouvelleConversation();
    chargerConversations();
  };

  // Aujourd'hui / Hier / 7 derniers jours / 30 derniers jours / Plus ancien — même
  // découpage que les historiques de chat usuels (ChatGPT, etc.), calculé sur la date
  // locale du navigateur.
  const groupeDe = (dateIso: string): string => {
    const jour = 86400000;
    const d = new Date(dateIso);
    const aujourd = new Date();
    aujourd.setHours(0, 0, 0, 0);
    const diff = (aujourd.getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / jour;
    if (diff <= 0) return "Aujourd'hui";
    if (diff <= 1) return 'Hier';
    if (diff <= 7) return '7 derniers jours';
    if (diff <= 30) return '30 derniers jours';
    return 'Plus ancien';
  };

  const conversationsFiltrees = conversations.filter(c =>
    c.titre.toLowerCase().includes(rechercheHistorique.toLowerCase())
  );
  let dernierGroupeAffiche = '';

  return (
    <div className="fixed inset-0 bg-[#FDFCF8] flex flex-col z-[100]">
      <header className="flex-shrink-0 bg-white border-b border-gray-100 px-6 py-4 flex items-center justify-between shadow-sm relative z-10">
        <div className="flex items-center gap-2">
          {lang && (
            <button onClick={ouvrirHistorique} aria-label="Historique des discussions" className="p-3 bg-gray-50 rounded-2xl text-gray-900 hover:bg-gray-100 transition-all">
              <Menu className="w-5 h-5" />
            </button>
          )}
          <button onClick={() => navigate(-1)} className="p-3 bg-gray-50 rounded-2xl text-gray-900 hover:bg-gray-100 transition-all flex items-center gap-3">
            <ArrowLeft className="w-5 h-5" />
            <span className="text-[10px] font-black uppercase tracking-widest hidden sm:inline">Quitter Chat</span>
          </button>
        </div>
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

      {/* Panneau d'historique (2026-10-01, étape 2/2) */}
      <div
        className={`fixed inset-0 bg-black/35 transition-opacity z-[110] ${historiqueOuvert ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
        onClick={() => setHistoriqueOuvert(false)}
      />
      <aside
        aria-label="Historique des conversations"
        className={`fixed top-0 left-0 bottom-0 w-[300px] max-w-[85vw] bg-white z-[120] shadow-2xl flex flex-col transition-transform duration-300 ease-out ${historiqueOuvert ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div className="flex-shrink-0 flex items-center justify-between p-4 border-b border-gray-100">
          <h2 className="font-black uppercase tracking-tighter text-lg text-gray-900">Mes discussions</h2>
          <button onClick={() => setHistoriqueOuvert(false)} aria-label="Fermer" className="p-2 rounded-xl text-gray-400 hover:bg-gray-50 hover:text-gray-900 transition-all">
            <X className="w-5 h-5" />
          </button>
        </div>

        {!persistanceActive ? (
          <p className="text-gray-400 text-sm text-center p-8">Connectez-vous pour retrouver vos discussions.</p>
        ) : (
          <>
            <button
              onClick={nouvelleConversation}
              className="mx-4 mt-4 px-4 py-3 bg-[#1B4332] text-white rounded-2xl font-bold text-sm flex items-center gap-2 hover:bg-[#2D6A4F] transition-all"
            >
              <Plus className="w-4 h-4" /> Nouvelle discussion
            </button>

            <div className="relative mx-4 mt-3 mb-2">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={rechercheHistorique}
                onChange={(e) => setRechercheHistorique(e.target.value)}
                placeholder="Rechercher une discussion…"
                className="w-full bg-gray-50 border border-gray-100 rounded-xl pl-9 pr-3 py-2 text-sm outline-none focus:border-[#1B4332]"
              />
            </div>

            <div className="flex-grow overflow-y-auto px-2 pb-4">
              {conversationsFiltrees.length === 0 ? (
                <p className="text-gray-400 text-sm text-center p-8">Aucune discussion pour l'instant.</p>
              ) : (
                (() => {
                  dernierGroupeAffiche = '';
                  return conversationsFiltrees.map((c) => {
                    const groupe = groupeDe(c.updated_at);
                    const afficherGroupe = groupe !== dernierGroupeAffiche;
                    dernierGroupeAffiche = groupe;
                    return (
                      <React.Fragment key={c.id}>
                        {afficherGroupe && (
                          <div className="text-[10px] font-black uppercase tracking-widest text-gray-400 px-3 pt-4 pb-1">{groupe}</div>
                        )}
                        <div
                          onClick={() => ouvrirConversation(c.id)}
                          className={`group flex items-center gap-2 px-3 py-2.5 rounded-xl cursor-pointer text-sm ${
                            c.id === conversationId ? 'bg-[#1B4332]/10 font-bold' : 'hover:bg-gray-50'
                          }`}
                        >
                          <span className="flex-1 truncate text-gray-800">{c.titre}</span>
                          <button
                            onClick={(e) => supprimerConversation(c.id, e)}
                            aria-label="Supprimer"
                            className="p-1.5 rounded-lg text-gray-300 hover:text-red-600 hover:bg-red-50 opacity-0 group-hover:opacity-100 transition-all flex-shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </React.Fragment>
                    );
                  });
                })()
              )}
            </div>
          </>
        )}
      </aside>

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
                      {m.role === 'model' && m.cartes && m.cartes.length > 0 ? (
                        <>
                          <div className="text-xl md:text-2xl leading-relaxed whitespace-pre-wrap font-medium text-gray-800">
                            {m.text.split('\n\n')[0]}
                          </div>
                          <div className="mt-5 grid gap-3 md:grid-cols-2">
                            {m.cartes.map((c, ci) => (
                              <div key={ci} className="rounded-3xl bg-[#EEF4F0] p-5 space-y-3">
                                <div className="text-xl md:text-2xl font-black text-[#1B4332] tracking-tight">Variété {c.nom}</div>
                                <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                                  {c.cycle && (
                                    <div>
                                      <div className="text-[11px] font-black uppercase tracking-widest text-gray-500">Cycle</div>
                                      <div className="text-sm md:text-base font-bold text-gray-900">{c.cycle}</div>
                                    </div>
                                  )}
                                  {c.rendement && (
                                    <div>
                                      <div className="text-[11px] font-black uppercase tracking-widest text-gray-500">Rendement</div>
                                      <div className="text-sm md:text-base font-bold text-gray-900">{c.rendement}</div>
                                    </div>
                                  )}
                                  {c.zones && (
                                    <div className="col-span-2">
                                      <div className="text-[11px] font-black uppercase tracking-widest text-gray-500">Zones</div>
                                      <div className="text-sm md:text-base font-bold text-gray-900">{c.zones}</div>
                                    </div>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                          {m.text.split('\n\n').slice(1).join('\n\n') && (
                            <div className="mt-5 text-base md:text-lg leading-relaxed whitespace-pre-wrap font-medium text-gray-600">
                              {m.text.split('\n\n').slice(1).join('\n\n')}
                            </div>
                          )}
                        </>
                      ) : (
                        <div className={`text-xl md:text-2xl leading-relaxed whitespace-pre-wrap ${m.role === 'user' ? 'font-bold' : 'font-medium text-gray-800'}`}>
                          {m.text}
                        </div>
                      )}
                      {m.role === 'model' && lang === 'fr' && syntheseDisponible && (
                        <button
                          type="button"
                          onClick={() => lireReponseVocale(m.text, i)}
                          title={lectureEnCours === i ? 'Arrêter la lecture' : 'Écouter cette réponse'}
                          className={`mt-3 inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest px-3 py-1.5 rounded-full transition-colors ${lectureEnCours === i ? 'bg-[#1B4332] text-white' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'}`}
                        >
                          {lectureEnCours === i ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                          {lectureEnCours === i ? 'Arrêter' : 'Écouter'}
                        </button>
                      )}
                      {m.role === 'model' && m.videos && m.videos.length > 0 && (
                        <div className="mt-5 pt-4 border-t border-gray-100 space-y-3">
                          <p className="text-xs font-black uppercase tracking-wider text-[#1B4332] flex items-center gap-2">
                            <Video className="w-5 h-5 text-[#2D6A4F]" />
                            {lang === 'wo' ? 'Widewo yi ci wolof (Access Agriculture) :' : 'Vidéos pratiques associées :'}
                          </p>
                          <div className="grid grid-cols-1 gap-3">
                            {m.videos.map((v, vi) => (
                              <a
                                key={vi}
                                href={v.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={v.titre}
                                className="flex items-center gap-4 p-4 rounded-3xl bg-[#1B4332] text-white shadow-md hover:bg-[#2D6A4F] transition-all group"
                              >
                                <div className="w-12 h-12 shrink-0 rounded-2xl bg-[#D4A373] text-[#1B4332] flex items-center justify-center shadow-inner group-hover:scale-105 transition-transform">
                                  <Play className="w-6 h-6 fill-current ml-0.5" />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="text-[10px] font-black uppercase tracking-widest text-[#D4A373]">
                                    {lang === 'wo' ? 'Wolof · Dëggal te xool' : (v.langue === 'wo' ? 'Vidéo en Wolof' : 'Vidéo pratique')}
                                  </div>
                                  <div className="text-sm md:text-base font-black leading-snug text-white">
                                    {v.titre || (lang === 'wo' ? 'Xoolal widewo bi' : 'Voir la vidéo')}
                                  </div>
                                </div>
                              </a>
                            ))}
                          </div>
                        </div>
                      )}
                      {m.role === 'model' && (m.sources?.length || m.fiabilite) && (
                        <div className="mt-4 pt-4 border-t border-gray-200 flex flex-wrap items-center gap-x-3 gap-y-2">
                          {m.fiabilite && (
                            <span className={`inline-flex items-center gap-2 text-xs font-black uppercase tracking-wider px-3 py-1.5 rounded-full ${
                              m.fiabilite === 'elevee' ? 'bg-[#2D6A4F]/10 text-[#2D6A4F]' : m.fiabilite === 'moyenne' ? 'bg-amber-100 text-amber-700' : 'bg-red-50 text-red-600'
                            }`}>
                              <span className={`w-2 h-2 rounded-full ${
                                m.fiabilite === 'elevee' ? 'bg-[#2D6A4F]' : m.fiabilite === 'moyenne' ? 'bg-amber-500' : 'bg-red-500'
                              }`} />
                              {lang === 'wo'
                                ? (m.fiabilite === 'elevee' ? 'Wóor na lool' : m.fiabilite === 'moyenne' ? 'Wóor na' : 'Wóor na tuuti')
                                : `Fiabilité ${m.fiabilite === 'elevee' ? 'élevée' : m.fiabilite}`}
                            </span>
                          )}
                          {m.sources && m.sources.length > 0 && (() => {
                            const sourcesUniques = Array.from(new Set(m.sources.map(s => s.source)));
                            return (
                              <details className="w-full group">
                                <summary className="cursor-pointer text-xs font-black uppercase tracking-wide text-[#1B4332] list-none">
                                  {lang === 'wo'
                                    ? <>Xët yi ({sourcesUniques.length}) · <span className="underline">wone</span></>
                                    : <>Sources ({sourcesUniques.length}) · <span className="underline">afficher</span></>}
                                </summary>
                                <ul className="mt-2 space-y-1 text-xs font-semibold text-gray-500">
                                  {sourcesUniques.map((s, si) => <li key={si}>{s}</li>)}
                                </ul>
                              </details>
                            );
                          })()}
                        </div>
                      )}
                    </div>
                  </MotionDiv>
                ))}
              </AnimatePresence>
              {!isLoading && lang === 'fr' && messages.length > 0 && messages[messages.length - 1].role === 'model' && (
                sujetSuggere === null ? (
                  <div className="flex flex-wrap gap-2">
                    {SUJETS_SUGGERES.map((s, si) => (
                      <button
                        key={s.label}
                        type="button"
                        onClick={() => setSujetSuggere(si)}
                        className="text-sm font-bold px-4 py-2.5 rounded-full bg-white border border-gray-200 text-[#1B4332] hover:bg-[#2D6A4F]/10 transition-colors"
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="text-xs font-black uppercase tracking-widest text-gray-500">
                      {SUJETS_SUGGERES[sujetSuggere].label} — pour quelle culture ?
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {CULTURES_SUGGEREES.map(c => (
                        <button
                          key={c.nom}
                          type="button"
                          onClick={() => {
                            const question = SUJETS_SUGGERES[sujetSuggere].question(c);
                            setSujetSuggere(null);
                            handleSendMessage(undefined, question);
                          }}
                          className="text-sm font-bold px-4 py-2.5 rounded-full bg-[#2D6A4F]/10 text-[#1B4332] hover:bg-[#2D6A4F]/20 transition-colors"
                        >
                          {c.nom}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setSujetSuggere(null)}
                        className="text-sm font-bold px-4 py-2.5 rounded-full bg-white border border-gray-200 text-gray-500 hover:bg-gray-50 transition-colors"
                      >
                        Retour
                      </button>
                    </div>
                  </div>
                )
              )}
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
            {/* Indicateur d'enregistrement (2026-10-02) : le changement de couleur du
                bouton micro seul n'était pas assez visible — demande explicite "une
                chose qui montre que je suis en train d'enregistrer". */}
            {ecoute && (
              <div className="max-w-[1000px] mx-auto mb-3 flex items-center justify-center gap-2 text-red-600 font-black text-xs uppercase tracking-widest">
                <span className="relative flex h-3 w-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
                </span>
                Enregistrement en cours...
              </div>
            )}
            <form onSubmit={handleSendMessage} className="max-w-[1000px] mx-auto relative group">
              <input type="text" value={input} onChange={(e) => setInput(e.target.value)} placeholder={ecoute ? "Je t'écoute..." : (lang === 'wo' ? "Laaj liy say xalaat..." : "Posez votre question (ex: Traitement Mildiou)...")} className={`w-full bg-gray-50 border-4 rounded-full pl-10 py-6 text-xl font-bold outline-none shadow-inner transition-colors ${lang === 'fr' && vocalDisponible ? 'pr-44' : 'pr-28'} ${ecoute ? 'border-red-400' : 'border-transparent focus:border-[#1B4332]'}`} />
              {lang === 'fr' && vocalDisponible && (
                <button
                  type="button"
                  onClick={basculerEcouteVocale}
                  title={ecoute ? "Arrêter l'enregistrement" : "Parler plutôt qu'écrire (français)"}
                  className={`absolute right-[88px] top-1/2 -translate-y-1/2 p-5 rounded-full shadow-xl transition-all ${ecoute ? 'bg-red-500 text-white ring-4 ring-red-200 animate-pulse' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'}`}
                >
                  <Mic className="w-6 h-6" />
                </button>
              )}
              <button type="submit" disabled={isLoading || !input.trim()} className="absolute right-3 top-1/2 -translate-y-1/2 bg-[#1B4332] text-white p-5 rounded-full shadow-xl hover:bg-[#2D6A4F] disabled:opacity-20"><Send className="w-6 h-6" /></button>
            </form>
            {erreurVocale && (
              <p className="max-w-[1000px] mx-auto mt-3 text-xs font-bold text-red-600 px-4">{erreurVocale}</p>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default AIChatPage;
