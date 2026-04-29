
import React, { useState, useRef, useEffect } from 'react';
import { GoogleGenAI } from '@google/genai';
import { Mic, MicOff, X, Sparkles, Loader2, Languages, Volume2, ShieldCheck, Zap, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../App';
import { AGRIBOT_DB } from '../pages/AIChatPage';

const MotionDiv = motion.div as any;

// Compatibilité API Web Speech
const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

interface VoiceAssistantProps {
  isOpen: boolean;
  onClose: () => void;
}

const VoiceAssistant: React.FC<VoiceAssistantProps> = ({ isOpen, onClose }) => {
  const { user } = useAuth();
  const [isActive, setIsActive] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [selectedLanguage, setSelectedLanguage] = useState<'fr' | 'wo'>('fr');
  const [lastTranscript, setLastTranscript] = useState("");
  
  const recognitionRef = useRef<any>(null);
  const synthRef = useRef<SpeechSynthesis>(window.speechSynthesis);

  // LOGIQUE DE RÉPONSE LOCALE SMART
  const getSmartResponse = async (text: string) => {
    const msg = text.toLowerCase();
    const db = AGRIBOT_DB[selectedLanguage];
    
    // Recherche de mots-clés dans la DB locale
    const keywords = Object.keys(db);
    const foundKey = keywords.find(key => msg.includes(key.replace('_', ' ')));
    
    if (foundKey) return db[foundKey];

    // Fallback IA si pas trouvé localement
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY || "" });
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: `En tant qu'expert AgriBot, réponds brièvement à cette question vocale en ${selectedLanguage === 'fr' ? 'français' : 'wolof'} : "${text}".`,
      });
      return response.text || (selectedLanguage === 'wo' ? "Dama jàmmono, laaj ko beneen yoon." : "Je n'ai pas compris, reposez votre question.");
    } catch (e) {
      return selectedLanguage === 'wo' ? "Jàfe-jàfe internet am na." : "Erreur de connexion.";
    }
  };

  const speak = (text: string) => {
    // Nettoyer le texte des emojis pour la synthèse vocale
    const cleanText = text.replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '');
    
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = selectedLanguage === 'fr' ? 'fr-FR' : 'fr-FR'; // Le wolof n'est pas nativement supporté par bcp de navigateurs, on garde fr pour la voix si besoin
    
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    
    synthRef.current.cancel();
    synthRef.current.speak(utterance);
  };

  const startListening = () => {
    if (!SpeechRecognition) {
      alert("Votre navigateur ne supporte pas la reconnaissance vocale.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognitionRef.current = recognition;
    recognition.lang = selectedLanguage === 'fr' ? 'fr-FR' : 'fr-FR';
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onstart = () => {
      setIsActive(true);
      setLastTranscript("");
    };

    recognition.onresult = async (event: any) => {
      const transcript = event.results[0][0].transcript;
      setLastTranscript(transcript);
      setIsActive(false);
      setIsProcessing(true);

      const response = await getSmartResponse(transcript);
      speak(response);
      setIsProcessing(false);
    };

    recognition.onerror = (event: any) => {
      console.error(event.error);
      stopListening();
    };

    recognition.onend = () => setIsActive(false);
    recognition.start();
  };

  const stopListening = () => {
    recognitionRef.current?.stop();
    synthRef.current.cancel();
    setIsActive(false);
    setIsSpeaking(false);
    setIsProcessing(false);
  };

  useEffect(() => {
    return () => stopListening();
  }, []);

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[2000] flex items-center justify-center p-4">
          <MotionDiv 
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={onClose} className="absolute inset-0 bg-black/90 backdrop-blur-3xl" 
          />
          <MotionDiv 
            initial={{ scale: 0.9, y: 40, opacity: 0 }} 
            animate={{ scale: 1, y: 0, opacity: 1 }} 
            exit={{ scale: 0.9, y: 40, opacity: 0 }}
            className="relative bg-white w-full max-w-lg rounded-[60px] p-12 text-center overflow-hidden shadow-4xl"
          >
            <button onClick={onClose} className="absolute top-8 right-8 p-4 bg-gray-50 rounded-full hover:bg-gray-100 transition-all group">
              <X className="w-6 h-6 text-gray-400 group-hover:rotate-90 transition-transform" />
            </button>

            <div className="mb-10">
              <div className="w-24 h-24 bg-[#D4A373]/15 rounded-[40px] flex items-center justify-center mx-auto mb-8 relative group">
                <Sparkles className="w-12 h-12 text-[#7B4B2A] relative z-10" />
                <div className="absolute inset-0 bg-[#D4A373]/20 rounded-[40px] blur-xl opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
              <h2 className="text-3xl font-black uppercase tracking-tighter">AgriBot Vocal</h2>
              <p className="text-[10px] font-black uppercase tracking-[0.4em] text-[#2D6A4F] mt-2">Mode Web Speech Natif</p>
            </div>

            <div className="mb-12 space-y-8">
              <div className="flex justify-center gap-4">
                <button 
                  onClick={() => setSelectedLanguage('fr')}
                  className={`flex-1 py-5 rounded-[28px] font-black text-xs uppercase tracking-widest transition-all ${selectedLanguage === 'fr' ? 'bg-[#2D6A4F] text-white shadow-xl scale-105' : 'bg-gray-50 text-gray-400 border border-gray-100'}`}
                >
                  Français
                </button>
                <button 
                  onClick={() => setSelectedLanguage('wo')}
                  className={`flex-1 py-5 rounded-[28px] font-black text-xs uppercase tracking-widest transition-all ${selectedLanguage === 'wo' ? 'bg-[#2D6A4F] text-white shadow-xl scale-105' : 'bg-gray-50 text-gray-400 border border-gray-100'}`}
                >
                  Wolof
                </button>
              </div>
            </div>

            <div className="relative h-64 flex items-center justify-center mb-10">
              {(isActive || isSpeaking) && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  {[...Array(3)].map((_, i) => (
                    <MotionDiv
                      key={i}
                      animate={{ 
                        scale: isSpeaking ? [1, 1.8, 1] : [1, 1.3, 1],
                        opacity: isSpeaking ? [0.4, 0, 0.4] : [0.15, 0, 0.15] 
                      }}
                      transition={{ duration: 1.8, repeat: Infinity, delay: i * 0.4 }}
                      className={`absolute w-48 h-48 border-4 ${isActive ? 'border-orange-500' : 'border-[#2D6A4F]'} rounded-full`}
                    />
                  ))}
                </div>
              )}
              
              <button 
                onClick={isActive ? stopListening : startListening}
                disabled={isProcessing}
                className={`relative z-10 w-40 h-40 rounded-full flex flex-col items-center justify-center shadow-4xl transition-all transform active:scale-95 disabled:opacity-50 ${isActive ? 'bg-orange-500' : 'bg-[#2D6A4F]'}`}
              >
                {isProcessing ? (
                  <Loader2 className="w-12 h-12 text-white animate-spin" />
                ) : isActive ? (
                  <>
                    <MicOff className="w-10 h-10 text-white mb-2" />
                    <span className="text-[9px] font-black uppercase text-white tracking-widest">Écoute...</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-10 h-10 text-white mb-2" />
                    <span className="text-[9px] font-black uppercase text-white tracking-widest">Parler</span>
                  </>
                )}
              </button>
            </div>

            <div className="space-y-4">
              <div className="h-12 flex items-center justify-center px-8">
                <AnimatePresence mode="wait">
                  <MotionDiv 
                    key={isActive ? 'listen' : isProcessing ? 'proc' : isSpeaking ? 'speak' : 'idle'}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="flex flex-col items-center gap-2"
                  >
                    {isActive && <span className="text-orange-500 font-black uppercase text-[10px] tracking-widest animate-pulse">AgriBot vous écoute...</span>}
                    {isProcessing && <span className="text-[#D4A373] font-black uppercase text-[10px] tracking-widest">Analyse en cours...</span>}
                    {isSpeaking && <span className="text-[#2D6A4F] font-black uppercase text-[10px] tracking-widest">AgriBot répond...</span>}
                    {!isActive && !isProcessing && !isSpeaking && (
                      <span className="text-gray-400 font-black uppercase text-[10px] tracking-[0.2em]">Cliquez sur le micro pour poser une question</span>
                    )}
                  </MotionDiv>
                </AnimatePresence>
              </div>
              {lastTranscript && (
                <p className="text-xs font-bold text-gray-300 italic truncate max-w-xs mx-auto">"{lastTranscript}"</p>
              )}
            </div>
          </MotionDiv>
        </div>
      )}
    </AnimatePresence>
  );
};

export default VoiceAssistant;
