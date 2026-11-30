import React, { useEffect, useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from 'react-leaflet';
import { Map as MapIcon, Info, Filter, Loader2 } from 'lucide-react';
import BackButton from '../components/BackButton';
import { useAuth } from '../App';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000';

// Centre par défaut : bassin arachidier Kaolack-Saloum (même point de repli que
// SoilAnalysisFlow.tsx), utilisé tant qu'aucune parcelle réelle n'est chargée.
const CENTRE_KAOLACK: [number, number] = [14.1652, -16.0758];

interface DiagnosticCarte {
  id: string;
  date: string;
  texture_argile: number | null;
  texture_sable: number | null;
  texture_limon: number | null;
  ph: number | null;
  niveau_confiance: string | null;
  npk_indicatif_non_valide: boolean;
}

interface ItkCarte {
  id: string;
  culture_recommandee: string | null;
  niveau_confiance: string | null;
}

interface ZoneCarte {
  id: string;
  numero_zone: number;
  lat: number | null;
  lon: number | null;
  classe_vegetation: string | null;
  diagnostic: DiagnosticCarte | null;
  itk: ItkCarte | null;
}

interface ParcelleCarte {
  id: string;
  nom: string;
  lat: number;
  lon: number;
  surface_m2: number;
  zones: ZoneCarte[];
}

const SetViewOnData = ({ parcelles }: { parcelles: ParcelleCarte[] }) => {
  const map = useMap();
  useEffect(() => {
    if (parcelles.length > 0) {
      map.setView([parcelles[0].lat, parcelles[0].lon], 15);
    }
  }, [parcelles, map]);
  return null;
};

// Couleur dérivée du niveau de confiance réel du diagnostic (fusion_agent.py) —
// pas de statut "Fertile"/"Carence" fictif : on n'affiche que ce que le SMA a
// vraiment calculé.
const couleurConfiance = (niveau: string | null | undefined): string => {
  if (niveau === 'eleve' || niveau === 'élevé') return '#2D6A4F';
  if (niveau === 'moyen') return '#FBBF24';
  if (niveau === 'faible') return '#DC2626';
  return '#9CA3AF';
};

const InteractiveMapPage: React.FC = () => {
  const { user, isDemoMode } = useAuth();
  const [parcelles, setParcelles] = useState<ParcelleCarte[]>([]);
  const [loading, setLoading] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [afficherZones, setAfficherZones] = useState(true);

  useEffect(() => {
    if (!user || isDemoMode) {
      setLoading(false);
      return;
    }
    const charger = async () => {
      setLoading(true);
      setErreur(null);
      try {
        const res = await fetch(`${API_BASE_URL}/api/historique/carte?user_id=${user.id}`);
        if (!res.ok) throw new Error(`Erreur serveur (${res.status})`);
        const data = await res.json();
        setParcelles(data.parcelles || []);
      } catch (e: any) {
        setErreur(e.message || "Impossible de charger la carte");
      } finally {
        setLoading(false);
      }
    };
    charger();
  }, [user, isDemoMode]);

  const totalZones = parcelles.reduce((acc, p) => acc + p.zones.length, 0);

  return (
    <div className="h-[calc(100vh-64px)] flex flex-col md:flex-row overflow-hidden">
      {/* Sidebar Controls */}
      <div className="w-full md:w-80 bg-white border-r border-gray-200 p-6 overflow-y-auto">
        <BackButton />
        <h1 className="text-xl font-bold flex items-center mb-6 text-[#2D6A4F]">
          <MapIcon className="w-5 h-5 mr-2" /> Cartographie des sols
        </h1>

        {(!user || isDemoMode) && (
          <div className="bg-orange-50 border border-orange-100 p-4 rounded-xl text-sm text-orange-700 mb-6">
            Connexion requise (mode réel) pour afficher vos parcelles sur la carte.
          </div>
        )}

        {user && !isDemoMode && (
          <div className="space-y-6">
            <div className="bg-gray-50 p-4 rounded-xl">
              <h3 className="text-xs font-bold text-gray-400 uppercase mb-3 flex items-center">
                <Filter className="w-3 h-3 mr-1" /> Filtres
              </h3>
              <div className="space-y-2">
                <label className="flex items-center space-x-2 text-sm">
                  <input
                    type="checkbox"
                    checked={afficherZones}
                    onChange={(e) => setAfficherZones(e.target.checked)}
                    className="rounded text-[#2D6A4F]"
                  />
                  <span>Afficher les zones diagnostiquées</span>
                </label>
              </div>
              <p className="text-[10px] text-gray-400 mt-2">
                {parcelles.length} parcelle(s), {totalZones} zone(s)
              </p>
            </div>

            <div>
              <h3 className="text-xs font-bold text-gray-400 uppercase mb-3">Légende (niveau de confiance)</h3>
              <div className="space-y-3">
                <div className="flex items-center space-x-3">
                  <div className="w-4 h-4 bg-[#2D6A4F] rounded-full"></div>
                  <span className="text-xs">Confiance élevée</span>
                </div>
                <div className="flex items-center space-x-3">
                  <div className="w-4 h-4 bg-[#FBBF24] rounded-full"></div>
                  <span className="text-xs">Confiance moyenne</span>
                </div>
                <div className="flex items-center space-x-3">
                  <div className="w-4 h-4 bg-[#DC2626] rounded-full"></div>
                  <span className="text-xs">Confiance faible</span>
                </div>
                <div className="flex items-center space-x-3">
                  <div className="w-4 h-4 bg-[#9CA3AF] rounded-full"></div>
                  <span className="text-xs">Pas encore diagnostiquée</span>
                </div>
              </div>
            </div>

            <div className="bg-blue-50 p-4 rounded-xl flex items-start space-x-3">
              <Info className="w-4 h-4 text-blue-500 mt-1 flex-shrink-0" />
              <p className="text-[10px] text-blue-700 leading-tight">
                Chaque parcelle n'a qu'un point GPS (pas de contour de terrain) : les zones
                sont affichées en cercles, pas en polygones.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Map View */}
      <div className="flex-grow relative bg-gray-100 min-h-[400px]">
        {loading && (
          <div className="absolute inset-0 z-[1000] flex items-center justify-center bg-white/70">
            <Loader2 className="w-6 h-6 animate-spin text-[#2D6A4F]" />
          </div>
        )}
        {erreur && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[1000] bg-red-50 border border-red-200 text-red-700 text-xs px-4 py-2 rounded-lg">
            {erreur}
          </div>
        )}
        {!loading && !erreur && user && !isDemoMode && parcelles.length === 0 && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[1000] bg-white border border-gray-200 text-gray-600 text-xs px-4 py-2 rounded-lg">
            Aucune parcelle analysée pour l'instant. Lancez une analyse de sol pour la voir apparaître ici.
          </div>
        )}
        <MapContainer
          center={parcelles.length > 0 ? [parcelles[0].lat, parcelles[0].lon] : CENTRE_KAOLACK}
          zoom={14}
          style={{ height: '100%', width: '100%' }}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {parcelles.map((parcelle) => (
            <CircleMarker
              key={parcelle.id}
              center={[parcelle.lat, parcelle.lon]}
              radius={12}
              pathOptions={{
                fillColor: couleurConfiance(parcelle.zones[0]?.diagnostic?.niveau_confiance),
                color: 'white',
                weight: 2,
                fillOpacity: 0.8,
              }}
            >
              <Popup>
                <div className="min-w-[180px] p-1">
                  <h3 className="font-bold text-gray-900 border-b pb-1 mb-2">{parcelle.nom}</h3>
                  <p className="text-xs mb-1"><strong>Surface :</strong> {parcelle.surface_m2.toLocaleString()} m²</p>
                  <p className="text-xs mb-2"><strong>Zones :</strong> {parcelle.zones.length}</p>
                  {parcelle.zones.length === 0 && (
                    <p className="text-[10px] text-gray-400">Pas encore de zone/diagnostic pour cette parcelle.</p>
                  )}
                  {parcelle.zones.map((zone) => (
                    <div key={zone.id} className="border-t pt-2 mt-2 first:border-t-0 first:mt-0 first:pt-0">
                      <p className="text-[11px] font-semibold text-gray-700">Zone {zone.numero_zone}</p>
                      {zone.classe_vegetation && (
                        <p className="text-[10px] text-gray-500">Végétation indicatrice : {zone.classe_vegetation}</p>
                      )}
                      {zone.diagnostic ? (
                        <>
                          <p className="text-[10px]">
                            pH : <span className={zone.diagnostic.ph !== null && zone.diagnostic.ph < 6 ? 'text-red-500 font-bold' : 'text-green-600 font-bold'}>
                              {zone.diagnostic.ph ?? 'N/A'}
                            </span>
                          </p>
                          <p className="text-[10px]">Confiance : {zone.diagnostic.niveau_confiance ?? 'N/A'}</p>
                          {zone.itk?.culture_recommandee && (
                            <p className="text-[10px] font-bold text-[#2D6A4F] mt-1">
                              Culture recommandée : {zone.itk.culture_recommandee}
                            </p>
                          )}
                        </>
                      ) : (
                        <p className="text-[10px] text-gray-400">Pas encore diagnostiquée</p>
                      )}
                    </div>
                  ))}
                </div>
              </Popup>
            </CircleMarker>
          ))}
          {afficherZones &&
            parcelles.flatMap((parcelle) =>
              parcelle.zones
                .filter((z) => z.lat !== null && z.lon !== null)
                .map((zone) => (
                  <CircleMarker
                    key={zone.id}
                    center={[zone.lat as number, zone.lon as number]}
                    radius={6}
                    pathOptions={{
                      fillColor: couleurConfiance(zone.diagnostic?.niveau_confiance),
                      color: 'white',
                      weight: 1,
                      fillOpacity: 0.9,
                    }}
                  >
                    <Popup>
                      <div className="min-w-[150px] p-1 text-xs">
                        <p className="font-bold">{parcelle.nom} — Zone {zone.numero_zone}</p>
                        {zone.classe_vegetation && <p>Végétation : {zone.classe_vegetation}</p>}
                        {zone.diagnostic?.ph !== undefined && <p>pH : {zone.diagnostic?.ph ?? 'N/A'}</p>}
                        {zone.itk?.culture_recommandee && <p>Culture : {zone.itk.culture_recommandee}</p>}
                      </div>
                    </Popup>
                  </CircleMarker>
                ))
            )}
          <SetViewOnData parcelles={parcelles} />
        </MapContainer>
      </div>
    </div>
  );
};

export default InteractiveMapPage;
