FROM node:22-bookworm-slim

RUN apt-get update && apt-get install -y \
    --no-install-recommends \
    libreoffice-writer \
    poppler-utils \
    tesseract-ocr \
    python3 \
    python3-venv \
    libgomp1 \
    fonts-liberation \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Local Indonesian-English model; installed once during image build, never per article.
ENV ZAIN_TRANSLATE_MODEL=/opt/zain-translate/model-id-en
ENV ZAIN_TRANSLATE_PYTHON=/opt/zain-translate/venv/bin/python
COPY server/journal7/install_translation_model.py server/journal7/translate_offline.py /tmp/zain-translation/
RUN python3 -m venv /opt/zain-translate/venv \
    && ( /opt/zain-translate/venv/bin/pip install --no-cache-dir ctranslate2==4.6.0 sentencepiece==0.2.1 numpy==1.26.4 sacremoses==0.1.1 subword-nmt==0.3.8 \
    && /opt/zain-translate/venv/bin/python /tmp/zain-translation/install_translation_model.py \
    && OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 /opt/zain-translate/venv/bin/python /tmp/zain-translation/translate_offline.py --smoke \
    && touch "$ZAIN_TRANSLATE_MODEL/.smoke-ok" \
    || (rm -rf "$ZAIN_TRANSLATE_MODEL"; echo 'WARNING: offline model unavailable; API remains usable and reports offlineModelInstalled=false') ) \
    && rm -rf /tmp/zain-translation

COPY package*.json ./

RUN npm install --include=dev --no-audit --no-fund

COPY . .

RUN npm run build

ENV NODE_ENV=production

EXPOSE 3000

CMD ["npm", "start"]
