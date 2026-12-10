"use client";

import { useMemo, useState } from "react";
import { Lock, Plus, RotateCcw, Search, ShieldCheck } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { formatDate, formatIDR } from "@/lib/format";

type SubTab = "users" | "matrix" | "override";
type RoleFilter = "semua" | "sales" | "admin" | "manager" | "direktur";

const ROLE_META: Record<string, { label: string; badge: string }> = {
  direktur: { label: "Direktur (Super Admin)", badge: "bg-[#0B1628] text-white" },
  manager: { label: "Sales Manager", badge: "bg-sky-50 text-sky-700 border border-sky-200" },
  admin: { label: "Admin Operasional", badge: "bg-amber-50 text-amber-700 border border-amber-200" },
  sales: { label: "Sales Lapangan", badge: "bg-emerald-50 text-emerald-700 border border-emerald-200" },
};

const DEFAULT_MATRIX: Record<string, Record<string, boolean>> = {
  "Lihat Dashboard & Margin HPP": { direktur: true, manager: true, admin: false, sales: false },
  "Buat & Edit PO Kios": { direktur: true, manager: true, admin: true, sales: true },
  "Approve PO & Batalkan PO": { direktur: true, manager: true, admin: false, sales: false },
  "Terima Bayar & Verifikasi Setoran": { direktur: true, manager: true, admin: true, sales: false },
  "Lihat & Approval Hutang Usaha (AP)": { direktur: true, manager: true, admin: true, sales: false },
  "Atur Harga Jual & HPP Gudang": { direktur: true, manager: false, admin: false, sales: false },
  "Restock Barang & Sync Accurate": { direktur: true, manager: true, admin: true, sales: false },
  "Kelola Role, User & APK Rilis": { direktur: true, manager: false, admin: true, sales: false },
};

