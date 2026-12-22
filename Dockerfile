FROM node:22-bookworm-slim
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-venv ffmpeg fonts-noto-core fonts-lohit-deva curl bzip2 && rm -rf /var/lib/apt/lists/*
RUN python3 -m venv /opt/captionmuse-venv && /opt/captionmuse-venv/bin/pip install --no-cache-dir sherpa-onnx
ENV PYTHON_BIN=/opt/captionmuse-venv/bin/python PORT=8080 MAX_UPLOAD_MB=25 ASR_MODEL=base
WORKDIR /app
COPY --chown=node:node . .
RUN curl -fsSL -o /tmp/whisper-base.tar.bz2 https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-whisper-base.tar.bz2 \
 && mkdir -p /app/sherpa-onnx-whisper-base /tmp/whisper-base \
 && tar -xjf /tmp/whisper-base.tar.bz2 -C /tmp/whisper-base --wildcards 'sherpa-onnx-whisper-base/base-encoder.int8.onnx' 'sherpa-onnx-whisper-base/base-decoder.int8.onnx' 'sherpa-onnx-whisper-base/base-tokens.txt' \
 && mv /tmp/whisper-base/sherpa-onnx-whisper-base/* /app/sherpa-onnx-whisper-base/ \
 && rm -rf /tmp/whisper-base /tmp/whisper-base.tar.bz2 \
 && chown -R node:node /app/sherpa-onnx-whisper-base
USER node
EXPOSE 8080
CMD ["node","local-server.mjs"]
