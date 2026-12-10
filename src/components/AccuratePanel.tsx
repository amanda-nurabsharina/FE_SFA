"use client";

import { useState } from "react";
import { CheckCircle2, Database, Download, FileSpreadsheet, RefreshCw, Save, Upload } from "lucide-react";
import { API_URL, apiFetch } from "@/lib/api";

type PanelTab = "manual_csv" | "agent_acc5" | "accurate_online";

const CSV_ENTITIES = [
  { id: "products", label: "Master Produk, HPP & Stok Gudang", hint: "Kolom: sku, name, category, unit, sell_price, hpp, stock, min_stock" },
  { id: "kiosks", label: "Master Kios / Pelanggan (Customer)", hint: "Kolom: code, name, owner_name, phone, address, city, area, credit_limit, ar_balance" },
  { id: "vendors", label: "Master Vendor (Supplier & Ekspedisi)", hint: "Kolom: code, name, vendor_type, category, contact_name, phone, city, default_term_days, bank_account" },
  { id: "invoices_ar", label: "Saldo Piutang Kios (AR)", hint: "Kolom: invoice_no, kiosk_code, invoice_date, due_date, amount, paid_amount" },
  { id: "payables_ap", label: "Hutang Usaha Supplier/Ekspedisi (AP)", hint: "Kolom: bill_no, vendor_code, vendor_type, due_date, amount, paid_amount, reference_text" },
];

