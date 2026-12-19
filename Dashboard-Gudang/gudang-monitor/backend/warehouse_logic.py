"""Core warehouse business logic: sequential IDs, atomic stock mutations, search/filter/pagination, dashboard."""
import re
import uuid
from datetime import datetime, timezone, timedelta
from typing import Any, Dict, List, Optional, Tuple

from fastapi import HTTPException
from firebase_admin import firestore

from firebase_db import get_db, snap_to_dict, where_eq

WITA = timezone(timedelta(hours=8))
BULAN_ID = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"]

DEFAULT_CATEGORIES = ["Bahan Baku", "Barang Jadi", "ATK", "Sparepart", "Kemasan", "Lainnya"]
DEFAULT_UNITS = ["Pcs", "Box", "Rim", "Kg", "Liter", "Unit", "Roll", "Pack"]


def now_wita() -> datetime:
    return datetime.now(WITA)


def now_iso() -> str:
    return now_wita().isoformat()


def today_str() -> str:
    return now_wita().strftime("%Y-%m-%d")


def compute_status(stok: float, stok_min: float) -> str:
    if stok <= 0:
        return "Habis"
    if stok <= stok_min:
        return "Menipis"
    return "Aman"


def _scan_max_seq(collection_name: str, field_name: str, prefix_with_dash: str) -> int:
    """Scan highest numeric suffix for a given period prefix so deleted rows never cause collisions."""
    max_seq = 0
    for snap in get_db().collection(collection_name).select([field_name]).stream():
        val = (snap.to_dict() or {}).get(field_name) or ""
        if isinstance(val, str) and val.startswith(prefix_with_dash):
            tail = val[len(prefix_with_dash):]
            if tail.isdigit():
                max_seq = max(max_seq, int(tail))
    return max_seq


def preview_next_code(jenis: str, tanggal: Optional[str] = None) -> str:
    dt = now_wita()
    if tanggal:
        try:
            dt = datetime.strptime(tanggal[:10], "%Y-%m-%d").replace(tzinfo=WITA)
        except ValueError:
            pass

    if jenis == "BRG":
        key = f"BRG-{dt.strftime('%Y%m')}"
        col, field = "MasterBarang", "kodeBarang"
    elif jenis == "MASUK":
        key = f"MSK-{dt.strftime('%Y%m%d')}"
        col, field = "TransaksiGudang", "nomorTransaksi"
    elif jenis == "KELUAR":
        key = f"KLR-{dt.strftime('%Y%m%d')}"
        col, field = "TransaksiGudang", "nomorTransaksi"
    else:
        raise HTTPException(422, "Jenis kode tidak valid (BRG/MASUK/KELUAR)")

    counter_snap = get_db().collection("CounterKode").document(key).get()
    counter_val = (counter_snap.to_dict() or {}).get("nilaiTerakhir", 0) if counter_snap.exists else 0
    scanned_max = _scan_max_seq(col, field, f"{key}-")
    next_seq = max(int(counter_val), scanned_max) + 1
    return f"{key}-{next_seq:03d}"


def _allocate_code_in_tx(tx, counter_ref, counter_key: str, pre_scanned_max: int) -> Tuple[str, int]:
    snap = counter_ref.get(transaction=tx)
    cur = int((snap.to_dict() or {}).get("nilaiTerakhir", 0)) if snap.exists else 0
    next_seq = max(cur, pre_scanned_max) + 1
    return f"{counter_key}-{next_seq:03d}", next_seq


# ---------------------------------------------------------------------------
# Master Barang CRUD + Backend Search / Filter / Pagination
# ---------------------------------------------------------------------------
def _all_barang_docs() -> List[dict]:
    items = []
    for snap in get_db().collection("MasterBarang").stream():
        d = snap_to_dict(snap)
        if d:
            stok = float(d.get("stokSaatIni") or 0)
            smin = float(d.get("stokMinimum") or 0)
            d["stokSaatIni"] = stok
            d["stokMinimum"] = smin
            d["statusStok"] = compute_status(stok, smin)
            items.append(d)
    return items


