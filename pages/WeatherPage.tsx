import React, { useState, useEffect } from 'react';
import { 
  CloudSun, Droplets, Wind, MapPin,
  AlertTriangle, Info, RefreshCw, 
  Zap, Sparkles, ChevronRight, CloudRain, ArrowLeft
} from 'lucide-react';

interface DailyForecast {
  date: string;
  tempMax: number;
  weatherCode: number;
  rainChance: number;
}

interface WeatherData {
  city: string;
  region: string;
  temp: number;
  humidity: number;
  windSpeed: number;
  windDir: string;
  condition: string;
  rainChance: number;
  risk: string;
  // 7 prochains jours (Open-Meteo `daily`) — vide si l'API n'a pas répondu (mockData) :
  // pas de fausse prévision à 34+i%3 degrés en repli, un tableau vide est honnête et
  // le rendu du composant gère ce cas explicitement (voir le bloc "Forecast Grid").
  dailyForecast: DailyForecast[];
}

// Régions du Sénégal avec leurs coordonnées
const SENEGAL_REGIONS = [
  { name: "Dakar", lat: 14.7167, lng: -17.4677 },
  { name: "Thiès", lat: 14.7889, lng: -16.9261 },
  { name: "Diourbel", lat: 14.6542, lng: -16.2336 },
  { name: "Fatick", lat: 14.3333, lng: -16.4167 },
  { name: "Kaolack", lat: 14.1652, lng: -16.0758 },
  { name: "Louga", lat: 15.6167, lng: -16.2167 },
  { name: "Matam", lat: 15.6556, lng: -13.2553 },
  { name: "Saint-Louis", lat: 16.0183, lng: -16.4897 },
  { name: "Tambacounda", lat: 13.7708, lng: -13.6678 },
  { name: "Kaffrine", lat: 14.1064, lng: -15.5503 },
  { name: "Kédougou", lat: 12.5597, lng: -12.1750 },
  { name: "Kolda", lat: 12.8833, lng: -14.9500 },
  { name: "Sédhiou", lat: 12.7086, lng: -15.5569 },
  { name: "Ziguinchor", lat: 12.5833, lng: -16.2667 }
];

// Icône selon le vrai weather_code Open-Meteo (WMO) — utilisée par la grille de
// prévisions à 7 jours. Mêmes seuils que getWeatherCondition() dans fetchWeatherData
// (gardés en phase manuellement : pas mutualisés car celui-ci renvoie un composant
// icône, l'autre une string, et ni l'un ni l'autre n'était exporté jusqu'ici).
const iconePourCode = (code: number) => {
  if (code === 0) return CloudSun;
  if (code <= 3) return CloudSun;
  if (code <= 48) return CloudSun;
  if (code <= 67) return CloudRain;
  if (code <= 82) return CloudRain;
  return Zap;
};

