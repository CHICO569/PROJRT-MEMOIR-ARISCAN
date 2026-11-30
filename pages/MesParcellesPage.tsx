import React, { useEffect, useMemo, useState } from 'react';
import { MapContainer, TileLayer, Polygon, CircleMarker, Marker, Popup, useMap, useMapEvents } from 'react-leaflet';
import * as ReactRouterDOM from 'react-router-dom';
import L from 'leaflet';
import {
  MapPin, Crosshair, Search, Trash2, Undo2, CheckCircle2,
  Sprout, Plus, Layers, Ruler, Compass, Loader2
} from 'lucide-react';
import { useAuth } from '../App';

const { useNavigate } = ReactRouterDOM as any;

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000';
const CENTRE_KAOLACK: [number, number] = [14.1652, -16.0758];
const STORAGE_POLYGONES_KEY = 'agriscan_parcelles_polygones_v1';
const STORAGE_COULEURS_KEY = 'agriscan_parcelles_couleurs_v1';
const STORAGE_LOCAL_PARCELLES_KEY = 'agriscan_parcelles_locales_v1';

const COULEURS_POLYGONE = [
  { nom: 'Doré', hex: '#D4A373' },
  { nom: 'Vert', hex: '#22C55E' },
  { nom: 'Bleu', hex: '#3B82F6' },
  { nom: 'Rouge', hex: '#EF4444' },
  { nom: 'Orange', hex: '#F59E0B' },
  { nom: 'Violet', hex: '#A855F7' },
];

interface PointGPS {
  lat: number;
  lon: number;
}

interface ParcelleItem {
  id: string;
  nom: string;
  lat: number;
  lon: number;
  surface_m2: number;
  polygone?: PointGPS[];
  couleur?: string;
  zones?: any[];
}

// Formule géodésique sphérique simple (exacte à < 0.5% pour les surfaces agricoles)
function calculerSurfaceM2(points: PointGPS[]): number {
  if (points.length < 3) return 0;
  const R = 6378137;
  let aire = 0;
  for (let i = 0; i < points.length; i++) {
    const p1 = points[i];
    const p2 = points[(i + 1) % points.length];
    const lat1 = (p1.lat * Math.PI) / 180;
    const lat2 = (p2.lat * Math.PI) / 180;
    const dLon = ((p2.lon - p1.lon) * Math.PI) / 180;
    aire += dLon * (2 + Math.sin(lat1) + Math.sin(lat2));
  }
  return Math.round(Math.abs((aire * R * R) / 2));
}

function calculerCentroide(points: PointGPS[]): PointGPS {
  const n = points.length;
  return {
    lat: Number((points.reduce((s, p) => s + p.lat, 0) / n).toFixed(6)),
    lon: Number((points.reduce((s, p) => s + p.lon, 0) / n).toFixed(6)),
  };
}

