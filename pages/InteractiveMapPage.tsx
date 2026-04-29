
import React, { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Polygon, Popup, useMap } from 'react-leaflet';
import { Map as MapIcon, Layers, Info, Filter } from 'lucide-react';
// Fix: Import BackButton from the correct component file instead of SoilAnalysisPage
import BackButton from '../components/BackButton';

// Help fix Leaflet marker issues
const SetViewOnClick = ({ animateRef }: { animateRef: boolean }) => {
  const map = useMap();
  return null;
};

const InteractiveMapPage: React.FC = () => {
  const position: [number, number] = [14.1652, -16.0758]; // Center on Kaolack
  
  // Mock Parcels
  const parcels = [
    {
      id: 1,
      name: "Parcelle Nord - Zone A",
      owner: "Amadou Sarr",
      coords: [[14.166, -16.077], [14.168, -16.077], [14.168, -16.075], [14.166, -16.075]],
      color: "#2D6A4F", // Good
      ph: 6.8,
      status: "Fertile",
      crop: "Maïs"
    },
    {
      id: 2,
      name: "Parcelle Sud - Zone B",
      owner: "Fatou Ndiaye",
      coords: [[14.162, -16.076], [14.164, -16.076], [14.164, -16.074], [14.162, -16.074]],
      color: "#7B4B2A", // Earthy/Poor
      ph: 5.5,
      status: "Acidité Elevée",
      crop: "Arachide"
    },
    {
      id: 3,
      name: "Parcelle Ouest - Maraichage",
      owner: "GIE Touba",
      coords: [[14.165, -16.079], [14.167, -16.079], [14.167, -16.078], [14.165, -16.078]],
      color: "#FBBF24", // Warning
      ph: 7.2,
      status: "Carence Phosphore",
      crop: "Tomate"
    }
  ];

  return (
    <div className="h-[calc(100vh-64px)] flex flex-col md:flex-row overflow-hidden">
      {/* Sidebar Controls */}
      <div className="w-full md:w-80 bg-white border-r border-gray-200 p-6 overflow-y-auto">
        <BackButton />
        <h1 className="text-xl font-bold flex items-center mb-6 text-[#2D6A4F]">
          <MapIcon className="w-5 h-5 mr-2" /> Cartographie des sols
        </h1>

        <div className="space-y-6">
          <div className="bg-gray-50 p-4 rounded-xl">
            <h3 className="text-xs font-bold text-gray-400 uppercase mb-3 flex items-center">
              <Filter className="w-3 h-3 mr-1" /> Filtres
            </h3>
            <div className="space-y-2">
              <label className="flex items-center space-x-2 text-sm">
                <input type="checkbox" defaultChecked className="rounded text-[#2D6A4F]" />
                <span>Afficher fertilité (Zones)</span>
              </label>
              <label className="flex items-center space-x-2 text-sm">
                <input type="checkbox" defaultChecked className="rounded text-[#2D6A4F]" />
                <span>Zones Humides</span>
              </label>
              <label className="flex items-center space-x-2 text-sm">
                <input type="checkbox" className="rounded text-[#2D6A4F]" />
                <span>Historique Cultures</span>
              </label>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-bold text-gray-400 uppercase mb-3">Légende</h3>
            <div className="space-y-3">
              <div className="flex items-center space-x-3">
                <div className="w-4 h-4 bg-[#2D6A4F] rounded"></div>
                <span className="text-xs">Sol Riche (Optimal)</span>
              </div>
              <div className="flex items-center space-x-3">
                <div className="w-4 h-4 bg-[#FBBF24] rounded"></div>
                <span className="text-xs">Carences Détectées</span>
              </div>
              <div className="flex items-center space-x-3">
                <div className="w-4 h-4 bg-[#7B4B2A] rounded"></div>
                <span className="text-xs">Amendement Urgent</span>
              </div>
            </div>
          </div>

          <div className="bg-blue-50 p-4 rounded-xl flex items-start space-x-3">
            <Info className="w-4 h-4 text-blue-500 mt-1 flex-shrink-0" />
            <p className="text-[10px] text-blue-700 leading-tight">
              Cliquez sur une zone colorée pour voir les détails de composition chimique et les recommandations spécifiques.
            </p>
          </div>
        </div>
      </div>

      {/* Map View */}
      <div className="flex-grow relative bg-gray-100 min-h-[400px]">
        <MapContainer 
          center={position} 
          zoom={14} 
          style={{ height: '100%', width: '100%' }}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {parcels.map((parcel) => (
            <Polygon 
              key={parcel.id} 
              positions={parcel.coords as any}
              pathOptions={{ fillColor: parcel.color, color: 'white', weight: 2, fillOpacity: 0.6 }}
            >
              <Popup>
                <div className="min-w-[150px] p-1">
                  <h3 className="font-bold text-gray-900 border-b pb-1 mb-2">{parcel.name}</h3>
                  <p className="text-xs mb-1"><strong>Propriétaire:</strong> {parcel.owner}</p>
                  <p className="text-xs mb-1"><strong>Culture actuelle:</strong> {parcel.crop}</p>
                  <p className="text-xs mb-2"><strong>pH mesuré:</strong> <span className={parcel.ph < 6 ? 'text-red-500 font-bold' : 'text-green-600 font-bold'}>{parcel.ph}</span></p>
                  <div className={`text-[10px] font-bold p-1 rounded text-center mb-2 uppercase ${parcel.status === 'Fertile' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                    {parcel.status}
                  </div>
                  <button className="w-full bg-[#2D6A4F] text-white py-1 rounded text-[10px] font-bold hover:bg-[#1b4332]">Voir Diagnostic Complet</button>
                </div>
              </Popup>
            </Polygon>
          ))}
          <SetViewOnClick animateRef={true} />
        </MapContainer>
        
        {/* Floating Controls */}
        <div className="absolute top-4 right-4 z-[1000] flex flex-col space-y-2">
          <button className="bg-white p-2 rounded-lg shadow-md hover:bg-gray-50"><Layers className="w-5 h-5 text-gray-600" /></button>
        </div>
      </div>
    </div>
  );
};

export default InteractiveMapPage;
