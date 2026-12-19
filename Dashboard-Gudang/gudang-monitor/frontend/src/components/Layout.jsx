import React, { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useIsFetching, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  MoreHorizontal,
  Package,
  RefreshCw,
  Users,
  Warehouse,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { isAdmin, ROLE_LABEL } from "@/lib/format";

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const isFetching = useIsFetching();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    const onDocClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const handleRefreshAll = async () => {
    setMenuOpen(false);
    await qc.invalidateQueries();
    toast.success("Data disinkronkan ulang");
  };

  const handleLogout = async () => {
    setMenuOpen(false);
    await logout();
    navigate("/login");
  };

  const navClass = ({ isActive }) =>
    "inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold transition-all duration-200 " +
    (isActive
      ? "bg-slate-900 text-white shadow-sm"
      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900");

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-emerald-400">
              <Warehouse className="h-5 w-5" />
            </div>
            <div className="hidden sm:block">
              <div className="font-heading text-base font-bold leading-tight text-slate-900">GudangTrack</div>
              <div className="text-[11px] font-medium text-slate-500">Monitoring Stok &amp; Mutasi</div>
            </div>
          </div>

          <nav className="flex items-center gap-1 sm:gap-1.5" aria-label="Navigasi utama">
            <NavLink to="/" end className={navClass}>
              <LayoutDashboard className="h-4 w-4 shrink-0" />
              <span>Dashboard</span>
            </NavLink>
            <NavLink to="/stok" className={navClass}>
              <Package className="h-4 w-4 shrink-0" />
              <span>Stok</span>
            </NavLink>
            <NavLink to="/transaksi" className={navClass}>
              <ArrowLeftRight className="h-4 w-4 shrink-0" />
              <span>Transaksi</span>
            </NavLink>
          </nav>

          <div className="relative flex items-center gap-1.5" ref={menuRef}>
            <button
              type="button"
              onClick={handleRefreshAll}
              title="Refresh Data"
              className="hidden h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 sm:inline-flex"
            >
              <RefreshCw className={"h-4 w-4 " + (isFetching ? "animate-spin text-emerald-600" : "")} />
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 sm:px-3"
              aria-expanded={menuOpen}
            >
              <MoreHorizontal className="h-4 w-4 sm:hidden" />
              <span className="hidden sm:inline">Lainnya</span>
              <ChevronDown className="hidden h-3.5 w-3.5 text-slate-400 sm:inline" />
            </button>

            {menuOpen && (
              <div className="absolute right-0 top-11 z-40 w-60 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
                <div className="mb-1 border-b border-slate-100 px-3 py-2">
                  <div className="text-sm font-semibold text-slate-900">{user?.nama || user?.email}</div>
                  <div className="mt-0.5 flex items-center justify-between text-xs text-slate-500">
                    <span>{user?.email}</span>
                  </div>
                  <span className="mt-1.5 inline-block rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                    {ROLE_LABEL[user?.peran] || user?.peran}
                  </span>
                </div>

                {isAdmin(user) && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      navigate("/users");
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100"
                  >
                    <Users className="h-4 w-4 text-slate-500" />
                    Kelola Pengguna
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleRefreshAll}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100"
                >
                  <RefreshCw className="h-4 w-4 text-slate-500" />
                  Refresh Data
                </button>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="mt-1 flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-semibold text-rose-600 transition-colors hover:bg-rose-50"
                >
                  <LogOut className="h-4 w-4" />
                  Keluar
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-3 py-5 sm:px-6 sm:py-6">
        <Outlet />
      </main>
    </div>
  );
}
