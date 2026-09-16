
import React, { useState, useRef } from 'react';
import {
  User, Lock, Mail, ShieldCheck, CheckCircle, RefreshCw,
  Eye, EyeOff, Smartphone, Scan, ShieldAlert, Fingerprint, Sprout,
  HelpCircle, ArrowLeft
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../supabaseClient';
import emailjs from '@emailjs/browser';
import { getDeviceId } from '../utils/deviceFingerprint';

// --- CONFIGURATION EMAILJS (PARTIE À VÉRIFIER) ---
// --- CONFIGURATION EMAILJS CORRIGÉE ---
const EMAILJS_SERVICE_ID = "service_z8okin2";   // Ton nouveau Service ID
const EMAILJS_TEMPLATE_ID = "template_8xpkxwo"; // Ton Template ID
const EMAILJS_PUBLIC_KEY = "mNqgrWOCI2ShdsB7e"; // Ta clé (avec le 'e' minuscule à la fin)      

const AgriScanLogo = ({ className }: { className?: string }) => (
  <div className={`flex items-center justify-center bg-[#1B4332] rounded-full ${className}`}>
    <Sprout className="w-1/2 h-1/2 text-[#D4A373]" />
  </div>
);

const AuthPage: React.FC = () => {
  // Modes : 'login' (connexion), 'signup' (inscription), 'reset' (mot de passe oublié)
  const [authMode, setAuthMode] = useState<'login' | 'signup' | 'reset'>('login');

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [otpCode, setOtpCode] = useState('');
  const [generatedOtp, setGeneratedOtp] = useState('');
  const [isBioScanning, setIsBioScanning] = useState(false);
  const [bioError, setBioError] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [formData, setFormData] = useState({
    name: '',
    ine: '',
    email: '',
    password: '',
  });

  const navigate = useNavigate();

  // --- 1. GESTION DES INPUTS (MINUSCULE FORCÉE) ---
  const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    // Force minuscule pour éviter les erreurs de saisie
    setFormData({ ...formData, email: e.target.value.toLowerCase() });
  };

  // --- GESTION CAMERA ---
  const startBioCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        streamRef.current = stream;
      }
    } catch (err) {
      setBioError("Accès caméra refusé.");
    }
  };

  const stopBioCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
  };

  // --- ENVOI DE L'EMAIL (AVEC DEBUG CONSOLE) ---
  const sendRealEmail = async (code: string) => {
    setLoading(true);
    console.log("Envoi Email à :", formData.email);
    console.log("Service:", EMAILJS_SERVICE_ID, "| Template:", EMAILJS_TEMPLATE_ID);

    try {
      const result = await emailjs.send(
        EMAILJS_SERVICE_ID,
        EMAILJS_TEMPLATE_ID,
        {
          to_email: formData.email,
          to_name: formData.name || "Étudiant",
          otp_code: code
        },
        EMAILJS_PUBLIC_KEY
      );

      console.log("SUCCÈS EMAILJS :", result.text);
      setGeneratedOtp(code);
      setStep(2);

    } catch (error: any) {
      console.error("ERREUR EMAILJS :", error);

      // Message d'erreur utilisateur clair
      let msg = "Erreur d'envoi.";
      if (error.status === 400) {
        msg = "Erreur configuration (Vérifiez le Service ID dans le code).";
      } else if (error.status === 412) {
        msg = "Clé publique incorrecte.";
      } else {
        msg = "Vérifiez votre connexion internet.";
      }
      setAuthError(msg);
    } finally {
      setLoading(false);
    }
  };

  // --- LOGIQUE MOT DE PASSE OUBLIÉ ---
  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setAuthError(null);

    try {
      const redirectUrl = window.location.origin + '/#/reset-password';
      const { error } = await supabase.auth.resetPasswordForEmail(formData.email, {
        redirectTo: redirectUrl,
      });
      if (error) throw error;
      alert("Email de réinitialisation envoyé ! (Vérifiez vos spams)");
      setAuthMode('login');
    } catch (err: any) {
      setAuthError(err.message || "Erreur lors de la demande.");
    } finally {
      setLoading(false);
    }
  };

  // --- LOGIQUE PRINCIPALE ---
  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (authMode === 'reset') {
      handleResetPassword(e);
      return;
    }

    if (authMode === 'login') {
      setLoading(true);
      try {
        const { error } = await supabase.auth.signInWithPassword({
          email: formData.email,
          password: formData.password,
        });
        if (error) throw error;
        navigate('/');
      } catch (err: any) {
        setAuthError("Email ou mot de passe incorrect.");
      } finally {
        setLoading(false);
      }
    }
    else {
      // MODE INSCRIPTION
      if (step === 1) {
        if (formData.password.length < 6) {
          setAuthError("Le mot de passe doit faire 6 caractères min.");
          return;
        }
        // Génération code
        const code = Math.floor(100000 + Math.random() * 900000).toString();
        // Appel envoi
        await sendRealEmail(code);
      }
      else if (step === 2) {
        if (otpCode !== generatedOtp) {
          setAuthError("Code incorrect.");
          return;
        }
        setAuthError(null);
        setStep(3);
        startBioCamera();
      }
    }
  };

  // --- BIOMÉTRIE (SIMULÉE) ---
  const runBiometricScan = async () => {
    if (!videoRef.current || !canvasRef.current) return;
    setIsBioScanning(true);
    setBioError(null);

    setTimeout(async () => {
      try {
        stopBioCamera();
        const { error } = await supabase.auth.signUp({
          email: formData.email,
          password: formData.password,
          options: {
            data: {
              full_name: formData.name,
              ine: formData.ine,
              device_id: getDeviceId(),
              kyc_verified: true
            }
          }
        });
        if (error) throw error;
        navigate('/');
      } catch (e: any) {
        setBioError("Erreur création compte : " + e.message);
        stopBioCamera();
      } finally {
        setIsBioScanning(false);
      }
    }, 2000);
  };

  return (
    <div className="min-h-screen bg-[#FDFCF8] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 font-sans relative overflow-hidden">

      <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-[#2D6A4F] via-[#D4A373] to-[#2D6A4F] z-10" />
      <canvas ref={canvasRef} className="hidden" />

      {/* HEADER */}
      <div className="sm:mx-auto sm:w-full sm:max-w-md mb-8 text-center relative z-0">
        <div className="flex justify-center mb-6">
          <AgriScanLogo className="w-24 h-24 shadow-2xl" />
        </div>
        <h2 className="text-4xl font-black text-gray-900 tracking-tighter uppercase leading-none">
          {authMode === 'reset' ? 'Récupération' :
            step === 3 ? 'Check Biom.' :
              authMode === 'login' ? 'Connexion' : 'Inscription'}
        </h2>
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md relative z-0">
        <motion.div layout className="bg-white py-12 px-10 shadow-5xl rounded-[60px] border border-gray-100 relative overflow-hidden">

          {authError && (
            <div className="mb-6 bg-red-50 p-4 rounded-2xl flex items-center gap-3 text-red-600 border border-red-100">
              <ShieldAlert className="w-5 h-5 flex-shrink-0" />
              <p className="text-xs font-bold uppercase tracking-wide">{authError}</p>
            </div>
          )}

          {/* FORMULAIRE */}
          {step === 1 && (
            <form onSubmit={handleAuthSubmit} className="space-y-6">

              {authMode === 'signup' && (
                <>
                  <div className="relative group">
                    <User className="absolute left-6 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-300" />
                    <input required value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} className="block w-full pl-16 pr-6 py-6 rounded-[28px] bg-gray-50 border-2 border-transparent focus:border-[#2D6A4F] outline-none font-black uppercase text-[11px]" placeholder="NOM COMPLET" />
                  </div>
                  <div className="relative group">
                    <ShieldCheck className="absolute left-6 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-300" />
                    <input required value={formData.ine} onChange={e => setFormData({ ...formData, ine: e.target.value })} className="block w-full pl-16 pr-6 py-6 rounded-[28px] bg-gray-50 border-2 border-transparent focus:border-[#2D6A4F] outline-none font-black uppercase text-[11px]" placeholder="N° INE" />
                  </div>
                </>
              )}

              <div className="relative group">
                <Mail className="absolute left-6 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-300" />
                <input
                  required
                  type="email"
                  value={formData.email}
                  onChange={handleEmailChange}
                  className="block w-full pl-16 pr-6 py-6 rounded-[28px] bg-gray-50 border-2 border-transparent focus:border-[#2D6A4F] outline-none font-black text-[11px]"
                  style={{ textTransform: 'lowercase' }}
                  placeholder="email@exemple.com"
                />
              </div>

              {authMode !== 'reset' && (
                <div className="relative group">
                  <Lock className="absolute left-6 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-300" />
                  <input required type={showPassword ? "text" : "password"} value={formData.password} onChange={e => setFormData({ ...formData, password: e.target.value })} className="block w-full pl-16 pr-16 py-6 rounded-[28px] bg-gray-50 border-2 border-transparent focus:border-[#2D6A4F] outline-none font-black uppercase text-[11px]" placeholder="Mot de passe" />
                  <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-6 top-1/2 -translate-y-1/2 p-2">
                    {showPassword ? <EyeOff className="w-5 h-5 text-gray-400" /> : <Eye className="w-5 h-5 text-gray-400" />}
                  </button>
                </div>
              )}

              <button type="submit" disabled={loading} className="w-full py-6 rounded-[28px] shadow-4xl font-black text-white bg-gray-950 hover:bg-[#2D6A4F] transition-all flex items-center justify-center gap-4">
                {loading ? <RefreshCw className="w-6 h-6 animate-spin" /> : (
                  <>
                    {authMode === 'reset' ? <HelpCircle className="w-5 h-5 text-[#D4A373]" /> : <Fingerprint className="w-5 h-5 text-[#D4A373]" />}
                    <span>
                      {authMode === 'login' ? "SE CONNECTER" :
                        authMode === 'signup' ? "ENVOYER CODE" :
                          "RÉINITIALISER MDP"}
                    </span>
                  </>
                )}
              </button>

              <div className="flex flex-col items-center gap-3 mt-8">
                {authMode === 'login' && (
                  <button type="button" onClick={() => { setAuthMode('reset'); setAuthError(null); }} className="text-[10px] font-bold text-gray-400 hover:text-gray-600">
                    Mot de passe oublié ?
                  </button>
                )}
                {authMode !== 'reset' ? (
                  <button type="button" onClick={() => { setAuthMode(authMode === 'login' ? 'signup' : 'login'); setAuthError(null); }} className="text-[10px] font-black uppercase text-[#7B4B2A] border-b border-[#7B4B2A]/30 pb-1">
                    {authMode === 'login' ? "Créer un compte souverain" : "J'ai déjà un compte"}
                  </button>
                ) : (
                  <button type="button" onClick={() => { setAuthMode('login'); setAuthError(null); }} className="flex items-center gap-2 text-[10px] font-black uppercase text-gray-500">
                    <ArrowLeft className="w-3 h-3" /> Retour à la connexion
                  </button>
                )}
              </div>
            </form>
          )}

          {/* OTP */}
          {step === 2 && (
            <div className="space-y-8 text-center">
              <div className="w-24 h-24 bg-[#D4A373]/10 rounded-full flex items-center justify-center mx-auto mb-6">
                <Smartphone className="w-12 h-12 text-[#D4A373]" />
              </div>
              <div>
                <h3 className="font-black text-xl uppercase mb-2">Code envoyé !</h3>
                <p className="text-[10px] font-bold text-gray-400 uppercase px-8">
                  Consultez votre boîte mail {formData.email}.
                </p>
              </div>
              <input
                required
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                className="block w-full py-8 rounded-[35px] bg-gray-50 border-4 border-transparent focus:border-[#D4A373]/30 outline-none font-black text-5xl text-center tracking-[0.5em]"
                placeholder="• • • • • •"
                maxLength={6}
              />
              <button onClick={handleAuthSubmit} className="w-full py-6 rounded-[28px] font-black text-white bg-[#2D6A4F] flex items-center justify-center gap-3">
                <CheckCircle className="w-6 h-6" /> VALIDER LE CODE
              </button>
              <button onClick={() => setStep(1)} className="text-[9px] font-black uppercase tracking-widest text-gray-400">Modifier l'email</button>
            </div>
          )}

          {/* SCAN */}
          {step === 3 && (
            <div className="space-y-8 text-center">
              <div className="relative w-64 h-64 mx-auto rounded-[50px] overflow-hidden border-[6px] border-gray-50 shadow-4xl bg-black">
                <video ref={videoRef} className="w-full h-full object-cover scale-x-[-1]" autoPlay playsInline muted />
              </div>
              {bioError && <p className="text-red-600 text-xs font-bold">{bioError}</p>}
              <p className="text-[10px] text-gray-400 font-bold uppercase">Analyse biométrique en cours...</p>
              <button onClick={runBiometricScan} disabled={isBioScanning} className="w-full py-6 rounded-[28px] font-black text-white bg-gray-950 flex items-center justify-center gap-4">
                <Scan className="w-6 h-6" /> {isBioScanning ? "ANALYSE..." : "VÉRIFIER"}
              </button>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
};

export default AuthPage;