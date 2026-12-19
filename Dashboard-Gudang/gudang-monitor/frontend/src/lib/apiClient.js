import axios from "axios";

const BASE = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
export const API_BASE = BASE + "/api";
export const TOKEN_KEY = "gudangtrack_token";

export const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = "Bearer " + token;
  }
  return config;
});

export function errMsg(err) {
  const detail = err?.response?.data?.detail;
  if (detail == null) return err?.message || "Terjadi kesalahan. Silakan coba lagi.";
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((e) => (e && typeof e.msg === "string" ? e.msg.replace(/^Value error,\s*/, "") : JSON.stringify(e)))
      .join(" ");
  }
  return String(detail);
}

export async function downloadReport(path, params = {}, fallbackName = "laporan_gudang") {
  const res = await api.get(path, { params, responseType: "blob" });
  const cd = res.headers?.["content-disposition"] || "";
  const match = cd.match(/filename="?([^";]+)"?/i);
  const filename = match ? match[1] : fallbackName;
  const url = URL.createObjectURL(res.data);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return filename;
}
