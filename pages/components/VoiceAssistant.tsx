import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  Mic, Square, Sprout, StopCircle, Volume2, BookOpen, 
  Trash2, Sun, Moon, ExternalLink, RefreshCw, AlertTriangle 
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

// --- UTILITAIRES ---

// Fusion de classes Tailwind
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Normalisation de texte (enlève accents, minuscules, enlève le 's' final)
const normalizeText = (text: string) => {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // Enlève accents
    .toLowerCase()
    .trim()
    .replace(/s$/, ""); // Enlève le 's' du pluriel simple
};

// --- 1. BASE DE DONNÉES ITK ENRICHIE ---

interface CropData {
  id: string;
  title: string;
  synonyms: string[]; // Nouveauté : Liste de synonymes
  audioSummary: string;
  fullDetails: string;
  sourceUrl?: string; // Nouveauté : Lien externe
}

const ITK_DB: Record<string, CropData> = {
  "oignon": {
    id: "oignon",
    title: "CULTURE DE L'OIGNON (Violet de Galmi)",
    synonyms: ["oignons", "yapp", "soble"],
    audioSummary: "L'oignon se sème en pépinière d'octobre à décembre. Apportez 20 tonnes de fumier et de l'engrais 10-10-20. Attention aux Thrips.",
    fullDetails: `VARIÉTÉS: Violet de Galmi, Noflaye, Orient F1.
SEMIS: Pépinière (4-6 kg/ha) Oct-Déc.
REPIQUAGE: 45-50 jours après semis. 20x10 cm.
FERTILISATION:
- Fond: 20T/ha fumier + 250kg 10-10-20.
- Couverture: 250kg 10-10-20 aux 20e, 40e et 60e jours.
IRRIGATION: Arrêter quand 30% des feuilles sont couchées.`,
    sourceUrl: "https://www.anacim.sn/"
  },
  "tomate": {
    id: "tomate",
    title: "CULTURE DE LA TOMATE",
    synonyms: ["tomates", "tamaate"],
    audioSummary: "La tomate craint la chaleur humide. Ses ennemis sont la mouche blanche et la mineuse Tuta Absoluta. Fertilisez régulièrement.",
    fullDetails: `VARIÉTÉS: Mongal, Nadira (Résistant TYLCV), Xina.
SEMIS: Pépinière (200-400g/ha). Repiquage à 25-30 jours.
DENSITÉ: 27 000 plants/ha (0.5m x 0.5m).
FERTILISATION: 20-30T/ha fumier + 200kg 10-10-20.
ENNEMIS: Tuta Absoluta, Nématodes.`,
    sourceUrl: "https://reca-niger.org/Fiche-technique-Tomate"
  },
  "jaxatu": {
    id: "jaxatu",
    title: "CULTURE DU JAXATU (Aubergine amère)",
    synonyms: ["aubergine amere", "diakhatou", "gnakhatou", "jakatu"],
    audioSummary: "Le Jaxatu se récolte 3 mois après semis. Attention aux araignées rouges en saison sèche.",
    fullDetails: `VARIÉTÉS: Soxna, Keur Mbir Ndaw, L-10.
CYCLE: Récolte 75 à 90 jours après semis.
FERTILISATION: 400kg/ha de 10-10-20.
ENNEMIS: Acariens (Araignées rouges) - Traiter avec Abamectine.`,
  },
  "bissap": {
    id: "bissap",
    title: "CULTURE DU BISSAP (Oseille)",
    synonyms: ["oseille", "hibiscus", "bisap"],
    audioSummary: "Semez le Bissap en hivernage (Juin-Juillet). Écartez bien les plants d'un mètre pour avoir de gros calices.",
    fullDetails: `VARIÉTÉS: Vimto (rouge foncé), Koor (rouge clair).
SEMIS: Direct en poquet.
DENSITÉ: 1m x 1m pour les calices.
FERTILISATION: 10T fumier + 150kg 10-10-20.
RÉCOLTE: 35-45 jours après floraison.`,
  },
  // Tu peux ajouter tes autres cultures ici...
};

// --- 2. HOOKS PERSONNALISÉS (Architecture propre) ---

