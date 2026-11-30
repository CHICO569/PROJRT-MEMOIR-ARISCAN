FROM python:3.11-slim

WORKDIR /app

# libpq pour asyncpg (compilation de la partie C), curl pour le HEALTHCHECK.
RUN apt-get update && apt-get install -y --no-install-recommends \
        libpq-dev gcc curl \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
# torch/transformers (Agent Drone/IA, HF_MODEL_ID) sont dans requirements.txt mais
# importes paresseusement (voir services/drone_inference_service.py) : l'app tourne
# en mode degrade sans eux. On installe quand meme tout requirements.txt (une seule
# source de verite, pas de fichier requirements "light" a maintenir en double) mais
# via l'index CPU-only de PyTorch pour eviter la roue CUDA par defaut (plusieurs Go
# de plus, inutiles sans GPU sur un deploiement standard).
RUN pip install --no-cache-dir --extra-index-url https://download.pytorch.org/whl/cpu -r requirements.txt

COPY app ./app
COPY modeles_ia ./modeles_ia

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD curl -f http://localhost:${PORT:-8000}/health || exit 1

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
