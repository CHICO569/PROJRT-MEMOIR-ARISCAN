import React, { createContext, useContext, useState, useEffect } from 'react';

// --- TYPES ---
export interface RegisteredUser {
  email: string;
  name: string;
  phone: string;
  role: 'admin' | 'user';
  region: string;
  speculation: string;
  password?: string;
  lastLogin?: string;
}

interface UserData extends RegisteredUser { 
  verifiedAt?: string; 
  loginHistory?: any[]; 
}

interface AuthContextType { 
  user: UserData | null; 
  login: (userData: UserData) => void; 
  logout: () => void;
  isDemoMode: boolean;
  setDemoMode: (val: boolean) => void;
  openKeySelector: () => Promise<void>;
}

// --- DATABASE SIMULÉE ---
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
  getActiveSessionCount: () => {
    const users = UserDB.getUsers();
    const now = new Date().getTime();
    const activeThreshold = 24 * 60 * 60 * 1000;
    return users.filter(u => (now - new Date(u.lastLogin || 0).getTime()) < activeThreshold).length + 1;
  }
};

// --- CONTEXTE ---
const AuthContext = createContext<AuthContextType>({ 
  user: null, 
  login: () => {}, 
  logout: () => {},
  isDemoMode: true,
  setDemoMode: () => {},
  openKeySelector: async () => {}
});

export const useAuth = () => useContext(AuthContext);

// --- PROVIDER ---
export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserData | null>(null);
  const [isDemoMode, setDemoMode] = useState(true);

  useEffect(() => {
    const saved = localStorage.getItem('agriscan_session_v2');
    if (saved) setUser(JSON.parse(saved));
    
    const checkKey = async () => {
      if (typeof (window as any).aistudio?.hasSelectedApiKey === 'function') {
        const hasKey = await (window as any).aistudio.hasSelectedApiKey();
        if (hasKey) setDemoMode(false);
      }
    };
    checkKey();
  }, []);

  const login = (userData: UserData) => { 
    setUser(userData); 
    localStorage.setItem('agriscan_session_v2', JSON.stringify(userData)); 
    const users = UserDB.getUsers();
    const updatedUsers = users.map(u => u.email.toLowerCase().trim() === userData.email.toLowerCase().trim() ? { ...u, lastLogin: new Date().toISOString() } : u);
    localStorage.setItem('agriscan_registry_v2', JSON.stringify(updatedUsers));
  };
  
  const logout = () => { 
    setUser(null); 
    localStorage.removeItem('agriscan_session_v2'); 
  };

  const openKeySelector = async () => {
    if (typeof (window as any).aistudio?.openSelectKey === 'function') {
      try {
        await (window as any).aistudio.openSelectKey();
        setDemoMode(false);
      } catch (e) {
        console.error("Erreur de sélection de clé:", e);
      }
    }
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, isDemoMode, setDemoMode, openKeySelector }}>
      {children}
    </AuthContext.Provider>
  );
};