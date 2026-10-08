import 'leaflet/dist/leaflet.css';
import React, { useState, useEffect, createContext, useContext } from 'react';
import * as ReactRouterDOM from 'react-router-dom';
import {
  Menu, X, Home, Map as MapIcon,
  User as UserIcon, Key, Lightbulb,
  Sun, Moon, Sprout, Bot, CloudSun
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { supabase } from './supabaseClient';

// Types
import { RegisteredUser } from './types';

// Pages
import HomePage from './pages/HomePage';
import SoilAnalysisPage from './pages/SoilAnalysisPage';
import SoilAnalysisFlow from './pages/SoilAnalysisFlow';
import AuthPage from './pages/AuthPage';
import ProfilePage from './pages/ProfilePage';
import WeatherPage from './pages/WeatherPage';
import AdminDashboardPage from './pages/AdminDashboardPage';
import AIChatPage from './pages/AIChatPage';
import KnowledgePage from './pages/KnowledgePage';
import InteractiveMapPage from './pages/InteractiveMapPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import SavoirsFormPage from './pages/SavoirsFormPage';

const { HashRouter, Routes, Route, Link, useLocation, Navigate } = ReactRouterDOM as any;
const MotionDiv = motion.div as any;

// --- USER DB (Legacy) ---
export const UserDB = {
  getUsers: (): RegisteredUser[] => {
    const data = localStorage.getItem('agriscan_registry_v2');
    return data ? JSON.parse(data) : [];
  },
  addUser: (user: RegisteredUser) => {
    const users = UserDB.getUsers();
    const normalizedEmail = user.email.toLowerCase().trim();
    if (users.find(u => u.email.toLowerCase().trim() === normalizedEmail)) return false;
    const finalUser = { ...user, email: normalizedEmail };
    users.push(finalUser);
    localStorage.setItem('agriscan_registry_v2', JSON.stringify(users));
    return true;
  },
  findUser: (email: string) => {
    const normalizedEmail = email.toLowerCase().trim();
    return UserDB.getUsers().find(u => u.email.toLowerCase().trim() === normalizedEmail);
  },
  getActiveSessionCount: () => 1
};

interface UserData extends RegisteredUser { 
  verifiedAt?: string; 
  loginHistory?: any[]; 
  phone?: string; 
  avatar?: string; 
  speculation?: string; 
  region?: string; 
}

interface AuthContextType {
  user: UserData | null;
  login: (userData: UserData) => void;
  logout: () => void;
  isDemoMode: boolean;
  setDemoMode: (val: boolean) => void;
  openKeySelector: () => Promise<void>;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  login: () => { },
  logout: () => { },
  isDemoMode: true,
  setDemoMode: () => { },
  openKeySelector: async () => { },
  theme: 'light',
  toggleTheme: () => { }
});

export const useAuth = () => useContext(AuthContext);

// Analyse de sol, AgriBot, Météo et Profil existaient en route (App.tsx routes plus
// bas) mais étaient absents du menu principal — invisibles pour quiconque ne connaît
// pas l'URL exacte ou ne clique pas sur la bonne carte de la page d'accueil. Ajoutés
// ici pour que toutes les fonctionnalités principales soient réellement navigables.
const NAV_LINKS = [
  { name: 'Accueil', path: '/', icon: Home },
  { name: 'Analyse Sol', path: '/analyse-sol-v2', icon: Sprout },
  { name: 'AgriBot', path: '/chat', icon: Bot },
  { name: 'Savoirs', path: '/savoirs', icon: Lightbulb },
  { name: 'Carte', path: '/carte', icon: MapIcon },
  { name: 'Météo', path: '/meteo', icon: CloudSun },
];

