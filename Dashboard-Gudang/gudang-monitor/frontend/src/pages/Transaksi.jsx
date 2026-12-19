import React, { useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Loader2,
  QrCode,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { api, errMsg } from "@/lib/apiClient";
import { useAuth } from "@/context/AuthContext";
import { canOperate, fmtDate, fmtNum } from "@/lib/format";
import ExportButtonGroup from "@/components/ExportButtonGroup";
import TransaksiFormModal from "@/components/TransaksiFormModal";
import BarcodeScannerModal from "@/components/BarcodeScannerModal";

const PAGE_SIZE = 20;

export default function Transaksi() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const operate = canOperate(user);

  const [jenis, setJenis] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [trxModal, setTrxModal] = useState({ open: false, jenis: "MASUK", barang: null });
  const [scanOpen, setScanOpen] = useState(false);

  const queryParams = {
    jenis,
    startDate,
    endDate,
    search: search.trim(),
    limit: PAGE_SIZE,
    offset: (page - 1) * PAGE_SIZE,
  };

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["transaksi", queryParams],
    queryFn: async () => (await api.get("/transaksi", { params: queryParams })).data,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    gcTime: 5 * 60_000,
  });

  const items = data?.items || [];
  const total = data?.total || 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const handleSaved = (resData) => {
    if (resData?.transaksi) {
      qc.setQueryData(["transaksi", queryParams], (old) => {
        if (!old) return old;
        return {
          ...old,
          total: (old.total || 0) + 1,
          items: [resData.transaksi, ...(old.items || [])].slice(0, PAGE_SIZE),
        };
      });
    }
    qc.invalidateQueries({ queryKey: ["transaksi"] });
    qc.invalidateQueries({ queryKey: ["barang"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
    qc.invalidateQueries({ queryKey: ["barang-all-select"] });
  };

  const handleScanForTrx = async (code) => {
    try {
      const { data: barang } = await api.get("/barang/barcode/" + encodeURIComponent(code));
      setTrxModal({ open: true, jenis: "MASUK", barang });
    } catch (err) {
      toast.error(errMsg(err));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-bold text-slate-900 sm:text-2xl">Riwayat Transaksi Gudang</h1>
          <p className="text-xs text-slate-500 sm:text-sm">
            Total {fmtNum(total)} mutasi barang masuk &amp; keluar tercatat
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ExportButtonGroup scope="transaksi" params={{ startDate, endDate }} />
          {operate && (
            <>
              <button
                type="button"
                onClick={() => setScanOpen(true)}
                className="ui-btn-secondary h-10 px-3 text-xs sm:text-sm"
              >
                <QrCode className="h-4 w-4" />
                <span>Scan</span>
              </button>
              <button
                type="button"
                onClick={() => setTrxModal({ open: true, jenis: "MASUK", barang: null })}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700 sm:text-sm"
              >
                <ArrowDownLeft className="h-4 w-4" />
                <span>Barang Masuk</span>
              </button>
              <button
                type="button"
                onClick={() => setTrxModal({ open: true, jenis: "KELUAR", barang: null })}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-xs font-semibold text-white hover:bg-rose-700 sm:text-sm"
              >
                <ArrowUpRight className="h-4 w-4" />
                <span>Barang Keluar</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="ui-card p-3.5 sm:p-4">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              className="ui-input h-9 pl-9 text-xs sm:text-sm"
              placeholder="Cari no transaksi, barang, supplier..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <select
            className="ui-input h-9 text-xs sm:text-sm"
            value={jenis}
            onChange={(e) => {
              setJenis(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">Semua Jenis Mutasi</option>
            <option value="MASUK">Barang Masuk</option>
            <option value="KELUAR">Barang Keluar</option>
          </select>

          <input
            type="date"
            className="ui-input h-9 text-xs sm:text-sm"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              setPage(1);
            }}
          />

          <input
            type="date"
            className="ui-input h-9 text-xs sm:text-sm"
            value={endDate}
            onChange={(e) => {
              setEndDate(e.target.value);
              setPage(1);
            }}
          />
        </div>
      </div>

      {/* Table */}
      <div className="ui-card overflow-hidden">
        {isLoading ? (
          <div className="flex h-48 items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-slate-700" />
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center">
            <ArrowLeftRight className="h-8 w-8 text-slate-300" />
            <div className="text-sm font-semibold text-slate-700">Belum ada transaksi ditemukan</div>
            <p className="text-xs text-slate-500">
              {operate ? "Catat barang masuk atau keluar pertama Anda lewat tombol di atas." : "Sesuaikan filter pencarian."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3.5 py-3">No. Transaksi &amp; Tanggal</th>
                  <th className="px-3 py-3">Barang</th>
                  <th className="px-3 py-3">Jenis</th>
                  <th className="px-3 py-3 text-right">Jumlah</th>
                  <th className="px-3 py-3 text-right">Mutasi Saldo</th>
                  <th className="px-3.5 py-3">Pihak / Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/80">
                    <td className="px-3.5 py-3 align-top">
                      <div className="font-mono font-semibold text-slate-900">{t.nomorTransaksi}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500">{fmtDate(t.tanggal)}</div>
                    </td>
                    <td className="px-3 py-3 align-top">
                      <div className="font-semibold text-slate-900">{t.namaBarang}</div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-500">{t.kodeBarang}</div>
                    </td>
                    <td className="px-3 py-3 align-top">
                      <span
                        className={
                          "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold " +
                          (t.jenis === "MASUK"
                            ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                            : "bg-rose-50 text-rose-700 ring-1 ring-rose-200")
                        }
                      >
                        {t.jenis === "MASUK" ? (
                          <ArrowDownLeft className="h-3 w-3" />
                        ) : (
                          <ArrowUpRight className="h-3 w-3" />
                        )}
                        {t.jenis}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right align-top font-mono font-bold">
                      <span className={t.jenis === "MASUK" ? "text-emerald-700" : "text-rose-700"}>
                        {t.jenis === "MASUK" ? "+" : "-"}
                        {fmtNum(t.jumlah)} {t.satuan}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right align-top font-mono text-xs text-slate-600">
                      {fmtNum(t.stokSebelum)} &rarr; <strong>{fmtNum(t.stokSesudah)}</strong>
                    </td>
                    <td className="px-3.5 py-3 align-top">
                      <div className="text-slate-800">{t.pihakTerkait || "-"}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {[t.referensi, t.catatan, t.dibuatOleh ? "Oleh: " + t.dibuatOleh : ""]
                          .filter(Boolean)
                          .join(" · ") || "-"}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/60 px-4 py-3 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <span>
              Halaman <strong>{page}</strong> dari <strong>{totalPages}</strong> ({fmtNum(total)} transaksi)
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

      <TransaksiFormModal
        open={trxModal.open}
        onClose={() => setTrxModal({ open: false, jenis: "MASUK", barang: null })}
        initialJenis={trxModal.jenis}
        initialBarang={trxModal.barang}
        onSaved={handleSaved}
      />

      <BarcodeScannerModal open={scanOpen} onClose={() => setScanOpen(false)} onDetected={handleScanForTrx} />
    </div>
  );
}
