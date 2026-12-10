"use client";

import { useState } from "react";
import { Download, ExternalLink, FileText, Lock, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { formatDate, formatIDR } from "@/lib/format";
import InvoicePDFModal from "@/components/InvoicePDFModal";

function getOverdueDays(order: any): number {
  if (!order.due_date || order.payment_status === "lunas" || order.payment_status === "dibatalkan") return 0;
  const due = new Date(order.due_date).getTime();
  const diff = Math.floor((Date.now() - due) / (1000 * 60 * 60 * 24));
  return diff > 0 ? diff : 0;
}

function getPaymentBadge(order: any): { text: string; darkBadge: string; docBadge: string; docText: string } {
  const overdue = getOverdueDays(order);
  switch (order.payment_status) {
    case "lunas":
      return {
        text: "Lunas",
        darkBadge: "bg-emerald-500/20 text-emerald-300",
        docBadge: "bg-emerald-500 text-white",
        docText: "LUNAS",
      };
    case "parsial":
      return {
        text: overdue > 0 ? `Parsial · Telat ${overdue} hari` : "Parsial",
        darkBadge: overdue > 0 ? "bg-rose-500/25 text-rose-200" : "bg-amber-500/20 text-amber-200",
        docBadge: "bg-amber-500 text-white",
        docText: "PARSIAL",
      };
    case "dibatalkan":
      return {
        text: "Dibatalkan",
        darkBadge: "bg-slate-600 text-slate-200",
        docBadge: "bg-slate-500 text-white",
        docText: "DIBATALKAN",
      };
    default:
      return {
        text: overdue > 0 ? `Belum Lunas · Telat ${overdue} hari` : "Belum Lunas",
        darkBadge: overdue > 0 ? "bg-rose-500/25 text-rose-200" : "bg-sky-500/20 text-sky-200",
        docBadge: "bg-rose-500 text-white",
        docText: "BELUM LUNAS",
      };
  }
}

export default function OrderDetailModal({
  order,
  onClose,
  onUpdated,
  onNotify,
}: {
  order: any;
  onClose: () => void;
  onUpdated: (updatedOrder: any) => Promise<void>;
  onNotify: (msg: string) => void;
}) {
  const [detailTab, setDetailTab] = useState<"ringkasan" | "dokumen">("ringkasan");
  const [invoicePayment, setInvoicePayment] = useState<any | null>(null);
  const [showPayForm, setShowPayForm] = useState(false);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("Transfer Bank");
  const [payReceiver, setPayReceiver] = useState("");
  const [payNotes, setPayNotes] = useState("");
  const [payBusy, setPayBusy] = useState(false);

  const badge = getPaymentBadge(order);
  const paid = order.paid_amount || 0;
  const rem = order.remaining_amount ?? Math.max(0, (order.subtotal || 0) - paid);
  const pct = order.subtotal > 0 ? Math.round((paid / order.subtotal) * 100) : 0;

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(payAmount);
    if (!amt || amt <= 0) return;
    setPayBusy(true);
    try {
      const res = await apiFetch(`/api/v1/orders/${order.id}/payments`, {
        method: "POST",
        body: JSON.stringify({
          amount: amt,
          payment_method: payMethod,
          receiver_name: payReceiver,
          notes: payNotes,
          latitude: order.latitude || -6.2654,
          longitude: order.longitude || 107.5582,
        }),
      });
      setShowPayForm(false);
      setPayAmount("");
      setPayNotes("");
      onNotify(`Pembayaran ${formatIDR(amt)} berhasil dicatat.`);
      await onUpdated(res.data);
    } catch (err: any) {
      onNotify("Gagal catat pembayaran: " + err.message);
    } finally {
      setPayBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px] z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* DARK NAVY HEADER */}
        <div className="bg-[#0B1628] text-white p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h3 className="text-lg font-extrabold tracking-tight">{order.order_no}</h3>
                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${badge.darkBadge}`}>
                  {badge.text}
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1">
                {order.kiosk?.name} ({order.kiosk?.city}) · Pembuat PO:{" "}
                <b className="text-white">{order.sales?.name}</b>
              </p>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="inline-flex bg-slate-800/80 p-1 rounded-xl gap-1">
              <button
                onClick={() => setDetailTab("ringkasan")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                  detailTab === "ringkasan" ? "bg-white text-slate-900" : "text-slate-300 hover:text-white"
                }`}
              >
                Ringkasan
              </button>
              <button
                onClick={() => setDetailTab("dokumen")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 ${
                  detailTab === "dokumen" ? "bg-white text-slate-900" : "text-slate-300 hover:text-white"
                }`}
              >
                <FileText className="w-3.5 h-3.5" /> Dokumen PO
              </button>
            </div>

            <button
              onClick={() => window.print()}
              className="px-3.5 py-1.5 bg-sky-400 hover:bg-sky-300 text-slate-950 rounded-xl text-xs font-bold flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> PDF
            </button>
          </div>
        </div>

        {/* BODY */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {detailTab === "ringkasan" ? (
            <>
              {/* Progress Pelunasan */}
              <div className="border border-slate-200 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-800">Progress Pelunasan ({pct}%)</span>
                  <span className="text-[11px] text-slate-500">
                    Dibuat {formatDate(order.order_date)}
                    {order.received_at ? ` · Diterima ${formatDate(order.received_at)}` : ""} · Tempo{" "}
                    {formatDate(order.due_date)} (Tempo {order.payment_term_days} Hari)
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full bg-sky-600 rounded-full" style={{ width: `${Math.min(100, pct)}%` }} />
                </div>
                <div className="grid grid-cols-3 gap-3 pt-1">
                  <div>
                    <div className="text-[11px] text-slate-500">Total PO</div>
                    <div className="text-sm font-extrabold text-slate-900">{formatIDR(order.subtotal)}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Terbayar</div>
                    <div className="text-sm font-extrabold text-emerald-600">{formatIDR(paid)}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-slate-500">Sisa</div>
                    <div className="text-sm font-extrabold text-rose-600">{formatIDR(rem)}</div>
                  </div>
                </div>
              </div>

              {/* Status Kirim & Lokasi */}
              <div className="text-xs text-slate-600 space-y-1">
                <div>
                  Status Kirim: <b className="text-slate-900 capitalize">{order.shipping_status}</b> · Catatan PO:{" "}
                  {order.notes || "-"}
                </div>
                {order.delivery_notes && (
                  <div>
                    Catatan Pengiriman: <b className="text-slate-800">{order.delivery_notes}</b>
                  </div>
                )}
                <a
                  href={`https://maps.google.com/?q=${order.delivery_lat || order.latitude || -6.2654},${order.delivery_lng || order.longitude || 107.5582}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-sky-600 font-medium hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Lokasi Pengiriman (
                  {Number(order.delivery_lat || order.latitude || -6.2654).toFixed(4)},{" "}
                  {Number(order.delivery_lng || order.longitude || 107.5582).toFixed(4)})
                </a>
              </div>

              {/* Produk Santani */}
              <div className="border border-slate-200 rounded-2xl overflow-hidden">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2.5">Produk Santani</th>
                      <th className="px-3 py-2.5 text-center">Qty</th>
                      <th className="px-4 py-2.5 text-right">Harga</th>
                      <th className="px-4 py-2.5 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(order.items || []).map((it: any) => (
                      <tr key={it.id}>
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900">{it.product_name}</div>
                          <div className="text-[11px] text-slate-400">
                            {it.product_sku} · {it.unit}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-center font-semibold">{it.qty}</td>
                        <td className="px-4 py-3 text-right">
                          <div className="font-semibold text-slate-800">{formatIDR(it.unit_price)}</div>
                          <div className="text-[10px] text-slate-400">HPP {formatIDR(it.hpp_snapshot)}</div>
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-slate-900">{formatIDR(it.line_total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Snapshot HPP & Estimasi Laba Kotor */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-800 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-slate-500" /> Snapshot HPP &amp; Estimasi Laba Kotor (Internal)
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Terkunci saat PO dibuat · Tidak tampil di dokumen/PDF kios
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-3 pt-1">
                  <div>
                    <div className="text-[11px] text-slate-500">Total HPP PO</div>
                    <div className="text-sm font-bold text-slate-900">{formatIDR(order.total_hpp)}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Est. Laba Kotor</div>
                    <div className="text-sm font-bold text-emerald-600">{formatIDR(order.estimated_profit)}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-slate-500">Margin PO</div>
                    <div className="text-sm font-bold text-emerald-600">
                      {order.subtotal > 0 ? `${Math.round((order.estimated_profit / order.subtotal) * 100)}%` : "0%"}
                    </div>
                  </div>
                </div>
              </div>

              {/* Riwayat Pembayaran + Terima Bayar */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-sm text-slate-900">
                    Riwayat Pembayaran ({(order.payments || []).length})
                  </h4>
                  {rem > 0 && order.payment_status !== "dibatalkan" && (
                    <button
                      onClick={() => {
                        setShowPayForm(!showPayForm);
                        setPayAmount(String(rem));
                      }}
                      className="px-4 py-2 bg-[#0B1628] hover:bg-slate-800 text-white text-xs font-semibold rounded-xl"
                    >
                      Terima Bayar
                    </button>
                  )}
                </div>

                {showPayForm && (
                  <form
                    onSubmit={handleRecordPayment}
                    className="bg-sky-50/70 border border-sky-200 rounded-2xl p-4 space-y-3"
                  >
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Nominal (Rp)</label>
                        <input
                          type="number"
                          required
                          min={1}
                          value={payAmount}
                          onChange={(e) => setPayAmount(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Metode</label>
                        <select
                          value={payMethod}
                          onChange={(e) => setPayMethod(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
                        >
                          <option>Transfer Bank</option>
                          <option>Tunai</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Penerima / Penagih</label>
                        <input
                          value={payReceiver}
                          onChange={(e) => setPayReceiver(e.target.value)}
                          placeholder="Kosongkan = user login"
                          className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
                        />
                      </div>
                    </div>
                    <input
                      value={payNotes}
                      onChange={(e) => setPayNotes(e.target.value)}
                      placeholder="Catatan pembayaran (misal: Transfer BCA / Tunai lintas sales)"
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowPayForm(false)}
                        className="px-3 py-1.5 text-xs font-semibold text-slate-600"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={payBusy}
                        className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl"
                      >
                        {payBusy ? "Menyimpan..." : "Simpan Pembayaran"}
                      </button>
                    </div>
                  </form>
                )}

                {(order.payments || []).length === 0 ? (
                  <div className="text-xs text-slate-400 border border-dashed border-slate-200 rounded-2xl p-6 text-center">
                    Belum ada riwayat pembayaran untuk PO ini.
                  </div>
                ) : (
                  (order.payments || []).map((p: any) => (
                    <div key={p.id} className="border border-slate-200 rounded-2xl p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-900 text-xs">
                            Tahap #{p.stage_no} · {p.balance_after <= 0 ? "Lunas" : "Parsial"}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                              p.payment_method === "Tunai" ? "bg-amber-50 text-amber-700" : "bg-sky-50 text-sky-700"
                            }`}
                          >
                            {p.payment_method}
                          </span>
                        </div>
                        <span className="font-extrabold text-emerald-600 text-sm">+{formatIDR(p.amount)}</span>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {new Date(p.paid_at).toLocaleString("id-ID", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </div>
                      <div className="text-xs text-slate-700">
                        Penerima: <b className="text-slate-900">{p.receiver_name}</b>{" "}
                        {p.is_cross_sales && <span className="text-sky-600 font-semibold">(Lintas sales)</span>}
                      </div>
                      {p.notes && <div className="text-xs text-slate-600">{p.notes}</div>}
                      <div className="text-xs text-slate-500">
                        Saldo: {formatIDR(p.balance_before)} → <b className="text-slate-900">{formatIDR(p.balance_after)}</b>
                      </div>
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setInvoicePayment(p)}
                          className="px-2.5 py-1 bg-sky-50 text-sky-700 border border-sky-200 rounded-lg text-[11px] font-semibold flex items-center gap-1"
                        >
                          <FileText className="w-3 h-3" /> Invoice PDF
                        </button>
                        <a
                          href={`https://maps.google.com/?q=${p.latitude || order.latitude || -6.2654},${p.longitude || order.longitude || 107.5582}`}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2.5 py-1 bg-white text-slate-700 border border-slate-200 rounded-lg text-[11px] font-semibold flex items-center gap-1"
                        >
                          <ExternalLink className="w-3 h-3" /> Peta
                        </a>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          ) : (
            /* ================= TAB DOKUMEN PO (Screenshots 3, 4, 5) ================= */
            <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-sm">
              {/* Kop Surat Gelap */}
              <div className="bg-[#0B1628] text-white p-6 flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-lg font-extrabold tracking-wide">PT SANTANI AGRO PERKASA</div>
                  <div className="text-xs text-slate-300">Produsen &amp; Distributor Sarana Produksi Pertanian</div>
                  <div className="text-[11px] text-slate-400">
                    Jl. Raya Serang KM 26, Kawasan Industri Cikande, Serang — Banten
                  </div>
                  <div className="text-[11px] text-slate-400">
                    (0254) 402-880 · finance@santani.id · https://santani.id
                  </div>
                </div>
                <div className="text-right space-y-1.5">
                  <div className="text-[11px] font-bold tracking-widest uppercase text-slate-400">PURCHASE ORDER</div>
                  <div className="text-base font-extrabold text-sky-400 font-mono">{order.order_no}</div>
                  <div>
                    <span className={`inline-block px-3 py-1 rounded-lg text-[11px] font-extrabold ${badge.docBadge}`}>
                      {badge.docText}
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-6 space-y-6">
                {/* 2-Column Info */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-4 space-y-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Kepada Yth. (Kios Mitra)
                    </div>
                    <div className="text-sm font-bold text-slate-900">{order.kiosk?.name || "-"}</div>
                    <div className="text-xs text-slate-600">
                      Pemilik: {order.kiosk?.owner_name || "-"} · Telp: {order.kiosk?.phone || "-"}
                    </div>
                    <div className="text-xs text-slate-500">
                      {order.kiosk?.address || "-"}, {order.kiosk?.city || "-"}
                    </div>
                  </div>

                  <div className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-4 space-y-1.5 text-xs">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Informasi Pesanan
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Tanggal PO</span>
                      <span className="font-bold text-slate-900">{formatDate(order.order_date)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Termin / Tempo</span>
                      <span className="font-bold text-slate-900">
                        Tempo {order.payment_term_days} Hari · {formatDate(order.due_date)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Sales Pembuat PO</span>
                      <span className="font-bold text-slate-900">{order.sales?.name || "-"}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Status Pengiriman</span>
                      <span className="font-bold text-slate-900 capitalize">
                        {order.shipping_status}
                        {order.received_at ? ` (${formatDate(order.received_at)})` : ""}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Dark-Header Items Table (Tanpa HPP) */}
                <div className="border border-slate-200 rounded-2xl overflow-hidden">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-[#0B1628] text-white font-semibold">
                      <tr>
                        <th className="px-4 py-3">No</th>
                        <th className="px-3 py-3">SKU</th>
                        <th className="px-3 py-3">Produk Santani &amp; Kemasan</th>
                        <th className="px-3 py-3 text-center">Qty</th>
                        <th className="px-4 py-3 text-right">Harga Satuan</th>
                        <th className="px-4 py-3 text-right">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(order.items || []).map((it: any, idx: number) => (
                        <tr key={it.id}>
                          <td className="px-4 py-3 text-slate-500">{idx + 1}</td>
                          <td className="px-3 py-3 font-mono text-slate-500">{it.product_sku}</td>
                          <td className="px-3 py-3">
                            <div className="font-bold text-slate-900">{it.product_name}</div>
                            <div className="text-[11px] text-slate-400">{it.unit}</div>
                          </td>
                          <td className="px-3 py-3 text-center font-semibold">{it.qty}</td>
                          <td className="px-4 py-3 text-right text-slate-700">{formatIDR(it.unit_price)}</td>
                          <td className="px-4 py-3 text-right font-bold text-slate-900">{formatIDR(it.line_total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Catatan + Rekening & Box Total */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                  <div className="text-xs space-y-2">
                    <div className="font-bold text-slate-800">Catatan Pesanan:</div>
                    <div className="text-slate-600">{order.notes || "-"}</div>
                    <div className="text-slate-600 pt-1">
                      Rekening Transfer Resmi:{" "}
                      <b className="text-slate-900">BCA 542-091-8821 a.n. PT Santani Agro Perkasa</b>
                    </div>
                  </div>

                  <div className="bg-slate-50/70 border border-slate-200 rounded-2xl p-4 space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Total Nilai PO</span>
                      <span className="font-bold text-slate-900">{formatIDR(order.subtotal)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Total Terbayar</span>
                      <span className="font-bold text-emerald-600">{formatIDR(paid)}</span>
                    </div>
                    <div className="border-t border-slate-200 pt-2 flex justify-between items-center">
                      <span className="font-bold text-slate-900 text-sm">Sisa Tagihan</span>
                      <span className="font-extrabold text-rose-600 text-base">{formatIDR(rem)}</span>
                    </div>
                  </div>
                </div>

                {/* Riwayat Pembayaran Terkait */}
                {(order.payments || []).length > 0 && (
                  <div className="space-y-2.5">
                    <div className="text-xs font-bold text-slate-800">
                      Riwayat Pembayaran Terkait ({order.payments.length} transaksi)
                    </div>
                    <div className="border border-slate-200 rounded-2xl overflow-hidden">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-[#0B1628] text-white font-semibold">
                          <tr>
                            <th className="px-4 py-2.5">Tahap</th>
                            <th className="px-3 py-2.5">Waktu Bayar</th>
                            <th className="px-3 py-2.5">Penerima</th>
                            <th className="px-3 py-2.5">Metode</th>
                            <th className="px-4 py-2.5 text-right">Nominal</th>
                            <th className="px-4 py-2.5 text-right">Sisa Setelah Bayar</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {order.payments.map((p: any) => (
                            <tr key={p.id}>
                              <td className="px-4 py-2.5 font-bold text-slate-900">#{p.stage_no}</td>
                              <td className="px-3 py-2.5 text-slate-500">
                                {new Date(p.paid_at).toLocaleString("id-ID", {
                                  day: "2-digit",
                                  month: "short",
                                  year: "numeric",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </td>
                              <td className="px-3 py-2.5 text-slate-800">{p.receiver_name}</td>
                              <td className="px-3 py-2.5 text-slate-600">{p.payment_method}</td>
                              <td className="px-4 py-2.5 text-right font-bold text-emerald-600">{formatIDR(p.amount)}</td>
                              <td className="px-4 py-2.5 text-right font-semibold text-slate-800">
                                {formatIDR(p.balance_after)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* 3-Column Signature Block */}
                <div className="grid grid-cols-3 gap-6 pt-8 text-center text-xs">
                  <div>
                    <div className="text-slate-500 mb-12">Dibuat Oleh</div>
                    <div className="border-t border-slate-300 pt-2 font-bold text-slate-900">
                      {order.sales?.name || "Sales"}
                    </div>
                    <div className="text-[11px] text-slate-400">Sales PT Santani Agro Perkasa</div>
                  </div>
                  <div>
                    <div className="text-slate-500 mb-12">Mengetahui</div>
                    <div className="border-t border-slate-300 pt-2 font-bold text-slate-900">Admin / Finance</div>
                    <div className="text-[11px] text-slate-400">Kantor Pusat Santani</div>
                  </div>
                  <div>
                    <div className="text-slate-500 mb-12">Diterima &amp; Disetujui</div>
                    <div className="border-t border-slate-300 pt-2 font-bold text-slate-900">
                      {order.kiosk?.owner_name || "Pemilik Kios"}
                    </div>
                    <div className="text-[11px] text-slate-400">{order.kiosk?.name || "Kios Mitra"}</div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {invoicePayment && (
        <InvoicePDFModal
          order={order}
          payment={invoicePayment}
          onClose={() => setInvoicePayment(null)}
        />
      )}
    </div>
  );
}
