"""Vercel Python Serverless Function entrypoint exposing FastAPI app."""
import sys
import traceback
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

try:
    from server import app  # noqa: E402,F401
except Exception:
    traceback.print_exc()
    raise
