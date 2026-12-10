"use client";

import { useMemo, useState } from "react";
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Lock,
  MapPin,
  Plus,
  Search,
  Truck,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { formatDate, formatIDR, formatShortIDR } from "@/lib/format";
import OrderDetailModal from "@/components/OrderDetailModal";

type FilterTab = "semua" | "menunggu" | "belum_lunas" | "parsial" | "lunas" | "dibatalkan";

function getOverdueDays(order: any): number {
  if (!order.due_date || order.payment_status === "lunas" || order.payment_status === "dibatalkan") return 0;
  const due = new Date(order.due_date).getTime();
  const diff = Math.floor((Date.now() - due) / (1000 * 60 * 60 * 24));
  return diff > 0 ? diff : 0;
}

function getPaymentLabel(order: any): { text: string; cls: string; darkBadge: string } {
  const overdue = getOverdueDays(order);
  switch (order.payment_status) {
    case "lunas":
      return { text: "Lunas", cls: "text-emerald-600", darkBadge: "bg-emerald-500/20 text-emerald-300" };
    case "parsial":
      return overdue > 0
        ? { text: `Parsial · Telat ${overdue}h`, cls: "text-rose-600", darkBadge: "bg-rose-500/25 text-rose-200" }
        : { text: "Parsial", cls: "text-amber-600", darkBadge: "bg-amber-500/20 text-amber-200" };
    case "dibatalkan":
      return { text: "Dibatalkan", cls: "text-slate-400", darkBadge: "bg-slate-600 text-slate-200" };
    case "menunggu":
      return { text: "Menunggu", cls: "text-sky-600", darkBadge: "bg-sky-500/20 text-sky-200" };
    default:
      return overdue > 0
        ? { text: `Belum Lunas · Telat ${overdue}h`, cls: "text-rose-600", darkBadge: "bg-rose-500/25 text-rose-200" }
        : { text: "Belum Lunas", cls: "text-amber-600", darkBadge: "bg-amber-500/20 text-amber-200" };
  }
}

