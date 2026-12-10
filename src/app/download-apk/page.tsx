"use client";

import { useEffect, useState } from "react";
import { Download, Smartphone, ShieldCheck, CheckCircle2, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { API_URL } from "@/lib/api";
import { formatDate } from "@/lib/format";

interface ReleaseInfo {
  id: number;
  version_name: string;
  version_code: number;
  file_name: string;
  file_size: number;
  release_notes: string;
  download_url: string;
  created_at: string;
}

export default function PublicDownloadAPKPage() {
  const [release, setRelease] = useState<ReleaseInfo | null>(null);
  const [permanentUrl, setPermanentUrl] = useState(`${API_URL}/api/v1/releases/latest/download`);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`${API_URL}/api/v1/releases/latest`)
      .then((r) => r.json())
      .then((res) => {
        setRelease(res.data || null);
        if (res.permanent_latest_url) setPermanentUrl(res.permanent_latest_url);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(permanentUrl)}`;

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6">
      <div className="max-w-lg w-full bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-sky-500 flex items-center justify-center font-bold text-xl">
              S
            </div>
            <div>
              <h1 className="font-bold text-lg leading-tight">Santani Sales Mobile</h1>
              <p className="text-xs text-slate-400">PT Santani Agro Perkasa · Android APK</p>
            </div>
          </div>
          <Link href="/" className="text-xs text-sky-400 hover:text-sky-300 flex items-center gap-1">
            <ArrowLeft className="w-3.5 h-3.5" /> Dashboard Web
          </Link>
        </div>

        <div className="bg-slate-800/70 rounded-2xl p-5 mb-6 border border-slate-700/60">
          {loading ? (
            <p className="text-sm text-slate-400">Memeriksa versi APK terbaru...</p>
          ) : release ? (
            <>
              <div className="flex items-center justify-between mb-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-full">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Versi Terbaru v{release.version_name} (Build {release.version_code})
                </span>
                <span className="text-xs text-slate-400">{formatDate(release.created_at)}</span>
              </div>
              <p className="text-xs text-slate-300 mt-2 whitespace-pre-line">
                {release.release_notes || "Rilis produksi untuk tim Sales lapangan (Input PO, GPS Check-in, Tracking & Setoran Tunai)."}
              </p>
              <p className="text-xs text-slate-400 mt-2">
                File: <span className="font-mono text-slate-200">{release.file_name}</span> ({(release.file_size / (1024 * 1024)).toFixed(2)} MB)
              </p>
            </>
          ) : (
            <div className="text-sm text-amber-300">
              Belum ada file APK yang diunggah oleh Admin. Setelah Admin mengunggah APK di menu <b>Unduh & Rilis APK</b>, tombol di bawah akan langsung aktif.
            </div>
          )}
        </div>

        <a
          href={permanentUrl}
          className={`w-full py-3.5 px-5 rounded-2xl font-semibold flex items-center justify-center gap-2 transition ${
            release
              ? "bg-sky-500 hover:bg-sky-400 text-slate-950 shadow-lg shadow-sky-500/20"
              : "bg-slate-700 text-slate-400 pointer-events-none"
          }`}
        >
          <Download className="w-5 h-5" />
          Unduh Santani Sales (.apk)
        </a>

        <div className="mt-6 flex flex-col items-center bg-white rounded-2xl p-4 text-slate-900">
          <img src={qrUrl} alt="QR Download Santani Sales APK" className="w-44 h-44" />
          <p className="text-xs font-medium text-slate-600 mt-2 flex items-center gap-1.5">
            <Smartphone className="w-3.5 h-3.5 text-sky-600" /> Scan QR dari HP Android Sales untuk unduh langsung
          </p>
        </div>

        <div className="mt-5 text-xs text-slate-400 space-y-1.5">
          <p className="flex items-center gap-1.5 text-slate-300 font-medium">
            <ShieldCheck className="w-4 h-4 text-emerald-400" /> Cara Install di Android (Tanpa Play Store):
          </p>
          <ol className="list-decimal list-inside space-y-1 pl-1">
            <li>Klik tombol <b>Unduh Santani Sales (.apk)</b> di atas atau scan QR.</li>
            <li>Buka file APK yang terunduh, pilih <b>Izinkan dari sumber ini</b> (sekali saja).</li>
            <li>Buka aplikasi & langsung login menggunakan akun Sales Anda (tanpa setup server).</li>
          </ol>
        </div>
      </div>
    </div>
  );
}
