import React, { useState } from 'react';
import { Sprout, AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import BackButton from '../components/BackButton';

// URL du backend FastAPI — même constante que SoilAnalysisFlow.tsx (pas encore de
// config env dédiée côté frontend, cf. commentaire équivalent là-bas).
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000';

interface SavoirForm {
  culture: string;
  zone_geo: string;
  saison: string;
  probleme: string;
  pratique: string;
  resultat: string;
}

const CHAMPS_VIDES: SavoirForm = { culture: '', zone_geo: '', saison: '', probleme: '', pratique: '', resultat: '' };

// Formulaire de collecte des savoirs endogènes (méthodologie section 10.1).
// BLOC C — prêt à brancher sur Supabase dès que la connexion DB sera confirmée
// stable : tant que ce n'est pas le cas, POST /api/savoirs répond 503 avec un
// message explicite ("DB non connectée : ...") plutôt que de planter silencieusement
// — cette page distingue cette erreur des autres pour que ce soit lisible ici aussi.
const SavoirsFormPage: React.FC = () => {
  const [form, setForm] = useState<SavoirForm>(CHAMPS_VIDES);
  const [statut, setStatut] = useState<'idle' | 'envoi' | 'succes' | 'erreur'>('idle');
  const [message, setMessage] = useState<string | null>(null);

  const champ = (name: keyof SavoirForm) => ({
    value: form[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm(prev => ({ ...prev, [name]: e.target.value })),
  });

  const soumettre = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatut('envoi');
    setMessage(null);
    try {
      const response = await fetch(`${API_BASE_URL}/api/savoirs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await response.json().catch(() => ({}));

      if (response.status === 503) {
        // Cas explicitement attendu tant que Supabase n'est pas confirmé stable —
        // message clair distinct d'une vraie erreur de formulaire.
        setStatut('erreur');
        setMessage(data.detail || 'DB non connectée.');
        return;
      }
      if (!response.ok) {
        setStatut('erreur');
        setMessage(data.detail || `Échec de l'envoi (HTTP ${response.status})`);
        return;
      }

      setStatut('succes');
      setForm(CHAMPS_VIDES);
    } catch (err: any) {
      setStatut('erreur');
      setMessage(
        err?.message?.includes('fetch')
          ? 'Impossible de contacter le serveur AgriScan+ (backend non lancé ?).'
          : err?.message || 'Erreur inattendue.'
      );
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-6 py-16 min-h-screen bg-[#FDFCF8]">
      <BackButton />
      <div className="flex items-center gap-3 mb-10 mt-6">
        <div className="w-10 h-10 bg-[#F0F4F2] rounded-xl flex items-center justify-center text-[#2D6A4F]">
          <Sprout className="w-5 h-5" />
        </div>
        <div>
          <h1 className="font-black uppercase text-xl text-[#1B4332]">Partager un savoir</h1>
          <p className="text-[9px] font-black uppercase tracking-widest text-gray-400">Savoirs endogènes — bassin arachidier</p>
        </div>
      </div>

      <form onSubmit={soumettre} className="bg-white rounded-[35px] border border-gray-100 shadow-sm p-8 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-1">
            <label className="text-[8px] font-black text-gray-400 uppercase">Culture</label>
            <input {...champ('culture')} placeholder="Ex : Arachide" className="w-full bg-[#FDFCF8] border border-gray-100 focus:border-[#D4A373] rounded-xl px-4 py-3 outline-none text-xs font-black text-[#1B4332]" />
          </div>
          <div className="space-y-1">
            <label className="text-[8px] font-black text-gray-400 uppercase">Zone géographique</label>
            <input {...champ('zone_geo')} placeholder="Ex : Kaolack" className="w-full bg-[#FDFCF8] border border-gray-100 focus:border-[#D4A373] rounded-xl px-4 py-3 outline-none text-xs font-black text-[#1B4332]" />
          </div>
          <div className="space-y-1">
            <label className="text-[8px] font-black text-gray-400 uppercase">Saison</label>
            <input {...champ('saison')} placeholder="Ex : Hivernage" className="w-full bg-[#FDFCF8] border border-gray-100 focus:border-[#D4A373] rounded-xl px-4 py-3 outline-none text-xs font-black text-[#1B4332]" />
          </div>
          <div className="space-y-1">
            <label className="text-[8px] font-black text-gray-400 uppercase">Problème rencontré</label>
            <input {...champ('probleme')} placeholder="Ex : Sol sec, levée difficile" className="w-full bg-[#FDFCF8] border border-gray-100 focus:border-[#D4A373] rounded-xl px-4 py-3 outline-none text-xs font-black text-[#1B4332]" />
          </div>
        </div>
        <div className="space-y-1">
          <label className="text-[8px] font-black text-gray-400 uppercase">Pratique utilisée</label>
          <textarea {...champ('pratique')} rows={3} placeholder="Décrivez la pratique traditionnelle utilisée..." className="w-full bg-[#FDFCF8] border border-gray-100 focus:border-[#D4A373] rounded-xl px-4 py-3 outline-none text-xs font-semibold text-[#1B4332] resize-none" />
        </div>
        <div className="space-y-1">
          <label className="text-[8px] font-black text-gray-400 uppercase">Résultat observé</label>
          <textarea {...champ('resultat')} rows={2} placeholder="Qu'avez-vous observé ?" className="w-full bg-[#FDFCF8] border border-gray-100 focus:border-[#D4A373] rounded-xl px-4 py-3 outline-none text-xs font-semibold text-[#1B4332] resize-none" />
        </div>

        {statut === 'erreur' && (
          <div className="flex items-start gap-2 bg-red-50 border border-red-100 text-red-700 rounded-xl p-4 text-xs font-bold">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{message}</span>
          </div>
        )}
        {statut === 'succes' && (
          <div className="flex items-start gap-2 bg-[#F0F4F2] border border-[#2D6A4F]/10 text-[#2D6A4F] rounded-xl p-4 text-xs font-bold">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>Savoir enregistré. Merci pour votre contribution !</span>
          </div>
        )}

        <button
          type="submit"
          disabled={statut === 'envoi'}
          className="w-full bg-[#1B4332] text-white py-4 rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-[#2D6A4F] transition-all shadow-md flex items-center justify-center gap-2 disabled:opacity-50"
        >
          {statut === 'envoi' ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
          Envoyer
        </button>
      </form>
    </div>
  );
};

export default SavoirsFormPage;