def list_barang_sync(
    search: str = "",
    kategori: str = "all",
    lokasi_rak: str = "all",
    status: str = "all",
    limit: int = 20,
    offset: int = 0,
) -> dict:
    all_items = _all_barang_docs()
    categories = sorted({x.get("kategori") for x in all_items if x.get("kategori")} | set(DEFAULT_CATEGORIES))
    locations = sorted({x.get("lokasiRak") for x in all_items if x.get("lokasiRak")})

    q = search.strip().lower()
    filtered = []
    for item in all_items:
        if kategori and kategori != "all" and item.get("kategori") != kategori:
            continue
        if lokasi_rak and lokasi_rak != "all" and item.get("lokasiRak") != lokasi_rak:
            continue
        if status and status != "all" and item.get("statusStok") != status:
            continue
        if q:
            hay = " ".join(
                str(item.get(k) or "")
                for k in ("kodeBarang", "barcode", "namaBarang", "kategori", "lokasiRak")
            ).lower()
            if q not in hay:
                continue
        filtered.append(item)

    # Sort priority: Habis -> Menipis -> Aman, then namaBarang
    prio = {"Habis": 0, "Menipis": 1, "Aman": 2}
    filtered.sort(key=lambda x: (prio.get(x.get("statusStok"), 9), (x.get("namaBarang") or "").lower()))

    total = len(filtered)
    sliced = filtered[offset: offset + limit] if limit > 0 else filtered[offset:]
    return {
        "items": sliced,
        "total": total,
        "limit": limit,
        "offset": offset,
        "categories": categories,
        "locations": locations,
        "units": DEFAULT_UNITS,
    }


def find_barang_by_barcode_sync(code: str) -> dict:
    clean = (code or "").strip()
    if not clean:
        raise HTTPException(422, "Kode barcode kosong")
    col = get_db().collection("MasterBarang")
    for snap in where_eq(col, "barcode", clean).limit(1).stream():
        d = snap_to_dict(snap)
        if d:
            d["statusStok"] = compute_status(float(d.get("stokSaatIni") or 0), float(d.get("stokMinimum") or 0))
            return d
    for snap in where_eq(col, "kodeBarang", clean.upper()).limit(1).stream():
        d = snap_to_dict(snap)
        if d:
            d["statusStok"] = compute_status(float(d.get("stokSaatIni") or 0), float(d.get("stokMinimum") or 0))
            return d
    raise HTTPException(404, f"Barang dengan kode/barcode '{clean}' tidak ditemukan")


def create_barang_sync(payload: dict, who: str) -> dict:
    fs = get_db()
    col = fs.collection("MasterBarang")
    barcode = (payload.get("barcode") or "").strip()
    if barcode:
        for _ in where_eq(col, "barcode", barcode).limit(1).stream():
            raise HTTPException(409, f"Barcode '{barcode}' sudah terdaftar pada barang lain")

    custom_kode = (payload.get("kodeBarang") or "").strip().upper()
    if custom_kode:
        for _ in where_eq(col, "kodeBarang", custom_kode).limit(1).stream():
            raise HTTPException(409, f"Kode barang '{custom_kode}' sudah digunakan")

    counter_key = f"BRG-{now_wita().strftime('%Y%m')}"
    pre_max = _scan_max_seq("MasterBarang", "kodeBarang", f"{counter_key}-")
    counter_ref = fs.collection("CounterKode").document(counter_key)

    stok_awal = float(payload.get("stokAwal") or 0)
    stok_min = float(payload.get("stokMinimum") or 0)
    if stok_awal < 0 or stok_min < 0:
        raise HTTPException(422, "Stok awal dan stok minimum tidak boleh negatif")

    bid = str(uuid.uuid4())
    doc_ref = col.document(bid)
    ts = now_iso()

    transaction = fs.transaction()

    @firestore.transactional
    def _create_tx(tx):
        kode, seq = _allocate_code_in_tx(tx, counter_ref, counter_key, pre_max)
        final_kode = custom_kode or kode
        doc = {
            "id": bid,
            "kodeBarang": final_kode,
            "barcode": barcode,
            "namaBarang": payload["namaBarang"].strip(),
            "kategori": payload["kategori"].strip(),
            "satuan": payload["satuan"].strip(),
            "lokasiRak": (payload.get("lokasiRak") or "-").strip(),
            "stokSaatIni": stok_awal,
            "stokMinimum": stok_min,
            "statusStok": compute_status(stok_awal, stok_min),
            "dibuatOleh": who,
            "diperbaruiPada": ts,
        }
        if not custom_kode:
            tx.set(counter_ref, {"id": counter_key, "nilaiTerakhir": seq})
        tx.set(doc_ref, doc)
        if stok_awal > 0:
            trx_id = str(uuid.uuid4())
            trx_key = f"MSK-{now_wita().strftime('%Y%m%d')}"
            tx.set(fs.collection("TransaksiGudang").document(trx_id), {
                "id": trx_id,
                "nomorTransaksi": f"{trx_key}-INIT-{bid[:6].upper()}",
                "jenis": "MASUK",
                "barangId": bid,
                "kodeBarang": final_kode,
                "namaBarang": doc["namaBarang"],
                "satuan": doc["satuan"],
                "jumlah": stok_awal,
                "stokSebelum": 0,
                "stokSesudah": stok_awal,
                "tanggal": today_str(),
                "pihakTerkait": "Stok Awal",
                "referensi": "INIT",
                "catatan": "Saldo awal saat pendaftaran barang",
                "dibuatOleh": who,
                "dibuatPada": ts,
            })
        return doc

    return _create_tx(transaction)