// Hook pour la synthèse vocale (TTS)
const useSpeechSynthesis = () => {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  useEffect(() => {
    const loadVoices = () => {
      const available = window.speechSynthesis.getVoices();
      setVoices(available);
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
  }, []);

  const speak = (text: string) => {
    if (!('speechSynthesis' in window)) return;
    
    window.speechSynthesis.cancel(); // Stop précédent
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'fr-FR';
    
    // Essayer de trouver une voix française naturelle (Google ou Microsoft)
    const frenchVoice = voices.find(v => v.lang.startsWith('fr') && v.name.includes('Google')) 
                     || voices.find(v => v.lang.startsWith('fr'));
    if (frenchVoice) utterance.voice = frenchVoice;

    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    
    window.speechSynthesis.speak(utterance);
  };

  const stop = () => {
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
  };

  return { isSpeaking, speak, stop };
};

// Hook pour la reconnaissance vocale (STT)
const useSpeechRecognition = (onResult: (text: string) => void) => {
  const [isListening, setIsListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = false;
      recognitionRef.current.lang = 'fr-FR';
      recognitionRef.current.interimResults = false;

      recognitionRef.current.onstart = () => {
        setIsListening(true);
        setError(null);
        // Timeout de sécurité : si pas de son pendant 8s, on coupe
        timeoutRef.current = setTimeout(() => {
            if(recognitionRef.current) recognitionRef.current.stop();
        }, 8000);
      };

      recognitionRef.current.onresult = (event: any) => {
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        const transcript = event.results[0][0].transcript;
        onResult(transcript);
      };

      recognitionRef.current.onerror = (event: any) => {
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        setIsListening(false);
        if (event.error === 'not-allowed') {
            setError("Micro bloqué. Vérifiez les permissions.");
        } else if (event.error !== 'no-speech') {
            setError("Erreur de reconnaissance.");
        }
      };

      recognitionRef.current.onend = () => {
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        setIsListening(false);
      };
    } else {
      setError("Navigateur non supporté (Utilisez Chrome/Edge/Brave).");
    }
  }, [onResult]);

  const startListening = () => {
    setError(null);
    recognitionRef.current?.start();
  };

  const stopListening = () => {
    recognitionRef.current?.stop();
  };

  return { isListening, error, startListening, stopListening };
};

// --- 3. COMPOSANTS UI DÉCOUPÉS ---

// Composant : Header
const Header = ({ darkMode, setDarkMode, clearHistory }: any) => (
  <div className={cn("p-4 flex items-center justify-between shadow-lg z-10 transition-colors duration-300", 
      darkMode ? "bg-[#0B2519]" : "bg-[#1B4332]")}>
    <div className="flex items-center gap-3">
      <div className="bg-white/10 p-2 rounded-xl backdrop-blur-sm">
         <Sprout className="w-6 h-6 text-white" />
      </div>
      <div>
          <h1 className="text-lg font-bold text-white tracking-wide">AgriBot <span className="text-green-300">V2</span></h1>
          <p className="text-green-200/80 text-[10px] uppercase font-semibold">Expert ITK Sénégal</p>
      </div>
    </div>
    <div className="flex gap-2">
        <button onClick={() => setDarkMode(!darkMode)} className="p-2 bg-white/10 rounded-full text-white hover:bg-white/20 transition">
            {darkMode ? <Sun size={18}/> : <Moon size={18}/>}
        </button>
        <button onClick={clearHistory} className="p-2 bg-red-500/20 rounded-full text-red-200 hover:bg-red-500 hover:text-white transition" aria-label="Effacer historique">
            <Trash2 size={18}/>
        </button>
    </div>
  </div>
);

