"""FastAPI backend for GudangTrack (Warehouse Monitoring & Dashboard)."""
import os
import sys
import uuid
import logging
from pathlib import Path
from typing import Any, Dict, Optional

from dotenv import load_dotenv

ROOT_DIR = Path(__file__).parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))
load_dotenv(ROOT_DIR.parent / ".env")
load_dotenv(ROOT_DIR / ".env")

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Request, Response  # noqa: E402
from pydantic import BaseModel, Field, field_validator  # noqa: E402
from starlette.concurrency import run_in_threadpool  # noqa: E402
from starlette.middleware.cors import CORSMiddleware  # noqa: E402

from auth_utils import (  # noqa: E402
    ROLES,
    TOKEN_HOURS,
    can_operate,
    create_token,
    ensure_admin_seeded,
    find_user_by_email,
    get_current_user,
    hash_password,
    is_admin,
    now_wita_iso,
    public_user,
    verify_password,
)
from export_reports import router as export_router  # noqa: E402
from firebase_db import get_db, snap_to_dict, where_eq  # noqa: E402
from warehouse_logic import (  # noqa: E402
    compute_dashboard_sync,
    create_barang_sync,
    create_transaksi_sync,
    delete_barang_sync,
    find_barang_by_barcode_sync,
    list_barang_sync,
    list_transaksi_sync,
    preview_next_code,
    update_barang_sync,
)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("gudangtrack")

app = FastAPI(title="GudangTrack API")
api = APIRouter(prefix="/api")


# ---------------------------------------------------------------------------
# Pydantic Schemas
# ---------------------------------------------------------------------------
class LoginIn(BaseModel):
    email: str
    password: str


class UserCreate(BaseModel):
    email: str
    nama: str = Field(min_length=1)
    password: str = Field(min_length=6)
    peran: str

    @field_validator("peran")
    @classmethod
    def v_peran(cls, v):
        if v not in ROLES:
            raise ValueError("Peran tidak valid (admin/staf/pimpinan)")
        return v


class UserUpdate(BaseModel):
    nama: Optional[str] = None
    peran: Optional[str] = None
    password: Optional[str] = None
    aktif: Optional[bool] = None


class BarangCreate(BaseModel):
    kodeBarang: Optional[str] = ""
    barcode: Optional[str] = ""
    namaBarang: str = Field(min_length=1)
    kategori: str = Field(min_length=1)
    satuan: str = Field(min_length=1)
    lokasiRak: Optional[str] = "-"
    stokAwal: float = Field(default=0, ge=0)
    stokMinimum: float = Field(default=0, ge=0)


class BarangUpdate(BaseModel):
    barcode: Optional[str] = ""
    namaBarang: str = Field(min_length=1)
    kategori: str = Field(min_length=1)
    satuan: str = Field(min_length=1)
    lokasiRak: Optional[str] = "-"
    stokMinimum: float = Field(default=0, ge=0)


class TransaksiCreate(BaseModel):
    jenis: str
    barangId: str = Field(min_length=1)
    jumlah: float = Field(gt=0)
    tanggal: Optional[str] = None
    pihakTerkait: Optional[str] = ""
    referensi: Optional[str] = ""
    catatan: Optional[str] = ""


# ---------------------------------------------------------------------------
# Health & Auth
# ---------------------------------------------------------------------------
def _is_https(request: Request) -> bool:
    proto = (request.headers.get("x-forwarded-proto") or "").split(",")[0].strip().lower()
    return proto == "https" or request.url.scheme == "https"


@api.get("/")
async def root():
    return {"status": "ok", "app": "GudangTrack API"}


