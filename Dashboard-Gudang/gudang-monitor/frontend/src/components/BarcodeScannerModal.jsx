import React, { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { Camera, ImageUp, Keyboard, Loader2, ScanLine, VideoOff } from "lucide-react";
import { Modal } from "@/components/ui/Modal";

const REGION_ID = "gudangtrack-qr-reader";

export default function BarcodeScannerModal({ open, onClose, onDetected }) {
  const qrRef = useRef(null);
  const fileRef = useRef(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [camError, setCamError] = useState("");
  const [manualCode, setManualCode] = useState("");

  const stopCamera = async () => {
    if (qrRef.current) {
      try {
        if (qrRef.current.isScanning) {
          await qrRef.current.stop();
        }
        qrRef.current.clear();
      } catch {
        // Abaikan error saat cleanup
      }
      qrRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!open) {
      stopCamera();
      setCamError("");
      setManualCode("");
    }
    return () => {
      stopCamera();
    };
  }, [open]);

  const startCamera = async () => {
    setCamError("");
    setStarting(true);
    try {
      await stopCamera();
      const instance = new Html5Qrcode(REGION_ID);
      qrRef.current = instance;
      await instance.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 240, height: 160 } },
        async (decodedText) => {
          await stopCamera();
          onDetected(decodedText.trim());
          onClose();
        },
        () => {
          // Frame scan gagal adalah kondisi normal saat membidik barcode
        }
      );
      setCameraActive(true);
    } catch {
      setCamError(
        "Kamera tidak dapat diakses. Pastikan akses via HTTPS dan izin kamera aktif, atau gunakan foto / input manual di bawah."
      );
      await stopCamera();
    } finally {
      setStarting(false);
    }
  };

  const handleFileScan = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setCamError("");
    setStarting(true);
    try {
      await stopCamera();
      const instance = new Html5Qrcode(REGION_ID);
      qrRef.current = instance;
      const result = await instance.scanFile(file, true);
      await stopCamera();
      onDetected(String(result).trim());
      onClose();
    } catch {
      setCamError("Barcode/QR tidak terbaca pada gambar. Coba foto ulang lebih jelas atau ketik kode secara manual.");
    } finally {
      setStarting(false);
    }
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    const clean = manualCode.trim();
    if (!clean) return;
    stopCamera();
    onDetected(clean);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Scan Barcode / QR Barang"
      subtitle="Gunakan kamera HP, foto label barcode, atau ketik kode barang secara manual"
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950/95">
          <div id={REGION_ID} className="min-h-[200px] w-full" />
          {!cameraActive && (
            <div className="flex flex-col items-center justify-center gap-2 px-4 py-6 text-center text-slate-300">
              <ScanLine className="h-8 w-8 text-emerald-400" />
              <p className="text-xs text-slate-400">Kamera belum aktif. Klik tombol di bawah untuk mulai memindai.</p>
            </div>
          )}
        </div>

        {camError && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
            <VideoOff className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{camError}</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          {!cameraActive ? (
            <button type="button" onClick={startCamera} disabled={starting} className="ui-btn-primary">
              {starting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
              Buka Kamera
            </button>
          ) : (
            <button type="button" onClick={stopCamera} className="ui-btn-secondary">
              Matikan Kamera
            </button>
          )}
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={starting}
            className="ui-btn-secondary"
          >
            <ImageUp className="h-4 w-4" />
            Foto / Upload
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={handleFileScan}
          />
        </div>

        <form onSubmit={handleManualSubmit} className="border-t border-slate-100 pt-3">
          <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            <Keyboard className="h-3.5 w-3.5" />
            Input Kode / Barcode Manual
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              className="ui-input font-mono"
              placeholder="Contoh: 8992761139018 atau BRG-202612-001"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
            />
            <button type="submit" className="ui-btn-primary shrink-0">
              Pakai
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