// Composant : Carte ITK (Fiche technique)
const CropCard = ({ data, speak, isSpeaking, darkMode }: { data: CropData, speak: any, isSpeaking: boolean, darkMode: boolean }) => (
    <motion.div 
        initial={{ opacity: 0, y: 10, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        className={cn("border-l-4 rounded-r-xl shadow-lg w-full overflow-hidden transition-colors",
            darkMode ? "bg-gray-800 border-green-500" : "bg-white border-[#2D6A4F]"
        )}
    >
        {/* Titre */}
        <div className={cn("p-3 border-b flex items-center justify-between", 
            darkMode ? "bg-gray-700 border-gray-600" : "bg-green-50 border-green-100")}>
            <div className="flex items-center gap-2">
                <Sprout className={cn("w-4 h-4", darkMode ? "text-green-400" : "text-[#2D6A4F]")}/>
                <h3 className={cn("font-bold text-xs uppercase", darkMode ? "text-gray-200" : "text-[#1B4332]")}>
                    {data.title}
                </h3>
            </div>
            <button 
                onClick={() => speak(data.audioSummary)}
                className="p-1.5 rounded-full bg-green-100 text-green-800 hover:bg-green-200 transition"
                aria-label="Réécouter"
            >
                <RefreshCw size={14} />
            </button>
        </div>

        {/* Contenu */}
        <div className={cn("p-4 text-sm whitespace-pre-line leading-relaxed font-mono max-h-60 overflow-y-auto custom-scrollbar",
            darkMode ? "text-gray-300" : "text-gray-700"
        )}>
            {data.fullDetails}
        </div>

        {/* Footer */}
        <div className={cn("p-2 px-4 text-xs flex items-center justify-between border-t",
             darkMode ? "bg-gray-700/50 border-gray-600 text-gray-400" : "bg-[#1B4332]/5 border-green-100 text-[#1B4332]"
        )}>
             <div className="flex items-center gap-2">
                 {isSpeaking ? (
                    <span className="flex items-center gap-2 text-green-600 font-bold animate-pulse">
                        <Volume2 className="w-3 h-3"/> Lecture...
                    </span>
                 ) : (
                    <span className="opacity-70">Lecture terminée</span>
                 )}
             </div>
             {data.sourceUrl && (
                <a href={data.sourceUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 hover:underline text-blue-500">
                    Fiche officielle <ExternalLink size={10}/>
                </a>
             )}
        </div>
    </motion.div>
);

// --- 4. COMPOSANT PRINCIPAL ---

const AgriBotFinal = () => {
  // État et Configuration
  const [messages, setMessages] = useState<{role: 'user' | 'bot', content: any}[]>([]);
  const [status, setStatus] = useState("Appuyez pour parler");
  const [darkMode, setDarkMode] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const { speak, stop, isSpeaking } = useSpeechSynthesis();

  // Persistance (LocalStorage)
  useEffect(() => {
    const saved = localStorage.getItem('agribot_history');
    if (saved) setMessages(JSON.parse(saved));
  }, []);

  useEffect(() => {
    localStorage.setItem('agribot_history', JSON.stringify(messages));
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Logique de traitement du texte
  const handleBotLogic = (rawText: string) => {
    const cleanInput = normalizeText(rawText);

    // Recherche avancée (Clé exacte OU Synonyme)
    let foundCrop: CropData | undefined;
    
    // On cherche dans les valeurs de l'objet ITK_DB
    const crops = Object.values(ITK_DB);
    
    foundCrop = crops.find(crop => {
        // Vérifie si le titre ou l'ID correspond
        if (normalizeText(crop.title).includes(cleanInput)) return true;
        if (cleanInput.includes(normalizeText(crop.id))) return true;
        // Vérifie les synonymes
        return crop.synonyms.some(syn => cleanInput.includes(normalizeText(syn)));
    });

    if (foundCrop) {
        setMessages(prev => [...prev, { role: 'user', content: rawText }, { role: 'bot', content: foundCrop }]);
        setStatus(`✅ Trouvé : ${foundCrop.title}`);
        speak(foundCrop.audioSummary);
    } else {
        const errorMsg = "Je ne connais pas encore cette culture. Essayez 'Tomate', 'Oignon' ou 'Bissap'.";
        setMessages(prev => [...prev, { role: 'user', content: rawText }, { role: 'bot', content: errorMsg }]);
        setStatus("⚠️ Inconnu");
        speak(errorMsg);
    }
  };

  const { isListening, error, startListening, stopListening } = useSpeechRecognition(handleBotLogic);

  // Gestion des erreurs micro
  useEffect(() => {
    if (error) setStatus(`🔴 ${error}`);
  }, [error]);

  useEffect(() => {
    if (isListening) setStatus("🟢 Je vous écoute...");
  }, [isListening]);

  // Actions
  const handleMicClick = () => {
    if (isListening) {
        stopListening();
        setStatus("Traitement...");
    } else {
        stop(); // Arrêter la voix du bot s'il parle
        startListening();
    }
  };

  const clearHistory = () => {
      if(window.confirm("Tout effacer ?")) {
          setMessages([]);
          localStorage.removeItem('agribot_history');
      }
  };

  return (
    <div className={cn("flex flex-col items-center justify-center min-h-screen p-4 font-sans transition-colors duration-300",
        darkMode ? "bg-gray-900 text-gray-100" : "bg-green-50 text-slate-800"
    )}>
      
      <div className={cn("w-full max-w-lg rounded-[32px] shadow-2xl overflow-hidden border flex flex-col h-[90vh] transition-colors",
          darkMode ? "bg-gray-800 border-gray-700" : "bg-white border-green-100"
      )}>
        
        <Header darkMode={darkMode} setDarkMode={setDarkMode} clearHistory={clearHistory} />

        {/* Status Bar */}
        <div className={cn("p-2 text-center text-xs font-bold border-b transition-colors",
            darkMode ? "bg-gray-900 text-green-400 border-gray-700" : "bg-gray-100 text-[#1B4332] border-gray-200"
        )}>
            {status}
        </div>

        {/* Chat Zone */}
        <div className={cn("flex-1 overflow-y-auto p-4 space-y-6 scroll-smooth", darkMode ? "bg-gray-900/50" : "bg-slate-50")}>
          {messages.length === 0 && (
            <div className="h-full flex flex-col items-center justify-center opacity-60 space-y-5 animate-in fade-in zoom-in duration-500">
               <BookOpen className={cn("w-16 h-16 opacity-20", darkMode ? "text-white" : "text-[#1B4332]")}/>
               <div className="text-center space-y-2">
                 <p className="text-sm font-medium">Appuyez sur le micro et demandez :</p>
                 <div className="flex flex-wrap justify-center gap-2">
                    {["Tomate", "Oignon", "Bissap", "Jaxatu"].map(tag => (
                        <span key={tag} className="px-2 py-1 rounded-md bg-green-500/10 text-green-600 text-xs font-bold border border-green-500/20">
                            {tag}
                        </span>
                    ))}
                 </div>
               </div>
            </div>
          )}
          
          <AnimatePresence>
          {messages.map((msg, index) => (
            <motion.div 
                key={index} 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {msg.role === 'user' ? (
                <div className="bg-[#2D6A4F] text-white px-5 py-3 rounded-2xl rounded-br-none max-w-[80%] shadow-md text-sm">
                   "{msg.content as string}"
                </div>
              ) : (
                typeof msg.content === 'string' ? (
                    <div className={cn("border px-5 py-3 rounded-2xl rounded-bl-none shadow-sm max-w-[90%] text-sm",
                        darkMode ? "bg-gray-800 border-gray-700 text-white" : "bg-white border-gray-200 text-gray-800"
                    )}>
                        {msg.content}
                    </div>
                ) : (
                    <CropCard 
                        data={msg.content as CropData} 
                        speak={speak} 
                        isSpeaking={isSpeaking}
                        darkMode={darkMode}
                    />
                )
              )}
            </motion.div>
          ))}
          </AnimatePresence>
          <div ref={chatEndRef} />
        </div>

        {/* Controls */}
        <div className={cn("p-6 border-t flex flex-col items-center justify-center relative z-20 transition-colors",
             darkMode ? "bg-gray-800 border-gray-700" : "bg-white border-gray-100 shadow-[0_-10px_40px_rgba(0,0,0,0.03)]"
        )}>
          {/* Fallback Input Text (Bonus UX) */}
          {!isListening && (
              <div className="w-full mb-4 flex gap-2">
                  <input 
                    type="text" 
                    placeholder="Ou écrivez ici..." 
                    className={cn("w-full px-4 py-2 rounded-full border text-sm focus:outline-none focus:ring-2 focus:ring-green-500",
                        darkMode ? "bg-gray-700 border-gray-600 text-white placeholder-gray-400" : "bg-gray-50 border-gray-200"
                    )}
                    onKeyDown={(e) => {
                        if(e.key === 'Enter') {
                            handleBotLogic((e.target as HTMLInputElement).value);
                            (e.target as HTMLInputElement).value = '';
                        }
                    }}
                  />
              </div>
          )}

          <button
            onClick={handleMicClick}
            className={cn("w-20 h-20 rounded-full flex items-center justify-center shadow-xl transition-all duration-300 transform active:scale-90",
              isListening 
                ? 'bg-red-500 text-white ring-4 ring-red-500/30 scale-110 shadow-red-500/50' 
                : 'bg-[#1B4332] text-white hover:bg-[#143326] shadow-green-900/20'
            )}
            aria-label={isListening ? "Arrêter l'écoute" : "Démarrer l'écoute"}
          >
            {isListening ? <Square className="w-8 h-8 fill-current" /> : <Mic className="w-9 h-9" />}
          </button>
        </div>
      </div>
    </div>
  );
};

export default AgriBotFinal;