@api.post("/auth/login")
async def login(body: LoginIn, request: Request, response: Response):
    await run_in_threadpool(ensure_admin_seeded)
    email = body.email.strip().lower()
    user = await run_in_threadpool(find_user_by_email, email)
    if not user or not verify_password(body.password, user.get("passwordHash", "")):
        raise HTTPException(401, "Email atau password salah")
    if user.get("aktif") is False:
        raise HTTPException(403, "Akun Anda sedang dinonaktifkan oleh Admin")
    token = create_token(user["id"])
    response.set_cookie(
        "gudang_token",
        token,
        httponly=True,
        secure=_is_https(request),
        samesite="lax",
        max_age=TOKEN_HOURS * 3600,
        path="/",
    )
    return {"token": token, "user": public_user(user)}


@api.post("/auth/logout")
async def logout(response: Response):
    response.delete_cookie("gudang_token", path="/")
    return {"ok": True}


@api.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return public_user(user)


# ---------------------------------------------------------------------------
# User Management (Admin)
# ---------------------------------------------------------------------------
def _list_users_sync():
    users = [snap_to_dict(d) for d in get_db().collection("Users").stream()]
    users = [u for u in users if u]
    users.sort(key=lambda u: u.get("dibuatPada") or "")
    return [public_user(u) for u in users]


def _count_active_admins_sync() -> int:
    count = 0
    for snap in where_eq(get_db().collection("Users"), "peran", "admin").stream():
        d = snap.to_dict() or {}
        if d.get("aktif", True):
            count += 1
    return count


def _create_user_sync(body: UserCreate) -> dict:
    email = body.email.strip().lower()
    if "@" not in email:
        raise HTTPException(422, "Format email tidak valid")
    if find_user_by_email(email):
        raise HTTPException(400, "Email sudah terdaftar")
    doc = {
        "id": str(uuid.uuid4()),
        "email": email,
        "nama": body.nama.strip(),
        "peran": body.peran,
        "passwordHash": hash_password(body.password),
        "aktif": True,
        "dibuatPada": now_wita_iso(),
    }
    get_db().collection("Users").document(doc["id"]).set(doc)
    return public_user(doc)


def _update_user_sync(uid: str, body: UserUpdate, current_id: str) -> dict:
    ref = get_db().collection("Users").document(uid)
    u = snap_to_dict(ref.get())
    if not u:
        raise HTTPException(404, "User tidak ditemukan")
    upd: Dict[str, Any] = {}
    if body.nama is not None:
        upd["nama"] = body.nama.strip()
    if body.peran is not None:
        if body.peran not in ROLES:
            raise HTTPException(422, "Peran tidak valid")
        if u["peran"] == "admin" and body.peran != "admin" and _count_active_admins_sync() <= 1:
            raise HTTPException(400, "Minimal harus ada 1 Admin aktif")
        upd["peran"] = body.peran
    if body.aktif is not None:
        if uid == current_id and body.aktif is False:
            raise HTTPException(400, "Tidak dapat menonaktifkan akun sendiri")
        if u["peran"] == "admin" and body.aktif is False and _count_active_admins_sync() <= 1:
            raise HTTPException(400, "Minimal harus ada 1 Admin aktif")
        upd["aktif"] = body.aktif
    if body.password:
        if len(body.password) < 6:
            raise HTTPException(422, "Password minimal 6 karakter")
        upd["passwordHash"] = hash_password(body.password)
    if upd:
        ref.update(upd)
        u.update(upd)
    return public_user(u)


def _delete_user_sync(uid: str, current_id: str) -> None:
    if uid == current_id:
        raise HTTPException(400, "Tidak dapat menghapus akun sendiri")
    ref = get_db().collection("Users").document(uid)
    u = snap_to_dict(ref.get())
    if not u:
        raise HTTPException(404, "User tidak ditemukan")
    if u.get("peran") == "admin" and _count_active_admins_sync() <= 1:
        raise HTTPException(400, "Minimal harus ada 1 Admin aktif")
    ref.delete()


@api.get("/users")
async def list_users(_: dict = Depends(is_admin)):
    return await run_in_threadpool(_list_users_sync)


@api.post("/users")
async def create_user(body: UserCreate, _: dict = Depends(is_admin)):
    return await run_in_threadpool(_create_user_sync, body)