export default function AccuratePanel({
  accConfig,
  onSaved,
  onNotify,
}: {
  accConfig: any;
  onSaved: () => Promise<void>;
  onNotify: (msg: string) => void;
}) {
  const [tab, setTab] = useState<PanelTab>("manual_csv");
  const [companyDB, setCompanyDB] = useState<string>(accConfig?.company_db_name || "PRATAMA");
  const [firebirdDSN, setFirebirdDSN] = useState<string>(accConfig?.firebird_dsn || "");
  const [desktopUser, setDesktopUser] = useState<string>(accConfig?.desktop_username || "SYSDBA");
  const [clientId, setClientId] = useState<string>(accConfig?.client_id || "");
  const [clientSecret, setClientSecret] = useState<string>("");
  const [host, setHost] = useState<string>(accConfig?.host || "");

  // Manual CSV Import state
  const [csvEntity, setCsvEntity] = useState("products");
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  const selectedEntityInfo = CSV_ENTITIES.find((e) => e.id === csvEntity) || CSV_ENTITIES[0];

  const handleSaveConfig = async (mode: string) => {
    setBusy(true);
    try {
      const res = await apiFetch("/api/v1/accurate/config", {
        method: "PUT",
        body: JSON.stringify({
          mode,
          company_db_name: companyDB,
          desktop_username: desktopUser,
          firebird_dsn: firebirdDSN,
          client_id: clientId,
          client_secret: clientSecret,
          host,
        }),
      });
      setClientSecret("");
      onNotify(res.test_message || "Konfigurasi Accurate berhasil disimpan.");
      await onSaved();
    } catch (err: any) {
      onNotify("Gagal menyimpan konfigurasi: " + err.message);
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
      onNotify("Pilih file .csv dari hasil export Accurate 5 / Excel terlebih dahulu.");
      return;
    }
    const fd = new FormData();
    fd.append("entity", csvEntity);
    fd.append("file", csvFile);
    setBusy(true);
    try {
      const res = await apiFetch("/api/v1/accurate/import-csv", { method: "POST", body: fd });
      setCsvFile(null);
      onNotify(res.message || "Import Manual CSV selesai.");
      await onSaved();
    } catch (err: any) {
      onNotify("Import CSV gagal: " + err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full mb-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" /> Terkonfirmasi: Accurate 5 Enterprise (v5.0.20 · Firebird .GDB)
          </div>
          <h3 className="font-bold text-base text-slate-900">Integrasi &amp; Import Data Accurate 5 Desktop</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Pilih metode <b>Import Manual CSV/Excel</b> (bisa dipakai langsung hari ini) atau <b>Sync Agent Otomatis</b> di PC Server Accurate.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={`${API_URL}/api/v1/accurate/export-xml`}
            className="px-3.5 py-2 bg-[#0B1628] hover:bg-slate-800 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Export XML PO (Accurate 5)
          </a>
          <button
            type="button"
            onClick={handleSync}
            disabled={busy}
            className="px-3.5 py-2 bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Test / Refresh Sync
          </button>
        </div>
      </div>

      {/* 3 Sub-Tabs */}
      <div className="inline-flex flex-wrap bg-slate-100 p-1 rounded-xl gap-1">
        <button
          type="button"
          onClick={() => setTab("manual_csv")}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
            tab === "manual_csv" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" /> Import Data Manual (CSV / Excel)
        </button>
        <button
          type="button"
          onClick={() => setTab("agent_acc5")}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
            tab === "agent_acc5" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Database className="w-3.5 h-3.5 text-sky-600" /> Sync Agent Otomatis (Accurate 5 Firebird)
        </button>
        <button
          type="button"
          onClick={() => setTab("accurate_online")}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
            tab === "accurate_online" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
          }`}
        >
          Accurate Online (Cloud API)
        </button>
      </div>

      {/* TAB 1: MANUAL CSV IMPORT (5 ENTITIES + DOWNLOAD TEMPLATE) */}
      {tab === "manual_csv" && (
        <form onSubmit={handleCSVImport} className="bg-slate-50/80 border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-bold text-slate-900">Import Data Manual dari Export Accurate 5 / Excel</div>
              <div className="text-xs text-slate-500 mt-0.5">
                Mendukung pemisah koma (<code>,</code>) maupun titik-koma (<code>;</code>) standar Excel Indonesia. Data dengan kode/SKU sama akan otomatis diperbarui (upsert).
              </div>
            </div>
            <a
              href={`${API_URL}/api/v1/accurate/csv-template/${csvEntity}`}
              className="px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-sky-600" /> Download Template CSV
            </a>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">1. Pilih Jenis Data yang Di-import</label>
              <select
                value={csvEntity}
                onChange={(e) => setCsvEntity(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs bg-white font-semibold"
              >
                {CSV_ENTITIES.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.label}
                  </option>
                ))}
              </select>
              <div className="text-[11px] text-slate-500 mt-1.5 font-mono">{selectedEntityInfo.hint}</div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">2. Pilih File CSV (.csv)</label>
              <div className="border border-dashed border-slate-300 bg-white rounded-xl p-3 flex items-center justify-between gap-3">
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
                  className="text-xs w-full"
                />
              </div>
              <div className="text-[11px] text-slate-400 mt-1.5">
                Dari Excel: klik <b>File → Save As → CSV (Comma delimited)</b> lalu unggah di sini.
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy || !csvFile}
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-xs font-bold rounded-xl flex items-center gap-1.5"
            >
              <Upload className="w-4 h-4" /> {busy ? "Mengimport..." : "Import CSV Sekarang"}
            </button>
          </div>
        </form>
      )}

      {/* TAB 2: ACCURATE 5 FIREBIRD SYNC AGENT */}
      {tab === "agent_acc5" && (
        <div className="bg-slate-50/80 border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Alias Database Accurate 5</label>
              <select
                value={companyDB}
                onChange={(e) => setCompanyDB(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white font-semibold"
              >
                <option value="PRATAMA">PRATAMA</option>
                <option value="PRATAMA 2">PRATAMA 2</option>
                <option value="GABUNGAN">GABUNGAN</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">User Firebird (Read-Only)</label>
              <input
                value={desktopUser}
                onChange={(e) => setDesktopUser(e.target.value)}
                placeholder="SYSDBA / SANTANI_READER"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Firebird DSN (.GDB Path)</label>
              <input
                value={firebirdDSN}
                onChange={(e) => setFirebirdDSN(e.target.value)}
                placeholder="192.168.1.10:3050/D:/Accurate/PRATAMA.GDB"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
              />
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 text-xs text-slate-600 space-y-1.5">
            <div className="font-bold text-slate-900">Cara Pasang Sync Agent di PC Server Accurate 5 (3 Langkah):</div>
            <ol className="list-decimal list-inside space-y-1">
              <li>
                Salin file <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">santani-accurate-agent.exe</code> &amp;{" "}
                <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">agent.env</code> (dari folder{" "}
                <code>BE_SS/cmd/sync-agent</code>) ke PC Server Accurate kantor.
              </li>
              <li>
                Isi <code>FIREBIRD_DSN</code> &amp; <code>ACCURATE_DB_ALIAS</code> (misal <b>PRATAMA</b>) di <code>agent.env</code>. Agent hanya menjalankan query <b>SELECT (Read-Only)</b> sehingga 100% aman.
              </li>
              <li>
                Jalankan agent — otomatis tarik Produk/HPP/Stok/Kios/Vendor tiap 15 menit &amp; unduh{" "}
                <code>C:\SantaniSync\PO_Siap_Import.xml</code> untuk 1-klik Impor Transaksi XML di Accurate 5.
              </li>
            </ol>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleSaveConfig("accurate_5_bridge")}
              className="px-4 py-2 bg-[#0B1628] hover:bg-slate-800 text-white text-xs font-bold rounded-xl flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" /> Simpan Konfigurasi Accurate 5
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: ACCURATE ONLINE (CLOUD API — FUTURE MIGRATION) */}
      {tab === "accurate_online" && (
        <div className="bg-slate-50/80 border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">OAuth Client ID</label>
              <input
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">OAuth Client Secret</label>
              <input
                type="password"
                value={clientSecret}
                onChange={(e) => setClientSecret(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Database Host URL</label>
              <input
                value={host}
                onChange={(e) => setHost(e.target.value)}
                placeholder="https://zeus.accurate.id"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleSaveConfig("accurate_online")}
              className="px-4 py-2 bg-[#0B1628] hover:bg-slate-800 text-white text-xs font-bold rounded-xl flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" /> Simpan &amp; Test Accurate Online
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
