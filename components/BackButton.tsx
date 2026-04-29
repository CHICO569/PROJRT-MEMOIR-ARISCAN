import React from 'react';
import * as ReactRouterDOM from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { motion } from 'framer-motion';

const { useNavigate } = ReactRouterDOM as any;
const MotionButton = motion.button as any;

interface BackButtonProps {
  onClick?: () => void;
}

const BackButton: React.FC<BackButtonProps> = ({ onClick }) => {
  const navigate = useNavigate();
  
  const handleDefaultBack = () => {
    if (onClick) {
      onClick();
    } else {
      navigate(-1);
    }
  };

  return (
    <MotionButton 
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      whileHover={{ x: -4 }}
      onClick={handleDefaultBack}
      className="mb-8 inline-flex items-center gap-3 px-6 py-3 bg-white border border-gray-100 rounded-full shadow-md hover:shadow-lg hover:border-[#1B4332] hover:text-[#1B4332] transition-all group"
    >
      <ArrowLeft className="w-5 h-5 text-gray-400 group-hover:text-[#1B4332] transition-colors" />
      <span className="text-[10px] font-black uppercase tracking-[0.2em]">Retour</span>
    </MotionButton>
  );
};

export default BackButton;