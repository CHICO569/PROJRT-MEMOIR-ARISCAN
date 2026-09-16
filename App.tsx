import 'leaflet/dist/leaflet.css';
import React, { useState, useEffect, createContext, useContext } from 'react';
import * as ReactRouterDOM from 'react-router-dom';
import {
  Menu, X, Home, Map as MapIcon,
  ShoppingBag, BookOpen, User as UserIcon,
  LogOut, Scan, Key, Lightbulb
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { supabase } from './supabaseClient';

// Types
import { RegisteredUser } from './types';

// Pages
import HomePage from './pages/HomePage';
import SoilAnalysisPage from './pages/SoilAnalysisPage';
import MarketplacePage from './pages/MarketplacePage';
import AuthPage from './pages/AuthPage';
import ProfilePage from './pages/ProfilePage';
import WeatherPage from './pages/WeatherPage';
import PestDetectionPage from './pages/PestDetectionPage';
import AdminDashboardPage from './pages/AdminDashboardPage';
import AIChatPage from './pages/AIChatPage';
import AcademyPage from './pages/AcademyPage';
import KnowledgePage from './pages/KnowledgePage';
import InteractiveMapPage from './pages/InteractiveMapPage';
import AttendancePage from './pages/AttendancePage';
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

interface UserData extends RegisteredUser { verifiedAt?: string; loginHistory?: any[]; }

interface AuthContextType {
  user: UserData | null;
  login: (userData: UserData) => void;
  logout: () => void;
  isDemoMode: boolean;
  setDemoMode: (val: boolean) => void;
  openKeySelector: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  login: () => { },
  logout: () => { },
  isDemoMode: true,
  setDemoMode: () => { },
  openKeySelector: async () => { }
});

export const useAuth = () => useContext(AuthContext);

const NAV_LINKS = [
  { name: 'Accueil', path: '/', icon: Home },
  { name: 'Pointage', path: '/attendance', icon: Scan },
  { name: 'Ravageurs', path: '/vision', icon: Scan },
  { name: 'Savoirs', path: '/savoirs', icon: Lightbulb },
  { name: 'Marché', path: '/marketplace', icon: ShoppingBag },
  { name: 'Académie', path: '/academie', icon: BookOpen },
  { name: 'Carte', path: '/carte', icon: MapIcon },
];

