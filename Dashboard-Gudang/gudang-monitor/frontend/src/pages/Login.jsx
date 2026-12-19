import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, EyeOff, Loader2, Lock, Mail, ShieldCheck, Warehouse } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { errMsg } from "@/lib/apiClient";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const user = await login(email, password);
      toast.success("Selamat datang, " + (user.nama || user.email));
      navigate("/");
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-slate-50 lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between bg-slate-900 p-12 text-white lg:flex">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500 text-slate-950">
            <Warehouse className="h-6 w-6" />
          </div>
          <div>
            <div className="font-heading text-xl font-bold tracking-tight">GudangTrack</div>
            <div className="text-xs text-slate-400">Warehouse Monitoring System</div>
          </div>
        </div>

        <div className="max-w-md space-y-6">
          <h2 className="font-heading text-4xl font-bold leading-tight tracking-tight">
            Pantau stok gudang, mutasi barang, dan peringatan restock dalam satu layar.
          </h2>
          <p className="text-sm leading-relaxed text-slate-300">
            Dilengkapi pencatatan transaksi atomik anti-stok minus, scan barcode/QR lewat kamera HP, serta ekspor
            laporan Excel dan PDF instan.
          </p>
          <div className="grid grid-cols-3 gap-3 pt-2">
            {[
              { label: "Stok Real-Time", sub: "Transaksi Atomik" },
              { label: "Scan Barcode", sub: "Kamera HP & PC" },
              { label: "Laporan Instan", sub: "Excel & PDF" },
            ].map((item) => (
              <div key={item.label} className="rounded-xl border border-slate-800 bg-slate-800/50 p-3.5">
                <div className="text-xs font-bold text-emerald-400">{item.label}</div>
                <div className="mt-1 text-[11px] text-slate-300">{item.sub}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          <span>Akses berbasis peran: Admin, Staf Gudang, dan Pimpinan</span>
        </div>
      </div>

      <div className="flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-emerald-400">
              <Warehouse className="h-5 w-5" />
            </div>
            <div>
              <div className="font-heading text-lg font-bold text-slate-900">GudangTrack</div>
              <div className="text-xs text-slate-500">Monitoring Gudang</div>
            </div>
          </div>

          <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Masuk ke Sistem</h1>
          <p className="mt-1.5 text-sm text-slate-500">Gunakan akun email dan password yang diberikan admin.</p>

          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-slate-700">Email</span>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@perusahaan.com"
                  className="ui-input h-11 pl-10"
                />
              </div>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-slate-700">Password</span>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type={showPw ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password"
                  className="ui-input h-11 pl-10 pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  aria-label="Tampilkan atau sembunyikan password"
                >
                  {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </label>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            <button type="submit" disabled={loading} className="ui-btn-primary h-11 w-full">
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              Masuk ke Dashboard
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