def update_barang_sync(bid: str, payload: dict) -> dict:
    fs = get_db()
    col = fs.collection("MasterBarang")
    ref = col.document(bid)
    cur = snap_to_dict(ref.get())
    if not cur:
        raise HTTPException(404, "Barang tidak ditemukan")

    barcode = (payload.get("barcode") or "").strip()
    if barcode:
        for snap in where_eq(col, "barcode", barcode).limit(2).stream():
            if snap.id != bid:
                raise HTTPException(409, f"Barcode '{barcode}' sudah digunakan barang lain")

    stok_now = float(cur.get("stokSaatIni") or 0)
    stok_min = float(payload.get("stokMinimum") if payload.get("stokMinimum") is not None else cur.get("stokMinimum") or 0)
    if stok_min < 0:
        raise HTTPException(422, "Stok minimum tidak boleh negatif")

    upd = {
        "barcode": barcode,
        "namaBarang": payload["namaBarang"].strip(),
        "kategori": payload["kategori"].strip(),
        "satuan": payload["satuan"].strip(),
        "lokasiRak": (payload.get("lokasiRak") or "-").strip(),
        "stokMinimum": stok_min,
        "statusStok": compute_status(stok_now, stok_min),
        "diperbaruiPada": now_iso(),
    }
    ref.update(upd)
    cur.update(upd)
    return cur


def delete_barang_sync(bid: str) -> None:
    fs = get_db()
    ref = fs.collection("MasterBarang").document(bid)
    if not ref.get().exists:
        raise HTTPException(404, "Barang tidak ditemukan")
    for _ in where_eq(fs.collection("TransaksiGudang"), "barangId", bid).limit(1).stream():
        raise HTTPException(
            400,
            "Barang tidak dapat dihapus karena sudah memiliki riwayat transaksi stok (menjaga jejak audit).",
        )
    ref.delete()


