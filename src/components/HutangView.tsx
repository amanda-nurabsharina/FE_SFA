"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  Lock,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  Truck,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { formatDate, formatIDR, formatShortIDR } from "@/lib/format";

type CategoryTab = "semua" | "supplier" | "ekspedisi";
type StatusTab = "semua" | "belum_lunas" | "parsial" | "lunas" | "perlu_approval";

function getOverdueDays(ap: any): number {
  if (!ap.due_date || ap.status === "lunas" || (ap.remaining ?? 0) <= 0) return 0;
  const diff = Math.floor((Date.now() - new Date(ap.due_date).getTime()) / (1000 * 60 * 60 * 24));
  return diff;
}

export default function HutangView({
  payables,
  vendors,
  userRole,
  onSyncAccurate,
  onRefresh,
  onNotify,
}: {
  payables: any[];
  vendors: any[];
  userRole?: string;
  onSyncAccurate: () => Promise<void>;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}) {
  const [catTab, setCatTab] = useState<CategoryTab>("semua");
  const [statusTab, setStatusTab] = useState<StatusTab>("semua");
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<number | null>(null);

  // Inline Payment Card (Image 2: CATAT PEMBAYARAN HUTANG SUPPLIER)
  const [payingAP, setPayingAP] = useState<any | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("Transfer Bank");
  const [payRef, setPayRef] = useState("");
  const [payNotes, setPayNotes] = useState("");
  const [payProof, setPayProof] = useState<File | null>(null);
  const [payBusy, setPayBusy] = useState(false);

  // Modal + Catat Tagihan
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newBillNo, setNewBillNo] = useState("");
  const [newVendorId, setNewVendorId] = useState(vendors[0]?.id ? String(vendors[0].id) : "");
  const [newVendorType, setNewVendorType] = useState("supplier");
  const [newRef, setNewRef] = useState("");
  const [newDueDays, setNewDueDays] = useState("14");
  const [newAmount, setNewAmount] = useState("");
  const [creating, setCreating] = useState(false);

  const metrics = useMemo(() => {
    let openTotal = 0;
    let openCount = 0;
    let supplierOpen = 0;
    let ekspedisiOpen = 0;
    let overdueTotal = 0;
    let overdueCount = 0;
    let dueSoonCount = 0;
    let pendingApprovalCount = 0;
    let totalPaid = 0;

    let lancar = 0;
    let tempo7 = 0;
    let telat1_30 = 0;
    let telatOver30 = 0;

    for (const ap of payables) {
      const rem = ap.remaining ?? 0;
      totalPaid += ap.paid_amount || 0;
      if (rem > 0) {
        openTotal += rem;
        openCount++;
        if (ap.vendor_type === "ekspedisi") ekspedisiOpen += rem;
        else supplierOpen += rem;

        if (ap.approval_status === "pending") pendingApprovalCount++;

        const od = getOverdueDays(ap);
        if (od > 30) {
          overdueTotal += rem;
          overdueCount++;
          telatOver30 += rem;
        } else if (od > 0) {
          overdueTotal += rem;
          overdueCount++;
          telat1_30 += rem;
        } else if (od >= -7) {
          dueSoonCount++;
          tempo7 += rem;
        } else {
          lancar += rem;
        }
      }
    }

    const pct = (val: number) => (openTotal > 0 ? Math.round((val / openTotal) * 100) : 0);
    return {
      openTotal,
      openCount,
      supplierOpen,
      ekspedisiOpen,
      supplierPct: pct(supplierOpen),
      ekspedisiPct: openTotal > 0 ? 100 - pct(supplierOpen) : 0,
      overdueTotal,
      overdueCount,
      dueSoonCount,
      pendingApprovalCount,
      totalPaid,
      lancar,
      tempo7,
      telat1_30,
      telatOver30,
      pctLancar: pct(lancar),
      pctTempo7: pct(tempo7),
      pctTelat1_30: pct(telat1_30),
      pctTelatOver30: pct(telatOver30),
    };
  }, [payables]);

  const counts = useMemo(
    () => ({
      all: payables.length,
      supplier: payables.filter((p) => p.vendor_type !== "ekspedisi").length,
      ekspedisi: payables.filter((p) => p.vendor_type === "ekspedisi").length,
    }),
    [payables]
  );

  const filtered = useMemo(() => {
    return payables.filter((ap) => {
      if (catTab === "supplier" && ap.vendor_type === "ekspedisi") return false;
      if (catTab === "ekspedisi" && ap.vendor_type !== "ekspedisi") return false;

      if (statusTab === "belum_lunas" && ap.status !== "belum_lunas") return false;
      if (statusTab === "parsial" && ap.status !== "parsial") return false;
      if (statusTab === "lunas" && ap.status !== "lunas") return false;
      if (statusTab === "perlu_approval" && !(ap.approval_status === "pending" && (ap.remaining ?? 0) > 0)) return false;

      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${ap.bill_no} ${ap.vendor?.name || ""} ${ap.reference_text || ""} ${ap.source_label || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [payables, catTab, statusTab, search]);

  const handleApprove = async (ap: any) => {
    try {
      await apiFetch(`/api/v1/payables-ap/${ap.id}/approve`, { method: "POST" });
      onNotify(`Tagihan ${ap.bill_no} disetujui untuk dibayar.`);
      await onRefresh();
    } catch (e: any) {
      onNotify("Gagal menyetujui tagihan: " + e.message);
    }
  };

  const openPayPanel = (ap: any) => {
    setPayingAP(ap);
    setPayAmount(String(ap.remaining ?? ap.amount));
    setPayMethod("Transfer Bank");
    setPayRef("");
    setPayNotes("");
    setPayProof(null);
    window.scrollTo({ top: 180, behavior: "smooth" });
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingAP) return;
    const amt = parseFloat(payAmount);
    if (!amt || amt <= 0) return;
    setPayBusy(true);
    try {
      const fd = new FormData();
      fd.append("amount", String(amt));
      fd.append("payment_method", payMethod);
      fd.append("reference_no", payRef.trim());
      fd.append("notes", payNotes.trim());
      if (payProof) fd.append("proof", payProof);

      await apiFetch(`/api/v1/payables-ap/${payingAP.id}/payments`, { method: "POST", body: fd });
      onNotify(`Pembayaran hutang ${payingAP.bill_no} (${formatIDR(amt)}) berhasil dicatat.`);
      setPayingAP(null);
      await onRefresh();
    } catch (err: any) {
      onNotify("Gagal simpan pembayaran hutang: " + err.message);
    } finally {
      setPayBusy(false);
    }
  };

  const handleCreateAP = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBillNo || !newVendorId || !newAmount) return;
    setCreating(true);
    try {
      await apiFetch("/api/v1/payables-ap", {
        method: "POST",
        body: JSON.stringify({
          bill_no: newBillNo.trim(),
          vendor_id: Number(newVendorId),
          vendor_type: newVendorType,
          source_label: "Input Manual",
          reference_text: newRef.trim(),
          due_days: Number(newDueDays) || 14,
          amount: Number(newAmount),
        }),
      });
      setShowCreateModal(false);
      setNewBillNo("");
      setNewRef("");
      setNewAmount("");
      onNotify("Tagihan hutang usaha baru berhasil dicatat.");
      await onRefresh();
    } catch (err: any) {
      onNotify("Gagal catat tagihan: " + err.message);
    } finally {
      setCreating(false);
    }
  };

  const canApproveRole = userRole === "direktur" || userRole === "manager";

  return (
    <div className="space-y-5">
      {/* HEADER */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl lg:text-3xl font-bold text-slate-900 tracking-tight">Hutang Usaha (AP)</h1>
          <p className="text-sm text-slate-500 mt-1">
            Kelola kewajiban PT Santani Agro Perkasa ke supplier produk/bahan baku dan ekspedisi pengantar, dengan kontrol approval &gt; Rp 10 Jt dan sync preventif Accurate.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onSyncAccurate}
            className="px-3.5 py-2.5 bg-white border border-sky-200 hover:bg-sky-50 text-sky-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Sync AP Accurate
          </button>
          <button
            onClick={() => setShowCreateModal(true)}
            className="px-4 py-2.5 bg-[#0B1628] hover:bg-slate-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" /> Catat Tagihan
          </button>
        </div>
      </div>

      {/* ERP SOURCE STRIP */}
      <div className="bg-white border border-slate-200/80 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="text-slate-600 flex items-center gap-2">
          <RefreshCw className="w-3.5 h-3.5 text-sky-600 shrink-0" />
          <span>
            <b className="text-slate-900">Sumber ERP: Accurate Online (AP Supplier &amp; Ekspedisi)</b> · Gunakan Sync AP Accurate untuk menarik faktur pembelian &amp; ongkir terbaru secara preventif.
          </span>
        </div>
        <span className="text-[11px] text-slate-400 flex items-center gap-1">
          <Lock className="w-3 h-3" /> Tersembunyi dari Sales
        </span>
      </div>

      {/* 3 KPI CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Card 1: Dark Navy */}
        <div className="bg-[#0B1628] text-white rounded-2xl p-5 shadow-md flex flex-col justify-between">
          <div>
            <div className="text-xs text-slate-300">Total Hutang Terbuka ({metrics.openCount} Tagihan)</div>
            <div className="text-2xl font-extrabold mt-2">{formatIDR(metrics.openTotal)}</div>
          </div>
          <div className="flex items-center justify-between pt-3 mt-4 border-t border-slate-800 text-xs">
            <div>
              <div className="text-[10px] text-slate-400 flex items-center gap-1">
                <Building2 className="w-3 h-3" /> Supplier
              </div>
              <div className="font-bold text-white">{formatShortIDR(metrics.supplierOpen)}</div>
            </div>
            <div className="text-right">
              <div className="text-[10px] text-slate-400 flex items-center justify-end gap-1">
                <Truck className="w-3 h-3" /> Ekspedisi
              </div>
              <div className="font-bold text-sky-400">{formatShortIDR(metrics.ekspedisiOpen)}</div>
            </div>
          </div>
        </div>

        {/* Card 2: Jatuh Tempo / Lewat Tempo */}
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200/80 flex flex-col justify-between">
          <div>
            <div className="text-xs text-slate-500 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-500" /> Jatuh Tempo / Lewat Tempo
            </div>
            <div className="text-2xl font-extrabold text-rose-600 mt-2">{formatIDR(metrics.overdueTotal)}</div>
          </div>
          <div className="flex items-center justify-between pt-3 mt-4 border-t border-slate-100 text-[11px]">
            <span className="font-bold text-rose-600">{metrics.overdueCount} tagihan telat</span>
            <span className="text-slate-400">{metrics.dueSoonCount} tempo ≤7 hari</span>
          </div>
        </div>

        {/* Card 3: Kontrol Approval (> Rp 10 Jt) */}
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200/80 flex flex-col justify-between">
          <div>
            <div className="text-xs text-slate-500 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-amber-500" /> Kontrol Approval (&gt; Rp 10 Jt)
            </div>
            <div className="text-2xl font-extrabold text-amber-600 mt-2">{metrics.pendingApprovalCount} Menunggu</div>
          </div>
          <div className="flex items-center justify-between pt-3 mt-4 border-t border-slate-100 text-[11px]">
            <span className="text-slate-500">Total terbayar: {formatShortIDR(metrics.totalPaid)}</span>
            <button
              onClick={() => setStatusTab("perlu_approval")}
              className="font-bold text-amber-600 hover:underline"
            >
              Review →
            </button>
          </div>
        </div>
      </div>

      {/* AGING HUTANG USAHA (AP) */}
      <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200/80 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-sm font-bold text-slate-900">Aging Hutang Usaha (AP)</div>
            <div className="text-xs text-slate-500 mt-0.5">
              Komposisi jatuh tempo dari <b className="text-slate-800">{metrics.openCount} tagihan terbuka</b> · Total terbayar{" "}
              <b className="text-emerald-600">{formatShortIDR(metrics.totalPaid)}</b>
            </div>
          </div>
          <div className="text-xs font-semibold">
            <span className="text-slate-800">Supplier {metrics.supplierPct}%</span>
            <span className="text-slate-300 mx-2">·</span>
            <span className="text-sky-600">Ekspedisi {metrics.ekspedisiPct}%</span>
          </div>
        </div>

        <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden flex">
          <div className="bg-slate-600 h-full" style={{ width: `${metrics.pctLancar}%` }} />
          <div className="bg-amber-400 h-full" style={{ width: `${metrics.pctTempo7}%` }} />
          <div className="bg-orange-500 h-full" style={{ width: `${metrics.pctTelat1_30}%` }} />
          <div className="bg-rose-600 h-full" style={{ width: `${metrics.pctTelatOver30}%` }} />
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div>
            <div className="flex items-center gap-1.5 text-slate-500">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-600 inline-block" /> Lancar (&gt;7 hr) · {metrics.pctLancar}%
            </div>
            <div className="font-bold text-slate-900 text-sm mt-0.5">{formatIDR(metrics.lancar)}</div>
          </div>
          <div>
            <div className="flex items-center gap-1.5 text-slate-500">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" /> Tempo ≤7 Hari · {metrics.pctTempo7}%
            </div>
            <div className="font-bold text-amber-700 text-sm mt-0.5">{formatIDR(metrics.tempo7)}</div>
          </div>
          <div>
            <div className="flex items-center gap-1.5 text-slate-500">
              <span className="w-2.5 h-2.5 rounded-full bg-orange-500 inline-block" /> Telat 1–30 Hari · {metrics.pctTelat1_30}%
            </div>
            <div className="font-bold text-orange-600 text-sm mt-0.5">{formatIDR(metrics.telat1_30)}</div>
          </div>
          <div>
            <div className="flex items-center gap-1.5 text-slate-500">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-600 inline-block" /> Telat &gt;30 Hari · {metrics.pctTelatOver30}%
            </div>
            <div className="font-bold text-rose-600 text-sm mt-0.5">{formatIDR(metrics.telatOver30)}</div>
          </div>
        </div>
      </div>

      {/* INLINE PANEL: CATAT PEMBAYARAN HUTANG SUPPLIER (Image 2) */}
      {payingAP && (
        <form
          onSubmit={handleSavePayment}
          className="bg-white rounded-2xl p-6 shadow-md border border-slate-200 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold tracking-wider uppercase text-sky-600 flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5" /> Catat Pembayaran Hutang{" "}
                {payingAP.vendor_type === "ekspedisi" ? "Ekspedisi" : "Supplier"}
              </div>
              <h2 className="text-base font-bold text-slate-900 mt-0.5">
                {payingAP.vendor?.name || "-"} — {payingAP.bill_no}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Total: {formatIDR(payingAP.amount)} · Terbayar: {formatIDR(payingAP.paid_amount)} · Sisa:{" "}
                <b className="text-rose-600">{formatIDR(payingAP.remaining)}</b>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPayingAP(null)}
              className="px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Batal
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Nominal Bayar (Rp)</label>
              <input
                type="number"
                required
                min={1}
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
              />
              <div className="flex gap-1.5 mt-1.5">
                <button
                  type="button"
                  onClick={() => setPayAmount(String(Math.round((payingAP.remaining ?? 0) / 2)))}
                  className="px-2 py-0.5 text-[10px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md"
                >
                  Bayar 50%
                </button>
                <button
                  type="button"
                  onClick={() => setPayAmount(String(payingAP.remaining ?? 0))}
                  className="px-2 py-0.5 text-[10px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-md"
                >
                  Lunas Penuh
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Metode Pembayaran</label>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
              >
                <option>Transfer Bank</option>
                <option>Tunai</option>
                <option>Giro</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">No. Referensi Transfer / Kwitansi</label>
              <input
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder="Contoh: TRF-BCA-20261206-08"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-end">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Catatan Pembayaran (Opsional)</label>
              <input
                value={payNotes}
                onChange={(e) => setPayNotes(e.target.value)}
                placeholder="Contoh: Pelunasan via rekening operasional BCA Santani"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
              />
            </div>
            <div className="border border-slate-200 rounded-xl px-3.5 py-2 flex items-center justify-between gap-2 bg-slate-50/70">
              <span className="text-[11px] text-slate-600 flex items-center gap-1.5 truncate">
                <Paperclip className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                {payProof ? payProof.name : "Bukti Transfer / Nota (Opsional jika ada No. Ref)"}
              </span>
              <label className="px-3 py-1 bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 rounded-lg text-[11px] font-semibold cursor-pointer shrink-0">
                Upload Bukti
                <input
                  type="file"
                  accept="image/*,.pdf"
                  className="hidden"
                  onChange={(e) => setPayProof(e.target.files?.[0] || null)}
                />
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setPayingAP(null)}
              className="px-4 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-600"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={payBusy}
              className="px-5 py-2 bg-[#0B1628] hover:bg-slate-800 text-white rounded-xl text-xs font-bold shadow-sm"
            >
              {payBusy ? "Menyimpan..." : "Simpan Pembayaran Hutang"}
            </button>
          </div>
        </form>
      )}

      {/* FILTER BAR (2 ROWS + SEARCH) */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex bg-slate-200/70 p-1 rounded-xl gap-1">
            {(
              [
                { k: "semua", l: `Semua (${counts.all})` },
                { k: "supplier", l: `Supplier (${counts.supplier})` },
                { k: "ekspedisi", l: `Ekspedisi (${counts.ekspedisi})` },
              ] as { k: CategoryTab; l: string }[]
            ).map((t) => (
              <button
                key={t.k}
                onClick={() => setCatTab(t.k)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                  catTab === t.k ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {t.l}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari vendor, invoice, PO, resi..."
              className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-sky-400"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { k: "semua", l: "Semua" },
              { k: "belum_lunas", l: "Belum Lunas" },
              { k: "parsial", l: "Parsial" },
              { k: "lunas", l: "Lunas" },
              { k: "perlu_approval", l: `Perlu Approval (${metrics.pendingApprovalCount})` },
            ] as { k: StatusTab; l: string }[]
          ).map((s) => (
            <button
              key={s.k}
              onClick={() => setStatusTab(s.k)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                statusTab === s.k
                  ? "bg-[#0B1628] text-white border-[#0B1628]"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              }`}
            >
              {s.l}
            </button>
          ))}
        </div>
      </div>

      {/* 5-COLUMN AP TABLE */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200/70 text-[11px] font-semibold text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Tagihan &amp; Sumber</th>
                <th className="px-4 py-3.5">Vendor &amp; Referensi</th>
                <th className="px-4 py-3.5 text-right">Total &amp; Sisa</th>
                <th className="px-4 py-3.5">Status &amp; Approval</th>
                <th className="px-5 py-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((ap) => {
                const od = getOverdueDays(ap);
                const isPaid = ap.status === "lunas" || (ap.remaining ?? 0) <= 0;
                const isEkspedisi = ap.vendor_type === "ekspedisi";
                const payments = ap.payments || [];
                const isExpanded = expandedId === ap.id;

                let statusBadge = { text: "Belum Lunas", cls: "bg-amber-50 text-amber-700 border-amber-200" };
                if (isPaid) {
                  statusBadge = { text: "Lunas", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" };
                } else if (ap.status === "parsial" && od > 0) {
                  statusBadge = { text: `Parsial · Telat ${od}h`, cls: "bg-rose-50 text-rose-700 border-rose-200" };
                } else if (ap.status === "parsial") {
                  statusBadge = { text: "Parsial", cls: "bg-amber-50 text-amber-700 border-amber-200" };
                } else if (od > 0) {
                  statusBadge = { text: `Belum Lunas · Telat ${od}h`, cls: "bg-rose-50 text-rose-700 border-rose-200" };
                }

                return (
                  <>
                    <tr key={ap.id} className="hover:bg-slate-50/60 align-top">
                      {/* 1. Tagihan & Sumber */}
                      <td className="px-5 py-4 whitespace-nowrap">
                        <div className="font-bold text-slate-900 flex items-center gap-1.5">
                          {isEkspedisi ? (
                            <Truck className="w-3.5 h-3.5 text-sky-600" />
                          ) : (
                            <Building2 className="w-3.5 h-3.5 text-slate-400" />
                          )}
                          {ap.bill_no}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {isEkspedisi ? "Ekspedisi" : "Supplier"} · {ap.source_label || "Accurate Online"}
                        </div>
                        <div className="text-[11px] text-slate-400">Tempo: {formatDate(ap.due_date)}</div>
                      </td>

                      {/* 2. Vendor & Referensi */}
                      <td className="px-4 py-4">
                        <div className="font-bold text-slate-900">{ap.vendor?.name || "-"}</div>
                        <div className="text-[11px] text-slate-500">{ap.vendor?.category || "-"}</div>
                        {ap.reference_text && (
                          <div className="text-[11px] text-slate-400 mt-0.5">{ap.reference_text}</div>
                        )}
                      </td>

                      {/* 3. Total & Sisa */}
                      <td className="px-4 py-4 text-right whitespace-nowrap">
                        <div className="font-bold text-slate-900">{formatIDR(ap.amount)}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">Terbayar: {formatIDR(ap.paid_amount)}</div>
                        {isPaid ? (
                          <div className="text-[11px] font-bold text-emerald-600">Lunas Penuh</div>
                        ) : (
                          <div className="text-[11px] font-bold text-rose-600">Sisa: {formatIDR(ap.remaining)}</div>
                        )}
                      </td>

                      {/* 4. Status & Approval (Image 3!) */}
                      <td className="px-4 py-4 whitespace-nowrap">
                        <span className={`inline-block px-2.5 py-0.5 rounded-lg text-[11px] font-bold border ${statusBadge.cls}`}>
                          {statusBadge.text}
                        </span>
                        <div className="mt-1.5 text-[11px]">
                          {ap.approval_status === "approved" ? (
                            <span className="text-emerald-600 font-semibold flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Disetujui ·{" "}
                              {ap.approved_by_name || "Direktur (Super Admin)"}
                            </span>
                          ) : ap.approval_status === "pending" ? (
                            <span className="text-amber-600 font-semibold flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5" /> Menunggu Approval (&gt; Rp 10 Jt)
                            </span>
                          ) : (
                            <span className="text-slate-400">Approval otomatis (≤ Rp 10 Jt)</span>
                          )}
                        </div>
                      </td>

                      {/* 5. Aksi */}
                      <td className="px-5 py-4 text-right whitespace-nowrap">
                        <div className="inline-flex flex-col items-end gap-1.5">
                          <div className="flex items-center gap-1.5">
                            {!isPaid && ap.approval_status === "pending" && canApproveRole && (
                              <button
                                onClick={() => handleApprove(ap)}
                                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" /> Setujui Bayar
                              </button>
                            )}
                            {!isPaid && (
                              <button
                                onClick={() => openPayPanel(ap)}
                                className="px-3.5 py-1.5 bg-[#0B1628] hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
                              >
                                <CreditCard className="w-3.5 h-3.5" /> Bayar
                              </button>
                            )}
                          </div>
                          <button
                            onClick={() => setExpandedId(isExpanded ? null : ap.id)}
                            className="text-[11px] font-semibold text-sky-600 hover:underline flex items-center gap-0.5"
                          >
                            Riwayat ({payments.length})
                            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </td>
                    </tr>

                    {/* Expandable Payment History Row */}
                    {isExpanded && (
                      <tr key={`hist-${ap.id}`} className="bg-slate-50/80">
                        <td colSpan={5} className="px-6 py-3">
                          <div className="text-[11px] font-bold text-slate-700 mb-2">
                            Riwayat Pembayaran {ap.bill_no} ({payments.length})
                          </div>
                          {payments.length === 0 ? (
                            <div className="text-[11px] text-slate-400">Belum ada pembayaran untuk tagihan ini.</div>
                          ) : (
                            <div className="space-y-1.5">
                              {payments.map((p: any) => (
                                <div
                                  key={p.id}
                                  className="bg-white border border-slate-200 rounded-xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                                >
                                  <div>
                                    <span className="font-bold text-slate-900">{p.payment_method}</span>
                                    {p.reference_no && (
                                      <span className="ml-2 font-mono text-sky-700">{p.reference_no}</span>
                                    )}
                                    <span className="ml-2 text-slate-400">{formatDate(p.paid_at)}</span>
                                    {p.notes && <div className="text-slate-500">{p.notes}</div>}
                                  </div>
                                  <div className="flex items-center gap-3">
                                    {p.proof_url && (
                                      <a
                                        href={p.proof_url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="text-sky-600 font-semibold hover:underline"
                                      >
                                        Lihat Bukti
                                      </a>
                                    )}
                                    <span className="font-extrabold text-emerald-600">{formatIDR(p.amount)}</span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL + CATAT TAGIHAN */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateAP} className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Catat Tagihan Hutang Usaha (AP)</h3>
              <button type="button" onClick={() => setShowCreateModal(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">No. Tagihan / Invoice</label>
                <input
                  required
                  value={newBillNo}
                  onChange={(e) => setNewBillNo(e.target.value)}
                  placeholder="INV-SUP-2026-130"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Kategori</label>
                <select
                  value={newVendorType}
                  onChange={(e) => setNewVendorType(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
                >
                  <option value="supplier">Supplier</option>
                  <option value="ekspedisi">Ekspedisi</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Pilih Vendor</label>
              <select
                required
                value={newVendorId}
                onChange={(e) => setNewVendorId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
              >
                {vendors.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.category})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Nominal Tagihan (Rp)</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={newAmount}
                  onChange={(e) => setNewAmount(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Tempo (Hari)</label>
                <input
                  type="number"
                  min={1}
                  value={newDueDays}
                  onChange={(e) => setNewDueDays(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Referensi (Stok / PO / Resi)</label>
              <input
                value={newRef}
                onChange={(e) => setNewRef(e.target.value)}
                placeholder="Stok: Restock Pupuk / Resi: LCN-..."
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
              />
            </div>
            <div className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
              Tagihan &gt; Rp 10.000.000 otomatis memerlukan <b>Approval Manager / Direktur</b>.
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={creating}
                className="px-4 py-2 bg-[#0B1628] text-white text-xs font-bold rounded-xl"
              >
                {creating ? "Menyimpan..." : "Simpan Tagihan"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
