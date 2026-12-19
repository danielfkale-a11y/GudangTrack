const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

export const ROLE_LABEL = {
  admin: "Admin",
  staf: "Staf Gudang",
  pimpinan: "Pimpinan",
};

export const ROLE_DESC = {
  admin: "Akses penuh, hapus data & kelola user",
  staf: "Input barang masuk, keluar & master barang",
  pimpinan: "Pantau dashboard, stok & unduh laporan",
};

export function isAdmin(user) {
  return user?.peran === "admin";
}

export function canOperate(user) {
  return user?.peran === "admin" || user?.peran === "staf";
}

export function fmtNum(val) {
  if (val == null || Number.isNaN(Number(val))) return "-";
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(Number(val));
}

export function fmtDate(isoDate) {
  if (!isoDate) return "-";
  const clean = String(isoDate).slice(0, 10);
  const parts = clean.split("-");
  if (parts.length !== 3) return clean;
  const idx = Number(parts[1]) - 1;
  const mon = MONTHS[idx] || parts[1];
  return Number(parts[2]) + " " + mon + " " + parts[0];
}

export function statusBadgeClass(status) {
  if (status === "Aman") {
    return "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200";
  }
  if (status === "Menipis") {
    return "bg-amber-50 text-amber-700 ring-1 ring-amber-200";
  }
  return "bg-rose-50 text-rose-700 ring-1 ring-rose-200";
}
