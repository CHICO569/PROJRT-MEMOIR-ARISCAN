"""Classification d'une photo de végétation par le modèle BioCLIP (agents/drone_ia_agent.py).

L'écran "Grande surface" appelle cet endpoint pour chaque photo importée : il reçoit les 3
espèces les plus probables (avec la texture que chacune indique, si elle en indique une)
et l'utilisateur confirme ou corrige. Aucune espèce n'est jamais inventée : sans modèle
disponible, la réponse le dit et l'UI propose la sélection manuelle."""

from fastapi import APIRouter, File, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool

from app.agents.drone_ia_agent import TABLE_ESPECE_TEXTURE, classifier_image_unique
from app.services.drone_inference_service import ESPECES_VALIDES

router = APIRouter(prefix="/api/ia", tags=["ia"])

TAILLE_MAX_OCTETS = 10 * 1024 * 1024


@router.post("/espece")
async def classer_espece(image: UploadFile = File(...)) -> dict:
    if not (image.content_type or "").startswith("image/"):
        raise HTTPException(status_code=422, detail="Le fichier doit être une image.")
    octets = await image.read()
    if len(octets) > TAILLE_MAX_OCTETS:
        raise HTTPException(status_code=413, detail="Image trop volumineuse (10 Mo maximum).")

    # Inférence CPU (~0,5 s, plusieurs secondes au tout premier appel : chargement du
    # modèle) : hors de la boucle asyncio pour ne pas bloquer les autres requêtes.
    resultat = await run_in_threadpool(classifier_image_unique, octets)

    alternatives = [
        {**alt, "texture_indiquee": TABLE_ESPECE_TEXTURE.get(alt["espece"])}
        for alt in resultat.get("alternatives", [])
    ]
    return {
        "statut": resultat["statut"],
        "espece_identifiee": resultat.get("espece_identifiee"),
        "niveau_confiance": resultat.get("niveau_confiance"),
        "alternatives": alternatives,
        "especes_disponibles": [
            {"espece": e, "texture_indiquee": TABLE_ESPECE_TEXTURE.get(e)} for e in ESPECES_VALIDES
        ],
    }