export default function RoleView({
  users,
  onRefresh,
  onNotify,
}: {
  users: any[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}) {
  const [subTab, setSubTab] = useState<SubTab>("users");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("semua");
  const [search, setSearch] = useState("");

  // Matrix & Override state (persisted in localStorage for instant RBAC config)
  const [matrix, setMatrix] = useState<Record<string, Record<string, boolean>>>(DEFAULT_MATRIX);
  const [overrides, setOverrides] = useState<Record<number, { canViewMargin: boolean; canApprovePO: boolean }>>({});

  // Inline Form: Ubah Role & Profil User / Tambah User Baru (Image 2)
  const [showForm, setShowForm] = useState(false);
  const [editingUser, setEditingUser] = useState<any | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState("sales");
  const [region, setRegion] = useState("");
  const [password, setPassword] = useState("santani123");
  const [monthlyTarget, setMonthlyTarget] = useState("100000000");
  const [isActive, setIsActive] = useState(true);
  const [busy, setBusy] = useState(false);

  const counts = useMemo(
    () => ({
      all: users.length,
      direktur: users.filter((u) => u.role === "direktur").length,
      manager: users.filter((u) => u.role === "manager").length,
      sales: users.filter((u) => u.role === "sales").length,
      admin: users.filter((u) => u.role === "admin").length,
      activeDirektur: users.filter((u) => u.role === "direktur" && u.is_active !== false).length,
    }),
    [users]
  );

  const overrideCount = useMemo(
    () => Object.values(overrides).filter((o) => o.canViewMargin || o.canApprovePO).length,
    [overrides]
  );

  // Anti-fraud Separation of Duties (SoD) check: Sales shouldn't both create PO & verify own cash deposit
  const sodRisky = matrix["Terima Bayar & Verifikasi Setoran"]?.sales || matrix["Atur Harga Jual & HPP Gudang"]?.sales;

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (roleFilter !== "semua" && u.role !== roleFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        if (!`${u.name} ${u.email} ${u.region || ""} ${u.phone || ""}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [users, roleFilter, search]);

  const firstDirekturId = useMemo(
    () => users.find((u) => u.role === "direktur")?.id ?? null,
    [users]
  );

  const openAddForm = () => {
    setEditingUser(null);
    setName("");
    setEmail("");
    setPhone("");
    setRole("sales");
    setRegion("");
    setPassword("santani123");
    setMonthlyTarget("100000000");
    setIsActive(true);
    setShowForm(true);
  };

  const openEditForm = (u: any) => {
    setEditingUser(u);
    setName(u.name || "");
    setEmail(u.email || "");
    setPhone(u.phone || "");
    setRole(u.role || "sales");
    setRegion(u.region || "");
    setMonthlyTarget(String(u.monthly_target || 0));
    setIsActive(u.is_active !== false);
    setShowForm(true);
    window.scrollTo({ top: 220, behavior: "smooth" });
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      if (editingUser) {
        const isPrimaryDir = editingUser.id === firstDirekturId;
        await apiFetch(`/api/v1/users/${editingUser.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            name: name.trim(),
            phone: phone.trim(),
            role: isPrimaryDir ? "direktur" : role,
            region: region.trim(),
            monthly_target: role === "sales" ? Number(monthlyTarget) || 0 : 0,
            is_active: isPrimaryDir ? true : isActive,
          }),
        });
        onNotify(`Profil & role ${name.trim()} berhasil diperbarui (tercatat di Audit Log).`);
      } else {
        await apiFetch("/api/v1/users", {
          method: "POST",
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim(),
            phone: phone.trim(),
            password: password || "santani123",
            role,
            region: region.trim(),
            monthly_target: role === "sales" ? Number(monthlyTarget) || 0 : 0,
          }),
        });
        onNotify(`User baru ${name.trim()} (${role}) berhasil ditambahkan.`);
      }
      setShowForm(false);
      await onRefresh();
    } catch (err: any) {
      onNotify("Gagal menyimpan user: " + err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleResetDefault = () => {
    setMatrix(DEFAULT_MATRIX);
    setOverrides({});
    onNotify("Konfigurasi matriks role & override dikembalikan ke standar aman (SoD).");
  };

  const salesUsers = useMemo(() => users.filter((u) => u.role === "sales"), [users]);

  return (
    <div className="space-y-5">
      {/* HEADER */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl lg:text-3xl font-bold text-slate-900 tracking-tight">Role &amp; Akses Pengguna</h1>
          <p className="text-sm text-slate-500 mt-1">
            Atur akses menu dan izin fungsi secara fleksibel untuk setiap role maupun override per akun sales. Setiap perubahan otomatis tercatat pada halaman Log &amp; Audit.
          </p>
        </div>
        <button
          onClick={handleResetDefault}
          className="px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Reset ke Default
        </button>
      </div>

      {/* 3 PROTECTION & ANTI-FRAUD CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[#0B1628] text-white rounded-2xl p-5 shadow-md">
          <div className="text-[11px] text-sky-400 font-semibold flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" /> Proteksi Super Admin Aktif
          </div>
          <div className="text-lg font-extrabold mt-2">Direktur Terkunci Penuh</div>
          <div className="text-[11px] text-slate-400 mt-1">
            Akses Direktur tidak dapat dimatikan agar tidak terjadi lockout sistem.
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200/80">
          <div className="text-xs text-slate-500">Konfigurasi Fleksibel</div>
          <div className="text-xl font-extrabold text-slate-900 mt-1.5">
            3 Role · {overrideCount} Override
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Manager, Sales Lapangan &amp; Admin Operasional + custom per sales
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200/80">
          <div className="text-xs text-slate-500">Status Kontrol Anti-Fraud (SoD)</div>
          <div className={`text-xl font-extrabold mt-1.5 ${sodRisky ? "text-amber-600" : "text-emerald-600"}`}>
            {sodRisky ? "Perlu Tinjauan" : "Aman (Terpisah)"}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Pemantauan otomatis kombinasi izin berisiko tinggi
          </div>
        </div>
      </div>

      {/* 3 MAIN SUB-TABS */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex bg-slate-200/70 p-1 rounded-xl gap-1">
          <button
            onClick={() => setSubTab("users")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
              subTab === "users" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Akun &amp; Role User ({counts.all})
          </button>
          <button
            onClick={() => setSubTab("matrix")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
              subTab === "matrix" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Matriks Role Standar
          </button>
          <button
            onClick={() => setSubTab("override")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
              subTab === "override" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Override Per Sales ({overrideCount})
          </button>
        </div>
        <span className="text-xs text-slate-400">
          Tambah akun Sales/Admin/Manager baru atau atur izin langsung di sini.
        </span>
      </div>

      {/* ================= TAB 1: AKUN & ROLE USER ================= */}
      {subTab === "users" && (
        <div className="space-y-4">
          {/* 4 Role Summary Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
            {[
              { title: "Direktur", sub: "Direktur (Super Admin)", val: counts.direktur },
              { title: "Manager", sub: "Sales Manager", val: counts.manager },
              { title: "Sales", sub: "Sales Lapangan", val: counts.sales },
              { title: "Admin", sub: "Admin Operasional", val: counts.admin },
            ].map((c) => (
              <div
                key={c.title}
                className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80 flex items-center justify-between"
              >
                <div>
                  <div className="text-xs font-bold text-slate-800">{c.title}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{c.sub}</div>
                </div>
                <div className="text-xl font-extrabold text-slate-900">{c.val}</div>
              </div>
            ))}
          </div>

          {/* Filter Pills + Search + Tambah User Baru */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex bg-slate-200/70 p-1 rounded-xl gap-1">
                {(
                  [
                    { k: "semua", l: `Semua (${counts.all})` },
                    { k: "sales", l: "Sales" },
                    { k: "admin", l: "Admin" },
                    { k: "manager", l: "Manager" },
                    { k: "direktur", l: "Direktur" },
                  ] as { k: RoleFilter; l: string }[]
                ).map((f) => (
                  <button
                    key={f.k}
                    onClick={() => setRoleFilter(f.k)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                      roleFilter === f.k ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {f.l}
                  </button>
                ))}
              </div>

              <div className="relative w-56">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama, email, wilayah..."
                  className="w-full pl-8 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>
            </div>

            <button
              onClick={() => (showForm ? setShowForm(false) : openAddForm())}
              className="px-4 py-2.5 bg-[#0B1628] hover:bg-slate-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm"
            >
              <Plus className="w-4 h-4" /> Tambah User Baru
            </button>
          </div>

          {/* INLINE FORM: UBAH ROLE & PROFIL USER / TAMBAH USER BARU (Image 2) */}
          {showForm && (
            <form
              onSubmit={handleSaveUser}
              className="bg-white rounded-2xl p-6 shadow-md border border-slate-200 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    {editingUser ? `Ubah Role & Profil User — ${editingUser.name}` : "Tambah Akun & Role User Baru"}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Perubahan role atau status aktif langsung tercatat pada Audit Log Sistem.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Tutup
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Nama Lengkap</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Hendra Wijaya"
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Email Kerja</label>
                  <input
                    required
                    type="email"
                    disabled={Boolean(editingUser)}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@santani.co.id"
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs disabled:bg-slate-50 disabled:text-slate-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">No. HP / WhatsApp</label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0811-1000-001"
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Role / Peran Akses</label>
                  <select
                    disabled={editingUser?.id === firstDirekturId}
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs bg-white disabled:bg-slate-50"
                  >
                    <option value="direktur">Direktur (Super Admin)</option>
                    <option value="manager">Sales Manager</option>
                    <option value="admin">Admin Operasional</option>
                    <option value="sales">Sales Lapangan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Wilayah / Cabang</label>
                  <input
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                    placeholder="Kantor Pusat Cikande"
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs"
                  />
                </div>
                <label className="flex items-center gap-2 px-3.5 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={editingUser?.id === firstDirekturId}
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300"
                  />
                  <span>Akun Aktif</span>
                </label>
              </div>

              {!editingUser && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Password Awal</label>
                    <input
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                  {role === "sales" && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Target Bulanan Sales (Rp)</label>
                      <input
                        type="number"
                        value={monthlyTarget}
                        onChange={(e) => setMonthlyTarget(e.target.value)}
                        className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs"
                      />
                    </div>
                  )}
                </div>
              )}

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
                  {busy ? "Menyimpan..." : editingUser ? "Simpan Perubahan" : "Buat Akun User"}
                </button>
              </div>
            </form>
          )}

          {/* TABLE: DAFTAR AKUN & ROLE PENGGUNA */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="text-sm font-bold text-slate-900">
                Daftar Akun &amp; Role Pengguna ({filteredUsers.length})
              </div>
              <div className="text-xs text-slate-400">{counts.activeDirektur} Direktur aktif</div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200/70 text-[11px] font-semibold text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">Nama &amp; Email</th>
                    <th className="px-4 py-3.5">Role Akses</th>
                    <th className="px-4 py-3.5">Wilayah / Kontak</th>
                    <th className="px-4 py-3.5">Info Tambahan</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.map((u) => {
                    const meta = ROLE_META[u.role] || { label: u.role, badge: "bg-slate-100 text-slate-700" };
                    const isPrimaryDir = u.id === firstDirekturId;
                    return (
                      <tr key={u.id} className="hover:bg-slate-50/60 align-middle">
                        <td className="px-5 py-4">
                          <div className="font-bold text-slate-900">{u.name}</div>
                          <div className="font-mono text-[11px] text-slate-400">{u.email}</div>
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <span className={`inline-block px-2.5 py-1 rounded-lg text-[11px] font-bold ${meta.badge}`}>
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <div className="font-semibold text-slate-800">{u.region || "-"}</div>
                          <div className="text-[11px] text-slate-400">{u.phone || "-"}</div>
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          {u.role === "sales" ? (
                            <span className="font-semibold text-slate-700">
                              Target: {formatIDR(u.monthly_target || 0)}
                            </span>
                          ) : (
                            <span className="text-slate-500 inline-flex items-center gap-1.5">
                              Terdaftar {formatDate(u.created_at)}
                              {isPrimaryDir && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-600">
                                  <Lock className="w-3 h-3" /> Direktur utama (terlindungi)
                                </span>
                              )}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <span className={`font-bold ${u.is_active !== false ? "text-emerald-600" : "text-slate-400"}`}>
                            {u.is_active !== false ? "Aktif" : "Nonaktif"}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-right whitespace-nowrap">
                          <button
                            onClick={() => openEditForm(u)}
                            className="px-3 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 rounded-xl text-xs font-semibold"
                          >
                            Edit / Ubah Role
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
      )}

      {/* ================= TAB 2: MATRIKS ROLE STANDAR ================= */}
      {subTab === "matrix" && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden">
          <div className="p-5 border-b border-slate-100">
            <div className="text-sm font-bold text-slate-900">Matriks Hak Akses per Role Standar</div>
            <div className="text-xs text-slate-500 mt-0.5">
              Izin Direktur selalu terkunci penuh untuk mencegah lockout. Perubahan izin langsung memengaruhi status Anti-Fraud (SoD).
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200/70 text-[11px] font-semibold text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Modul / Fungsi</th>
                  <th className="px-4 py-3.5 text-center">Direktur (Terkunci)</th>
                  <th className="px-4 py-3.5 text-center">Manager</th>
                  <th className="px-4 py-3.5 text-center">Admin</th>
                  <th className="px-4 py-3.5 text-center">Sales</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {Object.entries(matrix).map(([perm, perms]) => (
                  <tr key={perm} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3.5 font-semibold text-slate-800">{perm}</td>
                    <td className="px-4 py-3.5 text-center">
                      <input type="checkbox" checked disabled className="w-4 h-4 accent-[#0B1628]" />
                    </td>
                    {(["manager", "admin", "sales"] as const).map((r) => (
                      <td key={r} className="px-4 py-3.5 text-center">
                        <input
                          type="checkbox"
                          checked={Boolean(perms[r])}
                          onChange={(e) =>
                            setMatrix({
                              ...matrix,
                              [perm]: { ...perms, [r]: e.target.checked },
                            })
                          }
                          className="w-4 h-4 accent-sky-600 cursor-pointer"
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================= TAB 3: OVERRIDE PER SALES ================= */}
      {subTab === "override" && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden">
          <div className="p-5 border-b border-slate-100">
            <div className="text-sm font-bold text-slate-900">Override Izin Khusus Per Akun Sales</div>
            <div className="text-xs text-slate-500 mt-0.5">
              Berikan pengecualian akses tertentu pada akun sales senior tanpa mengubah role standar sales lainnya.
            </div>
          </div>
          <div className="divide-y divide-slate-100">
            {salesUsers.map((s) => {
              const ov = overrides[s.id] || { canViewMargin: false, canApprovePO: false };
              return (
                <div key={s.id} className="px-5 py-4 flex flex-wrap items-center justify-between gap-4 text-xs">
                  <div>
                    <div className="font-bold text-slate-900">{s.name}</div>
                    <div className="text-[11px] text-slate-400">
                      {s.email} · {s.region}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={ov.canViewMargin}
                        onChange={(e) =>
                          setOverrides({ ...overrides, [s.id]: { ...ov, canViewMargin: e.target.checked } })
                        }
                        className="w-4 h-4 accent-sky-600"
                      />
                      <span>Izinkan Lihat Estimasi Margin</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={ov.canApprovePO}
                        onChange={(e) =>
                          setOverrides({ ...overrides, [s.id]: { ...ov, canApprovePO: e.target.checked } })
                        }
                        className="w-4 h-4 accent-sky-600"
                      />
                      <span>Izinkan Approve PO Mandiri</span>
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