// --- HEADER ---
const Header: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const { user, logout, openKeySelector, isDemoMode, theme, toggleTheme } = useAuth();
  const location = useLocation();

  return (
    <header className="sticky top-0 z-[100] bg-white/80 dark:bg-gray-950/80 backdrop-blur-xl border-b border-gray-100 dark:border-gray-800 transition-colors duration-300">
      <div className="max-w-[1800px] mx-auto px-4 sm:px-8 h-20 lg:h-24 flex items-center justify-between gap-3 sm:gap-8">
        <div className="flex items-center gap-6 shrink-0">
          <Link to="/" className="flex items-center space-x-2 group">
            <span className="text-[28px] sm:text-4xl font-black text-[#1B4332] dark:text-white leading-none tracking-tighter uppercase">
              AGRISCAN<span className="text-[#D4A373]">+</span>
            </span>
          </Link>
        </div>

        <div className="flex-grow max-w-2xl hidden lg:flex items-center gap-6">
          <nav className="flex items-center gap-2">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.path}
                to={link.path}
                className={`px-5 py-2.5 rounded-full text-[10px] font-black uppercase tracking-widest transition-all ${location.pathname === link.path ? 'bg-gray-100 dark:bg-gray-800 text-[#1B4332] dark:text-white' : 'text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300'}`}
              >
                {link.name}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex items-center space-x-2 sm:space-x-3 shrink-0">
          {/* Theme Toggle Button */}
          <button
            onClick={toggleTheme}
            title={theme === 'light' ? "Passer en Mode Sombre" : "Passer en Mode Clair"}
            className="p-2.5 sm:p-3 rounded-2xl transition-all border bg-gray-50 hover:bg-gray-100 text-gray-500 border-gray-100 dark:bg-gray-800 dark:border-gray-700 dark:text-gray-400 dark:hover:bg-gray-700"
          >
            {theme === 'light' ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5 text-yellow-500" />}
          </button>

          <button
            onClick={openKeySelector}
            title={isDemoMode ? "Mode Démo Gratuit" : "Mode Réel Actif"}
            className={`p-2.5 sm:p-3 rounded-2xl transition-all border relative group ${isDemoMode ? 'bg-orange-50 dark:bg-orange-950/20 text-orange-500 border-orange-100 dark:border-orange-900/30' : 'bg-green-50 dark:bg-green-950/20 text-green-600 border-green-100 dark:border-green-900/30'}`}
          >
            <Key className="w-5 h-5" />
            <div className={`absolute top-2 right-2 w-2 h-2 rounded-full border border-white dark:border-gray-900 ${isDemoMode ? 'bg-orange-400' : 'bg-green-500 animate-pulse'}`} />
          </button>

          <div className="flex items-center gap-3">
            <Link to="/profile" className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gray-900 dark:bg-white text-white dark:text-gray-900 flex items-center justify-center font-black text-sm shadow-md hover:scale-105 transition-all">
              P
            </Link>
          </div>

          <button onClick={() => setIsOpen(!isOpen)} className="lg:hidden p-2.5 sm:p-3 bg-gray-50 dark:bg-gray-800 rounded-2xl text-gray-500 dark:text-gray-400">
            {isOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {isOpen && (
          <MotionDiv
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="lg:hidden absolute top-20 left-0 w-full bg-white dark:bg-gray-950 border-b border-gray-100 dark:border-gray-800 shadow-2xl p-8 z-[99]"
          >
            <div className="grid grid-cols-2 gap-4">
              {NAV_LINKS.map((link) => (
                <Link
                  key={link.path}
                  to={link.path}
                  onClick={() => setIsOpen(false)}
                  className={`flex items-center space-x-3 p-5 rounded-3xl font-black uppercase text-[10px] tracking-widest ${location.pathname === link.path ? 'bg-[#1B4332] dark:bg-white text-white dark:text-gray-900 shadow-lg' : 'bg-gray-50 dark:bg-gray-800 text-gray-500 dark:text-gray-400'}`}
                >
                  <link.icon className="w-4 h-4" />
                  <span>{link.name}</span>
                </Link>
              ))}
            </div>
          </MotionDiv>
        )}
      </AnimatePresence>
    </header>
  );
};

// --- APP ---
const App: React.FC = () => {
  const demoUser: UserData = {
    id: 'demo-1',
    email: 'demo@local',
    name: 'Utilisateur Demo',
    phone: '',
    role: 'user',
    region: 'Demo',
    speculation: 'Demo',
    kycLevel: 'Bronze',
    createdAt: new Date().toISOString(),
    lastLogin: new Date().toISOString(),
    location: 'Dakar, Sénégal',
    verifiedAt: new Date().toISOString(),
    loginHistory: [
      { device: 'Navigateur', date: new Date().toLocaleString(), location: 'Local' },
    ],
  };

  const [user, setUser] = useState<UserData | null>(demoUser);
  const [isDemoMode, setDemoMode] = useState(true);
  const [loadingSession, setLoadingSession] = useState(false);

  useEffect(() => {
    // --- C'EST ICI QUE J'AI CORRIGÉ L'ERREUR ---
    // On ajoute des valeurs par défaut pour 'kycLevel', 'location', etc.
    const formatUser = (sessionUser: any): UserData => ({
      id: sessionUser.id,
      email: sessionUser.email || '',
      name: sessionUser.user_metadata?.full_name || 'Agriculteur',
      role: sessionUser.user_metadata?.role || 'user',
      createdAt: sessionUser.created_at,

      // Ajouts pour satisfaire TypeScript :
      kycLevel: sessionUser.user_metadata?.kyc_level || 'Bronze',
      location: sessionUser.user_metadata?.location || 'Non définie',
      lastLogin: new Date().toISOString(),
      avatar: sessionUser.user_metadata?.avatar_url || ''
    });

    const checkSession = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session && session.user) {
          setUser(formatUser(session.user));
        }
      } catch (error) {
        console.error("Erreur récupération session:", error);
      } finally {
        setLoadingSession(false);
      }
    };

    checkSession();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (session && session.user) {
        setUser(formatUser(session.user));
      } else if (event === 'SIGNED_OUT') {
        // Deconnexion reelle -> vider l'utilisateur. Mais Supabase declenche aussi ce
        // listener au montage avec event="INITIAL_SESSION" et session=null des qu'aucun
        // compte n'est connecte - avant cette correction, ce cas ecrasait silencieusement
        // le demoUser initial (App.tsx:203) par null, laissant l'app dans un etat
        // incoherent (isDemoMode=true mais user=null) qui rendait ProfilePage.tsx
        // totalement blanc (if (!user) return null;) sans aucun message. On ne vide
        // donc plus l'utilisateur que sur une vraie deconnexion.
        setUser(null);
      }
      setLoadingSession(false);
    });

    const checkKey = async () => {
      if (typeof (window as any).aistudio?.hasSelectedApiKey === 'function') {
        const hasKey = await (window as any).aistudio.hasSelectedApiKey();
        if (hasKey) setDemoMode(false);
      }
    };
    checkKey();

    return () => subscription.unsubscribe();
  }, []);

  // --- THEME STATE & EFFECTS ---
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    return (localStorage.getItem('agriscan_theme') as 'light' | 'dark') || 'light';
  });

  useEffect(() => {
    const root = window.document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('agriscan_theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prev => prev === 'light' ? 'dark' : 'light');
  };

  const login = (userData: UserData) => { setUser(userData); };

  const logout = async () => {
    await supabase.auth.signOut();
    setUser(null);
  };

  const openKeySelector = async () => {
    if (typeof (window as any).aistudio?.openSelectKey === 'function') {
      try { await (window as any).aistudio.openSelectKey(); setDemoMode(false); } catch (e) { }
    }
  };

  if (loadingSession) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FDFCF8] dark:bg-gray-950 transition-colors duration-300">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-[#2D6A4F]"></div>
          <p className="text-[#1B4332] dark:text-white font-black text-xs uppercase tracking-widest">Chargement...</p>
        </div>
      </div>
    );
  }

  return (
    <AuthContext.Provider value={{ user, login, logout, isDemoMode, setDemoMode, openKeySelector, theme, toggleTheme }}>
      <HashRouter>
        <div className="min-h-screen flex flex-col bg-[#FDFCF8] dark:bg-gray-950 text-gray-900 dark:text-white transition-colors duration-300">
          <Header />
          <main className="flex-grow">
            <AnimatedRoutes />
          </main>
        </div>
      </HashRouter>
    </AuthContext.Provider>
  );
};

