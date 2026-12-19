import React, { useEffect, useState } from "react";
import { Loader2, QrCode } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg } from "@/lib/apiClient";
import { Modal } from "@/components/ui/Modal";
import BarcodeScannerModal from "@/components/BarcodeScannerModal";

const DEFAULT_CATEGORIES = ["Bahan Baku", "Barang Jadi", "ATK", "Sparepart", "Kemasan", "Lainnya"];
const DEFAULT_UNITS = ["Pcs", "Box", "Rim", "Kg", "Liter", "Unit", "Roll", "Pack"];

export default function BarangFormModal({ open, onClose, item, categories = [], units = [], onSaved }) {
  const isEdit = Boolean(item);
  const [form, setForm] = useState({
    kodeBarang: "",
    barcode: "",
    namaBarang: "",
    kategori: "Bahan Baku",
    satuan: "Pcs",
    lokasiRak: "",
    stokAwal: "0",
    stokMinimum: "5",
  });
  const [saving, setSaving] = useState(false);
  const [loadingCode, setLoadingCode] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (item) {
      setForm({
        kodeBarang: item.kodeBarang || "",
        barcode: item.barcode || "",
        namaBarang: item.namaBarang || "",
        kategori: item.kategori || "Bahan Baku",
        satuan: item.satuan || "Pcs",
        lokasiRak: item.lokasiRak || "",
        stokAwal: String(item.stokSaatIni ?? 0),
        stokMinimum: String(item.stokMinimum ?? 0),
      });
    } else {
      setForm({
        kodeBarang: "",
        barcode: "",
        namaBarang: "",
        kategori: categories[0] || "Bahan Baku",
        satuan: units[0] || "Pcs",
        lokasiRak: "",
        stokAwal: "0",
        stokMinimum: "5",
      });
      setLoadingCode(true);
      api
        .get("/kode/next", { params: { jenis: "BRG" } })
        .then((res) => {
          setForm((prev) => ({ ...prev, kodeBarang: res.data?.kode || "" }));
        })
        .catch(() => {
          // Biarkan backend generate otomatis saat simpan jika preview gagal
        })
        .finally(() => setLoadingCode(false));
    }
  }, [open, item]);

  const catOptions = Array.from(new Set([...(categories || []), ...DEFAULT_CATEGORIES]));
  const unitOptions = Array.from(new Set([...(units || []), ...DEFAULT_UNITS]));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        barcode: String(form.barcode || "").trim(),
        namaBarang: String(form.namaBarang || "").trim(),
        kategori: String(form.kategori || "").trim(),
        satuan: String(form.satuan || "").trim(),
        lokasiRak: String(form.lokasiRak || "-").trim() || "-",
        stokMinimum: Number(form.stokMinimum || 0),
      };

      let saved;
      if (isEdit) {
        const res = await api.put("/barang/" + item.id, payload);
        saved = res.data;
        toast.success("Barang " + saved.namaBarang + " diperbarui");
      } else {
        const createPayload = {
          ...payload,
          kodeBarang: String(form.kodeBarang || "").trim(),
          stokAwal: Number(form.stokAwal || 0),
        };
        const res = await api.post("/barang", createPayload);
        saved = res.data;
        toast.success("Barang " + saved.kodeBarang + " ditambahkan");
      }
      onSaved?.(saved, isEdit);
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
        title={isEdit ? "Edit Data Barang" : "Tambah Barang Baru"}
        subtitle={
          isEdit
            ? "Perubahan saldo stok dilakukan lewat menu Transaksi Masuk/Keluar"
            : "Kode barang otomatis terisi berurutan dan aman dari duplikasi"
        }
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-600">Kode Barang (Otomatis)</span>
              <input
                type="text"
                disabled={isEdit || loadingCode}
                className="ui-input bg-slate-50 font-mono text-xs sm:text-sm"
                placeholder={loadingCode ? "Memuat kode..." : "BRG-YYYYMM-XXX"}
                value={form.kodeBarang}
                onChange={(e) => setForm((f) => ({ ...f, kodeBarang: e.target.value }))}
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-600">Barcode / QR (Opsional)</span>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  className="ui-input font-mono text-xs sm:text-sm"
                  placeholder="Scan atau ketik barcode"
                  value={form.barcode}
                  onChange={(e) => setForm((f) => ({ ...f, barcode: e.target.value }))}
                />
                <button
                  type="button"
                  onClick={() => setScanOpen(true)}
                  title="Scan Barcode/QR"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                >
                  <QrCode className="h-4 w-4" />
                </button>
              </div>
            </label>
          </div>

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-600">Nama Barang *</span>
            <input
              type="text"
              required
              className="ui-input"
              placeholder="Contoh: Baut Baja M12 / Kertas A4 80gr"
              value={form.namaBarang}
              onChange={(e) => setForm((f) => ({ ...f, namaBarang: e.target.value }))}
            />
          </label>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-600">Kategori *</span>
              <select
                className="ui-input"
                value={form.kategori}
                onChange={(e) => setForm((f) => ({ ...f, kategori: e.target.value }))}
              >
                {catOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-600">Satuan *</span>
              <select
                className="ui-input"
                value={form.satuan}
                onChange={(e) => setForm((f) => ({ ...f, satuan: e.target.value }))}
              >
                {unitOptions.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </label>

            <label className="col-span-2 block sm:col-span-1">
              <span className="mb-1 block text-xs font-semibold text-slate-600">Lokasi / Rak</span>
              <input
                type="text"
                className="ui-input"
                placeholder="Misal: Rak A-01"
                value={form.lokasiRak}
                onChange={(e) => setForm((f) => ({ ...f, lokasiRak: e.target.value }))}
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {!isEdit && (
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-600">Stok Awal</span>
                <input
                  type="number"
                  min="0"
                  step="any"
                  required
                  className="ui-input font-mono"
                  value={form.stokAwal}
                  onChange={(e) => setForm((f) => ({ ...f, stokAwal: e.target.value }))}
                />
              </label>
            )}

            <label className={"block " + (isEdit ? "col-span-2" : "")}>
              <span className="mb-1 block text-xs font-semibold text-slate-600">Batas Stok Minimum *</span>
              <input
                type="number"
                min="0"
                step="any"
                required
                className="ui-input font-mono"
                value={form.stokMinimum}
                onChange={(e) => setForm((f) => ({ ...f, stokMinimum: e.target.value }))}
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <button type="button" onClick={onClose} disabled={saving} className="ui-btn-secondary">
              Batal
            </button>
            <button type="submit" disabled={saving} className="ui-btn-primary">
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEdit ? "Simpan Perubahan" : "Simpan Barang"}
            </button>
          </div>
        </form>
      </Modal>

      <BarcodeScannerModal
        open={scanOpen}
        onClose={() => setScanOpen(false)}
        onDetected={(code) => setForm((f) => ({ ...f, barcode: code }))}
      />
    </>
  );
}
