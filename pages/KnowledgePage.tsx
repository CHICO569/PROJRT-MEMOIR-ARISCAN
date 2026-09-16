import React, { useState, useMemo } from 'react';
import { 
  ThumbsUp, MessageCircle, Share2, Award, Lightbulb, 
  PlusCircle, Filter, Sparkles, X, User as UserIcon, 
  Clock, Search, Loader2, TestTube, Microscope, 
  ChevronRight, Beaker, MousePointer2, Info, BookOpen,
  Sprout, BrainCircuit, Droplets, Layers, ChevronDown, Send, UserCheck,
  Fingerprint, FlaskConical, Eye, Palette, Circle, Hand, Target,
  Trash2 
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { GoogleGenAI, Type } from "@google/genai";
import BackButton from '../components/BackButton';

const MotionDiv = motion.div as any;

interface Post {
  id: number | string;
  title: string;
  category: string;
  tags: string[];
  type: 'Maraîchage' | 'Arboriculture' | 'Sols' | 'Général' | 'Pratique';
  excerpt: string;
  content: string;
  author: string;
  role: string;
  likes: number;
  comments: number;
  image: string;
  date: string;
  isUserCreated?: boolean; // AJOUT : Pour identifier les posts de l'utilisateur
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

const KnowledgePage: React.FC = () => {
  const navigate = useNavigate();
  const [showForm, setShowForm] = useState(false);
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [activeFilter, setActiveFilter] = useState<string>('Tous');
  const [searchTerm, setSearchTerm] = useState('');
  const [isAiGenerating, setIsAiGenerating] = useState(false);
  const [activeLabStep, setActiveLabStep] = useState(LAB_STEPS[0]);

  const [formData, setFormData] = useState({
    title: '', author: '', role: '', category: 'Général', content: ''
  });

  const themes = ["Tous", "Maraîchage", "Arboriculture", "Sols", "Insectes", "Pluie", "Semences", "Bio-pesticides"];

  const [articles, setArticles] = useState<Post[]>([
    {
      id: 1,
      title: "Gestion de l'eau au Cayor : Techniques Ancestrales",
      category: "Sols",
      tags: ["Sols", "Tradition"],
      type: 'Sols',
      excerpt: "Comment nos ancêtres utilisaient le paillage de feuilles de neem pour conserver l'humidité.",
      content: "Dans le bassin arachidier, et particulièrement dans la zone du Cayor, les techniques de conservation de l'humidité sont essentielles. L'usage du paillage organique, notamment avec les feuilles de Neem, a prouvé son efficacité contre l'évaporation excessive tout en apportant des propriétés insecticides naturelles au sol. Cette barrière physique réduit la température au sol de 5 à 10 degrés lors des pics de chaleur.",
      author: "MOUSTAPHA GUEYE",
      role: "Sage Agriculteur",
      likes: 128,
      comments: 24,
      image: "https://entreprisepaysagiste.com/wp-content/uploads/Pourquoi-installer-un-paillage-plastique-ou-biodegradable-au-potager-1-2.png",
      date: "12 Oct 2024"
    },
    {
      id: 6,
      title: "Recette biologique de la solution de neem",
      category: "Bio-pesticides",
      tags: ["Neem", "Insectes", "Bio-pesticide"],
      type: "Pratique",
      excerpt: "Préparer un bio-pesticide naturel à base de neem pour lutter contre les insectes sans chimie.",
      content: "La solution de neem est un bio-pesticide traditionnel. Préparation : Récoltez 1 kg de feuilles de neem fraîches. Écrasez-les en pâte fine. Mélangez dans 10L d’eau propre. Laissez macérer 24h à l’ombre. Filtrez et pulvérisez tôt le matin sur les feuilles. Efficace contre plus de 200 espèces de ravageurs.",
      author: "Savoir Paysan Collectif",
      role: "Expert Bio",
      likes: 420,
      comments: 32,
      image: "https://i5.walmartimages.com/seo/Neem-Tree-Seeds-10-Seeds-Village-Pharmacy-Tree_8ac57727-41d9-438d-ab92-6edd50bed0b7.bd3173fc2583b2cbff7c4ce8e38ca5a0.jpeg",
      date: "30 Dec 2025"
    },
    {
      id: 10,
      title: "L'association Mil et Niébé : La force du duo",
      category: "Sols",
      tags: ["Sols", "Semences", "Fertilité"],
      type: "Pratique",
      excerpt: "Comment le niébé fertilise naturellement le mil par fixation d'azote.",
      content: "L'association du mil et du niébé est une technique clé pour régénérer les sols fatigués. Le niébé, en tant que légumineuse, fixe l'azote de l'air dans le sol, ce qui profite directement au mil. De plus, les feuilles larges du niébé couvrent le sol, limitant le développement des mauvaises herbes et gardant l'humidité.",
      author: "Coumba Ndiaye",
      role: "Maraîchère",
      likes: 315,
      comments: 18,
      image: "https://www.wocat.net/media/images/Association_Mais_et_Niebe.max-1200x1200.jpg",
      date: "15 Jan 2025"
    },
    {
      id: 11,
      title: "Conservation de l'Oignon : Méthode du Sable",
      category: "Maraîchage",
      tags: ["Oignon", "Maraîchage", "Conservation"],
      type: "Pratique",
      excerpt: "Évitez le pourrissement des oignons après récolte grâce au sable sec.",
      content: "Pour conserver vos oignons Violet de Galmi pendant plusieurs mois, étalez-les sur une couche de sable très sec dans un endroit ombragé et ventilé. Ne jamais empiler plus de deux couches. Le sable absorbe l'humidité résiduelle et empêche la propagation des champignons.",
      author: "Abdoulaye Sow",
      role: "Producteur Niayes",
      likes: 210,
      comments: 14,
      image: "https://images.unsplash.com/photo-1508747703725-719777637510?auto=format&fit=crop&q=80&w=800",
      date: "20 Jan 2025"
    },
    {
      id: 12,
      title: "Le Biochar Artisanal : L'Engrais Éternel",
      category: "Sols",
      tags: ["Sols", "Bio", "Fertilité"],
      type: "Pratique",
      excerpt: "Transformer les déchets de paille en charbon pour fertiliser le sol à vie.",
      content: "Le biochar s'obtient par combustion lente (sans oxygène) de paille ou de coques d'arachide. Incorposé au sol, il agit comme une éponge à nutriments et à eau, restant efficace pendant des décennies. C'est la solution ultime contre le lessivage des sols Dior sableux.",
      author: "Dr. Moussa Baldé",
      role: "Chercheur ISRA",
      likes: 540,
      comments: 45,
      image: "https://petit-autonomiste.fr/wp-content/uploads/2024/04/biochar.webp",
      date: "25 Jan 2025"
    },
    {
      id: 13,
      title: "Plantes Bio-Indicatrices : Lire son sol",
      category: "Sols",
      tags: ["Sols", "Savoirs"],
      type: "Général",
      excerpt: "Savoir si votre sol est acide ou calcaire simplement en regardant les mauvaises herbes.",
      content: "Les herbes qui poussent spontanément sur votre parcelle sont des messages. La présence massive de Striga indique un sol épuisé en azote. Le Pourpier indique un excès de nitrates ou un sol trop compacté. Apprendre à les identifier permet de poser un diagnostic avant même de toucher la terre.",
      author: "Fatou Kiné",
      role: "Botaniste Traditionnelle",
      likes: 380,
      comments: 29,
      image: "https://alchetron.com/cdn/striga-d25593c5-febf-4cb2-b020-1e3ac7110f5-resize-750.jpeg",
      date: "02 Feb 2025"
    },
    {
      id: 7,
      title: "Réduire les nématodes avec la cendre et le papayer",
      category: "Insectes",
      tags: ["Nématodes", "Cendre", "Tradition"],
      type: "Pratique",
      excerpt: "Une méthode traditionnelle pour limiter les nématodes du sol sans produits chimiques.",
      content: "Utilisez la cendre de bois et les feuilles de papayer pour lutter contre les nématodes. Incorporez une poignée de cendre de bois froide dans chaque trou de plantation. Hachez des feuilles de papayer fraîches et mélangez-les au sol autour des plants.",
      author: "Savoir Endogène Paysan",
      role: "Gestion Bio",
      likes: 530,
      comments: 12,
      image: "https://tse1.mm.bing.net/th/id/OIP.2jD_aNJrmtHV0XxAdTEBOwHaDt?rs=1&pid=ImgDetMain&o=7&rm=3",
      date: "12 Jan 2025"
    },
    {
      id: 8,
      title: "Observer les vents pour anticiper la pluie",
      category: "Pluie",
      tags: ["Pluie", "Tradition", "Climat"],
      type: "Général",
      excerpt: "Les anciens lisent le ciel et le vent pour prévoir l’arrivée des pluies et sécuriser les semis.",
      content: "Un vent frais venant du sud-ouest, accompagné de nuages épais et bas, annonce généralement une pluie prochaine. Ces signes permettent de décider du moment idéal pour semer afin d’éviter les fausses pluies.",
      author: "Veilleurs du Terroir",
      role: "Prévision Traditionnelle",
      likes: 890,
      comments: 45,
      image: "https://content.ribambel.com/wp-content/uploads/2017/01/20877-avant-d-arriver-jusqu-aux-nuages-l-eau-v2_article_medium-4.jpeg",
      date: "05 Jan 2025"
    }
  ]);

  const filteredArticles = useMemo(() => {
    return articles.filter(article => {
      const matchesFilter = activeFilter === 'Tous' || article.tags?.includes(activeFilter) || article.category === activeFilter;
      const matchesSearch = article.title.toLowerCase().includes(searchTerm.toLowerCase());
      return matchesFilter && matchesSearch;
    });
  }, [articles, activeFilter, searchTerm]);

  // --- FONCTION DE SUPPRESSION ---
  const handleDelete = (id: number | string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (window.confirm("Êtes-vous sûr de vouloir supprimer ce savoir endogène ?")) {
      setArticles(prevArticles => prevArticles.filter(article => article.id !== id));
      if (selectedPost && selectedPost.id === id) {
        setSelectedPost(null);
      }
    }
  };

  const handleShareSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newArticle: Post = {
      id: Date.now(),
      title: formData.title,
      author: formData.author,
      role: formData.role,
      category: formData.category,
      tags: [formData.category],
      type: 'Général',
      excerpt: formData.content.substring(0, 100) + '...',
      content: formData.content,
      likes: 0,
      comments: 0,
      image: "https://images.unsplash.com/photo-1599408465496-03f4439c086d?auto=format&fit=crop&q=80&w=800",
      date: new Date().toLocaleDateString('fr-FR'),
      isUserCreated: true // <--- MARQUAGE : C'est l'utilisateur qui l'a créé
    };
    setArticles([newArticle, ...articles]);
    setShowForm(false);
  };

  const askAgriBot = async () => {
    setIsAiGenerating(true);
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: `Génère une fiche de savoir agronomique sénégalais sur: "${searchTerm}". Style: Expert AgriBot, pratique. Format JSON (title, content, category, excerpt).`,
        config: { responseMimeType: "application/json" }
      });
      const data = JSON.parse(response.text || "{}");
      setSelectedPost({ ...data, id: 'ai_' + Date.now(), author: "AgriBot", role: "IA Expert", likes: 0, comments: 0, image: "https://images.unsplash.com/photo-1677442136019-21780ecad995?auto=format&fit=crop&q=80&w=800", date: new Date().toLocaleDateString() });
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
          {isAiGenerating ? (
            <div className="flex flex-col items-center justify-center py-32 bg-gray-50 rounded-[60px]">
              <Loader2 className="w-16 h-16 animate-spin text-[#2D6A4F] mb-6" />
              <p className="font-black text-gray-400 uppercase tracking-widest">AgriBot compile les connaissances...</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
              {filteredArticles.map((article) => (
                <MotionDiv 
                  layout key={article.id} onClick={() => setSelectedPost(article)}
                  className="group bg-white rounded-[60px] shadow-sm border border-gray-100 overflow-hidden cursor-pointer hover:shadow-4xl transition-all flex flex-col relative"
                >
                  <div className="aspect-[16/10] overflow-hidden relative">
                    <img src={article.image} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-1000" />
                    
                    <div className="absolute top-8 left-8">
                       <span className="bg-white/95 text-gray-900 px-5 py-2 rounded-full text-[10px] font-black uppercase tracking-widest shadow-2xl">{article.category}</span>
                    </div>

                    {/* CONDITION : Le bouton n'apparaît que si c'est un post utilisateur */}
                    {article.isUserCreated && (
                      <div className="absolute top-8 right-8 z-20">
                        <button 
                          onClick={(e) => handleDelete(article.id, e)} 
                          className="p-3 bg-white/90 rounded-full hover:bg-red-50 text-red-500 transition-colors shadow-lg"
                          title="Supprimer ce savoir"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}

                  </div>
                  <div className="p-12">
                    <h2 className="text-3xl font-black text-gray-900 mb-6 uppercase tracking-tighter leading-none group-hover:text-[#D4A373] transition-colors">{article.title}</h2>
                    <p className="text-gray-400 text-xs font-bold uppercase leading-relaxed tracking-wider line-clamp-2">{article.excerpt}</p>
                    <div className="pt-10 mt-10 border-t border-gray-50 flex items-center justify-between">
                       <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center font-black text-[10px] text-[#2D6A4F]">{article.author.charAt(0)}</div>
                          <span className="text-[10px] font-black text-gray-900 uppercase tracking-widest">{article.author}</span>
                       </div>
                       <ChevronRight className="w-5 h-5 text-gray-200 group-hover:translate-x-2 transition-all" />
                    </div>
                  </div>
                </MotionDiv>
              ))}
              
              {filteredArticles.length === 0 && searchTerm && !isAiGenerating && (
                <div className="md:col-span-2 bg-orange-50 p-16 rounded-[60px] border-4 border-dashed border-orange-100 text-center">
                   <Sparkles className="w-16 h-16 text-orange-400 mx-auto mb-6" />
                   <h3 className="text-2xl font-black uppercase mb-4">Savoir non listé</h3>
                   <button onClick={askAgriBot} className="bg-orange-600 text-white px-10 py-5 rounded-full font-black uppercase text-[10px] tracking-widest shadow-xl hover:bg-orange-700">Demander à AgriBot</button>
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
            <div className="flex flex-wrap gap-3">
              {themes.map(tag => (
                <button 
                  key={tag} onClick={() => setActiveFilter(tag)}
                  className={`px-5 py-3 rounded-2xl text-[10px] font-black uppercase transition-all border ${activeFilter === tag ? 'bg-[#2D6A4F] border-[#2D6A4F] text-white shadow-xl' : 'bg-white/5 text-gray-400 border-white/10 hover:bg-white/10'}`}
                >
                  {tag}
                </button>
              ))}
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

      {/* MODAL FICHE SAVOIR */}
      <AnimatePresence>
        {selectedPost && (
          <div className="fixed inset-0 z-[1000] flex items-center justify-center p-6">
            <MotionDiv initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSelectedPost(null)} className="absolute inset-0 bg-black/95 backdrop-blur-3xl" />
            <MotionDiv initial={{ scale: 0.9, opacity: 0, y: 30 }} animate={{ scale: 1, opacity: 1, y: 0 }} className="relative bg-white w-full max-w-4xl max-h-[92vh] rounded-[80px] overflow-hidden flex flex-col shadow-4xl">
              <button onClick={() => setSelectedPost(null)} className="absolute top-10 right-10 z-20 bg-black/50 p-5 rounded-full text-white hover:bg-black transition-all"><X className="w-8 h-8" /></button>
              <div className="w-full h-96 flex-shrink-0 relative">
                <img src={selectedPost.image} className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent flex items-end p-20">
                  <h2 className="text-5xl lg:text-7xl font-black text-white uppercase tracking-tighter leading-[0.85] max-w-3xl">{selectedPost.title}</h2>
                </div>
              </div>
              <div className="p-20 overflow-y-auto">
                <div className="flex items-center gap-8 mb-16 border-b border-gray-100 pb-12">
                  <div className="w-20 h-20 rounded-[30px] bg-gray-50 flex items-center justify-center"><UserIcon className="w-10 h-10 text-[#2D6A4F]" /></div>
                  <div>
                    <p className="font-black text-2xl text-gray-900 uppercase tracking-tight">{selectedPost.author}</p>
                    <p className="text-[11px] text-[#2D6A4F] font-black uppercase tracking-[0.3em] mt-2">{selectedPost.role}</p>
                  </div>
                </div>
                <div className="prose prose-2xl prose-green max-w-none text-gray-700 leading-relaxed font-medium">
                  {selectedPost.content.split('\n\n').map((p, i) => <p key={i} className="mb-8">{p}</p>)}
                </div>
                {selectedPost.id.toString().startsWith('ai_') && (
                  <div className="mt-12 bg-green-50 p-10 rounded-[40px] border border-green-100">
                    <div className="flex items-center gap-4 mb-4">
                      <Sparkles className="w-6 h-6 text-[#2D6A4F]" />
                      <span className="font-black uppercase text-[10px] tracking-widest text-[#2D6A4F]">Généré par AgriBot Expert</span>
                    </div>
                    <p className="text-sm font-medium italic text-green-900/60">Contenu généré dynamiquement par l'expert IA AgriScan+.</p>
                  </div>
                )}
              </div>
            </MotionDiv>
          </div>
        )}
      </AnimatePresence>

      {/* FORMULAIRE DE PARTAGE */}
      <AnimatePresence>
        {showForm && (
          <div className="fixed inset-0 z-[1000] flex items-center justify-center p-6 bg-black/90 backdrop-blur-xl">
             <MotionDiv initial={{ y: 50, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="bg-white w-full max-w-2xl rounded-[60px] p-16 shadow-5xl relative overflow-hidden">
                <button onClick={() => setShowForm(false)} className="absolute top-10 right-10 p-4 bg-gray-50 rounded-full hover:bg-red-50 transition-colors"><X className="w-6 h-6 text-gray-400" /></button>
                <h2 className="text-4xl font-black uppercase tracking-tighter mb-10">Publier un <br/><span className="text-[#D4A373]">Savoir local.</span></h2>
                <form onSubmit={handleShareSubmit} className="space-y-6">
                   <div className="space-y-2">
                      <label className="text-[9px] font-black uppercase tracking-widest text-gray-400 ml-4">Titre de l'expertise</label>
                      <input 
                        required type="text" value={formData.title} 
                        onChange={e => setFormData({...formData, title: e.target.value})}
                        className="w-full bg-gray-50 border-none rounded-[25px] px-8 py-5 outline-none font-bold shadow-inner" placeholder="Ex: Paillage de feuilles de Neem..." />
                   </div>
                   <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <label className="text-[9px] font-black uppercase tracking-widest text-gray-400 ml-4">Votre Nom</label>
                        <input required type="text" value={formData.author} onChange={e => setFormData({...formData, author: e.target.value})} className="w-full bg-gray-50 border-none rounded-[20px] px-6 py-4 outline-none font-bold" />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[9px] font-black uppercase tracking-widest text-gray-400 ml-4">Catégorie</label>
                        <select value={formData.category} onChange={e => setFormData({...formData, category: e.target.value})} className="w-full bg-gray-50 border-none rounded-[20px] px-6 py-4 outline-none font-bold appearance-none">
                           {themes.filter(t => t !== 'Tous').map(t => <option key={t} value={t}>{t}</option>)}
                        </select>
                      </div>
                   </div>
                   <div className="space-y-2">
                      <label className="text-[9px] font-black uppercase tracking-widest text-gray-400 ml-4">Contenu du savoir</label>
                      <textarea 
                        required rows={4} value={formData.content}
                        onChange={e => setFormData({...formData, content: e.target.value})}
                        className="w-full bg-gray-50 border-none rounded-[35px] px-8 py-6 outline-none font-medium shadow-inner" placeholder="Expliquez la méthode étape par étape..." />
                   </div>
                   <button type="submit" className="w-full bg-[#1B4332] text-white py-6 rounded-full font-black uppercase text-[10px] tracking-[0.3em] shadow-xl hover:bg-[#2D6A4F] transition-all">Envoyer pour Validation</button>
                </form>
             </MotionDiv>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default KnowledgePage;