// --- HEADER ---
const Header: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const { user, logout, openKeySelector, isDemoMode } = useAuth();
  const location = useLocation();

  return (
    <header className="sticky top-0 z-[100] bg-white/80 backdrop-blur-xl border-b border-gray-100">
      <div className="max-w-[1800px] mx-auto px-8 h-24 flex items-center justify-between gap-8">
        <div className="flex items-center gap-6 shrink-0">
          <Link to="/" className="flex items-center space-x-2 group">
            <span className="text-4xl font-black text-[#1B4332] leading-none tracking-tighter uppercase">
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
                className={`px-5 py-2.5 rounded-full text-[10px] font-black uppercase tracking-widest transition-all ${location.pathname === link.path ? 'bg-gray-100 text-[#1B4332]' : 'text-gray-400 hover:text-gray-600'}`}
              >
                {link.name}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex items-center space-x-3 shrink-0">
          <button
            onClick={openKeySelector}
            title={isDemoMode ? "Mode Démo Gratuit" : "Mode Réel Actif"}
            className={`p-3 rounded-2xl transition-all border relative group ${isDemoMode ? 'bg-orange-50 text-orange-500 border-orange-100' : 'bg-green-50 text-green-600 border-green-100'}`}
          >
            <Key className="w-5 h-5" />
            <div className={`absolute top-2 right-2 w-2 h-2 rounded-full border border-white ${isDemoMode ? 'bg-orange-400' : 'bg-green-500 animate-pulse'}`} />
          </button>

          {user ? (
            <div className="flex items-center gap-3">
              <Link to="/profile" className="w-11 h-11 rounded-2xl bg-gray-900 text-white flex items-center justify-center font-black text-sm shadow-md hover:scale-105 transition-all">
                {user.name ? user.name.charAt(0).toUpperCase() : 'U'}
              </Link>
              <button onClick={logout} className="p-2.5 text-gray-300 hover:text-red-500 transition-all">
                <LogOut className="w-5 h-5" />
              </button>
            </div>
          ) : (
            <Link to="/auth" className="bg-[#1B4332] text-white px-8 py-3.5 rounded-2xl text-[10px] font-black uppercase tracking-widest shadow-xl hover:bg-[#2D6A4F] transition-all">
              Connexion
            </Link>
          )}

          <button onClick={() => setIsOpen(!isOpen)} className="lg:hidden p-3 bg-gray-50 rounded-2xl text-gray-500">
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
            className="lg:hidden absolute top-24 left-0 w-full bg-white border-b border-gray-100 shadow-2xl p-8 z-[99]"
          >
            <div className="grid grid-cols-2 gap-4">
              {NAV_LINKS.map((link) => (
                <Link
                  key={link.path}
                  to={link.path}
                  onClick={() => setIsOpen(false)}
                  className={`flex items-center space-x-3 p-5 rounded-3xl font-black uppercase text-[10px] tracking-widest ${location.pathname === link.path ? 'bg-[#1B4332] text-white shadow-lg' : 'bg-gray-50 text-gray-500'}`}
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
  const [user, setUser] = useState<UserData | null>(null);
  const [isDemoMode, setDemoMode] = useState(true);
  const [loadingSession, setLoadingSession] = useState(true);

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

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session && session.user) {
        setUser(formatUser(session.user));
      } else {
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
      <div className="min-h-screen flex items-center justify-center bg-[#FDFCF8]">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-[#2D6A4F]"></div>
          <p className="text-[#1B4332] font-black text-xs uppercase tracking-widest">Chargement...</p>
        </div>
      </div>
    );
  }

  return (
    <AuthContext.Provider value={{ user, login, logout, isDemoMode, setDemoMode, openKeySelector }}>
      <HashRouter>
        <div className="min-h-screen flex flex-col bg-[#FDFCF8]">
          <Header />
          <main className="flex-grow">
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/auth" element={!user ? <AuthPage /> : <Navigate to="/" replace />} />

              <Route path="/savoirs" element={user ? <KnowledgePage /> : <Navigate to="/auth" />} />
              <Route path="/analyse-sol" element={user ? <SoilAnalysisPage /> : <Navigate to="/auth" />} />
              <Route path="/marketplace" element={user ? <MarketplacePage /> : <Navigate to="/auth" />} />
              <Route path="/vision" element={user ? <PestDetectionPage /> : <Navigate to="/auth" />} />
              <Route path="/profile" element={user ? <ProfilePage /> : <Navigate to="/auth" />} />
              <Route path="/meteo" element={user ? <WeatherPage /> : <Navigate to="/auth" />} />
              <Route path="/academie" element={user ? <AcademyPage /> : <Navigate to="/auth" />} />
              <Route path="/chat" element={user ? <AIChatPage /> : <Navigate to="/auth" />} />
              <Route path="/carte" element={user ? <InteractiveMapPage /> : <Navigate to="/auth" />} />
              <Route path="/attendance" element={user ? <AttendancePage /> : <Navigate to="/auth" />} />
              {/* "/calculateur" retire du routing : DensityCalculatorPage.tsx utilise une
                  formule de semis et un referentiel de cultures differents de
                  backend/app/agents/semis_agent.py (voir commentaire en tete de ce fichier
                  agent) -- afficherait un resultat divergent du vrai backend. Fichier
                  conserve sur disque, non supprime ; a rebrancher sur POST /api/itk plus
                  tard si une UI dediee est necessaire. */}

              {/* BLOC C (squelette savoirs endogenes) : pas encore de lien de menu, page
                  atteignable directement par URL pour test. */}
              <Route path="/savoirs-form" element={<SavoirsFormPage />} />
              <Route path="/formations" element={user?.role === 'admin' ? <AdminDashboardPage /> : <Navigate to="/" />} />
            </Routes>
          </main>
        </div>
      </HashRouter>
    </AuthContext.Provider>
  );
};

export default App;