"""Firebase Admin & Firestore initialization helpers for GudangTrack."""
import base64
import json
import os
from typing import Any, Dict, Iterable, Iterator, List, Optional, TypeVar

import firebase_admin
from firebase_admin import credentials, firestore

try:
    from google.cloud.firestore_v1.base_query import FieldFilter
except ImportError:  # pragma: no cover
    FieldFilter = None

T = TypeVar("T")
_db = None


def _load_credential() -> credentials.Base:
    raw_json = (os.environ.get("FIREBASE_SERVICE_ACCOUNT_JSON") or "").strip()
    if raw_json:
        if not raw_json.startswith("{"):
            raw_json = base64.b64decode(raw_json).decode("utf-8")
        info = json.loads(raw_json)
        if isinstance(info.get("private_key"), str):
            info["private_key"] = info["private_key"].replace("\\n", "\n")
        return credentials.Certificate(info)

    project_id = os.environ.get("FIREBASE_PROJECT_ID")
    client_email = os.environ.get("FIREBASE_CLIENT_EMAIL")
    private_key = os.environ.get("FIREBASE_PRIVATE_KEY")
    if project_id and client_email and private_key:
        return credentials.Certificate({
            "type": "service_account",
            "project_id": project_id,
            "client_email": client_email,
            "private_key": private_key.replace("\\n", "\n"),
            "token_uri": "https://oauth2.googleapis.com/token",
        })

    sa_path = os.environ.get("FIREBASE_SERVICE_ACCOUNT_PATH") or os.environ.get("GOOGLE_APPLICATION_CREDENTIALS")
    if sa_path and os.path.exists(sa_path):
        return credentials.Certificate(sa_path)

    return credentials.ApplicationDefault()


def init_firebase() -> None:
    if firebase_admin._apps:
        return
    firebase_admin.initialize_app(_load_credential())


def get_db():
    global _db
    if _db is None:
        init_firebase()
        _db = firestore.client()
    return _db


def where_eq(query, field: str, value: Any):
    if FieldFilter is not None:
        return query.where(filter=FieldFilter(field, "==", value))
    return query.where(field, "==", value)


def snap_to_dict(snap) -> Optional[Dict[str, Any]]:
    if not snap or not snap.exists:
        return None
    data = snap.to_dict() or {}
    data.setdefault("id", snap.id)
    return data


def chunked(items: Iterable[T], size: int) -> Iterator[List[T]]:
    buf: List[T] = []
    for item in items:
        buf.append(item)
        if len(buf) >= size:
            yield buf
            buf = []
    if buf:
        yield buf
