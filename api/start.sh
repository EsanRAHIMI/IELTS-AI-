#!/bin/sh
set -e
PORT="${PORT:-8010}"
if [ -x /opt/venv/bin/python ]; then
    exec /opt/venv/bin/python -m uvicorn main:app --host 0.0.0.0 --port "$PORT"
fi
exec python -m uvicorn main:app --host 0.0.0.0 --port "$PORT"
