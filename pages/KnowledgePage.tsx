import React, { useState, useMemo, useEffect } from 'react';
import {
  ThumbsUp, ThumbsDown, Award, Lightbulb,
  PlusCircle, Sparkles, X,
  Search, Loader2, TestTube,
  ChevronRight, MousePointer2, BookOpen,
  Droplets, Target,
  Fingerprint, FlaskConical, Eye, Circle,
  MapPin, Calendar, ShieldCheck, AlertTriangle
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import BackButton from '../components/BackButton';
import { useAuth } from '../App';

const MotionDiv = motion.div as any;

// URL du backend FastAPI — même constante que SoilAnalysisFlow.tsx/AIChatPage.tsx.
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

// Correspond à SavoirAvecScoreRead côté backend (backend/app/schemas.py) — lecture
// depuis la vue `savoirs_avec_score` (score = agrégation en temps réel des votes,
// jamais une colonne stockée). Remplace l'ancien tableau `articles` 100% fictif :
// cette page affichait des savoirs jamais soumis par personne (méthodologie
// section 10 : les savoirs endogènes viennent des producteurs, pas de contenu éditorial).
interface Savoir {
  id: string;
  user_id: string | null;
  culture: string | null;
  zone_geo: string | null;
  saison: string | null;
  probleme: string | null;
  pratique: string | null;
  resultat: string | null;
  statut_validation: string;
  created_at: string;
  score: number;
}

interface SuggestionIA {
  title: string;
  content: string;
}

const LAB_STEPS = [
  {
    id: 'boudin',
    title: '1. Test du Boudin',
    icon: MousePointer2,
    goal: 'TEXTURE - Savoir si le sol est sableux, limoneux ou argileila.',
    how: 'Prendre un peu de sol humide, le malaxer et tenter de le rouler entre les doigts pour former un fil (boudin).',
    results: [
      { label: 'Sableux', desc: 'Impossible de former un boudin, le sol s’effrite immédiatement.' },
      { label: 'Limoneux', desc: 'Boudin court qui se casse dès qu’on essaie de le courber.' },
      { label: 'Argileux', desc: 'Boudin long et souple, peut même former un anneau.' }
    ]
  },
  {
    id: 'boule',
    title: '2. Test de la Boule',
    icon: Circle,
    goal: 'COHÉSION - Tester la tenue et la compacité du sol.',
    how: 'Humidifier le sol et tenter de former une boule compacte en serrant fort dans la main.',
    results: [
      { label: 'Sableux', desc: 'Boule impossible à former, le sable coule entre les doigts.' },
      { label: 'Limoneux', desc: 'Boule fragile qui s’effondre à la moindre pression.' },
      { label: 'Argileux', desc: 'Boule solide et ferme qui garde parfaitement sa forme.' }
    ]
  },
  {
    id: 'trace',
    title: '3. Trace des Doigts',
    icon: Fingerprint,
    goal: 'PLASTICITÉ - Évaluer la teneur en argile fine.',
    how: 'Presser un échantillon de sol humide entre le pouce et l’index avec force.',
    results: [
      { label: 'Sableux', desc: 'Pas de trace visible, le sol est granuleux et ne marque pas.' },
      { label: 'Limoneux', desc: 'Trace légère et mate, surface un peu rugueuse.' },
      { label: 'Argileux', desc: 'Trace nette, lisse et brillante (preuve de forte plasticité).' }
    ]
  },
  {
    id: 'bouteille',
    title: '4. La Bouteille',
    icon: FlaskConical,
    goal: 'DÉCANTATION - Estimer les proportions Sable / Limon / Argile.',
    how: 'Mettre du sol dans une bouteille transparente, ajouter de l’eau, secouer fort et laisser reposer 24h.',
    results: [
      { label: 'Bas (Sable)', desc: 'Le sable se dépose au fond en quelques secondes.' },
      { label: 'Milieu (Limon)', desc: 'Le limon forme une couche intermédiaire après quelques heures.' },
      { label: 'Haut (Argile)', desc: 'L’argile reste en haut et l’eau reste trouble longtemps.' }
    ]
  },
  {
    id: 'infiltration',
    title: '5. Infiltration',
    icon: Droplets,
    goal: 'PERMÉABILITÉ - Vérifier la capacité d’absorption de l’eau.',
    how: 'Verser un verre d’eau sur le sol sec et observer la vitesse à laquelle elle disparaît.',
    results: [
      { label: 'Rapide', desc: 'Sol sableux : l’eau s’infiltre presque instantanément.' },
      { label: 'Moyenne', desc: 'Sol limoneux : infiltration régulière et équilibrée.' },
      { label: 'Lente', desc: 'Sol argileux ou compacté : l’eau stagne en surface.' }
    ]
  },
  {
    id: 'couleur',
    title: '6. Couleur du Sol',
    icon: Eye,
    goal: 'FERTILITÉ - Indicateur direct de la matière organique.',
    how: 'Observer la couleur du sol à la lumière naturelle du jour.',
    results: [
      { label: 'Noir / Foncé', desc: 'Riche en humus et matière organique (très fertile).' },
      { label: 'Clair / Gris', desc: 'Sol pauvre en nutriments ou mal drainé.' },
      { label: 'Rouge / Ocre', desc: 'Sol riche en fer (souvent sol "Dior" au Sénégal).' }
    ]
  }
];

const THEMES = ["Tous", "Maraîchage", "Arboriculture", "Sols", "Insectes", "Pluie", "Semences", "Bio-pesticides"];

const KnowledgePage: React.FC = () => {
  const navigate = useNavigate();
  const { user, isDemoMode } = useAuth();
  const [savoirs, setSavoirs] = useState<Savoir[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [erreurChargement, setErreurChargement] = useState<string | null>(null);
  const [selectedSavoir, setSelectedSavoir] = useState<Savoir | null>(null);
  const [suggestionIA, setSuggestionIA] = useState<SuggestionIA | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeFilter, setActiveFilter] = useState('Tous');
  const [isAiGenerating, setIsAiGenerating] = useState(false);
  const [activeLabStep, setActiveLabStep] = useState(LAB_STEPS[0]);
  // Vote en cours d'envoi, par savoir — évite le double-clic pendant l'appel réseau.
  const [voteEnCours, setVoteEnCours] = useState<string | null>(null);

  // Charge les vrais savoirs endogènes depuis Supabase (GET /api/savoirs, vue
  // savoirs_avec_score) — méthodologie section 10, remplace l'ancien tableau fictif.
  useEffect(() => {
    let annule = false;
    (async () => {
      setIsLoading(true);
      setErreurChargement(null);
      try {
        const res = await fetch(`${API_BASE_URL}/api/savoirs`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!annule) setSavoirs(data);
      } catch (e: any) {
        if (!annule) setErreurChargement(e?.message?.includes('fetch') ? 'Backend AgriScan+ injoignable (localhost:8000).' : 'Erreur de chargement des savoirs.');
      } finally {
        if (!annule) setIsLoading(false);
      }
    })();
    return () => { annule = true; };
  }, []);

  // Pas de vraie colonne "catégorie" sur savoirs_endogenes (texte libre uniquement) —
  // le filtre par thème matche donc par correspondance textuelle sur les champs
  // existants plutôt qu'un tag exact, moins précis qu'avant mais honnête sur les
  // vraies données (à remplacer par une vraie colonne si l'enquête KoboToolbox en
  // amène une, voir mémoire session).
  const filteredSavoirs = useMemo(() => {
    return savoirs.filter(s => {
      const champs = [s.culture, s.zone_geo, s.probleme, s.pratique, s.resultat];
      const matchesFiltre = activeFilter === 'Tous' || champs.some(champ => champ?.toLowerCase().includes(activeFilter.toLowerCase()));
      const terme = searchTerm.toLowerCase();
      const matchesRecherche = !terme || champs.some(champ => champ?.toLowerCase().includes(terme));
      return matchesFiltre && matchesRecherche;
    });
  }, [savoirs, activeFilter, searchTerm]);

  // Vote de validation communautaire (méthodologie section 10.3) — upsert côté
  // backend, donc revoter change simplement le vote précédent au lieu d'échouer.
  const voter = async (savoirId: string, valeur: 1 | -1) => {
    if (!user || isDemoMode) {
      alert("Connecte-toi avec un vrai compte pour voter sur un savoir.");
      return;
    }
    setVoteEnCours(savoirId);
    try {
      const res = await fetch(`${API_BASE_URL}/api/savoirs/${savoirId}/votes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ savoir_id: savoirId, user_id: user.id, valeur }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      // Recharge juste ce savoir pour refléter le nouveau score (calculé par la vue).
      const savoirMisAJour = await fetch(`${API_BASE_URL}/api/savoirs/${savoirId}`).then(r => r.json());
      setSavoirs(prev => prev.map(s => (s.id === savoirId ? savoirMisAJour : s)));
    } catch {
      alert("Le vote n'a pas pu être enregistré — vérifie que le backend tourne.");
    } finally {
      setVoteEnCours(null);
    }
  };

  const askAgriBot = async () => {
    setIsAiGenerating(true);
    try {
      // Même fournisseur que AIChatPage.tsx (Mistral), appelé via le backend
      // (POST /api/agribot/chat) depuis le 2026-09-20 — appeler api.mistral.ai en
      // direct depuis le navigateur exposait la clé en clair dans le bundle JS
      // public (voir backend/app/services/mistral_chat.py). Ceci reste une
      // génération IA à la demande, distincte des vrais savoirs soumis par des
      // producteurs — jamais mélangée à la liste ci-dessus ni enregistrée en base.
      const response = await fetch(`${API_BASE_URL}/api/agribot/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [{
            role: 'user',
            content: `Génère une fiche de savoir agronomique sénégalais sur: "${searchTerm}". Style: Expert AgriBot, pratique. Réponds UNIQUEMENT avec un objet JSON valide, sans texte autour, avec exactement ces clés : title, content.`,
          }],
          json_object: true,
        }),
      });
      if (!response.ok) throw new Error(`Backend AgriBot HTTP ${response.status}`);
      const payload = await response.json();
      const data = JSON.parse(payload?.reponse || "{}");
      setSuggestionIA({ title: data.title || searchTerm, content: data.content || '' });
    } catch (e) {
      alert("Erreur AgriBot.");
    } finally {
      setIsAiGenerating(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-20 bg-[#FDFCF8]">
      <BackButton />

      {/* HEADER SECTION */}
      <div className="flex flex-col md:flex-row justify-between items-end mb-24 gap-12">
        <div className="max-w-2xl">
          <div className="flex items-center gap-3 mb-6">
            <Lightbulb className="w-8 h-8 text-[#2D6A4F]" />
            <span className="text-[10px] font-black uppercase tracking-[0.4em] text-gray-400">Patrimoine & Terroir</span>
          </div>
          <h1 className="text-6xl md:text-8xl font-black text-gray-950 mb-6 uppercase tracking-tighter leading-[0.85]">
            Savoirs <br /><span className="text-[#D4A373]">Endogènes.</span>
          </h1>
          <p className="text-xl font-bold text-gray-400 uppercase tracking-widest leading-relaxed">
            "L'intelligence collective transmise par les anciens."
          </p>
        </div>
        <div className="relative w-full md:w-96 group">
          <input
            type="text" placeholder="Rechercher un savoir..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)}
            className="w-full bg-white border-4 border-transparent focus:border-[#D4A373]/20 rounded-[35px] pl-14 pr-6 py-6 text-sm font-black uppercase outline-none shadow-xl transition-all"
          />
          <Search className="absolute left-6 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-300" />
        </div>
      </div>

      {/* MAIN CONTENT GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-16 mb-40">

        {/* LISTE DES SAVOIRS */}
        <div className="lg:col-span-3">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-32 bg-gray-50 rounded-[60px]">
              <Loader2 className="w-16 h-16 animate-spin text-[#2D6A4F] mb-6" />
              <p className="font-black text-gray-400 uppercase tracking-widest">Chargement des savoirs...</p>
            </div>
          ) : erreurChargement ? (
            <div className="bg-red-50 p-16 rounded-[60px] border-4 border-dashed border-red-100 text-center">
              <AlertTriangle className="w-16 h-16 text-red-400 mx-auto mb-6" />
              <p className="font-black uppercase text-red-600">{erreurChargement}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
              {filteredSavoirs.map((savoir) => (
                <MotionDiv
                  layout key={savoir.id} onClick={() => setSelectedSavoir(savoir)}
                  className="group bg-white rounded-[50px] shadow-sm border border-gray-100 p-10 cursor-pointer hover:shadow-2xl transition-all flex flex-col relative"
                >
                  <div className="flex items-center justify-between mb-6">
                    <span className="bg-[#F0F4F2] text-[#2D6A4F] px-5 py-2 rounded-full text-[10px] font-black uppercase tracking-widest">{savoir.culture || 'Général'}</span>
                    <span className={`flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest px-3 py-1.5 rounded-full ${savoir.statut_validation === 'valide' ? 'bg-green-50 text-green-600' : 'bg-orange-50 text-orange-500'}`}>
                      <ShieldCheck className="w-3 h-3" /> {savoir.statut_validation === 'valide' ? 'Validé' : 'Non validé'}
                    </span>
                  </div>
                  <h2 className="text-2xl font-black text-gray-900 mb-4 uppercase tracking-tighter leading-tight group-hover:text-[#D4A373] transition-colors">
                    {savoir.probleme || 'Savoir partagé'}
                  </h2>
                  <p className="text-gray-400 text-xs font-bold uppercase leading-relaxed tracking-wider line-clamp-3 mb-6">{savoir.pratique}</p>
                  <div className="flex items-center gap-4 text-[9px] font-black text-gray-300 uppercase tracking-widest mb-8">
                    {savoir.zone_geo && <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{savoir.zone_geo}</span>}
                    {savoir.saison && <span className="flex items-center gap-1"><Calendar className="w-3 h-3" />{savoir.saison}</span>}
                  </div>
                  <div className="pt-8 mt-auto border-t border-gray-50 flex items-center justify-between">
                    <div className="flex items-center gap-2" onClick={e => e.stopPropagation()}>
                      <button
                        disabled={voteEnCours === savoir.id}
                        onClick={() => voter(savoir.id, 1)}
                        className="p-2.5 rounded-xl bg-gray-50 hover:bg-green-50 hover:text-green-600 text-gray-400 transition-colors disabled:opacity-40"
                        title="Ce savoir m'a été utile"
                      >
                        <ThumbsUp className="w-4 h-4" />
                      </button>
                      <span className="font-black text-sm text-[#1B4332] w-8 text-center">{savoir.score}</span>
                      <button
                        disabled={voteEnCours === savoir.id}
                        onClick={() => voter(savoir.id, -1)}
                        className="p-2.5 rounded-xl bg-gray-50 hover:bg-red-50 hover:text-red-500 text-gray-400 transition-colors disabled:opacity-40"
                        title="À revoir"
                      >
                        <ThumbsDown className="w-4 h-4" />
                      </button>
                    </div>
                    <ChevronRight className="w-5 h-5 text-gray-200 group-hover:translate-x-2 transition-all" />
                  </div>
                </MotionDiv>
              ))}

              {filteredSavoirs.length === 0 && !isAiGenerating && (
                <div className="md:col-span-2 bg-orange-50 p-16 rounded-[60px] border-4 border-dashed border-orange-100 text-center">
                   <Sparkles className="w-16 h-16 text-orange-400 mx-auto mb-6" />
                   <h3 className="text-2xl font-black uppercase mb-4">
                     {searchTerm ? 'Savoir non listé' : 'Aucun savoir partagé pour l\'instant'}
                   </h3>
                   <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-8">Sois le premier à en partager un, ou demande à AgriBot une piste générale.</p>
                   {searchTerm && (
                     <button onClick={askAgriBot} className="bg-orange-600 text-white px-10 py-5 rounded-full font-black uppercase text-[10px] tracking-widest shadow-xl hover:bg-orange-700">Demander à AgriBot</button>
                   )}
                </div>
              )}
              {isAiGenerating && (
                <div className="md:col-span-2 flex flex-col items-center justify-center py-24 bg-gray-50 rounded-[60px]">
                  <Loader2 className="w-12 h-12 animate-spin text-[#2D6A4F] mb-4" />
                  <p className="font-black text-gray-400 uppercase tracking-widest text-xs">AgriBot réfléchit...</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* SIDEBAR À DROITE */}
        <aside className="space-y-8 lg:sticky lg:top-32 h-fit">
          <div className="bg-[#081c15] p-10 rounded-[55px] text-white shadow-2xl relative overflow-hidden">
            <Sparkles className="absolute -top-4 -right-4 w-24 h-24 opacity-10" />
            <h3 className="font-black text-[10px] uppercase tracking-widest mb-10 text-[#D4A373]">Filtres Thématiques</h3>
            <div className="flex flex-wrap gap-3 mb-10">
              {THEMES.map(theme => (
                <button
                  key={theme} onClick={() => setActiveFilter(theme)}
                  className={`px-5 py-3 rounded-2xl text-[10px] font-black uppercase transition-all border ${activeFilter === theme ? 'bg-[#2D6A4F] border-[#2D6A4F] text-white shadow-xl' : 'bg-white/5 text-gray-400 border-white/10 hover:bg-white/10'}`}
                >
                  {theme}
                </button>
              ))}
            </div>
            <div className="pt-8 border-t border-white/10">
              <h3 className="font-black text-[10px] uppercase tracking-widest mb-4 text-[#D4A373] flex items-center gap-2">
                <Award className="w-4 h-4" /> {savoirs.length} savoir{savoirs.length !== 1 ? 's' : ''} partagé{savoirs.length !== 1 ? 's' : ''}
              </h3>
              <p className="text-[11px] text-white/50 font-medium leading-relaxed">
                Vote sur les pratiques que tu connais (👍/👎) pour aider la communauté à distinguer une connaissance largement confirmée d'une observation isolée (méthodologie section 10.3).
              </p>
            </div>
          </div>

          <button
            onClick={() => navigate('/savoirs-form')}
            className="w-full bg-[#D4A373] p-12 rounded-[55px] text-[#1B4332] shadow-2xl flex flex-col items-start gap-8 hover:scale-[1.02] transition-transform text-left"
          >
             <div className="w-16 h-16 bg-white/30 rounded-3xl flex items-center justify-center"><PlusCircle className="w-10 h-10" /></div>
             <div>
                <h4 className="text-2xl font-black uppercase tracking-tighter mb-2 leading-none">Partager <br/>un Savoir.</h4>
                <p className="text-[10px] font-bold uppercase tracking-widest opacity-60">Contribuez à la souveraineté alimentaire.</p>
             </div>
          </button>
        </aside>
      </div>

      {/* SECTION LABORATOIRE DE POCHE */}
      <section className="pb-32">
        <div className="bg-white rounded-[80px] border border-gray-100 shadow-5xl p-8 md:p-20 relative overflow-hidden">
          <div className="max-w-4xl relative z-10 mb-20">
            <div className="flex items-center gap-4 bg-[#F8F6F2] px-6 py-3 rounded-full w-fit mb-8 shadow-sm">
               <TestTube className="w-6 h-6 text-[#7B4B2A]" />
               <span className="text-[10px] font-black uppercase tracking-widest text-[#7B4B2A]">Expertise Terrain (Sans Capteur)</span>
            </div>
            <h2 className="text-5xl md:text-8xl font-black uppercase tracking-tighter leading-[0.85] mb-8 text-gray-950">
              Laboratoire <br /> <span className="text-[#D4A373]">de Poche.</span>
            </h2>
            <p className="text-xl font-medium text-gray-500 leading-relaxed max-w-2xl">
              Analysez la santé et la texture de votre sol manuellement grâce à ces 6 tests d'expertise pédologique simplifiés.
            </p>
            <button
              onClick={() => navigate('/analyse-sol-v2')}
              className="mt-8 inline-flex items-center gap-2 bg-[#1B4332] text-white px-8 py-4 rounded-full font-black text-[10px] uppercase tracking-widest shadow-lg hover:bg-[#2D6A4F] transition-all"
            >
              <BookOpen className="w-4 h-4" /> Utiliser ces tests dans une vraie analyse
            </button>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-20 relative z-10">
            {LAB_STEPS.map((step) => (
              <button
                key={step.id} onClick={() => setActiveLabStep(step)}
                className={`p-6 md:p-8 rounded-[40px] font-black uppercase text-[9px] tracking-widest transition-all flex flex-col items-center gap-6 border-2 ${activeLabStep.id === step.id ? 'bg-[#1B4332] border-[#1B4332] text-white shadow-2xl' : 'bg-white border-gray-50 text-gray-400 hover:border-gray-200'}`}
              >
                <div className={`p-4 rounded-2xl ${activeLabStep.id === step.id ? 'bg-white/10' : 'bg-gray-50'}`}>
                  <step.icon className={`w-8 h-8 ${activeLabStep.id === step.id ? 'text-[#D4A373]' : 'text-gray-300'}`} />
                </div>
                <span className="text-center font-black text-[10px]">{step.title}</span>
              </button>
            ))}
          </div>

          <AnimatePresence mode="wait">
            <MotionDiv
              key={activeLabStep.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}
              className="grid grid-cols-1 lg:grid-cols-2 gap-16 relative z-10"
            >
              <div className="space-y-12">
                 <div className="p-12 bg-gray-50 rounded-[55px] border border-gray-100">
                    <h4 className="text-[10px] font-black uppercase tracking-widest text-gray-400 mb-8 flex items-center gap-4">
                       <Target className="w-5 h-5 text-[#D4A373]" /> Objectif du Test
                    </h4>
                    <p className="text-3xl font-black uppercase tracking-tighter text-gray-900 leading-tight">{activeLabStep.goal}</p>
                 </div>

                 <div className="space-y-8">
                    <h4 className="text-[10px] font-black uppercase tracking-widest text-gray-400">Méthode à Suivre</h4>
                    <p className="text-2xl font-bold text-gray-600 leading-relaxed italic border-l-[12px] border-[#D4A373] pl-10">
                       "{activeLabStep.how}"
                    </p>
                 </div>
              </div>

              <div className="bg-[#081c15] p-12 md:p-16 rounded-[70px] text-white shadow-4xl space-y-16">
                 <h4 className="text-[10px] font-black uppercase tracking-widest text-[#D4A373] flex items-center gap-4">
                    <Sparkles className="w-6 h-6" /> Résultats & Diagnostics
                 </h4>
                 <div className="space-y-12">
                    {activeLabStep.results.map((res, i) => (
                      <div key={i} className="group">
                         <h5 className="text-3xl font-black uppercase tracking-tighter mb-3 text-white group-hover:text-[#D4A373] transition-colors">{res.label}</h5>
                         <p className="text-[11px] font-bold text-white/40 uppercase tracking-widest leading-relaxed">{res.desc}</p>
                      </div>
                    ))}
                 </div>
              </div>
            </MotionDiv>
          </AnimatePresence>
        </div>
      </section>

      {/* MODAL FICHE SAVOIR (reel) */}
      <AnimatePresence>
        {selectedSavoir && (
          <div className="fixed inset-0 z-[1000] flex items-center justify-center p-6">
            <MotionDiv initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSelectedSavoir(null)} className="absolute inset-0 bg-black/95 backdrop-blur-3xl" />
            <MotionDiv initial={{ scale: 0.9, opacity: 0, y: 30 }} animate={{ scale: 1, opacity: 1, y: 0 }} className="relative bg-white w-full max-w-3xl max-h-[92vh] rounded-[60px] overflow-hidden flex flex-col shadow-4xl">
              <button onClick={() => setSelectedSavoir(null)} className="absolute top-8 right-8 z-20 bg-black/10 p-4 rounded-full text-gray-700 hover:bg-black/20 transition-all"><X className="w-6 h-6" /></button>
              <div className="p-16 overflow-y-auto">
                <span className="bg-[#F0F4F2] text-[#2D6A4F] px-5 py-2 rounded-full text-[10px] font-black uppercase tracking-widest">{selectedSavoir.culture || 'Général'}</span>
                <h2 className="text-4xl font-black text-gray-900 uppercase tracking-tighter leading-tight mt-6 mb-10">{selectedSavoir.probleme || 'Savoir partagé'}</h2>
                <div className="space-y-8">
                  <div>
                    <h4 className="text-[10px] font-black uppercase tracking-widest text-gray-400 mb-3">Pratique utilisée</h4>
                    <p className="text-xl font-medium text-gray-700 leading-relaxed">{selectedSavoir.pratique || '—'}</p>
                  </div>
                  <div>
                    <h4 className="text-[10px] font-black uppercase tracking-widest text-gray-400 mb-3">Résultat observé</h4>
                    <p className="text-xl font-medium text-gray-700 leading-relaxed">{selectedSavoir.resultat || '—'}</p>
                  </div>
                </div>
                <div className="mt-12 pt-10 border-t border-gray-100 flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-gray-400">
                  <span>{selectedSavoir.zone_geo || 'Zone non précisée'} · {selectedSavoir.saison || 'Saison non précisée'}</span>
                  <span>Score communautaire : {selectedSavoir.score}</span>
                </div>
              </div>
            </MotionDiv>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL SUGGESTION IA (pas un savoir reel, jamais enregistre) */}
      <AnimatePresence>
        {suggestionIA && (
          <div className="fixed inset-0 z-[1000] flex items-center justify-center p-6">
            <MotionDiv initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSuggestionIA(null)} className="absolute inset-0 bg-black/95 backdrop-blur-3xl" />
            <MotionDiv initial={{ scale: 0.9, opacity: 0, y: 30 }} animate={{ scale: 1, opacity: 1, y: 0 }} className="relative bg-white w-full max-w-3xl max-h-[92vh] rounded-[60px] overflow-hidden flex flex-col shadow-4xl">
              <button onClick={() => setSuggestionIA(null)} className="absolute top-8 right-8 z-20 bg-black/10 p-4 rounded-full text-gray-700 hover:bg-black/20 transition-all"><X className="w-6 h-6" /></button>
              <div className="p-16 overflow-y-auto">
                <div className="flex items-center gap-3 mb-8 bg-green-50 px-6 py-3 rounded-full w-fit">
                  <Sparkles className="w-5 h-5 text-[#2D6A4F]" />
                  <span className="font-black uppercase text-[10px] tracking-widest text-[#2D6A4F]">Généré par AgriBot — pas un savoir vérifié</span>
                </div>
                <h2 className="text-4xl font-black text-gray-900 uppercase tracking-tighter leading-tight mb-10">{suggestionIA.title}</h2>
                <p className="text-xl font-medium text-gray-700 leading-relaxed whitespace-pre-wrap">{suggestionIA.content}</p>
              </div>
            </MotionDiv>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default KnowledgePage;
