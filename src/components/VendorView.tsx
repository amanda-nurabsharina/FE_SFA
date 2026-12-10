"use client";

import { useMemo, useState } from "react";
import { Building2, Pencil, Plus, Search, Truck } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { formatIDR } from "@/lib/format";

type VendorFilter = "semua" | "supplier" | "ekspedisi";

export default function VendorView({
  vendors,
  payables,
  onRefresh,
  onNotify,
}: {
  vendors: any[];
  payables: any[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}) {
  const [filter, setFilter] = useState<VendorFilter>("semua");
  const [search, setSearch] = useState("");

  // Inline Form (Add / Edit Vendor — Image 2)
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [vendorType, setVendorType] = useState<"supplier" | "ekspedisi">("supplier");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [contactName, setContactName] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [defaultTermDays, setDefaultTermDays] = useState("14");
  const [bankAccount, setBankAccount] = useState("");
  const [notes, setNotes] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [busy, setBusy] = useState(false);

  // Compute live AP summary per vendor from payables
  const vendorAPMap = useMemo(() => {
    const map = new Map<number, { openTotal: number; openCount: number; overdueCount: number; overdueTotal: number }>();
    const now = Date.now();
    for (const ap of payables) {
      const rem = ap.remaining ?? 0;
      if (rem <= 0) continue;
      const isOverdue = ap.due_date && new Date(ap.due_date).getTime() < now;
      const cur = map.get(ap.vendor_id) || { openTotal: 0, openCount: 0, overdueCount: 0, overdueTotal: 0 };
      cur.openTotal += rem;
      cur.openCount += 1;
      if (isOverdue) {
        cur.overdueCount += 1;
        cur.overdueTotal += rem;
      }
      map.set(ap.vendor_id, cur);
    }
    return map;
  }, [payables]);

  const metrics = useMemo(() => {
    const activeVendors = vendors.filter((v) => v.is_active !== false);
    const supCount = activeVendors.filter((v) => v.vendor_type !== "ekspedisi").length;
    const eksCount = activeVendors.filter((v) => v.vendor_type === "ekspedisi").length;
    let totalOpenAP = 0;
    let openBillCount = 0;
    let overdueVendorCount = 0;
    let overdueTotal = 0;

    for (const [, stat] of vendorAPMap.entries()) {
      totalOpenAP += stat.openTotal;
      openBillCount += stat.openCount;
      if (stat.overdueCount > 0) {
        overdueVendorCount += 1;
        overdueTotal += stat.overdueTotal;
      }
    }

    return {
      activeCount: activeVendors.length,
      supCount,
      eksCount,
      totalOpenAP,
      openBillCount,
      overdueVendorCount,
      overdueTotal,
    };
  }, [vendors, vendorAPMap]);

  const counts = useMemo(
    () => ({
      all: vendors.length,
      supplier: vendors.filter((v) => v.vendor_type !== "ekspedisi").length,
      ekspedisi: vendors.filter((v) => v.vendor_type === "ekspedisi").length,
    }),
    [vendors]
  );

  const filtered = useMemo(() => {
    return vendors.filter((v) => {
      if (filter === "supplier" && v.vendor_type === "ekspedisi") return false;
      if (filter === "ekspedisi" && v.vendor_type !== "ekspedisi") return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${v.name} ${v.code} ${v.category || ""} ${v.contact_name || ""} ${v.city || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [vendors, filter, search]);

  const openAddForm = () => {
    setEditingId(null);
    setVendorType("supplier");
    setName("");
    setCategory("");
    setContactName("");
    setPhone("");
    setCity("");
    setDefaultTermDays("14");
    setBankAccount("");
    setNotes("");
    setIsActive(true);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openEditForm = (v: any) => {
    setEditingId(v.id);
    setVendorType(v.vendor_type === "ekspedisi" ? "ekspedisi" : "supplier");
    setName(v.name || "");
    setCategory(v.category || "");
    setContactName(v.contact_name || "");
    setPhone(v.phone || "");
    setCity(v.city || "");
    setDefaultTermDays(String(v.default_term_days || 14));
    setBankAccount(v.bank_account || "");
    setNotes(v.notes || "");
    setIsActive(v.is_active !== false);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    const payload = {
      vendor_type: vendorType,
      name: name.trim(),
      category: category.trim(),
      contact_name: contactName.trim(),
      phone: phone.trim(),
      city: city.trim(),
      default_term_days: Number(defaultTermDays) || 14,
      bank_account: bankAccount.trim(),
      notes: notes.trim(),
      is_active: isActive,
    };
    try {
      if (editingId) {
        await apiFetch(`/api/v1/vendors/${editingId}`, { method: "PUT", body: JSON.stringify(payload) });
        onNotify(`Data vendor ${payload.name} berhasil diperbarui.`);
      } else {
        await apiFetch("/api/v1/vendors", { method: "POST", body: JSON.stringify(payload) });
        onNotify(`Vendor baru ${payload.name} berhasil ditambahkan.`);
      }
      setShowForm(false);
      await onRefresh();
    } catch (err: any) {
      onNotify("Gagal menyimpan vendor: " + err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* HEADER */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl lg:text-3xl font-bold text-slate-900 tracking-tight">Master Vendor</h1>
          <p className="text-sm text-slate-500 mt-1">
            Database terpusat Supplier bahan baku dan armada Ekspedisi — otomatis mengisi termin &amp; dropdown pada Hutang Usaha, Restock Gudang, dan Pengiriman PO.
          </p>
        </div>
        <button
          onClick={() => (showForm ? setShowForm(false) : openAddForm())}
          className="px-4 py-2.5 bg-[#0B1628] hover:bg-slate-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm"
        >
          <Plus className="w-4 h-4" /> {showForm ? "Tutup Form" : "Tambah Vendor"}
        </button>
      </div>

      {/* 3 KPI CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200/80">
          <div className="text-xs text-slate-500">Vendor Aktif Terdaftar</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1.5">{metrics.activeCount} Vendor</div>
          <div className="text-[11px] text-slate-400 mt-1">
            {metrics.supCount} Supplier · {metrics.eksCount} Ekspedisi
          </div>
        </div>
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200/80">
          <div className="text-xs text-slate-500">Total Hutang Terbuka ke Vendor</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1.5">{formatIDR(metrics.totalOpenAP)}</div>
          <div className="text-[11px] text-slate-400 mt-1">{metrics.openBillCount} tagihan AP belum lunas</div>
        </div>
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200/80">
          <div className="text-xs text-slate-500">Vendor dengan Tagihan Telat</div>
          <div className="text-2xl font-extrabold text-rose-600 mt-1.5">{metrics.overdueVendorCount} Vendor</div>
          <div className="text-[11px] text-slate-400 mt-1">
            Nilai jatuh tempo: {formatIDR(metrics.overdueTotal)}
          </div>
        </div>
      </div>

      {/* INLINE FORM: EDIT / TAMBAH DATA VENDOR (Image 2) */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl p-6 shadow-md border border-slate-200 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {editingId ? "Edit Data Vendor" : "Tambah Vendor Baru"}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Simpan profil Supplier atau Ekspedisi agar termin pembayaran dan nama vendor selalu konsisten.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              Batal
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Tipe Vendor</label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setVendorType("supplier")}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border transition ${
                    vendorType === "supplier"
                      ? "bg-[#0B1628] text-white border-[#0B1628]"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  Supplier
                </button>
                <button
                  type="button"
                  onClick={() => setVendorType("ekspedisi")}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border transition ${
                    vendorType === "ekspedisi"
                      ? "bg-[#0B1628] text-white border-[#0B1628]"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  Ekspedisi
                </button>
              </div>
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Nama Perusahaan / Vendor</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: CV Kemasan Prima Banten"
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Kategori / Spesialisasi</label>
              <input
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Kemasan Botol HDPE & Karton"
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Nama PIC</label>
              <input
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Bpk. Dedi Kurniawan"
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">No. HP / WhatsApp</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0813-9902-7731"
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Kota / Rute Operasional</label>
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Serang"
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Termin Default (Hari)</label>
              <input
                type="number"
                min={1}
                value={defaultTermDays}
                onChange={(e) => setDefaultTermDays(e.target.value)}
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs"
              />
              <div className="text-[10px] text-slate-400 mt-1">
                Otomatis menghitung jatuh tempo saat catat tagihan AP / kirim PO.
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Rekening Pembayaran (Opsional)</label>
              <input
                value={bankAccount}
                onChange={(e) => setBankAccount(e.target.value)}
                placeholder="BRI 0341-01-004512-30-9 a.n. CV ..."
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Catatan (Opsional)</label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Pengadaan botol HDPE 500 ml, 1 liter, label, dan karton luar."
              className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300"
            />
            <span>Vendor Aktif (tampil pada pilihan dropdown transaksi baru)</span>
          </label>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-600"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2 bg-[#0B1628] hover:bg-slate-800 text-white rounded-xl text-xs font-bold shadow-sm"
            >
              {busy ? "Menyimpan..." : editingId ? "Simpan Perubahan" : "Simpan Vendor"}
            </button>
          </div>
        </form>
      )}

      {/* FILTER TABS & SEARCH */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex bg-slate-200/70 p-1 rounded-xl gap-1">
          {(
            [
              { k: "semua", l: `Semua (${counts.all})` },
              { k: "supplier", l: `Supplier (${counts.supplier})` },
              { k: "ekspedisi", l: `Ekspedisi (${counts.ekspedisi})` },
            ] as { k: VendorFilter; l: string }[]
          ).map((t) => (
            <button
              key={t.k}
              onClick={() => setFilter(t.k)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                filter === t.k ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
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
            placeholder="Cari nama, kode, kategori, PIC..."
            className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-sky-400"
          />
        </div>
      </div>

      {/* 6-COLUMN VENDOR TABLE */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200/70 text-[11px] font-semibold text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Vendor &amp; Kategori</th>
                <th className="px-4 py-3.5">PIC &amp; Kontak</th>
                <th className="px-4 py-3.5">Termin Default</th>
                <th className="px-4 py-3.5 text-right">Hutang Terbuka (AP)</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((v) => {
                const isEks = v.vendor_type === "ekspedisi";
                const apStat = vendorAPMap.get(v.id) || { openTotal: 0, openCount: 0, overdueCount: 0, overdueTotal: 0 };
                return (
                  <tr key={v.id} className="hover:bg-slate-50/60 align-top">
                    <td className="px-5 py-4">
                      <div className="flex items-start gap-3">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            isEks ? "bg-amber-50 text-amber-600" : "bg-sky-50 text-sky-600"
                          }`}
                        >
                          {isEks ? <Truck className="w-4 h-4" /> : <Building2 className="w-4 h-4" />}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[11px] text-slate-400 font-semibold">{v.code}</span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                                isEks ? "bg-amber-50 text-amber-700" : "bg-sky-50 text-sky-700"
                              }`}
                            >
                              {isEks ? "EKSPEDISI" : "SUPPLIER"}
                            </span>
                          </div>
                          <div className="font-bold text-slate-900 text-xs mt-0.5">{v.name}</div>
                          <div className="text-[11px] text-slate-500">
                            {v.category || "-"} {v.city ? `· ${v.city}` : ""}
                          </div>
                          {v.bank_account && (
                            <div className="text-[10px] text-slate-400 mt-0.5">Rek: {v.bank_account}</div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-800">{v.contact_name || "-"}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{v.phone || "-"}</div>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap font-semibold text-slate-700">
                      {v.default_term_days || 14} Hari
                    </td>
                    <td className="px-4 py-4 text-right whitespace-nowrap">
                      {apStat.openTotal > 0 ? (
                        <>
                          <div
                            className={`font-extrabold ${
                              apStat.overdueCount > 0 ? "text-rose-600" : "text-slate-900"
                            }`}
                          >
                            {formatIDR(apStat.openTotal)}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {apStat.openCount} tagihan terbuka
                            {apStat.overdueCount > 0 ? ` · ${apStat.overdueCount} telat` : ""}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="font-bold text-emerald-600">Rp 0</div>
                          <div className="text-[11px] text-slate-400 mt-0.5">Belum ada tagihan</div>
                        </>
                      )}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <span
                        className={`font-bold ${v.is_active !== false ? "text-emerald-600" : "text-slate-400"}`}
                      >
                        {v.is_active !== false ? "Aktif" : "Nonaktif"}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right whitespace-nowrap">
                      <button
                        onClick={() => openEditForm(v)}
                        className="px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 inline-flex items-center gap-1"
                      >
                        <Pencil className="w-3.5 h-3.5" /> Edit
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
  );
}
