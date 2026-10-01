"""Mémoire multi-tours AgriBot (2026-10-01, étape 1/2 — le panneau d'historique vient
ensuite). Corrige un bug réel confirmé en lisant routers/agribot.py : `messages_agribot`
était écrit à chaque réponse mais jamais relu nulle part, donc AgriBot ne se souvenait
de rien d'un message à l'autre dans une même discussion ("et pour le piment ?" repartait
de zéro à chaque fois)."""

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Conversation, MessageAgriBot

HISTORIQUE_MAX = 10


async def charger_ou_creer_conversation(
    db: AsyncSession, user_id: uuid.UUID, conversation_id: uuid.UUID | None, question: str
) -> tuple[uuid.UUID, list[dict]]:
    """Retourne (conversation_id, historique) — historique est une liste de
    {"role", "content"} en ordre chronologique, prête à insérer dans les `messages`
    envoyés à Mistral.

    Sécurité : un `conversation_id` fourni est toujours revérifié contre `user_id`
    (jamais fait confiance seul) — un id qui n'appartient pas à cet utilisateur (faux
    ou appartenant à un autre) est traité comme absent : une nouvelle conversation est
    créée plutôt que de risquer d'exposer/mélanger l'historique d'un autre utilisateur."""

    conv_id: uuid.UUID | None = None
    if conversation_id:
        resultat = await db.execute(
            select(Conversation.id).where(Conversation.id == conversation_id, Conversation.user_id == user_id)
        )
        if resultat.first() is not None:
            conv_id = conversation_id

    historique: list[dict] = []
    if conv_id is not None:
        resultat = await db.execute(
            select(MessageAgriBot.role, MessageAgriBot.contenu)
            .where(MessageAgriBot.conversation_id == conv_id)
            .order_by(MessageAgriBot.created_at.desc())
            .limit(HISTORIQUE_MAX)
        )
        lignes = list(resultat.all())[::-1]  # re-ordre chronologique (requête en desc pour prendre les N DERNIERS)
        historique = [{"role": role, "content": contenu} for role, contenu in lignes]
    else:
        conversation = Conversation(user_id=user_id, titre=question[:50])
        db.add(conversation)
        await db.flush()  # récupère l'id généré sans attendre le commit de fin de requête
        conv_id = conversation.id

    return conv_id, historique
