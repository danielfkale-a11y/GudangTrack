"""JWT authentication, bcrypt password hashing, and RBAC dependencies."""
import os
import uuid
import logging
from datetime import datetime, timezone, timedelta
from typing import Optional

import bcrypt
import jwt
from fastapi import Depends, HTTPException, Request
from starlette.concurrency import run_in_threadpool

from firebase_db import get_db, snap_to_dict, where_eq

logger = logging.getLogger("gudangtrack")

JWT_ALG = "HS256"
TOKEN_HOURS = 24 * 7
ROLES = {
    "admin": "Admin (Akses penuh & kelola user)",
    "staf": "Staf Gudang (Input barang masuk & keluar)",
    "pimpinan": "Pimpinan (Hanya pantau dashboard & laporan)",
}

_ADMIN_SEEDED = False


def now_wita_iso() -> str:
    wita = timezone(timedelta(hours=8))
    return datetime.now(wita).isoformat()


def _jwt_secret() -> str:
    secret = os.environ.get("JWT_SECRET")
    if not secret:
        raise RuntimeError("JWT_SECRET environment variable is required")
    return secret


def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False


def create_token(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "exp": datetime.now(timezone.utc) + timedelta(hours=TOKEN_HOURS),
    }
    return jwt.encode(payload, _jwt_secret(), algorithm=JWT_ALG)


def public_user(u: dict) -> dict:
    return {
        "id": u["id"],
        "email": u["email"],
        "nama": u.get("nama", ""),
        "peran": u.get("peran", "pimpinan"),
        "aktif": u.get("aktif", True),
        "dibuatPada": u.get("dibuatPada"),
    }


def find_user_by_id(uid: str) -> Optional[dict]:
    if not uid:
        return None
    return snap_to_dict(get_db().collection("Users").document(uid).get())


def find_user_by_email(email: str) -> Optional[dict]:
    for snap in where_eq(get_db().collection("Users"), "email", email.strip().lower()).limit(1).stream():
        return snap_to_dict(snap)
    return None


def ensure_admin_seeded() -> None:
    global _ADMIN_SEEDED
    if _ADMIN_SEEDED:
        return
    email = os.environ.get("ADMIN_EMAIL", "admin@gudang.com").strip().lower()
    pw = os.environ.get("ADMIN_PASSWORD", "admin123")
    if not find_user_by_email(email):
        uid = str(uuid.uuid4())
        get_db().collection("Users").document(uid).set({
            "id": uid,
            "email": email,
            "nama": "Administrator Gudang",
            "peran": "admin",
            "passwordHash": hash_password(pw),
            "aktif": True,
            "dibuatPada": now_wita_iso(),
        })
        logger.info("Seeded default admin user %s", email)
    _ADMIN_SEEDED = True


async def get_current_user(request: Request) -> dict:
    token = None
    auth = request.headers.get("Authorization", "")
    if auth.lower().startswith("bearer "):
        token = auth[7:].strip()
    if not token:
        token = request.cookies.get("gudang_token")
    if not token:
        raise HTTPException(401, "Silakan login terlebih dahulu")
    try:
        payload = jwt.decode(token, _jwt_secret(), algorithms=[JWT_ALG])
    except jwt.ExpiredSignatureError:
        raise HTTPException(401, "Sesi login telah berakhir, silakan masuk kembali")
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Token sesi tidak valid")
    user = await run_in_threadpool(find_user_by_id, payload.get("sub"))
    if not user:
        raise HTTPException(401, "Akun pengguna tidak ditemukan")
    if user.get("aktif") is False:
        raise HTTPException(403, "Akun Anda sedang dinonaktifkan oleh Admin")
    return user


def require_roles(*roles):
    async def dep(user: dict = Depends(get_current_user)):
        if user.get("peran") not in roles:
            raise HTTPException(403, "Anda tidak memiliki izin untuk aksi ini")
        return user

    return dep


can_operate = require_roles("admin", "staf")
is_admin = require_roles("admin")
