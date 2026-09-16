// On utilise IndexedDB (via une petite lib ou direct) pour stocker les actions en attente
export const savePendingAction = (table: string, data: any) => {
  const pending = JSON.parse(localStorage.getItem('pending_sync') || '[]');
  pending.push({ table, data, timestamp: Date.now() });
  localStorage.setItem('pending_sync', JSON.stringify(pending));
  
  // On alerte l'utilisateur
  alert("Pas de réseau. Votre action sera synchronisée dès votre retour au village ! 🛰️");
};

export const syncDataWithCloud = async (supabase: any) => {
  if (!navigator.onLine) return;

  const pending = JSON.parse(localStorage.getItem('pending_sync') || '[]');
  if (pending.length === 0) return;

  console.log("Tentative de synchronisation de", pending.length, "actions...");

  for (const action of [...pending]) {
    const { error } = await supabase.from(action.table).insert([action.data]);
    if (!error) {
      // Si ça marche, on le retire de la liste
      const currentPending = JSON.parse(localStorage.getItem('pending_sync') || '[]');
      const filtered = currentPending.filter((a: any) => a.timestamp !== action.timestamp);
      localStorage.setItem('pending_sync', JSON.stringify(filtered));
    }
  }
};