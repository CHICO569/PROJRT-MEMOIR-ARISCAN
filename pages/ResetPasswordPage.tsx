import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../supabaseClient';
import { Lock, RefreshCw, ArrowLeft } from 'lucide-react';

const ResetPasswordPage: React.FC = () => {
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [validLink, setValidLink] = useState(false);

  const navigate = useNavigate();

  useEffect(() => {
    const hash = window.location.hash || '';
    const queryString = hash.includes('?') ? hash.split('?')[1] : window.location.search.replace(/^\?/, '');
    const params = new URLSearchParams(queryString);
    const token = params.get('access_token') || params.get('token');

    if (!token) {
      setError('Lien de réinitialisation introuvable. Ouvrez le lien directement depuis votre email.');
      return;
    }

    const restoreSession = async () => {
      const { data, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) {
        setError('Impossible de récupérer la session depuis le lien. Le lien est peut-être expiré.');
        return;
      }
      if (!data?.session) {
        setError('Session introuvable. Vérifiez le lien de votre email.');
        return;
      }
      setValidLink(true);
    };

    restoreSession();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);

    if (newPassword.length < 6) {
      setError('Le mot de passe doit contenir au moins 6 caractères.');
      return;
    }

    setLoading(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
      if (updateError) throw updateError;
      setMessage('Votre mot de passe a bien été réinitialisé. Vous pouvez vous connecter.');
      setTimeout(() => navigate('/#/auth'), 2000);
    } catch (err: any) {
      setError(err.message || 'Erreur lors de la mise à jour du mot de passe.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FDFCF8] flex items-center justify-center px-4 py-12 font-sans">
      <div className="w-full max-w-md bg-white rounded-[60px] border border-gray-100 shadow-5xl p-10">
        <div className="mb-8 text-center">
          <h2 className="text-4xl font-black uppercase tracking-tighter text-[#1B4332]">Réinitialisation</h2>
          <p className="mt-3 text-[11px] uppercase text-gray-400 font-bold">Choisissez un nouveau mot de passe sécurisé.</p>
        </div>

        {error && (
          <div className="mb-6 bg-red-50 text-red-600 border border-red-100 rounded-2xl p-4 text-xs font-bold uppercase">
            {error}
          </div>
        )}

        {message && (
          <div className="mb-6 bg-green-50 text-green-700 border border-green-100 rounded-2xl p-4 text-xs font-bold uppercase">
            {message}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="relative group">
            <Lock className="absolute left-6 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-300" />
            <input
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="block w-full pl-16 pr-6 py-6 rounded-[28px] bg-gray-50 border-2 border-transparent focus:border-[#2D6A4F] outline-none font-black uppercase text-[11px]"
              placeholder="Nouveau mot de passe"
            />
          </div>

          <button
            type="submit"
            disabled={!validLink || loading}
            className="w-full py-6 rounded-[28px] font-black text-white bg-gray-950 hover:bg-[#2D6A4F] transition-all flex items-center justify-center gap-4 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {loading ? <RefreshCw className="w-6 h-6 animate-spin" /> : <span>VALIDER</span>}
          </button>
        </form>

        <button
          onClick={() => navigate('/#/auth')}
          className="mt-8 w-full py-4 rounded-[28px] border border-gray-100 text-[10px] font-black uppercase tracking-widest text-gray-500 hover:bg-gray-50"
        >
          <span className="inline-flex items-center gap-2 justify-center">
            <ArrowLeft className="w-4 h-4" /> Retour à la connexion
          </span>
        </button>
      </div>
    </div>
  );
};

export default ResetPasswordPage;
