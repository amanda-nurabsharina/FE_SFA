"use client";

import { Download, X } from "lucide-react";
import { formatDate, formatIDR } from "@/lib/format";

export default function InvoicePDFModal({
  order,
  payment,
  onClose,
}: {
  order: any;
  payment: any;
  onClose: () => void;
}) {
  const invoiceCode = `${String(order.order_no || "PO").replace(/^PO/i, "INV")}-T${payment.stage_no || 1}`;
  const isLunas = (payment.balance_after ?? 0) <= 0;

  const priorPayments = (order.payments || [])
    .filter((p: any) => (p.stage_no || 0) < (payment.stage_no || 0))
    .sort((a: any, b: any) => (a.stage_no || 0) - (b.stage_no || 0));

  const priorTotal = priorPayments.reduce((acc: number, p: any) => acc + (p.amount || 0), 0);

  return (
    <div className="fixed inset-0 bg-slate-950/65 backdrop-blur-[1px] z-[60] flex items-center justify-center p-4">
      <div className="bg-slate-100 rounded-3xl max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Top Modal Bar */}
        <div className="bg-[#0B1628] text-white px-6 py-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-mono text-sky-400 font-semibold">{invoiceCode}</div>
            <div className="text-sm font-bold text-white">
              Invoice Penagihan · {order.kiosk?.name || "-"}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="px-4 py-2 bg-sky-400 hover:bg-sky-300 text-slate-950 rounded-xl text-xs font-bold flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> Download Invoice (PDF)
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Invoice Document */}
        <div className="p-5 overflow-y-auto flex-1">
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            {/* Dark Letterhead */}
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
                <div className="text-[11px] font-bold tracking-widest uppercase text-slate-400">
                  INVOICE PENAGIHAN
                </div>
                <div className="text-base font-extrabold text-sky-400 font-mono">{invoiceCode}</div>
                <div>
                  <span
                    className={`inline-block px-3 py-1 rounded-lg text-[11px] font-extrabold ${
                      isLunas ? "bg-emerald-500 text-white" : "bg-amber-500 text-white"
                    }`}
                  >
                    {isLunas ? `LUNAS · TAHAP #${payment.stage_no}` : `PARSIAL · TAHAP #${payment.stage_no}`}
                  </span>
                </div>
              </div>
            </div>

            <div className="p-6 space-y-6">
              {/* 2-Column Info Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-4 space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Ditagihkan Kepada (Customer / Kios)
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
                    Detail Invoice &amp; Penagihan
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Referensi PO</span>
                    <span className="font-bold text-slate-900 text-right">
                      {order.order_no} ({formatDate(order.order_date)})
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Tanggal Bayar</span>
                    <span className="font-bold text-slate-900">
                      {new Date(payment.paid_at).toLocaleString("id-ID", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Metode &amp; Termin</span>
                    <span className="font-bold text-slate-900">
                      {payment.payment_method} · Tempo {order.payment_term_days} Hari
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Penerima Tagihan</span>
                    <span className="font-bold text-slate-900">{payment.receiver_name}</span>
                  </div>
                </div>
              </div>

              {/* 1. Ringkasan Item PO */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-900">1. Ringkasan Item {order.order_no}</div>
                <div className="border border-slate-200 rounded-2xl overflow-hidden">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-[#0B1628] text-white font-semibold">
                      <tr>
                        <th className="px-4 py-2.5">SKU</th>
                        <th className="px-3 py-2.5">Produk Santani</th>
                        <th className="px-3 py-2.5 text-center">Qty</th>
                        <th className="px-4 py-2.5 text-right">Harga</th>
                        <th className="px-4 py-2.5 text-right">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(order.items || []).map((it: any) => (
                        <tr key={it.id}>
                          <td className="px-4 py-3 font-mono text-slate-500">{it.product_sku}</td>
                          <td className="px-3 py-3">
                            <span className="font-bold text-slate-900">{it.product_name}</span>{" "}
                            <span className="text-slate-400">({it.unit})</span>
                          </td>
                          <td className="px-3 py-3 text-center font-semibold">{it.qty}</td>
                          <td className="px-4 py-3 text-right text-slate-600">{formatIDR(it.unit_price)}</td>
                          <td className="px-4 py-3 text-right font-bold text-slate-900">{formatIDR(it.line_total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 2. Riwayat Pembayaran Sebelumnya */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-900">
                  2. Riwayat Pembayaran Sebelumnya ({priorPayments.length} transaksi)
                </div>
                {priorPayments.length === 0 ? (
                  <div className="text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl p-3">
                    Ini adalah pembayaran tahap pertama untuk {order.order_no}.
                  </div>
                ) : (
                  <div className="border border-slate-200 rounded-2xl overflow-hidden">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-700 text-white font-semibold">
                        <tr>
                          <th className="px-4 py-2.5">Tahap</th>
                          <th className="px-3 py-2.5">Tanggal Bayar</th>
                          <th className="px-3 py-2.5">Penerima Tagihan</th>
                          <th className="px-3 py-2.5">Metode</th>
                          <th className="px-4 py-2.5 text-right">Nominal</th>
                          <th className="px-4 py-2.5 text-right">Sisa Setelah Bayar</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {priorPayments.map((p: any) => (
                          <tr key={p.id}>
                            <td className="px-4 py-2.5 font-bold text-slate-900">Tahap #{p.stage_no}</td>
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
                            <td className="px-4 py-2.5 text-right font-bold text-slate-900">{formatIDR(p.amount)}</td>
                            <td className="px-4 py-2.5 text-right text-slate-600">{formatIDR(p.balance_after)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* 3. Rincian Pembayaran Tahap & Saldo Akhir */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-900">
                  3. Rincian Pembayaran Tahap #{payment.stage_no} &amp; Saldo Akhir
                </div>
                <div className="border border-slate-200 rounded-2xl p-4 space-y-2.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Total Nilai {order.order_no}</span>
                    <span className="font-bold text-slate-900">{formatIDR(order.subtotal)}</span>
                  </div>
                  {priorPayments.length > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-600">
                        Total Pembayaran Sebelumnya ({priorPayments.length} tahap)
                      </span>
                      <span className="font-semibold text-slate-700">- {formatIDR(priorTotal)}</span>
                    </div>
                  )}
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-emerald-900">
                        Pembayaran Diterima Tahap #{payment.stage_no}
                      </div>
                      <div className="text-[11px] text-emerald-700">
                        {payment.payment_method} · Diterima oleh {payment.receiver_name}
                      </div>
                    </div>
                    <div className="font-extrabold text-emerald-700 text-sm">- {formatIDR(payment.amount)}</div>
                  </div>
                  <div className="border-t border-slate-200 pt-3 flex items-center justify-between">
                    <span className="font-extrabold text-slate-900 text-sm">SISA PIUTANG AKHIR</span>
                    <span className={`font-extrabold text-base ${isLunas ? "text-emerald-600" : "text-rose-600"}`}>
                      {formatIDR(payment.balance_after ?? 0)}
                    </span>
                  </div>
                </div>
                {payment.notes && (
                  <div className="text-xs text-slate-600 pt-1">
                    Catatan Pembayaran: <span className="text-slate-800">{payment.notes}</span>
                  </div>
                )}
              </div>

              {/* 2-Column Signature Block */}
              <div className="grid grid-cols-2 gap-10 pt-8 text-center text-xs border-t border-slate-100">
                <div>
                  <div className="text-slate-500 mb-14">Penerima Pembayaran</div>
                  <div className="border-t border-slate-300 pt-2 font-bold text-slate-900">
                    {payment.receiver_name}
                  </div>
                  <div className="text-[11px] text-slate-400">PT Santani Agro Perkasa</div>
                </div>
                <div>
                  <div className="text-slate-500 mb-14">Pembayar / Perwakilan Kios</div>
                  <div className="border-t border-slate-300 pt-2 font-bold text-slate-900">
                    {order.kiosk?.owner_name || "Pemilik Kios"}
                  </div>
                  <div className="text-[11px] text-slate-400">{order.kiosk?.name || "Kios Mitra"}</div>
                </div>
              </div>

              <div className="text-center text-[11px] text-slate-400 pt-2 border-t border-slate-100">
                Rekening resmi: BCA 542-091-8821 a.n. PT Santani Agro Perkasa
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
