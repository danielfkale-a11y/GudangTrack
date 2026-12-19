import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, Download, FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { downloadReport, errMsg } from "@/lib/apiClient";

export default function ExportButtonGroup({ scope = "dashboard", params = {}, label = "Ekspor" }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState("");
  const boxRef = useRef(null);

  useEffect(() => {
    const onDoc = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const handleExport = async (type) => {
    setOpen(false);
    setBusy(type);
    try {
      const path = type === "excel" ? "/export/excel" : "/export/pdf";
      await downloadReport(path, { scope, ...params });
      toast.success("Laporan " + (type === "excel" ? "Excel" : "PDF") + " berhasil diunduh");
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="relative inline-block" ref={boxRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        disabled={!!busy}
        className="ui-btn-secondary h-10 px-3.5 text-xs sm:text-sm"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
        <span>{label}</span>
        <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
      </button>

      {open && (
        <div className="absolute right-0 top-11 z-40 w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
          <button
            type="button"
            onClick={() => handleExport("excel")}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 sm:text-sm"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            Unduh Excel (.xlsx)
          </button>
          <button
            type="button"
            onClick={() => handleExport("pdf")}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 sm:text-sm"
          >
            <FileText className="h-4 w-4 text-rose-600" />
            Unduh PDF (.pdf)
          </button>
        </div>
      )}
    </div>
  );
}
