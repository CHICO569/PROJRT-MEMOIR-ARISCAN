import React, { useState } from 'react';
import { MousePointer2, Circle, Fingerprint, FlaskConical, Droplets, Eye, Waves, Target, Sparkles, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const MotionDiv = motion.div as any;

export interface LabStep {
  id: string;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  goal: string;
  how: string;
  results: { label: string; desc: string }[];
}

// Source unique des 7 tests pédologiques manuels (méthodologie section 4.4) — avant
// cette extraction, ce contenu existait en double : LAB_STEPS dans KnowledgePage.tsx
// (6 tests, section "Laboratoire de poche") ET un texte reformulé à la main dans
// SoilAnalysisFlow.tsx (3 des 6 + ressuyage, absent de LAB_STEPS). Les deux listes ne
// pouvaient pas diverger sans qu'on s'en aperçoive. Fusionnées ici en une seule liste
// de 7, réutilisée partout (SoilAnalysisFlow.tsx en modal, AdminDashboardPage.tsx en
// lecture libre) — plus aucune duplication de ce texte dans le code.
export const LAB_STEPS: LabStep[] = [
  {
    id: 'boudin',
    title: '1. Test du Boudin',
    icon: MousePointer2,
    goal: 'TEXTURE - Savoir si le sol est sableux, limoneux ou argileux.',
    how: 'Prendre un peu de sol humide, le malaxer et tenter de le rouler entre les doigts pour former un fil (boudin).',
    results: [
      { label: 'Sableux', desc: "Impossible de former un boudin, le sol s'effrite immédiatement." },
      { label: 'Limoneux', desc: "Boudin court qui se casse dès qu'on essaie de le courber." },
      { label: 'Argileux', desc: 'Boudin long et souple, peut même former un anneau.' }
    ]
  },
  {
    id: 'boule',
    title: '2. Test de la Boule',
    icon: Circle,
    goal: 'COHÉSION - Tester la tenue et la compacité du sol.',
    how: 'Humidifier le sol et tenter de former une boule compacte en serrant fort dans la main.',
    results: [
      { label: 'Sableux', desc: 'Boule impossible à former, le sable coule entre les doigts.' },
      { label: 'Limoneux', desc: "Boule fragile qui s'effondre à la moindre pression." },
      { label: 'Argileux', desc: 'Boule solide et ferme qui garde parfaitement sa forme.' }
    ]
  },
  {
    id: 'trace',
    title: '3. Trace des Doigts',
    icon: Fingerprint,
    goal: 'PLASTICITÉ - Évaluer la teneur en argile fine.',
    how: "Presser un échantillon de sol humide entre le pouce et l'index avec force.",
    results: [
      { label: 'Sableux', desc: 'Pas de trace visible, le sol est granuleux et ne marque pas.' },
      { label: 'Limoneux', desc: 'Trace légère et mate, surface un peu rugueuse.' },
      { label: 'Argileux', desc: 'Trace nette, lisse et brillante (preuve de forte plasticité).' }
    ]
  },
  {
    id: 'bouteille',
    title: '4. La Bouteille (sédimentation)',
    icon: FlaskConical,
    goal: 'DÉCANTATION - Estimer les proportions Sable / Limon / Argile.',
    how: "Mettre du sol dans une bouteille transparente, ajouter de l'eau, secouer fort et laisser reposer 24h.",
    results: [
      { label: 'Bas (Sable)', desc: 'Le sable se dépose au fond en quelques secondes.' },
      { label: 'Milieu (Limon)', desc: 'Le limon forme une couche intermédiaire après quelques heures.' },
      { label: 'Haut (Argile)', desc: "L'argile reste en haut et l'eau reste trouble longtemps." }
    ]
  },
  {
    id: 'infiltration',
    title: '5. Infiltration (Porchet)',
    icon: Droplets,
    goal: "PERMÉABILITÉ - Vérifier la capacité d'absorption de l'eau.",
    how: "Verser un verre d'eau sur le sol sec et observer la vitesse à laquelle elle disparaît.",
    results: [
      { label: 'Rapide', desc: "Sol sableux : l'eau s'infiltre presque instantanément." },
      { label: 'Moyenne', desc: 'Sol limoneux : infiltration régulière et équilibrée.' },
      { label: 'Lente', desc: "Sol argileux ou compacté : l'eau stagne en surface." }
    ]
  },
  {
    // Ajouté ici (2026-10-02) : absent des 6 LAB_STEPS d'origine, écrit uniquement
    // dans SoilAnalysisFlow.tsx jusqu'ici, bien que nommé méthodologie section 4.4 et
    // déjà supporté par pedologique_agent.py (ressuyage rapide/moyen/lent).
    id: 'ressuyage',
    title: '6. Observation du Ressuyage',
    icon: Waves,
    goal: 'DRAINAGE - Vitesse de disparition de l\'eau en surface.',
    how: "Observer la surface du sol quelques heures après une pluie ou un arrosage abondant.",
    results: [
      { label: 'Rapide', desc: "Disparaît en moins d'1h — sol filtrant, sableux." },
      { label: 'Moyen', desc: 'Disparaît en quelques heures — sol équilibré.' },
      { label: 'Lent', desc: "Stagne plus d'une journée — sol compact/argileux." }
    ]
  },
  {
    id: 'couleur',
    title: '7. Couleur du Sol',
    icon: Eye,
    goal: 'FERTILITÉ - Indicateur direct de la matière organique.',
    how: 'Observer la couleur du sol à la lumière naturelle du jour.',
    results: [
      { label: 'Noir / Foncé', desc: 'Riche en humus et matière organique (très fertile).' },
      { label: 'Clair / Gris', desc: 'Sol pauvre en nutriments ou mal drainé.' },
      { label: 'Rouge / Ocre', desc: 'Sol riche en fer (souvent sol "Dior" au Sénégal).' }
    ]
  }
];

/** Carte de détail d'un test (objectif / méthode / résultats) — bloc visuel réutilisé
 * tel quel dans la modale (SoilAnalysisFlow.tsx) et dans l'explorateur pleine page
 * (AdminDashboardPage.tsx). */
export const LabStepDetailCard: React.FC<{ step: LabStep }> = ({ step }) => (
  <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-16">
    <div className="space-y-8 lg:space-y-12">
      <div className="p-6 lg:p-12 bg-gray-50 rounded-[30px] lg:rounded-[55px] border border-gray-100">
        <h4 className="text-[10px] font-black uppercase tracking-widest text-gray-400 mb-4 lg:mb-8 flex items-center gap-3 lg:gap-4">
          <Target className="w-5 h-5 text-[#D4A373] flex-shrink-0" /> Objectif du Test
        </h4>
        <p className="text-xl lg:text-3xl font-black uppercase tracking-tighter text-gray-900 leading-tight">{step.goal}</p>
      </div>
      <div className="space-y-4 lg:space-y-8">
        <h4 className="text-[10px] font-black uppercase tracking-widest text-gray-400">Méthode à Suivre</h4>
        <p className="text-base lg:text-2xl font-bold text-gray-600 leading-relaxed italic border-l-8 lg:border-l-[12px] border-[#D4A373] pl-5 lg:pl-10">
          "{step.how}"
        </p>
      </div>
    </div>
    <div className="bg-[#081c15] p-6 lg:p-16 rounded-[30px] lg:rounded-[70px] text-white shadow-4xl space-y-8 lg:space-y-16">
      <h4 className="text-[10px] font-black uppercase tracking-widest text-[#D4A373] flex items-center gap-3 lg:gap-4">
        <Sparkles className="w-6 h-6 flex-shrink-0" /> Résultats & Diagnostics
      </h4>
      <div className="space-y-6 lg:space-y-12">
        {step.results.map((res, i) => (
          <div key={i} className="group">
            <h5 className="text-xl lg:text-3xl font-black uppercase tracking-tighter mb-2 lg:mb-3 text-white group-hover:text-[#D4A373] transition-colors">{res.label}</h5>
            <p className="text-[10px] lg:text-[11px] font-bold text-white/40 uppercase tracking-widest leading-relaxed">{res.desc}</p>
          </div>
        ))}
      </div>
    </div>
  </div>
);

/** Sélecteur en grille + détail du test actif — utilisé tel quel pour une page de
 * lecture libre (Académie). */
export const LabStepsExplorer: React.FC = () => {
  const [active, setActive] = useState<LabStep>(LAB_STEPS[0]);
  return (
    <div>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-7 gap-3 lg:gap-4 mb-10 lg:mb-20">
        {LAB_STEPS.map((step) => (
          <button
            key={step.id} onClick={() => setActive(step)}
            className={`p-4 lg:p-8 rounded-[24px] lg:rounded-[40px] font-black uppercase text-[9px] tracking-widest transition-all flex flex-col items-center gap-3 lg:gap-6 border-2 ${active.id === step.id ? 'bg-[#1B4332] border-[#1B4332] text-white shadow-2xl' : 'bg-white border-gray-50 text-gray-400 hover:border-gray-200'}`}
          >
            <div className={`p-3 lg:p-4 rounded-xl lg:rounded-2xl ${active.id === step.id ? 'bg-white/10' : 'bg-gray-50'}`}>
              <step.icon className={`w-6 h-6 lg:w-8 lg:h-8 ${active.id === step.id ? 'text-[#D4A373]' : 'text-gray-300'}`} />
            </div>
            <span className="text-center font-black text-[9px] lg:text-[10px]">{step.title}</span>
          </button>
        ))}
      </div>
      <AnimatePresence mode="wait">
        <MotionDiv key={active.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}>
          <LabStepDetailCard step={active} />
        </MotionDiv>
      </AnimatePresence>
    </div>
  );
};

/** Modale "Comment faire ce test ?" — ouverte depuis un champ de saisie du flow de
 * diagnostic (SoilAnalysisFlow.tsx), sans quitter le formulaire. `stepIds` accepte
 * plusieurs tests (ex. boudin/boule/trace, les 3 tests tactiles qui déterminent
 * ensemble la texture au toucher) avec de petits onglets ; un seul id = pas d'onglets. */
export const LabStepModal: React.FC<{ stepIds: string[]; onClose: () => void }> = ({ stepIds, onClose }) => {
  const steps = stepIds.map(id => LAB_STEPS.find(s => s.id === id)).filter(Boolean) as LabStep[];
  const [activeId, setActiveId] = useState(stepIds[0]);
  const step = steps.find(s => s.id === activeId) || steps[0];
  if (!step) return null;
  return (
    <div className="fixed inset-0 bg-black/50 z-[200] flex items-end md:items-center justify-center p-0 md:p-6" onClick={onClose}>
      <MotionDiv
        initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 40 }}
        onClick={(e: React.MouseEvent) => e.stopPropagation()}
        className="bg-white w-full md:max-w-3xl max-h-[90vh] overflow-y-auto rounded-t-[32px] md:rounded-[32px] p-6 md:p-10 relative"
      >
        <button onClick={onClose} aria-label="Fermer" className="absolute top-4 right-4 md:top-6 md:right-6 p-2 rounded-xl bg-gray-50 text-gray-400 hover:text-gray-900 hover:bg-gray-100 transition-all z-10">
          <X className="w-5 h-5" />
        </button>
        {steps.length > 1 ? (
          <div className="flex flex-wrap gap-2 mb-6 pr-10">
            {steps.map(s => (
              <button
                key={s.id} onClick={() => setActiveId(s.id)}
                className={`px-4 py-2 rounded-full text-[10px] font-black uppercase tracking-widest transition-all ${s.id === step.id ? 'bg-[#1B4332] text-white' : 'bg-gray-50 text-gray-500 hover:bg-gray-100'}`}
              >
                {s.title}
              </button>
            ))}
          </div>
        ) : (
          <div className="flex items-center gap-3 mb-6 pr-10">
            <div className="p-3 rounded-xl bg-[#F8F4F0] text-[#7B4B2A] flex-shrink-0">
              <step.icon className="w-5 h-5" />
            </div>
            <h3 className="font-black uppercase text-sm md:text-base text-[#1B4332]">{step.title}</h3>
          </div>
        )}
        <LabStepDetailCard step={step} />
      </MotionDiv>
    </div>
  );
};
