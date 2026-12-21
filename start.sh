#!/data/user/0/ai.antigem/files/usr/bin/sh
set -eu
BASE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
PREFIX=${PREFIX:-/data/user/0/ai.antigem/files/usr}
PYVER=$(python -c 'import sys; print(f"python{sys.version_info.major}.{sys.version_info.minor}")')
export LD_LIBRARY_PATH="$PREFIX/lib:$PREFIX/lib/$PYVER/site-packages/sherpa_onnx/lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
cd "$BASE"
exec node local-server.mjs
