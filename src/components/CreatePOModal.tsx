"use client";

import { useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { formatIDR } from "@/lib/format";

interface LineItem {
  product_id: number;
  qty: number;
}

export default function CreatePOModal({
  kiosks,
  products,
  onClose,
  onSuccess,
}: {
  kiosks: any[];
  products: any[];
  onClose: () => void;
  onSuccess: (msg: string) => void;
}) {
  const [kioskId, setKioskId] = useState(kiosks[0]?.id ? String(kiosks[0].id) : "");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<LineItem[]>([
    { product_id: products[0]?.id || 0, qty: 10 },
  ]);
  const [submitting, setSubmitting] = useState(false);

  const addLine = () => {
    setLines([...lines, { product_id: products[0]?.id || 0, qty: 5 }]);
  };

  const removeLine = (idx: number) => {
    setLines(lines.filter((_, i) => i !== idx));
  };

  const updateLine = (idx: number, patch: Partial<LineItem>) => {
    setLines(lines.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  };

  const totals = lines.reduce(
    (acc, l) => {
      const p = products.find((x) => x.id === l.product_id);
      if (!p) return acc;
      const qty = Math.max(1, l.qty || 1);
      acc.omzet += p.sell_price * qty;
      acc.hpp += p.hpp * qty;
      return acc;
    },
    { omzet: 0, hpp: 0 }
  );
  const profit = totals.omzet - totals.hpp;
  const marginPct = totals.omzet > 0 ? ((profit / totals.omzet) * 100).toFixed(1) : "0.0";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kioskId || lines.length === 0) return;
    setSubmitting(true);
    try {
      await apiFetch("/api/v1/orders", {
        method: "POST",
        body: JSON.stringify({
          kiosk_id: Number(kioskId),
          notes,
          items: lines.map((l) => ({ product_id: Number(l.product_id), qty: Math.max(1, Number(l.qty) || 1) })),
        }),
      });
      onSuccess(`PO baru (${lines.length} item, ${formatIDR(totals.omzet)}) berhasil dibuat dengan Snapshot HPP.`);
      onClose();
    } catch (err: any) {
      alert("Gagal buat PO: " + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-bold text-slate-900">Buat PO Multi-Item (Snapshot HPP Otomatis)</h3>
            <p className="text-xs text-slate-500">Tambahkan satu atau beberapa produk gudang dalam 1 PO Kios.</p>
          </div>
          <button type="button" onClick={onClose}>
            <X className="w-5 h-5 text-slate-400" />
          </button>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Pilih Kios / Pelanggan</label>
          <select
            value={kioskId}
            onChange={(e) => setKioskId(e.target.value)}
            required
            className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
          >
            <option value="">-- Pilih Kios --</option>
            {kiosks.map((k) => (
              <option key={k.id} value={k.id}>
                {k.name} ({k.city}) — Sisa Limit: {formatIDR(k.credit_limit - k.ar_balance)}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-600">Daftar Item Produk</label>
            <button
              type="button"
              onClick={addLine}
              className="text-xs font-semibold text-sky-600 hover:text-sky-700 flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Tambah Baris Produk
            </button>
          </div>
          {lines.map((line, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <select
                value={line.product_id}
                onChange={(e) => updateLine(idx, { product_id: Number(e.target.value) })}
                className="flex-1 px-3 py-2 border border-slate-200 rounded-xl text-xs"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {formatIDR(p.sell_price)} (Stok: {p.stock} {p.unit})
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                value={line.qty}
                onChange={(e) => updateLine(idx, { qty: Number(e.target.value) })}
                className="w-20 px-2.5 py-2 border border-slate-200 rounded-xl text-xs text-center"
              />
              {lines.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeLine(idx)}
                  className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Catatan Pengiriman</label>
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Contoh: Kirim dari Gudang Karawang via armada truk"
            className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
          />
        </div>

        <div className="bg-slate-900 text-white rounded-xl p-4 grid grid-cols-3 gap-3 text-xs">
          <div>
            <div className="text-slate-400">Total Omzet PO</div>
            <div className="text-base font-bold text-sky-400">{formatIDR(totals.omzet)}</div>
          </div>
          <div>
            <div className="text-slate-400">Snapshot HPP</div>
            <div className="text-base font-bold">{formatIDR(totals.hpp)}</div>
          </div>
          <div>
            <div className="text-slate-400">Est. Laba ({marginPct}%)</div>
            <div className="text-base font-bold text-emerald-400">{formatIDR(profit)}</div>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="px-4 py-2 text-xs font-semibold text-slate-600">
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 bg-[#0B1628] hover:bg-slate-800 text-white text-xs font-semibold rounded-xl"
          >
            {submitting ? "Menyimpan..." : "Simpan & Kirim PO"}
          </button>
        </div>
      </form>
    </div>
  );
}
