"""Ekspor laporan monitoring gudang ke Excel (.xlsx) dan PDF."""
import io
from datetime import datetime, timedelta, timezone
from xml.sax.saxutils import escape

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from starlette.concurrency import run_in_threadpool

from auth_utils import get_current_user
from warehouse_logic import compute_dashboard_sync

router = APIRouter(prefix="/api")
WITA = timezone(timedelta(hours=8))


def _stamp() -> str:
    return datetime.now(WITA).strftime("%d-%m-%Y %H:%M WITA")


def _fname(ext: str, scope: str) -> str:
    base = {
        "dashboard": "laporan_monitoring_gudang",
        "barang": "laporan_stok_barang",
        "transaksi": "laporan_mutasi_gudang",
    }.get(scope, "laporan_gudang")
    return f"{base}_{datetime.now(WITA).strftime('%Y%m%d_%H%M')}.{ext}"


def _filter_desc(start_date: str, end_date: str, kategori: str, lokasi_rak: str) -> str:
    parts = []
    if start_date or end_date:
        parts.append(f"Periode: {start_date or '...'} s/d {end_date or '...'}")
    if kategori and kategori != "all":
        parts.append(f"Kategori: {kategori}")
    if lokasi_rak and lokasi_rak != "all":
        parts.append(f"Rak: {lokasi_rak}")
    return ", ".join(parts) if parts else "Semua data"


def _build_excel(scope: str, start_date: str, end_date: str, kategori: str, lokasi_rak: str) -> io.BytesIO:
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
    from openpyxl.utils import get_column_letter

    data = compute_dashboard_sync(start_date, end_date, kategori, lokasi_rak)
    kpi = data["kpi"]

    wb = Workbook()
    head_fill = PatternFill("solid", fgColor="0F172A")
    band_fill = PatternFill("solid", fgColor="F8FAFC")
    green_font = Font(color="059669", bold=True)
    amber_font = Font(color="D97706", bold=True)
    red_font = Font(color="DC2626", bold=True)
    thin = Side(style="thin", color="CBD5E1")
    border = Border(top=thin, bottom=thin, left=thin, right=thin)

    def write_table(ws, start_row, headers, rows, widths=None, status_col=None):
        for i, h in enumerate(headers, start=1):
            c = ws.cell(row=start_row, column=i, value=h)
            c.font = Font(bold=True, color="FFFFFF")
            c.fill = head_fill
            c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
            c.border = border
        for ri, row in enumerate(rows, start=start_row + 1):
            for ci, v in enumerate(row, start=1):
                c = ws.cell(row=ri, column=ci, value=v)
                c.border = border
                if (ri - start_row) % 2 == 0:
                    c.fill = band_fill
            if status_col is not None:
                sc = ws.cell(row=ri, column=status_col)
                val = str(sc.value or "")
                if val in ("Aman", "MASUK"):
                    sc.font = green_font
                elif val == "Menipis":
                    sc.font = amber_font
                elif val in ("Habis", "KELUAR"):
                    sc.font = red_font
        if widths:
            for i, w in enumerate(widths, start=1):
                ws.column_dimensions[get_column_letter(i)].width = w
        return start_row + len(rows) + 2

    def write_title(ws, title_text):
        ws["A1"] = title_text
        ws["A1"].font = Font(bold=True, size=14, color="0F172A")
        ws["A2"] = f"Filter: {_filter_desc(start_date, end_date, kategori, lokasi_rak)}  |  Dibuat: {_stamp()}"
        ws["A2"].font = Font(italic=True, color="64748B")
        return 4

    ws = wb.active
    ws.title = "Ringkasan"
    r = write_title(ws, "Laporan Monitoring Gudang (GudangTrack)")
    kpi_rows = [
        ("Total Jenis Barang", kpi["totalJenisBarang"]),
        ("Total Unit Stok Saat Ini", kpi["totalUnitStok"]),
        ("Barang Status Aman", kpi["stokAman"]),
        ("Barang Stok Menipis", kpi["stokMenipis"]),
        ("Barang Stok Habis", kpi["stokHabis"]),
        ("Total Barang Masuk (Periode)", kpi["totalMasuk"]),
        ("Total Barang Keluar (Periode)", kpi["totalKeluar"]),
        ("Jumlah Transaksi (Periode)", kpi["jumlahTransaksi"]),
    ]
    write_table(ws, r, ["Indikator", "Nilai"], kpi_rows, widths=[34, 18])

    if scope in ("dashboard", "barang"):
        ws_b = wb.create_sheet("Stok Barang")
        rr = write_title(ws_b, "Daftar Stok Barang Gudang")
        b_rows = [
            [
                i + 1,
                b.get("kodeBarang"),
                b.get("barcode") or "-",
                b.get("namaBarang"),
                b.get("kategori"),
                b.get("lokasiRak"),
                b.get("stokSaatIni"),
                b.get("stokMinimum"),
                b.get("satuan"),
                b.get("statusStok"),
            ]
            for i, b in enumerate(data["barangList"])
        ]
        write_table(
            ws_b,
            rr,
            ["No", "Kode Barang", "Barcode", "Nama Barang", "Kategori", "Lokasi Rak", "Stok", "Min Stok", "Satuan", "Status"],
            b_rows,
            widths=[6, 18, 16, 32, 16, 14, 10, 10, 10, 12],
            status_col=10,
        )

    if scope == "dashboard" and data["lowStock"]:
        ws_l = wb.create_sheet("Perlu Restock")
        rr = write_title(ws_l, "Peringatan Stok Menipis & Habis")
        l_rows = [
            [
                i + 1,
                b.get("kodeBarang"),
                b.get("namaBarang"),
                b.get("lokasiRak"),
                b.get("stokSaatIni"),
                b.get("stokMinimum"),
                b.get("satuan"),
                b.get("statusStok"),
            ]
            for i, b in enumerate(data["lowStock"])
        ]
        write_table(
            ws_l,
            rr,
            ["No", "Kode Barang", "Nama Barang", "Lokasi Rak", "Stok Kini", "Min Stok", "Satuan", "Status"],
            l_rows,
            widths=[6, 18, 32, 14, 11, 11, 10, 12],
            status_col=8,
        )

    if scope in ("dashboard", "transaksi"):
        ws_t = wb.create_sheet("Riwayat Mutasi")
        rr = write_title(ws_t, "Riwayat Transaksi Masuk & Keluar")
        t_rows = [
            [
                t.get("nomorTransaksi"),
                t.get("tanggal"),
                t.get("jenis"),
                t.get("kodeBarang"),
                t.get("namaBarang"),
                t.get("jumlah"),
                t.get("satuan"),
                t.get("stokSebelum"),
                t.get("stokSesudah"),
                t.get("pihakTerkait") or "-",
                t.get("referensi") or "-",
                t.get("catatan") or "-",
                t.get("dibuatOleh") or "-",
            ]
            for t in data["transactionsList"]
        ]
        write_table(
            ws_t,
            rr,
            [
                "No. Transaksi", "Tanggal", "Jenis", "Kode Barang", "Nama Barang",
                "Jumlah", "Satuan", "Sebelum", "Sesudah", "Supplier/Penerima",
                "Referensi", "Catatan", "Petugas",
            ],
            t_rows,
            widths=[20, 12, 10, 16, 28, 10, 10, 10, 10, 22, 16, 28, 18],
            status_col=3,
        )

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return buf


