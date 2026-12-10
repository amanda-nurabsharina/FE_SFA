"use client";

import { useState } from "react";
import { Download, RefreshCw, Save, Upload } from "lucide-react";
import { API_URL, apiFetch } from "@/lib/api";

export default function AccuratePanel({
  accConfig,
  onSaved,
  onNotify,
}: {
  accConfig: any;
  onSaved: () => Promise<void>;
  onNotify: (msg: string) => void;
}) {
  const [mode, setMode] = useState<string>(accConfig?.mode || "mock");
  const [companyDB, setCompanyDB] = useState<string>(accConfig?.company_db_name || "PT Santani Agro Perkasa");
  const [desktopUser, setDesktopUser] = useState<string>(accConfig?.desktop_username || "");
  const [desktopPass, setDesktopPass] = useState<string>("");
  const [firebirdDSN, setFirebirdDSN] = useState<string>(accConfig?.firebird_dsn || "");
  const [clientId, setClientId] = useState<string>(accConfig?.client_id || "");
  const [clientSecret, setClientSecret] = useState<string>("");
  const [host, setHost] = useState<string>(accConfig?.host || "");
  const [csvEntity, setCsvEntity] = useState("products");
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiFetch("/api/v1/accurate/config", {
        method: "PUT",
        body: JSON.stringify({
          mode,
          company_db_name: companyDB,
          desktop_username: desktopUser,
          desktop_password: desktopPass,
          firebird_dsn: firebirdDSN,
          client_id: clientId,
          client_secret: clientSecret,
          host,
        }),
      });
      setDesktopPass("");
      setClientSecret("");
      onNotify(res.test_message || "Konfigurasi Accurate disimpan.");
      await onSaved();
    } catch (err: any) {
      onNotify("Gagal simpan config: " + err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSync = async () => {
    setBusy(true);
    try {
      const res = await apiFetch("/api/v1/accurate/sync", { method: "POST" });
      onNotify(res.data?.message || "Sync Accurate berhasil.");
      await onSaved();
    } catch (err: any) {
      onNotify("Sync gagal: " + err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleCSVImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!csvFile) {
      onNotify("Pilih file .csv terlebih dahulu.");
      return;
    }
    const fd = new FormData();
    fd.append("entity", csvEntity);
    fd.append("file", csvFile);
    setBusy(true);
    try {
      const res = await apiFetch("/api/v1/accurate/import-csv", { method: "POST", body: fd });
      setCsvFile(null);
      onNotify(res.message || "Import CSV selesai.");
      await onSaved();
    } catch (err: any) {
      onNotify("Import CSV gagal: " + err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleSave} className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-slate-900">Integrasi Accurate (Pluggable Adapter)</h3>
            <p className="text-xs text-slate-500">
              Pilih mode sesuai versi Accurate operasional perusahaan. Kredensial disimpan aman di server.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleSync}
              disabled={busy}
              className="px-3.5 py-2 bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Sync Sekarang
            </button>
            <a
              href={`${API_URL}/api/v1/accurate/export-xml`}
              className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> Export XML Accurate 5
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {[
            { id: "mock", title: "Sandbox / Mock Mode", desc: "Mode uji coba penuh tanpa kredensial live." },
            { id: "accurate_5_bridge", title: "Accurate 5 Desktop (Bridge)", desc: "Untuk akun Desktop (misal user MARTIN): Import CSV Master & Export XML SO." },
            { id: "accurate_online", title: "Accurate Online (Cloud API)", desc: "Integrasi REST API OAuth 2.0 + X-Session-ID." },
          ].map((m) => (
            <button
              type="button"
              key={m.id}
              onClick={() => setMode(m.id)}
              className={`text-left p-4 rounded-xl border transition ${
                mode === m.id ? "border-sky-500 bg-sky-50/70 ring-1 ring-sky-500" : "border-slate-200 hover:bg-slate-50"
              }`}
            >
              <div className="font-bold text-sm text-slate-900">{m.title}</div>
              <div className="text-xs text-slate-500 mt-1">{m.desc}</div>
            </button>
          ))}
        </div>

        {mode === "accurate_5_bridge" && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Username Accurate 5</label>
              <input
                value={desktopUser}
                onChange={(e) => setDesktopUser(e.target.value)}
                placeholder="Contoh: MARTIN"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Password Accurate 5 {accConfig?.has_desktop_password ? "(Tersimpan)" : ""}
              </label>
              <input
                type="password"
                value={desktopPass}
                onChange={(e) => setDesktopPass(e.target.value)}
                placeholder="Isi untuk ubah password"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Firebird Server / Path .GDB (Opsional)</label>
              <input
                value={firebirdDSN}
                onChange={(e) => setFirebirdDSN(e.target.value)}
                placeholder="192.168.1.10:3050/D:/Accurate/SANTANI.GDB"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
              />
            </div>
          </div>
        )}

        {mode === "accurate_online" && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">OAuth Client ID</label>
              <input
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">OAuth Client Secret</label>
              <input
                type="password"
                value={clientSecret}
                onChange={(e) => setClientSecret(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Database Host URL</label>
              <input
                value={host}
                onChange={(e) => setHost(e.target.value)}
                placeholder="https://zeus.accurate.id"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
              />
            </div>
          </div>
        )}

        <div className="flex items-center justify-between pt-1">
          <input
            value={companyDB}
            onChange={(e) => setCompanyDB(e.target.value)}
            placeholder="Nama Database Perusahaan"
            className="w-72 px-3 py-2 border border-slate-200 rounded-xl text-xs"
          />
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 bg-[#0B1628] text-white text-xs font-semibold rounded-xl flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" /> Simpan &amp; Test Koneksi
          </button>
        </div>
      </form>

      {/* Accurate 5 CSV Master Data Importer */}
      <form onSubmit={handleCSVImport} className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200 flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[200px]">
          <div className="font-bold text-sm text-slate-900 mb-0.5">Import Master Data CSV dari Accurate 5</div>
          <p className="text-xs text-slate-500">
            Unggah hasil export CSV Produk/Kios/Vendor dari Accurate 5 agar stok, harga, dan HPP langsung tersinkronisasi.
          </p>
        </div>
        <select
          value={csvEntity}
          onChange={(e) => setCsvEntity(e.target.value)}
          className="px-3 py-2 border border-slate-200 rounded-xl text-xs"
        >
          <option value="products">Master Produk &amp; Stok</option>
          <option value="kiosks">Master Kios (Customer)</option>
          <option value="vendors">Master Vendor (Supplier)</option>
        </select>
        <input
          type="file"
          accept=".csv"
          onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
          className="text-xs"
        />
        <button
          type="submit"
          disabled={busy}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5"
        >
          <Upload className="w-3.5 h-3.5" /> Import CSV
        </button>
      </form>
    </div>
  );
}