function chargerPolygonesLocaux(): Record<string, PointGPS[]> {
  try {
    const raw = localStorage.getItem(STORAGE_POLYGONES_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function sauverPolygoneLocal(parcelleId: string, polygone: PointGPS[]) {
  const map = chargerPolygonesLocaux();
  if (polygone.length === 0) {
    delete map[parcelleId];
  } else {
    map[parcelleId] = polygone;
  }
  localStorage.setItem(STORAGE_POLYGONES_KEY, JSON.stringify(map));
}

function chargerCouleursLocales(): Record<string, string> {
  try {
    const raw = localStorage.getItem(STORAGE_COULEURS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function sauverCouleurLocale(parcelleId: string, couleur: string) {
  const map = chargerCouleursLocales();
  map[parcelleId] = couleur;
  localStorage.setItem(STORAGE_COULEURS_KEY, JSON.stringify(map));
}

const creerIconeCoin = (index: number, couleur: string = '#D4A373') =>
  L.divIcon({
    className: 'custom-corner-pin',
    html: `<div style="width:26px;height:26px;border-radius:9999px;background:${couleur};color:#111827;font-weight:900;font-size:12px;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.4);">${index + 1}</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });

const MapController: React.FC<{ center: [number, number]; zoom: number }> = ({ center, zoom }) => {
  const map = useMap();
  useEffect(() => {
    map.setView(center, zoom, { animate: true });
  }, [center[0], center[1], zoom, map]);
  return null;
};

const PolygonClickHandler: React.FC<{ actif: boolean; onAddPoint: (pt: PointGPS) => void }> = ({
  actif,
  onAddPoint,
}) => {
  useMapEvents({
    click(e) {
      if (!actif) return;
      onAddPoint({
        lat: Number(e.latlng.lat.toFixed(6)),
        lon: Number(e.latlng.lng.toFixed(6)),
      });
    },
  });
  return null;
};

const MesParcellesPage: React.FC = () => {
  const { user, isDemoMode } = useAuth();
  const navigate = useNavigate();

  const [parcelles, setParcelles] = useState<ParcelleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [modeCreation, setModeCreation] = useState(false);

  // Formulaire de cadrage / création
  const [nom, setNom] = useState('');
  const [latInput, setLatInput] = useState(String(CENTRE_KAOLACK[0]));
  const [lonInput, setLonInput] = useState(String(CENTRE_KAOLACK[1]));
  const [mapCenter, setMapCenter] = useState<[number, number]>(CENTRE_KAOLACK);
  const [mapZoom, setMapZoom] = useState(16);
  const [coucheCarte, setCoucheCarte] = useState<'satellite' | 'osm'>('satellite');
  const [polygonePoints, setPolygonePoints] = useState<PointGPS[]>([]);
  const [couleurPolygone, setCouleurPolygone] = useState<string>(COULEURS_POLYGONE[0].hex);
  const [parcelleEnEditionId, setParcelleEnEditionId] = useState<string | null>(null);
  const [gpsEnCours, setGpsEnCours] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const surfaceCalculee = useMemo(() => calculerSurfaceM2(polygonePoints), [polygonePoints]);

  // Charger les parcelles existantes
  useEffect(() => {
    const charger = async () => {
      setLoading(true);
      const polygonesLocaux = chargerPolygonesLocaux();
      const couleursLocales = chargerCouleursLocales();
      let liste: ParcelleItem[] = [];

      if (user && !isDemoMode) {
        try {
          const res = await fetch(`${API_BASE_URL}/api/historique/carte?user_id=${user.id}`);
          if (res.ok) {
            const data = await res.json();
            liste = (data.parcelles || []).map((p: any) => ({
              id: p.id,
              nom: p.nom,
              lat: Number(p.lat),
              lon: Number(p.lon),
              surface_m2: Number(p.surface_m2),
              polygone: polygonesLocaux[p.id],
              couleur: couleursLocales[p.id] || COULEURS_POLYGONE[0].hex,
              zones: p.zones || [],
            }));
          }
        } catch {
          // Repli silencieux sur le stockage local
        }
      }

      try {
        const rawLocal = localStorage.getItem(STORAGE_LOCAL_PARCELLES_KEY);
        const locales: ParcelleItem[] = rawLocal ? JSON.parse(rawLocal) : [];
        for (const lp of locales) {
          if (!liste.some((x) => x.id === lp.id)) {
            liste.push({
              ...lp,
              polygone: lp.polygone || polygonesLocaux[lp.id],
              couleur: lp.couleur || couleursLocales[lp.id] || COULEURS_POLYGONE[0].hex,
            });
          }
        }
      } catch {
        // Ignorer JSON corrompu
      }

      setParcelles(liste);
      if (liste.length > 0) {
        setSelectedId(liste[0].id);
        setMapCenter([liste[0].lat, liste[0].lon]);
        setMapZoom(17);
        setModeCreation(false);
      } else {
        setModeCreation(true);
      }
      setLoading(false);
    };
    charger();
  }, [user, isDemoMode]);

  const parcelleActive = useMemo(
    () => parcelles.find((p) => p.id === selectedId) || null,
    [parcelles, selectedId]
  );

  const selectionnerParcelle = (p: ParcelleItem) => {
    setModeCreation(false);
    setSelectedId(p.id);
    setMapCenter([p.lat, p.lon]);
    setMapZoom(17);
    setMessage(null);
  };

  const utiliserMonGPS = () => {
    if (!navigator.geolocation) {
      setMessage({ type: 'err', text: "La géolocalisation n'est pas supportée par votre navigateur." });
      return;
    }
    setGpsEnCours(true);
    setMessage(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lon = Number(pos.coords.longitude.toFixed(6));
        setLatInput(String(lat));
        setLonInput(String(lon));
        setMapCenter([lat, lon]);
        setMapZoom(18);
        setGpsEnCours(false);
        setMessage({
          type: 'ok',
          text: 'Position GPS captée ! Cliquez maintenant sur les coins de votre champ sur la carte pour tracer le polygone.',
        });
      },
      () => {
        setGpsEnCours(false);
        setMessage({
          type: 'err',
          text: "Impossible d'obtenir le GPS. Saisissez les coordonnées manuellement ci-dessous.",
        });
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const zoomerSurCoordonnees = (e: React.FormEvent) => {
    e.preventDefault();
    const lat = parseFloat(latInput.replace(',', '.'));
    const lon = parseFloat(lonInput.replace(',', '.'));
    if (Number.isNaN(lat) || Number.isNaN(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      setMessage({ type: 'err', text: 'Coordonnées GPS invalides (ex: Latitude 14.1652, Longitude -16.0758).' });
      return;
    }
    setMapCenter([lat, lon]);
    setMapZoom(17);
    setMessage({
      type: 'ok',
      text: 'Carte centrée ! Cliquez sur les 4 coins (ou plus) de votre champ pour cadrer votre parcelle.',
    });
  };

  const enregistrerParcelle = async () => {
    if (parcelleEnEditionId) {
      if (polygonePoints.length < 3) {
        setMessage({ type: 'err', text: 'Placez au moins 3 coins sur la carte pour enregistrer le nouveau polygone.' });
        return;
      }
      const c = calculerCentroide(polygonePoints);
      const surf = calculerSurfaceM2(polygonePoints);
      sauverPolygoneLocal(parcelleEnEditionId, polygonePoints);
      sauverCouleurLocale(parcelleEnEditionId, couleurPolygone);
      setParcelles((prev) =>
        prev.map((p) =>
          p.id === parcelleEnEditionId
            ? { ...p, polygone: polygonePoints, couleur: couleurPolygone, surface_m2: surf, lat: c.lat, lon: c.lon }
            : p
        )
      );
      setSelectedId(parcelleEnEditionId);
      setParcelleEnEditionId(null);
      setModeCreation(false);
      setPolygonePoints([]);
      setMapCenter([c.lat, c.lon]);
      setMapZoom(17);
      setMessage({ type: 'ok', text: `Polygone mis à jour (${(surf / 10000).toFixed(2)} ha).` });
      return;
    }

    if (!nom.trim()) {
      setMessage({ type: 'err', text: 'Donnez un nom à votre parcelle (ex: Champ Dior Nord).' });
      return;
    }

    let latCentre = parseFloat(latInput.replace(',', '.'));
    let lonCentre = parseFloat(lonInput.replace(',', '.'));
    let surfaceFinale = surfaceCalculee;

    if (polygonePoints.length >= 3) {
      const c = calculerCentroide(polygonePoints);
      latCentre = c.lat;
      lonCentre = c.lon;
    } else if (Number.isNaN(latCentre) || Number.isNaN(lonCentre)) {
      setMessage({ type: 'err', text: 'Tracez un polygone (au moins 3 points) ou saisissez des coordonnées valides.' });
      return;
    }

    if (surfaceFinale <= 0) {
      surfaceFinale = 10000; // 1 ha par défaut si aucun polygone tracé
    }

    setSaving(true);
    setMessage(null);
    let nouvelleParcelle: ParcelleItem | null = null;

    if (user && !isDemoMode) {
      try {
        const res = await fetch(`${API_BASE_URL}/api/parcelles`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            user_id: user.id,
            nom: nom.trim(),
            lat: latCentre,
            lon: lonCentre,
            surface_m2: surfaceFinale,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          nouvelleParcelle = {
            id: data.id,
            nom: data.nom,
            lat: Number(data.lat),
            lon: Number(data.lon),
            surface_m2: Number(data.surface_m2),
            polygone: polygonePoints.length >= 3 ? polygonePoints : undefined,
            zones: [],
          };
        }
      } catch {
        // Repli local si backend hors ligne
      }
    }

    if (!nouvelleParcelle) {
      nouvelleParcelle = {
        id: `local-${Date.now()}`,
        nom: nom.trim(),
        lat: latCentre,
        lon: lonCentre,
        surface_m2: surfaceFinale,
        polygone: polygonePoints.length >= 3 ? polygonePoints : undefined,
        zones: [],
      };
      try {
        const rawLocal = localStorage.getItem(STORAGE_LOCAL_PARCELLES_KEY);
        const locales: ParcelleItem[] = rawLocal ? JSON.parse(rawLocal) : [];
        locales.unshift(nouvelleParcelle);
        localStorage.setItem(STORAGE_LOCAL_PARCELLES_KEY, JSON.stringify(locales));
      } catch {
        // Ignorer
      }
    }

    if (polygonePoints.length >= 3) {
      sauverPolygoneLocal(nouvelleParcelle.id, polygonePoints);
    }
    sauverCouleurLocale(nouvelleParcelle.id, couleurPolygone);
    nouvelleParcelle.couleur = couleurPolygone;

    setParcelles((prev) => [nouvelleParcelle!, ...prev]);
    setSelectedId(nouvelleParcelle.id);
    setModeCreation(false);
    setPolygonePoints([]);
    setNom('');
    setMapCenter([nouvelleParcelle.lat, nouvelleParcelle.lon]);
    setMapZoom(17);
    setSaving(false);
    setMessage({
      type: 'ok',
      text: `Parcelle « ${nouvelleParcelle.nom} » enregistrée (${(nouvelleParcelle.surface_m2 / 10000).toFixed(2)} ha).`,
    });
  };

  const changerCouleurParcelle = (parcelleId: string, hex: string) => {
    sauverCouleurLocale(parcelleId, hex);
    setParcelles((prev) => prev.map((p) => (p.id === parcelleId ? { ...p, couleur: hex } : p)));
  };

  const supprimerPolygoneParcelle = (parcelleId: string) => {
    sauverPolygoneLocal(parcelleId, []);
    setParcelles((prev) => prev.map((p) => (p.id === parcelleId ? { ...p, polygone: undefined } : p)));
    setMessage({ type: 'ok', text: 'Polygone supprimé. Vous pouvez en tracer un nouveau à tout moment.' });
  };

  const demarrerRedessinPolygone = (p: ParcelleItem) => {
    setParcelleEnEditionId(p.id);
    setNom(p.nom);
    setLatInput(String(p.lat));
    setLonInput(String(p.lon));
    setCouleurPolygone(p.couleur || COULEURS_POLYGONE[0].hex);
    setPolygonePoints(p.polygone ? [...p.polygone] : []);
    setMapCenter([p.lat, p.lon]);
    setMapZoom(17);
    setModeCreation(true);
    setMessage({ type: 'ok', text: `Modification du polygone pour « ${p.nom} ». Cliquez sur la carte.` });
  };

  const supprimerParcelle = (p: ParcelleItem) => {
    sauverPolygoneLocal(p.id, []);
    try {
      const rawLocal = localStorage.getItem(STORAGE_LOCAL_PARCELLES_KEY);
      if (rawLocal) {
        const locales: ParcelleItem[] = JSON.parse(rawLocal);
        localStorage.setItem(
          STORAGE_LOCAL_PARCELLES_KEY,
          JSON.stringify(locales.filter((x) => x.id !== p.id))
        );
      }
    } catch {
      // Ignorer
    }
    const restantes = parcelles.filter((x) => x.id !== p.id);
    setParcelles(restantes);
    if (restantes.length > 0) {
      setSelectedId(restantes[0].id);
      setMapCenter([restantes[0].lat, restantes[0].lon]);
    } else {
      setSelectedId(null);
      setModeCreation(true);
    }
    setMessage({ type: 'ok', text: `Parcelle « ${p.nom} » retirée de la liste.` });
  };

  const lancerDiagnosticSurParcelle = (p: ParcelleItem) => {
    navigate('/analyse-sol-v2', {
      state: {
        parcellePreselectionnee: {
          id: p.id,
          nom: p.nom,
          lat: p.lat,
          lon: p.lon,
          surface_m2: p.surface_m2,
        },
      },
    });
  };

  return (
    <div className="min-h-[calc(100vh-88px)] bg-[#FDFCF8] dark:bg-gray-950 py-6 px-4 sm:px-8">
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* PANNEAU GAUCHE : MES PARCELLES OU CRÉATION */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white dark:bg-gray-900 rounded-[32px] p-6 border border-gray-100 dark:border-gray-800 shadow-sm">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h1 className="text-2xl font-black text-[#1B4332] dark:text-white tracking-tight uppercase">
                  Ma Parcelle
                </h1>
                <p className="text-xs font-medium text-gray-500">
                  Enregistrez votre champ une fois, suivez ses diagnostics et lancez vos analyses en 1 clic.
                </p>
              </div>
              {!modeCreation && (
                <button
                  onClick={() => {
                    setModeCreation(true);
                    setPolygonePoints([]);
                    setMessage(null);
                  }}
                  className="shrink-0 inline-flex items-center gap-1.5 bg-[#1B4332] text-white px-4 py-2.5 rounded-2xl text-xs font-black uppercase tracking-wider hover:bg-[#2D6A4F] transition-colors"
                >
                  <Plus className="w-4 h-4" /> Ajouter
                </button>
              )}
            </div>

            {message && (
              <div
                className={`mb-4 p-3.5 rounded-2xl text-xs font-bold ${
                  message.type === 'ok'
                    ? 'bg-[#2D6A4F]/10 text-[#1B4332] border border-[#2D6A4F]/20'
                    : 'bg-red-50 text-red-700 border border-red-100'
                }`}
              >
                {message.text}
              </div>
            )}

            {modeCreation ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black uppercase tracking-widest text-[#D4A373]">
                    Nouvelle parcelle — Cadrage satellite
                  </span>
                  {parcelles.length > 0 && (
                    <button
                      onClick={() => {
                        setModeCreation(false);
                        setPolygonePoints([]);
                        if (parcelleActive) {
                          setMapCenter([parcelleActive.lat, parcelleActive.lon]);
                          setMapZoom(17);
                        }
                      }}
                      className="text-xs font-bold text-gray-500 hover:text-gray-800 underline"
                    >
                      Annuler
                    </button>
                  )}
                </div>

                <div>
                  <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1.5">
                    Nom de la parcelle
                  </label>
                  <input
                    type="text"
                    value={nom}
                    onChange={(e) => setNom(e.target.value)}
                    placeholder="Ex: Champ Keur Socé, Parcelle Dior Nord..."
                    className="w-full px-4 py-3 rounded-2xl bg-[#FDFCF8] border border-gray-200 font-bold text-sm focus:border-[#1B4332] outline-none"
                  />
                </div>

                {/* LOCALISATION : GPS OU SAISIE COORDONNÉES */}
                <div className="bg-[#F0F4F2] dark:bg-gray-800/60 p-4 rounded-2xl space-y-3">
                  <div className="text-[10px] font-black uppercase tracking-widest text-[#1B4332] dark:text-gray-300">
                    1. Localiser votre champ sur la carte
                  </div>

                  <button
                    type="button"
                    onClick={utiliserMonGPS}
                    disabled={gpsEnCours}
                    className="w-full flex items-center justify-center gap-2 bg-[#1B4332] text-white py-3 rounded-xl text-xs font-black uppercase tracking-wider hover:bg-[#2D6A4F] transition-colors disabled:opacity-60"
                  >
                    {gpsEnCours ? <Loader2 className="w-4 h-4 animate-spin" /> : <Crosshair className="w-4 h-4" />}
                    {gpsEnCours ? 'Recherche GPS...' : 'Utiliser ma position GPS actuelle'}
                  </button>

                  <form onSubmit={zoomerSurCoordonnees} className="space-y-2 pt-1">
                    <div className="text-[10px] font-bold text-gray-600 dark:text-gray-400">
                      Ou saisir les coordonnées GPS (puis zoomer) :
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={latInput}
                        onChange={(e) => setLatInput(e.target.value)}
                        placeholder="Latitude (ex: 14.1652)"
                        className="px-3 py-2.5 rounded-xl bg-white border border-gray-200 text-xs font-bold outline-none focus:border-[#1B4332]"
                      />
                      <input
                        type="text"
                        value={lonInput}
                        onChange={(e) => setLonInput(e.target.value)}
                        placeholder="Longitude (ex: -16.0758)"
                        className="px-3 py-2.5 rounded-xl bg-white border border-gray-200 text-xs font-bold outline-none focus:border-[#1B4332]"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full flex items-center justify-center gap-2 bg-white border border-[#1B4332]/20 text-[#1B4332] py-2.5 rounded-xl text-xs font-black uppercase tracking-wider hover:bg-gray-50 transition-colors"
                    >
                      <Search className="w-3.5 h-3.5" /> Zoomer sur ces coordonnées
                    </button>
                  </form>
                </div>

                {/* POLYGONE & SURFACE */}
                <div className="bg-[#FDFCF8] border border-gray-200 p-4 rounded-2xl space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-widest text-[#1B4332]">
                      2. Cadrer avec le polygone ({polygonePoints.length} points)
                    </span>
                    {polygonePoints.length > 0 && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPolygonePoints((prev) => prev.slice(0, -1))}
                          className="p-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700"
                          title="Annuler le dernier point"
                        >
                          <Undo2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPolygonePoints([])}
                          className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600"
                          title="Effacer le polygone"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-gray-500">
                    Cliquez directement sur les coins de votre parcelle sur la carte satellite à droite.
                  </p>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[10px] font-black uppercase tracking-widest text-gray-500">
                      Couleur :
                    </span>
                    <div className="flex items-center gap-2">
                      {COULEURS_POLYGONE.map((c) => (
                        <button
                          key={c.hex}
                          type="button"
                          onClick={() => setCouleurPolygone(c.hex)}
                          title={c.nom}
                          style={{ backgroundColor: c.hex }}
                          className={`w-6 h-6 rounded-full border-2 transition-transform ${
                            couleurPolygone === c.hex ? 'border-gray-900 scale-115 shadow' : 'border-white'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between bg-white px-4 py-3 rounded-xl border border-gray-100">
                    <span className="text-xs font-bold text-gray-500 flex items-center gap-1.5">
                      <Ruler className="w-4 h-4 text-[#D4A373]" /> Surface estimée :
                    </span>
                    <span className="text-sm font-black text-[#1B4332]">
                      {polygonePoints.length >= 3
                        ? `${(surfaceCalculee / 10000).toFixed(2)} ha (${surfaceCalculee.toLocaleString('fr-FR')} m²)`
                        : 'Tracez au moins 3 coins'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={enregistrerParcelle}
                  disabled={saving}
                  className="w-full flex items-center justify-center gap-2 bg-[#D4A373] text-[#1B4332] py-4 rounded-2xl text-xs font-black uppercase tracking-widest shadow-md hover:brightness-95 transition-all disabled:opacity-50"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  {saving ? 'Enregistrement...' : 'Enregistrer ma parcelle'}
                </button>
              </div>
            ) : loading ? (
              <div className="py-12 flex flex-col items-center gap-3 text-gray-400">
                <Loader2 className="w-7 h-7 animate-spin text-[#1B4332]" />
                <span className="text-xs font-bold">Chargement de vos parcelles...</span>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {parcelles.map((p) => {
                    const active = p.id === selectedId;
                    return (
                      <button
                        key={p.id}
                        onClick={() => selectionnerParcelle(p)}
                        className={`w-full text-left p-4 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                          active
                            ? 'bg-[#1B4332] text-white border-[#1B4332] shadow-md'
                            : 'bg-[#FDFCF8] text-gray-800 border-gray-100 hover:border-[#2D6A4F]/40'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-black text-sm truncate">{p.nom}</div>
                          <div className={`text-[11px] font-semibold mt-0.5 ${active ? 'text-white/75' : 'text-gray-500'}`}>
                            {(p.surface_m2 / 10000).toFixed(2)} ha · {p.lat.toFixed(4)}, {p.lon.toFixed(4)}
                          </div>
                        </div>
                        <MapPin className={`w-5 h-5 shrink-0 ${active ? 'text-[#D4A373]' : 'text-[#2D6A4F]'}`} />
                      </button>
                    );
                  })}
                </div>

                {parcelleActive && (
                  <div className="bg-[#F0F4F2] dark:bg-gray-800/60 p-5 rounded-3xl space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black uppercase tracking-widest text-[#2D6A4F]">
                        Fiche Parcelle Active
                      </span>
                      <span className="text-xs font-black text-[#1B4332] bg-white px-3 py-1 rounded-full">
                        {(parcelleActive.surface_m2 / 10000).toFixed(2)} ha
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="bg-white p-3 rounded-2xl">
                        <div className="text-[10px] font-bold text-gray-400 uppercase flex items-center gap-1">
                          <Compass className="w-3 h-3" /> Coordonnées
                        </div>
                        <div className="font-black text-gray-800 mt-1">
                          {parcelleActive.lat.toFixed(5)}, {parcelleActive.lon.toFixed(5)}
                        </div>
                      </div>
                      <div className="bg-white p-3 rounded-2xl">
                        <div className="text-[10px] font-bold text-gray-400 uppercase flex items-center gap-1">
                          <Layers className="w-3 h-3" /> Zones / Diagnostics
                        </div>
                        <div className="font-black text-gray-800 mt-1">
                          {parcelleActive.zones?.length || 0} zone(s)
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 bg-white px-3.5 py-2.5 rounded-2xl">
                      <span className="text-[10px] font-black uppercase tracking-widest text-gray-500">
                        Couleur polygone :
                      </span>
                      <div className="flex items-center gap-2">
                        {COULEURS_POLYGONE.map((c) => (
                          <button
                            key={c.hex}
                            type="button"
                            onClick={() => changerCouleurParcelle(parcelleActive.id, c.hex)}
                            title={c.nom}
                            style={{ backgroundColor: c.hex }}
                            className={`w-5 h-5 rounded-full border-2 transition-transform ${
                              (parcelleActive.couleur || COULEURS_POLYGONE[0].hex) === c.hex
                                ? 'border-gray-900 scale-125 shadow'
                                : 'border-white'
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => demarrerRedessinPolygone(parcelleActive)}
                        className="px-2.5 py-2 rounded-xl bg-white border border-gray-200 text-[10px] font-black uppercase tracking-wider text-[#1B4332] hover:bg-gray-50 transition-colors"
                      >
                        {parcelleActive.polygone?.length ? 'Modifier polygone' : 'Tracer polygone'}
                      </button>
                      <button
                        type="button"
                        disabled={!parcelleActive.polygone?.length}
                        onClick={() => supprimerPolygoneParcelle(parcelleActive.id)}
                        className="px-2.5 py-2 rounded-xl bg-white border border-amber-200 text-[10px] font-black uppercase tracking-wider text-amber-700 hover:bg-amber-50 disabled:opacity-40 transition-colors"
                      >
                        Effacer polygone
                      </button>
                      <button
                        type="button"
                        onClick={() => supprimerParcelle(parcelleActive)}
                        className="px-2.5 py-2 rounded-xl bg-white border border-red-200 text-[10px] font-black uppercase tracking-wider text-red-600 hover:bg-red-50 transition-colors"
                      >
                        Supprimer
                      </button>
                    </div>

                    <button
                      onClick={() => lancerDiagnosticSurParcelle(parcelleActive)}
                      className="w-full flex items-center justify-center gap-2 bg-[#1B4332] text-white py-4 rounded-2xl text-xs font-black uppercase tracking-widest shadow-lg hover:bg-[#2D6A4F] transition-all"
                    >
                      <Sprout className="w-4 h-4 text-[#D4A373]" />
                      Lancer un diagnostic sur cette parcelle
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* CARTE SATELLITE INTERACTIVE À DROITE */}
        <div className="lg:col-span-7 bg-white dark:bg-gray-900 rounded-[32px] border border-gray-100 dark:border-gray-800 shadow-sm overflow-hidden min-h-[520px] relative">
          <div className="absolute top-3 left-14 right-3 z-[400] flex flex-wrap items-center justify-between gap-2 pointer-events-none">
            <div className="pointer-events-auto bg-white/95 backdrop-blur px-4 py-2 rounded-2xl shadow-md border border-gray-100 text-xs font-black text-[#1B4332]">
              {modeCreation
                ? '🛰️ Cliquez sur la carte pour placer les coins du polygone'
                : `🛰️ Vue Satellite HD : ${parcelleActive?.nom || 'Bassin Arachidier'}`}
            </div>
            <div className="pointer-events-auto flex bg-white/95 backdrop-blur rounded-2xl p-1 shadow-md border border-gray-100">
              <button
                type="button"
                onClick={() => setCoucheCarte('satellite')}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase transition-colors ${
                  coucheCarte === 'satellite' ? 'bg-[#1B4332] text-white' : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                Satellite HD
              </button>
              <button
                type="button"
                onClick={() => setCoucheCarte('osm')}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase transition-colors ${
                  coucheCarte === 'osm' ? 'bg-[#1B4332] text-white' : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                Plan
              </button>
            </div>
          </div>

          <MapContainer center={mapCenter} zoom={mapZoom} maxZoom={21} className="w-full h-full min-h-[520px]">
            {coucheCarte === 'satellite' ? (
              <TileLayer
                url="https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}"
                attribution="Google Satellite"
                maxZoom={21}
                maxNativeZoom={20}
              />
            ) : (
              <TileLayer
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                attribution="&copy; OpenStreetMap"
                maxZoom={19}
              />
            )}
            <MapController center={mapCenter} zoom={mapZoom} />
            <PolygonClickHandler
              actif={modeCreation}
              onAddPoint={(pt) => setPolygonePoints((prev) => [...prev, pt])}
            />

            {/* Polygone en cours de dessin */}
            {modeCreation && polygonePoints.length >= 2 && (
              <Polygon
                positions={polygonePoints.map((p) => [p.lat, p.lon] as [number, number])}
                pathOptions={{ color: couleurPolygone, weight: 3, fillColor: couleurPolygone, fillOpacity: 0.28 }}
              />
            )}
            {modeCreation &&
              polygonePoints.map((p, idx) => (
                <Marker key={idx} position={[p.lat, p.lon]} icon={creerIconeCoin(idx, couleurPolygone)} />
              ))}

            {/* Parcelles enregistrées */}
            {!modeCreation &&
              parcelles.map((p) => {
                const couleur = p.couleur || COULEURS_POLYGONE[0].hex;
                return (
                <React.Fragment key={p.id}>
                  {p.polygone && p.polygone.length >= 3 && (
                    <Polygon
                      positions={p.polygone.map((pt) => [pt.lat, pt.lon] as [number, number])}
                      pathOptions={{
                        color: couleur,
                        weight: p.id === selectedId ? 4 : 2.5,
                        fillColor: couleur,
                        fillOpacity: p.id === selectedId ? 0.32 : 0.16,
                      }}
                    />
                  )}
                  <CircleMarker
                    center={[p.lat, p.lon]}
                    radius={p.id === selectedId ? 9 : 6}
                    pathOptions={{
                      color: '#ffffff',
                      weight: 2,
                      fillColor: couleur,
                      fillOpacity: 1,
                    }}
                  >
                    <Popup>
                      <div className="text-xs font-bold">
                        <div className="text-[#1B4332] font-black">{p.nom}</div>
                        <div>{(p.surface_m2 / 10000).toFixed(2)} ha</div>
                      </div>
                    </Popup>
                  </CircleMarker>
                </React.Fragment>
                );
              })}
          </MapContainer>
        </div>
      </div>
    </div>
  );
};

export default MesParcellesPage;
