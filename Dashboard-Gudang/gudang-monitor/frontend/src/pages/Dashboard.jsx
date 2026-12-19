import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Boxes,
  CheckCircle2,
  ClipboardList,
  Loader2,
  Package,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "@/lib/apiClient";
import { useAuth } from "@/context/AuthContext";
import { canOperate, fmtDate, fmtNum, statusBadgeClass } from "@/lib/format";
import ExportButtonGroup from "@/components/ExportButtonGroup";
import TransaksiFormModal from "@/components/TransaksiFormModal";

export default function Dashboard() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const operate = canOperate(user);

  const [filters, setFilters] = useState({
    startDate: "",
    endDate: "",
    kategori: "all",
    lokasiRak: "all",
  });
  const [trxModal, setTrxModal] = useState({ open: false, jenis: "MASUK", barang: null });

  const cleanParams = {
    ...(filters.startDate ? { startDate: filters.startDate } : {}),
    ...(filters.endDate ? { endDate: filters.endDate } : {}),
    ...(filters.kategori !== "all" ? { kategori: filters.kategori } : {}),
    ...(filters.lokasiRak !== "all" ? { lokasiRak: filters.lokasiRak } : {}),
  };

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["dashboard", cleanParams],
    queryFn: async () => (await api.get("/dashboard", { params: cleanParams })).data,
    staleTime: 60_000,
    gcTime: 5 * 60_000,
  });

  const kpi = data?.kpi || {};
  const trend = data?.trend || [];
  const byCategory = data?.byCategory || [];
  const lowStock = data?.lowStock || [];
  const recent = data?.recentTransactions || [];
  const categories = data?.filters?.categories || [];
  const locations = data?.filters?.locations || [];

  const handleSavedMutasi = () => {
    qc.invalidateQueries({ queryKey: ["dashboard"] });
    qc.invalidateQueries({ queryKey: ["barang"] });
    qc.invalidateQueries({ queryKey: ["transaksi"] });
    qc.invalidateQueries({ queryKey: ["barang-all-select"] });
  };

  const resetFilters = () => {
    setFilters({ startDate: "", endDate: "", kategori: "all", lokasiRak: "all" });
  };

  return (
    <div className="space-y-5">
      {/* Header & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-bold text-slate-900 sm:text-2xl">Dashboard Gudang</h1>
          <p className="text-xs text-slate-500 sm:text-sm">
            Pantau stok real-time, pergerakan masuk/keluar, dan barang yang perlu restock
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="ui-btn-secondary h-10 px-3 text-xs sm:text-sm"
          >
            <RefreshCw className={"h-4 w-4 " + (isFetching ? "animate-spin" : "")} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <ExportButtonGroup scope="dashboard" params={cleanParams} />
          {operate && (
            <>
              <button
                type="button"
                onClick={() => setTrxModal({ open: true, jenis: "MASUK", barang: null })}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 sm:text-sm"
              >
                <ArrowDownLeft className="h-4 w-4" />
                <span>Masuk</span>
              </button>
              <button
                type="button"
                onClick={() => setTrxModal({ open: true, jenis: "KELUAR", barang: null })}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-rose-700 sm:text-sm"
              >
                <ArrowUpRight className="h-4 w-4" />
                <span>Keluar</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="ui-card p-3.5 sm:p-4">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          <label className="block">
            <span className="mb-1 block text-[11px] font-semibold text-slate-500">Dari Tanggal</span>
            <input
              type="date"
              className="ui-input h-9 text-xs"
              value={filters.startDate}
              onChange={(e) => setFilters((f) => ({ ...f, startDate: e.target.value }))}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] font-semibold text-slate-500">Sampai Tanggal</span>
            <input
              type="date"
              className="ui-input h-9 text-xs"
              value={filters.endDate}
              onChange={(e) => setFilters((f) => ({ ...f, endDate: e.target.value }))}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] font-semibold text-slate-500">Kategori</span>
            <select
              className="ui-input h-9 text-xs"
              value={filters.kategori}
              onChange={(e) => setFilters((f) => ({ ...f, kategori: e.target.value }))}
            >
              <option value="all">Semua Kategori</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] font-semibold text-slate-500">Lokasi Rak</span>
            <select
              className="ui-input h-9 text-xs"
              value={filters.lokasiRak}
              onChange={(e) => setFilters((f) => ({ ...f, lokasiRak: e.target.value }))}
            >
              <option value="all">Semua Rak</option>
              {locations.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <div className="col-span-2 flex items-end sm:col-span-1">
            <button type="button" onClick={resetFilters} className="ui-btn-secondary h-9 w-full text-xs">
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Filter
            </button>
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="ui-card flex h-56 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-slate-700" />
        </div>
      ) : (
        <>
          {/* KPI Grid: 2 cols mobile, 3 cols desktop (Anti-Vertical Stack) */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <div className="ui-card-interactive p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Total Jenis Barang</span>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                  <Package className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-2 font-heading text-2xl font-bold text-slate-900 sm:text-3xl">
                {fmtNum(kpi.totalJenisBarang || 0)}
              </div>
              <div className="mt-1 flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{fmtNum(kpi.stokAman || 0)} item stok aman</span>
              </div>
            </div>

            <div className="ui-card-interactive p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Total Unit Stok</span>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                  <Boxes className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-2 font-heading text-2xl font-bold text-slate-900 sm:text-3xl">
                {fmtNum(kpi.totalUnitStok || 0)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">Akumulasi saldo unit tersedia</div>
            </div>

            <div className="ui-card-interactive p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Perlu Restock</span>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                  <AlertTriangle className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-2 font-heading text-2xl font-bold text-amber-700 sm:text-3xl">
                {fmtNum(kpi.perluPerhatian || 0)}
              </div>
              <div className="mt-1 text-[11px] text-slate-600">
                {fmtNum(kpi.stokMenipis || 0)} menipis · {fmtNum(kpi.stokHabis || 0)} habis
              </div>
            </div>

            <div className="ui-card-interactive p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Barang Masuk</span>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                  <ArrowDownLeft className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-2 font-heading text-2xl font-bold text-emerald-700 sm:text-3xl">
                +{fmtNum(kpi.totalMasuk || 0)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">Total unit masuk (sesuai filter)</div>
            </div>

            <div className="ui-card-interactive p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Barang Keluar</span>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
                  <ArrowUpRight className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-2 font-heading text-2xl font-bold text-rose-700 sm:text-3xl">
                -{fmtNum(kpi.totalKeluar || 0)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">Total unit keluar (sesuai filter)</div>
            </div>

            <div className="ui-card-interactive p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Total Transaksi</span>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                  <ClipboardList className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-2 font-heading text-2xl font-bold text-slate-900 sm:text-3xl">
                {fmtNum(kpi.jumlahTransaksi || 0)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">Riwayat mutasi tercatat</div>
            </div>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="ui-card p-4 sm:p-5 lg:col-span-2">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h2 className="font-heading text-base font-bold text-slate-900">Tren Pergerakan Stok</h2>
                  <p className="text-xs text-slate-500">Perbandingan volume barang masuk vs keluar</p>
                </div>
                <div className="flex items-center gap-3 text-xs font-medium text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" /> Masuk
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-rose-600" /> Keluar
                  </span>
                </div>
              </div>
              {trend.length === 0 ? (
                <div className="flex h-60 items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">
                  Belum ada data mutasi untuk grafik
                </div>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={trend} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748b" }} />
                      <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
                      <Tooltip
                        contentStyle={{
                          borderRadius: "12px",
                          border: "1px solid #e2e8f0",
                          fontSize: "12px",
                        }}
                      />
                      <Bar dataKey="masuk" name="Masuk" fill="#059669" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="keluar" name="Keluar" fill="#dc2626" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="ui-card p-4 sm:p-5">
              <h2 className="font-heading text-base font-bold text-slate-900">Stok per Kategori</h2>
              <p className="mb-3 text-xs text-slate-500">Distribusi unit tersedia di gudang</p>
              {byCategory.length === 0 ? (
                <div className="flex h-52 items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">
                  Belum ada data barang
                </div>
              ) : (
                <div className="space-y-2.5">
                  {byCategory.map((cat) => (
                    <div key={cat.kategori} className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                        <span>{cat.kategori}</span>
                        <span className="font-mono">{fmtNum(cat.totalStok)} unit</span>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                        <span>{cat.jumlahBarang} jenis barang</span>
                        {cat.menipis > 0 && (
                          <span className="font-semibold text-amber-700">{cat.menipis} perlu restock</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Low Stock & Recent Transactions */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Low Stock Alert Panel */}
            <div className="ui-card p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-heading text-base font-bold text-slate-900">Peringatan Stok Menipis &amp; Habis</h2>
                  <p className="text-xs text-slate-500">Barang dengan stok &le; batas minimum</p>
                </div>
                <Link to="/stok" className="text-xs font-semibold text-slate-700 hover:underline">
                  Lihat semua
                </Link>
              </div>

              {lowStock.length === 0 ? (
                <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-4 text-xs font-medium text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  Semua stok barang berada di atas batas minimum.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        <th className="py-2 pr-2">Barang</th>
                        <th className="px-2 py-2 text-right">Stok / Min</th>
                        <th className="px-2 py-2">Status</th>
                        {operate && <th className="py-2 pl-2 text-right">Aksi</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {lowStock.slice(0, 8).map((b) => (
                        <tr key={b.id} className="hover:bg-slate-50/80">
                          <td className="py-2.5 pr-2 align-top">
                            <div className="font-semibold text-slate-900">{b.namaBarang}</div>
                            <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                              {b.kodeBarang} · Rak {b.lokasiRak || "-"}
                            </div>
                          </td>
                          <td className="px-2 py-2.5 text-right align-top font-mono">
                            <div className="font-bold text-slate-900">
                              {fmtNum(b.stokSaatIni)} {b.satuan}
                            </div>
                            <div className="text-[11px] text-slate-500">Min {fmtNum(b.stokMinimum)}</div>
                          </td>
                          <td className="px-2 py-2.5 align-top">
                            <span
                              className={
                                "inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold " +
                                statusBadgeClass(b.statusStok)
                              }
                            >
                              {b.statusStok}
                            </span>
                          </td>
                          {operate && (
                            <td className="py-2.5 pl-2 text-right align-top">
                              <button
                                type="button"
                                onClick={() => setTrxModal({ open: true, jenis: "MASUK", barang: b })}
                                className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                              >
                                Restock
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Recent Activity */}
            <div className="ui-card p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-heading text-base font-bold text-slate-900">Mutasi Terbaru</h2>
                  <p className="text-xs text-slate-500">10 transaksi masuk &amp; keluar terakhir</p>
                </div>
                <Link to="/transaksi" className="text-xs font-semibold text-slate-700 hover:underline">
                  Lihat semua
                </Link>
              </div>

              {recent.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-xs text-slate-400">
                  Belum ada riwayat transaksi gudang.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        <th className="py-2 pr-2">Transaksi &amp; Barang</th>
                        <th className="px-2 py-2 text-right">Jumlah</th>
                        <th className="py-2 pl-2 text-right">Saldo</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {recent.map((t) => (
                        <tr key={t.id} className="hover:bg-slate-50/80">
                          <td className="py-2.5 pr-2 align-top">
                            <div className="font-semibold text-slate-900">{t.namaBarang}</div>
                            <div className="mt-0.5 text-[11px] text-slate-500">
                              <span className="font-mono">{t.nomorTransaksi}</span> · {fmtDate(t.tanggal)}
                            </div>
                          </td>
                          <td className="px-2 py-2.5 text-right align-top font-mono font-bold">
                            <span className={t.jenis === "MASUK" ? "text-emerald-700" : "text-rose-700"}>
                              {t.jenis === "MASUK" ? "+" : "-"}
                              {fmtNum(t.jumlah)} {t.satuan}
                            </span>
                          </td>
                          <td className="py-2.5 pl-2 text-right align-top font-mono text-xs text-slate-600">
                            {fmtNum(t.stokSesudah)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      <TransaksiFormModal
        open={trxModal.open}
        onClose={() => setTrxModal({ open: false, jenis: "MASUK", barang: null })}
        initialJenis={trxModal.jenis}
        initialBarang={trxModal.barang}
        onSaved={handleSavedMutasi}
      />
    </div>
  );
}