export default function OrdersView({
  orders,
  salesTeam,
  userRole,
  onOpenCreatePO,
  onGoToSales,
  onRefresh,
  onNotify,
}: {
  orders: any[];
  salesTeam: any[];
  userRole?: string;
  onOpenCreatePO: () => void;
  onGoToSales: () => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}) {
  const [filterTab, setFilterTab] = useState<FilterTab>("semua");
  const [search, setSearch] = useState("");

  // Detail & Riwayat Modal
  const [detailOrder, setDetailOrder] = useState<any | null>(null);

  // Inline Panel: Konfirmasi Pengiriman & Surat Jalan (Screenshots 5 & 6)
  const [deliveryOrder, setDeliveryOrder] = useState<any | null>(null);
  const [delNotes, setDelNotes] = useState("");
  const [delPayAmount, setDelPayAmount] = useState("0");
  const [delPayMethod, setDelPayMethod] = useState("Tunai (Uang Cash)");
  const [delPayNotes, setDelPayNotes] = useState("");
  const [delGPS, setDelGPS] = useState<{ lat: number; lng: number } | null>(null);
  const [delPhoto, setDelPhoto] = useState<File | null>(null);
  const [delPhotoPreview, setDelPhotoPreview] = useState<string | null>(null);
  const [delBusy, setDelBusy] = useState(false);

  // Inline Panel: Pembatalan PO (Otorisasi Manager / Direktur)
  const [cancelOrder, setCancelOrder] = useState<any | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelBusy, setCancelBusy] = useState(false);

  // Compute Target Sales summary
  const totalTarget = useMemo(
    () => salesTeam.reduce((acc, s) => acc + (s.monthly_target || 0), 0) || 315000000,
    [salesTeam]
  );
  const totalAchieved = useMemo(
    () => orders.filter((o) => o.payment_status !== "dibatalkan").reduce((acc, o) => acc + (o.subtotal || 0), 0),
    [orders]
  );
  const teamPct = totalTarget > 0 ? ((totalAchieved / totalTarget) * 100).toFixed(1) : "0.0";

  // Filtered orders
  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (filterTab !== "semua" && o.payment_status !== filterTab) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const collectors = (o.payments || []).map((p: any) => p.receiver_name).join(" ").toLowerCase();
        const hay = `${o.order_no} ${o.kiosk?.name || ""} ${o.kiosk?.city || ""} ${o.sales?.name || ""} ${collectors}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, filterTab, search]);

  const handleShippingChange = async (orderId: number, shippingStatus: string) => {
    try {
      await apiFetch(`/api/v1/orders/${orderId}/shipping`, {
        method: "PATCH",
        body: JSON.stringify({ shipping_status: shippingStatus }),
      });
      onNotify(`Status kirim diperbarui ke: ${shippingStatus}`);
      await onRefresh();
    } catch (e: any) {
      onNotify("Gagal ubah status kirim: " + e.message);
    }
  };

  const openCancelPanel = (order: any) => {
    setDeliveryOrder(null);
    setCancelOrder(order);
    setCancelReason("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleConfirmCancelOrder = async () => {
    if (!cancelOrder || !cancelReason.trim()) return;
    setCancelBusy(true);
    try {
      await apiFetch(`/api/v1/orders/${cancelOrder.id}/cancel`, {
        method: "POST",
        body: JSON.stringify({ reason: cancelReason.trim() }),
      });
      onNotify(`PO ${cancelOrder.order_no} dibatalkan & stok gudang otomatis dikembalikan.`);
      setCancelOrder(null);
      setCancelReason("");
      await onRefresh();
    } catch (e: any) {
      onNotify("Gagal membatalkan PO: " + e.message);
    } finally {
      setCancelBusy(false);
    }
  };

  const openDeliveryPanel = (order: any) => {
    setCancelOrder(null);
    setDeliveryOrder(order);
    setDelNotes("");
    setDelPayAmount("0");
    setDelPayMethod("Tunai (Uang Cash)");
    setDelPayNotes("");
    setDelGPS(null);
    setDelPhoto(null);
    setDelPhotoPreview(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const captureGPS = () => {
    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setDelGPS({ lat: pos.coords.latitude, lng: pos.coords.longitude });
          onNotify("Lokasi GPS realtime berhasil direkam.");
        },
        () => {
          // Graceful fallback on desktop without GPS sensor
          setDelGPS({ lat: deliveryOrder?.latitude || -6.2654, lng: deliveryOrder?.longitude || 107.5582 });
          onNotify("Lokasi GPS direkam (koordinat lokasi kios).");
        },
        { timeout: 5000 }
      );
    } else {
      setDelGPS({ lat: deliveryOrder?.latitude || -6.2654, lng: deliveryOrder?.longitude || 107.5582 });
    }
  };

  const handlePhotoChange = (file: File | null) => {
    setDelPhoto(file);
    if (file) {
      setDelPhotoPreview(URL.createObjectURL(file));
    } else {
      setDelPhotoPreview(null);
    }
  };

  const canConfirmDelivery = Boolean(delNotes.trim() && delGPS && delPhoto);

  const handleConfirmDelivery = async () => {
    if (!deliveryOrder || !canConfirmDelivery || !delPhoto || !delGPS) return;
    setDelBusy(true);
    try {
      const fd = new FormData();
      fd.append("delivery_notes", delNotes.trim());
      fd.append("delivery_lat", String(delGPS.lat));
      fd.append("delivery_lng", String(delGPS.lng));
      fd.append("photo", delPhoto);
      const amt = parseFloat(delPayAmount) || 0;
      if (amt > 0) {
        fd.append("payment_amount", String(amt));
        fd.append("payment_method", delPayMethod.includes("Tunai") ? "Tunai" : "Transfer Bank");
        fd.append("payment_notes", delPayNotes);
      }
      await apiFetch(`/api/v1/orders/${deliveryOrder.id}/complete-delivery`, {
        method: "POST",
        body: fd,
      });
      onNotify(`Pengiriman ${deliveryOrder.order_no} dikonfirmasi Selesai beserta foto surat jalan.`);
      setDeliveryOrder(null);
      await onRefresh();
    } catch (e: any) {
      onNotify("Gagal konfirmasi pengiriman: " + e.message);
    } finally {
      setDelBusy(false);
    }
  };

  const delRemaining = deliveryOrder ? Math.max(0, (deliveryOrder.remaining_amount ?? deliveryOrder.subtotal) - (parseFloat(delPayAmount) || 0)) : 0;
  const delAutoPayStatus =
    deliveryOrder && delRemaining <= 0
      ? "Lunas"
      : (parseFloat(delPayAmount) || 0) > 0 || (deliveryOrder?.paid_amount || 0) > 0
      ? "Parsial"
      : "Belum Lunas";

  return (
    <div className="space-y-5">
      {/* HEADER BAR */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl lg:text-3xl font-bold text-slate-900 tracking-tight">
            Pesanan (PO) &amp; Target Sales
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Buat Purchase Order kios tani lintas sales dengan tracking target bulanan, cek limit kredit, lokasi realtime, dan preview riwayat bayar sampai lunas.
          </p>
        </div>
        <button
          onClick={onOpenCreatePO}
          className="px-4 py-2.5 bg-[#0B1628] hover:bg-slate-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm"
        >
          <Plus className="w-4 h-4" /> Buat PO Baru
        </button>
      </div>

      {/* TARGET SALES BULANAN (TIM AKTIF) */}
      <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200/80 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold tracking-wider uppercase text-sky-600">
              Target Sales Bulanan (Tim Aktif)
            </div>
            <div className="flex flex-wrap items-baseline gap-2 mt-1">
              <span className="text-2xl font-extrabold text-slate-900">{formatIDR(totalAchieved)}</span>
              <span className="text-xs text-slate-500">dari target {formatIDR(totalTarget)}</span>
              <span className="text-xs font-bold text-emerald-600">· {teamPct}%</span>
            </div>
          </div>
          <button
            onClick={onGoToSales}
            className="px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl text-xs font-semibold text-slate-700 flex items-center gap-1.5"
          >
            Tim Sales <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-sky-500 via-cyan-500 to-emerald-500 transition-all"
            style={{ width: `${Math.min(100, Number(teamPct))}%` }}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {salesTeam.map((s) => {
            const pct = s.monthly_target > 0 ? ((s.omzet_month / s.monthly_target) * 100).toFixed(1) : "0.0";
            return (
              <div
                key={s.id}
                className="bg-slate-50/80 border border-slate-200/70 rounded-xl px-4 py-3 flex items-center justify-between"
              >
                <div>
                  <div className="text-xs font-bold text-slate-900">{s.name}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {formatShortIDR(s.omzet_month)} / {formatShortIDR(s.monthly_target)}
                  </div>
                </div>
                <div className="text-xs font-extrabold text-emerald-600">{pct}%</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* INLINE PANEL: PEMBATALAN PO · OTORISASI MANAGER / DIREKTUR */}
      {cancelOrder && (
        <div className="bg-white rounded-2xl p-6 shadow-md border border-slate-200 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold tracking-wider uppercase text-rose-600">
                Pembatalan PO · Otorisasi Manager / Direktur
              </div>
              <h2 className="text-base font-bold text-slate-900 mt-0.5">
                Batalkan {cancelOrder.order_no} — {cancelOrder.kiosk?.name || "-"}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Stok gudang akan dikembalikan otomatis, plafon kredit kios dipulihkan, dan PO ini dikeluarkan dari omzet &amp; target sales.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCancelOrder(null)}
              className="px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Batal
            </button>
          </div>

          <div className="bg-slate-50/80 border border-slate-200/80 rounded-2xl p-4 space-y-2.5">
            <div className="text-xs font-semibold text-slate-700">
              Stok produk yang akan otomatis dikembalikan ke gudang:
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {(cancelOrder.items || []).map((it: any) => (
                <div
                  key={it.id}
                  className="bg-white border border-slate-200/80 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2"
                >
                  <span className="text-xs font-bold text-slate-800">{it.product_name}</span>
                  <span className="text-xs font-mono font-bold text-emerald-600 whitespace-nowrap">
                    +{it.qty} {it.unit}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Alasan Pembatalan PO (Wajib untuk Audit Log)
            </label>
            <input
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Contoh: Kios menjadwal ulang musim tanam / revisi item PO"
              className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-rose-400"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setCancelOrder(null)}
              className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl"
            >
              Tutup
            </button>
            <button
              type="button"
              disabled={!cancelReason.trim() || cancelBusy}
              onClick={handleConfirmCancelOrder}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:bg-rose-300 text-white text-xs font-bold rounded-xl shadow-sm transition"
            >
              {cancelBusy ? "Memproses..." : "Konfirmasi Batalkan PO & Kembalikan Stok"}
            </button>
          </div>
        </div>
      )}

      {/* INLINE PANEL: KONFIRMASI PENGIRIMAN & SURAT JALAN (Screenshots 5 & 6) */}
      {deliveryOrder && (
        <div className="bg-white rounded-2xl p-6 shadow-md border border-slate-200 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Konfirmasi Pengiriman &amp; Surat Jalan — {deliveryOrder.order_no}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {deliveryOrder.kiosk?.name} ({deliveryOrder.kiosk?.city}) · Rekam lokasi realtime &amp; unggah foto surat jalan untuk membuka tombol konfirmasi.
              </p>
            </div>
            <button
              onClick={() => setDeliveryOrder(null)}
              className="px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Batal
            </button>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Penjelasan / Catatan Pengiriman Sampai (Wajib)
            </label>
            <textarea
              rows={2}
              value={delNotes}
              onChange={(e) => setDelNotes(e.target.value)}
              placeholder="Contoh: Barang diterima langsung oleh Pak Dedi di gudang kios, jumlah sak lengkap & kondisi kemasan baik."
              className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-sky-400"
            />
          </div>

          {/* Pembayaran di Lokasi (Opsional) */}
          <div className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-slate-800">
                  Pembayaran di Lokasi Saat Barang Sampai (Opsional)
                </div>
                <div className="text-[11px] text-slate-500">
                  Isi nominal jika kios langsung membayar (transfer / tunai) saat barang tiba. Biarkan Rp 0 jika kios mengambil tempo.
                </div>
              </div>
              <div className="text-xs font-bold text-slate-800">
                Sisa PO: {formatIDR(deliveryOrder.remaining_amount ?? deliveryOrder.subtotal)}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Nominal Bayar di Lokasi (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  value={delPayAmount}
                  onChange={(e) => setDelPayAmount(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
                />
                <div className="flex gap-1.5 mt-1.5">
                  <button
                    type="button"
                    onClick={() => setDelPayAmount("0")}
                    className="px-2 py-0.5 text-[10px] font-semibold bg-white border border-slate-200 rounded-md hover:bg-slate-100"
                  >
                    Tempo (Rp 0)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDelPayAmount(String(Math.round((deliveryOrder.remaining_amount ?? deliveryOrder.subtotal) / 2)))
                    }
                    className="px-2 py-0.5 text-[10px] font-semibold bg-white border border-slate-200 rounded-md hover:bg-slate-100"
                  >
                    Bayar 50%
                  </button>
                  <button
                    type="button"
                    onClick={() => setDelPayAmount(String(deliveryOrder.remaining_amount ?? deliveryOrder.subtotal))}
                    className="px-2 py-0.5 text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-md hover:bg-emerald-100"
                  >
                    Lunas Penuh
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Metode Pembayaran</label>
                <select
                  value={delPayMethod}
                  onChange={(e) => setDelPayMethod(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
                >
                  <option>Tunai (Uang Cash)</option>
                  <option>Transfer Bank</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Catatan Pembayaran (Opsional)
                </label>
                <input
                  value={delPayNotes}
                  onChange={(e) => setDelPayNotes(e.target.value)}
                  placeholder="Contoh: Transfer BCA a.n. Pak Dedi / uang tunai"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
                />
              </div>
            </div>

            <div className="text-[11px] text-slate-600">
              Status bayar otomatis setelah konfirmasi: <b className="text-slate-900">{delAutoPayStatus}</b>
            </div>
          </div>

          {/* 2-Column Required Verifications: GPS + Photo */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="border border-slate-200 rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">1. Rekam Lokasi Realtime (GPS)</span>
                <span className={`text-[11px] font-semibold ${delGPS ? "text-emerald-600" : "text-amber-600"}`}>
                  {delGPS ? "Terekam ✓" : "Wajib diklik"}
                </span>
              </div>
              <button
                type="button"
                onClick={captureGPS}
                className="px-4 py-2 bg-[#0B1628] hover:bg-slate-800 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5"
              >
                <MapPin className="w-3.5 h-3.5" /> Ambil Lokasi Realtime
              </button>
              <p className="text-[11px] text-slate-500">
                {delGPS
                  ? `Koordinat terekam: (${delGPS.lat.toFixed(4)}, ${delGPS.lng.toFixed(4)})`
                  : "Mencatat posisi realtime saat transaksi dibuat (baik di lokasi kios maupun di kantor)."}
              </p>
            </div>

            <div className="border border-slate-200 rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">2. Foto Bukti (Surat Jalan)</span>
                <span className={`text-[11px] font-semibold ${delPhoto ? "text-emerald-600" : "text-amber-600"}`}>
                  {delPhoto ? "Terunggah ✓" : "Wajib diunggah"}
                </span>
              </div>
              <label className="inline-flex items-center gap-1.5 px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-xl cursor-pointer">
                <Camera className="w-3.5 h-3.5" /> Pilih / Ambil Foto Surat Jalan
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handlePhotoChange(e.target.files?.[0] || null)}
                />
              </label>
              {delPhotoPreview ? (
                <div className="flex items-center gap-2 pt-1">
                  <img src={delPhotoPreview} alt="Preview Surat Jalan" className="w-12 h-12 rounded-lg object-cover border" />
                  <span className="text-[11px] text-emerald-700 font-medium truncate">{delPhoto?.name}</span>
                </div>
              ) : (
                <p className="text-[11px] text-slate-500">
                  Unggah foto surat jalan (otomatis diberi stempel waktu &amp; lokasi realtime).
                </p>
              )}
            </div>
          </div>

          {!canConfirmDelivery ? (
            <div className="bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium px-4 py-3 rounded-xl text-center">
              Tombol konfirmasi terkunci — lengkapi: Penjelasan pengiriman sampai + Klik &quot;Ambil Lokasi Realtime&quot; + Unggah foto bukti transaksi.
            </div>
          ) : (
            <button
              type="button"
              onClick={handleConfirmDelivery}
              disabled={delBusy}
              className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-2 shadow-sm"
            >
              <CheckCircle2 className="w-4 h-4" />
              {delBusy ? "Menyimpan Konfirmasi..." : "Konfirmasi Pengiriman Selesai & Simpan Surat Jalan"}
            </button>
          )}
        </div>
      )}

      {/* FILTER TABS & SEARCH BAR */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 bg-slate-200/70 p-1 rounded-xl">
          {(
            [
              { key: "semua", label: "Semua" },
              { key: "menunggu", label: "Menunggu" },
              { key: "belum_lunas", label: "Belum Lunas" },
              { key: "parsial", label: "Parsial" },
              { key: "lunas", label: "Lunas" },
              { key: "dibatalkan", label: "Dibatalkan" },
            ] as { key: FilterTab; label: string }[]
          ).map((t) => (
            <button
              key={t.key}
              onClick={() => setFilterTab(t.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                filterTab === t.key ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari no. PO, kios, pembuat PO, penagih..."
            className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-sky-400"
          />
        </div>
      </div>

      {/* 6-COLUMN TABLE (Screenshots 1, 4, 7) */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50/90 border-b border-slate-200/70 text-[11px] font-semibold text-slate-500">
              <tr>
                <th className="px-5 py-3.5">No. PO &amp; Tempo</th>
                <th className="px-4 py-3.5">Kios, Pembuat PO &amp; Penagih</th>
                <th className="px-4 py-3.5">Item Produk &amp; Bukti</th>
                <th className="px-4 py-3.5 text-right">Total &amp; Terbayar</th>
                <th className="px-4 py-3.5">Status Bayar &amp; Kirim</th>
                <th className="px-5 py-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredOrders.map((o) => {
                const payBadge = getPaymentLabel(o);
                const collectors = Array.from(
                  new Set((o.payments || []).map((p: any) => p.receiver_name).filter(Boolean))
                );
                const lat = o.delivery_lat || o.latitude || -6.2654;
                const lng = o.delivery_lng || o.longitude || 107.5582;
                const isCancelled = o.payment_status === "dibatalkan";
                const canFinish = !isCancelled && o.shipping_status !== "selesai";
                const canCancel =
                  !isCancelled &&
                  (o.payment_status === "menunggu" || o.payment_status === "belum_lunas") &&
                  (o.paid_amount || 0) === 0;

                return (
                  <tr key={o.id} className="hover:bg-slate-50/60 align-top">
                    {/* 1. No. PO & Tempo */}
                    <td className="px-5 py-4 whitespace-nowrap">
                      <div className="font-bold text-slate-900 text-xs">{o.order_no}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {formatDate(o.order_date)} · {o.payment_term_days > 0 ? `Tempo ${o.payment_term_days} Hari` : "Tunai"}
                      </div>
                      <div className="text-[11px] text-slate-400">Tempo: {formatDate(o.due_date || o.order_date)}</div>
                    </td>

                    {/* 2. Kios, Pembuat PO & Penagih */}
                    <td className="px-4 py-4 min-w-[230px]">
                      <div className="font-bold text-slate-900">{o.kiosk?.name || "-"}</div>
                      <div className="text-[11px] text-slate-600 mt-0.5">
                        {o.kiosk?.city || "-"} · PO oleh <b className="text-slate-800">{o.sales?.name || "-"}</b>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Penagih: <b className="text-slate-700">{collectors.length > 0 ? collectors.join(", ") : o.sales?.name || "-"}</b>
                      </div>
                      {o.expedition_name && (
                        <div className="text-[11px] text-sky-600 mt-1 flex items-center gap-1">
                          <Truck className="w-3 h-3 shrink-0" />
                          <span>
                            {o.expedition_name} · {o.expedition_ref} ({formatIDR(o.expedition_cost)})
                          </span>
                        </div>
                      )}
                      <a
                        href={`https://maps.google.com/?q=${lat},${lng}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-sky-600 hover:underline mt-1"
                      >
                        <ExternalLink className="w-3 h-3" /> Lihat Peta ({Number(lat).toFixed(4)}, {Number(lng).toFixed(4)})
                      </a>
                    </td>

                    {/* 3. Item Produk & Bukti */}
                    <td className="px-4 py-4 min-w-[180px]">
                      <div className="space-y-1">
                        {(o.items || []).map((it: any) => (
                          <div key={it.id} className="text-[11px] text-slate-700">
                            <span className="font-semibold text-slate-800">{it.product_name}</span> × {it.qty}
                          </div>
                        ))}
                      </div>
                      {o.delivery_photo_url && (
                        <a
                          href={o.delivery_photo_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 mt-1.5 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200"
                        >
                          <Camera className="w-3 h-3" /> Foto Surat Jalan
                        </a>
                      )}
                    </td>

                    {/* 4. Total & Terbayar */}
                    <td className="px-4 py-4 text-right whitespace-nowrap">
                      <div className="font-bold text-slate-900">{formatIDR(o.subtotal)}</div>
                      {(o.paid_amount || 0) > 0 && (
                        <div className="text-[11px] font-semibold text-emerald-600 mt-0.5">
                          Bayar: {formatIDR(o.paid_amount)} ({(o.payments || []).length}×)
                        </div>
                      )}
                      {(o.remaining_amount ?? o.subtotal) > 0 && (
                        <div className="text-[11px] text-slate-500">
                          Sisa: {formatIDR(o.remaining_amount ?? o.subtotal)}
                        </div>
                      )}
                    </td>

                    {/* 5. Status Bayar & Kirim (Screenshot 4) */}
                    <td className="px-4 py-4 whitespace-nowrap">
                      <div className={`text-xs font-bold mb-1.5 ${payBadge.cls}`}>{payBadge.text}</div>
                      <select
                        disabled={isCancelled}
                        value={o.shipping_status || "menunggu"}
                        onChange={(e) => handleShippingChange(o.id, e.target.value)}
                        className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-[11px] font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-400"
                      >
                        <option value="menunggu">Kirim: Menunggu</option>
                        <option value="diproses">Kirim: Diproses</option>
                        <option value="dikirim">Kirim: Dikirim</option>
                        <option value="selesai">Kirim: Selesai</option>
                      </select>
                    </td>

                    {/* 6. Aksi (Screenshot 7) */}
                    <td className="px-5 py-4 text-right whitespace-nowrap">
                      <div className="inline-flex flex-col items-end gap-1.5">
                        <button
                          onClick={() => setDetailOrder(o)}
                          className="px-3.5 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 rounded-xl text-xs font-semibold transition"
                        >
                          Detail &amp; Riwayat
                        </button>
                        {canFinish && (
                          <button
                            onClick={() => openDeliveryPanel(o)}
                            className="px-3.5 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold transition"
                          >
                            Selesai &amp; Foto
                          </button>
                        )}
                        {canCancel && userRole !== "sales" && (
                          <button
                            onClick={() => openCancelPanel(o)}
                            className="px-3.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-xl text-xs font-semibold transition"
                          >
                            Batalkan PO
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredOrders.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-slate-400 text-xs">
                    Tidak ada pesanan yang cocok dengan filter / pencarian.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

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
    </div>
  );
}