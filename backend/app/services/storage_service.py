"""Upload de médias vers Supabase Storage (TÂCHE 2) — bucket `savoirs-endogenes-media`
(voir supabase/migrations/006_savoirs_media_storage.sql).

Utilise `supabase-py` (le client officiel), PAS asyncpg/SQLAlchemy : contrairement au
reste du backend qui parle directement au Postgres sous-jacent, l'upload de fichiers
binaires passe par l'API Storage de Supabase elle-même, pas par une simple requête
SQL. Clé service_role utilisée volontairement (pas l'anon key) : l'upload se fait
côté serveur, en confiance, indépendamment des policies RLS utilisateur — cohérent
avec le principe déjà appliqué ailleurs dans ce backend (connexion DB directe, pas de
JWT utilisateur transmis).
"""

import logging
import mimetypes
import uuid

from app.config import settings

logger = logging.getLogger(__name__)

BUCKET = "savoirs-endogenes-media"

# Limites raisonnables par type de média (section TÂCHE 2 — "mets des limites
# raisonnables") : assez généreuses pour un usage terrain (photo de champ, note vocale
# en wolof, courte vidéo de démonstration) sans autoriser un fichier abusif.
LIMITES_TAILLE_OCTETS = {
    "photo": 10 * 1024 * 1024,
    "audio": 20 * 1024 * 1024,
    "video": 50 * 1024 * 1024,
}
EXTENSIONS_ACCEPTEES = {
    "photo": {"jpg", "jpeg", "png"},
    "audio": {"mp3", "webm", "wav"},
    "video": {"mp4", "webm"},
}


class MediaInvalideError(ValueError):
    """Fichier hors limite de taille ou format non accepté — erreur utilisateur
    (422), distincte d'un échec d'upload réseau (StorageUploadError)."""


class StorageUploadError(RuntimeError):
    """Échec réseau/API lors de l'upload vers Supabase Storage — distinct d'un fichier
    invalide, pour que l'appelant décide de continuer sans ce média (voir
    routers/savoirs.py : un média en échec ne doit pas faire échouer toute la
    soumission) plutôt que de traiter ça comme une erreur de saisie utilisateur."""


def _valider_media(type_media: str, nom_fichier: str, contenu: bytes) -> None:
    extension = nom_fichier.rsplit(".", 1)[-1].lower() if "." in nom_fichier else ""
    if extension not in EXTENSIONS_ACCEPTEES[type_media]:
        raise MediaInvalideError(
            f"Format .{extension} non accepté pour {type_media} "
            f"(attendu : {sorted(EXTENSIONS_ACCEPTEES[type_media])})"
        )
    if len(contenu) > LIMITES_TAILLE_OCTETS[type_media]:
        limite_mo = LIMITES_TAILLE_OCTETS[type_media] / (1024 * 1024)
        raise MediaInvalideError(f"Fichier {type_media} trop volumineux (max {limite_mo:.0f}MB)")


def uploader_media_savoir(type_media: str, nom_fichier: str, contenu: bytes) -> str:
    """type_media : "photo" | "audio" | "video". Retourne l'URL publique du fichier
    uploadé. Lève MediaInvalideError (format/taille — erreur utilisateur, 422) ou
    StorageUploadError (échec réseau/API Supabase — l'appelant peut choisir de ne pas
    bloquer toute la soumission pour ça, voir routers/savoirs.py)."""

    if not settings.supabase_url or not settings.supabase_service_role_key:
        raise StorageUploadError(
            "SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY non configurés (.env) — "
            "nécessaire pour l'upload de médias."
        )

    _valider_media(type_media, nom_fichier, contenu)

    # Import différé : évite d'exiger `supabase-py` pour démarrer l'app entière tant
    # qu'aucun upload n'est réellement tenté (même logique que pour torch/transformers
    # dans drone_inference_service.py).
    from supabase import create_client

    extension = nom_fichier.rsplit(".", 1)[-1].lower()
    chemin_storage = f"{type_media}/{uuid.uuid4()}.{extension}"
    content_type = mimetypes.guess_type(nom_fichier)[0] or "application/octet-stream"

    try:
        client = create_client(settings.supabase_url, settings.supabase_service_role_key)
        client.storage.from_(BUCKET).upload(
            chemin_storage, contenu, {"content-type": content_type}
        )
        return client.storage.from_(BUCKET).get_public_url(chemin_storage)
    except Exception as exc:
        logger.error("Échec de l'upload Supabase Storage (%s) : %s", chemin_storage, exc)
        raise StorageUploadError(f"Échec de l'upload vers Supabase Storage : {exc}") from exc
