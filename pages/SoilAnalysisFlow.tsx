import React, { useState, useEffect, useRef } from 'react';
import BackButton from '../components/BackButton';
import {
  CheckCircle2, Camera, RefreshCw, MapPin, Plane, Cpu, Zap,
  FileText, AlertTriangle, Sprout, Microscope,
  Smartphone, Bot, Database, Info, Play, Pause,
  Square, FileSpreadsheet, Eye, ArrowLeft
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../App';
import { LabStepModal } from '../components/LabSteps';

const MotionDiv = motion.div as any;
const MotionButton = motion.button as any;

// URL du backend FastAPI. En dur pour l'instant (pas de couche de config env
// dédiée côté frontend) — à déplacer vers une variable d'environnement Vite
// (VITE_API_BASE_URL) quand le backend sera déployé au-delà de localhost.
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000';

// Coordonnées de repli si la géolocalisation navigateur est refusée/indisponible —
// centre approximatif du bassin arachidier (Kaolack-Saloum), déjà utilisé comme point
// de test validé pour SoilGrids/Open-Meteo dans ce projet.
const COORDS_REPLI = { lat: 14.20, lon: -16.10 };

// Classification IA des photos de végétation (POST /api/ia/espece, modèle BioCLIP).
// Noms wolof : glossaire déjà validé dans le prompt d'AgriBot (agribot_prompt.py).
const NOMS_WOLOF: Record<string, string> = {
  Guiera_senegalensis: 'Nguer', Piliostigma_reticulatum: 'Nguiguiss', Faidherbia_albida: 'Kad',
  Acacia_senegal: 'Verek', Acacia_seyal: 'Surur', Balanites_aegyptiaca: 'Soump', Anogeissus_leiocarpus: 'Guedjane',
};
interface EspeceProposee { espece: string; confiance?: number; texture_indiquee: string | null }
interface PhotoIA {
  id: number; nom: string; apercu: string; chargement: boolean; erreur?: string;
  statut?: string; alternatives: EspeceProposee[]; disponibles: EspeceProposee[]; choix: string | null;
}
const joliNom = (espece: string) => espece.replace('_', ' ');

// Libellés lisibles des sources de la fusion (clés de fusion_agent.PRIORITE).
const NOM_SOURCE: Record<string, string> = {
  drone_ia: 'Végétation (IA)', pedologique: 'Test pédologique', soilgrids: 'SoilGrids', capteur: 'Capteur',
};

// Photos confirmées -> `especes_observees` de POST /api/diagnostic/fusion. 1re proposition
// du modèle confirmée = source "ia" (probabilité du modèle) ; autre espèce choisie (ou modèle
// indisponible) = source "corrigee" — le backend impose alors la confiance 0,65.
// Exclues : photos en cours d'analyse, en erreur, non confirmées ou « Aucune de ces espèces ».
const especesConfirmees = (photos: PhotoIA[]) =>
  photos
    .filter((p) => !p.chargement && !p.erreur && p.choix && p.choix !== 'autre')
    .map((p) => {
      const premiere = p.statut === 'ok' ? p.alternatives[0] : undefined;
      return premiere && premiere.espece === p.choix
        ? { espece: p.choix as string, confiance: premiere.confiance ?? 0, source: 'ia' as const }
        : { espece: p.choix as string, confiance: 0.65, source: 'corrigee' as const };
    });

// Surface d'un polygone GPS (m²) : projection équirectangulaire locale + formule du lacet —
// largement suffisant à l'échelle d'une parcelle (quelques centaines de mètres).
const surfacePolygoneM2 = (points: { lat: number; lon: number }[]) => {
  if (points.length < 3) return 0;
  const lat0 = (points.reduce((s, p) => s + p.lat, 0) / points.length) * Math.PI / 180;
  const xy = points.map((p) => ({ x: p.lon * 111320 * Math.cos(lat0), y: p.lat * 110540 }));
  let somme = 0;
  xy.forEach((p, i) => { const q = xy[(i + 1) % xy.length]; somme += p.x * q.y - q.x * p.y; });
  return Math.abs(somme) / 2;
};

// Liste des photos classées par l'IA, avec confirmation de l'espèce par l'utilisateur.
// Partagée par les parcours petite surface (photos prises sur place) et grande surface.
const ConfirmationEspeces: React.FC<{
  photos: PhotoIA[];
  setPhotos: React.Dispatch<React.SetStateAction<PhotoIA[]>>;
}> = ({ photos, setPhotos }) => (
  <div className="space-y-4">
    <div>
      <h4 className="font-black uppercase text-sm text-[#1B4332]">Espèces repérées sur vos photos</h4>
      <p className="text-xs font-bold text-gray-500 mt-1">
        L'IA propose les 3 espèces les plus probables : confirmez la bonne, ou « Aucune de ces espèces ».
        Seules les photos confirmées sont utilisées pour le diagnostic.
      </p>
    </div>
    {photos.map((p) => {
      const choisie = p.choix && p.choix !== 'autre'
        ? [...p.alternatives, ...p.disponibles].find((e) => e.espece === p.choix)
        : null;
      const propositions = p.alternatives.length > 0 ? p.alternatives : p.disponibles;
      const corrigee = !!choisie && !(p.statut === 'ok' && p.alternatives[0]?.espece === p.choix);
      return (
        <div key={p.id} className="bg-[#FDFCF8] border border-gray-100 rounded-2xl p-4 flex gap-4">
          <img src={p.apercu} alt={p.nom} className="w-24 h-24 rounded-xl object-cover flex-shrink-0" />
          <div className="flex-grow min-w-0 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-black uppercase tracking-wider text-gray-500 truncate">{p.nom}</p>
              <button
                type="button"
                onClick={() => setPhotos((prev) => prev.filter((x) => x.id !== p.id))}
                className="text-[10px] font-black uppercase tracking-widest text-gray-400 hover:text-red-600 flex-shrink-0"
              >
                Retirer
              </button>
            </div>
            {p.chargement && <p className="text-xs font-bold text-gray-500">Analyse en cours…</p>}
            {p.erreur && <p className="text-xs font-bold text-red-600">{p.erreur}</p>}
            {!p.chargement && !p.erreur && (
              <>
                {p.statut !== 'ok' && (
                  <p className="text-xs font-bold text-amber-700">
                    Modèle IA non disponible : choisissez l'espèce vous-même.
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  {propositions.map((e) => (
                    <button
                      key={e.espece} type="button"
                      onClick={() => setPhotos((prev) => prev.map((x) => x.id === p.id ? { ...x, choix: e.espece } : x))}
                      className={`text-xs font-bold px-3 py-2 rounded-full border transition-colors ${p.choix === e.espece ? 'bg-[#1B4332] text-white border-[#1B4332]' : 'bg-white text-[#1B4332] border-gray-200 hover:bg-[#2D6A4F]/10'}`}
                    >
                      <span className="italic">{joliNom(e.espece)}</span>
                      {NOMS_WOLOF[e.espece] ? ` (${NOMS_WOLOF[e.espece]})` : ''}
                      {typeof e.confiance === 'number' ? ` · ${Math.round(e.confiance * 100)} %` : ''}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setPhotos((prev) => prev.map((x) => x.id === p.id ? { ...x, choix: 'autre' } : x))}
                    className={`text-xs font-bold px-3 py-2 rounded-full border transition-colors ${p.choix === 'autre' ? 'bg-gray-700 text-white border-gray-700' : 'bg-white text-gray-500 border-gray-200 hover:bg-gray-100'}`}
                  >
                    Aucune de ces espèces
                  </button>
                </div>
                {choisie && (
                  <p className="text-xs font-bold text-[#2D6A4F]">
                    {choisie.texture_indiquee
                      ? `Indique un sol de type : ${choisie.texture_indiquee.replace(/_/g, ' ')}`
                      : "Cette espèce n'indique pas de type de sol."}
                    {corrigee ? ' · Espèce confirmée par vous (confiance moyenne).' : ''}
                  </p>
                )}
                {p.choix === 'autre' && (
                  <p className="text-xs font-bold text-gray-500">Photo ignorée pour le diagnostic.</p>
                )}
                {!p.choix && (
                  <p className="text-xs font-bold text-gray-400">À confirmer, sinon la photo ne sera pas utilisée.</p>
                )}
              </>
            )}
          </div>
        </div>
      );
    })}
  </div>
);

// FAKE FERTILITY GRID DATA FOR THE AUTOMATIC MAP
const GRID_ZONES = [
  { id: 1, status: 'green', type: 'ARGILO-LIMONEUX', confidence: '89%', ph: '6.2', hum: '45%', npk: 'Optimal', score: '89%', advice: 'Excellent. Aucune correction requise.' },
  { id: 2, status: 'green', type: 'ARGILO-LIMONEUX', confidence: '91%', ph: '6.3', hum: '48%', npk: 'Optimal', score: '91%', advice: 'Excellent. Aucune correction requise.' },
  { id: 3, status: 'yellow', type: 'LIMONEUX', confidence: '78%', ph: '6.0', hum: '38%', npk: 'Moyen', score: '78%', advice: 'Humidité limite. Irrigation légère recommandée.' },
  { id: 4, status: 'red', type: 'SABLEUX', confidence: '74%', ph: '5.8', hum: '32%', npk: 'Faible', score: '74%', advice: 'Sol acide et sec. Chaux agricole: 2 t/ha. Matière organique: 3 t/ha.' },
  { id: 5, status: 'red', type: 'SABLEUX', confidence: '72%', ph: '5.7', hum: '30%', npk: 'Faible', score: '72%', advice: 'Fortement carencé. Apport important d\'amendements organiques requis.' },
  { id: 6, status: 'red', type: 'SABLEUX', confidence: '73%', ph: '5.6', hum: '29%', npk: 'Faible', score: '71%', advice: 'Zone lessivée. Restructuration complète du sol conseillée.' },
  { id: 7, status: 'green', type: 'ARGILO-LIMONEUX', confidence: '88%', ph: '6.2', hum: '44%', npk: 'Optimal', score: '88%', advice: 'Excellent. Aucune correction requise.' },
  { id: 8, status: 'green', type: 'ARGILO-LIMONEUX', confidence: '87%', ph: '6.1', hum: '43%', npk: 'Optimal', score: '87%', advice: 'Excellent. Aucune correction requise.' },
  { id: 9, status: 'green', type: 'ARGILO-LIMONEUX', confidence: '89%', ph: '6.2', hum: '45%', npk: 'Optimal', score: '89%', advice: 'Excellent. Aucune correction requise.' },
  { id: 10, status: 'yellow', type: 'LIMONEUX', confidence: '80%', ph: '6.1', hum: '39%', npk: 'Moyen', score: '80%', advice: 'Azote faible. Prévoir un léger apport d\'urée.' },
  { id: 11, status: 'yellow', type: 'LIMONEUX', confidence: '79%', ph: '6.0', hum: '37%', npk: 'Moyen', score: '79%', advice: 'Potassium modéré. Suivre l\'évolution.' },
  { id: 12, status: 'red', type: 'SABLEUX', confidence: '75%', ph: '5.8', hum: '31%', npk: 'Faible', score: '74%', advice: 'Sol filtrant. Épandage de compost indispensable.' },
  { id: 13, status: 'green', type: 'ARGILO-LIMONEUX', confidence: '92%', ph: '6.4', hum: '47%', npk: 'Optimal', score: '92%', advice: 'Parcelle très équilibrée.' },
  { id: 14, status: 'green', type: 'ARGILO-LIMONEUX', confidence: '90%', ph: '6.3', hum: '46%', npk: 'Optimal', score: '90%', advice: 'Excellent. Aucune correction requise.' },
  { id: 15, status: 'green', type: 'ARGILO-LIMONEUX', confidence: '89%', ph: '6.2', hum: '44%', npk: 'Optimal', score: '89%', advice: 'Excellent. Aucune correction requise.' },
  { id: 16, status: 'green', type: 'ARGILO-LIMONEUX', confidence: '87%', ph: '6.1', hum: '43%', npk: 'Optimal', score: '87%', advice: 'Excellent. Aucune correction requise.' },
  { id: 17, status: 'yellow', type: 'LIMONEUX', confidence: '82%', ph: '6.2', hum: '40%', npk: 'Moyen', score: '82%', advice: 'Besoins en phosphore détectés.' },
  { id: 18, status: 'yellow', type: 'LIMONEUX', confidence: '81%', ph: '6.1', hum: '39%', npk: 'Moyen', score: '81%', advice: 'Irriguer modérément.' },
  { id: 19, status: 'green', type: 'ARGILO-LIMONEUX', confidence: '91%', ph: '6.3', hum: '47%', npk: 'Optimal', score: '91%', advice: 'Excellent. Aucune correction requise.' },
  { id: 20, status: 'green', type: 'ARGILO-LIMONEUX', confidence: '90%', ph: '6.2', hum: '46%', npk: 'Optimal', score: '90%', advice: 'Excellent. Aucune correction requise.' },
  { id: 21, status: 'green', type: 'ARGILO-LIMONEUX', confidence: '88%', ph: '6.1', hum: '44%', npk: 'Optimal', score: '88%', advice: 'Excellent. Aucune correction requise.' },
  { id: 22, status: 'green', type: 'ARGILO-LIMONEUX', confidence: '89%', ph: '6.2', hum: '45%', npk: 'Optimal', score: '89%', advice: 'Excellent. Aucune correction requise.' },
  { id: 23, status: 'green', type: 'ARGILO-LIMONEUX', confidence: '87%', ph: '6.0', hum: '42%', npk: 'Optimal', score: '87%', advice: 'Excellent. Aucune correction requise.' },
  { id: 24, status: 'yellow', type: 'LIMONEUX', confidence: '80%', ph: '6.1', hum: '41%', npk: 'Moyen', score: '80%', advice: 'Légère acidité. Surveiller les rotations.' }
];

const SoilAnalysisFlow: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation() as any;
  const parcellePreselectionnee = location?.state?.parcellePreselectionnee as
    | { id: string; nom: string; lat: number; lon: number; surface_m2: number }
    | undefined;
  const { user, isDemoMode } = useAuth();

  // Unified state machine
  const [step, setStep] = useState<
    | 'entry' 
    | 'history'
    | 'small-photos' 
    | 'small-sensor'
    | 'small-pedologie'
    | 'small-loading'
    | 'small-result'
    | 'small-anomaly'
    | 'small-erreur'
    | 'small-labo'
    | 'large-choice'
    | 'large-auto-corners'
    | 'large-auto-confirmed'
    | 'large-auto-scanning'
    | 'large-auto-fertility'
    | 'large-manual-flight'
  >('entry');

  // Parcours en cours : les étapes capteur / test pédologique / résultat sont communes,
  // seuls l'acquisition des photos et le retour arrière diffèrent.
  const [parcours, setParcours] = useState<'petite' | 'grande'>('petite');

  // Small surface variables
  const [sensorConnected, setSensorConnected] = useState(false);
  const [sensorConnecting, setSensorConnecting] = useState(false);
  const [manual, setManual] = useState({ ph: '6.2', humidity: '45', n: '40', p: '20', k: '30', cond: '0.8' });
  const [fusionProgress, setFusionProgress] = useState(0);
  // Champs requis par l'Agent Pédologique (POST /api/diagnostic/fusion) et par
  // POST /api/itk, absents jusqu'ici de ce flow ("petite parcelle" ne demandait ni
  // texture manuelle ni surface). Ajout minimal indispensable pour pouvoir faire un
  // vrai appel — le step "small-labo" (Labo de poche) capture des tests pédologiques
  // plus détaillés (sédimentation/couleur/ressuyage) mais intervient après le
  // résultat dans ce flow ; le brancher en amont de la fusion est laissé pour plus
  // tard (changerait l'ordre des étapes, hors périmètre de cette tâche).
  // '' = test non réalisé (possible seulement en grande surface : la fusion accepte alors
  // l'absence de l'Agent Pédologique).
  const [textureManuelle, setTextureManuelle] = useState<'sableux' | 'limoneux' | 'argileux' | 'sablo-argileux' | ''>('sableux');
  const [surfaceM2, setSurfaceM2] = useState(
    parcellePreselectionnee?.surface_m2 ? String(parcellePreselectionnee.surface_m2) : '500'
  );
  const [photosIA, setPhotosIA] = useState<PhotoIA[]>([]);
  // 4 tests pédologiques complémentaires à la texture (méthodologie section 4.4) —
  // tous optionnels ("si l'utilisateur décide de le faire") : l'Agent Pédologique
  // (pedologique_agent.py) ne plante jamais sur un champ manquant, il baisse juste
  // niveau_confiance. undefined/'' = test non fait, pas envoyé à l'API.
  const [sedimentationPct, setSedimentationPct] = useState('');
  const [infiltrationMmH, setInfiltrationMmH] = useState('');
  const [ressuyage, setRessuyage] = useState<'rapide' | 'moyen' | 'lent' | ''>('');
  const [couleurSol, setCouleurSol] = useState('');
  // Modale "Comment faire ce test ?" (2026-10-02) — ids LAB_STEPS à afficher, ou null
  // si fermée. Tableau pour couvrir le cas "texture au toucher" (boudin+boule+trace,
  // 3 tests pour 1 seul champ de saisie).
  const [labStepModal, setLabStepModal] = useState<string[] | null>(null);
  // Résultat réel combiné (fusion + ITK), remplace les données fictives de small-result/small-anomaly.
  const [diagnosticData, setDiagnosticData] = useState<any>(null);
  const [erreurDiagnostic, setErreurDiagnostic] = useState<string | null>(null);
  const [positionRepli, setPositionRepli] = useState(false);
  // Étape 1 de l'analyse (méthodologie 4.1) : dès l'ouverture, position + SoilGrids + (compte réel)
  // enregistrement en base comme information INITIALE. La fusion complétera ce même diagnostic.
  const [analyseInitiale, setAnalyseInitiale] = useState<{
    chargement: boolean;
    position?: { lat: number; lon: number; repli: boolean };
    soilgrids?: any;
    erreurs?: Record<string, string>;
    enregistre?: boolean;
    zoneId?: string | null;
    diagnosticId?: string | null;
  } | null>(null);
  const derniereInitialisation = useRef<string | null>(null);

  // "Mon dernier diagnostic" (step 'history') : vrai dernier diagnostic+ITK de
  // l'utilisateur, via GET /api/historique/dernier-diagnostic — remplace l'ancien
  // "Jumeau Numérique" 100% fictif (fausses dates, faux rendements "2.8 t/ha" jamais
  // saisis nulle part). null = pas encore chargé, {trouve: false} = chargé, rien
  // trouvé (l'endpoint distingue explicitement les deux, voir historique.py).
  const [dernierDiagnostic, setDernierDiagnostic] = useState<any>(null);
  const [chargementHistorique, setChargementHistorique] = useState(false);

  // Labo de poche variables
  const [laboTests, setLaboTests] = useState({ test1: '', test2: '', test3: '', test4: '' });
  const [laboResultType, setLaboResultType] = useState<string | null>(null);

  // Large surface variables
  // Coins de la parcelle relevés par le vrai GPS du téléphone (mode automatique).
  const [corners, setCorners] = useState<{ lat: number; lon: number }[]>([]);
  const [releveCoinEnCours, setReleveCoinEnCours] = useState(false);
  const [erreurCoin, setErreurCoin] = useState<string | null>(null);
  // Écrans simulés hors parcours (large-auto-confirmed/scanning/fertility) : état conservé
  // seulement pour que leur code compile jusqu'à leur suppression (étape 6).
  const [zones] = useState<number>(0);
  const [scanProgress, setScanProgress] = useState(0);
  const [scanActive, setScanActive] = useState(true);
  const [selectedZone, setSelectedZone] = useState<any>(GRID_ZONES[3]);

  const markCorner = () => {
    if (!navigator.geolocation) {
      setErreurCoin("La localisation n'est pas disponible sur cet appareil.");
      return;
    }
    setErreurCoin(null);
    setReleveCoinEnCours(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCorners((c) => [...c, { lat: pos.coords.latitude, lon: pos.coords.longitude }]);
        setReleveCoinEnCours(false);
      },
      () => {
        setErreurCoin('Position introuvable : autorisez la localisation puis réessayez.');
        setReleveCoinEnCours(false);
      },
      { enableHighAccuracy: true, timeout: 15000 }
    );
  };
  const surfaceTracee = corners.length === 4 ? surfacePolygoneM2(corners) : 0;

  const launchAnalysis = () => {
    setScanProgress(0);
    setScanActive(true);
    setStep('large-auto-scanning');
  };

  // Animation cosmétique de la barre de progression pendant l'appel réel (durée d'un
  // appel réseau inconnue à l'avance) : monte jusqu'à 90% puis attend la vraie
  // réponse de lancerDiagnostic() pour passer à 100% et changer d'étape. Ne pilote
  // plus la transition d'étape elle-même (c'était le cas de l'ancienne simulation).
  useEffect(() => {
    let t: any;
    if (step === 'small-loading') {
      t = setInterval(() => {
        setFusionProgress(p => (p >= 90 ? 90 : p + 5));
      }, 150);
    }
    return () => clearInterval(t);
  }, [step]);

  // Charge le vrai dernier diagnostic à l'entrée dans le step 'history' (pas au
  // montage du composant : évite un appel réseau inutile pour qui ne clique jamais
  // sur "Mon dernier diagnostic"). Re-fetch à chaque fois qu'on revient sur ce step
  // plutôt que de mettre en cache, pour refléter une analyse qu'on vient de faire.
  useEffect(() => {
    if (step !== 'history' || !user) return;
    setChargementHistorique(true);
    fetch(`${API_BASE_URL}/api/historique/dernier-diagnostic?user_id=${user.id}`)
      .then((r) => r.json())
      .then((data) => setDernierDiagnostic(data))
      .catch(() => setDernierDiagnostic({ trouve: false }))
      .finally(() => setChargementHistorique(false));
  }, [step, user]);

  // Récupère la position réelle de l'appareil (navigator.geolocation) avec un délai
  // de 8s et un repli sur des coordonnées fixes du bassin arachidier si refusée,
  // indisponible ou trop lente — pour que le flow reste utilisable même sans GPS
  // (test en intérieur, navigateur sans permission, etc.).
  // `repli: true` = coordonnées par défaut utilisées (l'écran de résultat le signale à
  // l'utilisateur : sans ça, les données SoilGrids d'un point par défaut passaient pour
  // celles de sa parcelle).
  const obtenirPosition = (): Promise<{ lat: number; lon: number; repli: boolean }> => {
    if (parcellePreselectionnee) {
      return Promise.resolve({
        lat: parcellePreselectionnee.lat,
        lon: parcellePreselectionnee.lon,
        repli: false,
      });
    }
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        resolve({ ...COORDS_REPLI, repli: true });
        return;
      }
      const timeoutId = setTimeout(() => resolve({ ...COORDS_REPLI, repli: true }), 8000);
      navigator.geolocation.getCurrentPosition(
        (position) => {
          clearTimeout(timeoutId);
          resolve({ lat: position.coords.latitude, lon: position.coords.longitude, repli: false });
        },
        () => {
          clearTimeout(timeoutId);
          resolve({ ...COORDS_REPLI, repli: true });
        },
        { timeout: 8000 }
      );
    });
  };

  const importerPhotosIA = async (fichiers: FileList | null) => {
    if (!fichiers || fichiers.length === 0) return;
    const liste = Array.from(fichiers);
    const nouvelles: PhotoIA[] = liste.map((f, i) => ({
      id: Date.now() + i, nom: f.name, apercu: URL.createObjectURL(f), chargement: true,
      alternatives: [], disponibles: [], choix: null,
    }));
    setPhotosIA((prev) => [...prev, ...nouvelles]);
    await Promise.all(liste.map(async (fichier, i) => {
      const id = nouvelles[i].id;
      try {
        const corps = new FormData();
        corps.append('image', fichier);
        const reponse = await fetch(`${API_BASE_URL}/api/ia/espece`, { method: 'POST', body: corps });
        if (!reponse.ok) throw new Error(`HTTP ${reponse.status}`);
        const d = await reponse.json();
        setPhotosIA((prev) => prev.map((p) => p.id === id
          ? { ...p, chargement: false, statut: d.statut, alternatives: d.alternatives || [], disponibles: d.especes_disponibles || [] }
          : p));
      } catch {
        setPhotosIA((prev) => prev.map((p) => p.id === id
          ? { ...p, chargement: false, erreur: "Analyse impossible pour cette photo (serveur indisponible)." }
          : p));
      }
    }));
  };

  // Lancée une fois par état de compte (démo / identifiant du compte réel) : si la session réelle
  // n'est connue qu'après le premier rendu, l'initialisation est refaite pour être enregistrée.
  const compteReel = !!user && !isDemoMode;
  useEffect(() => {
    const cle = compteReel && user ? user.id : 'demo';
    if (derniereInitialisation.current === cle) return;
    derniereInitialisation.current = cle;
    setAnalyseInitiale({ chargement: true });
    (async () => {
      const position = await obtenirPosition();
      setPositionRepli(position.repli);
      try {
        const reponse = await fetch(`${API_BASE_URL}/api/analyse/initialiser`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lat: position.lat, lon: position.lon, user_id: cle === 'demo' ? null : cle }),
        });
        if (!reponse.ok) throw new Error(`HTTP ${reponse.status}`);
        const d = await reponse.json();
        setAnalyseInitiale({
          chargement: false, position, soilgrids: d.soilgrids, erreurs: d.erreurs,
          enregistre: d.enregistre, zoneId: d.zone_id, diagnosticId: d.diagnostic_id,
        });
      } catch {
        setAnalyseInitiale({
          chargement: false, position,
          erreurs: { reseau: "Serveur AgriScan+ injoignable : vérifiez que le backend tourne. Le diagnostic reste possible." },
        });
      }
    })();
  }, [compteReel, user?.id]);

  // Remplace l'ancienne simulation : appelle réellement POST /api/diagnostic/fusion
  // puis POST /api/itk, et bascule vers small-result, small-anomaly (vraies
  // divergences) ou small-erreur (échec réseau/backend) selon le résultat réel.
  const lancerDiagnostic = async () => {
    setErreurDiagnostic(null);
    setFusionProgress(0);
    setStep('small-loading');

    try {
      const { lat, lon, repli } = analyseInitiale?.position ?? (await obtenirPosition());
      setPositionRepli(repli);
      const surfaceValide = parseFloat(surfaceM2) || 500;
      const especesObservees = especesConfirmees(photosIA);

      // Persistance (méthodologie section 11 : AgriBot doit pouvoir retrouver le
      // diagnostic d'une analyse passée, pas seulement celui de la session en cours) —
      // uniquement si un vrai utilisateur est connecté (`persistanceActive`, voir plus
      // haut). Sans ça, `user_id` serait soit absent, soit un id Mode Démo (ex.
      // "demo-1") qui n'est pas un UUID valide côté Supabase et ferait échouer
      // l'insertion. Section 6.1 (petite parcelle) : une seule zone homogène,
      // mono-zone — le vrai zonage multi-zones (section 6.2) attend l'Agent Drone/IA
      // réel.
      let zoneId: string | undefined = analyseInitiale?.zoneId ?? undefined;

      if (persistanceActive && !zoneId) {
        let parcelleIdExistant =
          parcellePreselectionnee?.id && !parcellePreselectionnee.id.startsWith('local-')
            ? parcellePreselectionnee.id
            : null;

        if (!parcelleIdExistant) {
          const parcelleResponse = await fetch(`${API_BASE_URL}/api/parcelles`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              nom: `Parcelle du ${new Date().toLocaleDateString('fr-FR')}`,
              lat,
              lon,
              surface_m2: surfaceValide,
              user_id: user!.id,
            }),
          });
          if (!parcelleResponse.ok) {
            throw new Error(`La création de la parcelle a échoué (HTTP ${parcelleResponse.status})`);
          }
          const parcelleData = await parcelleResponse.json();
          parcelleIdExistant = parcelleData.id;
        }

        const zoneResponse = await fetch(`${API_BASE_URL}/api/parcelles/zones`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            parcelle_id: parcelleIdExistant,
            numero_zone: 1,
            point_mesure_lat: lat,
            point_mesure_lon: lon,
          }),
        });
        if (!zoneResponse.ok) {
          throw new Error(`La création de la zone a échoué (HTTP ${zoneResponse.status})`);
        }
        const zoneData = await zoneResponse.json();
        zoneId = zoneData.id;
      }

      const fusionResponse = await fetch(`${API_BASE_URL}/api/diagnostic/fusion`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lat,
          lon,
          test_pedologique: textureManuelle === '' ? undefined : {
            texture_manuelle: textureManuelle,
            // 4 tests optionnels (section 4.4) : omis (undefined) si non renseignés,
            // plutôt qu'envoyer une valeur vide/0 qui serait interprétée comme une
            // vraie mesure par l'Agent Pédologique.
            sedimentation_pct: sedimentationPct ? parseFloat(sedimentationPct) : undefined,
            infiltration_mm_h: infiltrationMmH ? parseFloat(infiltrationMmH) : undefined,
            ressuyage: ressuyage || undefined,
            couleur_sol: couleurSol || undefined,
          },
          mesures_capteur: {
            ph: parseFloat(manual.ph) || null,
            humidite_pct: parseFloat(manual.humidity) || null,
            azote_mg_kg: parseFloat(manual.n) || null,
            phosphore_mg_kg: parseFloat(manual.p) || null,
            potassium_mg_kg: parseFloat(manual.k) || null,
            conductivite_electrique_ms_cm: parseFloat(manual.cond) || null,
          },
          // Agent Drone/IA : espèces des photos confirmées (petite ou grande surface).
          // Aucune photo confirmée -> champ omis, la fusion se fait sans végétation.
          especes_observees: especesObservees.length > 0 ? especesObservees : undefined,
          zone_id: zoneId,
          // Complète le diagnostic initial (SoilGrids) créé à l'ouverture de l'analyse.
          diagnostic_id: analyseInitiale?.diagnosticId ?? undefined,
        }),
      });

      if (!fusionResponse.ok) {
        throw new Error(`Le diagnostic fusionné a échoué (HTTP ${fusionResponse.status})`);
      }
      const fusionData = await fusionResponse.json();

      const itkResponse = await fetch(`${API_BASE_URL}/api/itk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lat,
          lon,
          surface_m2: surfaceValide,
          // Pas de sélecteur de saison dans ce flow pour l'instant — "hivernage" par
          // défaut (saison des pluies, période dominante des 5 cultures du
          // référentiel bassin arachidier). À exposer comme vrai champ plus tard.
          saison: 'hivernage',
          texture_finale: fusionData.fusion?.texture_finale ?? null,
          // pH retenu par la fusion (hiérarchie fertilité : SoilGrids > capteur).
          ph: fusionData.fusion?.ph?.ph_final ?? null,
          // Résumé de l'arbitrage, reporté dans la traçabilité de l'ITK.
          fusion_diagnostic: fusionData.fusion ?? null,
          niveau_confiance_diagnostic: fusionData.fusion?.niveau_confiance_final ?? 'faible',
          npk_disponible: fusionData.capteur?.npk_indicatif ?? null,
          zone_id: zoneId,
          diagnostic_id: persistanceActive ? fusionData.diagnostic_id : undefined,
        }),
      });

      if (!itkResponse.ok) {
        throw new Error(`Le calcul de l'itinéraire technique a échoué (HTTP ${itkResponse.status})`);
      }
      const itkData = await itkResponse.json();

      setFusionProgress(100);
      setDiagnosticData({ fusion: fusionData, itk: itkData });

      setTimeout(() => {
        const divergences = fusionData.fusion?.divergences ?? [];
        // Écran « désaccord » seulement pour un désaccord modéré ou fort, ou une nouvelle
        // mesure conseillée — un désaccord faible (classes voisines) n'alarme pas.
        const aSignaler = !!fusionData.fusion?.recommandation
          || divergences.some((d: any) => d.niveau_desaccord && d.niveau_desaccord !== 'faible');
        setStep(aSignaler ? 'small-anomaly' : 'small-result');
      }, 400);
    } catch (error: any) {
      setErreurDiagnostic(
        error?.message || 'Impossible de contacter le serveur AgriScan+. Vérifiez que le backend tourne (localhost:8000).'
      );
      setStep('small-erreur');
    }
  };

  useEffect(() => {
    let t: any;
    if (step === 'large-auto-scanning' && scanActive) {
      t = setInterval(() => {
        setScanProgress(p => {
          if (p >= 100) {
            clearInterval(t);
            setTimeout(() => setStep('large-auto-fertility'), 600);
            return 100;
          }
          return p + 4;
        });
      }, 200);
    }
    return () => clearInterval(t);
  }, [step, scanActive]);

  const resetSmallFlow = () => {
    setParcours('petite');
    setPhotosIA([]);
    setSensorConnected(false);
    setSensorConnecting(false);
    setManual({ ph: '6.2', humidity: '45', n: '40', p: '20', k: '30', cond: '0.8' });
    setFusionProgress(0);
    setLaboTests({ test1: '', test2: '', test3: '', test4: '' });
    setLaboResultType(null);
    setTextureManuelle('sableux');
    setSurfaceM2('500');
    setSedimentationPct('');
    setInfiltrationMmH('');
    setRessuyage('');
    setCouleurSol('');
    setDiagnosticData(null);
    setErreurDiagnostic(null);
  };

  // Grande surface : mêmes réinitialisations que la petite (étapes capteur/pédologie/résultat
  // partagées), puis parcours "grande" (test pédologique facultatif).
  const resetLargeFlow = () => {
    resetSmallFlow();
    setParcours('grande');
    setTextureManuelle('');
    setCorners([]);
    setErreurCoin(null);
  };

  // Étape d'acquisition des photos du parcours en cours (retour depuis l'étape capteur).
  const etapePhotos = parcours === 'grande' ? 'large-manual-flight' : 'small-photos';

  const handleBack = () => {
    if (step === 'small-photos' || step === 'large-choice' || step === 'history') {
      setStep('entry');
    } else if (step === 'small-sensor') {
      setStep(etapePhotos);
    } else if (step === 'small-pedologie') {
      setStep('small-sensor');
    } else if (step === 'small-result' || step === 'small-anomaly' || step === 'small-erreur') {
      setStep('small-pedologie');
    } else if (step === 'small-labo') {
      setStep('small-result');
    } else if (step === 'large-auto-corners') {
      setStep('large-choice');
    } else if (step === 'large-auto-confirmed') {
      setStep('large-auto-corners');
    } else if (step === 'large-auto-scanning') {
      setStep('large-auto-confirmed');
    } else if (step === 'large-auto-fertility') {
      setStep('large-auto-confirmed');
    } else if (step === 'large-manual-flight') {
      setStep(corners.length > 0 ? 'large-auto-corners' : 'large-choice');
    } else {
      navigate(-1);
    }
  };

  // Persistance optionnelle : la connexion réelle n'est plus obligatoire pour lancer
  // une analyse (décision "phase de test" — ne pas bloquer l'accès à la fonctionnalité
  // principale pendant que l'app est testée sans compte). Un utilisateur en Mode Démo
  // ou non connecté peut donc dérouler tout le flow ; `lancerDiagnostic` détecte ce cas
  // et n'appelle pas POST /api/parcelles + /api/parcelles/zones (l'id Mode Démo, ex.
  // "demo-1", n'est de toute façon pas un UUID valide côté Supabase), et omet zone_id/
  // diagnostic_id des appels fusion/itk — l'API accepte déjà ces champs en optionnel.
  // Résultat : l'analyse fonctionne mais n'est pas sauvegardée dans l'historique tant
  // qu'il n'y a pas de vrai compte. Bannière ci-dessous pour le dire honnêtement.
  const persistanceActive = !!user && !isDemoMode;

  // pH retenu par la fusion (SoilGrids > capteur) ; le pH du capteur reste affiché comme mesure locale.
  const phFusion = diagnosticData?.fusion?.fusion?.ph;
  const phRetenu: number | null = phFusion?.ph_final ?? null;
  const NIVEAU_DESACCORD: Record<string, string> = { faible: 'faible', modere: 'modéré', fort: 'fort' };

  return (
    <div className="min-h-screen bg-[#FDFCF8] dark:bg-gray-950 py-8 relative overflow-hidden z-10 transition-colors duration-300">
      {/* Background Ambient Glows */}
      <div className="absolute top-0 left-1/4 w-[500px] h-[500px] bg-[#1B4332]/5 rounded-full blur-[120px] pointer-events-none -z-10"></div>
      <div className="absolute bottom-0 right-1/4 w-[600px] h-[600px] bg-[#D4A373]/5 rounded-full blur-[150px] pointer-events-none -z-10"></div>

      {/* Global Embedded Styles for Custom Cockpit & Radar Animations */}
      <style>{`
        @keyframes scan {
          0% { top: 0%; }
          50% { top: 100%; }
          100% { top: 0%; }
        }
        .scanner-line {
          position: absolute;
          left: 0;
          right: 0;
          height: 2px;
          background: rgba(239, 68, 68, 0.4);
          box-shadow: 0 0 10px rgba(239, 68, 68, 0.9);
          animation: scan 4s linear infinite;
          z-index: 10;
        }
        @keyframes radar {
          0% { transform: scale(0.96); opacity: 0.85; }
          100% { transform: scale(1.5); opacity: 0; }
        }
        .radar-wave {
          position: absolute;
          inset: 0;
          border: 2px solid #D4A373;
          border-radius: 12px;
          animation: radar 2s cubic-bezier(0.25, 0, 0, 1) infinite;
          pointer-events: none;
        }
      `}</style>

      <div className="max-w-4xl mx-auto px-6">
        <div className="flex items-center justify-between mb-8">
          <BackButton onClick={handleBack} />
          {step === 'entry' && persistanceActive && (
            <button
              onClick={() => setStep('history')}
              className="bg-white border border-gray-100 hover:bg-gray-50 text-gray-700 px-5 py-2.5 rounded-full text-[10px] font-black uppercase tracking-widest shadow-sm flex items-center gap-2 transition-all"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#D4A373]" />
              Mon dernier diagnostic
            </button>
          )}
        </div>

        {!persistanceActive && (step === 'entry' || step === 'small-photos' || step === 'small-sensor' || step === 'small-pedologie') && (
          <div className="max-w-2xl mx-auto mb-8 bg-orange-50 dark:bg-orange-950/20 border border-orange-100 dark:border-orange-900/30 rounded-2xl px-6 py-4 flex items-center gap-4">
            <Info className="w-5 h-5 text-orange-500 flex-shrink-0" />
            <p className="text-xs text-orange-700 dark:text-orange-300 font-medium">
              Mode test : cette analyse fonctionne normalement mais ne sera pas sauvegardée dans un historique.{' '}
              <button onClick={() => navigate('/auth')} className="font-black underline underline-offset-2 hover:text-orange-900 dark:hover:text-orange-200">
                Se connecter
              </button>{' '}
              pour garder tes diagnostics.
            </p>
          </div>
        )}

        <AnimatePresence mode="wait">
          {/* STEP: ENTRY CHOICE */}
          {step === 'entry' && (
            <MotionDiv 
              key="entry" 
              initial={{ opacity: 0, y: 15 }} 
              animate={{ opacity: 1, y: 0 }} 
              exit={{ opacity: 0, y: -15 }}
              className="text-center mt-6"
            >
              <div className="flex items-center justify-center gap-3 mb-4">
                <span className="w-12 h-[2px] bg-[#D4A373]"></span>
                <span className="text-[10px] font-black uppercase tracking-[0.5em] text-[#D4A373]">
                  Diagnostic Terrain
                </span>
                <span className="w-12 h-[2px] bg-[#D4A373]"></span>
              </div>
              <h1 className="text-5xl md:text-7xl font-black text-[#1B4332] tracking-tighter uppercase leading-none mb-4">
                Analyse<br/><span className="text-[#D4A373] italic">Sols.</span>
              </h1>
              <p className="text-gray-400 font-bold text-xs uppercase tracking-widest max-w-md mx-auto leading-relaxed mb-12">
                Déterminez la composition chimique et physique de votre parcelle pour optimiser vos rendements.
              </p>

              <div className="max-w-2xl mx-auto mb-10 bg-white border border-gray-100 rounded-3xl p-5 text-left shadow-[0_4px_30px_rgba(0,0,0,0.02)]">
                <div className="flex items-start gap-3">
                  <MapPin className="w-5 h-5 text-[#2D6A4F] flex-shrink-0 mt-0.5" />
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-black uppercase tracking-widest text-[#D4A373]">Votre parcelle</p>
                    {(!analyseInitiale || analyseInitiale.chargement) && (
                      <p className="text-xs font-bold text-gray-600 leading-relaxed">
                        Localisation en cours… Acceptez la demande de position de votre navigateur : elle sert à récupérer
                        les données de sol (SoilGrids) de votre parcelle.
                      </p>
                    )}
                    {analyseInitiale && !analyseInitiale.chargement && analyseInitiale.soilgrids && (
                      analyseInitiale.soilgrids.texture?.argile_pct != null ? (
                        <p className="text-sm font-black text-[#1B4332]">
                          SoilGrids récupéré : argile {Math.round(analyseInitiale.soilgrids.texture.argile_pct)} % · sable {Math.round(analyseInitiale.soilgrids.texture.sable_pct)} % · limon {Math.round(analyseInitiale.soilgrids.texture.limon_pct)} %
                          {analyseInitiale.soilgrids.ph != null ? ` · pH ${Number(analyseInitiale.soilgrids.ph).toFixed(1)}` : ''}
                        </p>
                      ) : (
                        <p className="text-xs font-bold text-amber-700">
                          SoilGrids n'a pas de données pour ce point (zone urbaine, eau ou donnée absente) : le diagnostic s'appuiera sur les autres sources.
                        </p>
                      )
                    )}
                    {analyseInitiale && !analyseInitiale.chargement && Object.values(analyseInitiale.erreurs ?? {}).map((e, i) => (
                      <p key={i} className="text-xs font-bold text-amber-700">{e}</p>
                    ))}
                    {analyseInitiale?.position?.repli && !analyseInitiale.chargement && (
                      <p className="text-xs font-bold text-amber-700">
                        Position non utilisée : les données correspondent à un point par défaut du bassin arachidier, pas à votre parcelle. Activez la localisation du navigateur puis rechargez la page.
                      </p>
                    )}
                    {analyseInitiale && !analyseInitiale.chargement && (
                      <p className="text-[11px] font-bold text-gray-500">
                        {analyseInitiale.enregistre
                          ? 'Enregistré dans votre compte comme information initiale.'
                          : 'Mode test : cette analyse ne sera pas enregistrée (connectez-vous pour conserver vos analyses).'}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl mx-auto">
                {/* PETITE SURFACE */}
                <MotionButton 
                  whileHover={{ y: -6, scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => {
                    resetSmallFlow();
                    setStep('small-photos');
                  }} 
                  className="relative group rounded-[40px] overflow-hidden shadow-[0_4px_30px_rgba(0,0,0,0.02)] hover:shadow-2xl transition-all duration-500 border border-gray-100 text-left h-[340px] flex flex-col justify-between p-10"
                >
                  <img 
                    src="/images/analyse-petite-surface.webp"
                    className="absolute inset-0 w-full h-full object-cover group-hover:scale-110 transition-transform duration-1000" 
                    alt="Petite Surface" 
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#1B4332] via-[#1B4332]/50 to-black/20" />
                  
                  <div className="relative z-10">
                    <div className="w-14 h-14 bg-white/10 backdrop-blur-md rounded-2xl flex items-center justify-center text-[#D4A373] mb-6 border border-white/10">
                      <Sprout className="w-7 h-7" />
                    </div>
                    <h3 className="text-3xl font-black uppercase tracking-tighter text-white">Petite Surface</h3>
                    <p className="text-[#D4A373] font-black text-[11px] uppercase tracking-widest mt-1">Maraîchage & Jardins • &lt; 1 Ha</p>
                    <p className="text-white font-medium text-sm mt-4 leading-relaxed max-w-[300px]">Analyse combinée par scan photo intelligent et capteurs de sol portables pour un diagnostic rapide.</p>
                  </div>
                  <div className="relative z-10 flex items-center justify-between mt-6">
                    <span className="text-[10px] font-black uppercase tracking-widest text-[#D4A373] group-hover:text-white transition-colors">Démarrer le diagnostic →</span>
                    <span className="text-xs bg-[#F0F4F2]/10 backdrop-blur-md text-white font-black px-3 py-1 rounded-full uppercase tracking-widest border border-white/10">Labo Express</span>
                  </div>
                </MotionButton>

                {/* GRANDE SURFACE */}
                <MotionButton 
                  whileHover={{ y: -6, scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => {
                    resetLargeFlow();
                    setStep('large-choice');
                  }} 
                  className="relative group rounded-[40px] overflow-hidden shadow-[0_4px_30px_rgba(0,0,0,0.02)] hover:shadow-2xl transition-all duration-500 border border-gray-100 text-left h-[340px] flex flex-col justify-between p-10"
                >
                  <img 
                    src="/images/analyse-grande-surface.webp"
                    className="absolute inset-0 w-full h-full object-cover group-hover:scale-110 transition-transform duration-1000" 
                    alt="Grande Surface" 
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#1B4332] via-[#1B4332]/50 to-black/20" />
                  
                  <div className="relative z-10">
                    <div className="w-14 h-14 bg-white/10 backdrop-blur-md rounded-2xl flex items-center justify-center text-[#D4A373] mb-6 border border-white/10">
                      <Plane className="w-7 h-7" />
                    </div>
                    <h3 className="text-3xl font-black uppercase tracking-tighter text-white">Grande Surface</h3>
                    <p className="text-[#D4A373] font-black text-[11px] uppercase tracking-widest mt-1">Cultures extensives • &gt; 1 Ha • Drone requis</p>
                    <p className="text-white font-medium text-sm mt-4 leading-relaxed max-w-[300px]">Cartographie de parcelle par drone multispectral et GPS pour estimer les besoins en engrais à grande échelle.</p>
                  </div>
                  <div className="relative z-10 flex items-center justify-between mt-6">
                    <span className="text-[10px] font-black uppercase tracking-widest text-[#D4A373] group-hover:text-white transition-colors">Démarrer le diagnostic →</span>
                    <span className="text-xs bg-[#F8F4F0]/10 backdrop-blur-md text-white font-black px-3 py-1 rounded-full uppercase tracking-widest border border-white/10">Drone & GPS</span>
                  </div>
                </MotionButton>
              </div>
            </MotionDiv>
          )}

          {/* STEP: MON DERNIER DIAGNOSTIC (vrai, via GET /api/historique/dernier-diagnostic) */}
          {step === 'history' && (
            <MotionDiv
              key="history"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              className="bg-white rounded-[45px] border border-gray-100 p-8 md:p-12 shadow-[0_4px_30px_rgba(0,0,0,0.02)] space-y-10"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-[#F0F4F2] rounded-xl flex items-center justify-center text-[#2D6A4F]">
                  <Database className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-black uppercase text-xl text-[#1B4332]">Mon dernier diagnostic</h2>
                  <p className="text-[9px] font-black uppercase tracking-widest text-[#D4A373]">Dernière analyse enregistrée sur ton compte</p>
                </div>
              </div>

              {chargementHistorique && (
                <p className="text-xs text-gray-400 font-bold uppercase tracking-widest text-center py-10">Chargement…</p>
              )}

              {!chargementHistorique && dernierDiagnostic && !dernierDiagnostic.trouve && (
                <p className="text-xs text-gray-400 font-medium text-center py-10">
                  Aucun diagnostic enregistré pour l'instant. Lance une analyse pour qu'elle apparaisse ici.
                </p>
              )}

              {!chargementHistorique && dernierDiagnostic?.trouve && (
                <div className="space-y-6">
                  <div className="border-l-4 border-[#2D6A4F] pl-6 space-y-2">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="text-xs font-black text-white bg-[#1B4332] px-2 py-0.5 rounded">
                        {new Date(dernierDiagnostic.date_diagnostic).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}
                      </span>
                      <span className="text-xs font-black text-gray-500">{dernierDiagnostic.parcelle_nom}</span>
                      {dernierDiagnostic.niveau_confiance && (
                        <span className="text-[9px] font-black uppercase text-[#D4A373]">Confiance {dernierDiagnostic.niveau_confiance}</span>
                      )}
                    </div>
                    <p className="text-xs text-gray-600 font-medium">
                      pH : <span className="font-black text-[#1B4332]">{dernierDiagnostic.ph ?? 'N/A'}</span>
                      {dernierDiagnostic.texture && (
                        <> • Texture : <span className="font-black text-[#1B4332]">
                          argile {dernierDiagnostic.texture.argile_pct ?? '?'}% / sable {dernierDiagnostic.texture.sable_pct ?? '?'}% / limon {dernierDiagnostic.texture.limon_pct ?? '?'}%
                        </span></>
                      )}
                    </p>
                    {dernierDiagnostic.itk?.culture_recommandee && (
                      <p className="text-xs text-gray-600 font-medium">
                        Culture recommandée : <span className="font-black text-[#D4A373]">{dernierDiagnostic.itk.culture_recommandee}</span>
                      </p>
                    )}
                  </div>
                </div>
              )}

              <div className="flex gap-4">
                <button
                  onClick={() => setStep('entry')}
                  className="flex-grow bg-[#1B4332] text-white py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-md hover:bg-[#2D6A4F] transition-all"
                >
                  Fermer
                </button>
              </div>
            </MotionDiv>
          )}

          {/* STEP: SMALL FLOW - PHOTO CAPTURE */}
          {step === 'small-photos' && (
            <MotionDiv 
              key="small-photos" 
              initial={{ opacity: 0, x: 20 }} 
              animate={{ opacity: 1, x: 0 }} 
              exit={{ opacity: 0, x: -20 }}
              className="bg-white rounded-[40px] border border-gray-100 shadow-[0_4px_30px_rgba(0,0,0,0.02)] p-8 md:p-12"
            >
              <div className="flex items-center gap-3 mb-3">
                <span className="w-8 h-[2px] bg-[#D4A373]"></span>
                <span className="text-[10px] font-black uppercase tracking-[0.4em] text-[#D4A373]">Étape 1 / 3</span>
              </div>
              <div className="flex items-center gap-5 mb-8">
                <div className="w-16 h-16 bg-[#1B4332] rounded-[22px] flex items-center justify-center text-white shrink-0 shadow-lg">
                  <Camera className="w-7 h-7" />
                </div>
                <div>
                  <h3 className="font-black uppercase text-3xl md:text-4xl tracking-tighter text-[#1B4332] leading-none">Végétation<br/>Indicatrice</h3>
                  <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mt-2">Photographiez les arbres et arbustes de la parcelle (facultatif)</p>
                </div>
              </div>

              <p className="text-xs font-bold text-gray-500 leading-relaxed mb-6">
                Cadrez un arbre ou un arbuste entier (feuilles et port visibles). L'IA reconnaît 8 espèces
                indicatrices du sol (Nguer, Kad, Verek…). Sans photo, le diagnostic se fait avec les autres sources.
              </p>

              {/* capture="environment" : ouvre directement la caméra arrière sur téléphone
                  (sur ordinateur, ouvre le sélecteur de fichiers). */}
              <input
                id="photo-terrain" type="file" accept="image/*" capture="environment" className="hidden"
                onChange={(e) => { importerPhotosIA(e.target.files); e.target.value = ''; }}
              />

              {photosIA.length > 0 && (
                <div className="mb-8">
                  <ConfirmationEspeces photos={photosIA} setPhotos={setPhotosIA} />
                </div>
              )}

              <div className="flex gap-4">
                <MotionButton
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.99 }}
                  onClick={() => document.getElementById('photo-terrain')?.click()}
                  className="flex-grow py-4.5 rounded-2xl font-black uppercase text-[10px] tracking-widest flex items-center justify-center gap-3 transition-all bg-[#1B4332] text-white hover:bg-[#2D6A4F] shadow-lg"
                >
                  <Camera className="w-4 h-4"/>
                  {photosIA.length === 0 ? 'PRENDRE UNE PHOTO' : 'AJOUTER UNE PHOTO'}
                </MotionButton>
                <MotionButton
                  whileHover={{ scale: 1.02 }}
                  onClick={() => setStep('small-sensor')}
                  disabled={photosIA.some((p) => p.chargement)}
                  className="bg-[#D4A373] text-white px-8 py-4.5 rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-md hover:brightness-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {photosIA.length === 0 ? 'Passer →' : 'Suivant →'}
                </MotionButton>
              </div>
            </MotionDiv>
          )}

          {/* STEP: SMALL FLOW - BLUETOOTH SENSOR & MANUAL INPUT */}
          {step === 'small-sensor' && (
            <MotionDiv 
              key="small-sensor" 
              initial={{ opacity: 0, x: 20 }} 
              animate={{ opacity: 1, x: 0 }} 
              exit={{ opacity: 0, x: -20 }}
              className="bg-white rounded-[40px] border border-gray-100 shadow-[0_4px_30px_rgba(0,0,0,0.02)] p-8 md:p-10"
            >
              <div className="flex justify-between items-center mb-6">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-[#F8F4F0] rounded-xl flex items-center justify-center text-[#7B4B2A]">
                    <Cpu className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-black uppercase text-sm text-[#1B4332]">Capteur de Sol 8-en-1</h3>
                    <p className="text-[9px] font-black uppercase text-[#D4A373] tracking-widest">Implantez le capteur dans votre sol</p>
                  </div>
                </div>
                {sensorConnected && (
                  <span className="flex items-center gap-1.5 px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest bg-[#F0F4F2] text-[#2D6A4F] border border-[#2D6A4F]/10 animate-fadeIn">
                    <span className="w-1.5 h-1.5 bg-[#2D6A4F] rounded-full animate-pulse"></span>
                    Connecté
                  </span>
                )}
              </div>

              <div className="bg-[#FDFCF8] border border-gray-100 rounded-3xl p-6 mb-8 text-center">
                {sensorConnecting ? (
                  <div className="py-4 space-y-4">
                    <RefreshCw className="w-8 h-8 text-[#D4A373] animate-spin mx-auto" />
                    <p className="text-xs font-black uppercase tracking-widest text-[#1B4332] animate-pulse">⏳ Connexion en cours...</p>
                  </div>
                ) : !sensorConnected ? (
                  <div className="py-4 space-y-4">
                    <p className="text-gray-500 font-medium text-xs">Veuillez allumer le bluetooth de la sonde pour synchroniser les données chimiques.</p>
                    <div className="relative inline-block">
                      <div className="radar-wave"></div>
                      <MotionButton 
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => {
                          setSensorConnecting(true);
                          setTimeout(() => {
                            setSensorConnecting(false);
                            setSensorConnected(true);
                          }, 1500);
                        }}
                        className="relative z-10 bg-[#D4A373] text-white px-6 py-3 rounded-xl font-black text-[9px] uppercase tracking-widest shadow"
                      >
                        Connecter la Sonde
                      </MotionButton>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-left animate-fadeIn">
                    <div className="bg-white p-4 rounded-2xl border border-gray-50">
                      <span className="text-[8px] font-black text-gray-400 uppercase">pH</span>
                      <p className="text-xl font-black text-[#1B4332] mt-0.5">{manual.ph}</p>
                    </div>
                    <div className="bg-white p-4 rounded-2xl border border-gray-50">
                      <span className="text-[8px] font-black text-gray-400 uppercase">Humidité</span>
                      <p className="text-xl font-black text-[#1B4332] mt-0.5">{manual.humidity}%</p>
                    </div>
                    <div className="bg-white p-4 rounded-2xl border border-gray-50">
                      <span className="text-[8px] font-black text-gray-400 uppercase">Conductivité</span>
                      <p className="text-xl font-black text-[#2D6A4F] mt-0.5">{manual.cond} mS/cm</p>
                    </div>
                  </div>
                )}
              </div>

              <div className="relative flex py-2 items-center mb-6">
                <div className="flex-grow border-t border-gray-100"></div>
                <span className="flex-shrink mx-4 text-[9px] font-black text-gray-400 uppercase tracking-widest">Ou Saisie Manuelle</span>
                <div className="flex-grow border-t border-gray-100"></div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-8">
                <div className="space-y-1">
                  <label className="text-[8px] font-black text-gray-400 uppercase">pH</label>
                  <input value={manual.ph} onChange={e=>setManual({...manual, ph:e.target.value})} className="w-full bg-[#FDFCF8] border border-gray-100 focus:border-[#D4A373] focus:ring-1 focus:ring-[#D4A373] rounded-xl px-4 py-3 outline-none text-xs font-black text-[#1B4332]" />
                </div>
                <div className="space-y-1">
                  <label className="text-[8px] font-black text-gray-400 uppercase">Humidité (%)</label>
                  <input value={manual.humidity} onChange={e=>setManual({...manual, humidity:e.target.value})} className="w-full bg-[#FDFCF8] border border-gray-100 focus:border-[#D4A373] focus:ring-1 focus:ring-[#D4A373] rounded-xl px-4 py-3 outline-none text-xs font-black text-[#1B4332]" />
                </div>
                <div className="space-y-1">
                  <label className="text-[8px] font-black text-gray-400 uppercase">Azote N (mg/kg)</label>
                  <input value={manual.n} onChange={e=>setManual({...manual, n:e.target.value})} className="w-full bg-[#FDFCF8] border border-gray-100 focus:border-[#D4A373] focus:ring-1 focus:ring-[#D4A373] rounded-xl px-4 py-3 outline-none text-xs font-black text-[#1B4332]" />
                </div>
                <div className="space-y-1">
                  <label className="text-[8px] font-black text-gray-400 uppercase">Phosphore P (mg/kg)</label>
                  <input value={manual.p} onChange={e=>setManual({...manual, p:e.target.value})} className="w-full bg-[#FDFCF8] border border-gray-100 focus:border-[#D4A373] focus:ring-1 focus:ring-[#D4A373] rounded-xl px-4 py-3 outline-none text-xs font-black text-[#1B4332]" />
                </div>
                <div className="space-y-1">
                  <label className="text-[8px] font-black text-gray-400 uppercase">Potassium K (mg/kg)</label>
                  <input value={manual.k} onChange={e=>setManual({...manual, k:e.target.value})} className="w-full bg-[#FDFCF8] border border-gray-100 focus:border-[#D4A373] focus:ring-1 focus:ring-[#D4A373] rounded-xl px-4 py-3 outline-none text-xs font-black text-[#1B4332]" />
                </div>
                <div className="space-y-1">
                  <label className="text-[8px] font-black text-gray-400 uppercase">Conductivité (mS/cm)</label>
                  <input value={manual.cond} onChange={e=>setManual({...manual, cond:e.target.value})} className="w-full bg-[#FDFCF8] border border-gray-100 focus:border-[#D4A373] focus:ring-1 focus:ring-[#D4A373] rounded-xl px-4 py-3 outline-none text-xs font-black text-[#1B4332]" />
                </div>
              </div>

              {/* Champs requis pour l'Agent Pédologique + l'ITK (surface, texture) —
                  absents du capteur, saisis manuellement ici faute d'étape dédiée en amont. */}
              <div className="relative flex py-2 items-center mb-6">
                <div className="flex-grow border-t border-gray-100"></div>
                <span className="flex-shrink mx-4 text-[9px] font-black text-gray-400 uppercase tracking-widest">Test Pédologique & Parcelle</span>
                <div className="flex-grow border-t border-gray-100"></div>
              </div>
              <div className="grid grid-cols-2 gap-4 mb-8">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[8px] font-black text-gray-400 uppercase">Texture au toucher</label>
                    <button
                      type="button"
                      onClick={() => setLabStepModal(['boudin', 'boule', 'trace'])}
                      className="text-[8px] font-black uppercase tracking-widest text-[#7B4B2A] hover:text-[#1B4332] underline underline-offset-2 flex-shrink-0"
                    >
                      Comment faire ce test ?
                    </button>
                  </div>
                  <select
                    value={textureManuelle}
                    onChange={e => setTextureManuelle(e.target.value as any)}
                    className="w-full bg-[#FDFCF8] border border-gray-100 focus:border-[#D4A373] focus:ring-1 focus:ring-[#D4A373] rounded-xl px-4 py-3 outline-none text-xs font-black text-[#1B4332]"
                  >
                    {parcours === 'grande' && <option value="">Test non réalisé</option>}
                    <option value="sableux">Sableux</option>
                    <option value="limoneux">Limoneux</option>
                    <option value="argileux">Argileux</option>
                    <option value="sablo-argileux">Sablo-argileux</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[8px] font-black text-gray-400 uppercase">Surface parcelle (m²)</label>
                  <input
                    type="number"
                    value={surfaceM2}
                    onChange={e => setSurfaceM2(e.target.value)}
                    className="w-full bg-[#FDFCF8] border border-gray-100 focus:border-[#D4A373] focus:ring-1 focus:ring-[#D4A373] rounded-xl px-4 py-3 outline-none text-xs font-black text-[#1B4332]"
                  />
                </div>
              </div>

              <div className="flex gap-4">
                <button
                  onClick={() => setStep(etapePhotos)}
                  className="bg-white border border-gray-100 hover:bg-gray-50 text-gray-600 px-6 py-4 rounded-xl font-black text-[10px] uppercase tracking-widest shadow-sm"
                >
                  Retour
                </button>
                <MotionButton
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setStep('small-pedologie')}
                  className="flex-grow bg-[#1B4332] text-white py-4 rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-[#2D6A4F] transition-all shadow-md flex items-center justify-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  CONTINUER
                </MotionButton>
              </div>
            </MotionDiv>
          )}

          {/* STEP: SMALL FLOW - TESTS PEDOLOGIQUES COMPLEMENTAIRES (methodologie section 4.4)
              Tous optionnels ("si l'utilisateur decide de le faire") : chaque test rempli
              alimente l'Agent Pedologique et fait remonter niveau_confiance (voir
              pedologique_agent.py). texture_manuelle deja saisie a l'etape precedente. */}
          {step === 'small-pedologie' && (
            <MotionDiv
              key="small-pedologie"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="bg-white rounded-[40px] border border-gray-100 shadow-[0_4px_30px_rgba(0,0,0,0.02)] p-8 md:p-10"
            >
              <div className="flex items-center gap-3 mb-2">
                <div className="w-10 h-10 bg-[#F8F4F0] rounded-xl flex items-center justify-center text-[#7B4B2A]">
                  <Microscope className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black uppercase text-sm text-[#1B4332]">Tests pédologiques complémentaires</h3>
                  <p className="text-[9px] font-black uppercase text-[#D4A373] tracking-widest">Optionnel — plus tu en fais, plus le diagnostic est fiable</p>
                </div>
              </div>
              <p className="text-xs text-gray-500 font-medium mb-8 leading-relaxed">
                Ces 4 tests confirment ou affinent la texture au toucher déjà indiquée. Passe ceux que tu ne peux pas faire maintenant — le diagnostic reste possible, juste avec un niveau de confiance plus prudent.
              </p>
              {textureManuelle === '' && (
                <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-2xl p-4 mb-6">
                  <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                  <p className="text-xs font-bold text-amber-800 leading-relaxed">
                    Texture au toucher « non réalisée » : le test pédologique ne sera pas utilisé (ces 4 tests
                    complètent la texture au toucher). Revenez à l'étape précédente pour l'indiquer.
                  </p>
                </div>
              )}

              <div className="space-y-6">
                {/* Tutoriels (objectif/méthode/résultats) déplacés dans le composant
                    partagé components/LabSteps.tsx (2026-10-02) — avant, ce texte était
                    dupliqué ici en version reformulée, séparément de LAB_STEPS dans
                    KnowledgePage.tsx. "Comment faire ce test ?" ouvre la même modale
                    que le test est présent ou non dans l'ancien Laboratoire de poche
                    (ressuyage y était absent, il est maintenant dans la source commune). */}
                <div className="bg-[#FDFCF8] border border-gray-100 rounded-3xl p-6">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <p className="text-xs font-black uppercase text-[#1B4332]">1. Test de la bouteille (sédimentation)</p>
                    <button type="button" onClick={() => setLabStepModal(['bouteille'])} className="text-[9px] font-black uppercase tracking-widest text-[#7B4B2A] hover:text-[#1B4332] underline underline-offset-2 flex-shrink-0">
                      Comment faire ce test ?
                    </button>
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      type="number" placeholder="% argile estimé (ex: 25)" value={sedimentationPct}
                      onChange={e => setSedimentationPct(e.target.value)}
                      className="flex-grow bg-white border border-gray-100 focus:border-[#D4A373] rounded-xl px-4 py-3 outline-none text-xs font-black text-[#1B4332]"
                    />
                    {sedimentationPct && (
                      <button onClick={() => setSedimentationPct('')} className="text-[9px] font-black uppercase text-gray-400 hover:text-red-500">Effacer</button>
                    )}
                  </div>
                </div>

                <div className="bg-[#FDFCF8] border border-gray-100 rounded-3xl p-6">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <p className="text-xs font-black uppercase text-[#1B4332]">2. Test d'infiltration (Porchet)</p>
                    <button type="button" onClick={() => setLabStepModal(['infiltration'])} className="text-[9px] font-black uppercase tracking-widest text-[#7B4B2A] hover:text-[#1B4332] underline underline-offset-2 flex-shrink-0">
                      Comment faire ce test ?
                    </button>
                  </div>
                  <input
                    type="number" placeholder="Vitesse estimée en mm/h" value={infiltrationMmH}
                    onChange={e => setInfiltrationMmH(e.target.value)}
                    className="w-full bg-white border border-gray-100 focus:border-[#D4A373] rounded-xl px-4 py-3 outline-none text-xs font-black text-[#1B4332]"
                  />
                </div>

                <div className="bg-[#FDFCF8] border border-gray-100 rounded-3xl p-6">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <p className="text-xs font-black uppercase text-[#1B4332]">3. Observation du ressuyage</p>
                    <button type="button" onClick={() => setLabStepModal(['ressuyage'])} className="text-[9px] font-black uppercase tracking-widest text-[#7B4B2A] hover:text-[#1B4332] underline underline-offset-2 flex-shrink-0">
                      Comment faire ce test ?
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    {(['rapide', 'moyen', 'lent'] as const).map(val => (
                      <button
                        key={val}
                        onClick={() => setRessuyage(ressuyage === val ? '' : val)}
                        className={`py-3 rounded-xl text-[10px] font-black uppercase tracking-widest border transition-all ${ressuyage === val ? 'bg-[#1B4332] text-white border-transparent' : 'bg-white text-gray-500 border-gray-100 hover:border-[#D4A373]'}`}
                      >
                        {val}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="bg-[#FDFCF8] border border-gray-100 rounded-3xl p-6">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <p className="text-xs font-black uppercase text-[#1B4332]">4. Couleur du sol</p>
                    <button type="button" onClick={() => setLabStepModal(['couleur'])} className="text-[9px] font-black uppercase tracking-widest text-[#7B4B2A] hover:text-[#1B4332] underline underline-offset-2 flex-shrink-0">
                      Comment faire ce test ?
                    </button>
                  </div>
                  <input
                    type="text" placeholder="Ex: noir foncé, rouge ocre, gris clair..." value={couleurSol}
                    onChange={e => setCouleurSol(e.target.value)}
                    className="w-full bg-white border border-gray-100 focus:border-[#D4A373] rounded-xl px-4 py-3 outline-none text-xs font-black text-[#1B4332]"
                  />
                </div>
              </div>

              <div className="mt-8 flex items-start gap-3 bg-[#F0F4F2] border border-[#2D6A4F]/10 rounded-2xl p-4">
                <MapPin className="w-5 h-5 text-[#2D6A4F] flex-shrink-0 mt-0.5" />
                <p className="text-xs font-bold text-[#1B4332] leading-relaxed">
                  Au lancement, votre navigateur va demander la localisation. Acceptez : elle sert à récupérer
                  les données de sol (SoilGrids) de votre parcelle. Sans elle, un point par défaut du bassin
                  arachidier est utilisé.
                </p>
              </div>

              <div className="flex gap-4 mt-4">
                <button
                  onClick={() => setStep('small-sensor')}
                  className="bg-white border border-gray-100 hover:bg-gray-50 text-gray-600 px-6 py-4 rounded-xl font-black text-[10px] uppercase tracking-widest shadow-sm"
                >
                  Retour
                </button>
                <MotionButton
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={lancerDiagnostic}
                  className="flex-grow bg-[#1B4332] text-white py-4 rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-[#2D6A4F] transition-all shadow-md flex items-center justify-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  LANCER LE DIAGNOSTIC
                </MotionButton>
              </div>
            </MotionDiv>
          )}

          {/* STEP: SMALL FLOW - LOADER (ANALYSE EN COURS) */}
          {step === 'small-loading' && (
            <MotionDiv 
              key="small-loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="bg-white rounded-[40px] border border-gray-100 p-8 md:p-12 shadow-[0_4px_30px_rgba(0,0,0,0.02)] max-w-lg mx-auto text-center space-y-8"
            >
              <div className="relative w-24 h-24 mx-auto flex items-center justify-center bg-[#FDFCF8] rounded-full border border-gray-50 shadow-inner">
                <div className="absolute inset-0 border-4 border-gray-100 rounded-full"></div>
                <div className="absolute inset-0 border-4 border-t-[#D4A373] rounded-full animate-spin"></div>
                <Zap className="w-8 h-8 text-[#1B4332] animate-pulse" />
              </div>

              <div>
                <h3 className="text-3xl font-black text-[#1B4332] uppercase tracking-tighter">⚡ ANALYSE EN COURS...</h3>
                <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mt-1">Calcul des recommandations agronomiques</p>
              </div>

              <div className="space-y-4 text-left max-w-sm mx-auto bg-[#FDFCF8] p-6 rounded-3xl border border-gray-50 text-xs uppercase font-black">
                {/* Étape 1 : SoilGrids + test pédologique */}
                {fusionProgress < 35 ? (
                  <div className="flex items-center gap-3 text-gray-500 animate-pulse">
                    <RefreshCw className="w-4 h-4 animate-spin text-[#D4A373]" />
                    <span>Interrogation SoilGrids & test pédologique...</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-3 text-[#2D6A4F]">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>SoilGrids & pédologique reçus</span>
                  </div>
                )}

                {/* Étape 2 : Données du capteur */}
                {fusionProgress < 35 ? (
                  <div className="flex items-center gap-3 text-gray-300">
                    <span className="w-4 h-4 border border-gray-200 rounded-full flex items-center justify-center text-[8px] font-black">2</span>
                    <span>Attente des résultats du capteur...</span>
                  </div>
                ) : fusionProgress < 70 ? (
                  <div className="flex items-center gap-3 text-gray-500 animate-pulse">
                    <RefreshCw className="w-4 h-4 animate-spin text-[#D4A373]" />
                    <span>Fusion des sources (Agent de fusion)...</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-3 text-[#2D6A4F]">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Capteur synchronisé → pH {manual.ph} & NPK reçus</span>
                  </div>
                )}

                {/* Étape 3 : ITK */}
                {fusionProgress < 70 ? (
                  <div className="flex items-center gap-3 text-gray-300">
                    <span className="w-4 h-4 border border-gray-200 rounded-full flex items-center justify-center text-[8px] font-black">3</span>
                    <span>Génération de l'itinéraire technique...</span>
                  </div>
                ) : fusionProgress < 100 ? (
                  <div className="flex items-center gap-3 text-gray-500 animate-pulse">
                    <RefreshCw className="w-4 h-4 animate-spin text-[#D4A373]" />
                    <span>Culture, fertilisation, irrigation, semis...</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-3 text-[#2D6A4F]">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Itinéraire technique généré</span>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="w-full bg-gray-100 h-2.5 rounded-full overflow-hidden shadow-inner">
                  <div className="bg-[#D4A373] h-full transition-all duration-300" style={{ width: `${fusionProgress}%` }}></div>
                </div>
                <div className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{fusionProgress}%</div>
              </div>
            </MotionDiv>
          )}

          {/* STEP: SMALL FLOW - RÉSULTAT ANALYSE */}
          {step === 'small-result' && (
            <MotionDiv 
              key="small-result"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-10"
            >
              {/* Header */}
              <div className="text-center">
                <span className="bg-[#F0F4F2] text-[#2D6A4F] px-4 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest border border-[#2D6A4F]/10">
                  Diagnostic Complété
                </span>
                <h2 className="text-5xl font-black uppercase tracking-tighter text-[#1B4332] mt-4">Analyse Finale</h2>
              </div>

              {positionRepli && (
                <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-2xl p-5">
                  <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                  <p className="text-xs font-bold text-amber-800 leading-relaxed">
                    Position non utilisée : les données SoilGrids correspondent à un point par défaut du bassin
                    arachidier, pas à votre parcelle. Activez la localisation du navigateur, puis relancez le diagnostic.
                  </p>
                </div>
              )}

              {/* Nouvelle mesure conseillée par l'Agent de fusion (désaccord fort / non arbitré). */}
              {diagnosticData?.fusion?.fusion?.recommandation && (
                <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-2xl p-5">
                  <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                  <p className="text-xs font-bold text-amber-800 leading-relaxed">{diagnosticData.fusion.fusion.recommandation}</p>
                </div>
              )}

              {/* Végétation indicatrice réellement utilisée par la fusion (Agent Drone/IA). */}
              {diagnosticData?.fusion?.drone_ia && (
                <div className="flex items-start gap-3 bg-white border border-gray-100 rounded-2xl p-5">
                  <Sprout className="w-5 h-5 text-[#2D6A4F] flex-shrink-0 mt-0.5" />
                  <p className="text-xs font-bold text-gray-700 leading-relaxed">
                    Végétation indicatrice : <span className="italic">{joliNom(diagnosticData.fusion.drone_ia.espece_identifiee)}</span>
                    {NOMS_WOLOF[diagnosticData.fusion.drone_ia.espece_identifiee] ? ` (${NOMS_WOLOF[diagnosticData.fusion.drone_ia.espece_identifiee]})` : ''}
                    {' · '}{diagnosticData.fusion.drone_ia.nb_photos} photo{diagnosticData.fusion.drone_ia.nb_photos > 1 ? 's' : ''}
                    {' · '}{diagnosticData.fusion.drone_ia.texture?.classe
                      ? `indique un sol ${diagnosticData.fusion.drone_ia.texture.classe.replace(/_/g, ' ')}`
                      : "n'indique pas de type de sol"}
                    {' · confiance '}{diagnosticData.fusion.drone_ia.niveau_confiance}
                    {diagnosticData.fusion.drone_ia.confirmee_par_utilisateur && (
                      <span className="block text-[#7B4B2A] mt-1">Espèce confirmée par l'utilisateur (l'IA proposait une autre espèce).</span>
                    )}
                  </p>
                </div>
              )}
              {photosIA.length > 0 && !diagnosticData?.fusion?.drone_ia && (
                <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-2xl p-5">
                  <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                  <p className="text-xs font-bold text-amber-800 leading-relaxed">
                    Vos photos n'ont pas été utilisées : aucune espèce confirmée avec une confiance suffisante.
                  </p>
                </div>
              )}

              {/* Bento Grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">

                {/* Result Block: Soil Type (donnees reelles POST /api/diagnostic/fusion) */}
                <div className="bg-[#1B4332] rounded-[35px] p-8 md:p-10 text-white md:col-span-2 relative overflow-hidden flex flex-col justify-between h-[240px] shadow-lg">
                  <div className="absolute top-[-30px] right-[-30px] opacity-[0.03] pointer-events-none">
                    <Microscope className="w-64 h-64 text-white" />
                  </div>
                  <div className="flex justify-between items-start z-10">
                    <span className="text-[8px] font-black uppercase tracking-widest opacity-40">Texture Diagnostiquée</span>
                    <span className="flex items-center gap-1.5 px-3 py-1 bg-white/10 rounded-full text-[8px] font-black uppercase tracking-widest border border-white/5">
                      CONFIANCE : {diagnosticData?.fusion?.fusion?.niveau_confiance_final?.toUpperCase() || 'N/A'} {diagnosticData?.fusion?.fusion?.niveau_confiance_final === 'eleve' ? '✅' : ''}
                    </span>
                  </div>
                  <div className="z-10">
                    <h3 className="text-4xl md:text-5xl font-black uppercase tracking-tighter leading-none">
                      SOL : {(diagnosticData?.fusion?.fusion?.texture_finale || 'inconnu').toUpperCase()}
                    </h3>
                    <p className="text-[10px] font-black uppercase tracking-widest text-[#D4A373] mt-2">
                      Sources : {(diagnosticData?.fusion?.fusion?.sources_utilisees || [])
                        .map((s: string) => s === 'drone_ia'
                          ? `végétation (${diagnosticData?.fusion?.drone_ia?.nb_photos ?? 0} photo${(diagnosticData?.fusion?.drone_ia?.nb_photos ?? 0) > 1 ? 's' : ''})`
                          : (NOM_SOURCE[s] || s).toLowerCase().replace('soilgrids', 'SoilGrids'))
                        .join(', ') || 'aucune'}
                    </p>
                  </div>
                </div>

                {/* Result Block: Confidence Indexes (par source, niveau categoriel reel — pas de faux pourcentage) */}
                <div className="bg-white/40 dark:bg-black/40 backdrop-blur-xl rounded-[35px] border border-white/20 dark:border-white/5 shadow-[0_4px_30px_rgba(0,0,0,0.02)] p-8 flex flex-col justify-between h-[240px] text-gray-900 dark:text-white transition-colors duration-300">
                  <span className="text-[8px] font-black text-gray-400 dark:text-gray-500 uppercase tracking-widest">Indices de Confiance (par source)</span>
                  <div className="space-y-1.5 text-[10px] font-black text-[#1B4332] dark:text-white/80 uppercase">
                    <div className="flex justify-between"><span>Végétation (IA) :</span> <span className="text-[#2D6A4F]">{diagnosticData?.fusion?.drone_ia?.niveau_confiance || '—'}</span></div>
                    <div className="flex justify-between"><span>SoilGrids :</span> <span className="text-[#2D6A4F]">{diagnosticData?.fusion?.soilgrids?.niveau_confiance || '—'}</span></div>
                    <div className="flex justify-between"><span>Pédologique :</span> <span className="text-[#2D6A4F]">{diagnosticData?.fusion?.pedologique?.niveau_confiance || '—'}</span></div>
                    <div className="flex justify-between"><span>Capteur :</span> <span className="text-[#2D6A4F]">{diagnosticData?.fusion?.capteur?.niveau_confiance || '—'}</span></div>
                  </div>
                  <div className="text-[8px] font-black text-gray-400 dark:text-gray-500 uppercase pt-2 border-t border-gray-50 dark:border-gray-800 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#2D6A4F]" /> Capteur (mesure locale) : pH {manual.ph} • Hum. {manual.humidity}%
                  </div>
                </div>

                {/* Visual Indicators: pH Gauge & NPK Charts */}
                <div className="bg-white/40 dark:bg-black/40 backdrop-blur-xl border border-white/20 dark:border-white/5 rounded-[45px] p-8 shadow-lg md:col-span-3 grid grid-cols-1 md:grid-cols-2 gap-8 text-gray-900 dark:text-white transition-colors duration-300">
                  {/* Left Column: pH Meter Dial */}
                  <div className="flex flex-col justify-between items-center text-center p-6 bg-white/50 dark:bg-black/20 rounded-3xl border border-white/10 dark:border-white/5">
                    <span className="text-[8px] font-black text-gray-400 dark:text-gray-500 uppercase tracking-widest block mb-1">pH retenu</span>
                    <span className="text-[8px] font-bold text-gray-400 dark:text-gray-500 block mb-4">
                      {phFusion?.source === 'soilgrids' ? 'Source : SoilGrids' : phFusion?.source === 'capteur' ? 'Source : capteur (SoilGrids indisponible)' : ''}
                      {phFusion?.ph_capteur != null && phFusion?.source === 'soilgrids'
                        ? ` · capteur ${phFusion.ph_capteur}${phFusion.niveau_desaccord ? ` (écart ${phFusion.ecart}, ${NIVEAU_DESACCORD[phFusion.niveau_desaccord]})` : ''}`
                        : ''}
                    </span>
                    
                    <div className="relative w-full max-w-[200px] flex justify-center items-center">
                      <svg viewBox="0 0 160 100" className="w-full">
                        <defs>
                          <linearGradient id="phGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                            <stop offset="0%" stopColor="#EF4444" />
                            <stop offset="40%" stopColor="#F59E0B" />
                            <stop offset="60%" stopColor="#10B981" />
                            <stop offset="80%" stopColor="#3B82F6" />
                            <stop offset="100%" stopColor="#8B5CF6" />
                          </linearGradient>
                        </defs>
                        {/* Arc background */}
                        <path d="M 20 80 A 60 60 0 0 1 140 80" fill="none" stroke="#E5E7EB" strokeWidth="10" strokeLinecap="round" className="opacity-20 dark:opacity-10" />
                        {/* Arc color gradient */}
                        <path d="M 20 80 A 60 60 0 0 1 140 80" fill="none" stroke="url(#phGradient)" strokeWidth="10" strokeLinecap="round" />
                        {/* Needle center */}
                        <circle cx="80" cy="80" r="5" fill="#1B4332" className="dark:fill-white" />
                        {/* Needle indicator */}
                        <line x1="80" y1="80" x2="80" y2="30" stroke="#1B4332" strokeWidth="3.5" strokeLinecap="round" className="dark:stroke-white transition-all duration-[1500ms]" style={{
                          transform: `rotate(${-90 + ((phRetenu ?? 7) / 14) * 180}deg)`,
                          transformOrigin: '80px 80px'
                        }} />
                      </svg>
                      <div className="absolute bottom-1 text-center">
                        <span className="text-3xl font-black text-[#1B4332] dark:text-white">{phRetenu != null ? phRetenu.toFixed(1) : '—'}</span>
                        <span className="text-[8px] font-black text-gray-400 dark:text-gray-500 block uppercase tracking-wider mt-0.5">
                          {phRetenu == null ? 'Non disponible' : phRetenu < 6 ? 'Acide' : phRetenu <= 7.2 ? 'Neutre / Idéal' : 'Alcalin'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right Column: NPK Circular Indicators */}
                  <div className="flex flex-col justify-between items-center text-center p-6 bg-white/50 dark:bg-black/20 rounded-3xl border border-white/10 dark:border-white/5">
                    <span className="text-[8px] font-black text-gray-400 dark:text-gray-500 uppercase tracking-widest block mb-4">Statut Nutritif NPK</span>
                    
                    <div className="flex justify-around items-center w-full gap-2 py-4">
                      {/* N - Azote */}
                      <div className="text-center space-y-2">
                        <div className="relative w-16 h-16 mx-auto">
                          <svg viewBox="0 0 64 64" className="w-full h-full transform -rotate-90">
                            <circle cx="32" cy="32" r="24" fill="none" stroke="#E5E7EB" strokeWidth="5" className="opacity-20 dark:opacity-10" />
                            <circle cx="32" cy="32" r="24" fill="none" stroke="#10B981" strokeWidth="5" strokeDasharray="150.8" strokeDashoffset={150.8 - (Math.min(100, Math.round(((parseFloat(manual.n) || 40) / 60) * 100)) / 100) * 150.8} strokeLinecap="round" className="transition-all duration-[1500ms]" />
                          </svg>
                          <div className="absolute inset-0 flex items-center justify-center text-[11px] font-black text-[#1B4332] dark:text-white">N</div>
                        </div>
                        <div>
                          <span className="text-[10px] font-black text-[#1B4332] dark:text-white block">{manual.n} mg/kg</span>
                          <span className="text-[8px] font-bold text-gray-400 dark:text-gray-500 block uppercase">Azote</span>
                        </div>
                      </div>

                      {/* P - Phosphore */}
                      <div className="text-center space-y-2">
                        <div className="relative w-16 h-16 mx-auto">
                          <svg viewBox="0 0 64 64" className="w-full h-full transform -rotate-90">
                            <circle cx="32" cy="32" r="24" fill="none" stroke="#E5E7EB" strokeWidth="5" className="opacity-20 dark:opacity-10" />
                            <circle cx="32" cy="32" r="24" fill="none" stroke="#F59E0B" strokeWidth="5" strokeDasharray="150.8" strokeDashoffset={150.8 - (Math.min(100, Math.round(((parseFloat(manual.p) || 20) / 40) * 100)) / 100) * 150.8} strokeLinecap="round" className="transition-all duration-[1500ms]" />
                          </svg>
                          <div className="absolute inset-0 flex items-center justify-center text-[11px] font-black text-[#1B4332] dark:text-white">P</div>
                        </div>
                        <div>
                          <span className="text-[10px] font-black text-[#1B4332] dark:text-white block">{manual.p} mg/kg</span>
                          <span className="text-[8px] font-bold text-gray-400 dark:text-gray-500 block uppercase">Phosphore</span>
                        </div>
                      </div>

                      {/* K - Potassium */}
                      <div className="text-center space-y-2">
                        <div className="relative w-16 h-16 mx-auto">
                          <svg viewBox="0 0 64 64" className="w-full h-full transform -rotate-90">
                            <circle cx="32" cy="32" r="24" fill="none" stroke="#E5E7EB" strokeWidth="5" className="opacity-20 dark:opacity-10" />
                            <circle cx="32" cy="32" r="24" fill="none" stroke="#6366F1" strokeWidth="5" strokeDasharray="150.8" strokeDashoffset={150.8 - (Math.min(100, Math.round(((parseFloat(manual.k) || 30) / 50) * 100)) / 100) * 150.8} strokeLinecap="round" className="transition-all duration-[1500ms]" />
                          </svg>
                          <div className="absolute inset-0 flex items-center justify-center text-[11px] font-black text-[#1B4332] dark:text-white">K</div>
                        </div>
                        <div>
                          <span className="text-[10px] font-black text-[#1B4332] dark:text-white block">{manual.k} mg/kg</span>
                          <span className="text-[8px] font-bold text-gray-400 dark:text-gray-500 block uppercase">Potassium</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Agricultural Itinerary (ITK) */}
                <div className="bg-white rounded-[45px] border border-gray-100 shadow-[0_4px_30px_rgba(0,0,0,0.02)] p-8 md:p-10 md:col-span-3 space-y-8">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-[#F0F4F2] rounded-xl flex items-center justify-center text-[#2D6A4F]">
                      <Sprout className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-black uppercase text-sm text-[#1B4332]">🌱 Itinéraire Technique</h4>
                      <p className="text-[9px] font-black uppercase tracking-widest text-gray-400">ISRA Speculations</p>
                    </div>
                  </div>

                  <div className="p-6 rounded-3xl border border-gray-50 bg-[#FDFCF8]/50 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                    <div>
                      <span className="text-[8px] font-black text-[#D4A373] uppercase tracking-wider">Spéculation retenue</span>
                      <h4 className="text-3xl font-black text-[#1B4332] uppercase tracking-tighter mt-1">
                        {diagnosticData?.itk?.culture_choisie?.nom?.toUpperCase() || '—'}
                      </h4>
                      <p className="text-xs font-semibold text-gray-400 mt-1">
                        Score de compatibilité : {Math.round((diagnosticData?.itk?.culture_choisie?.score_compatibilite || 0) * 100)}%
                      </p>
                    </div>
                  </div>

                  {/* ITK Breakdown — donnees reelles POST /api/itk */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="p-6 bg-white rounded-3xl border border-gray-50 shadow-sm relative">
                      <span className="text-[8px] font-black text-[#2D6A4F] uppercase tracking-widest">💧 Irrigation</span>
                      {diagnosticData?.itk?.irrigation ? (
                        <div className="text-[10px] font-black text-gray-600 uppercase space-y-1 mt-3">
                          <div className="flex justify-between"><span>ETc :</span> <span className="text-[#1B4332]">{diagnosticData.itk.irrigation.etc_mm} mm</span></div>
                          <div className="flex justify-between"><span>Besoin net :</span> <span className="text-[#1B4332]">{diagnosticData.itk.irrigation.besoin_net_mm} mm</span></div>
                          <div className="flex justify-between"><span>Volume net :</span> <span className="text-[#1B4332]">{diagnosticData.itk.irrigation.volume_net_l} L</span></div>
                          <div className="flex justify-between"><span>Volume brut :</span> <span className="text-[#1B4332]">{diagnosticData.itk.irrigation.volume_brut_l} L</span></div>
                        </div>
                      ) : (
                        <p className="text-[10px] font-bold text-gray-400 uppercase mt-3">Indisponible (voir erreurs)</p>
                      )}
                      {diagnosticData?.itk?.videos?.irrigation && (
                        <a
                          href={diagnosticData.itk.videos.irrigation.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={diagnosticData.itk.videos.irrigation.titre}
                          className="mt-3 flex items-center gap-1 text-[9px] font-black uppercase tracking-widest px-3 py-1.5 rounded-full bg-[#2D6A4F]/10 text-[#2D6A4F] hover:bg-[#2D6A4F]/20 transition-colors max-w-full"
                        >
                          <span className="truncate">🎥 {diagnosticData.itk.videos.irrigation.titre}</span>
                        </a>
                      )}
                    </div>
                    <div className="p-6 bg-white rounded-3xl border border-gray-50 shadow-sm relative">
                      <span className="text-[8px] font-black text-[#7B4B2A] uppercase tracking-widest">🌿 Fertilisation</span>
                      {diagnosticData?.itk?.fertilisation?.type_recommandation === 'quantitative' ? (
                        <div className="text-[10px] font-black text-gray-600 uppercase space-y-1 mt-3">
                          {Object.entries(diagnosticData.itk.fertilisation.deficits_kg_ha || {}).map(([nutriment, d]: [string, any]) => (
                            <div key={nutriment} className="flex justify-between"><span>{nutriment} :</span> <span className="text-[#1B4332]">{d.deficit_kg_ha} kg/ha</span></div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[10px] text-gray-500 font-semibold leading-relaxed mt-3 normal-case">
                          {diagnosticData?.itk?.fertilisation?.mention || 'Recommandation indisponible.'}
                        </p>
                      )}
                      {diagnosticData?.itk?.videos?.fertilisation && (
                        <a
                          href={diagnosticData.itk.videos.fertilisation.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={diagnosticData.itk.videos.fertilisation.titre}
                          className="mt-3 flex items-center gap-1 text-[9px] font-black uppercase tracking-widest px-3 py-1.5 rounded-full bg-[#7B4B2A]/10 text-[#7B4B2A] hover:bg-[#7B4B2A]/20 transition-colors max-w-full"
                        >
                          <span className="truncate">🎥 {diagnosticData.itk.videos.fertilisation.titre}</span>
                        </a>
                      )}
                    </div>
                    <div className="p-6 bg-white rounded-3xl border border-gray-50 shadow-sm relative flex flex-col justify-between">
                      <div>
                        <span className="text-[8px] font-black text-[#D4A373] uppercase tracking-widest">🌾 Semis</span>
                        {diagnosticData?.itk?.semis ? (
                          <>
                            <h5 className="font-black text-xs uppercase tracking-tight text-[#1B4332] mt-3">{diagnosticData.itk.semis.n_plants?.toLocaleString()} plants</h5>
                            <p className="text-[10px] text-gray-500 font-medium leading-relaxed mt-1">
                              {diagnosticData.itk.semis.quantite_semences_kg} kg de semences pour {diagnosticData.itk.semis.surface_m2} m² (densité {diagnosticData.itk.semis.densite_recommandee_ha?.toLocaleString()}/ha).
                            </p>
                          </>
                        ) : (
                          <p className="text-[10px] font-bold text-gray-400 uppercase mt-3">Indisponible</p>
                        )}
                        {diagnosticData?.itk?.videos?.semis && (
                          <a
                            href={diagnosticData.itk.videos.semis.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={diagnosticData.itk.videos.semis.titre}
                            className="mt-3 flex items-center gap-1 text-[9px] font-black uppercase tracking-widest px-3 py-1.5 rounded-full bg-[#D4A373]/10 text-[#D4A373] hover:bg-[#D4A373]/20 transition-colors max-w-full"
                          >
                            <span className="truncate">🎥 {diagnosticData.itk.videos.semis.titre}</span>
                          </a>
                        )}
                      </div>
                    </div>
                  </div>

                  {diagnosticData?.itk?.validation?.incoherences?.length > 0 && (
                    <div className="p-6 rounded-3xl border border-amber-100 bg-amber-50 text-amber-800">
                      <span className="text-[8px] font-black uppercase tracking-widest">⚠️ Incohérences détectées par l'Agent de validation</span>
                      <ul className="mt-2 space-y-1 text-[10px] font-bold">
                        {diagnosticData.itk.validation.incoherences.map((inc: any, i: number) => (
                          <li key={i}>• {inc.detail}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

              </div>

              {/* Action Buttons */}
              <div className="mt-12 flex flex-wrap gap-4 justify-center">
                <MotionButton 
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => setStep('small-labo')}
                  className="bg-[#1B4332] text-white px-8 py-4.5 rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-md hover:bg-[#2D6A4F] transition-all flex items-center gap-2"
                >
                  <Microscope className="w-4 h-4 text-[#D4A373]" /> 🔬 Labo de poche
                </MotionButton>
                <MotionButton 
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
                  className="bg-white border border-gray-100 px-8 py-4.5 rounded-2xl font-black text-[10px] uppercase tracking-widest text-gray-500 hover:text-gray-900 transition-all flex items-center gap-2 shadow-sm"
                >
                  <FileText className="w-4 h-4" /> Rapport PDF
                </MotionButton>
                <MotionButton
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => navigate('/chat', { state: { diagnosticData } })}
                  className="bg-white border border-gray-100 px-8 py-4.5 rounded-2xl font-black text-[10px] uppercase tracking-widest text-[#D4A373] hover:bg-[#1B4332]/5 transition-all flex items-center gap-2 shadow-sm"
                >
                  <Bot className="w-4 h-4" /> AgriBot
                </MotionButton>
              </div>

              <div className="text-center pt-6">
                <button 
                  onClick={() => { setStep('entry'); resetSmallFlow(); }}
                  className="text-[9px] font-black uppercase tracking-widest text-gray-400 hover:text-gray-900 transition-colors"
                >
                  ← Revenir à l'accueil
                </button>
              </div>
            </MotionDiv>
          )}

          {/* STEP: SMALL FLOW - ANOMALY (DONNÉES INCOHÉRENTES) */}
          {step === 'small-anomaly' && (
            <MotionDiv 
              key="small-anomaly"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="max-w-2xl mx-auto mt-6 bg-white rounded-[40px] border border-red-50 p-12 text-center shadow-xl"
            >
              <div className="w-20 h-20 bg-red-50 rounded-full flex items-center justify-center text-red-500 mx-auto mb-6">
                <AlertTriangle className="w-10 h-10 animate-bounce" />
              </div>
              <h2 className="text-3xl font-black uppercase tracking-tighter text-[#1B4332] mb-4">⚠️ Sources en désaccord</h2>
              {/* Vraies divergences retournées par l'Agent de fusion (fusion.divergences),
                  plus de déclenchement fictif sur ph=7.5/n=100. */}
              <div className="bg-[#FDFCF8] p-5 rounded-2xl border border-gray-50 text-left max-w-sm mx-auto mb-6 text-xs font-bold text-gray-600 uppercase space-y-3">
                {(diagnosticData?.fusion?.fusion?.divergences || []).map((div: any, i: number) => (
                  <div key={i} className="space-y-1">
                    <div className="text-[#1B4332]">
                      {div.propriete === 'ph' ? 'pH' : div.propriete} — désaccord {NIVEAU_DESACCORD[div.niveau_desaccord] || div.niveau_desaccord}
                      {div.distance != null ? ` (${div.propriete === 'ph' ? 'écart' : 'distance'} ${div.distance})` : ''} :
                    </div>
                    {Object.entries(div.valeurs_par_source || {}).map(([source, valeur]: [string, any]) => (
                      <div key={source} className="flex justify-between pl-3">
                        <span>{NOM_SOURCE[source] || source} :</span> <span className="text-red-500">{String(valeur)}</span>
                      </div>
                    ))}
                    <div className="text-[9px] normal-case font-semibold text-gray-500 pl-3">Retenu : {NOM_SOURCE[div.source_retenue] || div.source_retenue} — {div.raison}</div>
                  </div>
                ))}
              </div>
              <p className="text-gray-500 font-medium text-xs leading-relaxed max-w-md mx-auto mb-8">
                Le diagnostic a été calculé en appliquant la hiérarchie méthodologique
                (texture retenue : {diagnosticData?.fusion?.fusion?.texture_finale?.toUpperCase() || 'N/A'},
                confiance {diagnosticData?.fusion?.fusion?.niveau_confiance_final || 'N/A'}).
                {diagnosticData?.fusion?.fusion?.recommandation && (
                  <span className="block mt-3 font-bold text-[#7B4B2A]">{diagnosticData.fusion.fusion.recommandation}</span>
                )}
              </p>

              <div className="max-w-xs mx-auto flex gap-3">
                <button
                  onClick={() => setStep('small-sensor')}
                  className="flex-1 bg-white border border-gray-100 text-gray-600 py-4 rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-gray-50 transition-all shadow-sm"
                >
                  🔄 Reprendre
                </button>
                <button
                  onClick={() => setStep('small-result')}
                  className="flex-1 bg-[#1B4332] text-white py-4 rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-[#2D6A4F] transition-all shadow-md"
                >
                  Voir quand même
                </button>
              </div>
            </MotionDiv>
          )}

          {/* STEP: SMALL FLOW - ERREUR TECHNIQUE (backend injoignable, timeout, etc.) */}
          {step === 'small-erreur' && (
            <MotionDiv
              key="small-erreur"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="max-w-2xl mx-auto mt-6 bg-white rounded-[40px] border border-red-50 p-12 text-center shadow-xl"
            >
              <div className="w-20 h-20 bg-red-50 rounded-full flex items-center justify-center text-red-500 mx-auto mb-6">
                <AlertTriangle className="w-10 h-10" />
              </div>
              <h2 className="text-3xl font-black uppercase tracking-tighter text-[#1B4332] mb-4">Échec technique</h2>
              <p className="text-gray-500 font-medium text-xs leading-relaxed max-w-md mx-auto mb-8">
                {erreurDiagnostic || "Une erreur inattendue s'est produite."}
              </p>
              <div className="max-w-xs mx-auto">
                <button
                  onClick={() => setStep('small-sensor')}
                  className="w-full bg-[#1B4332] text-white py-4 rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-[#2D6A4F] transition-all shadow-md"
                >
                  🔄 Réessayer
                </button>
              </div>
            </MotionDiv>
          )}

          {/* STEP: SMALL FLOW - LABO DE POCHE */}
          {step === 'small-labo' && (
            <MotionDiv 
              key="small-labo"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              className="bg-white rounded-[45px] border border-gray-100 p-8 md:p-12 shadow-[0_4px_30px_rgba(0,0,0,0.02)] space-y-10"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-[#F0F4F2] rounded-xl flex items-center justify-center text-[#2D6A4F]">
                  <Microscope className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-black uppercase text-xl text-[#1B4332]">🔬 Laboratoire de Poche</h2>
                  <p className="text-[9px] font-black uppercase tracking-widest text-[#D4A373]">Validez votre analyse par des tests manuels simples</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 text-xs font-semibold text-gray-700">
                {/* TEST 1: La boulette */}
                <div className="bg-[#FDFCF8] p-6 rounded-3xl border border-gray-50 space-y-4">
                  <h4 className="font-black uppercase text-xs text-[#1B4332] border-b border-gray-100 pb-2">TEST 1 — La boulette</h4>
                  <p className="text-gray-500 text-[11px] leading-relaxed">Roulez la terre humide entre vos paumes :</p>
                  <div className="space-y-2">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="radio" name="test1" value="argileux" checked={laboTests.test1 === 'argileux'} onChange={e => setLaboTests({...laboTests, test1: e.target.value})} className="text-[#1B4332]" />
                      <span>Boudin long → Argileux</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="radio" name="test1" value="limon" checked={laboTests.test1 === 'limon'} onChange={e => setLaboTests({...laboTests, test1: e.target.value})} className="text-[#1B4332]" />
                      <span>Boule s'effrite → Limon</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="radio" name="test1" value="sableux" checked={laboTests.test1 === 'sableux'} onChange={e => setLaboTests({...laboTests, test1: e.target.value})} className="text-[#1B4332]" />
                      <span>Impossible → Sableux</span>
                    </label>
                  </div>
                </div>

                {/* TEST 2: Infiltration */}
                <div className="bg-[#FDFCF8] p-6 rounded-3xl border border-gray-50 space-y-4 flex flex-col justify-between">
                  <div>
                    <h4 className="font-black uppercase text-xs text-[#1B4332] border-b border-gray-100 pb-2">TEST 2 — Infiltration</h4>
                    <p className="text-gray-500 text-[11px] leading-relaxed">Versez 100ml d'eau et chronométrez l'absorption :</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-black uppercase text-gray-400">Temps :</span>
                    <input type="number" placeholder="Minutes" value={laboTests.test2} onChange={e => setLaboTests({...laboTests, test2: e.target.value})} className="w-24 bg-white border border-gray-100 rounded-lg px-3 py-2 text-xs font-bold outline-none text-[#1B4332]" />
                    <span className="text-[10px] font-black uppercase text-gray-400">minutes</span>
                  </div>
                </div>

                {/* TEST 3: Couleur */}
                <div className="bg-[#FDFCF8] p-6 rounded-3xl border border-gray-50 space-y-4">
                  <h4 className="font-black uppercase text-xs text-[#1B4332] border-b border-gray-100 pb-2">TEST 3 — Couleur</h4>
                  <div className="space-y-2">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="radio" name="test3" value="argileux" checked={laboTests.test3 === 'argileux'} onChange={e => setLaboTests({...laboTests, test3: e.target.value})} className="text-[#1B4332]" />
                      <span>Rouge / brun → Argileux</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="radio" name="test3" value="sableux" checked={laboTests.test3 === 'sableux'} onChange={e => setLaboTests({...laboTests, test3: e.target.value})} className="text-[#1B4332]" />
                      <span>Beige / clair → Sableux</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="radio" name="test3" value="organique" checked={laboTests.test3 === 'organique'} onChange={e => setLaboTests({...laboTests, test3: e.target.value})} className="text-[#1B4332]" />
                      <span>Noir / foncé → Organique</span>
                    </label>
                  </div>
                </div>

                {/* TEST 4: Ressuyage */}
                <div className="bg-[#FDFCF8] p-6 rounded-3xl border border-gray-50 space-y-4">
                  <h4 className="font-black uppercase text-xs text-[#1B4332] border-b border-gray-100 pb-2">TEST 4 — Ressuyage</h4>
                  <p className="text-gray-500 text-[11px] leading-relaxed">Creusez un trou de 30cm, remplissez d'eau. 24h après :</p>
                  <div className="space-y-2">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="radio" name="test4" value="bon" checked={laboTests.test4 === 'bon'} onChange={e => setLaboTests({...laboTests, test4: e.target.value})} className="text-[#1B4332]" />
                      <span>Vide → Bon drainage</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="radio" name="test4" value="engorgement" checked={laboTests.test4 === 'engorgement'} onChange={e => setLaboTests({...laboTests, test4: e.target.value})} className="text-[#1B4332]" />
                      <span>Plein → Engorgement</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Validation Compare output */}
              {laboResultType && (
                <MotionDiv 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-[#F0F4F2] p-5 rounded-2xl border border-[#2D6A4F]/20 text-center space-y-2"
                >
                  <p className="text-xs font-black text-[#1B4332] uppercase">
                    Résultat comparé : <span className="text-[#2D6A4F]">✅ Analyse IA CONFIRMÉE</span>
                  </p>
                  <p className="text-[10px] text-gray-500 font-bold uppercase tracking-widest">
                    Écart : &lt; 5% — Diagnostic Fiable à 99%
                  </p>
                </MotionDiv>
              )}

              <div className="flex gap-4">
                <button 
                  onClick={() => setStep('small-result')}
                  className="bg-white border border-gray-100 hover:bg-gray-50 text-gray-600 px-6 py-4 rounded-xl font-black text-[10px] uppercase tracking-widest shadow-sm"
                >
                  Retour
                </button>
                <MotionButton 
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => {
                    setLaboResultType('argileux');
                  }} 
                  className="flex-grow bg-[#1B4332] text-white py-4 rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-[#2D6A4F] transition-all shadow-md flex items-center justify-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  VALIDER MES TESTS
                </MotionButton>
              </div>
            </MotionDiv>
          )}

          {/* STEP: LARGE FLOW - CHOICE AUTOMATIQUE VS MANUEL */}
          {step === 'large-choice' && (
            <MotionDiv 
              key="large-choice" 
              initial={{ opacity: 0, scale: 0.98 }} 
              animate={{ opacity: 1, scale: 1 }} 
              exit={{ opacity: 0, scale: 0.98 }}
              className="space-y-12"
            >
              {/* Visual Header */}
              <div className="mb-10 text-center">
                <span className="bg-[#F8F4F0] text-[#7B4B2A] px-4 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest border border-[#7B4B2A]/10">
                  Grande Surface & Pluvial
                </span>
                <h2 className="text-4xl font-black text-[#1B4332] uppercase tracking-tighter mt-4">Diagnostic Aérien</h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-3xl mx-auto">
                <MotionButton 
                  whileHover={{ y: -5, scale: 1.01 }}
                  onClick={() => {
                    resetLargeFlow();
                    setStep('large-auto-corners');
                  }} 
                  className="relative group rounded-[35px] overflow-hidden shadow-[0_4px_30px_rgba(0,0,0,0.02)] hover:shadow-xl transition-all duration-300 flex flex-col justify-between text-left p-10 h-[300px]"
                >
                  <img 
                    src="https://tse3.mm.bing.net/th/id/OIP.cD0Qu9MZhCRRzAi8-SHOKAHaE7?rs=1&pid=ImgDetMain&o=7&rm=3" 
                    className="absolute inset-0 w-full h-full object-cover group-hover:scale-110 transition-transform duration-1000" 
                    alt="Drone Autonome" 
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#1B4332] via-[#1B4332]/60 to-black/20" />
                  
                  <div className="relative z-10">
                    <div className="w-12 h-12 bg-white/10 backdrop-blur-md rounded-xl flex items-center justify-center text-[#D4A373] mb-6 border border-white/10">
                      <Cpu className="w-6 h-6" />
                    </div>
                    <h4 className="text-2xl font-black text-white uppercase tracking-tight">Tracé GPS</h4>
                    <p className="text-white/70 font-medium text-xs mt-2 leading-relaxed max-w-xs">Marquez les 4 coins de la parcelle avec le GPS du téléphone (surface calculée), puis importez les photos de la végétation.</p>
                  </div>
                  <div className="relative z-10 text-[9px] font-black uppercase tracking-widest text-[#D4A373] group-hover:text-white transition-colors mt-4">
                    Tracer la parcelle →
                  </div>
                </MotionButton>

                <MotionButton 
                  whileHover={{ y: -5, scale: 1.01 }}
                  onClick={() => {
                    resetLargeFlow();
                    setStep('large-manual-flight');
                  }} 
                  className="relative group rounded-[35px] overflow-hidden shadow-[0_4px_30px_rgba(0,0,0,0.02)] hover:shadow-xl transition-all duration-300 flex flex-col justify-between text-left p-10 h-[300px]"
                >
                  <img 
                    src="https://tse2.mm.bing.net/th/id/OIP.JoO93wBlFmjJcRY0pa02rgHaFj?w=1024&h=768&rs=1&pid=ImgDetMain&o=7&rm=3" 
                    className="absolute inset-0 w-full h-full object-cover group-hover:scale-110 transition-transform duration-1000" 
                    alt="Pilotage Manuel" 
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#1B4332] via-[#1B4332]/60 to-black/20" />
                  
                  <div className="relative z-10">
                    <div className="w-12 h-12 bg-white/10 backdrop-blur-md rounded-xl flex items-center justify-center text-[#D4A373] mb-6 border border-white/10">
                      <MapPin className="w-6 h-6" />
                    </div>
                    <h4 className="text-2xl font-black text-white uppercase tracking-tight">Photos directes</h4>
                    <p className="text-white/70 font-medium text-xs mt-2 leading-relaxed max-w-xs">Importez directement les photos prises par drone ou téléphone (surface saisie à l'étape capteur).</p>
                  </div>
                  <div className="relative z-10 text-[9px] font-black uppercase tracking-widest text-[#D4A373] group-hover:text-white transition-colors mt-4">
                    Importer les photos →
                  </div>
                </MotionButton>
              </div>
            </MotionDiv>
          )}

          {/* STEP: LARGE FLOW - AUTO - DELIMITEZ CHAMP */}
          {step === 'large-auto-corners' && (
            <MotionDiv 
              key="large-auto-corners" 
              initial={{ opacity: 0, x: 20 }} 
              animate={{ opacity: 1, x: 0 }} 
              exit={{ opacity: 0, x: -20 }}
              className="bg-white rounded-[40px] border border-gray-100 shadow-[0_4px_30px_rgba(0,0,0,0.02)] p-8 md:p-10"
            >
              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 bg-[#F0F4F2] rounded-xl flex items-center justify-center text-[#2D6A4F]">
                  <MapPin className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black uppercase text-sm text-[#1B4332]">📍 Délimitez votre champ</h3>
                  <p className="text-[9px] font-black uppercase text-[#D4A373] tracking-widest">Rendez-vous aux 4 coins de votre parcelle</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
                {Array.from({ length: 4 }).map((_, i) => {
                  const isRegistered = corners.length > i;
                  const c = corners[i];
                  return (
                    <div key={i} className={`p-5 rounded-2xl border transition-all flex items-center justify-between ${isRegistered ? 'bg-[#F0F4F2]/40 border-[#2D6A4F]/20' : 'bg-white border-gray-100'}`}>
                      <div>
                        <span className="text-[8px] font-black text-gray-400 uppercase tracking-widest">Coin 0{i + 1}</span>
                        {isRegistered ? (
                          <div className="text-xs font-black text-[#1B4332] mt-1">{c.lat.toFixed(6)}° • {c.lon.toFixed(6)}°</div>
                        ) : (
                          <div className="text-xs font-bold text-gray-300 mt-1">
                            {releveCoinEnCours && corners.length === i ? 'Localisation…' : 'En attente'}
                          </div>
                        )}
                      </div>
                      {isRegistered ? (
                        <span className="text-[9px] font-black text-[#2D6A4F] uppercase tracking-wider bg-[#F0F4F2] px-3 py-1 rounded-full flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> OK
                        </span>
                      ) : (
                        <MotionButton 
                          whileTap={{ scale: 0.95 }}
                          onClick={markCorner}
                          disabled={corners.length !== i || releveCoinEnCours}
                          className={`px-4 py-2.5 rounded-xl font-black text-[9px] uppercase tracking-wider transition-all ${
                            corners.length === i && !releveCoinEnCours
                              ? 'bg-[#1B4332] text-white hover:bg-[#2D6A4F] shadow-sm'
                              : 'bg-gray-50 text-gray-300 cursor-not-allowed'
                          }`}
                        >
                          Marquer ce coin
                        </MotionButton>
                      )}
                    </div>
                  );
                })}
              </div>

              {erreurCoin && <p className="text-xs font-bold text-red-600 mb-6">{erreurCoin}</p>}

              {corners.length === 4 && (
                <div className="bg-[#FDFCF8] p-5 rounded-2xl border border-gray-100 mb-8 text-xs font-bold text-[#1B4332]">
                  {surfaceTracee >= 1
                    ? <>Surface tracée : <span className="font-black">{Math.round(surfaceTracee).toLocaleString('fr-FR')} m²</span> ({(surfaceTracee / 10000).toFixed(2)} ha) — utilisée pour l'irrigation et le semis.</>
                    : <span className="text-amber-700">Les 4 coins sont au même endroit : surface non calculable. Vous pourrez la saisir à l'étape capteur.</span>}
                </div>
              )}

              <div className="flex gap-4">
                <button
                  onClick={() => setStep('large-choice')}
                  className="bg-white border border-gray-100 hover:bg-gray-50 text-gray-600 px-6 py-4 rounded-xl font-black text-[10px] uppercase tracking-widest shadow-sm"
                >
                  Retour
                </button>
                {corners.length > 0 && (
                  <button
                    onClick={() => { setCorners([]); setErreurCoin(null); }}
                    className="bg-white border border-gray-100 hover:bg-gray-50 text-gray-600 px-6 py-4 rounded-xl font-black text-[10px] uppercase tracking-widest shadow-sm"
                  >
                    Recommencer
                  </button>
                )}
                {corners.length === 4 && (
                  <MotionButton
                    whileHover={{ scale: 1.02 }}
                    onClick={() => {
                      if (surfaceTracee >= 1) setSurfaceM2(String(Math.round(surfaceTracee)));
                      setStep('large-manual-flight');
                    }}
                    className="flex-grow bg-[#D4A373] text-white py-4 rounded-xl font-black text-[10px] uppercase tracking-widest shadow-md hover:brightness-95 transition-all"
                  >
                    Confirmer la parcelle →
                  </MotionButton>
                )}
              </div>
            </MotionDiv>
          )}

          {/* STEP: LARGE FLOW - AUTO - PARCELLE CONFIRMED */}
          {step === 'large-auto-confirmed' && (
            <MotionDiv 
              key="large-auto-confirmed"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              className="bg-white rounded-[45px] border border-gray-100 p-8 md:p-12 shadow-[0_4px_30px_rgba(0,0,0,0.02)] space-y-8"
            >
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-[#F0F4F2] rounded-xl flex items-center justify-center text-[#2D6A4F]">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-black uppercase text-sm text-[#1B4332]">✅ Parcelle Confirmée</h3>
                    <p className="text-[9px] font-black uppercase text-[#D4A373] tracking-widest">Planification de plan de vol</p>
                  </div>
                </div>
                <span className="text-[10px] font-black text-[#2D6A4F] uppercase tracking-widest bg-[#F0F4F2] px-3.5 py-1.5 rounded-full border border-[#2D6A4F]/10">
                  Prêt au décollage
                </span>
              </div>

              {/* Vector SVG Mock Map representation */}
              <div className="relative aspect-[16/9] bg-[#FDFCF8] rounded-3xl border border-gray-100 p-6 flex flex-col justify-between overflow-hidden shadow-inner">
                <div className="absolute inset-0 opacity-20 bg-[radial-gradient(#2d6a4f_1px,transparent_1px)] [background-size:12px_12px]"></div>
                
                {/* Flight Path Graphic */}
                <div className="absolute inset-0 flex flex-col justify-center items-center px-12 z-10">
                  <div className="w-full text-center space-y-4 font-mono font-bold text-xs text-[#2D6A4F]">
                    <div>🗺️ CARTE PARCELLE</div>
                    <div className="text-gray-400">→→→→→→→→→→→→→</div>
                    <div className="text-right pr-4 text-gray-300">↓</div>
                    <div className="text-gray-400">←←←←←←←←←←←←←</div>
                    <div className="text-left pl-4 text-gray-300">↓</div>
                    <div className="text-gray-400">→→→→→→→→→→→→→</div>
                  </div>
                </div>

                <div className="relative z-10 text-[9px] font-black text-gray-400 uppercase tracking-wider bg-white/80 backdrop-blur-md px-3 py-1.5 rounded-lg border border-gray-100 w-fit">
                  Géoréférencement : 14.43° N | 16.24° W
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs font-bold uppercase text-[#1B4332]">
                <div className="bg-[#FDFCF8] p-4 rounded-2xl border border-gray-50">
                  <span className="text-[8px] font-black text-gray-400">Surface</span>
                  <p className="text-xl font-black mt-0.5">2.3 hectares</p>
                </div>
                <div className="bg-[#FDFCF8] p-4 rounded-2xl border border-gray-50">
                  <span className="text-[8px] font-black text-gray-400">Découpage</span>
                  <p className="text-xl font-black mt-0.5">37 zones</p>
                </div>
                <div className="bg-[#FDFCF8] p-4 rounded-2xl border border-gray-50">
                  <span className="text-[8px] font-black text-gray-400">Temps estimé</span>
                  <p className="text-xl font-black mt-0.5">~25 minutes</p>
                </div>
                <div className="bg-[#FDFCF8] p-4 rounded-2xl border border-gray-50">
                  <span className="text-[8px] font-black text-gray-400">Batterie Drone</span>
                  <p className="text-xl font-black text-[#2D6A4F] mt-0.5">78% ✅</p>
                </div>
              </div>

              <div className="flex gap-4">
                <button 
                  onClick={() => setStep('large-auto-corners')}
                  className="bg-white border border-gray-100 hover:bg-gray-50 text-gray-600 px-6 py-4 rounded-xl font-black text-[10px] uppercase tracking-widest shadow-sm"
                >
                  Retour
                </button>
                <MotionButton 
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => {
                    setScanProgress(0);
                    setScanActive(true);
                    setStep('large-auto-scanning');
                  }} 
                  className="flex-grow bg-[#1B4332] text-white py-4 rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-[#2D6A4F] transition-all shadow-md flex items-center justify-center gap-2"
                >
                  <Plane className="w-4 h-4" />
                  [🚁 LANCER L'ANALYSE]
                </MotionButton>
              </div>
            </MotionDiv>
          )}

          {/* STEP: LARGE FLOW - AUTO - SCANNING IN PROGRESS */}
          {step === 'large-auto-scanning' && (
            <MotionDiv 
              key="large-auto-scanning"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="bg-white rounded-[45px] border border-gray-100 p-8 md:p-12 shadow-[0_4px_30px_rgba(0,0,0,0.02)] space-y-8"
            >
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-[#F8F4F0] rounded-xl flex items-center justify-center text-[#7B4B2A] animate-pulse">
                    <Plane className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-black uppercase text-sm text-[#1B4332]">🚁 ANALYSE EN COURS</h3>
                    <p className="text-[9px] font-black uppercase text-gray-400 tracking-widest">Cartographie par grilles multispectrales</p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button 
                    onClick={() => setScanActive(!scanActive)} 
                    className="p-3 bg-[#FDFCF8] rounded-xl border border-gray-100 hover:bg-gray-100 text-gray-600 transition-colors"
                  >
                    {scanActive ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 text-[#2D6A4F]" />}
                  </button>
                  <button 
                    onClick={() => {
                      setScanActive(false);
                      setStep('large-auto-confirmed');
                    }} 
                    className="p-3 bg-[#FDFCF8] rounded-xl border border-gray-100 hover:bg-red-50 text-red-500 transition-colors"
                  >
                    <Square className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Grid Live Scanner Graphic */}
              <div className="bg-[#FDFCF8] p-6 rounded-3xl border border-gray-100 flex flex-col items-center justify-center space-y-6 shadow-inner">
                <span className="text-[9px] font-black text-gray-400 uppercase tracking-widest">🗺️ CARTE LIVE</span>
                
                {/* 6x4 Grid */}
                <div className="grid grid-cols-6 gap-2 w-full max-w-sm">
                  {Array.from({ length: 24 }).map((_, i) => {
                    const threshold = (scanProgress / 100) * 24;
                    let color = 'bg-gray-200';
                    if (i < threshold) {
                      if (i % 6 === 0 || i % 7 === 0) color = 'bg-[#2D6A4F]';
                      else if (i % 5 === 0) color = 'bg-red-500 animate-pulse';
                      else color = 'bg-[#D4A373]';
                    }
                    return (
                      <div key={i} className={`aspect-square rounded-lg transition-all duration-500 ${color}`}></div>
                    );
                  })}
                </div>
              </div>

              {/* Scanning details */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs font-semibold text-gray-600">
                <div className="bg-[#FDFCF8] p-5 rounded-2xl border border-gray-50 space-y-2">
                  <div className="flex items-center justify-between text-[#1B4332] font-black">
                    <span>🚁 DRONE TELEMETRY</span>
                    <span>Zone {Math.min(37, Math.floor((scanProgress/100)*37) + 1)} / 37</span>
                  </div>
                  <div className="text-[10px] text-gray-500 uppercase space-y-1 font-bold">
                    <div>Z1 → Argileux 82% ✅</div>
                    <div>Z2 → Argileux 85% ✅</div>
                    <div className="animate-pulse">Z3 → Analyse multispectrale... ⏳</div>
                  </div>
                </div>

                <div className="bg-[#FDFCF8] p-5 rounded-2xl border border-gray-50 space-y-2">
                  <div className="flex items-center justify-between text-[#1B4332] font-black">
                    <span>🤖 ROBOT COMPAGNON</span>
                    <span>Zone {Math.min(37, Math.floor((scanProgress/100)*37) + 1)} / 37</span>
                  </div>
                  <div className="text-[10px] text-gray-500 uppercase space-y-1 font-bold">
                    <div>Z1 → pH 6.2 NPK OK ✅</div>
                    <div className="animate-pulse">Z2 → Prélèvement chimique... ⏳</div>
                  </div>
                </div>
              </div>

              {/* Progress and percentage */}
              <div className="space-y-2">
                <div className="w-full bg-gray-100 h-2.5 rounded-full overflow-hidden shadow-inner">
                  <div className="bg-[#D4A373] h-full transition-all duration-300" style={{ width: `${scanProgress}%` }}></div>
                </div>
                <div className="text-[10px] font-black text-gray-400 uppercase tracking-widest text-center">
                  [████░░░░░░] {scanProgress}% — {Math.min(37, Math.floor((scanProgress/100)*37))} / 37 zones
                </div>
              </div>
            </MotionDiv>
          )}

          {/* STEP: LARGE FLOW - AUTO - FERTILITY MAP & DETAILS */}
          {step === 'large-auto-fertility' && (
            <MotionDiv 
              key="large-auto-fertility"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              className="space-y-10"
            >
              {/* Header */}
              <div className="text-center">
                <span className="bg-[#F0F4F2] text-[#2D6A4F] px-4 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest border border-[#2D6A4F]/10">
                  Diagnostic Complété • 37 zones
                </span>
                <h2 className="text-5xl font-black uppercase tracking-tighter text-[#1B4332] mt-4">Analyse Terminée</h2>
              </div>

              <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-2xl p-5">
                <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                <p className="text-xs font-bold text-amber-800 leading-relaxed">
                  Écran de démonstration : la carte, les scores et les doses ci-dessous sont simulés et ne
                  correspondent pas à votre parcelle. Seules les espèces confirmées à l'étape précédente
                  viennent de l'analyse IA de vos photos.
                </p>
              </div>

              {/* Fertility Grid Map Bento Card */}
              <div className="bg-white rounded-[40px] border border-gray-100 p-8 shadow-[0_4px_30px_rgba(0,0,0,0.02)] space-y-6 text-center">
                <span className="text-[9px] font-black text-gray-400 uppercase tracking-widest block">🗺️ CARTE DE FERTILITÉ</span>
                <p className="text-xs text-gray-500 font-bold uppercase tracking-wide -mt-3">Touchez une zone pour afficher le détail</p>
                
                {/* 6x4 Grid representation */}
                <div className="grid grid-cols-6 gap-3 w-full max-w-md mx-auto py-2">
                  {GRID_ZONES.map((zone) => {
                    const isSelected = selectedZone?.id === zone.id;
                    let color = 'bg-[#2D6A4F]';
                    if (zone.status === 'yellow') color = 'bg-[#D4A373]';
                    else if (zone.status === 'red') color = 'bg-red-500';

                    return (
                      <MotionButton 
                        whileHover={{ scale: 1.15 }}
                        whileTap={{ scale: 0.95 }}
                        key={zone.id} 
                        onClick={() => setSelectedZone(zone)}
                        className={`aspect-square rounded-xl shadow-sm transition-all duration-300 ${color} ${isSelected ? 'ring-4 ring-offset-4 ring-[#1B4332]' : 'opacity-85'}`}
                      >
                        <span className="text-[8px] font-black text-white">{zone.id}</span>
                      </MotionButton>
                    );
                  })}
                </div>

                <div className="flex justify-between items-center text-[10px] font-black text-gray-400 uppercase tracking-wider max-w-sm mx-auto border-t border-gray-50 pt-4">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#2D6A4F]"></span>
                    <span>22 Exc.</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#D4A373]"></span>
                    <span>10 Moy.</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-500"></span>
                    <span>5 À corriger</span>
                  </div>
                </div>
              </div>

              {/* Interactive Detail Box (Zone Click) */}
              {selectedZone && (
                <MotionDiv 
                  key={selectedZone.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-white rounded-[40px] border border-gray-100 p-8 shadow-lg space-y-6"
                >
                  <div className="flex justify-between items-center border-b border-gray-50 pb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-[#FDFCF8] rounded-xl flex items-center justify-center text-[#1B4332]">
                        <MapPin className="w-5 h-5 text-[#D4A373]" />
                      </div>
                      <div>
                        <h4 className="font-black text-lg uppercase tracking-tight text-[#1B4332]">📍 ZONE {selectedZone.id} — 25m x 25m</h4>
                        <p className="text-[9px] font-black uppercase text-gray-400 tracking-widest">SOL : {selectedZone.type}</p>
                      </div>
                    </div>
                    <span className={`text-[10px] font-black uppercase px-3 py-1.5 rounded-full ${
                      selectedZone.status === 'green' ? 'bg-[#F0F4F2] text-[#2D6A4F]' :
                      selectedZone.status === 'yellow' ? 'bg-[#F8F4F0] text-[#7B4B2A]' : 'bg-red-50 text-red-500'
                    }`}>
                      Score : {selectedZone.score}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-[10px] font-black text-[#1B4332] uppercase">
                    <div className="bg-[#FDFCF8] p-3 rounded-xl border border-gray-50">
                      <span className="text-[8px] font-black text-gray-400 block mb-0.5">CNN Photos</span>
                      {selectedZone.confidence} {selectedZone.status === 'red' ? '⚠️' : '✅'}
                    </div>
                    <div className="bg-[#FDFCF8] p-3 rounded-xl border border-gray-50">
                      <span className="text-[8px] font-black text-gray-400 block mb-0.5">pH Capteur</span>
                      pH {selectedZone.ph} {selectedZone.status === 'red' && parseFloat(selectedZone.ph) < 6 ? '⚠️' : '✅'}
                    </div>
                    <div className="bg-[#FDFCF8] p-3 rounded-xl border border-gray-50">
                      <span className="text-[8px] font-black text-gray-400 block mb-0.5">Humidité</span>
                      {selectedZone.hum} {selectedZone.status === 'red' ? '⚠️' : '✅'}
                    </div>
                    <div className="bg-[#FDFCF8] p-3 rounded-xl border border-gray-50">
                      <span className="text-[8px] font-black text-gray-400 block mb-0.5">NPK</span>
                      {selectedZone.npk} {selectedZone.status === 'red' ? '⚠️' : '✅'}
                    </div>
                  </div>

                  {/* Remediation actions */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                    <div className="space-y-2">
                      <span className="text-[9px] font-black text-gray-400 uppercase tracking-widest">💊 Traitement Requis</span>
                      <p className="text-xs font-semibold text-gray-700 leading-relaxed bg-[#FDFCF8] p-4 rounded-2xl border border-gray-50">
                        {selectedZone.status === 'red' ? (
                          <>
                            Chaux agricole : <span className="font-black text-[#1B4332]">2 t/ha</span><br />
                            Matière organique : <span className="font-black text-[#1B4332]">3 t/ha</span>
                          </>
                        ) : selectedZone.status === 'yellow' ? (
                          <>Azote d'entretien léger ou compostage léger.</>
                        ) : (
                          <>Aucune correction requise. Sol équilibré.</>
                        )}
                      </p>
                    </div>

                    <div className="space-y-2">
                      <span className="text-[9px] font-black text-gray-400 uppercase tracking-widest">💧 Irrigation</span>
                      <p className="text-xs font-semibold text-gray-700 leading-relaxed bg-[#FDFCF8] p-4 rounded-2xl border border-gray-50">
                        {selectedZone.status === 'red' ? (
                          <>Irrigation intensive : 3x par semaine — 30 min.</>
                        ) : (
                          <>Arrosage régulier modéré : 2x par semaine.</>
                        )}
                      </p>
                    </div>
                  </div>

                  {selectedZone.status === 'red' && (
                    <div className="bg-red-50 border border-red-100 rounded-2xl p-4 flex items-center gap-3 text-red-700 text-xs font-bold uppercase tracking-wide">
                      <AlertTriangle className="w-5 h-5 shrink-0 animate-pulse" />
                      <span>⚠️ Culture déconseillée avant correction du sol</span>
                    </div>
                  )}
                </MotionDiv>
              )}

              {/* Crop recommendation */}
              <div className="bg-white rounded-[40px] border border-gray-100 p-8 shadow-sm text-center">
                <span className="text-[9px] font-black text-gray-400 uppercase tracking-widest block mb-2">Recommandation Spéculation Globale</span>
                <p className="text-2xl font-black text-[#1B4332] uppercase tracking-tighter">
                  Culture dominante : <span className="text-[#2D6A4F]">ARACHIDE ✅</span>
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex gap-4 max-w-sm mx-auto">
                <button 
                  onClick={() => setStep('large-choice')}
                  className="bg-white border border-gray-100 hover:bg-gray-50 text-gray-600 px-6 py-4 rounded-xl font-black text-[10px] uppercase tracking-widest shadow-sm"
                >
                  Fermer
                </button>
                <button className="flex-grow bg-[#1B4332] text-white py-4 rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-[#2D6A4F] transition-all shadow-md flex items-center justify-center gap-2">
                  <FileText className="w-4 h-4" />
                  Rapport PDF
                </button>
              </div>
            </MotionDiv>
          )}

          {/* STEP: LARGE FLOW - PHOTOS DE LA VÉGÉTATION (drone ou téléphone) -> classification
              BioCLIP (POST /api/ia/espece) -> confirmation -> étapes capteur / pédologie / résultat
              communes avec la petite surface. Plus aucun écran simulé dans ce parcours. */}
          {step === 'large-manual-flight' && (
            <MotionDiv
              key="large-manual-flight"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              className="bg-white rounded-[45px] border border-gray-100 p-8 md:p-12 shadow-[0_4px_30px_rgba(0,0,0,0.02)] space-y-8"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-[#F8F4F0] rounded-xl flex items-center justify-center text-[#7B4B2A]">
                  <Camera className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black uppercase text-sm text-[#1B4332]">📸 Photos de la végétation</h3>
                  <p className="text-[9px] font-black uppercase text-gray-400 tracking-widest">Photos prises par drone ou téléphone sur la parcelle</p>
                </div>
              </div>

              {corners.length === 4 && surfaceTracee >= 1 && (
                <p className="text-xs font-bold text-[#2D6A4F]">
                  Parcelle tracée : {Math.round(surfaceTracee).toLocaleString('fr-FR')} m² ({(surfaceTracee / 10000).toFixed(2)} ha).
                </p>
              )}

              <div className="bg-[#FDFCF8] p-5 rounded-2xl border border-gray-50 space-y-4">
                <p className="text-xs font-bold text-gray-500 leading-relaxed">
                  Importez les photos des arbres et arbustes de la parcelle. L'IA reconnaît 8 espèces indicatrices du
                  sol ; vous confirmez chaque espèce. Les mesures du capteur et le test au toucher se font à l'étape suivante.
                </p>
                <input
                  id="photos-ia" type="file" accept="image/*" multiple className="hidden"
                  onChange={(e) => { importerPhotosIA(e.target.files); e.target.value = ''; }}
                />
                <button
                  type="button"
                  onClick={() => document.getElementById('photos-ia')?.click()}
                  className="w-full bg-[#1B4332] text-white py-3.5 rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-[#2D6A4F] transition-all shadow-sm"
                >
                  📸 {photosIA.length === 0 ? 'IMPORTER DES PHOTOS' : 'AJOUTER DES PHOTOS'}
                </button>
              </div>

              {photosIA.length > 0 && <ConfirmationEspeces photos={photosIA} setPhotos={setPhotosIA} />}

              <div className="flex gap-4 pt-4">
                <button
                  onClick={handleBack}
                  className="bg-white border border-gray-100 hover:bg-gray-50 text-gray-600 px-6 py-4 rounded-xl font-black text-[10px] uppercase tracking-widest shadow-sm"
                >
                  Retour
                </button>
                <MotionButton
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setStep('small-sensor')}
                  disabled={photosIA.some((p) => p.chargement)}
                  className="flex-grow bg-[#D4A373] text-white py-4 rounded-xl font-black text-[10px] uppercase tracking-widest hover:brightness-95 transition-all shadow-md flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Zap className="w-4 h-4" />
                  CONTINUER VERS LE DIAGNOSTIC →
                </MotionButton>
              </div>
            </MotionDiv>
          )}

        </AnimatePresence>
      </div>

      <AnimatePresence>
        {labStepModal && <LabStepModal stepIds={labStepModal} onClose={() => setLabStepModal(null)} />}
      </AnimatePresence>
    </div>
  );
};

export default SoilAnalysisFlow;
