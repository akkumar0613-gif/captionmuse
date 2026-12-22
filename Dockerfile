FROM node:22-bookworm-slim
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-venv ffmpeg fonts-noto-core fonts-lohit-deva curl bzip2 && rm -rf /var/lib/apt/lists/*
RUN python3 -m venv /opt/captionmuse-venv && /opt/captionmuse-venv/bin/pip install --no-cache-dir sherpa-onnx
ENV PYTHON_BIN=/opt/captionmuse-venv/bin/python PORT=8080 MAX_UPLOAD_MB=100 ASR_MODEL=small
WORKDIR /app
COPY --chown=node:node . .
RUN curl -fsSL -o /tmp/whisper-small.tar.bz2 https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-whisper-small.tar.bz2 \
 && mkdir -p /app/sherpa-onnx-whisper-small /tmp/whisper-small \
 && tar -xjf /tmp/whisper-small.tar.bz2 -C /tmp/whisper-small --wildcards 'sherpa-onnx-whisper-small/small-encoder.int8.onnx' 'sherpa-onnx-whisper-small/small-decoder.int8.onnx' 'sherpa-onnx-whisper-small/small-tokens.txt' \
 && mv /tmp/whisper-small/sherpa-onnx-whisper-small/* /app/sherpa-onnx-whisper-small/ \
 && rm -rf /tmp/whisper-small /tmp/whisper-small.tar.bz2 \
 && chown -R node:node /app/sherpa-onnx-whisper-small
USER node
EXPOSE 8080
CMD ["node","local-server.mjs"]
