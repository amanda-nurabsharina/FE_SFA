"use client";

import { useMemo, useState } from "react";
import { Download, ExternalLink, Printer } from "lucide-react";
import { formatDate, formatIDR, formatShortIDR } from "@/lib/format";

type ReportTab = "rekap_po" | "aging_ar" | "cash_in" | "hutang_ap" | "stok_valuasi" | "log_lokasi";

function getOverdueDays(iso?: string): number {
  if (!iso) return 0;
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / (1000 * 60 * 60 * 24));
  return diff > 0 ? diff : 0;
}

export default function LaporanView({
  orders,
  payables,
  products,
  salesTeam,
}: {
  orders: any[];
  payables: any[];
  products: any[];
  salesTeam: any[];
}) {
  const [tab, setTab] = useState<ReportTab>("rekap_po");
  const [salesFilter, setSalesFilter] = useState<string>("ALL");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");

  const inDateRange = (iso?: string) => {
    if (!iso) return true;
    const d = new Date(iso);
    if (startDate && d < new Date(startDate)) return false;
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      if (d > end) return false;
    }
    return true;
  };

  // Filtered Orders
  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (o.payment_status === "dibatalkan") return false;
      if (salesFilter !== "ALL" && String(o.sales_id) !== salesFilter) return false;
      if (!inDateRange(o.order_date)) return false;
      return true;
    });
  }, [orders, salesFilter, startDate, endDate]);

  // Flattened Payments
  const allPayments = useMemo(() => {
    const list: any[] = [];
    for (const o of orders) {
      if (o.payment_status === "dibatalkan") continue;
      for (const p of o.payments || []) {
        if (salesFilter !== "ALL") {
          const s = salesTeam.find((x) => String(x.id) === salesFilter);
          const matchSales =
            String(o.sales_id) === salesFilter ||
            (s && p.receiver_name?.toLowerCase() === s.name?.toLowerCase());
          if (!matchSales) continue;
        }
        if (!inDateRange(p.paid_at)) continue;
        list.push({
          ...p,
          order_no: o.order_no,
          kiosk_name: o.kiosk?.name || "-",
          kiosk_city: o.kiosk?.city || "-",
          order_lat: o.latitude,
          order_lng: o.longitude,
        });
      }
    }
    return list.sort((a, b) => new Date(b.paid_at).getTime() - new Date(a.paid_at).getTime());
  }, [orders, salesFilter, salesTeam, startDate, endDate]);

  // Filtered AP
  const filteredAP = useMemo(() => {
    return payables.filter((ap) => inDateRange(ap.bill_date || ap.due_date));
  }, [payables, startDate, endDate]);

  // 5 KPI Cards
  const kpi = useMemo(() => {
    const activeOrders = orders.filter((o) => o.payment_status !== "dibatalkan");
    const poTotal = activeOrders.reduce((a, o) => a + (o.subtotal || 0), 0);
    let totalPaid = 0;
    let payCount = 0;
    let cashPayCount = 0;
    let arTotal = 0;
    let arUnpaidCount = 0;

    for (const o of activeOrders) {
      const paid = o.paid_amount || 0;
      const rem = o.remaining_amount ?? Math.max(0, (o.subtotal || 0) - paid);
      totalPaid += paid;
      if (rem > 0) {
        arTotal += rem;
        arUnpaidCount++;
      }
      for (const p of o.payments || []) {
        payCount++;
        if (p.payment_method?.toLowerCase().includes("tunai")) cashPayCount++;
      }
    }

    let apTotal = 0;
    let apSup = 0;
    let apEks = 0;
    for (const ap of payables) {
      const rem = ap.remaining ?? 0;
      if (rem > 0) {
        apTotal += rem;
        if (ap.vendor_type === "ekspedisi") apEks += rem;
        else apSup += rem;
      }
    }

    let stockSell = 0;
    let stockHPP = 0;
    for (const p of products) {
      stockSell += (p.sell_price || 0) * (p.stock || 0);
      stockHPP += (p.hpp || 0) * (p.stock || 0);
    }

    return {
      poTotal,
      activePOCount: activeOrders.length,
      totalPOCount: orders.length,
      totalPaid,
      payCount,
      cashPayCount,
      arTotal,
      arUnpaidCount,
      apTotal,
      apSup,
      apEks,
      stockSell,
      stockHPP,
      skuCount: products.length,
    };
  }, [orders, payables, products]);

  // Export CSV for active tab
  const handleExportCSV = () => {
    let filename = `laporan-${tab}-santani.csv`;
    let rows: (string | number)[][] = [];

    if (tab === "rekap_po" || tab === "aging_ar") {
      rows = [
        ["No PO", "Tanggal", "Kios", "Kota", "Pembuat PO", "Total PO", "HPP", "Est. Laba Kotor", "Terbayar", "Sisa Piutang", "Status Bayar", "Status Kirim"],
        ...filteredOrders.map((o) => [
          o.order_no,
          formatDate(o.order_date),
          o.kiosk?.name || "-",
          o.kiosk?.city || "-",
          o.sales?.name || "-",
          o.subtotal,
          o.total_hpp,
          o.estimated_profit,
          o.paid_amount || 0,
          o.remaining_amount ?? Math.max(0, o.subtotal - (o.paid_amount || 0)),
          o.payment_status,
          o.shipping_status,
        ]),
      ];
    } else if (tab === "cash_in") {
      rows = [
        ["Waktu Bayar", "No PO", "Kios", "Penerima", "Metode", "Nominal", "Sisa Setelah Bayar", "Catatan"],
        ...allPayments.map((p) => [
          p.paid_at,
          p.order_no,
          p.kiosk_name,
          p.receiver_name,
          p.payment_method,
          p.amount,
          p.balance_after,
          p.notes || "",
        ]),
      ];
    } else if (tab === "hutang_ap") {
      rows = [
        ["No Tagihan", "Kategori", "Vendor", "Jatuh Tempo", "Total", "Terbayar", "Sisa AP", "Status", "Approval"],
        ...filteredAP.map((ap) => [
          ap.bill_no,
          ap.vendor_type,
          ap.vendor?.name || "-",
          formatDate(ap.due_date),
          ap.amount,
          ap.paid_amount,
          ap.remaining,
          ap.status,
          ap.approval_status,
        ]),
      ];
    } else if (tab === "stok_valuasi") {
      rows = [
        ["SKU", "Produk", "Kategori", "Unit", "Stok", "HPP", "Harga Jual", "Valuasi HPP", "Valuasi Jual"],
        ...products.map((p) => [
          p.sku,
          p.name,
          p.category,
          p.unit,
          p.stock,
          p.hpp,
          p.sell_price,
          (p.hpp || 0) * (p.stock || 0),
          (p.sell_price || 0) * (p.stock || 0),
        ]),
      ];
    } else {
      rows = [
        ["Tanggal", "No PO", "Kios", "Sales", "Latitude", "Longitude", "Foto Surat Jalan"],
        ...filteredOrders.map((o) => [
          formatDate(o.order_date),
          o.order_no,
          o.kiosk?.name || "-",
          o.sales?.name || "-",
          o.delivery_lat || o.latitude || 0,
          o.delivery_lng || o.longitude || 0,
          o.delivery_photo_url || "-",
        ]),
      ];
    }

    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
  };

  const tabs: { k: ReportTab; l: string }[] = [
    { k: "rekap_po", l: "Rekap PO" },
    { k: "aging_ar", l: "Piutang & Aging AR" },
    { k: "cash_in", l: "Pembayaran (Cash-In)" },
    { k: "hutang_ap", l: "Hutang Usaha (AP)" },
    { k: "stok_valuasi", l: "Stok & Valuasi" },
    { k: "log_lokasi", l: "Log Lokasi & Bukti" },
  ];

  return (
    <div className="space-y-5">
      {/* HEADER */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl lg:text-3xl font-bold text-slate-900 tracking-tight">Laporan &amp; Tarik Data</h1>
          <p className="text-sm text-slate-500 mt-1">
            Rekap operasional PO, piutang tempo (AR), cash-in, hutang supplier &amp; ekspedisi (AP), stok &amp; HPP gudang, serta log lokasi realtime siap export CSV / Excel.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => window.print()}
            className="px-3.5 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm"
          >
            <Printer className="w-3.5 h-3.5" /> Cetak / PDF
          </button>
          <button
            onClick={handleExportCSV}
            className="px-4 py-2.5 bg-[#0B1628] hover:bg-slate-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV (Excel)
          </button>
        </div>
      </div>

      {/* 5 KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="bg-[#0B1628] text-white rounded-2xl p-4 shadow-md">
          <div className="text-[11px] text-slate-300">Nilai PO Aktif</div>
          <div className="text-lg font-extrabold mt-1.5">{formatIDR(kpi.poTotal)}</div>
          <div className="text-[10px] text-slate-400 mt-1">
            {kpi.activePOCount} PO aktif ({kpi.totalPOCount} total)
          </div>
        </div>
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80">
          <div className="text-[11px] text-slate-500">Cash-In Tertagih</div>
          <div className="text-lg font-extrabold text-emerald-600 mt-1.5">{formatIDR(kpi.totalPaid)}</div>
          <div className="text-[10px] text-slate-400 mt-1">
            {kpi.payCount} transaksi ({kpi.cashPayCount} tunai)
          </div>
        </div>
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80">
          <div className="text-[11px] text-slate-500">Sisa Piutang (AR)</div>
          <div className="text-lg font-extrabold text-rose-600 mt-1.5">{formatIDR(kpi.arTotal)}</div>
          <div className="text-[10px] text-slate-400 mt-1">{kpi.arUnpaidCount} PO belum lunas</div>
        </div>
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80">
          <div className="text-[11px] text-slate-500">Sisa Hutang (AP)</div>
          <div className="text-lg font-extrabold text-amber-600 mt-1.5">{formatIDR(kpi.apTotal)}</div>
          <div className="text-[10px] text-slate-400 mt-1">
            Sup {formatShortIDR(kpi.apSup)} · Eksp {formatShortIDR(kpi.apEks)}
          </div>
        </div>
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80">
          <div className="text-[11px] text-slate-500">Valuasi Stok Gudang</div>
          <div className="text-lg font-extrabold text-slate-900 mt-1.5">{formatIDR(kpi.stockSell)}</div>
          <div className="text-[10px] text-slate-400 mt-1">
            HPP {formatShortIDR(kpi.stockHPP)} · {kpi.skuCount} SKU
          </div>
        </div>
      </div>

      {/* REPORT SUB-TABS & FILTER CARD */}
      <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80 space-y-3">
        <div className="inline-flex flex-wrap bg-slate-100 p-1 rounded-xl gap-1">
          {tabs.map((t) => (
            <button
              key={t.k}
              onClick={() => setTab(t.k)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                tab === t.k ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {t.l}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={salesFilter}
            onChange={(e) => setSalesFilter(e.target.value)}
            className="px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
          >
            <option value="ALL">Semua Sales</option>
            {salesTeam.map((s) => (
              <option key={s.id} value={String(s.id)}>
                {s.name}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="px-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-white"
          />
          <span className="text-xs text-slate-400">s/d</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="px-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-white"
          />
          {(salesFilter !== "ALL" || startDate || endDate) && (
            <button
              onClick={() => {
                setSalesFilter("ALL");
                setStartDate("");
                setEndDate("");
              }}
              className="text-xs font-semibold text-sky-600 hover:underline px-2"
            >
              Reset Filter
            </button>
          )}
        </div>
      </div>

      {/* REPORT DATA TABLE */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden">
        <div className="overflow-x-auto">
          {tab === "rekap_po" && (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200/70 text-[11px] font-semibold text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">No. PO &amp; Tanggal</th>
                  <th className="px-4 py-3.5">Kios</th>
                  <th className="px-4 py-3.5">Pembuat PO &amp; Penagih</th>
                  <th className="px-4 py-3.5 text-right">Total PO</th>
                  <th className="px-4 py-3.5 text-right">Est. Laba Kotor</th>
                  <th className="px-4 py-3.5 text-right">Terbayar</th>
                  <th className="px-4 py-3.5 text-right">Sisa Piutang</th>
                  <th className="px-5 py-3.5">Status &amp; Lokasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOrders.map((o) => {
                  const paid = o.paid_amount || 0;
                  const rem = o.remaining_amount ?? Math.max(0, o.subtotal - paid);
                  const marginPct = o.subtotal > 0 ? Math.round((o.estimated_profit / o.subtotal) * 100) : 0;
                  const collectors = Array.from(new Set((o.payments || []).map((p: any) => p.receiver_name).filter(Boolean)));
                  const lat = o.delivery_lat || o.latitude || -6.2654;
                  const lng = o.delivery_lng || o.longitude || 107.5582;

                  return (
                    <tr key={o.id} className="hover:bg-slate-50/60 align-top">
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <div className="font-bold text-slate-900">{o.order_no}</div>
                        <div className="text-[11px] text-slate-400">
                          {formatDate(o.order_date)} · {o.payment_term_days > 0 ? `Tempo ${o.payment_term_days} Hari` : "Tunai"}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-bold text-slate-900">{o.kiosk?.name || "-"}</div>
                        <div className="text-[11px] text-slate-400">{o.kiosk?.city || "-"}</div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="text-slate-700 font-semibold">PO: {o.sales?.name || "-"}</div>
                        <div className="text-[11px] text-slate-400">
                          Penagih: {collectors.length ? collectors.join(", ") : "-"}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right font-bold text-slate-900 whitespace-nowrap">
                        {formatIDR(o.subtotal)}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="font-bold text-emerald-600">{formatIDR(o.estimated_profit)}</div>
                        <div className="text-[10px] text-slate-400">
                          {marginPct}% · HPP {formatShortIDR(o.total_hpp)}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-emerald-600 whitespace-nowrap">
                        {formatIDR(paid)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-bold text-slate-900 whitespace-nowrap">
                        {formatIDR(rem)}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <div className="font-bold text-slate-800 capitalize">
                          {o.payment_status === "lunas"
                            ? "Lunas"
                            : o.payment_status === "parsial"
                            ? "Parsial"
                            : "Menunggu"}{" "}
                          · {o.shipping_status}
                        </div>
                        <a
                          href={`https://maps.google.com/?q=${lat},${lng}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-sky-600 hover:underline mt-0.5"
                        >
                          <ExternalLink className="w-3 h-3" /> Lihat Peta
                        </a>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {tab === "aging_ar" && (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200/70 text-[11px] font-semibold text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">No. PO</th>
                  <th className="px-4 py-3.5">Kios</th>
                  <th className="px-4 py-3.5">Jatuh Tempo</th>
                  <th className="px-4 py-3.5 text-right">Total PO</th>
                  <th className="px-4 py-3.5 text-right">Sisa Piutang (AR)</th>
                  <th className="px-5 py-3.5">Kategori Aging</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOrders
                  .filter((o) => (o.remaining_amount ?? o.subtotal - (o.paid_amount || 0)) > 0)
                  .map((o) => {
                    const rem = o.remaining_amount ?? Math.max(0, o.subtotal - (o.paid_amount || 0));
                    const od = getOverdueDays(o.due_date);
                    return (
                      <tr key={o.id} className="hover:bg-slate-50/60">
                        <td className="px-5 py-3.5 font-bold text-slate-900">{o.order_no}</td>
                        <td className="px-4 py-3.5">{o.kiosk?.name || "-"}</td>
                        <td className="px-4 py-3.5 text-slate-500">{formatDate(o.due_date)}</td>
                        <td className="px-4 py-3.5 text-right">{formatIDR(o.subtotal)}</td>
                        <td className="px-4 py-3.5 text-right font-bold text-rose-600">{formatIDR(rem)}</td>
                        <td className="px-5 py-3.5 font-bold">
                          {od > 30 ? (
                            <span className="text-rose-600">Telat &gt;30 Hari ({od}h)</span>
                          ) : od > 0 ? (
                            <span className="text-amber-600">Telat 1–30 Hari ({od}h)</span>
                          ) : (
                            <span className="text-sky-600">Lancar</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          )}

          {tab === "cash_in" && (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200/70 text-[11px] font-semibold text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Waktu Bayar</th>
                  <th className="px-4 py-3.5">No. PO &amp; Kios</th>
                  <th className="px-4 py-3.5">Penerima</th>
                  <th className="px-4 py-3.5">Metode</th>
                  <th className="px-4 py-3.5 text-right">Nominal</th>
                  <th className="px-5 py-3.5 text-right">Sisa Setelah Bayar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {allPayments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3.5 text-slate-500">{formatDate(p.paid_at)}</td>
                    <td className="px-4 py-3.5">
                      <div className="font-bold text-slate-900">{p.order_no}</div>
                      <div className="text-[11px] text-slate-400">{p.kiosk_name}</div>
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-slate-800">{p.receiver_name}</td>
                    <td className="px-4 py-3.5">{p.payment_method}</td>
                    <td className="px-4 py-3.5 text-right font-extrabold text-emerald-600">+{formatIDR(p.amount)}</td>
                    <td className="px-5 py-3.5 text-right font-semibold">{formatIDR(p.balance_after)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === "hutang_ap" && (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200/70 text-[11px] font-semibold text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">No. Tagihan</th>
                  <th className="px-4 py-3.5">Vendor &amp; Kategori</th>
                  <th className="px-4 py-3.5">Jatuh Tempo</th>
                  <th className="px-4 py-3.5 text-right">Total</th>
                  <th className="px-4 py-3.5 text-right">Sisa Hutang</th>
                  <th className="px-5 py-3.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAP.map((ap) => (
                  <tr key={ap.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3.5 font-bold text-slate-900">{ap.bill_no}</td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-slate-800">{ap.vendor?.name || "-"}</div>
                      <div className="text-[11px] text-slate-400 uppercase">{ap.vendor_type}</div>
                    </td>
                    <td className="px-4 py-3.5 text-slate-500">{formatDate(ap.due_date)}</td>
                    <td className="px-4 py-3.5 text-right">{formatIDR(ap.amount)}</td>
                    <td className="px-4 py-3.5 text-right font-bold text-rose-600">{formatIDR(ap.remaining)}</td>
                    <td className="px-5 py-3.5 capitalize font-semibold">{ap.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === "stok_valuasi" && (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200/70 text-[11px] font-semibold text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">SKU &amp; Produk</th>
                  <th className="px-4 py-3.5">Kategori</th>
                  <th className="px-4 py-3.5 text-right">Stok</th>
                  <th className="px-4 py-3.5 text-right">Valuasi HPP</th>
                  <th className="px-4 py-3.5 text-right">Valuasi Jual</th>
                  <th className="px-5 py-3.5 text-right">Potensi Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((p) => {
                  const vHPP = (p.hpp || 0) * (p.stock || 0);
                  const vSell = (p.sell_price || 0) * (p.stock || 0);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3.5">
                        <div className="font-bold text-slate-900">{p.name}</div>
                        <div className="font-mono text-[10px] text-slate-400">{p.sku}</div>
                      </td>
                      <td className="px-4 py-3.5">{p.category}</td>
                      <td className="px-4 py-3.5 text-right font-bold">
                        {p.stock} {p.unit}
                      </td>
                      <td className="px-4 py-3.5 text-right text-slate-600">{formatIDR(vHPP)}</td>
                      <td className="px-4 py-3.5 text-right font-bold text-slate-900">{formatIDR(vSell)}</td>
                      <td className="px-5 py-3.5 text-right font-extrabold text-emerald-600">
                        {formatIDR(vSell - vHPP)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {tab === "log_lokasi" && (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200/70 text-[11px] font-semibold text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Tanggal</th>
                  <th className="px-4 py-3.5">No. PO &amp; Kios</th>
                  <th className="px-4 py-3.5">Sales</th>
                  <th className="px-4 py-3.5">Koordinat GPS</th>
                  <th className="px-5 py-3.5">Bukti Surat Jalan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOrders.map((o) => {
                  const lat = o.delivery_lat || o.latitude || -6.2654;
                  const lng = o.delivery_lng || o.longitude || 107.5582;
                  return (
                    <tr key={o.id} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3.5 text-slate-500">{formatDate(o.order_date)}</td>
                      <td className="px-4 py-3.5">
                        <div className="font-bold text-slate-900">{o.order_no}</div>
                        <div className="text-[11px] text-slate-400">{o.kiosk?.name || "-"}</div>
                      </td>
                      <td className="px-4 py-3.5 font-semibold">{o.sales?.name || "-"}</td>
                      <td className="px-4 py-3.5">
                        <a
                          href={`https://maps.google.com/?q=${lat},${lng}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-sky-600 hover:underline font-mono text-[11px]"
                        >
                          <ExternalLink className="w-3 h-3" /> {Number(lat).toFixed(4)}, {Number(lng).toFixed(4)}
                        </a>
                      </td>
                      <td className="px-5 py-3.5">
                        {o.delivery_photo_url ? (
                          <a
                            href={o.delivery_photo_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-emerald-600 font-semibold hover:underline"
                          >
                            Lihat Foto Surat Jalan
                          </a>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
