import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { ShieldCheck, Scan, Smartphone } from 'lucide-react';
import GeoScanner from '../components/GeoScanner';
import { Point } from '../utils/geoUtils';

const AttendancePage: React.FC = () => {
    const [isLocationValid, setIsLocationValid] = useState(false);
    const [scanStep, setScanStep] = useState<'geo' | 'qr' | 'success'>('geo');

    const handleLocationVerified = (coords: Point) => {
        setIsLocationValid(true);
        // Auto-advance to QR scan after a moment if location is good
        setTimeout(() => setScanStep('qr'), 1500);
    };

    return (
        <div className="min-h-screen bg-[#FDFCF8] px-4 py-8 pb-24">
            <div className="max-w-md mx-auto space-y-6">

                <header className="text-center mb-8">
                    <h1 className="text-3xl font-black text-[#1B4332] uppercase tracking-tighter">
                        Pointage
                    </h1>
                    <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mt-2">
                        Confirmez votre présence
                    </p>
                </header>

                {/* STEP 1: GEOLOCATION */}
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`transition-all duration-500 ${scanStep !== 'geo' ? 'opacity-50 pointer-events-none grayscale' : ''}`}
                >
                    <div className="flex items-center gap-3 mb-4">
                        <div className="w-8 h-8 rounded-full bg-gray-900 text-white flex items-center justify-center font-black text-xs">1</div>
                        <h2 className="font-black uppercase text-sm">Vérification Zone</h2>
                    </div>
                    <GeoScanner onLocationVerified={handleLocationVerified} />
                </motion.div>

                {/* STEP 2: QR SCAN (Placeholder) */}
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: scanStep === 'geo' ? 0.3 : 1, y: 0 }}
                    className={`transition-all duration-500`}
                >
                    <div className="flex items-center gap-3 mb-4">
                        <div className="w-8 h-8 rounded-full bg-gray-900 text-white flex items-center justify-center font-black text-xs">2</div>
                        <h2 className="font-black uppercase text-sm">Scan QR Code</h2>
                    </div>

                    <div className="bg-white p-8 rounded-3xl border border-gray-100 text-center shadow-lg">
                        {scanStep === 'qr' ? (
                            <div className="space-y-4">
                                <div className="w-full aspect-square bg-gray-900 rounded-2xl flex items-center justify-center relative overflow-hidden">
                                    <Scan className="w-16 h-16 text-white/20 animate-pulse" />
                                    <div className="absolute inset-0 border-t-4 border-[#D4A373] animate-[scan_2s_ease-in-out_infinite]" />
                                </div>
                                <p className="text-xs font-bold text-gray-400">Visez le QR Code du professeur</p>
                                <button onClick={() => setScanStep('success')} className="w-full py-4 bg-[#1B4332] text-white font-black rounded-xl uppercase text-xs">
                                    Simuler Scan Valide
                                </button>
                            </div>
                        ) : (
                            <div className="py-8 flex flex-col items-center gap-4 text-gray-300">
                                <Smartphone className="w-12 h-12" />
                                <p className="text-[10px] uppercase font-bold">En attente de localisation...</p>
                            </div>
                        )}
                    </div>
                </motion.div>

                {/* STEP 3: SUCCESS */}
                {scanStep === 'success' && (
                    <motion.div
                        initial={{ scale: 0.8, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        className="fixed inset-0 z-50 bg-[#2D6A4F] flex flex-col items-center justify-center p-8 text-white text-center"
                    >
                        <motion.div
                            initial={{ scale: 0 }}
                            animate={{ scale: 1 }}
                            className="w-32 h-32 bg-white rounded-full flex items-center justify-center mb-8"
                        >
                            <ShieldCheck className="w-16 h-16 text-[#2D6A4F]" />
                        </motion.div>
                        <h2 className="text-4xl font-black uppercase mb-4 tracking-tighter">Présence Validée !</h2>
                        <p className="font-bold opacity-80 mb-12">Cours : Chimie Organique<br />08:00 - 12:00</p>
                        <button onClick={() => setScanStep('geo')} className="bg-white text-[#2D6A4F] px-12 py-4 rounded-full font-black uppercase tracking-widest text-xs">
                            Retour
                        </button>
                    </motion.div>
                )}

            </div>
        </div>
    );
};

export default AttendancePage;
