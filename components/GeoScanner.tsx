import React, { useState, useEffect } from 'react';
import { MapPin, Navigation, ShieldCheck, ShieldAlert } from 'lucide-react';
import { Point, isPointInPolygon, calculateDistance } from '../utils/geoUtils';

interface GeoScannerProps {
    onLocationVerified?: (coords: Point) => void;
    targetPolygon?: Point[]; // Optional: if provided, checks against this
}

const GeoScanner: React.FC<GeoScannerProps> = ({ onLocationVerified }) => {
    const [location, setLocation] = useState<Point | null>(null);
    const [accuracy, setAccuracy] = useState<number | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [isInside, setIsInside] = useState<boolean | null>(null);

    // For demo/testing: "Mock Class Zone" around the first detected point
    const [demoZone, setDemoZone] = useState<Point[] | null>(null);

    useEffect(() => {
        if (!navigator.geolocation) {
            setError("La géolocalisation n'est pas supportée par votre navigateur.");
            return;
        }

        const id = navigator.geolocation.watchPosition(
            (position) => {
                const newPoint = {
                    lat: position.coords.latitude,
                    lng: position.coords.longitude
                };
                setLocation(newPoint);
                setAccuracy(position.coords.accuracy);

                // If we have a zone, check it
                if (demoZone) {
                    const inside = isPointInPolygon(newPoint, demoZone);
                    setIsInside(inside);
                    if (inside && onLocationVerified) {
                        onLocationVerified(newPoint);
                    }
                }
            },
            (err) => {
                setError(`Erreur GPS: ${err.message}`);
            },
            {
                enableHighAccuracy: true,
                timeout: 10000,
                maximumAge: 0
            }
        );

        return () => navigator.geolocation.clearWatch(id);
    }, [demoZone]);

    // Debug Helper: Set current location as the "Class Zone" (Square of ~20m)
    const setZoneHere = () => {
        if (!location) return;
        const offset = 0.0002; // Roughly 20m
        const zone = [
            { lat: location.lat + offset, lng: location.lng - offset }, // TL
            { lat: location.lat + offset, lng: location.lng + offset }, // TR
            { lat: location.lat - offset, lng: location.lng + offset }, // BR
            { lat: location.lat - offset, lng: location.lng - offset }, // BL
        ];
        setDemoZone(zone);
        setIsInside(true);
    };

    return (
        <div className="bg-white p-6 rounded-3xl shadow-lg border border-gray-100">
            <div className="flex items-center gap-4 mb-4">
                <div className={`p-3 rounded-full ${isInside ? 'bg-green-100 text-[#2D6A4F]' : 'bg-orange-100 text-orange-600'}`}>
                    <Navigation className="w-6 h-6" />
                </div>
                <div>
                    <h3 className="font-black uppercase text-sm">Géolocalisation</h3>
                    <p className="text-xs text-gray-400 font-bold">
                        {location ? `${location.lat.toFixed(6)}, ${location.lng.toFixed(6)}` : "Recherche..."}
                    </p>
                </div>
            </div>

            {accuracy && (
                <div className="mb-4">
                    <div className="flex justify-between text-[10px] font-black uppercase text-gray-400 mb-1">
                        <span>Précision GPS</span>
                        <span>{Math.round(accuracy)}m</span>
                    </div>
                    <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                        <div
                            className={`h-full ${accuracy < 20 ? 'bg-[#2D6A4F]' : 'bg-orange-400'}`}
                            style={{ width: `${Math.min(100, (20 / accuracy) * 100)}%` }}
                        />
                    </div>
                </div>
            )}

            {error && (
                <div className="mb-4 p-3 bg-red-50 text-red-600 rounded-xl text-xs font-bold flex gap-2">
                    <ShieldAlert className="w-4 h-4" /> {error}
                </div>
            )}

            <div className="space-y-3">
                {demoZone ? (
                    <div className={`p-4 rounded-2xl border-2 flex items-center justify-center gap-3 ${isInside ? 'border-[#2D6A4F] bg-[#2D6A4F]/5 text-[#2D6A4F]' : 'border-red-200 bg-red-50 text-red-600'}`}>
                        {isInside ? <ShieldCheck className="w-5 h-5" /> : <ShieldAlert className="w-5 h-5" />}
                        <span className="font-black uppercase text-xs">
                            {isInside ? "ZONE DE COURS VALIDÉE" : "HORS ZONE DE COURS"}
                        </span>
                    </div>
                ) : (
                    <button
                        onClick={setZoneHere}
                        disabled={!location}
                        className="w-full py-3 bg-gray-900 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest disabled:opacity-50"
                    >
                        Définir Zone ici (Test)
                    </button>
                )}
            </div>
        </div>
    );
};

export default GeoScanner;