@api.put("/users/{uid}")
async def update_user(uid: str, body: UserUpdate, current: dict = Depends(is_admin)):
    return await run_in_threadpool(_update_user_sync, uid, body, current["id"])


@api.delete("/users/{uid}")
async def delete_user(uid: str, current: dict = Depends(is_admin)):
    await run_in_threadpool(_delete_user_sync, uid, current["id"])
    return {"ok": True}


# ---------------------------------------------------------------------------
# Auto-Code Preview
# ---------------------------------------------------------------------------
@api.get("/kode/next")
async def next_code(jenis: str, tanggal: Optional[str] = None, _: dict = Depends(can_operate)):
    code = await run_in_threadpool(preview_next_code, jenis.upper(), tanggal)
    return {"kode": code}


# ---------------------------------------------------------------------------
# Master Barang (Backend Search, Filter, Pagination)
# ---------------------------------------------------------------------------
@api.get("/barang")
async def list_barang(
    search: str = "",
    kategori: str = "all",
    lokasiRak: str = "all",
    status: str = "all",
    limit: int = 20,
    offset: int = 0,
    _: dict = Depends(get_current_user),
):
    safe_limit = min(max(limit, 1), 200)
    safe_offset = max(offset, 0)
    return await run_in_threadpool(list_barang_sync, search, kategori, lokasiRak, status, safe_limit, safe_offset)


@api.get("/barang/barcode/{code}")
async def find_barang_barcode(code: str, _: dict = Depends(get_current_user)):
    return await run_in_threadpool(find_barang_by_barcode_sync, code)


@api.post("/barang")
async def create_barang(body: BarangCreate, user: dict = Depends(can_operate)):
    who = user.get("nama") or user["email"]
    return await run_in_threadpool(create_barang_sync, body.model_dump(), who)


@api.put("/barang/{bid}")
async def update_barang(bid: str, body: BarangUpdate, _: dict = Depends(can_operate)):
    return await run_in_threadpool(update_barang_sync, bid, body.model_dump())


@api.delete("/barang/{bid}")
async def delete_barang(bid: str, _: dict = Depends(is_admin)):
    await run_in_threadpool(delete_barang_sync, bid)
    return {"ok": True}


# ---------------------------------------------------------------------------
# Transaksi Gudang (Atomic Masuk / Keluar)
# ---------------------------------------------------------------------------
@api.get("/transaksi")
async def list_transaksi(
    jenis: str = "all",
    barangId: str = "all",
    startDate: str = "",
    endDate: str = "",
    search: str = "",
    limit: int = 20,
    offset: int = 0,
    _: dict = Depends(get_current_user),
):
    safe_limit = min(max(limit, 1), 200)
    safe_offset = max(offset, 0)
    return await run_in_threadpool(
        list_transaksi_sync, jenis, barangId, startDate, endDate, search, safe_limit, safe_offset
    )


@api.post("/transaksi")
async def create_transaksi(body: TransaksiCreate, user: dict = Depends(can_operate)):
    who = user.get("nama") or user["email"]
    return await run_in_threadpool(create_transaksi_sync, body.model_dump(), who)


# ---------------------------------------------------------------------------
# Dashboard Monitoring
# ---------------------------------------------------------------------------
@api.get("/dashboard")
async def dashboard(
    startDate: str = "",
    endDate: str = "",
    kategori: str = "all",
    lokasiRak: str = "all",
    _: dict = Depends(get_current_user),
):
    data = await run_in_threadpool(compute_dashboard_sync, startDate, endDate, kategori, lokasiRak)
    data.pop("barangList", None)
    data.pop("transactionsList", None)
    return data


app.include_router(api)
app.include_router(export_router)

_origins = [o.strip() for o in os.environ.get("CORS_ORIGINS", "*").split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=[] if "*" in _origins else _origins,
    allow_origin_regex=".*" if "*" in _origins else None,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def startup():
    try:
        await run_in_threadpool(ensure_admin_seeded)
    except Exception as exc:
        logger.warning("Startup seed skipped: %s", exc)
