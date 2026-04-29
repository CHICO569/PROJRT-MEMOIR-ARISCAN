
import React from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../App';
import { Clock, Smartphone, MapPin, Shield, LogOut, ChevronRight, User, ShieldCheck, Key, Database, Activity, Fingerprint } from 'lucide-react';
import BackButton from '../components/BackButton';

const ProfilePage: React.FC = () => {
  const { user, logout } = useAuth();

  if (!user) return null;

  const getKycColor = (level: string) => {
    switch(level) {
      case 'Gold': return 'text-yellow-600 bg-yellow-50 border-yellow-200';
      case 'Silver': return 'text-gray-600 bg-gray-50 border-gray-200';
      default: return 'text-orange-600 bg-orange-50 border-orange-200';
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-20 bg-[#FDFCF8] min-h-screen">
      <BackButton />
      
      <div className="flex flex-col lg:flex-row gap-12 mb-20 items-start">
        {/* Profile Identity Card */}
        <div className="w-full lg:w-96 flex flex-col items-center p-12 bg-white rounded-[60px] shadow-4xl border border-gray-100">
          <div className="relative mb-8">
            <div className="w-40 h-40 rounded-[50px] bg-gray-950 flex items-center justify-center text-white text-5xl font-black shadow-2xl relative z-10">
              {user.name.charAt(0)}
            </div>
            <div className="absolute -bottom-4 -right-4 bg-[#2D6A4F] p-4 rounded-3xl shadow-xl z-20 border-4 border-white">
              <ShieldCheck className="w-8 h-8 text-white" />
            </div>
          </div>
          
          <div className="text-center">
            <h1 className="text-4xl font-black text-gray-900 tracking-tighter uppercase mb-2 leading-none">{user.name}</h1>
            <p className="text-gray-400 font-bold mb-8 text-xs">{user.email}</p>
            
            <div className={`px-6 py-2 rounded-full text-[10px] font-black uppercase tracking-widest border ${getKycColor(user.kycLevel)} shadow-sm mb-12 inline-block`}>
              Certification : {user.kycLevel}
            </div>

            <div className="w-full space-y-3">
              <div className="flex items-center justify-between p-4 bg-gray-50 rounded-2xl border border-gray-100">
                <span className="text-[9px] font-black uppercase tracking-widest text-gray-400">Statut Compte</span>
                <span className="text-[9px] font-black uppercase tracking-widest text-[#2D6A4F]">Actif • Protégé</span>
              </div>
              <div className="flex items-center justify-between p-4 bg-gray-50 rounded-2xl border border-gray-100">
                <span className="text-[9px] font-black uppercase tracking-widest text-gray-400">ID Agriculteur</span>
                <span className="text-[9px] font-black uppercase tracking-widest text-gray-900">{user.id}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Security Dashboard */}
        <div className="flex-grow space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="bg-white p-10 rounded-[50px] shadow-sm border border-gray-100 flex flex-col justify-between group hover:bg-[#081c15] transition-all duration-500">
              <div className="flex justify-between items-start mb-12">
                <div className="bg-gray-50 p-6 rounded-3xl group-hover:bg-white/10 transition-colors">
                  <Fingerprint className="w-10 h-10 text-gray-900 group-hover:text-[#D4A373]" />
                </div>
                <div className="bg-green-100 text-green-700 px-4 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest group-hover:bg-green-600 group-hover:text-white">Opérationnel</div>
              </div>
              <div>
                <h3 className="font-black text-2xl uppercase tracking-tighter mb-2 group-hover:text-white">Clés Biométriques</h3>
                <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest leading-relaxed group-hover:text-white/40">Signature faciale enregistrée. Vos transactions sont protégées par détection de vivacité.</p>
              </div>
            </div>

            <div className="bg-white p-10 rounded-[50px] shadow-sm border border-gray-100 flex flex-col justify-between group hover:bg-[#7B4B2A] transition-all duration-500">
              <div className="flex justify-between items-start mb-12">
                <div className="bg-gray-50 p-6 rounded-3xl group-hover:bg-white/10 transition-colors">
                  <Database className="w-10 h-10 text-gray-900 group-hover:text-white" />
                </div>
                <div className="bg-blue-100 text-blue-700 px-4 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest group-hover:bg-white group-hover:text-[#7B4B2A]">Souverain</div>
              </div>
              <div>
                <h3 className="font-black text-2xl uppercase tracking-tighter mb-2 group-hover:text-white">Souveraineté des Données</h3>
                <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest leading-relaxed group-hover:text-white/40">Vos analyses de sols sont chiffrées sur des serveurs locaux. Zéro partage externe non autorisé.</p>
              </div>
            </div>
          </div>

          <div className="bg-white p-12 rounded-[60px] border border-gray-100 shadow-sm">
            <h2 className="text-3xl font-black text-gray-900 uppercase tracking-tighter mb-10 flex items-center gap-4">
              <Activity className="w-8 h-8 text-[#2D6A4F]" /> Registre d'Audit de Sécurité
            </h2>
            
            <div className="space-y-6">
              {user.loginHistory.map((login, idx) => (
                <div key={idx} className="flex items-center justify-between p-6 bg-gray-50 rounded-[30px] border border-gray-100 group hover:border-[#D4A373] transition-all">
                  <div className="flex items-center gap-6">
                    <div className="bg-white p-4 rounded-2xl shadow-sm text-[#2D6A4F]">
                      <Key className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="font-black text-gray-900 text-sm uppercase tracking-tight">{login.device}</h4>
                      <div className="flex items-center gap-3 text-[9px] font-bold text-gray-400 uppercase tracking-widest mt-1">
                        <span>{login.date}</span>
                        <span className="w-1.5 h-1.5 bg-gray-300 rounded-full" />
                        <span>IP Masquée • {login.location}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="text-[8px] font-black uppercase text-green-600 bg-green-50 px-3 py-1 rounded-full border border-green-100">Certifié</span>
                    <ChevronRight className="w-5 h-5 text-gray-300" />
                  </div>
                </div>
              ))}
            </div>
            
            <button 
              onClick={logout}
              className="mt-16 w-full flex items-center justify-center gap-4 text-red-500 font-black uppercase text-xs tracking-widest border-2 border-dashed border-red-100 p-8 rounded-[35px] hover:bg-red-50 hover:border-red-500 transition-all"
            >
              <LogOut className="w-6 h-6" /> Révoquer toutes les sessions actives
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProfilePage;
