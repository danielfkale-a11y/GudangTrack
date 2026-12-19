import React, { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowDownLeft, ArrowUpRight, Loader2, QrCode } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg } from "@/lib/apiClient";
import { fmtNum } from "@/lib/format";
import { Modal } from "@/components/ui/Modal";
import BarcodeScannerModal from "@/components/BarcodeScannerModal";

function todayIso() {
  const now = new Date();
  const off = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - off).toISOString().slice(0, 10);
}

export default function TransaksiFormModal({ open, onClose, initialJenis = "MASUK", initialBarang = null, onSaved }) {
  const [jenis, setJenis] = useState(initialJenis);
  const [nomorPreview, setNomorPreview] = useState("");
  const [barangId, setBarangId] = useState("");
  const [jumlah, setJumlah] = useState("");
  const [tanggal, setTanggal] = useState(todayIso());
  const [pihakTerkait, setPihakTerkait] = useState("");
  const [referensi, setReferensi] = useState("");
  const [catatan, setCatatan] = useState("");
  const [saving, setSaving] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);

  const { data: barangResp } = useQuery({
    queryKey: ["barang-all-select"],
    queryFn: async () => (await api.get("/barang", { params: { limit: 200, offset: 0 } })).data,
    enabled: open,
    staleTime: 30_000,
  });

  const barangList = barangResp?.items || [];

  useEffect(() => {
    if (!open) return;
    setJenis(initialJenis || "MASUK");
    setBarangId(initialBarang?.id || "");
    setJumlah("");
    setTanggal(todayIso());
    setPihakTerkait("");
    setReferensi("");
    setCatatan("");
  }, [open, initialJenis, initialBarang]);

  useEffect(() => {
    if (!open) return;
    api
      .get("/kode/next", { params: { jenis, tanggal } })
      .then((res) => setNomorPreview(res.data?.kode || ""))
      .catch(() => setNomorPreview(""));
  }, [open, jenis, tanggal]);

  const selectedBarang = useMemo(
    () => barangList.find((b) => b.id === barangId) || (initialBarang?.id === barangId ? initialBarang : null),
    [barangList, barangId, initialBarang]
  );

  const qtyNum = Number(jumlah || 0);
  const stokSebelum = selectedBarang ? Number(selectedBarang.stokSaatIni || 0) : 0;
  const stokSesudah = jenis === "MASUK" ? stokSebelum + qtyNum : stokSebelum - qtyNum;
  const isInsufficient = jenis === "KELUAR" && selectedBarang && qtyNum > stokSebelum;

  const handleBarcodeDetected = async (code) => {
    try {
      const { data } = await api.get("/barang/barcode/" + encodeURIComponent(code));
      setBarangId(data.id);
      toast.success("Barang ditemukan: " + data.namaBarang);
    } catch (err) {
      toast.error(errMsg(err));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!barangId) {
      toast.error("Pilih barang terlebih dahulu");
      return;
    }
    if (qtyNum <= 0) {
      toast.error("Jumlah harus lebih dari 0");
      return;
    }
    if (isInsufficient) {
      toast.error("Jumlah keluar melebihi sisa stok saat ini");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        jenis,
        barangId,
        jumlah: qtyNum,
        tanggal,
        pihakTerkait: String(pihakTerkait || "").trim(),
        referensi: String(referensi || "").trim(),
        catatan: String(catatan || "").trim(),
      };
      const { data } = await api.post("/transaksi", payload);
      toast.success(
        "Transaksi " + data.transaksi.nomorTransaksi + " tersimpan (stok kini: " + fmtNum(data.barang.stokSaatIni) + ")"
      );
      onSaved?.(data);
      onClose();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title="Catat Transaksi Gudang"
        subtitle="Nomor transaksi otomatis & stok diperbarui secara atomik"
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setJenis("MASUK")}
              className={
                "flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-all sm:text-sm " +
                (jenis === "MASUK"
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900")
              }
            >
              <ArrowDownLeft className="h-4 w-4" />
              Barang Masuk
            </button>
            <button
              type="button"
              onClick={() => setJenis("KELUAR")}
              className={
                "flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-all sm:text-sm " +
                (jenis === "KELUAR"
                  ? "bg-rose-600 text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900")
              }
            >
              <ArrowUpRight className="h-4 w-4" />
              Barang Keluar
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-600">No. Transaksi (Otomatis)</span>
              <input
                type="text"
                readOnly
                className="ui-input bg-slate-50 font-mono text-xs text-slate-600"
                value={nomorPreview || "Otomatis saat disimpan"}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-600">Tanggal *</span>
              <input
                type="date"
                required
                className="ui-input"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
              />
            </label>
          </div>

          <div>
            <span className="mb-1 block text-xs font-semibold text-slate-600">Pilih Barang atau Scan Barcode *</span>
            <div className="flex gap-2">
              <select
                required
                className="ui-input flex-1"
                value={barangId}
                onChange={(e) => setBarangId(e.target.value)}
              >
                <option value="">-- Pilih barang --</option>
                {barangList.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.kodeBarang + " · " + b.namaBarang + " (Stok: " + fmtNum(b.stokSaatIni) + " " + b.satuan + ")"}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setScanOpen(true)}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <QrCode className="h-4 w-4" />
                <span className="hidden sm:inline">Scan</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-600">
                Jumlah {selectedBarang ? "(" + selectedBarang.satuan + ")" : ""} *
              </span>
              <input
                type="number"
                min="0.01"
                step="any"
                required
                className="ui-input font-mono"
                placeholder="0"
                value={jumlah}
                onChange={(e) => setJumlah(e.target.value)}
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-600">
                {jenis === "MASUK" ? "Supplier / Sumber" : "Penerima / Divisi"}
              </span>
              <input
                type="text"
                className="ui-input"
                placeholder={jenis === "MASUK" ? "Nama vendor / supplier" : "Nama penerima / bagian"}
                value={pihakTerkait}
                onChange={(e) => setPihakTerkait(e.target.value)}
              />
            </label>
          </div>

          {selectedBarang && (
            <div
              className={
                "rounded-xl border px-3.5 py-2.5 text-xs " +
                (isInsufficient
                  ? "border-rose-200 bg-rose-50 text-rose-800"
                  : "border-slate-200 bg-slate-50 text-slate-700")
              }
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  Stok saat ini: <strong className="font-mono">{fmtNum(stokSebelum)} {selectedBarang.satuan}</strong>
                </span>
                {qtyNum > 0 && (
                  <span>
                    Estimasi sesudah:{" "}
                    <strong className="font-mono">
                      {fmtNum(stokSesudah)} {selectedBarang.satuan}
                    </strong>
                  </span>
                )}
              </div>
              {isInsufficient && (
                <div className="mt-1 font-semibold">
                  Jumlah keluar melebihi sisa stok! Transaksi akan ditolak untuk mencegah stok minus.
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-600">No. Referensi / Surat Jalan</span>
              <input
                type="text"
                className="ui-input"
                placeholder="PO / SJ / Nota (opsional)"
                value={referensi}
                onChange={(e) => setReferensi(e.target.value)}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-600">Catatan</span>
              <input
                type="text"
                className="ui-input"
                placeholder="Keterangan tambahan"
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <button type="button" onClick={onClose} disabled={saving} className="ui-btn-secondary">
              Batal
            </button>
            <button type="submit" disabled={saving || isInsufficient} className="ui-btn-primary">
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Simpan Transaksi
            </button>
          </div>
        </form>
      </Modal>

      <BarcodeScannerModal open={scanOpen} onClose={() => setScanOpen(false)} onDetected={handleBarcodeDetected} />
    </>
  );
}
