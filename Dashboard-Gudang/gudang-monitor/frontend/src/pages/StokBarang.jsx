import React, { useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Package,
  Pencil,
  Plus,
  QrCode,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { api, errMsg } from "@/lib/apiClient";
import { useAuth } from "@/context/AuthContext";
import { canOperate, fmtNum, isAdmin, statusBadgeClass } from "@/lib/format";
import ExportButtonGroup from "@/components/ExportButtonGroup";
import BarangFormModal from "@/components/BarangFormModal";
import TransaksiFormModal from "@/components/TransaksiFormModal";
import BarcodeScannerModal from "@/components/BarcodeScannerModal";
import { ConfirmDialog } from "@/components/ui/Modal";

const PAGE_SIZE = 15;

export default function StokBarang() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const operate = canOperate(user);
  const admin = isAdmin(user);

  const [search, setSearch] = useState("");
  const [kategori, setKategori] = useState("all");
  const [lokasiRak, setLokasiRak] = useState("all");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);

  const [formState, setFormState] = useState({ open: false, item: null });
  const [trxState, setTrxState] = useState({ open: false, jenis: "MASUK", barang: null });
  const [scanOpen, setScanOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const queryParams = {
    search: search.trim(),
    kategori,
    lokasiRak,
    status,
    limit: PAGE_SIZE,
    offset: (page - 1) * PAGE_SIZE,
  };

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["barang", queryParams],
    queryFn: async () => (await api.get("/barang", { params: queryParams })).data,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    gcTime: 5 * 60_000,
  });

  const items = data?.items || [];
  const total = data?.total || 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const categories = data?.categories || [];
  const locations = data?.locations || [];
  const units = data?.units || [];

  const handleBarangSaved = (savedItem, isEdit) => {
    // Optimistic UI update di cache halaman aktif
    qc.setQueryData(["barang", queryParams], (old) => {
      if (!old) return old;
      if (isEdit) {
        return {
          ...old,
          items: old.items.map((x) => (x.id === savedItem.id ? savedItem : x)),
        };
      }
      return {
        ...old,
        total: (old.total || 0) + 1,
        items: [savedItem, ...(old.items || [])].slice(0, PAGE_SIZE),
      };
    });
    qc.invalidateQueries({ queryKey: ["barang"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
    qc.invalidateQueries({ queryKey: ["barang-all-select"] });
  };

  const handleMutasiSaved = (resData) => {
    if (resData?.barang) {
      qc.setQueryData(["barang", queryParams], (old) => {
        if (!old) return old;
        return {
          ...old,
          items: old.items.map((x) => (x.id === resData.barang.id ? resData.barang : x)),
        };
      });
    }
    qc.invalidateQueries({ queryKey: ["barang"] });
    qc.invalidateQueries({ queryKey: ["transaksi"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete("/barang/" + deleteTarget.id);
      toast.success("Barang " + deleteTarget.namaBarang + " dihapus");
      qc.setQueryData(["barang", queryParams], (old) => {
        if (!old) return old;
        return {
          ...old,
          total: Math.max(0, (old.total || 1) - 1),
          items: old.items.filter((x) => x.id !== deleteTarget.id),
        };
      });
      setDeleteTarget(null);
      qc.invalidateQueries({ queryKey: ["barang"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      qc.invalidateQueries({ queryKey: ["barang-all-select"] });
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setDeleting(false);
    }
  };

  const handleScanFound = async (code) => {
    setSearch(code);
    setPage(1);
    try {
      const { data: found } = await api.get("/barang/barcode/" + encodeURIComponent(code));
      toast.success("Ditemukan: " + found.namaBarang);
    } catch {
      toast.info("Menampilkan hasil pencarian untuk: " + code);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-bold text-slate-900 sm:text-2xl">Stok &amp; Master Barang</h1>
          <p className="text-xs text-slate-500 sm:text-sm">
            Total {fmtNum(total)} jenis barang terdaftar sesuai filter
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ExportButtonGroup scope="barang" params={{ kategori, lokasiRak }} />
          <button
            type="button"
            onClick={() => setScanOpen(true)}
            className="ui-btn-secondary h-10 px-3 text-xs sm:text-sm"
          >
            <QrCode className="h-4 w-4" />
            <span>Scan Barcode</span>
          </button>
          {operate && (
            <button
              type="button"
              onClick={() => setFormState({ open: true, item: null })}
              className="ui-btn-primary h-10 px-4 text-xs sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              <span>Tambah Barang</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter & Backend Search */}
      <div className="ui-card p-3.5 sm:p-4">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              className="ui-input h-9 pl-9 text-xs sm:text-sm"
              placeholder="Cari nama, kode, atau barcode..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <select
            className="ui-input h-9 text-xs sm:text-sm"
            value={kategori}
            onChange={(e) => {
              setKategori(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">Semua Kategori</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            className="ui-input h-9 text-xs sm:text-sm"
            value={lokasiRak}
            onChange={(e) => {
              setLokasiRak(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">Semua Lokasi Rak</option>
            {locations.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>

          <select
            className="ui-input h-9 text-xs sm:text-sm"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">Semua Status Stok</option>
            <option value="Aman">Aman</option>
            <option value="Menipis">Menipis</option>
            <option value="Habis">Habis</option>
          </select>
        </div>
      </div>

      {/* Responsive Table */}
      <div className="ui-card overflow-hidden">
        {isLoading ? (
          <div className="flex h-48 items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-slate-700" />
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center">
            <Package className="h-8 w-8 text-slate-300" />
            <div className="text-sm font-semibold text-slate-700">Belum ada barang ditemukan</div>
            <p className="text-xs text-slate-500">
              {operate ? "Klik 'Tambah Barang' untuk mendaftarkan barang pertama." : "Sesuaikan filter atau kata kunci."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3.5 py-3">Kode &amp; Nama Barang</th>
                  <th className="px-3 py-3">Kategori &amp; Rak</th>
                  <th className="px-3 py-3 text-right">Stok Kini</th>
                  <th className="px-3 py-3 text-right">Min</th>
                  <th className="px-3 py-3">Status</th>
                  {operate && <th className="px-3.5 py-3 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((b) => (
                  <tr key={b.id} className="transition-colors hover:bg-slate-50/80">
                    <td className="px-3.5 py-3 align-top">
                      <div className="font-semibold text-slate-900">{b.namaBarang}</div>
                      <div className="mt-0.5 flex flex-wrap gap-x-2 font-mono text-[11px] text-slate-500">
                        <span>{b.kodeBarang}</span>
                        {b.barcode && <span>· BC: {b.barcode}</span>}
                      </div>
                    </td>
                    <td className="px-3 py-3 align-top">
                      <div className="font-medium text-slate-800">{b.kategori}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500">Rak: {b.lokasiRak || "-"}</div>
                    </td>
                    <td className="px-3 py-3 text-right align-top font-mono font-bold text-slate-900">
                      {fmtNum(b.stokSaatIni)} <span className="font-sans text-xs font-normal text-slate-500">{b.satuan}</span>
                    </td>
                    <td className="px-3 py-3 text-right align-top font-mono text-slate-600">
                      {fmtNum(b.stokMinimum)}
                    </td>
                    <td className="px-3 py-3 align-top">
                      <span
                        className={
                          "inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold " +
                          statusBadgeClass(b.statusStok)
                        }
                      >
                        {b.statusStok}
                      </span>
                    </td>
                    {operate && (
                      <td className="px-3.5 py-3 text-right align-top">
                        <div className="inline-flex flex-wrap justify-end gap-1">
                          <button
                            type="button"
                            title="Barang Masuk"
                            onClick={() => setTrxState({ open: true, jenis: "MASUK", barang: b })}
                            className="rounded-lg border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-700 hover:bg-emerald-100"
                          >
                            <ArrowDownLeft className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Barang Keluar"
                            onClick={() => setTrxState({ open: true, jenis: "KELUAR", barang: b })}
                            className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                          >
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Edit Barang"
                            onClick={() => setFormState({ open: true, item: b })}
                            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          {admin && (
                            <button
                              type="button"
                              title="Hapus Barang"
                              onClick={() => setDeleteTarget(b)}
                              className="rounded-lg border border-slate-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/60 px-4 py-3 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <span>
              Halaman <strong>{page}</strong> dari <strong>{totalPages}</strong> ({fmtNum(total)} item)
            </span>
            {isFetching && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-500" />}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="ui-btn-secondary h-8 px-2.5 text-xs"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="ui-btn-secondary h-8 px-2.5 text-xs"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <BarangFormModal
        open={formState.open}
        onClose={() => setFormState({ open: false, item: null })}
        item={formState.item}
        categories={categories}
        units={units}
        onSaved={handleBarangSaved}
      />

      <TransaksiFormModal
        open={trxState.open}
        onClose={() => setTrxState({ open: false, jenis: "MASUK", barang: null })}
        initialJenis={trxState.jenis}
        initialBarang={trxState.barang}
        onSaved={handleMutasiSaved}
      />

      <BarcodeScannerModal open={scanOpen} onClose={() => setScanOpen(false)} onDetected={handleScanFound} />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Hapus Master Barang"
        message={
          deleteTarget
            ? "Yakin menghapus '" +
              deleteTarget.namaBarang +
              "'? Barang yang sudah memiliki riwayat transaksi stok tidak dapat dihapus."
            : ""
        }
      />
    </div>
  );
}
