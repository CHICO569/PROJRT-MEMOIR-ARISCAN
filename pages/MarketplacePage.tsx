import React, { useState, useEffect, useMemo } from 'react';
import * as ReactRouterDOM from 'react-router-dom';
import { 
  ShoppingBag, ShieldCheck, Tag, Repeat, Search, MapPin, 
  User, CheckCircle2, X, Filter, Globe, Sparkles,
  ArrowUpRight, ArrowDownRight, PlusCircle, Camera, Upload, Send,
  Store, Handshake, Trash2, AlertTriangle
} from 'lucide-react';
import { MARKETPLACE_DATA } from '../constants';
import { motion, AnimatePresence } from 'framer-motion';
import BackButton from '../components/BackButton';
import { useAuth } from '../App';

const { useLocation } = ReactRouterDOM as any;
const MotionDiv = motion.div as any;

const MarketplacePage: React.FC = () => {
  const location = useLocation();
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'all' | 'troc' | 'vente'>('all');
  const [search, setSearch] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  
  // Initialiser les items. 
  // Note: Dans une vraie app, on vérifierait si MARKETPLACE_DATA contient déjà des items de l'user.
  const [items, setItems] = useState(MARKETPLACE_DATA);

  // Form State
  const [newOffer, setNewOffer] = useState({
    title: '',
    type: 'vente' as 'vente' | 'troc',
    description: '',
    price: '',
    exchangeFor: '',
    location: user?.location || '',
    image: ''
  });

  useEffect(() => {
    if (location.state?.search) {
      setSearch(location.state.search);
      window.history.replaceState({}, document.title);
    }
  }, [location.state]);

  const WHATSAPP_NUMBER = "221774583779"; 

  const marketTrends = [
    { crop: "Arachide", price: "325", change: "+5%", trend: "up" },
    { crop: "Mil", price: "280", change: "-2%", trend: "down" },
    { crop: "Maïs", price: "300", change: "0%", trend: "stable" }
  ];

  const filteredItems = useMemo(() => {
    return items.filter(item => {
      const matchesTab = activeTab === 'all' || item.type === activeTab;
      const matchesSearch = item.title.toLowerCase().includes(search.toLowerCase()) || 
                            item.location.toLowerCase().includes(search.toLowerCase()) ||
                            item.description.toLowerCase().includes(search.toLowerCase());
      return matchesTab && matchesSearch;
    });
  }, [items, activeTab, search]);

  // --- LOGIQUE DE SUPPRESSION ---
  const handleDelete = (itemId: string, event: React.MouseEvent) => {
    // Empêcher le clic de déclencher l'ouverture du détail s'il y en avait un
    event.stopPropagation();
    
    // Confirmation simple
    if (window.confirm("Êtes-vous sûr de vouloir retirer cette offre du marché ?")) {
      setItems(prevItems => prevItems.filter(item => item.id !== itemId));
    }
  };

  const handleTransaction = (item: any) => {
    const priceStr = item.price?.replace(/[^0-9]/g, '');
    const price = priceStr ? parseInt(priceStr) : 0;
    const commission = Math.round(price * 0.05);
    const total = price + commission;

    const message = `PROTOCOLE DE SÉCURITÉ AGRISCAN+
---------------------------
Objet : Demande de médiation sécurisée
Produit : ${item.title}
Vendeur Certifié : ${item.author}
Lieu : ${item.location}
🛡️ Sécurité : Transaction Chiffrée
💰 Montant Total : ${item.type === 'vente' ? (total > 0 ? total + ' FCFA' : item.price) : 'Troc direct'}
---------------------------
Veuillez initier le protocole de séquestre.`;

    window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`, '_blank');
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setNewOffer({ ...newOffer, image: reader.result as string });
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmitOffer = (e: React.FormEvent) => {
    e.preventDefault();
    
    let formattedPrice = newOffer.price;
    if (newOffer.type === 'vente' && !isNaN(Number(formattedPrice))) {
      formattedPrice = `${formattedPrice} FCFA`;
    }

    const newItem = {
      id: Date.now().toString(), // ID unique basé sur le timestamp
      title: newOffer.title,
      type: newOffer.type,
      author: user?.name || "Producteur", // L'auteur est l'utilisateur connecté
      location: newOffer.location,
      description: newOffer.description,
      price: newOffer.type === 'vente' ? formattedPrice : undefined,
      exchangeFor: newOffer.type === 'troc' ? newOffer.exchangeFor : undefined,
      image: newOffer.image || "https://images.unsplash.com/photo-1599408465496-03f4439c086d?auto=format&fit=crop&q=80&w=800"
    };

    setItems([newItem as any, ...items]);
    setShowAddForm(false);
    setNewOffer({
      title: '',
      type: 'vente',
      description: '',
      price: '',
      exchangeFor: '',
      location: user?.location || '',
      image: ''
    });
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-20 min-h-screen bg-[#FDFCF8]">
      <BackButton />
      
      {/* HEADER SECTION */}
      <div className="flex flex-col lg:flex-row justify-between items-end mb-16 gap-12">
        <div className="max-w-2xl">
          <div className="flex items-center gap-3 mb-6">
            <Globe className="w-8 h-8 text-[#1B4332]" />
            <span className="text-[10px] font-black uppercase tracking-[0.4em] text-gray-400">Économie Circulaire Agricole</span>
          </div>
          <h1 className="text-6xl md:text-8xl font-black text-[#1B4332] mb-6 uppercase tracking-tighter leading-[0.85]">
            Marché <br /><span className="text-[#D4A373]">Souverain.</span>
          </h1>
          <p className="text-xl font-bold text-gray-400 uppercase tracking-widest leading-relaxed">
            Échangez, vendez et achetez sans intermédiaires. 
          </p>
        </div>

        {/* TENDANCES COMPACTES */}
        <div className="flex flex-wrap gap-4 justify-end">
          {marketTrends.map((trend, i) => (
            <div key={i} className="bg-white px-6 py-4 rounded-[30px] shadow-sm border border-gray-100 flex items-center gap-4">
               <div>
                  <p className="text-[8px] font-black uppercase text-gray-400 mb-1">{trend.crop}</p>
                  <p className="text-sm font-black text-[#1B4332]">{trend.price}F</p>
               </div>
               <div className={`text-[10px] font-black ${trend.trend === 'up' ? 'text-green-500' : trend.trend === 'down' ? 'text-red-500' : 'text-gray-300'}`}>
                  {trend.change}
               </div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-12">
        {/* BARRE LATÉRALE FILTRES */}
        <aside className="w-full lg:w-80 space-y-8 flex-shrink-0">
          <button 
            onClick={() => setShowAddForm(true)}
            className="w-full bg-[#D4A373] p-10 rounded-[45px] text-white flex flex-col items-start gap-6 shadow-2xl hover:scale-[1.02] transition-all relative overflow-hidden group"
          >
            <div className="absolute top-0 right-0 p-6 opacity-20 group-hover:rotate-12 transition-transform">
              <PlusCircle className="w-12 h-12" />
            </div>
            <div className="bg-white/20 p-4 rounded-2xl">
              <Store className="w-8 h-8" />
            </div>
            <div className="text-left">
              <h4 className="text-2xl font-black uppercase tracking-tighter leading-none mb-1">Publier <br/>une Offre.</h4>
              <p className="text-[9px] font-bold uppercase tracking-widest opacity-60">Vente ou Troc direct</p>
            </div>
          </button>

          <div className="relative group">
            <input 
              type="text" 
              placeholder="Chercher..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-white border-4 border-transparent focus:border-[#D4A373]/20 pl-16 pr-14 py-6 rounded-[35px] outline-none font-black uppercase text-xs shadow-xl transition-all"
            />
            <Search className="absolute left-6 top-1/2 -translate-y-1/2 w-6 h-6 text-gray-300 group-focus-within:text-[#D4A373]" />
            {search && (
              <button onClick={() => setSearch('')} className="absolute right-6 top-1/2 -translate-y-1/2 p-2 text-gray-400 hover:text-[#1B4332]">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="bg-white p-10 rounded-[50px] shadow-xl border border-gray-100 space-y-4">
            <h4 className="text-[10px] font-black uppercase tracking-widest text-gray-400 mb-6 flex items-center gap-3">
              <Filter className="w-4 h-4" /> Filtrer par type
            </h4>
            {[
              { id: 'all', label: 'Tout le Catalogue', icon: ShoppingBag },
              { id: 'vente', label: 'Ventes Directes', icon: Tag },
              { id: 'troc', label: 'Troc / Échange', icon: Repeat }
            ].map(tab => (
              <button 
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`w-full text-left px-8 py-5 rounded-3xl font-black text-[10px] uppercase tracking-widest flex items-center justify-between transition-all ${activeTab === tab.id ? 'bg-[#1B4332] text-white shadow-2xl' : 'text-gray-400 hover:bg-gray-50'}`}
              >
                <div className="flex items-center gap-4">
                  <tab.icon className="w-4 h-4" />
                  {tab.label}
                </div>
                {activeTab === tab.id && <Sparkles className="w-3 h-3 text-[#D4A373]" />}
              </button>
            ))}
          </div>
        </aside>

        {/* GRILLE DE PRODUITS */}
        <div className="flex-grow">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-10">
            <AnimatePresence mode="popLayout">
              {filteredItems.map((item) => (
                <MotionDiv
                  layout
                  key={item.id}
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9, filter: "blur(10px)" }}
                  transition={{ duration: 0.3 }}
                  className="group bg-white rounded-[60px] border border-gray-100 shadow-sm hover:shadow-4xl transition-all duration-500 overflow-hidden flex flex-col relative"
                >
                  <div className="relative h-64 overflow-hidden">
                    <img src={item.image} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-1000" alt={item.title} />
                    
                    {/* TAGS EN HAUT À GAUCHE */}
                    <div className="absolute top-6 left-6 flex flex-col gap-2">
                      <div className="bg-white/95 backdrop-blur-md px-5 py-2 rounded-full flex items-center gap-3 text-[10px] font-black uppercase text-[#1B4332] shadow-xl">
                        <CheckCircle2 className="w-4 h-4 text-[#D4A373]" /> Certifié
                      </div>
                      <div className={`px-5 py-2 rounded-full text-[10px] font-black uppercase tracking-widest shadow-xl text-white ${item.type === 'vente' ? 'bg-[#2D6A4F]' : 'bg-[#7B4B2A]'}`}>
                        {item.type}
                      </div>
                    </div>

                    {/* BOUTON SUPPRIMER (Seulement si l'utilisateur est l'auteur) */}
                    {user?.name === item.author && (
                       <button 
                         onClick={(e) => handleDelete(item.id, e)}
                         className="absolute top-6 right-6 bg-white/95 backdrop-blur-md p-3 rounded-full text-red-500 hover:bg-red-500 hover:text-white transition-all shadow-xl z-20 group/delete"
                         title="Supprimer mon offre"
                       >
                         <Trash2 className="w-5 h-5 group-hover/delete:scale-110 transition-transform" />
                       </button>
                    )}
                  </div>

                  <div className="p-10 flex flex-col flex-grow">
                    <div className="mb-6">
                      <div className="flex flex-col mb-4 gap-2">
                        <h3 className="font-black text-gray-900 text-3xl uppercase tracking-tighter leading-tight">{item.title}</h3>
                        <span className="text-[#1B4332] font-black text-2xl">
                          {item.type === 'vente' ? (item.price || "Contact") : `🔁 ${item.exchangeFor || 'Troc'}`}
                        </span>
                      </div>
                    </div>

                    <p className="text-gray-500 text-xs font-medium leading-relaxed mb-10 line-clamp-3 uppercase tracking-wider italic opacity-80">"{item.description}"</p>
                    
                    <div className="mt-auto pt-8 border-t border-gray-100 flex flex-col gap-6">
                      <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-widest text-gray-400">
                        <div className="flex items-center"><MapPin className="w-4 h-4 mr-2 text-[#D4A373]" /> {item.location}</div>
                        <div className="flex items-center"><User className="w-4 h-4 mr-2 text-[#D4A373]" /> {item.author}</div>
                      </div>

                      <div className="space-y-3">
                        <button 
                          onClick={() => handleTransaction(item)}
                          className="w-full bg-[#1B4332] text-white py-6 rounded-[28px] font-black text-xs uppercase tracking-widest shadow-xl hover:bg-[#2D6A4F] flex items-center justify-center gap-4 transition-all"
                        >
                          <ShieldCheck className="w-5 h-5 text-[#D4A373]" /> {item.type === 'vente' ? 'Acheter Sécurisé' : 'Initier le Troc'}
                        </button>
                      </div>
                    </div>
                  </div>
                </MotionDiv>
              ))}
            </AnimatePresence>
          </div>
          
          {filteredItems.length === 0 && (
            <div className="py-24 text-center">
              <ShoppingBag className="w-20 h-20 text-gray-100 mx-auto mb-6" />
              <p className="text-gray-400 font-black uppercase text-xs tracking-widest">Aucune offre correspondant à "{search}"</p>
              <button onClick={() => setSearch('')} className="mt-8 text-[10px] font-black uppercase tracking-widest text-[#1B4332] underline">Voir tout le catalogue</button>
            </div>
          )}
        </div>
      </div>

      {/* FORMULAIRE DE PUBLICATION MODAL */}
      <AnimatePresence>
        {showAddForm && (
          <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 md:p-8 bg-black/95 backdrop-blur-2xl">
            <MotionDiv 
              initial={{ scale: 0.9, opacity: 0, y: 30 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 30 }}
              className="bg-[#FDFCF8] w-full max-w-4xl max-h-[92vh] rounded-[70px] overflow-hidden flex flex-col shadow-5xl border border-white/10"
            >
              <div className="p-8 md:p-12 border-b border-gray-100 flex justify-between items-center bg-white shrink-0">
                <div>
                  <h2 className="text-4xl font-black uppercase tracking-tighter leading-none mb-2">Publier une <br/><span className="text-[#D4A373]">Nouvelle Offre.</span></h2>
                  <p className="text-[9px] font-black uppercase tracking-[0.3em] text-gray-400">Échangez avec la communauté AgriScan+</p>
                </div>
                <button onClick={() => setShowAddForm(false)} className="p-5 bg-gray-50 rounded-full hover:bg-red-50 hover:text-red-500 transition-all">
                  <X className="w-8 h-8" />
                </button>
              </div>

              <div className="flex-grow overflow-y-auto p-8 md:p-16">
                <form onSubmit={handleSubmitOffer} className="space-y-12">
                  
                  {/* TYPE SELECTION */}
                  <div className="grid grid-cols-2 gap-6">
                    <button 
                      type="button" 
                      onClick={() => setNewOffer({...newOffer, type: 'vente'})}
                      className={`p-10 rounded-[45px] border-4 flex flex-col items-center gap-4 transition-all ${newOffer.type === 'vente' ? 'bg-[#1B4332] border-[#1B4332] text-white shadow-2xl scale-[1.02]' : 'bg-white border-gray-50 text-gray-400 hover:border-gray-100'}`}
                    >
                      <Tag className={`w-10 h-10 ${newOffer.type === 'vente' ? 'text-[#D4A373]' : 'text-gray-200'}`} />
                      <span className="font-black uppercase text-sm tracking-widest">Vente Directe</span>
                    </button>
                    <button 
                      type="button" 
                      onClick={() => setNewOffer({...newOffer, type: 'troc'})}
                      className={`p-10 rounded-[45px] border-4 flex flex-col items-center gap-4 transition-all ${newOffer.type === 'troc' ? 'bg-[#7B4B2A] border-[#7B4B2A] text-white shadow-2xl scale-[1.02]' : 'bg-white border-gray-50 text-gray-400 hover:border-gray-100'}`}
                    >
                      <Repeat className={`w-10 h-10 ${newOffer.type === 'troc' ? 'text-[#D4A373]' : 'text-gray-200'}`} />
                      <span className="font-black uppercase text-sm tracking-widest">Troc / Échange</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    {/* PHOTO UPLOAD */}
                    <div className="space-y-4">
                      <label className="text-[10px] font-black uppercase tracking-widest text-[#1B4332] ml-4">Photo du produit</label>
                      <div className="relative aspect-video rounded-[45px] overflow-hidden bg-gray-50 border-4 border-dashed border-gray-100 group cursor-pointer">
                        {newOffer.image ? (
                          <>
                            <img src={newOffer.image} className="w-full h-full object-cover" />
                            <button onClick={(e) => { e.preventDefault(); setNewOffer({...newOffer, image: ''}); }} className="absolute top-4 right-4 bg-black/50 p-3 rounded-full text-white"><X className="w-4 h-4" /></button>
                          </>
                        ) : (
                          <label className="absolute inset-0 flex flex-col items-center justify-center gap-4 cursor-pointer">
                            <div className="bg-white p-6 rounded-3xl shadow-sm group-hover:scale-110 transition-transform">
                              <Camera className="w-10 h-10 text-gray-200" />
                            </div>
                            <span className="text-[10px] font-black uppercase text-gray-300">Cliquer pour uploader</span>
                            <input type="file" className="hidden" accept="image/*" onChange={handleImageUpload} />
                          </label>
                        )}
                      </div>
                    </div>

                    <div className="space-y-8">
                      <div className="space-y-3">
                        <label className="text-[10px] font-black uppercase tracking-widest text-[#1B4332] ml-4">Titre de l'offre</label>
                        <input 
                          required type="text" value={newOffer.title} 
                          onChange={e => setNewOffer({...newOffer, title: e.target.value})}
                          placeholder="Ex: 50kg Semences Arachide..."
                          className="w-full bg-white border-4 border-transparent focus:border-[#D4A373]/20 px-8 py-6 rounded-[30px] outline-none font-bold text-lg shadow-sm"
                        />
                      </div>
                      
                      <div className="space-y-3">
                        <label className="text-[10px] font-black uppercase tracking-widest text-[#1B4332] ml-4">Localisation</label>
                        <div className="relative">
                          <MapPin className="absolute left-6 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-300" />
                          <input 
                            required type="text" value={newOffer.location} 
                            onChange={e => setNewOffer({...newOffer, location: e.target.value})}
                            placeholder="Ex: Kaolack, Nioro..."
                            className="w-full bg-white border-4 border-transparent focus:border-[#D4A373]/20 pl-16 pr-8 py-6 rounded-[30px] outline-none font-bold shadow-sm"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div className="space-y-3">
                      <label className="text-[10px] font-black uppercase tracking-widest text-[#1B4332] ml-4">
                        {newOffer.type === 'vente' ? 'Prix (FCFA)' : 'Échange contre'}
                      </label>
                      <div className="relative">
                        {newOffer.type === 'vente' ? (
                          <div className="relative">
                             <span className="absolute right-8 top-1/2 -translate-y-1/2 font-black text-gray-300">FCFA</span>
                             <input 
                                required type="text" value={newOffer.price} 
                                onChange={e => setNewOffer({...newOffer, price: e.target.value})}
                                placeholder="15000"
                                className="w-full bg-white border-4 border-transparent focus:border-[#D4A373]/20 px-8 py-6 rounded-[30px] outline-none font-black text-2xl shadow-sm"
                             />
                          </div>
                        ) : (
                          <div className="relative">
                            <Handshake className="absolute left-6 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-300" />
                            <input 
                               required type="text" value={newOffer.exchangeFor} 
                               onChange={e => setNewOffer({...newOffer, exchangeFor: e.target.value})}
                               placeholder="Bétail, Engrais..."
                               className="w-full bg-white border-4 border-transparent focus:border-[#D4A373]/20 pl-16 pr-8 py-6 rounded-[30px] outline-none font-bold shadow-sm"
                            />
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="space-y-3">
                      <label className="text-[10px] font-black uppercase tracking-widest text-[#1B4332] ml-4">Description</label>
                      <textarea 
                        required rows={3} value={newOffer.description} 
                        onChange={e => setNewOffer({...newOffer, description: e.target.value})}
                        placeholder="Détails sur la qualité, quantité..."
                        className="w-full bg-white border-4 border-transparent focus:border-[#D4A373]/20 px-8 py-6 rounded-[30px] outline-none font-medium shadow-sm resize-none"
                      />
                    </div>
                  </div>

                  <button 
                    type="submit"
                    className="w-full bg-[#1B4332] text-white py-8 rounded-[40px] font-black uppercase tracking-[0.3em] text-xs shadow-4xl hover:bg-[#2D6A4F] transition-all flex items-center justify-center gap-4 group"
                  >
                    Publier l'Offre Maintenant <Send className="w-6 h-6 group-hover:translate-x-2 group-hover:-translate-y-1 transition-transform" />
                  </button>
                </form>
              </div>
            </MotionDiv>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default MarketplacePage;