"use client";

import { useMemo, useState } from "react";
import { Plus, Search, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { formatDate, formatIDR } from "@/lib/format";
import OrderDetailModal from "@/components/OrderDetailModal";

export default function KiosView({
  kiosks,
  orders,
  onRefresh,
  onNotify,
}: {
  kiosks: any[];
  orders: any[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}) {
  const [search, setSearch] = useState("");

  // Inline Form: Edit / Tambah Kios & Limit Kredit (Image 5)
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [area, setArea] = useState("");
  const [address, setAddress] = useState("");
  const [creditLimit, setCreditLimit] = useState("80000000");
  const [busy, setBusy] = useState(false);

  // Popup Modal: Riwayat Toko (Image 2) -> Detail & Riwayat PO (Images 3 & 4)
  const [historyKiosk, setHistoryKiosk] = useState<any | null>(null);
  const [detailOrder, setDetailOrder] = useState<any | null>(null);

  // Live PO & AR computation per kiosk from orders
  const kioskStats = useMemo(() => {
    const map = new Map<
      number,
      { poCount: number; payCount: number; totalPO: number; totalPaid: number; arUsed: number; orders: any[] }
    >();
    for (const o of orders) {
      if (o.payment_status === "dibatalkan") continue;
      const cur = map.get(o.kiosk_id) || { poCount: 0, payCount: 0, totalPO: 0, totalPaid: 0, arUsed: 0, orders: [] };
      const paid = o.paid_amount || 0;
      const rem = o.remaining_amount ?? Math.max(0, (o.subtotal || 0) - paid);
      cur.poCount += 1;
      cur.payCount += (o.payments || []).length;
      cur.totalPO += o.subtotal || 0;
      cur.totalPaid += paid;
      cur.arUsed += rem;
      cur.orders.push(o);
      map.set(o.kiosk_id, cur);
    }
    return map;
  }, [orders]);

  const metrics = useMemo(() => {
    let totalLimit = 0;
    let totalARUsed = 0;
    for (const k of kiosks) {
      totalLimit += k.credit_limit || 0;
      const st = kioskStats.get(k.id);
      totalARUsed += st ? st.arUsed : k.ar_balance || 0;
    }
    return { count: kiosks.length, totalLimit, totalARUsed };
  }, [kiosks, kioskStats]);

  const filtered = useMemo(() => {
    if (!search.trim()) return kiosks;
    const q = search.toLowerCase();
    return kiosks.filter((k) =>
      `${k.name} ${k.owner_name || ""} ${k.city || ""} ${k.area || ""} ${k.address || ""}`.toLowerCase().includes(q)
    );
  }, [kiosks, search]);

  const openAddForm = () => {
    setEditingId(null);
    setName("");
    setOwnerName("");
    setPhone("");
    setCity("");
    setArea("");
    setAddress("");
    setCreditLimit("50000000");
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openEditForm = (k: any) => {
    setEditingId(k.id);
    setName(k.name || "");
    setOwnerName(k.owner_name || "");
    setPhone(k.phone || "");
    setCity(k.city || "");
    setArea(k.area || "");
    setAddress(k.address || "");
    setCreditLimit(String(k.credit_limit || 50000000));
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    const payload = {
      name: name.trim(),
      owner_name: ownerName.trim(),
      phone: phone.trim(),
      city: city.trim(),
      area: area.trim(),
      address: address.trim(),
      credit_limit: Number(creditLimit) || 50000000,
    };
    try {
      if (editingId) {
        await apiFetch(`/api/v1/kiosks/${editingId}`, { method: "PUT", body: JSON.stringify(payload) });
        onNotify(`Data kios ${payload.name} berhasil diperbarui.`);
      } else {
        await apiFetch("/api/v1/kiosks", { method: "POST", body: JSON.stringify(payload) });
        onNotify(`Kios baru ${payload.name} berhasil ditambahkan.`);
      }
      setShowForm(false);
      await onRefresh();
    } catch (err: any) {
      onNotify("Gagal menyimpan kios: " + err.message);
    } finally {
      setBusy(false);
    }
  };

  const activeHistoryStats = historyKiosk
    ? kioskStats.get(historyKiosk.id) || { poCount: 0, payCount: 0, totalPO: 0, totalPaid: 0, arUsed: 0, orders: [] }
    : null;

  return (
    <div className="space-y-5">
      {/* HEADER */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl lg:text-3xl font-bold text-slate-900 tracking-tight">Master Kios Tani</h1>
          <p className="text-sm text-slate-500 mt-1">
            Database kios mitra, plafon limit kredit, dan riwayat berbasis PO tiap kios (terbuka lintas sales).
          </p>
        </div>
        <button
          onClick={() => (showForm ? setShowForm(false) : openAddForm())}
          className="px-4 py-2.5 bg-[#0B1628] hover:bg-slate-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm"
        >
          {showForm ? (
            "Tutup Form Kios"
          ) : (
            <>
              <Plus className="w-4 h-4" /> Tambah Kios Baru
            </>
          )}
        </button>
      </div>

      {/* 3 KPI CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[#0B1628] text-white rounded-2xl p-5 shadow-md">
          <div className="text-xs text-slate-300">Total Kios Terdaftar</div>
          <div className="text-2xl font-extrabold mt-2">{metrics.count} Kios</div>
          <div className="text-[11px] text-slate-400 mt-1.5">
            Terbuka untuk ditangani seluruh sales (tanpa kunci wilayah/GPS)
          </div>
        </div>
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200/80">
          <div className="text-xs text-slate-500">Plafon Limit Kredit</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-2">{formatIDR(metrics.totalLimit)}</div>
        </div>
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200/80">
          <div className="text-xs text-slate-500">Piutang Terpakai</div>
          <div className="text-2xl font-extrabold text-amber-600 mt-2">{formatIDR(metrics.totalARUsed)}</div>
        </div>
      </div>

      {/* INLINE FORM: EDIT / TAMBAH DATA KIOS & LIMIT KREDIT (Image 5) */}
      {showForm && (
        <form
          onSubmit={handleSave}
          className="bg-white rounded-2xl p-6 shadow-md border border-slate-200 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {editingId ? "Edit Data Kios & Limit Kredit" : "Tambah Kios Baru & Limit Kredit"}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Semua sales dapat membuat PO maupun menerima pembayaran untuk kios ini — pembuat PO &amp; penerima tagihan tercatat otomatis.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Batal
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Nama Kios / Distributor</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="UD Tani Makmur Sejahtera"
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Nama Pemilik</label>
              <input
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="H. Dedi Kurniawan"
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">No. Telepon / WhatsApp</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0812-9001-2231"
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Kota / Kabupaten</label>
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Karawang"
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Area / Provinsi</label>
              <input
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="Banten & Jawa Barat"
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Alamat Lengkap Kios</label>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Jl. Raya Cilamaya No. 48, Karawang"
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Plafon Limit Kredit Tempo (Rp)</label>
              <input
                type="number"
                min={0}
                value={creditLimit}
                onChange={(e) => setCreditLimit(e.target.value)}
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 bg-[#0B1628] hover:bg-slate-800 text-white rounded-xl text-xs font-bold shadow-sm"
            >
              {busy ? "Menyimpan..." : editingId ? "Simpan Perubahan Kios" : "Simpan Kios Baru"}
            </button>
          </div>
        </form>
      )}

      {/* COUNT & SEARCH BAR */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-slate-500">Menampilkan {filtered.length} kios mitra Santani</div>
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama kios, pemilik, kota, atau area..."
            className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-sky-400"
          />
        </div>
      </div>

      {/* 5-COLUMN TABLE (Image 1) */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200/70 text-[11px] font-semibold text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Kios Tani &amp; Pemilik</th>
                <th className="px-4 py-3.5">Kota &amp; Area</th>
                <th className="px-4 py-3.5">Aktivitas PO &amp; Bayar</th>
                <th className="px-4 py-3.5 text-right">Piutang / Limit Kredit</th>
                <th className="px-5 py-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((k) => {
                const st = kioskStats.get(k.id) || { poCount: 0, payCount: 0, totalPO: 0, totalPaid: 0, arUsed: 0, orders: [] };
                const limit = k.credit_limit || 0;
                const used = st.arUsed;
                const remainingPlafon = Math.max(0, limit - used);
                const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
                const barColor = pct >= 85 ? "bg-rose-500" : pct >= 60 ? "bg-amber-500" : "bg-sky-500";

                return (
                  <tr key={k.id} className="hover:bg-slate-50/60 align-middle">
                    <td className="px-5 py-4">
                      <div className="font-bold text-slate-900 text-xs">{k.name}</div>
                      <div className="text-[11px] text-slate-600 mt-0.5">
                        {k.owner_name || "-"} · {k.phone || "-"}
                      </div>
                      <div className="text-[11px] text-slate-400">{k.address || "-"}</div>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-800">{k.city || "-"}</div>
                      <div className="text-[11px] text-slate-400">{k.area || "Indonesia"}</div>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <div className="font-bold text-slate-800">
                        {st.poCount} PO · {st.payCount} bayar
                      </div>
                      <div className="text-[11px] text-slate-400">Akses lintas sales aktif</div>
                    </td>
                    <td className="px-4 py-4 text-right min-w-[210px]">
                      <div className="text-xs">
                        <b className="text-slate-900">{formatIDR(used)}</b>{" "}
                        <span className="text-slate-400">/ {formatIDR(limit)}</span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden my-1.5">
                        <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Sisa plafon: <b className="text-emerald-600">{formatIDR(remainingPlafon)}</b>
                      </div>
                    </td>
                    <td className="px-5 py-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => setHistoryKiosk(k)}
                          className="px-3.5 py-1.5 bg-[#0B1628] hover:bg-slate-800 text-white rounded-xl text-xs font-semibold transition"
                        >
                          Riwayat Toko
                        </button>
                        <button
                          onClick={() => openEditForm(k)}
                          className="px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition"
                        >
                          Edit
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* POPUP MODAL: RIWAYAT TOKO (Image 2) */}
      {historyKiosk && activeHistoryStats && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px] z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="p-6 border-b border-slate-100 flex items-start justify-between gap-3">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-sky-600">Riwayat Toko</div>
                <h3 className="text-lg font-extrabold text-slate-900 mt-0.5">
                  {historyKiosk.name} — {historyKiosk.city}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {historyKiosk.owner_name} ({historyKiosk.phone}) · {historyKiosk.address}
                </p>
              </div>
              <button
                onClick={() => setHistoryKiosk(null)}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {/* 4 Mini Summary Cards */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="bg-slate-50 border border-slate-200/70 rounded-2xl p-3.5">
                  <div className="text-[11px] text-slate-500">Total Belanja PO</div>
                  <div className="text-sm font-extrabold text-slate-900 mt-1">
                    {formatIDR(activeHistoryStats.totalPO)}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{activeHistoryStats.poCount} PO aktif</div>
                </div>
                <div className="bg-slate-50 border border-slate-200/70 rounded-2xl p-3.5">
                  <div className="text-[11px] text-slate-500">Total Terbayar</div>
                  <div className="text-sm font-extrabold text-emerald-600 mt-1">
                    {formatIDR(activeHistoryStats.totalPaid)}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{activeHistoryStats.payCount} transaksi</div>
                </div>
                <div className="bg-slate-50 border border-slate-200/70 rounded-2xl p-3.5">
                  <div className="text-[11px] text-slate-500">Piutang Berjalan</div>
                  <div className="text-sm font-extrabold text-rose-600 mt-1">
                    {formatIDR(activeHistoryStats.arUsed)}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    Plafon {formatIDR(historyKiosk.credit_limit)}
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200/70 rounded-2xl p-3.5">
                  <div className="text-[11px] text-slate-500">Sisa Plafon</div>
                  <div className="text-sm font-extrabold text-emerald-600 mt-1">
                    {formatIDR(Math.max(0, (historyKiosk.credit_limit || 0) - activeHistoryStats.arUsed))}
                  </div>
                </div>
              </div>

              {/* Daftar PO Kios */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold text-slate-900">
                    Daftar PO Kios ({activeHistoryStats.orders.length})
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Tap Detail &amp; Riwayat untuk cek rincian pembayaran PO
                  </div>
                </div>

                <div className="border border-slate-200 rounded-2xl overflow-hidden">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5">No. PO &amp; Tanggal</th>
                        <th className="px-3 py-2.5">Pembuat PO</th>
                        <th className="px-3 py-2.5">Penerima Tagihan</th>
                        <th className="px-3 py-2.5 text-right">Total / Bayar / Sisa</th>
                        <th className="px-3 py-2.5">Status</th>
                        <th className="px-4 py-2.5 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activeHistoryStats.orders.map((o: any) => {
                        const collectors = Array.from(
                          new Set((o.payments || []).map((p: any) => p.receiver_name).filter(Boolean))
                        );
                        const paid = o.paid_amount || 0;
                        const rem = o.remaining_amount ?? Math.max(0, o.subtotal - paid);
                        return (
                          <tr key={o.id} className="hover:bg-slate-50/60">
                            <td className="px-4 py-3 whitespace-nowrap">
                              <div className="font-bold text-slate-900">{o.order_no}</div>
                              <div className="text-[10px] text-slate-400">
                                {formatDate(o.order_date)} · Tempo {o.payment_term_days} Hari
                              </div>
                            </td>
                            <td className="px-3 py-3 text-slate-700">{o.sales?.name || "-"}</td>
                            <td className="px-3 py-3">
                              <div className="text-slate-700">{collectors.length ? collectors.join(", ") : "-"}</div>
                              <div className="text-[10px] text-slate-400">{(o.payments || []).length}× bayar</div>
                            </td>
                            <td className="px-3 py-3 text-right whitespace-nowrap">
                              <div className="font-bold text-slate-900">{formatIDR(o.subtotal)}</div>
                              <div className="text-[10px] text-emerald-600">Bayar: {formatIDR(paid)}</div>
                              {rem > 0 && <div className="text-[10px] text-rose-600">Sisa: {formatIDR(rem)}</div>}
                            </td>
                            <td className="px-3 py-3 font-bold capitalize text-amber-600 whitespace-nowrap">
                              {o.payment_status === "lunas"
                                ? "Lunas"
                                : o.payment_status === "parsial"
                                ? "Parsial"
                                : "Belum Lunas"}
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <button
                                onClick={() => setDetailOrder(o)}
                                className="px-3 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 rounded-xl text-[11px] font-semibold"
                              >
                                Detail &amp; Riwayat
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                      {activeHistoryStats.orders.length === 0 && (
                        <tr>
                          <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                            Belum ada transaksi PO untuk kios ini.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SHARED ORDER DETAIL & DOKUMEN PO MODAL (Images 3 & 4) */}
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