export default function WeatherPage() {
  const [loading, setLoading] = useState(true);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [selectedRegion, setSelectedRegion] = useState<string>("Dakar");
  const [advice, setAdvice] = useState<string>("");
  const [isGeneratingAdvice, setIsGeneratingAdvice] = useState(false);
  const [showRegionSelector, setShowRegionSelector] = useState(false);

  const fetchWeatherData = async (regionName: string) => {
    setLoading(true);
    try {
      const region = SENEGAL_REGIONS.find(r => r.name === regionName);
      if (!region) return;

      const { lat, lng } = region;
      
      // Appel à l'API Open-Meteo pour données météo réelles. weather_code ajouté au
      // daily (en plus de current) pour avoir une vraie icône par jour dans la grille
      // de prévisions — avant, l'icône et la température de chaque jour de la grille
      // étaient fabriquées (`34 + i%3`, icône selon i%3/i%2) alors que ces vraies
      // valeurs journalières étaient déjà récupérées ici et simplement jetées.
      const weatherResponse = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,wind_direction_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=auto`
      );
      const weatherJson = await weatherResponse.json();

      // Conversion du code météo en description
      const getWeatherCondition = (code: number) => {
        if (code === 0) return "Ciel dégagé";
        if (code <= 3) return "Partiellement nuageux";
        if (code <= 48) return "Brouillard";
        if (code <= 67) return "Pluie";
        if (code <= 77) return "Neige";
        if (code <= 82) return "Averses";
        if (code <= 99) return "Orage";
        return "Variable";
      };

      // Détermination de la région agricole
      const getAgriRegion = (name: string) => {
        if (["Kaolack", "Fatick", "Kaffrine"].includes(name)) return "Bassin Arachidier";
        if (["Saint-Louis", "Matam", "Louga"].includes(name)) return "Vallée du Fleuve Sénégal";
        if (["Tambacounda", "Kédougou"].includes(name)) return "Sénégal Oriental";
        if (["Kolda", "Sédhiou", "Ziguinchor"].includes(name)) return "Casamance";
        if (["Dakar", "Thiès", "Diourbel"].includes(name)) return "Zone Occidentale";
        return "Sénégal";
      };

      // Détermination du risque agricole
      const temp = weatherJson.current.temperature_2m;
      const humidity = weatherJson.current.relative_humidity_2m;
      const windSpeed = weatherJson.current.wind_speed_10m;
      
      const getRisk = (t: number, h: number, w: number) => {
        if (t > 38 && h < 30) return "Stress thermique et hydrique sévère";
        if (t > 35 && w > 25) return "Évaporation excessive (vent fort)";
        if (t > 35) return "Stress hydrique modéré";
        if (h < 25) return "Air très sec - Harmattan";
        if (h > 85 && t > 25) return "Risque fongique élevé";
        if (w > 30) return "Vent violent - Risque mécanique";
        return "Conditions favorables";
      };

      // Conversion direction du vent
      const getWindDirection = (deg: number) => {
        if (deg >= 337.5 || deg < 22.5) return "Nord";
        if (deg < 67.5) return "Nord-Est";
        if (deg < 112.5) return "Est";
        if (deg < 157.5) return "Sud-Est";
        if (deg < 202.5) return "Sud";
        if (deg < 247.5) return "Sud-Ouest";
        if (deg < 292.5) return "Ouest";
        return "Nord-Ouest";
      };

      const dailyForecast: DailyForecast[] = (weatherJson.daily?.time || []).map((date: string, i: number) => ({
        date,
        tempMax: Math.round(weatherJson.daily.temperature_2m_max[i]),
        weatherCode: weatherJson.daily.weather_code[i],
        rainChance: weatherJson.daily.precipitation_probability_max[i] || 0,
      }));

      const realData: WeatherData = {
        city: regionName,
        region: getAgriRegion(regionName),
        temp: Math.round(weatherJson.current.temperature_2m),
        humidity: weatherJson.current.relative_humidity_2m,
        windSpeed: Math.round(weatherJson.current.wind_speed_10m),
        windDir: getWindDirection(weatherJson.current.wind_direction_10m),
        condition: getWeatherCondition(weatherJson.current.weather_code),
        rainChance: weatherJson.daily.precipitation_probability_max[0] || 0,
        risk: getRisk(weatherJson.current.temperature_2m, weatherJson.current.relative_humidity_2m, weatherJson.current.wind_speed_10m),
        dailyForecast,
      };

      setWeather(realData);
      generateAgriAdvice(realData);
      setLoading(false);
    } catch (error) {
      console.error("Erreur lors de la récupération des données météo:", error);
      const mockData: WeatherData = {
        city: regionName,
        region: "Données indisponibles",
        temp: 30,
        humidity: 50,
        windSpeed: 15,
        windDir: "Variable",
        condition: "Données en cours",
        rainChance: 10,
        risk: "Évaluation en cours",
        // Pas de prévisions inventées : la grille "Forecast" gère un tableau vide en
        // affichant un message honnête plutôt qu'un faux 34/35/36° en boucle.
        dailyForecast: [],
      };
      setWeather(mockData);
      generateAgriAdvice(mockData);
      setLoading(false);
    }
  };

  // Conseil agricole généré localement (règles simples à partir des données météo réelles).
  // NOTE : une version antérieure appelait api.anthropic.com directement depuis le navigateur,
  // sans clé/authentification — l'appel échouait donc systématiquement (401) et retombait sur
  // un texte générique codé en dur, en se faisant passer pour un conseil "IA". Retiré au profit
  // d'une génération déterministe et honnête, qui fonctionne aussi hors ligne. À remplacer par un
  // vrai appel LLM (via un backend qui protège la clé) quand ce backend existera.
  const generateAgriAdvice = async (data: WeatherData) => {
    setIsGeneratingAdvice(true);
    const tips: string[] = [];

    if (data.rainChance >= 60) {
      tips.push(`Forte chance de pluie (${data.rainChance}%) : reportez l'irrigation et les traitements phytosanitaires prévus aujourd'hui.`);
    } else if (data.humidity < 30 && data.temp >= 32) {
      tips.push(`Air très sec (humidité ${data.humidity}%) et chaleur (${data.temp}°C) : arrosez tôt le matin ou en soirée pour limiter l'évaporation.`);
    } else if (data.temp >= 32) {
      tips.push(`Forte chaleur prévue (${data.temp}°C) : privilégiez l'irrigation aux heures fraîches, avant 9h ou après 17h.`);
    } else {
      tips.push(`Conditions modérées (${data.temp}°C, humidité ${data.humidity}%) : maintenez un arrosage régulier le matin.`);
    }

    if (data.windSpeed >= 25) {
      tips.push(`Vent soutenu (${data.windSpeed} km/h, ${data.windDir}) : protégez les jeunes plants avec des brise-vents et évitez les traitements par pulvérisation.`);
    } else if (data.humidity < 35) {
      tips.push(`Risque d'harmattan : surveillez le dessèchement du sol en surface et paillez si possible.`);
    }

    setAdvice(tips.join(' '));
    setIsGeneratingAdvice(false);
  };

  // Fonction pour trouver la région la plus proche
  const findNearestRegion = (lat: number, lng: number) => {
    let nearest = SENEGAL_REGIONS[0];
    let minDistance = Infinity;

    SENEGAL_REGIONS.forEach(region => {
      // Formule de distance euclidienne simple
      const distance = Math.sqrt(
        Math.pow(region.lat - lat, 2) + Math.pow(region.lng - lng, 2)
      );
      if (distance < minDistance) {
        minDistance = distance;
        nearest = region;
      }
    });

    return nearest.name;
  };

  useEffect(() => {
    // Détection automatique de la position
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const { latitude, longitude } = position.coords;
          const nearestRegion = findNearestRegion(latitude, longitude);
          setSelectedRegion(nearestRegion);
          fetchWeatherData(nearestRegion);
        },
        (error) => {
          console.warn("Géolocalisation refusée, utilisation de Dakar par défaut:", error);
          // Si la géolocalisation échoue, on utilise Dakar par défaut
          setSelectedRegion("Dakar");
          fetchWeatherData("Dakar");
        },
        {
          enableHighAccuracy: true,
          timeout: 5000,
          maximumAge: 0
        }
      );
    } else {
      // Si le navigateur ne supporte pas la géolocalisation
      setSelectedRegion("Dakar");
      fetchWeatherData("Dakar");
    }
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100">
      <div className="max-w-7xl mx-auto px-4 py-16">
        
        {/* Back Button */}
        <button 
          onClick={() => window.history.back()}
          className="mb-8 flex items-center gap-2 text-gray-600 hover:text-gray-900 transition-colors font-bold hover:scale-105 transform"
        >
          <ArrowLeft className="w-5 h-5" />
          <span className="text-sm uppercase tracking-wider">Retour</span>
        </button>

        {/* Header Section */}
        <div className="text-center mb-16">
          <div className="inline-flex items-center gap-2 bg-[#D4A373]/10 px-4 py-2 rounded-full mb-4 cursor-pointer hover:bg-[#D4A373]/20 transition-all" onClick={() => setShowRegionSelector(!showRegionSelector)}>
            <MapPin className="w-4 h-4 text-[#7B4B2A]" />
            <span className="text-[10px] font-black uppercase tracking-widest text-[#7B4B2A]">{selectedRegion} (Auto-détecté)</span>
            <ChevronRight className={`w-3 h-3 text-[#7B4B2A] transition-transform ${showRegionSelector ? 'rotate-90' : ''}`} />
          </div>
          
          {/* Sélecteur de région */}
          {showRegionSelector && (
            <div className="mb-8 p-8 bg-white rounded-[40px] shadow-xl border border-gray-100 max-w-4xl mx-auto">
              <p className="text-xs font-black uppercase tracking-widest text-gray-400 mb-6">Changer de région manuellement</p>
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
                {SENEGAL_REGIONS.map((region) => (
                  <button
                    key={region.name}
                    onClick={() => {
                      setSelectedRegion(region.name);
                      fetchWeatherData(region.name);
                      setShowRegionSelector(false);
                    }}
                    className={`p-4 rounded-[20px] font-bold text-sm transition-all ${
                      selectedRegion === region.name
                        ? 'bg-[#2D6A4F] text-white shadow-lg scale-105'
                        : 'bg-gray-50 text-gray-700 hover:bg-gray-100 hover:scale-105'
                    }`}
                  >
                    {region.name}
                  </button>
                ))}
              </div>
            </div>
          )}
          
          <h1 className="text-5xl lg:text-7xl font-black mb-6 uppercase tracking-tighter text-gray-900 leading-[0.85]">
            Météo <br /><span className="text-[#2D6A4F]">Agricole.</span>
          </h1>
          <p className="text-gray-400 font-bold uppercase text-[10px] tracking-[0.4em]">Données en temps réel pour votre parcelle</p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-32">
            <RefreshCw className="w-16 h-16 animate-spin text-[#2D6A4F] mb-6" />
            <p className="font-black text-gray-400 uppercase text-xs tracking-widest animate-pulse">Synchronisation satellite en cours...</p>
          </div>
        ) : weather && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            
            {/* Main Weather Card */}
            <div 
              className="lg:col-span-2 bg-[#081c15] text-white rounded-[60px] p-12 relative overflow-hidden shadow-2xl transform transition-all duration-500 hover:scale-[1.02]"
              style={{ animation: 'fadeInUp 0.6s ease-out' }}
            >
              <div className="absolute top-[-20px] right-[-20px] opacity-10 pointer-events-none">
                <CloudSun className="w-96 h-96" />
              </div>
              
              <div className="relative z-10">
                <div className="flex justify-between items-start mb-12">
                  <div>
                    <p className="text-[#D4A373] font-black uppercase text-xs tracking-[0.2em] mb-2">{weather.region}</p>
                    <h2 className="text-6xl font-black uppercase tracking-tighter">{weather.city}</h2>
                  </div>
                  <div className="text-right">
                    <div className="flex items-baseline justify-end gap-1">
                      <span className="text-8xl font-black tracking-tighter leading-none">{weather.temp}</span>
                      <span className="text-4xl font-black text-[#D4A373]">°C</span>
                    </div>
                    <p className="text-xs font-bold uppercase tracking-widest opacity-60 mt-4">{weather.condition}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                  <div className="bg-white/5 backdrop-blur-md p-6 rounded-[30px] border border-white/10 transition-all hover:bg-white/10">
                    <Droplets className="w-5 h-5 text-[#D4A373] mb-4" />
                    <p className="text-[8px] font-black uppercase opacity-40 mb-1">Humidité</p>
                    <p className="text-xl font-black">{weather.humidity}%</p>
                  </div>
                  <div className="bg-white/5 backdrop-blur-md p-6 rounded-[30px] border border-white/10 transition-all hover:bg-white/10">
                    <Wind className="w-5 h-5 text-[#D4A373] mb-4" />
                    <p className="text-[8px] font-black uppercase opacity-40 mb-1">Vent</p>
                    <p className="text-xl font-black">{weather.windSpeed} km/h</p>
                  </div>
                  <div className="bg-white/5 backdrop-blur-md p-6 rounded-[30px] border border-white/10 transition-all hover:bg-white/10">
                    <CloudRain className="w-5 h-5 text-[#D4A373] mb-4" />
                    <p className="text-[8px] font-black uppercase opacity-40 mb-1">Pluviométrie</p>
                    <p className="text-xl font-black">{weather.rainChance}%</p>
                  </div>
                  <div className="bg-white/5 backdrop-blur-md p-6 rounded-[30px] border border-white/10 transition-all hover:bg-white/10">
                    <AlertTriangle className="w-5 h-5 text-orange-500 mb-4" />
                    <p className="text-[8px] font-black uppercase opacity-40 mb-1">Risque</p>
                    <p className="text-xs font-black uppercase">{weather.risk}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* AgriBot Advice Card */}
            <div 
              className="bg-white rounded-[60px] p-12 border border-gray-100 shadow-lg flex flex-col transform transition-all duration-500 hover:shadow-2xl"
              style={{ animation: 'fadeInUp 0.6s ease-out 0.2s backwards' }}
            >
              <div className="mb-10">
                <div className="inline-flex items-center gap-2 bg-[#2D6A4F]/10 px-4 py-2 rounded-full mb-4">
                  <Sparkles className="w-4 h-4 text-[#2D6A4F]" />
                  <span className="text-[10px] font-black uppercase tracking-widest text-[#2D6A4F]">Conseil AgriBot</span>
                </div>
                <h3 className="text-3xl font-black uppercase tracking-tighter leading-none mb-6">Planifier <br />votre journée.</h3>
              </div>

              <div className="flex-grow flex flex-col justify-center">
                {isGeneratingAdvice ? (
                  <div className="space-y-4">
                    <div className="h-4 bg-gray-100 rounded-full animate-pulse w-full" />
                    <div className="h-4 bg-gray-100 rounded-full animate-pulse w-5/6" />
                    <div className="h-4 bg-gray-100 rounded-full animate-pulse w-4/6" />
                  </div>
                ) : (
                  <p className="text-lg font-bold text-gray-700 leading-relaxed italic">
                    "{advice}"
                  </p>
                )}
              </div>

              <div className="mt-10 pt-10 border-t border-gray-100">
                 <button 
                   onClick={() => fetchWeatherData(selectedRegion)} 
                   className="w-full bg-[#081c15] text-white py-6 rounded-[30px] font-black uppercase text-xs tracking-widest shadow-xl flex items-center justify-center gap-4 hover:bg-[#2D6A4F] transition-all hover:scale-105"
                 >
                    <RefreshCw className="w-5 h-5" /> Actualiser
                 </button>
              </div>
            </div>

            {/* Forecast Grid — vraies données Open-Meteo (daily), plus de 34+i%3° fabriqué */}
            <div className="lg:col-span-3 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4 mt-8">
              {weather?.dailyForecast && weather.dailyForecast.length > 0 ? (
                weather.dailyForecast.map((jour, i) => {
                  const Icone = iconePourCode(jour.weatherCode);
                  const label = new Date(jour.date).toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '');
                  return (
                    <div
                      key={jour.date}
                      className={`p-8 rounded-[40px] text-center border transition-all hover:scale-105 ${i === 0 ? 'bg-[#2D6A4F] text-white border-[#2D6A4F] shadow-xl' : 'bg-white border-gray-100 text-gray-900 shadow-sm'}`}
                      style={{ animation: `fadeInUp 0.6s ease-out ${0.3 + (i * 0.05)}s backwards` }}
                    >
                      <p className="text-[10px] font-black uppercase tracking-widest opacity-60 mb-4">{label}</p>
                      <div className="mb-4 flex justify-center">
                        <Icone className="w-8 h-8" />
                      </div>
                      <p className="text-2xl font-black">{jour.tempMax}°</p>
                      <p className="text-[8px] font-black uppercase tracking-widest opacity-40 mt-2">Prévu</p>
                    </div>
                  );
                })
              ) : (
                <p className="col-span-full text-center text-xs text-gray-400 font-bold uppercase tracking-widest py-8">
                  Prévisions à 7 jours indisponibles pour l'instant.
                </p>
              )}
            </div>

            {/* Action Callouts */}
            <div className="lg:col-span-3 grid grid-cols-1 md:grid-cols-2 gap-8 mt-8">
              <div className="bg-orange-50 p-10 rounded-[50px] border border-orange-100 flex items-center gap-8 transition-all hover:shadow-lg">
                <div className="bg-orange-600 p-6 rounded-[24px] shadow-xl flex-shrink-0">
                  <Zap className="w-8 h-8 text-white" />
                </div>
                <div>
                  <h4 className="text-xl font-black uppercase tracking-tighter mb-2 text-orange-950">Alerte Chaleur</h4>
                  <p className="text-sm font-bold text-orange-900/60 leading-tight">Pic à 38°C prévu vers 14h. Reportez les traitements phytosanitaires à demain matin.</p>
                </div>
              </div>
              <div className="bg-blue-50 p-10 rounded-[50px] border border-blue-100 flex items-center gap-8 transition-all hover:shadow-lg">
                <div className="bg-blue-600 p-6 rounded-[24px] shadow-xl flex-shrink-0">
                  <Info className="w-8 h-8 text-white" />
                </div>
                <div>
                  <h4 className="text-xl font-black uppercase tracking-tighter mb-2 text-blue-950">Irrigation Smart</h4>
                  <p className="text-sm font-bold text-blue-900/60 leading-tight">Évapotranspiration élevée aujourd'hui. Augmentez de 15% le temps de goutte-à-goutte.</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Footer Info */}
        <div className="mt-32 p-16 bg-white border-4 border-dashed border-gray-100 rounded-[80px] flex flex-col items-center text-center transition-all hover:border-[#2D6A4F]">
          <div className="w-24 h-24 bg-[#D4A373]/10 rounded-[40px] flex items-center justify-center mb-10">
            <Wind className="w-12 h-12 text-[#7B4B2A]" />
          </div>
          <h3 className="text-4xl font-black uppercase tracking-tighter mb-6">Météo Hors Ligne ?</h3>
          <p className="text-gray-400 max-w-xl text-lg font-medium leading-relaxed mb-10">
            AgriScan+ conserve les dernières données synchronisées. Même sans réseau, AgriBot vous donne les conseils de sécurité basés sur les dernières prévisions connues.
          </p>
          <button className="bg-[#081c15] text-white px-12 py-6 rounded-[30px] font-black uppercase text-xs tracking-widest flex items-center gap-4 shadow-2xl hover:bg-[#2D6A4F] transition-all hover:scale-105">
            Plus de détails techniques <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>

      <style>{`
        @keyframes fadeInUp {
          from {
            opacity: 0;
            transform: translateY(30px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
      `}</style>
    </div>
  );
}