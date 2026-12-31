FROM node:22-alpine AS client
WORKDIR /client
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.11-slim
WORKDIR /desk
RUN apt-get update && apt-get install -y --no-install-recommends tesseract-ocr-eng && rm -rf /var/lib/apt/lists/* && mkdir -p /state && chmod 777 /state
ENV TESSDATA_PREFIX=/usr/share/tesseract-ocr/5/tessdata DATA_DIR=/state
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend backend
COPY data/synthetic_documents data/synthetic_documents
COPY --from=client /client/dist frontend/dist
EXPOSE 8000
CMD ["uvicorn","backend.main:app","--host","0.0.0.0","--port","8000","--limit-concurrency","16"]