def _build_pdf(scope: str, start_date: str, end_date: str, kategori: str, lokasi_rak: str) -> io.BytesIO:
    from reportlab.graphics.charts.barcharts import VerticalBarChart
    from reportlab.graphics.shapes import Drawing, String
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.lib.units import mm
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    data = compute_dashboard_sync(start_date, end_date, kategori, lokasi_rak)
    kpi = data["kpi"]

    NAVY = colors.HexColor("#0F172A")
    SLATE = colors.HexColor("#475569")
    EMERALD = colors.HexColor("#059669")
    AMBER = colors.HexColor("#D97706")
    ROSE = colors.HexColor("#DC2626")
    BG_SOFT = colors.HexColor("#F8FAFC")
    BORDER = colors.HexColor("#CBD5E1")

    h1 = ParagraphStyle("h1", fontName="Helvetica-Bold", fontSize=16, textColor=colors.white, leading=20)
    sub = ParagraphStyle("sub", fontName="Helvetica", fontSize=8.5, textColor=colors.HexColor("#CBD5E1"), leading=11)
    h2 = ParagraphStyle("h2", fontName="Helvetica-Bold", fontSize=11.5, textColor=NAVY, spaceBefore=8, spaceAfter=4)
    cell = ParagraphStyle("cell", fontName="Helvetica", fontSize=7.5, leading=9.5, textColor=NAVY)
    small = ParagraphStyle("small", fontName="Helvetica", fontSize=7.5, textColor=SLATE)

    page_w, _ = landscape(A4)
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=landscape(A4),
        leftMargin=14 * mm,
        rightMargin=14 * mm,
        topMargin=12 * mm,
        bottomMargin=14 * mm,
        title="Laporan Monitoring Gudang",
        author="GudangTrack",
    )
    width = page_w - 28 * mm

    def footer(canvas, d):
        canvas.saveState()
        canvas.setFont("Helvetica", 7.5)
        canvas.setFillColor(SLATE)
        canvas.drawString(14 * mm, 8 * mm, f"GudangTrack - Sistem Monitoring Gudang  |  Dibuat {_stamp()}")
        canvas.drawRightString(page_w - 14 * mm, 8 * mm, f"Halaman {d.page}")
        canvas.restoreState()

    def make_table(rows, col_w, align_right_cols=()):
        t = Table(rows, colWidths=col_w, repeatRows=1)
        st = [
            ("BACKGROUND", (0, 0), (-1, 0), NAVY),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 7.5),
            ("FONTNAME", (0, 1), (-1, -1), "Helvetica"),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, BG_SOFT]),
            ("LINEBELOW", (0, 0), (-1, -1), 0.3, BORDER),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("TOPPADDING", (0, 0), (-1, -1), 4),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ]
        for ci in align_right_cols:
            st.append(("ALIGN", (ci, 0), (ci, -1), "RIGHT"))
        t.setStyle(TableStyle(st))
        return t

    story = []
    title_txt = {
        "dashboard": "Laporan Monitoring Gudang & Pergerakan Stok",
        "barang": "Laporan Master Barang & Saldo Stok",
        "transaksi": "Laporan Riwayat Mutasi Barang",
    }.get(scope, "Laporan Gudang")

    header = Table(
        [
            [Paragraph(title_txt, h1)],
            [Paragraph(f"Filter: {escape(_filter_desc(start_date, end_date, kategori, lokasi_rak))}  |  Dicetak: {_stamp()}", sub)],
        ],
        colWidths=[width],
    )
    header.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), NAVY),
        ("LEFTPADDING", (0, 0), (-1, -1), 12),
        ("TOPPADDING", (0, 0), (-1, 0), 10),
        ("BOTTOMPADDING", (0, -1), (-1, -1), 10),
    ]))
    story.extend([header, Spacer(1, 8)])

    # KPI bar
    lab_s = ParagraphStyle("lab", fontName="Helvetica-Bold", fontSize=7, textColor=SLATE)
    val_s = ParagraphStyle("val", fontName="Helvetica-Bold", fontSize=15, textColor=NAVY, leading=18)
    cards = [
        [Paragraph("JENIS BARANG", lab_s), Paragraph(str(kpi["totalJenisBarang"]), val_s), Paragraph(f"{kpi['stokAman']} aman", small)],
        [Paragraph("TOTAL UNIT STOK", lab_s), Paragraph(f"{kpi['totalUnitStok']:g}", val_s), Paragraph("unit tersedia", small)],
        [Paragraph("PERLU RESTOCK", lab_s), Paragraph(str(kpi["perluPerhatian"]), val_s), Paragraph(f"{kpi['stokMenipis']} menipis · {kpi['stokHabis']} habis", small)],
        [Paragraph("BARANG MASUK", lab_s), Paragraph(f"+{kpi['totalMasuk']:g}", val_s), Paragraph("pada periode filter", small)],
        [Paragraph("BARANG KELUAR", lab_s), Paragraph(f"-{kpi['totalKeluar']:g}", val_s), Paragraph(f"{kpi['jumlahTransaksi']} transaksi", small)],
    ]
    kt = Table([cards], colWidths=[width / 5] * 5)
    kt.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), BG_SOFT),
        ("BOX", (0, 0), (-1, -1), 0.5, BORDER),
        ("LINEAFTER", (0, 0), (-2, -1), 2, colors.white),
        ("TOPPADDING", (0, 0), (-1, -1), 7),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
        ("LEFTPADDING", (0, 0), (-1, -1), 9),
    ]))
    story.extend([kt, Spacer(1, 6)])

    if scope == "dashboard" and data["trend"]:
        trend_rows = data["trend"][-12:]
        d = Drawing(width, 145)
        d.add(String(0, 132, "Tren Barang Masuk vs Keluar", fontName="Helvetica-Bold", fontSize=10, fillColor=NAVY))
        bc = VerticalBarChart()
        bc.x, bc.y, bc.width, bc.height = 35, 22, width - 55, 98
        bc.data = [[r["masuk"] for r in trend_rows], [r["keluar"] for r in trend_rows]]
        bc.categoryAxis.categoryNames = [r["label"] for r in trend_rows]
        bc.categoryAxis.labels.fontSize = 6.5
        bc.valueAxis.valueMin = 0
        bc.valueAxis.labels.fontSize = 7
        bc.bars[0].fillColor = EMERALD
        bc.bars[1].fillColor = ROSE
        bc.bars.strokeColor = None
        bc.groupSpacing = 6
        bc.barSpacing = 1
        d.add(bc)
        d.add(String(width - 140, 132, "\u25a0 Masuk", fontName="Helvetica", fontSize=8, fillColor=EMERALD))
        d.add(String(width - 80, 132, "\u25a0 Keluar", fontName="Helvetica", fontSize=8, fillColor=ROSE))
        story.extend([d, Spacer(1, 4)])

    if scope in ("dashboard", "barang"):
        items = data["lowStock"] if scope == "dashboard" else data["barangList"]
        sec_title = "Peringatan Stok Menipis & Habis" if scope == "dashboard" else "Daftar Stok Barang"
        story.append(Paragraph(f"{sec_title} ({len(items)} item)", h2))
        if not items:
            story.append(Paragraph("Tidak ada barang dalam daftar ini.", small))
        else:
            rows = [["No", "Kode", "Nama Barang", "Kategori", "Rak", "Stok", "Min", "Satuan", "Status"]]
            for i, b in enumerate(items[:150], start=1):
                rows.append([
                    str(i),
                    escape(str(b.get("kodeBarang") or "")),
                    Paragraph(escape(str(b.get("namaBarang") or "")), cell),
                    escape(str(b.get("kategori") or "")),
                    escape(str(b.get("lokasiRak") or "-")),
                    f"{b['stokSaatIni']:g}",
                    f"{b['stokMinimum']:g}",
                    escape(str(b.get("satuan") or "")),
                    escape(str(b.get("statusStok") or "")),
                ])
            cw = [24, 78, 0, 75, 55, 45, 42, 48, 52]
            cw[2] = width - sum(cw)
            story.append(make_table(rows, cw, align_right_cols=(5, 6)))

    if scope in ("dashboard", "transaksi"):
        trxs = data["transactionsList"]
        story.append(Paragraph(f"Riwayat Transaksi Gudang ({len(trxs)} transaksi)", h2))
        if not trxs:
            story.append(Paragraph("Belum ada transaksi pada periode filter ini.", small))
        else:
            rows = [["No. Transaksi", "Tanggal", "Jenis", "Barang", "Jumlah", "Sblm -> Ssdh", "Pihak / Catatan"]]
            for t in trxs[:200]:
                ket = t.get("pihakTerkait") or "-"
                if t.get("catatan"):
                    ket = f"{ket} ({t['catatan']})"
                rows.append([
                    escape(str(t.get("nomorTransaksi") or "")),
                    escape(str(t.get("tanggal") or "")),
                    escape(str(t.get("jenis") or "")),
                    Paragraph(escape(f"{t.get('kodeBarang', '')} - {t.get('namaBarang', '')}"), cell),
                    f"{t.get('jumlah'):g} {escape(str(t.get('satuan') or ''))}",
                    f"{t.get('stokSebelum'):g} -> {t.get('stokSesudah'):g}",
                    Paragraph(escape(ket), cell),
                ])
            cw = [95, 58, 46, 0, 62, 68, 130]
            cw[3] = width - sum(cw)
            story.append(make_table(rows, cw, align_right_cols=(4, 5)))

    doc.build(story, onFirstPage=footer, onLaterPages=footer)
    buf.seek(0)
    return buf


@router.get("/export/excel")
async def export_excel(
    scope: str = "dashboard",
    startDate: str = "",
    endDate: str = "",
    kategori: str = "all",
    lokasiRak: str = "all",
    _: dict = Depends(get_current_user),
):
    buf = await run_in_threadpool(_build_excel, scope, startDate, endDate, kategori, lokasiRak)
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{_fname("xlsx", scope)}"'},
    )


@router.get("/export/pdf")
async def export_pdf(
    scope: str = "dashboard",
    startDate: str = "",
    endDate: str = "",
    kategori: str = "all",
    lokasiRak: str = "all",
    _: dict = Depends(get_current_user),
):
    buf = await run_in_threadpool(_build_pdf, scope, startDate, endDate, kategori, lokasiRak)
    return StreamingResponse(
        buf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{_fname("pdf", scope)}"'},
    )