# ---------------------------------------------------------------------------
# Atomic Stock Transactions + Search / Filter / Pagination
# ---------------------------------------------------------------------------
def create_transaksi_sync(payload: dict, who: str) -> dict:
    jenis = payload["jenis"]
    if jenis not in ("MASUK", "KELUAR"):
        raise HTTPException(422, "Jenis transaksi harus MASUK atau KELUAR")

    jumlah = float(payload["jumlah"])
    if jumlah <= 0:
        raise HTTPException(422, "Jumlah transaksi harus lebih dari 0")

    tanggal = payload.get("tanggal") or today_str()
    try:
        dt = datetime.strptime(tanggal[:10], "%Y-%m-%d")
        tanggal = dt.strftime("%Y-%m-%d")
    except ValueError:
        raise HTTPException(422, "Format tanggal harus YYYY-MM-DD")

    prefix = "MSK" if jenis == "MASUK" else "KLR"
    counter_key = f"{prefix}-{dt.strftime('%Y%m%d')}"
    pre_max = _scan_max_seq("TransaksiGudang", "nomorTransaksi", f"{counter_key}-")

    fs = get_db()
    barang_ref = fs.collection("MasterBarang").document(payload["barangId"])
    counter_ref = fs.collection("CounterKode").document(counter_key)
    trx_id = str(uuid.uuid4())
    trx_ref = fs.collection("TransaksiGudang").document(trx_id)
    ts = now_iso()

    transaction = fs.transaction()

    @firestore.transactional
    def _mutate_tx(tx):
        b_snap = barang_ref.get(transaction=tx)
        barang = snap_to_dict(b_snap)
        if not barang:
            raise HTTPException(404, "Barang tidak ditemukan")

        # Read counter before any write
        c_snap = counter_ref.get(transaction=tx)
        c_val = int((c_snap.to_dict() or {}).get("nilaiTerakhir", 0)) if c_snap.exists else 0

        stok_sebelum = float(barang.get("stokSaatIni") or 0)
        if jenis == "KELUAR":
            if jumlah > stok_sebelum:
                raise HTTPException(
                    400,
                    f"Stok '{barang['namaBarang']}' tidak mencukupi. Sisa stok saat ini: {stok_sebelum:g} {barang.get('satuan', '')}",
                )
            stok_sesudah = round(stok_sebelum - jumlah, 4)
        else:
            stok_sesudah = round(stok_sebelum + jumlah, 4)

        next_seq = max(c_val, pre_max) + 1
        nomor = f"{counter_key}-{next_seq:03d}"
        stok_min = float(barang.get("stokMinimum") or 0)
        new_status = compute_status(stok_sesudah, stok_min)

        trx_doc = {
            "id": trx_id,
            "nomorTransaksi": nomor,
            "jenis": jenis,
            "barangId": barang["id"],
            "kodeBarang": barang["kodeBarang"],
            "namaBarang": barang["namaBarang"],
            "satuan": barang.get("satuan", ""),
            "jumlah": jumlah,
            "stokSebelum": stok_sebelum,
            "stokSesudah": stok_sesudah,
            "tanggal": tanggal,
            "pihakTerkait": (payload.get("pihakTerkait") or "").strip(),
            "referensi": (payload.get("referensi") or "").strip(),
            "catatan": (payload.get("catatan") or "").strip(),
            "dibuatOleh": who,
            "dibuatPada": ts,
        }

        tx.set(counter_ref, {"id": counter_key, "nilaiTerakhir": next_seq})
        tx.update(barang_ref, {
            "stokSaatIni": stok_sesudah,
            "statusStok": new_status,
            "diperbaruiPada": ts,
        })
        tx.set(trx_ref, trx_doc)
        return {"transaksi": trx_doc, "barang": {**barang, "stokSaatIni": stok_sesudah, "statusStok": new_status}}

    return _mutate_tx(transaction)


def list_transaksi_sync(
    jenis: str = "all",
    barang_id: str = "all",
    start_date: str = "",
    end_date: str = "",
    search: str = "",
    limit: int = 20,
    offset: int = 0,
) -> dict:
    col = get_db().collection("TransaksiGudang")
    if barang_id and barang_id != "all":
        query = where_eq(col, "barangId", barang_id)
    elif jenis and jenis != "all":
        query = where_eq(col, "jenis", jenis)
    else:
        query = col

    q = search.strip().lower()
    items = []
    for snap in query.stream():
        d = snap_to_dict(snap)
        if not d:
            continue
        if jenis and jenis != "all" and d.get("jenis") != jenis:
            continue
        if barang_id and barang_id != "all" and d.get("barangId") != barang_id:
            continue
        tgl = d.get("tanggal") or ""
        if start_date and tgl < start_date:
            continue
        if end_date and tgl > end_date:
            continue
        if q:
            hay = " ".join(
                str(d.get(k) or "")
                for k in ("nomorTransaksi", "kodeBarang", "namaBarang", "pihakTerkait", "referensi", "catatan")
            ).lower()
            if q not in hay:
                continue
        items.append(d)

    items.sort(key=lambda x: (x.get("tanggal") or "", x.get("dibuatPada") or ""), reverse=True)
    total = len(items)
    sliced = items[offset: offset + limit] if limit > 0 else items[offset:]
    return {"items": sliced, "total": total, "limit": limit, "offset": offset}


