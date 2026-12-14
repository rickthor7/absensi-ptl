'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Sparkles,
  Upload,
  X,
  AlertCircle,
} from 'lucide-react';
import { ActivePiketTask } from '@/lib/piket';
import { useStore } from '@/lib/store';

interface PiketPhotoModalProps {
  task: ActivePiketTask;
  onClose: () => void;
  onSubmitted?: () => void;
}

/**
 * Kompresi gambar ke JPEG maksimal lebar 1024px agar upload cepat & hemat storage
 */
function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxWidth = 1024;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.onerror = reject;
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function PiketPhotoModal({ task, onClose, onSubmitted }: PiketPhotoModalProps) {
  const { submitPiketReport } = useStore();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
  };

  const startRearCamera = async () => {
    stopCamera();
    setCameraError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Browser tidak mendukung kamera langsung. Gunakan tombol "Buka Kamera HP" di bawah.');
      return;
    }

    try {
      // Prioritaskan kamera belakang (environment) untuk bukti kebersihan
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { exact: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });
      } catch {
        // Fallback jika perangkat tidak punya kamera belakang khusus (misal laptop)
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });
      }

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setCameraReady(true);
      }
    } catch {
      setCameraError(
        'Kamera tidak dapat diakses langsung. Izinkan akses kamera atau klik tombol "Buka Kamera HP" di bawah.'
      );
    }
  };

  useEffect(() => {
    if (!capturedPhoto) {
      startRearCamera();
    }
    return () => {
      stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [capturedPhoto]);

  const handleCapture = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const vw = video.videoWidth || 1024;
    const vh = video.videoHeight || 768;
    const maxW = 1024;
    const scale = vw > maxW ? maxW / vw : 1;

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(vw * scale);
    canvas.height = Math.round(vh * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
    stopCamera();
    setCapturedPhoto(dataUrl);
  };

  const handleFileCapture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      stopCamera();
      setCapturedPhoto(compressed);
      setCameraError(null);
    } catch {
      setCameraError('Gagal memproses foto. Silakan coba lagi.');
    }
  };

  const handleRetake = () => {
    setCapturedPhoto(null);
    setSubmitError(null);
  };

  const handleSubmit = async () => {
    if (!capturedPhoto) {
      setSubmitError('Harap ambil foto bukti piket terlebih dahulu.');
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const res = await submitPiketReport({
        taskKey: task.taskKey,
        dateStr: task.dateStr,
        category: task.category,
        bagian: task.bagian,
        photoDataUrl: capturedPhoto,
        note,
      });

      if (res.success) {
        stopCamera();
        if (onSubmitted) onSubmitted();
        onClose();
      } else {
        setSubmitError(res.message);
      }
    } catch {
      setSubmitError('Gagal mengirim foto bukti piket. Silakan coba lagi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white dark:bg-[#0E1713] rounded-3xl border border-stone-200 dark:border-stone-800 shadow-2xl w-full max-w-md overflow-hidden my-auto">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#06241B] to-[#0D7B5F] text-white p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 text-[#E0B45C] flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold truncate">Bukti Foto Piket Kebersihan</h3>
              <p className="text-[11px] text-emerald-200/90 truncate">
                {task.bagian} • {task.dateStr}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Tutup"
            className="p-1.5 rounded-xl bg-white/15 hover:bg-rose-500 text-white transition cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4">
          <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
            Arahkan <strong>kamera belakang</strong> ke area <strong>{task.bagian}</strong> yang
            telah selesai dibersihkan, lalu kirim sebagai bukti untuk dipantau Musyrif.
          </p>

          {/* Viewport Kamera Belakang / Preview Foto */}
          <div className="relative rounded-2xl overflow-hidden bg-stone-950 border border-stone-200 dark:border-stone-800 aspect-[4/3] flex items-center justify-center">
            {capturedPhoto ? (
              <img
                src={capturedPhoto}
                alt={`Bukti piket ${task.bagian}`}
                className="w-full h-full object-cover"
              />
            ) : cameraError ? (
              <div className="p-5 text-center space-y-3">
                <AlertCircle className="w-8 h-8 text-amber-400 mx-auto" />
                <p className="text-xs text-stone-300 leading-relaxed">{cameraError}</p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 rounded-xl bg-[#0D7B5F] hover:bg-[#0A664E] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>Buka Kamera HP</span>
                </button>
              </div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                {!cameraReady && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-stone-950/80 text-white gap-2">
                    <Loader2 className="w-6 h-6 animate-spin text-[#E0B45C]" />
                    <span className="text-xs font-semibold">Menyalakan kamera belakang...</span>
                  </div>
                )}
                <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-black/60 text-white text-[10px] font-bold flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Kamera Belakang</span>
                </div>
              </>
            )}
          </div>

          {/* Input Kamera Native (capture="environment" = kamera belakang HP) */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileCapture}
            className="hidden"
          />

          {/* Tombol Aksi Kamera */}
          {!capturedPhoto ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!cameraReady}
                onClick={handleCapture}
                className="py-3 px-4 rounded-2xl bg-[#0D7B5F] hover:bg-[#0A664E] disabled:opacity-50 text-white text-xs font-extrabold shadow-xs transition flex items-center justify-center gap-2 cursor-pointer active:scale-95"
              >
                <Camera className="w-4 h-4 text-emerald-200" />
                <span>Ambil Foto Bukti</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="py-3 px-4 rounded-2xl bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 text-xs font-bold border border-stone-200 dark:border-stone-700 transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Kamera HP / Galeri</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Catatan Opsional */}
              <div>
                <label className="block text-[11px] font-bold text-stone-600 dark:text-stone-400 mb-1">
                  Catatan Singkat (Opsional):
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Contoh: Sudah disapu, dipel, dan sampah dibuang"
                  className="w-full text-xs px-3 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 outline-none focus:ring-2 focus:ring-[#0D7B5F]"
                />
              </div>

              {submitError && (
                <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                  {submitError}
                </p>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleRetake}
                  className="px-4 py-3 rounded-2xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-200 text-xs font-bold hover:bg-stone-100 transition flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Foto Ulang</span>
                </button>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleSubmit}
                  className="flex-1 py-3 px-4 rounded-2xl bg-[#0D7B5F] hover:bg-[#0A664E] disabled:opacity-60 text-white text-xs font-extrabold shadow-sm transition flex items-center justify-center gap-2 cursor-pointer active:scale-95"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Mengirim Bukti...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-200" />
                      <span>Kirim Bukti Piket</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