// --- ROUTE TRANSITION WRAPPER ---
const PageTransition: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <MotionDiv
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      transition={{ duration: 0.2, ease: "easeInOut" }}
      className="w-full h-full"
    >
      {children}
    </MotionDiv>
  );
};

// --- ANIMATED ROUTES WITH ANIMATE PRESENCE ---
const AnimatedRoutes: React.FC = () => {
  const location = useLocation();
  const { user } = useAuth();
  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        <Route path="/" element={<PageTransition><HomePage /></PageTransition>} />
        <Route path="/auth" element={<PageTransition><AuthPage /></PageTransition>} />
        <Route path="/reset-password" element={<PageTransition><ResetPasswordPage /></PageTransition>} />
        <Route path="/savoirs" element={<PageTransition><KnowledgePage /></PageTransition>} />
        <Route path="/analyse-sol" element={<PageTransition><SoilAnalysisPage /></PageTransition>} />
        <Route path="/analyse-sol-v2" element={<PageTransition><SoilAnalysisFlow /></PageTransition>} />
        <Route path="/profile" element={<PageTransition><ProfilePage /></PageTransition>} />
        <Route path="/meteo" element={<PageTransition><WeatherPage /></PageTransition>} />
        <Route path="/chat" element={<PageTransition><AIChatPage /></PageTransition>} />
        <Route path="/carte" element={<PageTransition><InteractiveMapPage /></PageTransition>} />
        {/* BLOC C (squelette savoirs endogènes) : pas encore de lien de menu, page
            atteignable directement par URL pour test — à ajouter à la nav quand la
            connexion Supabase sera confirmée stable. */}
        <Route path="/savoirs-form" element={<PageTransition><SavoirsFormPage /></PageTransition>} />
        {/* "/calculateur" retiré du routing : DensityCalculatorPage.tsx utilise une
            formule de semis et un référentiel de cultures différents de
            backend/app/agents/semis_agent.py (voir commentaire en tête de ce fichier
            agent) — afficherait un résultat divergent du vrai backend. Fichier
            conservé sur disque, non supprimé ; à rebrancher sur POST /api/itk plus
            tard si une UI dédiée est nécessaire. */}
        {/* Renommé depuis "/admis" : ce composant (AdminDashboardPage.tsx) est en réalité
            une page Academy/LMS ("pages/AcademyPage.tsx" mentionné dans un ancien
            commentaire n'existe pas dans ce dépôt), pas un vrai tableau de bord admin.
            Restriction role==='admin' retirée (2026-10-02, décision explicite de
            l'utilisateur) : la page héberge maintenant aussi les tutoriels des tests
            pédologiques manuels (LAB_STEPS, voir components/LabSteps.tsx), destinés à
            une lecture libre par n'importe quel utilisateur — le générateur de cours IA
            et le catalogue vidéo restent sur la même page, désormais accessibles aussi.
            Toujours aucun lien de menu (accessible par URL directe uniquement). */}
        <Route path="/formations" element={<PageTransition><AdminDashboardPage /></PageTransition>} />
      </Routes>
    </AnimatePresence>
  );
};

export default App;