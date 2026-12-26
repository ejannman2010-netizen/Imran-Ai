import React, { useEffect, useRef, useState } from 'react';
import { Camera, X } from 'lucide-react';

interface Props {
  open: boolean;
  onClose: () => void;
  onCapture: (dataUrl: string, name: string) => void;
}

export const CameraModal: React.FC<Props> = ({ open, onClose, onCapture }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      return;
    }
    let active = true;
    setError(null);
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'environment' } })
      .then((stream) => {
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
      })
      .catch((err) => {
        setError(
          err instanceof Error
            ? `Kamera tidak dapat diakses: ${err.message}`
            : 'Sila benarkan akses kamera pada pelayar anda.'
        );
      });
    return () => {
      active = false;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [open]);

  if (!open) return null;

  const takePhoto = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    onCapture(dataUrl, `kamera_${Date.now()}.jpg`);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-violet-500/25 bg-[#0f0c18]">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
          <span className="text-sm font-semibold text-white">Ambil Gambar dengan Kamera</span>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="relative bg-black">
          {error ? (
            <div className="flex h-64 items-center justify-center p-6 text-center text-sm text-rose-300">
              {error}
            </div>
          ) : (
            <video ref={videoRef} autoPlay playsInline className="h-72 w-full object-cover sm:h-80" />
          )}
        </div>
        <div className="flex items-center justify-center gap-3 p-4">
          <button
            type="button"
            disabled={Boolean(error)}
            onClick={takePhoto}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-violet-600 px-6 text-sm font-medium text-white hover:bg-violet-500 disabled:opacity-40"
          >
            <Camera className="h-4 w-4" />
            Ambil Foto
          </button>
        </div>
      </div>
    </div>
  );
};