# ---------------------------------------------------------------------------
# Dashboard Analytics
# ---------------------------------------------------------------------------
def compute_dashboard_sync(
    start_date: str = "",
    end_date: str = "",
    kategori: str = "all",
    lokasi_rak: str = "all",
) -> dict:
    all_barang = _all_barang_docs()
    categories = sorted({b.get("kategori") for b in all_barang if b.get("kategori")} | set(DEFAULT_CATEGORIES))
    locations = sorted({b.get("lokasiRak") for b in all_barang if b.get("lokasiRak")})

    barang_filtered = []
    barang_ids = set()
    for b in all_barang:
        if kategori and kategori != "all" and b.get("kategori") != kategori:
            continue
        if lokasi_rak and lokasi_rak != "all" and b.get("lokasiRak") != lokasi_rak:
            continue
        barang_filtered.append(b)
        barang_ids.add(b["id"])

    # Default date window for trend if empty: last 30 days or current month
    trxs = []
    for snap in get_db().collection("TransaksiGudang").stream():
        t = snap_to_dict(snap)
        if not t:
            continue
        if (kategori != "all" or lokasi_rak != "all") and t.get("barangId") not in barang_ids:
            continue
        tgl = t.get("tanggal") or ""
        if start_date and tgl < start_date:
            continue
        if end_date and tgl > end_date:
            continue
        trxs.append(t)

    trxs.sort(key=lambda x: (x.get("tanggal") or "", x.get("dibuatPada") or ""), reverse=True)

    # KPI
    total_jenis = len(barang_filtered)
    total_unit = round(sum(b["stokSaatIni"] for b in barang_filtered), 2)
    stok_habis = sum(1 for b in barang_filtered if b["statusStok"] == "Habis")
    stok_menipis = sum(1 for b in barang_filtered if b["statusStok"] == "Menipis")
    stok_aman = sum(1 for b in barang_filtered if b["statusStok"] == "Aman")

    masuk_total = round(sum(float(t.get("jumlah") or 0) for t in trxs if t.get("jenis") == "MASUK"), 2)
    keluar_total = round(sum(float(t.get("jumlah") or 0) for t in trxs if t.get("jenis") == "KELUAR"), 2)

    kpi = {
        "totalJenisBarang": total_jenis,
        "totalUnitStok": total_unit,
        "stokAman": stok_aman,
        "stokMenipis": stok_menipis,
        "stokHabis": stok_habis,
        "perluPerhatian": stok_menipis + stok_habis,
        "totalMasuk": masuk_total,
        "totalKeluar": keluar_total,
        "jumlahTransaksi": len(trxs),
    }

    # Trend grouped by date (or month if range spans > 45 days)
    dates = sorted({t.get("tanggal") for t in trxs if t.get("tanggal")})
    group_by_month = len(dates) > 35
    by_period: Dict[str, Dict[str, float]] = {}
    for t in trxs:
        tgl = t.get("tanggal") or ""
        if not tgl:
            continue
        key = tgl[:7] if group_by_month else tgl
        bucket = by_period.setdefault(key, {"masuk": 0.0, "keluar": 0.0})
        if t.get("jenis") == "MASUK":
            bucket["masuk"] += float(t.get("jumlah") or 0)
        else:
            bucket["keluar"] += float(t.get("jumlah") or 0)

    trend = []
    for k in sorted(by_period.keys()):
        if group_by_month:
            y, m = k.split("-")
            label = f"{BULAN_ID[int(m) - 1]} {y}"
        else:
            y, m, d = k.split("-")
            label = f"{int(d)} {BULAN_ID[int(m) - 1]}"
        trend.append({
            "key": k,
            "label": label,
            "masuk": round(by_period[k]["masuk"], 2),
            "keluar": round(by_period[k]["keluar"], 2),
        })

    # Category summary
    cat_map: Dict[str, Dict[str, Any]] = {}
    for b in barang_filtered:
        c = b.get("kategori") or "Lainnya"
        row = cat_map.setdefault(c, {"kategori": c, "jumlahBarang": 0, "totalStok": 0.0, "menipis": 0})
        row["jumlahBarang"] += 1
        row["totalStok"] = round(row["totalStok"] + b["stokSaatIni"], 2)
        if b["statusStok"] in ("Habis", "Menipis"):
            row["menipis"] += 1
    by_category = sorted(cat_map.values(), key=lambda x: -x["totalStok"])

    # Low stock items
    low_stock = [b for b in barang_filtered if b["statusStok"] in ("Habis", "Menipis")]
    low_stock.sort(key=lambda x: (0 if x["statusStok"] == "Habis" else 1, x["stokSaatIni"] - x["stokMinimum"]))

    return {
        "kpi": kpi,
        "trend": trend,
        "byCategory": by_category,
        "lowStock": low_stock[:50],
        "recentTransactions": trxs[:10],
        "filters": {"categories": categories, "locations": locations},
        "barangList": barang_filtered,
        "transactionsList": trxs,
    }
