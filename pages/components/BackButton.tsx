
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { motion } from 'framer-motion';

const BackButton: React.FC = () => {
  const navigate = useNavigate();
  return (
    <motion.button 
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      whileHover={{ x: -4 }}
      onClick={() => navigate(-1)}
      className="mb-8 inline-flex items-center gap-3 px-6 py-3 bg-white border border-gray-100 rounded-full shadow-md hover:shadow-lg hover:border-[#2D6A4F] hover:text-[#2D6A4F] transition-all group"
    >
      <ArrowLeft className="w-5 h-5 text-gray-400 group-hover:text-[#2D6A4F] transition-colors" />
      <span className="text-[10px] font-black uppercase tracking-[0.2em]">Retour</span>
    </motion.button>
  );
};

export default BackButton;
