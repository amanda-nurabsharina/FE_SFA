"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Building2,
  Download,
  History,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { formatIDR, formatShortIDR } from "@/lib/format";

type ActivePanel = null | "restock" | "pricing" | "history";

const CATEGORY_COLORS: Record<string, { bg: string; dot: string }> = {
  Herbisida: { bg: "bg-amber-500", dot: "bg-amber-500" },
  Pupuk: { bg: "bg-emerald-500", dot: "bg-emerald-500" },
  Fungisida: { bg: "bg-sky-500", dot: "bg-sky-500" },
  Insektisida: { bg: "bg-slate-700", dot: "bg-slate-700" },
  Pestisida: { bg: "bg-sky-600", dot: "bg-sky-600" },
  Benih: { bg: "bg-violet-500", dot: "bg-violet-500" },
  Surfaktan: { bg: "bg-indigo-500", dot: "bg-indigo-500" },
};

export default function InventoryView({
  products,
  orders,
  vendors,
  userRole,
  onSyncAccurate,
  onRefresh,
  onNotify,
}: {
  products: any[];
  orders: any[];
  vendors: any[];
  userRole?: string;
  onSyncAccurate: () => Promise<void>;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}) {
  const [selectedCat, setSelectedCat] = useState<string>("Semua");
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [search, setSearch] = useState("");

  // 3 Mutually-Exclusive Inline Panels at the TOP (right above filter & table!)
  const [activePanel, setActivePanel] = useState<ActivePanel>(null);

  // Panel 1: Restock / Penyesuaian Stok Gudang (Image 2)
  const [restockProductId, setRestockProductId] = useState<number>(products[0]?.id || 0);
  const [mutationType, setMutationType] = useState("restock");
  const [restockQty, setRestockQty] = useState("25");
  const [restockRef, setRestockRef] = useState("");
  const [restockHPP, setRestockHPP] = useState("");
  const [createAP, setCreateAP] = useState(false);
  const [apVendorId, setApVendorId] = useState<string>(vendors[0]?.id ? String(vendors[0].id) : "");
  const [apDueDays, setApDueDays] = useState("14");
  const [busy, setBusy] = useState(false);

  // Panel 2: Atur Harga Jual & HPP (Image 3)
  const [pricingProduct, setPricingProduct] = useState<any | null>(null);
  const [newHPP, setNewHPP] = useState("");
  const [newSellPrice, setNewSellPrice] = useState("");
  const [pricingNotes, setPricingNotes] = useState("");

  // Panel 3: Riwayat Harga & HPP / Log Mutasi Stok (Image 4 — MOVED TO TOP!)
  const [priceHistory, setPriceHistory] = useState<any[]>([]);
  const [stockMutations, setStockMutations] = useState<any[]>([]);
  const [historyTab, setHistoryTab] = useState<"price" | "stock">("price");
  const [historySKU, setHistorySKU] = useState<string>("ALL");
  const [historyTypeFilter, setHistoryTypeFilter] = useState<"all" | "sell" | "hpp">("all");

  const loadHistory = async () => {
    try {
      const res = await apiFetch("/api/v1/inventory/history");
      setPriceHistory(res.price_history || []);
      setStockMutations(res.stock_mutations || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  // Valuation KPIs
  const valuation = useMemo(() => {
    let totalHPP = 0;
    let totalSell = 0;
    for (const p of products) {
      totalHPP += (p.hpp || 0) * (p.stock || 0);
      totalSell += (p.sell_price || 0) * (p.stock || 0);
    }
    const grossMargin = totalSell - totalHPP;
    const marginPct = totalSell > 0 ? Math.round((grossMargin / totalSell) * 100) : 0;
    const ratio = totalHPP > 0 ? (totalSell / totalHPP).toFixed(2) : "0.00";
    return { totalHPP, totalSell, grossMargin, marginPct, ratio };
  }, [products]);

  // Category sales proportion from active POs
  const categorySales = useMemo(() => {
    const prodCatMap = new Map<number, string>();
    for (const p of products) prodCatMap.set(p.id, p.category || "Lainnya");

    const catMap = new Map<string, { category: string; omzet: number; units: number }>();
    let totalOmzet = 0;
    let totalUnits = 0;
    for (const o of orders) {
      if (o.payment_status === "dibatalkan") continue;
      for (const it of o.items || []) {
        const cat = prodCatMap.get(it.product_id) || "Lainnya";
        const cur = catMap.get(cat) || { category: cat, omzet: 0, units: 0 };
        cur.omzet += it.line_total || 0;
        cur.units += it.qty || 0;
        totalOmzet += it.line_total || 0;
        totalUnits += it.qty || 0;
        catMap.set(cat, cur);
      }
    }
    const list = Array.from(catMap.values())
      .sort((a, b) => b.omzet - a.omzet)
      .map((c) => ({
        ...c,
        pct: totalOmzet > 0 ? Number(((c.omzet / totalOmzet) * 100).toFixed(1)) : 0,
      }));
    return { list, totalOmzet, totalUnits };
  }, [products, orders]);

  const categories = useMemo(() => {
    const set = new Set<string>(products.map((p) => p.category || "Lainnya"));
    return ["Semua", ...Array.from(set)];
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (selectedCat !== "Semua" && p.category !== selectedCat) return false;
      if (lowStockOnly && (p.stock || 0) > (p.min_stock || 20)) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        if (!`${p.name} ${p.sku} ${p.category} ${p.unit}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [products, selectedCat, lowStockOnly, search]);

  const openRestockPanel = (prod?: any) => {
    const target = prod || products[0];
    if (target) {
      setRestockProductId(target.id);
      setRestockHPP(String(target.hpp || 0));
    }
    setMutationType("restock");
    setRestockQty("25");
    setRestockRef("");
    setCreateAP(false);
    setActivePanel("restock");
    window.scrollTo({ top: 240, behavior: "smooth" });
  };

  const openPricingPanel = (prod: any) => {
    setPricingProduct(prod);
    setNewHPP(String(prod.hpp || 0));
    setNewSellPrice(String(prod.sell_price || 0));
    setPricingNotes("");
    setActivePanel("pricing");
    window.scrollTo({ top: 240, behavior: "smooth" });
  };

  const openHistoryPanel = async (prod?: any) => {
    await loadHistory();
    setHistorySKU(prod ? prod.sku : "ALL");
    setHistoryTab("price");
    setHistoryTypeFilter("all");
    setActivePanel("history");
    window.scrollTo({ top: 240, behavior: "smooth" });
  };

  const handleSaveRestock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restockProductId) return;
    setBusy(true);
    try {
      await apiFetch(`/api/v1/products/${restockProductId}/restock`, {
        method: "POST",
        body: JSON.stringify({
          mutation_type: mutationType,
          qty: Number(restockQty) || 1,
          batch_hpp: Number(restockHPP) || 0,
          reference_no: restockRef.trim() || "Penyesuaian Stok Gudang",
          create_ap: createAP,
          vendor_id: Number(apVendorId) || 1,
          due_days: Number(apDueDays) || 14,
        }),
      });
      onNotify(
        createAP
          ? "Mutasi stok berhasil disimpan & tagihan Hutang Supplier (AP) otomatis dicatat."
          : "Mutasi stok gudang berhasil disimpan."
      );
      setActivePanel(null);
      await onRefresh();
      await loadHistory();
    } catch (err: any) {
      onNotify("Gagal simpan mutasi stok: " + err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSavePricing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pricingProduct) return;
    setBusy(true);
    try {
      await apiFetch(`/api/v1/products/${pricingProduct.id}/pricing`, {
        method: "POST",
        body: JSON.stringify({
          hpp: Number(newHPP),
          sell_price: Number(newSellPrice),
          notes: pricingNotes.trim(),
        }),
      });
      onNotify(`Harga Jual & HPP ${pricingProduct.name} berhasil diperbarui.`);
      setActivePanel(null);
      await onRefresh();
      await loadHistory();
    } catch (err: any) {
      onNotify("Gagal ubah harga: " + err.message);
    } finally {
      setBusy(false);
    }
  };

  // Filtered history rows
  const filteredPriceHistory = useMemo(() => {
    return priceHistory.filter((h) => {
      if (historySKU !== "ALL" && h.product_sku !== historySKU) return false;
      if (historyTypeFilter === "sell" && h.old_sell_price === h.new_sell_price) return false;
      if (historyTypeFilter === "hpp" && h.old_hpp === h.new_hpp) return false;
      return true;
    });
  }, [priceHistory, historySKU, historyTypeFilter]);

  const filteredStockMutations = useMemo(() => {
    return stockMutations.filter((m) => historySKU === "ALL" || m.product_sku === historySKU);
  }, [stockMutations, historySKU]);

  const exportHistoryCSV = () => {
    const rows = [
      ["Waktu", "Sumber", "SKU", "Produk", "Harga Lama", "Harga Baru", "HPP Lama", "HPP Baru", "Margin %", "Pelaku", "Catatan"],
      ...filteredPriceHistory.map((h) => [
        h.created_at,
        h.source,
        h.product_sku,
        h.product_name,
        h.old_sell_price,
        h.new_sell_price,
        h.old_hpp,
        h.new_hpp,
        Number(h.margin_pct || 0).toFixed(1),
        h.actor_name,
        h.notes || "",
      ]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "riwayat-harga-hpp-santani.csv";
    a.click();
  };

  const simSell = Number(newSellPrice) || 0;
  const simHPP = Number(newHPP) || 0;
  const simMargin = simSell - simHPP;
  const simMarginPct = simSell > 0 ? ((simMargin / simSell) * 100).toFixed(1) : "0.0";
  const canEditPrice = userRole === "direktur" || userRole === "admin";

  return (
    <div className="space-y-5">
      {/* HEADER */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl lg:text-3xl font-bold text-slate-900 tracking-tight">Inventori Gudang Santani</h1>
          <p className="text-sm text-slate-500 mt-1">
            Stok real-time Gudang Cikande, kontrol HPP vs Harga Jual (khusus Direktur), dan integrasi restock ke Hutang Supplier.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onSyncAccurate}
            className="px-3.5 py-2.5 bg-white border border-sky-200 hover:bg-sky-50 text-sky-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Sync Inventory Accurate
          </button>
          <button
            onClick={() => (activePanel === "restock" ? setActivePanel(null) : openRestockPanel())}
            className="px-4 py-2.5 bg-[#0B1628] hover:bg-slate-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" /> Restock Barang
          </button>
        </div>
      </div>

      {/* 3 KPI CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200/80">
          <div className="text-xs text-slate-500">Valuasi Modal Gudang (HPP)</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1.5">{formatIDR(valuation.totalHPP)}</div>
          <div className="text-[11px] text-slate-400 mt-1">HPP dapat diisi &amp; diupdate oleh Admin / Direktur</div>
        </div>
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200/80">
          <div className="text-xs text-slate-500">Valuasi Harga Jual Kios</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1.5">{formatIDR(valuation.totalSell)}</div>
          <div className="text-[11px] text-slate-400 mt-1">Harga jual dapat diatur oleh pemilik/direktur</div>
        </div>
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200/80">
          <div className="text-xs text-slate-500">Potensi Gross Margin Stok</div>
          <div className="text-2xl font-extrabold text-emerald-600 mt-1.5">
            {formatIDR(valuation.grossMargin)}{" "}
            <span className="text-sm font-bold text-emerald-500">({valuation.marginPct}%)</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Selisih valuasi jual terhadap HPP ({valuation.ratio}×)
          </div>
        </div>
      </div>

      {/* PROPORSI PENJUALAN PER KATEGORI PRODUK */}
      {categorySales.list.length > 0 && (
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200/80 space-y-4">
          <div>
            <div className="text-sm font-bold text-slate-900">Proporsi Penjualan per Kategori Produk</div>
            <div className="text-xs text-slate-500 mt-0.5">
              Kontribusi omzet PO aktif ({formatShortIDR(categorySales.totalOmzet)} · {categorySales.totalUnits} unit) — klik kategori untuk filter katalog stok di bawah
            </div>
          </div>
          <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden flex">
            {categorySales.list.map((c) => {
              const color = CATEGORY_COLORS[c.category]?.bg || "bg-sky-500";
              return <div key={c.category} className={`${color} h-full`} style={{ width: `${c.pct}%` }} />;
            })}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
            {categorySales.list.map((c) => {
              const dot = CATEGORY_COLORS[c.category]?.dot || "bg-sky-500";
              const isSelected = selectedCat === c.category;
              return (
                <button
                  key={c.category}
                  type="button"
                  onClick={() => setSelectedCat(isSelected ? "Semua" : c.category)}
                  className={`text-left p-3 rounded-xl border transition ${
                    isSelected
                      ? "bg-sky-50 border-sky-300 ring-1 ring-sky-200"
                      : "bg-slate-50/70 border-slate-200/80 hover:bg-slate-100/70"
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                    <span className={`w-2 h-2 rounded-full ${dot}`} /> {c.category}
                  </div>
                  <div className="text-sm font-extrabold text-slate-900 mt-1">{formatShortIDR(c.omzet)}</div>
                  <div className="text-[10px] text-slate-400">
                    {c.units} unit · {c.pct}%
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ERP SOURCE STRIP */}
      <div className="bg-white border border-slate-200/80 rounded-xl px-4 py-2.5 text-xs text-slate-600 flex items-center gap-2">
        <RefreshCw className="w-3.5 h-3.5 text-sky-600 shrink-0" />
        <span>
          <b className="text-slate-900">Sumber ERP: Accurate Online (Gudang Cikande)</b> · Klik &quot;Sync Inventory Accurate&quot; untuk menarik stok terbaru.
        </span>
      </div>

      {/* ============ TOP INLINE PANEL 1: RESTOCK / PENYESUAIAN STOK (Image 2) ============ */}
      {activePanel === "restock" && (
        <form
          onSubmit={handleSaveRestock}
          className="bg-white rounded-2xl p-6 shadow-md border border-slate-200 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Restock / Penyesuaian Stok Gudang</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Update stok fisik Gudang Cikande langsung terlihat real-time oleh tim sales di lapangan.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActivePanel(null)}
              className="px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Batal
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Produk Santani</label>
              <select
                value={restockProductId}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  setRestockProductId(id);
                  const found = products.find((p) => p.id === id);
                  if (found) setRestockHPP(String(found.hpp || 0));
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — Stok saat ini: {p.stock} ({p.unit})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Jenis Mutasi</label>
              <select
                value={mutationType}
                onChange={(e) => setMutationType(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
              >
                <option value="restock">Stok Masuk (Restock)</option>
                <option value="adjustment_out">Stok Keluar (Penyesuaian)</option>
                <option value="opname">Opname (Set Stok Fisik)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Jumlah Unit</label>
              <input
                type="number"
                required
                min={1}
                value={restockQty}
                onChange={(e) => setRestockQty(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Nomor Referensi / Keterangan</label>
              <input
                value={restockRef}
                onChange={(e) => setRestockRef(e.target.value)}
                placeholder="Contoh: DO Pabrik Cikande #Dec-04"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">HPP Batch Ini / Unit (Rp)</label>
              <input
                type="number"
                min={0}
                value={restockHPP}
                onChange={(e) => setRestockHPP(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
              />
            </div>
          </div>

          {mutationType === "restock" && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={createAP}
                  onChange={(e) => setCreateAP(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300"
                />
                <Building2 className="w-3.5 h-3.5 text-slate-500" />
                <span>Sekalian catat Hutang Supplier (AP) untuk restock barang ini</span>
              </label>

              {createAP && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Supplier</label>
                    <select
                      value={apVendorId}
                      onChange={(e) => setApVendorId(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
                    >
                      {vendors.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name} ({v.default_term_days || 14} Hari)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Tempo Tagihan (Hari)</label>
                    <input
                      type="number"
                      min={1}
                      value={apDueDays}
                      onChange={(e) => setApDueDays(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 bg-[#0B1628] hover:bg-slate-800 text-white rounded-xl text-xs font-bold shadow-sm"
            >
              {busy ? "Menyimpan..." : "Simpan Mutasi Stok"}
            </button>
          </div>
        </form>
      )}

      {/* ============ TOP INLINE PANEL 2: ATUR HARGA JUAL & HPP (Image 3) ============ */}
      {activePanel === "pricing" && pricingProduct && (
        <form
          onSubmit={handleSavePricing}
          className="bg-white rounded-2xl p-6 shadow-md border border-slate-200 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <SlidersHorizontal className="w-4 h-4 text-sky-600" /> Atur Harga Jual &amp; HPP — {pricingProduct.name}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {pricingProduct.sku} · {pricingProduct.unit} · Perubahan harga jual langsung berlaku untuk PO baru &amp; tercatat di Log Audit.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActivePanel(null)}
              className="px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Batal
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">HPP / Modal per Unit (Rp)</label>
              <input
                type="number"
                required
                min={1}
                value={newHPP}
                onChange={(e) => setNewHPP(e.target.value)}
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs"
              />
              <div className="text-[10px] text-slate-400 mt-1">HPP saat ini: {formatIDR(pricingProduct.hpp)}</div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Harga Jual Kios (Rp)</label>
              <input
                type="number"
                required
                min={1}
                value={newSellPrice}
                onChange={(e) => setNewSellPrice(e.target.value)}
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs"
              />
              <div className="text-[10px] text-slate-400 mt-1">
                Harga jual aktif: {formatIDR(pricingProduct.sell_price)}
              </div>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
              <div className="text-[10px] text-slate-500 font-semibold">Simulasi Margin per Unit</div>
              <div
                className={`text-base font-extrabold mt-0.5 ${
                  Number(simMarginPct) >= 10 ? "text-emerald-600" : "text-rose-600"
                }`}
              >
                {formatIDR(simMargin)} ({simMarginPct}%)
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                {Number(simMarginPct) >= 10 ? "Margin aman (≥ 10%)." : "Peringatan: Margin tipis (< 10%)."}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-[240px]">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Catatan Perubahan (Opsional)</label>
              <input
                value={pricingNotes}
                onChange={(e) => setPricingNotes(e.target.value)}
                placeholder="Contoh: Penyesuaian harga jual musim tanam Desember"
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 bg-[#0B1628] hover:bg-slate-800 text-white rounded-xl text-xs font-bold shadow-sm"
            >
              {busy ? "Menyimpan..." : "Simpan Harga Jual & HPP"}
            </button>
          </div>
        </form>
      )}

      {/* ============ TOP INLINE PANEL 3: RIWAYAT HARGA & HPP / LOG MUTASI STOK (Moved to TOP!) ============ */}
      {activePanel === "history" && (
        <div className="bg-white rounded-2xl shadow-md border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex bg-slate-100 p-1 rounded-xl gap-1">
              <button
                onClick={() => setHistoryTab("price")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                  historyTab === "price" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
                }`}
              >
                <History className="w-3.5 h-3.5" /> Riwayat Harga &amp; HPP ({filteredPriceHistory.length})
              </button>
              <button
                onClick={() => setHistoryTab("stock")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  historyTab === "stock" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
                }`}
              >
                Log Mutasi Stok ({filteredStockMutations.length})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={historySKU}
                onChange={(e) => setHistorySKU(e.target.value)}
                className="px-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-white"
              >
                <option value="ALL">Semua SKU ({products.length})</option>
                {products.map((p) => (
                  <option key={p.id} value={p.sku}>
                    {p.sku} · {p.name}
                  </option>
                ))}
              </select>

              {historyTab === "price" && (
                <div className="inline-flex bg-slate-100 p-0.5 rounded-lg text-[11px] font-semibold">
                  {(
                    [
                      { k: "all", l: "Semua" },
                      { k: "sell", l: "Harga Jual" },
                      { k: "hpp", l: "HPP" },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.k}
                      onClick={() => setHistoryTypeFilter(f.k)}
                      className={`px-2.5 py-1 rounded-md ${
                        historyTypeFilter === f.k ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"
                      }`}
                    >
                      {f.l}
                    </button>
                  ))}
                </div>
              )}

              <button
                onClick={exportHistoryCSV}
                className="px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl text-xs font-semibold text-slate-700 flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" /> Export CSV
              </button>
              <button
                onClick={() => setActivePanel(null)}
                className="px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-semibold text-slate-500 hover:bg-slate-50"
              >
                Tutup
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            {historyTab === "price" ? (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200/70 text-[11px] font-semibold text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Waktu &amp; Sumber</th>
                    <th className="px-4 py-3">Produk / SKU</th>
                    <th className="px-4 py-3 text-right">Perubahan Harga Jual</th>
                    <th className="px-4 py-3 text-right">Perubahan HPP</th>
                    <th className="px-4 py-3 text-right">Margin Akhir</th>
                    <th className="px-5 py-3">Pelaku &amp; Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPriceHistory.map((h) => {
                    const sellDiff = (h.new_sell_price || 0) - (h.old_sell_price || 0);
                    const hppDiff = (h.new_hpp || 0) - (h.old_hpp || 0);
                    return (
                      <tr key={h.id} className="hover:bg-slate-50/60 align-top">
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <div className="text-slate-700 font-medium">
                            {new Date(h.created_at).toLocaleString("id-ID", {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </div>
                          <div className="text-[10px] text-slate-400">{h.source}</div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="font-bold text-slate-900">{h.product_name}</div>
                          <div className="font-mono text-[10px] text-slate-400">{h.product_sku}</div>
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          {sellDiff === 0 ? (
                            <span className="text-slate-400">Tetap ({formatIDR(h.new_sell_price)})</span>
                          ) : (
                            <>
                              <div className="font-bold text-slate-900">
                                {formatIDR(h.old_sell_price)} → {formatIDR(h.new_sell_price)}
                              </div>
                              <div className={`text-[10px] font-bold ${sellDiff > 0 ? "text-emerald-600" : "text-rose-600"}`}>
                                {sellDiff > 0 ? "+" : ""}
                                {formatIDR(sellDiff)}
                              </div>
                            </>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          {hppDiff === 0 ? (
                            <span className="text-slate-400">Tetap ({formatIDR(h.new_hpp)})</span>
                          ) : (
                            <>
                              <div className="font-bold text-slate-900">
                                {formatIDR(h.old_hpp)} → {formatIDR(h.new_hpp)}
                              </div>
                              <div className={`text-[10px] font-bold ${hppDiff > 0 ? "text-rose-600" : "text-emerald-600"}`}>
                                {hppDiff > 0 ? "+" : ""}
                                {formatIDR(hppDiff)}
                              </div>
                            </>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right font-extrabold text-emerald-600 whitespace-nowrap">
                          {Number(h.margin_pct || 0).toFixed(1)}%
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="font-bold text-slate-800">{h.actor_name}</div>
                          {h.notes && <div className="text-[11px] text-slate-500 mt-0.5">{h.notes}</div>}
                        </td>
                      </tr>
                    );
                  })}
                  {filteredPriceHistory.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-5 py-8 text-center text-slate-400">
                        Belum ada riwayat perubahan harga/HPP untuk filter ini.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200/70 text-[11px] font-semibold text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Waktu</th>
                    <th className="px-4 py-3">Produk / SKU</th>
                    <th className="px-4 py-3">Jenis Mutasi</th>
                    <th className="px-4 py-3 text-right">Perubahan Stok</th>
                    <th className="px-4 py-3">Referensi</th>
                    <th className="px-5 py-3">Pelaku</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStockMutations.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3 text-slate-500 whitespace-nowrap">
                        {new Date(m.created_at).toLocaleString("id-ID", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900">{m.product_name}</div>
                        <div className="font-mono text-[10px] text-slate-400">{m.product_sku}</div>
                      </td>
                      <td className="px-4 py-3 capitalize font-semibold text-slate-700">{m.mutation_type}</td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <span className={`font-extrabold ${m.qty_change >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                          {m.qty_change >= 0 ? `+${m.qty_change}` : m.qty_change}
                        </span>
                        <div className="text-[10px] text-slate-400">
                          {m.stock_before} → {m.stock_after}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{m.reference_no || "-"}</td>
                      <td className="px-5 py-3 font-semibold text-slate-800">{m.actor_name}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* FILTER PILLS + LOW STOCK CHECKBOX + SEARCH */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap bg-slate-200/70 p-1 rounded-xl gap-1">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCat(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                selectedCat === cat ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={lowStockOnly}
              onChange={(e) => setLowStockOnly(e.target.checked)}
              className="w-3.5 h-3.5 rounded border-slate-300"
            />
            <span>Tampilkan stok menipis saja</span>
          </label>
          <div className="relative w-60">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama produk, SKU, bahan..."
              className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-sky-400"
            />
          </div>
        </div>
      </div>

      {/* 8-COLUMN PRODUCT TABLE */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200/70 text-[11px] font-semibold text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Produk Santani &amp; Bahan Aktif</th>
                <th className="px-3 py-3.5">Kategori &amp; Kemasan</th>
                <th className="px-3 py-3.5 text-right">HPP / Unit</th>
                <th className="px-3 py-3.5 text-right">Harga Jual</th>
                <th className="px-3 py-3.5 text-right">Margin</th>
                <th className="px-3 py-3.5 text-right">Stok Tersedia</th>
                <th className="px-3 py-3.5">Status Gudang</th>
                <th className="px-5 py-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredProducts.map((p) => {
                const margin = (p.sell_price || 0) - (p.hpp || 0);
                const marginPct = p.sell_price > 0 ? ((margin / p.sell_price) * 100).toFixed(1) : "0.0";
                const minS = p.min_stock || 20;
                const isCritical = p.stock <= Math.floor(minS / 2);
                const isLow = p.stock <= minS;

                return (
                  <tr key={p.id} className="hover:bg-slate-50/60 align-middle">
                    <td className="px-5 py-4 max-w-[240px]">
                      <div className="font-bold text-slate-900">{p.name}</div>
                      <div className="font-mono text-[10px] text-slate-400 mt-0.5">{p.sku}</div>
                    </td>
                    <td className="px-3 py-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-700">{p.category}</div>
                      <div className="text-[11px] text-slate-400">{p.unit}</div>
                    </td>
                    <td className="px-3 py-4 text-right whitespace-nowrap">
                      <div className="font-semibold text-slate-700">{formatIDR(p.hpp)}</div>
                      <div className="text-[10px] text-slate-400">Admin Operasional</div>
                    </td>
                    <td className="px-3 py-4 text-right whitespace-nowrap">
                      <div className="font-bold text-slate-900">{formatIDR(p.sell_price)}</div>
                      <div className="text-[10px] text-slate-400">Direktur (Super Admin)</div>
                    </td>
                    <td className="px-3 py-4 text-right whitespace-nowrap">
                      <div className="font-extrabold text-emerald-600">{marginPct}%</div>
                      <div className="text-[10px] text-slate-400">+{formatIDR(margin)}</div>
                    </td>
                    <td className="px-3 py-4 text-right whitespace-nowrap">
                      <span
                        className={`font-extrabold ${
                          isCritical ? "text-rose-600" : isLow ? "text-amber-600" : "text-slate-900"
                        }`}
                      >
                        {p.stock}
                      </span>{" "}
                      <span className="text-[11px] text-slate-400">/ min {minS}</span>
                    </td>
                    <td className="px-3 py-4 whitespace-nowrap font-bold">
                      {isCritical ? (
                        <span className="text-rose-600">Kritis</span>
                      ) : isLow ? (
                        <span className="text-amber-600">Menipis</span>
                      ) : (
                        <span className="text-emerald-600">Aman</span>
                      )}
                    </td>
                    <td className="px-5 py-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => openHistoryPanel(p)}
                          className="px-2.5 py-1.5 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1"
                        >
                          <History className="w-3 h-3" /> Riwayat
                        </button>
                        {canEditPrice && (
                          <button
                            onClick={() => openPricingPanel(p)}
                            className="px-2.5 py-1.5 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl text-[11px] font-semibold text-sky-700"
                          >
                            Atur Harga
                          </button>
                        )}
                        <button
                          onClick={() => openRestockPanel(p)}
                          className="px-2.5 py-1.5 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl text-[11px] font-semibold text-slate-800"
                        >
                          + Restock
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
    </div>
  );
}
