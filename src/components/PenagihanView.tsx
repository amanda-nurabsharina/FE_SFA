"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  ExternalLink,
  FileText,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { formatDate, formatIDR } from "@/lib/format";
import OrderDetailModal from "@/components/OrderDetailModal";
import InvoicePDFModal from "@/components/InvoicePDFModal";

type SubTab = "piutang" | "setoran";
type ARFilter = "aktif" | "jatuh_tempo" | "lunas" | "semua";

function getOverdueDays(order: any): number {
  if (!order.due_date || order.payment_status === "lunas" || order.payment_status === "dibatalkan") return 0;
  const due = new Date(order.due_date).getTime();
  const diff = Math.floor((Date.now() - due) / (1000 * 60 * 60 * 24));
  return diff > 0 ? diff : 0;
}

function getHeldDays(iso: string): number {
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(0, diff);
}

export default function PenagihanView({
  orders,
  collections,
  currentUserName,
  initialSubTab = "piutang",
  onOpenOrders,
  onRefresh,
  onNotify,
}: {
  orders: any[];
  collections: any[];
  currentUserName: string;
  initialSubTab?: SubTab;
  onOpenOrders: () => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}) {
  const [subTab, setSubTab] = useState<SubTab>(initialSubTab);
  const [arFilter, setArFilter] = useState<ARFilter>("aktif");
  const [detailOrder, setDetailOrder] = useState<any | null>(null);
  const [invoiceModal, setInvoiceModal] = useState<{ order: any; payment: any } | null>(null);

  // Batch Cash Deposit Verification state (Tab 2: Setoran Tunai)
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [receiptRef, setReceiptRef] = useState("");
  const [receivedBy, setReceivedBy] = useState(currentUserName || "Direktur (Super Admin)");
  const [depositNotes, setDepositNotes] = useState("");
  const [proofPhoto, setProofPhoto] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Valid non-cancelled orders for AR metrics
  const validOrders = useMemo(
    () => orders.filter((o) => o.payment_status !== "dibatalkan"),
    [orders]
  );

  // Tab 1 metrics (AR + Aging)
  const arMetrics = useMemo(() => {
    let activeAR = 0;
    let overdueTotal = 0;
    let totalCollected = 0;
    let lancar = 0;
    let telat1_30 = 0;
    let telatOver30 = 0;
    let activeCount = 0;

    for (const o of validOrders) {
      const paid = o.paid_amount || 0;
      const rem = o.remaining_amount ?? Math.max(0, (o.subtotal || 0) - paid);
      totalCollected += paid;
      if (rem > 0) {
        activeCount++;
        activeAR += rem;
        const od = getOverdueDays(o);
        if (od > 30) {
          overdueTotal += rem;
          telatOver30 += rem;
        } else if (od > 0) {
          overdueTotal += rem;
          telat1_30 += rem;
        } else {
          lancar += rem;
        }
      }
    }
    const grandTotal = activeAR + totalCollected;
    const collectRatio = grandTotal > 0 ? ((totalCollected / grandTotal) * 100).toFixed(1) : "0.0";
    const pctLancar = activeAR > 0 ? Math.round((lancar / activeAR) * 100) : 0;
    const pct1_30 = activeAR > 0 ? Math.round((telat1_30 / activeAR) * 100) : 0;
    const pctOver30 = activeAR > 0 ? Math.max(0, 100 - pctLancar - pct1_30) : 0;

    return {
      activeAR,
      overdueTotal,
      totalCollected,
      lancar,
      telat1_30,
      telatOver30,
      activeCount,
      collectRatio,
      pctLancar,
      pct1_30,
      pctOver30,
    };
  }, [validOrders]);

  const filteredAROrders = useMemo(() => {
    return validOrders.filter((o) => {
      const rem = o.remaining_amount ?? Math.max(0, (o.subtotal || 0) - (o.paid_amount || 0));
      const od = getOverdueDays(o);
      if (arFilter === "aktif") return rem > 0;
      if (arFilter === "jatuh_tempo") return rem > 0 && od > 0;
      if (arFilter === "lunas") return rem <= 0 || o.payment_status === "lunas";
      return true;
    });
  }, [validOrders, arFilter]);

  // All payment history flattened across orders
  const allPayments = useMemo(() => {
    const list: any[] = [];
    for (const o of validOrders) {
      for (const p of o.payments || []) {
        list.push({
          ...p,
          parent_order: o,
          order_no: o.order_no,
          kiosk_name: o.kiosk?.name || "-",
          sales_name: o.sales?.name || "-",
          order_lat: o.latitude,
          order_lng: o.longitude,
        });
      }
    }
    return list.sort((a, b) => new Date(b.paid_at).getTime() - new Date(a.paid_at).getTime());
  }, [validOrders]);

  // Tab 2: Cash Collections (Setoran Tunai)
  const unverifiedCash = useMemo(
    () => collections.filter((c) => c.payment_method === "cash" && c.deposit_status !== "verified"),
    [collections]
  );
  const verifiedCash = useMemo(
    () => collections.filter((c) => c.deposit_status === "verified"),
    [collections]
  );

  const cashBySales = useMemo(() => {
    const map = new Map<number, { sales_id: number; sales_name: string; total: number; count: number; max_days: number; ids: number[] }>();
    for (const c of unverifiedCash) {
      const days = getHeldDays(c.collected_at);
      const existing = map.get(c.sales_id);
      if (existing) {
        existing.total += c.amount;
        existing.count += 1;
        existing.max_days = Math.max(existing.max_days, days);
        existing.ids.push(c.id);
      } else {
        map.set(c.sales_id, {
          sales_id: c.sales_id,
          sales_name: c.sales?.name || "Sales",
          total: c.amount,
          count: 1,
          max_days: days,
          ids: [c.id],
        });
      }
    }
    return Array.from(map.values());
  }, [unverifiedCash]);

  const overdueSalesCash = useMemo(() => cashBySales.filter((s) => s.max_days >= 2), [cashBySales]);
  const totalHeldCash = useMemo(() => unverifiedCash.reduce((acc, c) => acc + (c.amount || 0), 0), [unverifiedCash]);
  const totalVerifiedCash = useMemo(
    () => verifiedCash.filter((c) => c.payment_method === "cash").reduce((acc, c) => acc + (c.amount || 0), 0),
    [verifiedCash]
  );

  const selectedTotal = useMemo(
    () => unverifiedCash.filter((c) => selectedIds.includes(c.id)).reduce((acc, c) => acc + (c.amount || 0), 0),
    [unverifiedCash, selectedIds]
  );

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handlePhotoChange = (file: File | null) => {
    setProofPhoto(file);
    setProofPreview(file ? URL.createObjectURL(file) : null);
  };

  const canConfirmDeposit = selectedIds.length > 0 && Boolean(proofPhoto);

  const handleBatchVerify = async () => {
    if (!canConfirmDeposit || !proofPhoto) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("ids", selectedIds.join(","));
      fd.append("receipt_no", receiptRef.trim());
      fd.append("received_by", receivedBy.trim());
      fd.append("notes", depositNotes.trim());
      fd.append("photo", proofPhoto);
      await apiFetch("/api/v1/cash-collections/batch-verify", { method: "POST", body: fd });
      onNotify(`Berhasil konfirmasi ${selectedIds.length} setoran tunai (${formatIDR(selectedTotal)}) ke kantor.`);
      setSelectedIds([]);
      setReceiptRef("");
      setDepositNotes("");
      setProofPhoto(null);
      setProofPreview(null);
      await onRefresh();
    } catch (e: any) {
      onNotify("Gagal konfirmasi setoran: " + e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* HEADER + TOP-RIGHT 2-TAB SWITCHER */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl lg:text-3xl font-bold text-slate-900 tracking-tight">
            Penagihan, Tempo &amp; Setoran Tunai
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Terima cicilan parsial/tempo lintas sales, pantau lokasi realtime &amp; foto bukti, serta konfirmasi setoran tunai fisik ke kantor.
          </p>
        </div>

        <div className="inline-flex bg-slate-200/70 p-1 rounded-xl gap-1">
          <button
            onClick={() => setSubTab("piutang")}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition ${
              subTab === "piutang" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Tagihan &amp; Piutang
            <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700">
              {arMetrics.activeCount}
            </span>
          </button>
          <button
            onClick={() => setSubTab("setoran")}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition ${
              subTab === "setoran" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Setoran Tunai
            {unverifiedCash.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-rose-100 text-rose-700">
                {unverifiedCash.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* ================= TAB 1: TAGIHAN & PIUTANG ================= */}
      {subTab === "piutang" && (
        <div className="space-y-5">
          {/* 3 KPI CARDS */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-[#0B1628] text-white rounded-2xl p-5 shadow-md">
              <div className="text-xs text-slate-300">Sisa Piutang Aktif</div>
              <div className="text-2xl font-extrabold mt-2">{formatIDR(arMetrics.activeAR)}</div>
            </div>
            <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200/80">
              <div className="text-xs text-slate-500">Lewat Jatuh Tempo</div>
              <div className="text-2xl font-extrabold text-rose-600 mt-2">{formatIDR(arMetrics.overdueTotal)}</div>
            </div>
            <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200/80">
              <div className="text-xs text-slate-500">Total Tertagih</div>
              <div className="text-2xl font-extrabold text-emerald-600 mt-2">{formatIDR(arMetrics.totalCollected)}</div>
            </div>
          </div>

          {/* AGING PIUTANG KIOS (AR) */}
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200/80 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-bold text-slate-900">Aging Piutang Kios (AR)</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Sebaran umur piutang aktif sebesar <b className="text-slate-800">{formatIDR(arMetrics.activeAR)}</b> · Rasio tertagih kumulatif{" "}
                  <b className="text-emerald-600">{arMetrics.collectRatio}%</b> ({formatIDR(arMetrics.totalCollected)})
                </div>
              </div>
              <button
                onClick={() => setArFilter("jatuh_tempo")}
                className="text-xs font-semibold text-rose-600 hover:underline flex items-center gap-1"
              >
                Filter Lewat Jatuh Tempo <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* 3-segment aging stacked bar */}
            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden flex">
              <div className="bg-sky-500 h-full" style={{ width: `${arMetrics.pctLancar}%` }} />
              <div className="bg-amber-400 h-full" style={{ width: `${arMetrics.pct1_30}%` }} />
              <div className="bg-rose-600 h-full" style={{ width: `${arMetrics.pctOver30}%` }} />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div>
                <div className="flex items-center gap-1.5 text-slate-500">
                  <span className="w-2.5 h-2.5 rounded-full bg-sky-500 inline-block" /> Lancar · {arMetrics.pctLancar}%
                </div>
                <div className="font-bold text-slate-900 text-sm mt-0.5">{formatIDR(arMetrics.lancar)}</div>
              </div>
              <div>
                <div className="flex items-center gap-1.5 text-slate-500">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" /> Telat 1–30 Hari · {arMetrics.pct1_30}%
                </div>
                <div className="font-bold text-amber-700 text-sm mt-0.5">{formatIDR(arMetrics.telat1_30)}</div>
              </div>
              <div>
                <div className="flex items-center gap-1.5 text-slate-500">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-600 inline-block" /> Telat &gt;30 Hari · {arMetrics.pctOver30}%
                </div>
                <div className="font-bold text-rose-700 text-sm mt-0.5">{formatIDR(arMetrics.telatOver30)}</div>
              </div>
            </div>
          </div>

          {/* DAFTAR TAGIHAN & PIUTANG PO */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">Daftar Tagihan &amp; Piutang PO</h2>
              <div className="inline-flex bg-slate-200/70 p-1 rounded-xl gap-1">
                {(
                  [
                    { k: "aktif", l: "Aktif" },
                    { k: "jatuh_tempo", l: "Jatuh Tempo" },
                    { k: "lunas", l: "Lunas" },
                    { k: "semua", l: "Semua" },
                  ] as { k: ARFilter; l: string }[]
                ).map((f) => (
                  <button
                    key={f.k}
                    onClick={() => setArFilter(f.k)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                      arFilter === f.k ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {f.l}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200/70 text-[11px] font-semibold text-slate-500">
                    <tr>
                      <th className="px-5 py-3">PO, Kios &amp; Pelaku</th>
                      <th className="px-4 py-3">Termin &amp; Jatuh Tempo</th>
                      <th className="px-4 py-3 text-right">Total PO</th>
                      <th className="px-4 py-3 text-right">Sudah Dibayar</th>
                      <th className="px-4 py-3 text-right">Sisa Tagihan</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAROrders.map((o) => {
                      const paid = o.paid_amount || 0;
                      const rem = o.remaining_amount ?? Math.max(0, o.subtotal - paid);
                      const pct = o.subtotal > 0 ? Math.round((paid / o.subtotal) * 100) : 0;
                      const od = getOverdueDays(o);
                      const collectors = Array.from(new Set((o.payments || []).map((p: any) => p.receiver_name).filter(Boolean)));

                      let statusText = "Parsial";
                      let statusCls = "text-amber-600";
                      if (rem <= 0) {
                        statusText = "Lunas";
                        statusCls = "text-emerald-600";
                      } else if (o.shipping_status === "menunggu") {
                        statusText = "Menunggu Barang";
                        statusCls = "text-slate-500";
                      } else if (od > 0) {
                        statusText = `Telat ${od} hari`;
                        statusCls = "text-rose-600";
                      }

                      return (
                        <tr key={o.id} className="hover:bg-slate-50/60">
                          <td className="px-5 py-3.5">
                            <div className="font-bold text-slate-900">{o.order_no}</div>
                            <div className="text-slate-700 font-medium">{o.kiosk?.name || "-"}</div>
                            <div className="text-[11px] text-slate-400">
                              PO: {o.sales?.name || "-"} · Penagih: {collectors.length ? collectors.join(", ") : "-"}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <div className="font-semibold text-slate-700">Tempo {o.payment_term_days} Hari</div>
                            <div className="text-[11px] text-slate-400">
                              {o.shipping_status === "menunggu" ? "Tempo aktif saat diterima" : `Tempo: ${formatDate(o.due_date)}`}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-right font-semibold text-slate-800 whitespace-nowrap">
                            {formatIDR(o.subtotal)}
                          </td>
                          <td className="px-4 py-3.5 text-right whitespace-nowrap">
                            <div className="font-bold text-emerald-600">{formatIDR(paid)}</div>
                            <div className="text-[10px] text-slate-400">{pct}%</div>
                          </td>
                          <td className="px-4 py-3.5 text-right font-bold text-slate-900 whitespace-nowrap">
                            {formatIDR(rem)}
                          </td>
                          <td className={`px-4 py-3.5 font-bold whitespace-nowrap ${statusCls}`}>{statusText}</td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
                            <button
                              onClick={() => setDetailOrder(o)}
                              className="px-3 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 rounded-xl text-xs font-semibold"
                            >
                              Detail &amp; Riwayat
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* RIWAYAT PENERIMAAN PEMBAYARAN */}
          <div className="space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Riwayat Penerimaan Pembayaran ({allPayments.length})</h2>
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200/70 text-[11px] font-semibold text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Waktu Terima</th>
                      <th className="px-4 py-3">No. PO &amp; Kios</th>
                      <th className="px-4 py-3">Pembuat PO &amp; Penerima Tagihan</th>
                      <th className="px-4 py-3">Metode, Lokasi &amp; Bukti</th>
                      <th className="px-4 py-3 text-right">Nominal</th>
                      <th className="px-5 py-3 text-right">Dokumen</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {allPayments.map((p) => {
                      const isCash = p.payment_method?.toLowerCase().includes("tunai");
                      return (
                        <tr key={p.id} className="hover:bg-slate-50/60 align-top">
                          <td className="px-5 py-3.5 text-slate-500 whitespace-nowrap">
                            {new Date(p.paid_at).toLocaleString("id-ID", {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="font-bold text-slate-900">{p.order_no}</div>
                            <div className="text-[11px] text-slate-500">{p.kiosk_name}</div>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="text-[11px] text-slate-500">PO: {p.sales_name}</div>
                            <div className="font-semibold text-slate-800">Diterima: {p.receiver_name}</div>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className={`font-bold ${isCash ? "text-amber-700" : "text-slate-800"}`}>
                                {isCash ? "Tunai · Cek Fisik" : p.payment_method}
                              </span>
                              {isCash && (
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                                  Di Tangan Sales
                                </span>
                              )}
                              <a
                                href={`https://maps.google.com/?q=${p.latitude || p.order_lat || -6.2654},${p.longitude || p.order_lng || 107.5582}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-0.5 text-[11px] text-sky-600 hover:underline"
                              >
                                <ExternalLink className="w-3 h-3" /> Lihat Peta
                              </a>
                            </div>
                            {p.notes && <div className="text-[11px] text-slate-500 mt-0.5">{p.notes}</div>}
                          </td>
                          <td className="px-4 py-3.5 text-right font-extrabold text-emerald-600 whitespace-nowrap">
                            +{formatIDR(p.amount)}
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
                            <button
                              onClick={() => setInvoiceModal({ order: p.parent_order, payment: p })}
                              className="px-2.5 py-1 bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1"
                            >
                              <FileText className="w-3 h-3" /> Invoice PDF
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 2: SETORAN TUNAI ================= */}
      {subTab === "setoran" && (
        <div className="space-y-5">
          {/* ALERT BANNER >2 HARI */}
          {overdueSalesCash.length > 0 && (
            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-600 mt-0.5 shrink-0" />
              <div>
                <div className="text-xs font-bold text-rose-900">Peringatan Kas Tunai Belum Disetor (&gt;2 Hari)</div>
                <div className="text-xs text-rose-700 mt-0.5">
                  {overdueSalesCash.length} sales masih memegang uang tunai melewati batas 2 hari (
                  {overdueSalesCash.map((s) => `${s.sales_name}: ${formatIDR(s.total)} · ${s.max_days} hari`).join(", ")}
                  ). Segera jadwalkan serah terima setoran fisik ke kantor.
                </div>
              </div>
            </div>
          )}

          {/* 3 KPI CARDS */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-[#0B1628] text-white rounded-2xl p-5 shadow-md">
              <div className="text-xs text-slate-300">Total Kas Tunai di Tangan Sales</div>
              <div className="text-2xl font-extrabold mt-2">{formatIDR(totalHeldCash)}</div>
              <div className="text-[11px] text-slate-400 mt-1">{unverifiedCash.length} transaksi belum disetor ke kantor</div>
            </div>
            <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200/80">
              <div className="text-xs text-slate-500">Sales Lewat Batas &gt;2 Hari</div>
              <div className="text-2xl font-extrabold text-rose-600 mt-2">{overdueSalesCash.length} Sales</div>
              <div className="text-[11px] text-slate-400 mt-1">Perlu penagihan setoran fisik ke kantor</div>
            </div>
            <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200/80">
              <div className="text-xs text-slate-500">Total Setoran Tunai Diterima</div>
              <div className="text-2xl font-extrabold text-emerald-600 mt-2">{formatIDR(totalVerifiedCash)}</div>
              <div className="text-[11px] text-slate-400 mt-1">
                {verifiedCash.filter((c) => c.payment_method === "cash").length} transaksi terverifikasi bukti setor
              </div>
            </div>
          </div>

          {/* RINGKASAN KAS BELUM DISETOR PER SALES */}
          {cashBySales.length > 0 && (
            <div className="space-y-2.5">
              <h2 className="text-sm font-bold text-slate-900">Ringkasan Kas Belum Disetor per Sales</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {cashBySales.map((s) => (
                  <div key={s.sales_id} className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900 text-sm">{s.sales_name}</div>
                        <div className="text-[11px] text-slate-500">{s.count} transaksi tunai belum disetor</div>
                      </div>
                      <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                        Tahan {s.max_days} hari
                      </span>
                    </div>
                    <div className="flex items-end justify-between pt-2 border-t border-slate-100">
                      <div>
                        <div className="text-[10px] text-slate-400">Total Wajib Disetor</div>
                        <div className="text-base font-extrabold text-slate-900">{formatIDR(s.total)}</div>
                      </div>
                      <button
                        onClick={() => setSelectedIds(Array.from(new Set([...selectedIds, ...s.ids])))}
                        className="px-3.5 py-1.5 bg-[#0B1628] hover:bg-slate-800 text-white text-xs font-semibold rounded-xl"
                      >
                        Pilih Setoran
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* FORM: KONFIRMASI TERIMA SETORAN TUNAI DI KANTOR */}
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200/80 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Konfirmasi Terima Setoran Tunai di Kantor</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Centang transaksi tunai di bawah yang uang fisiknya sudah diserahkan sales, unggah foto bukti serah-terima (wajib), dan isi nomor kwitansi bila ada.
                </p>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-slate-500">Terpilih: {selectedIds.length} transaksi</div>
                <div className="text-base font-extrabold text-emerald-600">{formatIDR(selectedTotal)}</div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  No. Kwitansi / Referensi (Opsional)
                </label>
                <input
                  value={receiptRef}
                  onChange={(e) => setReceiptRef(e.target.value)}
                  placeholder="Contoh: KWT-SNT-2026-019"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Diterima di Kantor Oleh</label>
                <input
                  value={receivedBy}
                  onChange={(e) => setReceivedBy(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Catatan Penerimaan (Opsional)</label>
                <input
                  value={depositNotes}
                  onChange={(e) => setDepositNotes(e.target.value)}
                  placeholder="Contoh: Uang fisik dicek lengkap kasir Cikande"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                />
              </div>
            </div>

            <div className="border border-slate-200 rounded-2xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">Foto Bukti Serah-Terima Setoran Tunai (Wajib)</span>
                <span className={`text-[11px] font-semibold ${proofPhoto ? "text-emerald-600" : "text-amber-600"}`}>
                  {proofPhoto ? "Terunggah ✓" : "Wajib diunggah"}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-xl cursor-pointer">
                  <Camera className="w-3.5 h-3.5" /> Pilih / Ambil Foto Bukti Setoran
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handlePhotoChange(e.target.files?.[0] || null)}
                  />
                </label>
                {proofPreview ? (
                  <div className="flex items-center gap-2">
                    <img src={proofPreview} alt="Bukti Setoran" className="w-10 h-10 rounded-lg object-cover border" />
                    <span className="text-[11px] text-emerald-700 font-medium">{proofPhoto?.name}</span>
                  </div>
                ) : (
                  <span className="text-[11px] text-slate-400">
                    Unggah foto serah-terima uang tunai / tanda terima kasir.
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={() =>
                  setSelectedIds(
                    selectedIds.length === unverifiedCash.length ? [] : unverifiedCash.map((c) => c.id)
                  )
                }
                className="px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl text-xs font-semibold text-slate-700"
              >
                Pilih Semua ({unverifiedCash.length})
              </button>
              <button
                type="button"
                disabled={!canConfirmDeposit || busy}
                onClick={handleBatchVerify}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 transition"
              >
                <CheckCircle2 className="w-4 h-4" />
                {busy ? "Memproses..." : "Konfirmasi Terima Setoran Tunai"}
              </button>
            </div>
          </div>

          {/* KAS TUNAI BELUM DISETOR */}
          <div className="space-y-2.5">
            <h2 className="text-sm font-bold text-slate-900">Kas Tunai Belum Disetor ({unverifiedCash.length})</h2>
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200/70 text-[11px] font-semibold text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Pilih</th>
                      <th className="px-4 py-3">Waktu Terima Tunai</th>
                      <th className="px-4 py-3">No. Kwitansi &amp; Kios</th>
                      <th className="px-4 py-3">Penerima (Sales)</th>
                      <th className="px-4 py-3">Status Setoran</th>
                      <th className="px-5 py-3 text-right">Nominal Tunai</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {unverifiedCash.map((c) => {
                      const days = getHeldDays(c.collected_at);
                      return (
                        <tr key={c.id} className="hover:bg-slate-50/60">
                          <td className="px-4 py-3.5">
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(c.id)}
                              onChange={() => toggleSelect(c.id)}
                              className="w-4 h-4 rounded border-slate-300"
                            />
                          </td>
                          <td className="px-4 py-3.5 text-slate-500 whitespace-nowrap">
                            {new Date(c.collected_at).toLocaleString("id-ID", {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="font-bold text-slate-900">{c.receipt_no}</div>
                            <div className="text-[11px] text-slate-500">{c.kiosk?.name || "-"}</div>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="font-semibold text-slate-800">{c.sales?.name || "-"}</div>
                            {c.notes && <div className="text-[11px] text-slate-400">{c.notes}</div>}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                              Di Tangan Sales · Lewat {days} hari
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-right font-extrabold text-slate-900 whitespace-nowrap">
                            {formatIDR(c.amount)}
                          </td>
                        </tr>
                      );
                    })}
                    {unverifiedCash.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-5 py-8 text-center text-slate-400">
                          Semua kas tunai sales sudah disetor &amp; terverifikasi di kantor.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* RIWAYAT SETORAN TUNAI DITERIMA KANTOR */}
          <div className="space-y-2.5">
            <h2 className="text-sm font-bold text-slate-900">
              Riwayat Setoran Diterima Kantor ({verifiedCash.length})
            </h2>
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200/70 text-[11px] font-semibold text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Waktu Setor</th>
                      <th className="px-4 py-3">Bukti &amp; Kwitansi</th>
                      <th className="px-4 py-3">Kios</th>
                      <th className="px-4 py-3">Penyetor → Penerima Kantor</th>
                      <th className="px-5 py-3 text-right">Nominal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {verifiedCash.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/60">
                        <td className="px-5 py-3.5 text-slate-500 whitespace-nowrap">
                          {formatDate(c.deposited_at || c.collected_at)}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className="px-2.5 py-0.5 rounded-md text-[11px] font-mono font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {c.receipt_no}
                          </span>
                          {c.deposit_proof_url && (
                            <a
                              href={c.deposit_proof_url}
                              target="_blank"
                              rel="noreferrer"
                              className="ml-2 text-[11px] text-sky-600 hover:underline"
                            >
                              Lihat Foto
                            </a>
                          )}
                        </td>
                        <td className="px-4 py-3.5 font-semibold text-slate-800">{c.kiosk?.name || "-"}</td>
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-slate-800">{c.sales?.name || "-"} → Kantor</div>
                          {c.notes && <div className="text-[11px] text-slate-400">{c.notes}</div>}
                        </td>
                        <td className="px-5 py-3.5 text-right font-extrabold text-emerald-600 whitespace-nowrap">
                          {formatIDR(c.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {detailOrder && (
        <OrderDetailModal
          order={detailOrder}
          onClose={() => setDetailOrder(null)}
          onUpdated={async (updated) => {
            setDetailOrder(updated);
            await onRefresh();
          }}
          onNotify={onNotify}
        />
      )}

      {invoiceModal && (
        <InvoicePDFModal
          order={invoiceModal.order}
          payment={invoiceModal.payment}
          onClose={() => setInvoiceModal(null)}
        />
      )}
    </div>
  );
}
