FROM node:22-bookworm-slim
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-venv ffmpeg fonts-noto-core && rm -rf /var/lib/apt/lists/*
RUN python3 -m venv /opt/captionmuse-venv && /opt/captionmuse-venv/bin/pip install --no-cache-dir sherpa-onnx
ENV PYTHON_BIN=/opt/captionmuse-venv/bin/python PORT=8080 MAX_UPLOAD_MB=25 ASR_MODEL=tiny
WORKDIR /app
COPY --chown=node:node . .
USER node
EXPOSE 8080
CMD ["node","local-server.mjs"]
