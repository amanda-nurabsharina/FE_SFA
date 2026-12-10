"use client";

import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { formatDate, formatIDR, formatShortIDR } from "@/lib/format";
import OrderDetailModal from "@/components/OrderDetailModal";

type PeriodFilter = "2m" | "1m" | "all";

export default function SalesView({
  salesTeam,
  orders,
  onRefresh,
  onNotify,
}: {
  salesTeam: any[];
  orders: any[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}) {
  const [period, setPeriod] = useState<PeriodFilter>("2m");

  // Inline Riwayat PO & Penagihan Sales (Image 2)
  const [selectedSalesId, setSelectedSalesId] = useState<number | null>(null);
  const [historyTab, setHistoryTab] = useState<"dibuat" | "ditagih">("dibuat");
  const [detailOrder, setDetailOrder] = useState<any | null>(null);

  // Inline Form: Edit Profil & Target / Tambah Sales Baru (Image 3)
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [region, setRegion] = useState("");
  const [phone, setPhone] = useState("");
  const [monthlyTarget, setMonthlyTarget] = useState("100000000");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("santani123");
  const [isActive, setIsActive] = useState(true);
  const [busy, setBusy] = useState(false);

  // Period date range
  const periodMeta = useMemo(() => {
    const now = new Date();
    const curStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const curMonthShort = now.toLocaleDateString("id-ID", { month: "short" });
    const prevMonthShort = prevStart.toLocaleDateString("id-ID", { month: "short" });
    const year = now.getFullYear();

    if (period === "1m") {
      return {
        start: curStart,
        targetMultiplier: 1,
        label: `${curMonthShort} ${year}`,
        shortTab: `Bulan Ini (${curMonthShort})`,
        targetTitle: "Target Tim Bulan Ini",
        targetCol: "Target Bulanan",
      };
    }
    if (period === "all") {
      return {
        start: new Date(2000, 0, 1),
        targetMultiplier: 3,
        label: "Semua Periode",
        shortTab: "Semua",
        targetTitle: "Target Tim (3 Bln)",
        targetCol: "Target (3×)",
      };
    }
    return {
      start: prevStart,
      targetMultiplier: 2,
      label: `${prevMonthShort} – ${curMonthShort} ${year}`,
      shortTab: `2 Bulan (${prevMonthShort}–${curMonthShort})`,
      targetTitle: "Target Tim 2 Bulan (2×)",
      targetCol: "Target 2 Bulan (2×)",
    };
  }, [period]);

  const validOrders = useMemo(
    () => orders.filter((o) => o.payment_status !== "dibatalkan"),
    [orders]
  );

  // Per-sales metrics synced with active period filter!
  const salesRows = useMemo(() => {
    const rows = salesTeam.map((s) => {
      const targetPeriod = (s.monthly_target || 0) * periodMeta.targetMultiplier;
      const myOrdersAll = validOrders.filter((o) => o.sales_id === s.id);
      const myOrdersPeriod = myOrdersAll.filter((o) => new Date(o.order_date) >= periodMeta.start);
      const omzet = myOrdersPeriod.reduce((acc, o) => acc + (o.subtotal || 0), 0);

      // Payments collected by this sales (including cross-sales collections!)
      let cashIn = 0;
      let payTxCount = 0;
      const collectedOrdersSet = new Set<number>();
      for (const o of validOrders) {
        for (const p of o.payments || []) {
          const isReceiver =
            (p.receiver_name && p.receiver_name.toLowerCase() === (s.name || "").toLowerCase()) ||
            (!p.receiver_name && o.sales_id === s.id);
          if (isReceiver && new Date(p.paid_at) >= periodMeta.start) {
            cashIn += p.amount || 0;
            payTxCount += 1;
            collectedOrdersSet.add(o.id);
          }
        }
      }

      const omzetPct = targetPeriod > 0 ? Number(((omzet / targetPeriod) * 100).toFixed(1)) : 0;
      const cashInPct = targetPeriod > 0 ? Number(((cashIn / targetPeriod) * 100).toFixed(1)) : 0;

      return {
        ...s,
        targetPeriod,
        omzet,
        cashIn,
        poCountPeriod: myOrdersPeriod.length,
        poCountTotal: myOrdersAll.length,
        payTxCount,
        collectedOrdersCount: collectedOrdersSet.size,
        omzetPct,
        cashInPct,
        myOrdersAll,
        collectedOrders: validOrders.filter((o) =>
          (o.payments || []).some((p: any) => p.receiver_name?.toLowerCase() === (s.name || "").toLowerCase())
        ),
      };
    });
    return rows.sort((a, b) => b.cashInPct - a.cashInPct);
  }, [salesTeam, validOrders, periodMeta]);

  // Team KPIs synced with active period filter
  const teamKPI = useMemo(() => {
    const activeSales = salesRows.filter((s) => s.is_active !== false);
    const totalTarget = activeSales.reduce((acc, s) => acc + s.targetPeriod, 0);
    const totalOmzet = salesRows.reduce((acc, s) => acc + s.omzet, 0);
    const totalCashIn = salesRows.reduce((acc, s) => acc + s.cashIn, 0);
    const totalPO = salesRows.reduce((acc, s) => acc + s.poCountPeriod, 0);
    const totalPayTx = salesRows.reduce((acc, s) => acc + s.payTxCount, 0);
    const omzetPct = totalTarget > 0 ? Math.round((totalOmzet / totalTarget) * 100) : 0;
    const cashInPct = totalTarget > 0 ? Math.round((totalCashIn / totalTarget) * 100) : 0;
    const topSales = salesRows[0] || null;
    const maxBarVal = Math.max(
      1,
      ...salesRows.flatMap((s) => [s.targetPeriod, s.omzet, s.cashIn])
    );

    return {
      activeCount: activeSales.length,
      totalCount: salesRows.length,
      totalTarget,
      totalOmzet,
      totalCashIn,
      totalPO,
      totalPayTx,
      omzetPct,
      cashInPct,
      topSales,
      maxBarVal,
    };
  }, [salesRows]);

  const selectedSales = useMemo(
    () => salesRows.find((s) => s.id === selectedSalesId) || null,
    [salesRows, selectedSalesId]
  );

  const openAddForm = () => {
    setSelectedSalesId(null);
    setEditingId(null);
    setName("");
    setRegion("");
    setPhone("");
    setMonthlyTarget("100000000");
    setEmail("");
    setPassword("santani123");
    setIsActive(true);
    setShowForm(true);
  };

  const openEditForm = (s: any) => {
    setSelectedSalesId(null);
    setEditingId(s.id);
    setName(s.name || "");
    setRegion(s.region || "");
    setPhone(s.phone || "");
    setMonthlyTarget(String(s.monthly_target || 100000000));
    setIsActive(s.is_active !== false);
    setShowForm(true);
    window.scrollTo({ top: 320, behavior: "smooth" });
  };

  const handleSaveSales = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      if (editingId) {
        await apiFetch(`/api/v1/users/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify({
            name: name.trim(),
            region: region.trim(),
            phone: phone.trim(),
            monthly_target: Number(monthlyTarget) || 0,
            is_active: isActive,
          }),
        });
        onNotify(`Profil & target ${name.trim()} berhasil diperbarui.`);
      } else {
        const autoEmail =
          email.trim() || `${name.trim().toLowerCase().replace(/[^a-z0-9]/g, ".")}@santani.co.id`;
        await apiFetch("/api/v1/users", {
          method: "POST",
          body: JSON.stringify({
            name: name.trim(),
            email: autoEmail,
            password: password || "santani123",
            phone: phone.trim(),
            region: region.trim(),
            role: "sales",
            monthly_target: Number(monthlyTarget) || 0,
          }),
        });
        onNotify(`Sales baru ${name.trim()} berhasil ditambahkan.`);
      }
      setShowForm(false);
      await onRefresh();
    } catch (err: any) {
      onNotify("Gagal menyimpan data sales: " + err.message);
    } finally {
      setBusy(false);
    }
  };

  const now = new Date();
  const prevMonthShort = new Date(now.getFullYear(), now.getMonth() - 1, 1).toLocaleDateString("id-ID", { month: "short" });
  const curMonthShort = now.toLocaleDateString("id-ID", { month: "short" });

  return (
    <div className="space-y-5">
      {/* HEADER */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl lg:text-3xl font-bold text-slate-900 tracking-tight">
            Tim Sales &amp; Analitik Performa
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Pantau capaian target, omzet PO, dan KPI penagihan (Cash-In) per sales sekaligus kelola master profil &amp; target bulanan.
          </p>
        </div>
        <button
          onClick={() => (showForm ? setShowForm(false) : openAddForm())}
          className="px-4 py-2.5 bg-[#0B1628] hover:bg-slate-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm"
        >
          {showForm ? (
            "Tutup Form Sales"
          ) : (
            <>
              <Plus className="w-4 h-4" /> Tambah Sales Baru
            </>
          )}
        </button>
      </div>

      {/* 4 KPI CARDS (SYNCED WITH PERIOD FILTER) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-[#0B1628] text-white rounded-2xl p-5 shadow-md flex flex-col justify-between">
          <div>
            <div className="text-xs text-slate-300">{periodMeta.targetTitle}</div>
            <div className="text-2xl font-extrabold mt-2">{formatIDR(teamKPI.totalTarget)}</div>
          </div>
          <div className="text-[11px] text-slate-400 mt-3">
            {teamKPI.activeCount} dari {teamKPI.totalCount} sales aktif · {periodMeta.label}
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200/80 flex flex-col justify-between">
          <div>
            <div className="text-xs text-slate-500">Omzet PO ({periodMeta.label})</div>
            <div className="text-2xl font-extrabold text-slate-900 mt-2">{formatIDR(teamKPI.totalOmzet)}</div>
          </div>
          <div className="flex items-center justify-between text-[11px] mt-3 pt-2 border-t border-slate-100">
            <span className="font-bold text-sky-600">{teamKPI.omzetPct}% dari target</span>
            <span className="text-slate-400">{teamKPI.totalPO} PO dibuat</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200/80 flex flex-col justify-between">
          <div>
            <div className="text-xs text-slate-500">Cash-In Tertagih ({periodMeta.label})</div>
            <div className="text-2xl font-extrabold text-emerald-600 mt-2">{formatIDR(teamKPI.totalCashIn)}</div>
          </div>
          <div className="flex items-center justify-between text-[11px] mt-3 pt-2 border-t border-slate-100">
            <span className="font-bold text-emerald-600">{teamKPI.cashInPct}% target</span>
            <span className="text-slate-400">{teamKPI.totalPayTx} transaksi bayar</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200/80 flex flex-col justify-between">
          <div>
            <div className="text-xs text-slate-500">Top Sales (Cash-In)</div>
            <div className="text-xl font-extrabold text-slate-900 mt-2 truncate">
              {teamKPI.topSales?.name || "-"}
            </div>
          </div>
          <div className="flex items-center justify-between text-[11px] mt-3 pt-2 border-t border-slate-100">
            <span className="text-slate-500 truncate">{teamKPI.topSales?.region || "-"}</span>
            <span className="font-bold text-emerald-600 shrink-0">
              {teamKPI.topSales ? `${teamKPI.topSales.cashInPct}% cash-in` : "-"}
            </span>
          </div>
        </div>
      </div>

      {/* INTERACTIVE BAR CHART CARD WITH PERIOD FILTER (Image 1) */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200/80 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Grafik Target vs Omzet PO &amp; Cash-In per Sales</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Periode {periodMeta.label} · Target {periodMeta.targetMultiplier}× bulanan. Diurutkan berdasarkan % Cash-In.
            </p>
          </div>
          {/* Period Filter Switcher */}
          <div className="inline-flex bg-slate-100 p-1 rounded-xl gap-1">
            {(
              [
                { k: "2m", l: `2 Bulan (${prevMonthShort}–${curMonthShort})` },
                { k: "1m", l: `Bulan Ini (${curMonthShort})` },
                { k: "all", l: "Semua" },
              ] as { k: PeriodFilter; l: string }[]
            ).map((p) => (
              <button
                key={p.k}
                onClick={() => setPeriod(p.k)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  period === p.k ? "bg-[#0B1628] text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {p.l}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-300 inline-block" /> {periodMeta.targetCol}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-600 inline-block" /> Omzet PO
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" /> Cash-In (Tertagih)
            </span>
          </div>
          <span className="text-slate-400">Klik kolom sales untuk membuka Riwayat PO &amp; penagihan</span>
        </div>

        {/* Clickable Bar Columns per Sales */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
          {salesRows.map((s) => {
            const isSelected = selectedSalesId === s.id;
            const hTarget = Math.max(12, Math.round((s.targetPeriod / teamKPI.maxBarVal) * 140));
            const hOmzet = Math.max(8, Math.round((s.omzet / teamKPI.maxBarVal) * 140));
            const hCash = Math.max(6, Math.round((s.cashIn / teamKPI.maxBarVal) * 140));

            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setSelectedSalesId(isSelected ? null : s.id);
                  setHistoryTab("dibuat");
                }}
                className={`rounded-2xl p-4 flex flex-col items-center transition border ${
                  isSelected
                    ? "bg-sky-50/70 border-sky-300 ring-1 ring-sky-200"
                    : "bg-transparent border-transparent hover:bg-slate-50"
                }`}
              >
                <div className="text-[11px] font-bold text-slate-700 mb-3">
                  {s.cashInPct}% <span className="font-normal text-slate-400">cash-in</span>
                </div>
                <div className="h-36 flex items-end justify-center gap-2 w-full border-b border-slate-100 pb-1">
                  <div
                    className="w-7 bg-slate-200/90 rounded-t-lg transition-all"
                    style={{ height: `${hTarget}px` }}
                    title={`Target: ${formatIDR(s.targetPeriod)}`}
                  />
                  <div
                    className="w-7 bg-sky-600 rounded-t-lg transition-all"
                    style={{ height: `${hOmzet}px` }}
                    title={`Omzet PO: ${formatIDR(s.omzet)}`}
                  />
                  <div
                    className="w-7 bg-emerald-600 rounded-t-lg transition-all"
                    style={{ height: `${hCash}px` }}
                    title={`Cash-In: ${formatIDR(s.cashIn)}`}
                  />
                </div>
                <div className="text-xs font-bold text-slate-900 mt-3">{s.name}</div>
                <div className="text-[11px] font-semibold text-emerald-600 mt-0.5">
                  Cash-In {formatShortIDR(s.cashIn)}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* INLINE PANEL: RIWAYAT PO & PENAGIHAN SALES (Image 2) */}
      {selectedSales && (
        <div className="bg-white rounded-2xl p-6 shadow-md border border-slate-200 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-sky-600">
                Riwayat PO &amp; Penagihan Sales
              </div>
              <h3 className="text-base font-extrabold text-slate-900 mt-0.5">
                {selectedSales.name} — {selectedSales.region || "-"}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Kontak: {selectedSales.phone || "-"} · Klik Detail &amp; Riwayat pada PO untuk melihat siapa pembuat PO &amp; penerima tiap cicilan.
              </p>
            </div>
            <button
              onClick={() => setSelectedSalesId(null)}
              className="px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Tutup Riwayat
            </button>
          </div>

          {/* 4 Mini Summary Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-slate-50 border border-slate-200/70 rounded-2xl p-3.5">
              <div className="text-[11px] text-slate-500">Omzet PO ({periodMeta.label})</div>
              <div className="text-sm font-extrabold text-slate-900 mt-1">{formatIDR(selectedSales.omzet)}</div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                {selectedSales.poCountPeriod} PO periode · {selectedSales.poCountTotal} total
              </div>
            </div>
            <div className="bg-slate-50 border border-slate-200/70 rounded-2xl p-3.5">
              <div className="text-[11px] text-slate-500">Cash-In ({periodMeta.label})</div>
              <div className="text-sm font-extrabold text-emerald-600 mt-1">{formatIDR(selectedSales.cashIn)}</div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                {selectedSales.payTxCount} transaksi ({selectedSales.collectedOrdersCount} PO)
              </div>
            </div>
            <div className="bg-slate-50 border border-slate-200/70 rounded-2xl p-3.5">
              <div className="text-[11px] text-slate-500">{periodMeta.targetCol}</div>
              <div className="text-sm font-extrabold text-slate-900 mt-1">{formatIDR(selectedSales.targetPeriod)}</div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                Bulanan {formatShortIDR(selectedSales.monthly_target)}
              </div>
            </div>
            <div className="bg-slate-50 border border-slate-200/70 rounded-2xl p-3.5">
              <div className="text-[11px] text-slate-500">Capaian ({periodMeta.label})</div>
              <div className="text-sm font-extrabold text-emerald-600 mt-1">{selectedSales.cashInPct}% cash-in</div>
              <div className="text-[10px] text-slate-400 mt-0.5">{selectedSales.omzetPct}% omzet PO</div>
            </div>
          </div>

          {/* Sub-tabs: PO Dibuat vs PO Ditagih */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex bg-slate-100 p-1 rounded-xl gap-1">
              <button
                onClick={() => setHistoryTab("dibuat")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  historyTab === "dibuat" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
                }`}
              >
                PO Dibuat ({selectedSales.myOrdersAll.length})
              </button>
              <button
                onClick={() => setHistoryTab("ditagih")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  historyTab === "ditagih" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
                }`}
              >
                PO Ditagih ({selectedSales.collectedOrders.length})
              </button>
            </div>
            <span className="text-[11px] text-slate-400">
              {historyTab === "dibuat"
                ? "Menampilkan semua PO yang dibuat oleh sales ini beserta penerima tagihannya."
                : "Menampilkan semua PO yang cicilannya ditagih oleh sales ini (termasuk lintas sales)."}
            </span>
          </div>

          <div className="border border-slate-200 rounded-2xl overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">No. PO &amp; Tanggal</th>
                  <th className="px-3 py-2.5">Kios Mitra</th>
                  <th className="px-3 py-2.5">Pembuat PO</th>
                  <th className="px-3 py-2.5">Penerima Tagihan</th>
                  <th className="px-3 py-2.5 text-right">Total / Bayar / Sisa</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(historyTab === "dibuat" ? selectedSales.myOrdersAll : selectedSales.collectedOrders).map((o: any) => {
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
                      <td className="px-3 py-3">
                        <div className="font-bold text-slate-800">{o.kiosk?.name || "-"}</div>
                        <div className="text-[10px] text-slate-400">{o.kiosk?.city || "-"}</div>
                      </td>
                      <td className="px-3 py-3 text-slate-700">{o.sales?.name || "-"}</td>
                      <td className="px-3 py-3">
                        <div className="text-slate-700">{collectors.length ? collectors.join(", ") : "-"}</div>
                        <div className="text-[10px] text-slate-400">{(o.payments || []).length}× transaksi bayar</div>
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <div className="font-bold text-slate-900">{formatIDR(o.subtotal)}</div>
                        <div className="text-[10px] text-emerald-600">Bayar: {formatIDR(paid)}</div>
                        {rem > 0 && <div className="text-[10px] text-rose-600">Sisa: {formatIDR(rem)}</div>}
                      </td>
                      <td className="px-3 py-3 font-bold text-amber-600 whitespace-nowrap">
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
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* INLINE FORM: EDIT PROFIL & TARGET / TAMBAH SALES BARU (Image 3) */}
      {showForm && (
        <form
          onSubmit={handleSaveSales}
          className="bg-white rounded-2xl p-6 shadow-md border border-slate-200 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {editingId ? "Edit Profil & Target Sales" : "Tambah Sales Baru & Target Bulanan"}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Sales yang terdaftar langsung bisa dipilih saat pembuatan PO, penagihan, dan simulasi akun Sales Lapangan.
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

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Nama Lengkap Sales</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Budi Santoso"
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Wilayah / Area Kerja</label>
              <input
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                placeholder="Jawa Tengah"
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">No. HP / WhatsApp</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0813-2691-4408"
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Target Bulanan (Rp)</label>
              <input
                type="number"
                min={0}
                value={monthlyTarget}
                onChange={(e) => setMonthlyTarget(e.target.value)}
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs"
              />
            </div>
          </div>

          {!editingId && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Email Login Aplikasi Mobile (Opsional — otomatis dibuat jika kosong)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama.sales@santani.co.id"
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Password Awal</label>
                <input
                  type="text"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs"
                />
              </div>
            </div>
          )}

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300"
            />
            <span>Status Sales Aktif (masuk perhitungan target tim bulanan)</span>
          </label>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 bg-[#0B1628] hover:bg-slate-800 text-white rounded-xl text-xs font-bold shadow-sm"
            >
              {busy ? "Menyimpan..." : editingId ? "Simpan Perubahan Sales" : "Simpan Sales Baru"}
            </button>
          </div>
        </form>
      )}

      {/* TABLE: DAFTAR MASTER SALES & RINCIAN PERFORMA */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Daftar Master Sales &amp; Rincian Performa</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Periode aktif: <b className="text-slate-800">{periodMeta.label}</b> · Angka tabel sinkron dengan grafik &amp; ringkasan di atas.
            </p>
          </div>
          <span className="text-xs text-slate-400 font-medium">{salesRows.length} personel terdaftar</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200/70 text-[11px] font-semibold text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Sales &amp; Kontak</th>
                <th className="px-4 py-3.5">{periodMeta.targetCol}</th>
                <th className="px-4 py-3.5 text-right">Omzet PO</th>
                <th className="px-4 py-3.5 text-right">Cash-In (Tertagih)</th>
                <th className="px-4 py-3.5">Capaian (% Omzet / % Cash-In)</th>
                <th className="px-5 py-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {salesRows.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/60 align-middle">
                  <td className="px-5 py-4">
                    <div className="font-bold text-slate-900">{s.name}</div>
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      {s.region || "-"} · {s.phone || "-"}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {s.poCountPeriod} PO dibuat · {s.payTxCount} bayar diterima · {s.visits_month || 0} log lokasi
                    </div>
                  </td>
                  <td className="px-4 py-4 whitespace-nowrap">
                    <div className="font-bold text-slate-900">{formatIDR(s.targetPeriod)}</div>
                    <div className="text-[11px] text-slate-400">Bulanan {formatShortIDR(s.monthly_target)}</div>
                  </td>
                  <td className="px-4 py-4 text-right font-bold text-slate-900 whitespace-nowrap">
                    {formatIDR(s.omzet)}
                  </td>
                  <td className="px-4 py-4 text-right font-extrabold text-emerald-600 whitespace-nowrap">
                    {formatIDR(s.cashIn)}
                  </td>
                  <td className="px-4 py-4 min-w-[180px]">
                    <div className="flex items-center justify-between text-[11px] font-bold mb-1">
                      <span className="text-sky-600">Omzet {s.omzetPct}%</span>
                      <span className="text-emerald-600">Cash-In {s.cashInPct}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 rounded-full"
                        style={{ width: `${Math.min(100, s.cashInPct)}%` }}
                      />
                    </div>
                  </td>
                  <td className="px-5 py-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        onClick={() => {
                          setShowForm(false);
                          setSelectedSalesId(selectedSalesId === s.id ? null : s.id);
                          setHistoryTab("dibuat");
                        }}
                        className="px-3.5 py-1.5 bg-[#0B1628] hover:bg-slate-800 text-white rounded-xl text-xs font-semibold"
                      >
                        Riwayat PO
                      </button>
                      <button
                        onClick={() => openEditForm(s)}
                        className="px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold"
                      >
                        Edit &amp; Target
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* SHARED ORDER DETAIL MODAL */}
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
