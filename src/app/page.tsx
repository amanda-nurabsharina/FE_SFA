"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Building2,
  CheckCircle2,
  CreditCard,
  Download,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  Lock,
  Package,
  Plus,
  RefreshCw,
  Shield,
  Smartphone,
  Store,
  Upload,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { API_URL, apiFetch, getToken, setToken } from "@/lib/api";
import { formatDate, formatIDR, formatShortIDR } from "@/lib/format";
import TrendChart, { TrendPoint } from "@/components/TrendChart";

type RoleType = "direktur" | "manager" | "sales" | "admin";
type NavKey =
  | "dashboard"
  | "pesanan"
  | "penagihan"
  | "hutang"
  | "vendor"
  | "kios"
  | "sales"
  | "inventori"
  | "audit"
  | "laporan"
  | "role"
  | "apk";

interface UserInfo {
  id: number;
  name: string;
  email: string;
  phone: string;
  role: RoleType;
  region: string;
  monthly_target: number;
}

interface ExecDashboard {
  period_label: string;
  omzet_this_month: number;
  orders_count_this_month: number;
  monthly_target: number;
  target_achievement_pct: number;
  cash_in_two_months: number;
  cash_in_target_pct: number;
  cash_in_vs_omzet_pct: number;
  est_gross_profit: number;
  total_hpp_this_month: number;
  gross_margin_pct: number;
  profit_delta_vs_prev: number;
  profit_delta_pct: number;
  omzet_delta_pct: number;
  cash_position: number;
  total_ar: number;
  overdue_ar: number;
  overdue_ar_count: number;
  total_ap: number;
  overdue_ap_count: number;
  pending_approvals_count: number;
  low_stock_count: number;
  cash_deposit_alerts: { sales_id: number; sales_name: string; total_held: number; oldest_days: number; items_count: number }[];
  total_cash_held_alert: number;
  trend_three_months: TrendPoint[];
}

export default function SantaniSFAPage() {
  const [activeNav, setActiveNav] = useState<NavKey>("dashboard");
  const [user, setUser] = useState<UserInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  // Data states
  const [dash, setDash] = useState<ExecDashboard | null>(null);
  const [orders, setOrders] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [collections, setCollections] = useState<any[]>([]);
  const [payables, setPayables] = useState<any[]>([]);
  const [vendors, setVendors] = useState<any[]>([]);
  const [kiosks, setKiosks] = useState<any[]>([]);
  const [salesTeam, setSalesTeam] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [syncLogs, setSyncLogs] = useState<any[]>([]);
  const [accConfig, setAccConfig] = useState<any>(null);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [releases, setReleases] = useState<any[]>([]);
  const [permanentApkUrl, setPermanentApkUrl] = useState(`${API_URL}/api/v1/releases/latest/download`);

  // Create PO Modal
  const [showPOModal, setShowPOModal] = useState(false);
  const [poKioskId, setPoKioskId] = useState("");
  const [poProductId, setPoProductId] = useState("");
  const [poQty, setPoQty] = useState("10");
  const [poNotes, setPoNotes] = useState("");

  // APK Upload form
  const [apkVersion, setApkVersion] = useState("1.0.0");
  const [apkCode, setApkCode] = useState("1");
  const [apkNotes, setApkNotes] = useState("Rilis awal Santani Sales Mobile (Input PO, GPS Check-in, Tracking & Setoran Tunai)");
  const [apkFile, setApkFile] = useState<File | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const loadAllData = useCallback(async () => {
    try {
      const [
        dashRes,
        ordersRes,
        invRes,
        colRes,
        apRes,
        vendRes,
        kioskRes,
        salesRes,
        prodRes,
        auditRes,
        syncRes,
        accRes,
        relRes,
      ] = await Promise.all([
        apiFetch("/api/v1/dashboard/executive"),
        apiFetch("/api/v1/orders"),
        apiFetch("/api/v1/invoices-ar"),
        apiFetch("/api/v1/cash-collections"),
        apiFetch("/api/v1/payables-ap"),
        apiFetch("/api/v1/vendors"),
        apiFetch("/api/v1/kiosks"),
        apiFetch("/api/v1/sales-team"),
        apiFetch("/api/v1/products"),
        apiFetch("/api/v1/audit-logs"),
        apiFetch("/api/v1/accurate/logs"),
        apiFetch("/api/v1/accurate/config"),
        apiFetch("/api/v1/releases"),
      ]);
      setDash(dashRes.data);
      setOrders(ordersRes.data || []);
      setInvoices(invRes.data || []);
      setCollections(colRes.data || []);
      setPayables(apRes.data || []);
      setVendors(vendRes.data || []);
      setKiosks(kioskRes.data || []);
      setSalesTeam(salesRes.data || []);
      setProducts(prodRes.data || []);
      setAuditLogs(auditRes.data || []);
      setSyncLogs(syncRes.data || []);
      setAccConfig(accRes.data || null);
      setReleases(relRes.data || []);
      if (relRes.permanent_latest_url) setPermanentApkUrl(relRes.permanent_latest_url);

      try {
        const usersRes = await apiFetch("/api/v1/users");
        setUsersList(usersRes.data || []);
      } catch {
        setUsersList([]);
      }
    } catch (e: any) {
      notify("Gagal memuat data API: " + e.message);
    }
  }, []);

  const switchRole = useCallback(
    async (role: RoleType) => {
      setLoading(true);
      try {
        const res = await fetch(`${API_URL}/api/v1/auth/demo-switch`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role }),
        }).then((r) => r.json());
        if (res.token) {
          setToken(res.token);
          setUser(res.user);
          await loadAllData();
        }
      } catch (e: any) {
        notify("Gagal menghubungi backend API (" + API_URL + "): " + e.message);
      } finally {
        setLoading(false);
      }
    },
    [loadAllData]
  );

  useEffect(() => {
    const init = async () => {
      const existing = getToken();
      if (existing) {
        try {
          const me = await apiFetch("/api/v1/auth/me");
          setUser(me.user);
          await loadAllData();
          setLoading(false);
          return;
        } catch {
          // fallback to demo direktur
        }
      }
      await switchRole("direktur");
    };
    init();
  }, [loadAllData, switchRole]);

  const handleCreatePO = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!poKioskId || !poProductId) return;
    try {
      await apiFetch("/api/v1/orders", {
        method: "POST",
        body: JSON.stringify({
          kiosk_id: Number(poKioskId),
          notes: poNotes,
          items: [{ product_id: Number(poProductId), qty: Number(poQty) || 1 }],
        }),
      });
      setShowPOModal(false);
      setPoNotes("");
      notify("PO baru berhasil dibuat (Snapshot HPP tersimpan).");
      await loadAllData();
    } catch (err: any) {
      notify("Gagal buat PO: " + err.message);
    }
  };

  const handleApprovePO = async (id: number) => {
    try {
      const res = await apiFetch(`/api/v1/orders/${id}/approve`, { method: "POST" });
      notify(res.sync_result?.message || "PO disetujui & disinkronkan ke Accurate.");
      await loadAllData();
    } catch (err: any) {
      notify("Gagal approve PO: " + err.message);
    }
  };

  const handleVerifyDeposit = async (id: number) => {
    try {
      await apiFetch(`/api/v1/cash-collections/${id}/verify`, { method: "POST" });
      notify("Setoran tunai berhasil diverifikasi. Cash-In diperbarui.");
      await loadAllData();
    } catch (err: any) {
      notify("Gagal verifikasi: " + err.message);
    }
  };

  const handleApproveAP = async (id: number) => {
    try {
      await apiFetch(`/api/v1/payables-ap/${id}/approve`, { method: "POST" });
      notify("Pembayaran hutang usaha berhasil disetujui.");
      await loadAllData();
    } catch (err: any) {
      notify("Gagal approve AP: " + err.message);
    }
  };

  const handleAccurateSync = async () => {
    try {
      const res = await apiFetch("/api/v1/accurate/sync", { method: "POST" });
      notify(res.data?.message || "Sinkronisasi Accurate berhasil.");
      await loadAllData();
    } catch (err: any) {
      notify("Sync Accurate gagal: " + err.message);
    }
  };

  const handleSaveAccurateMode = async (mode: string) => {
    try {
      const res = await apiFetch("/api/v1/accurate/config", {
        method: "PUT",
        body: JSON.stringify({
          mode,
          company_db_name: accConfig?.company_db_name || "PT Santani Agro Perkasa",
          desktop_username: accConfig?.desktop_username || "",
          firebird_dsn: accConfig?.firebird_dsn || "",
          client_id: accConfig?.client_id || "",
          host: accConfig?.host || "",
        }),
      });
      setAccConfig(res.data);
      notify(res.test_message || "Konfigurasi Accurate diperbarui.");
    } catch (err: any) {
      notify("Gagal menyimpan config Accurate: " + err.message);
    }
  };

  const handleUploadAPK = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apkFile) {
      notify("Pilih file .apk terlebih dahulu.");
      return;
    }
    const fd = new FormData();
    fd.append("version_name", apkVersion);
    fd.append("version_code", apkCode);
    fd.append("release_notes", apkNotes);
    fd.append("apk", apkFile);
    try {
      await apiFetch("/api/v1/releases", { method: "POST", body: fd });
      setApkFile(null);
      notify("APK versi " + apkVersion + " berhasil dipublish! Sales bisa langsung unduh.");
      await loadAllData();
    } catch (err: any) {
      notify("Gagal upload APK: " + err.message);
    }
  };

  const navItems: { key: NavKey; label: string; icon: any; badge?: string; badgeColor?: string }[] = [
    { key: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { key: "pesanan", label: "Pesanan", icon: FileText },
    {
      key: "penagihan",
      label: "Penagihan",
      icon: CreditCard,
      badge: dash && dash.overdue_ar_count > 0 ? `${dash.overdue_ar_count} telat` : undefined,
      badgeColor: "text-rose-400",
    },
    {
      key: "hutang",
      label: "Hutang Usaha",
      icon: Wallet,
      badge: dash && dash.overdue_ap_count > 0 ? `${dash.overdue_ap_count} telat` : undefined,
      badgeColor: "text-rose-400",
    },
    { key: "vendor", label: "Master Vendor", icon: Building2 },
    { key: "kios", label: "Master Kios", icon: Store },
    { key: "sales", label: "Tim Sales", icon: Users },
    {
      key: "inventori",
      label: "Inventori",
      icon: Package,
      badge: dash && dash.low_stock_count > 0 ? `${dash.low_stock_count} rendah` : undefined,
      badgeColor: "text-amber-400",
    },
    { key: "audit", label: "Log & Accurate", icon: RefreshCw },
    { key: "laporan", label: "Laporan", icon: BarChart3 },
    { key: "role", label: "Role & Akses", icon: Shield },
    { key: "apk", label: "Unduh APK Sales", icon: Smartphone, badge: "APK", badgeColor: "text-sky-400" },
  ];

  const roleLabels: Record<RoleType, string> = {
    direktur: "Direktur",
    manager: "Manager",
    sales: "Sales",
    admin: "Admin",
  };

  return (
    <div className="min-h-screen flex bg-[#f3f6fb]">
      {/* SIDEBAR — Exact Santani SFA Dark Navy */}
      <aside className="w-64 bg-[#0B1628] text-slate-300 flex flex-col shrink-0 sticky top-0 h-screen">
        <div className="p-5 flex items-center gap-3 border-b border-slate-800/80">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-400 to-blue-600 text-white font-bold text-lg flex items-center justify-center shadow">
            S
          </div>
          <div>
            <div className="text-white font-bold text-sm leading-tight">Santani SFA</div>
            <div className="text-[11px] text-slate-400">PT Santani Agro Perkasa</div>
          </div>
        </div>

        <div className="px-4 pt-4 pb-1 text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
          Navigasi
        </div>
        <nav className="flex-1 overflow-y-auto px-3 space-y-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.key;
            return (
              <button
                key={item.key}
                onClick={() => setActiveNav(item.key)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm transition ${
                  active ? "bg-[#162844] text-white font-semibold" : "hover:bg-[#13223b] text-slate-300"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className={`w-4 h-4 ${active ? "text-sky-400" : "text-slate-400"}`} />
                  {item.label}
                </span>
                {item.badge && (
                  <span className={`text-[11px] font-semibold ${item.badgeColor || "text-slate-400"}`}>
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* AKSES ROLE SWITCHER */}
        <div className="p-4 border-t border-slate-800/80 bg-[#08101e]">
          <div className="text-[10px] font-semibold tracking-wider text-slate-500 uppercase mb-2">
            Akses Role
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {(["direktur", "manager", "sales", "admin"] as RoleType[]).map((r) => {
              const selected = user?.role === r;
              return (
                <button
                  key={r}
                  onClick={() => switchRole(r)}
                  className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition ${
                    selected
                      ? "bg-white text-slate-900 shadow"
                      : "bg-[#13223b] text-slate-300 hover:bg-[#1c3154]"
                  }`}
                >
                  {roleLabels[r]}
                </button>
              );
            })}
          </div>
          <div className="mt-2.5 text-[11px] text-sky-400">
            {user?.role === "direktur"
              ? "Mode Super Admin · Akses penuh"
              : `${user?.name || "Memuat..."} · ${user?.role || ""}`}
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <main className="flex-1 p-6 lg:p-8 overflow-y-auto">
        {toast && (
          <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-xl text-sm flex items-center gap-2 border border-slate-700">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>{toast}</span>
          </div>
        )}

        {/* TOP HEADER */}
        <header className="flex flex-wrap items-start justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl lg:text-3xl font-bold text-slate-900 tracking-tight">
              {activeNav === "dashboard"
                ? `Dashboard Eksekutif — ${user ? roleLabels[user.role] : "Direktur"}`
                : navItems.find((n) => n.key === activeNav)?.label}
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Ringkasan visual komprehensif performa perusahaan, arus kas AR/AP, tim sales, inventori gudang & integrasi Accurate.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setActiveNav("role")}
              className="px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 shadow-sm"
            >
              <Shield className="w-3.5 h-3.5" /> Role & Akses
            </button>
            <button
              onClick={() => setActiveNav("sales")}
              className="px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 shadow-sm"
            >
              <Users className="w-3.5 h-3.5" /> Tim Sales
            </button>
            <button
              onClick={() => setActiveNav("laporan")}
              className="px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 shadow-sm"
            >
              <BarChart3 className="w-3.5 h-3.5" /> Laporan
            </button>
            <button
              onClick={() => setShowPOModal(true)}
              className="px-4 py-2 bg-[#0B1628] hover:bg-slate-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm"
            >
              <Plus className="w-4 h-4" /> Buat PO
            </button>
          </div>
        </header>

        {loading && !dash ? (
          <div className="p-12 text-center text-slate-500 text-sm">Memuat data Santani SFA dari Backend API...</div>
        ) : (
          <>
            {/* ========== DASHBOARD EKSEKUTIF ========== */}
            {activeNav === "dashboard" && dash && (
              <div className="space-y-6">
                {/* Alert Banner Setoran Tunai >2 Hari */}
                {dash.cash_deposit_alerts && dash.cash_deposit_alerts.length > 0 && (
                  <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <AlertTriangle className="w-5 h-5 text-rose-600 mt-0.5 shrink-0" />
                      <div>
                        <div className="text-sm font-bold text-rose-900">
                          Peringatan Setoran Tunai (&gt;2 Hari Belum Disetor)
                        </div>
                        <div className="text-xs text-rose-700 mt-0.5">
                          {dash.cash_deposit_alerts.length} sales masih memegang kas tunai total{" "}
                          <b>{formatIDR(dash.total_cash_held_alert)}</b> (
                          {dash.cash_deposit_alerts
                            .map((a) => `${a.sales_name} · ${a.oldest_days} hari`)
                            .join(", ")}
                          ).
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => setActiveNav("penagihan")}
                      className="px-4 py-2 bg-[#0B1628] hover:bg-slate-800 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5"
                    >
                      Setoran Tunai <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* 4 KPI CARDS */}
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
                  {/* Card 1: Dark Navy Omzet PO */}
                  <div
                    onClick={() => setActiveNav("pesanan")}
                    className="cursor-pointer bg-[#0B1628] text-white rounded-2xl p-5 shadow-lg flex flex-col justify-between hover:ring-2 hover:ring-sky-400 transition"
                  >
                    <div className="flex items-center justify-between text-xs text-slate-300">
                      <span>Omzet PO Bulan Ini</span>
                      <span className="bg-slate-800 px-2 py-0.5 rounded-md text-[11px]">{dash.period_label}</span>
                    </div>
                    <div className="text-2xl font-bold tracking-tight my-3">{formatIDR(dash.omzet_this_month)}</div>
                    <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden mb-3">
                      <div
                        className="bg-sky-400 h-full rounded-full"
                        style={{ width: `${Math.min(100, dash.target_achievement_pct)}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-300">
                      <span>
                        <b className="text-sky-400">{dash.target_achievement_pct}%</b> target ({dash.orders_count_this_month} PO)
                      </span>
                      <span>Target {formatShortIDR(dash.monthly_target)}</span>
                    </div>
                  </div>

                  {/* Card 2: Cash-In 2 Bulan */}
                  <div
                    onClick={() => setActiveNav("penagihan")}
                    className="cursor-pointer bg-white rounded-2xl p-5 shadow-sm border border-slate-200/80 flex flex-col justify-between hover:border-emerald-300 transition"
                  >
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>Cash-In 2 Bulan Berjalan</span>
                      <span className="text-emerald-600 font-medium text-[11px]">Terverifikasi</span>
                    </div>
                    <div className="text-2xl font-bold text-slate-900 tracking-tight my-3">
                      {formatIDR(dash.cash_in_two_months)}
                    </div>
                    <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden mb-3">
                      <div
                        className="bg-emerald-500 h-full rounded-full"
                        style={{ width: `${Math.min(100, dash.cash_in_target_pct)}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span className="text-emerald-600 font-semibold">{dash.cash_in_target_pct}% target 2 bln</span>
                      <span>{dash.cash_in_vs_omzet_pct}% dari omzet 2 bln</span>
                    </div>
                  </div>

                  {/* Card 3: Est. Laba Kotor (Snapshot HPP) */}
                  <div
                    onClick={() => setActiveNav("laporan")}
                    className="cursor-pointer bg-white rounded-2xl p-5 shadow-sm border border-slate-200/80 flex flex-col justify-between hover:border-slate-300 transition"
                  >
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>Est. Laba Kotor</span>
                      <span className="inline-flex items-center gap-1 bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md text-[10px] font-medium">
                        <Lock className="w-2.5 h-2.5" /> Snapshot HPP
                      </span>
                    </div>
                    <div className="text-2xl font-bold text-slate-900 tracking-tight my-3">
                      {formatIDR(dash.est_gross_profit)}
                    </div>
                    <div className="text-xs text-slate-600 mb-2">
                      Margin <b className="text-emerald-600">{dash.gross_margin_pct}%</b> · HPP{" "}
                      {formatShortIDR(dash.total_hpp_this_month)}
                    </div>
                    <div className="flex items-center justify-between text-[11px] pt-2 border-t border-slate-100">
                      <span className="text-slate-400">vs Bulan Lalu</span>
                      <span className={dash.profit_delta_vs_prev >= 0 ? "text-emerald-600 font-semibold" : "text-rose-600 font-semibold"}>
                        {formatShortIDR(dash.profit_delta_vs_prev)} ({dash.profit_delta_pct}%)
                      </span>
                    </div>
                  </div>

                  {/* Card 4: Posisi Kas (Piutang - Hutang) */}
                  <div
                    onClick={() => setActiveNav("hutang")}
                    className="cursor-pointer bg-white rounded-2xl p-5 shadow-sm border border-slate-200/80 flex flex-col justify-between hover:border-amber-300 transition"
                  >
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>Posisi Kas (Piutang − Hutang)</span>
                      <span className="text-amber-600 font-semibold text-[11px]">
                        {dash.pending_approvals_count} Approval →
                      </span>
                    </div>
                    <div className="text-2xl font-bold text-emerald-600 tracking-tight my-3">
                      {formatIDR(dash.cash_position)}
                    </div>
                    <div className="space-y-1 text-[11px] text-slate-600 pt-2 border-t border-slate-100">
                      <div className="flex justify-between">
                        <span>Piutang Kios (AR)</span>
                        <span className="font-semibold">
                          {formatShortIDR(dash.total_ar)}{" "}
                          {dash.overdue_ar > 0 && <span className="text-rose-600">· {formatShortIDR(dash.overdue_ar)} telat</span>}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Hutang Usaha (AP)</span>
                        <span className="font-semibold">
                          {formatShortIDR(dash.total_ap)}{" "}
                          {dash.overdue_ap_count > 0 && <span className="text-amber-600">· {dash.overdue_ap_count} telat</span>}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3-MONTH TREND CHART */}
                <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200/80">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        Grafik Tren 3 Bulan (Omzet, Cash-In &amp; Laba Kotor)
                      </h2>
                      <p className="text-xs text-slate-500">
                        Tren 2 bulan ke belakang hingga bulan berjalan terhadap target bulanan ({formatShortIDR(dash.monthly_target)})
                      </p>
                    </div>
                    <span
                      className={`text-xs font-semibold px-3 py-1 rounded-full ${
                        dash.omzet_delta_pct >= 0 ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                      }`}
                    >
                      Omzet vs Bulan Lalu: {dash.omzet_delta_pct}%
                    </span>
                  </div>
                  <TrendChart data={dash.trend_three_months || []} />
                </div>
              </div>
            )}

            {/* ========== PESANAN (PO / SALES ORDER) ========== */}
            {activeNav === "pesanan" && (
              <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                  <div className="text-sm font-bold text-slate-800">Daftar Pesanan (PO Kios → Sales Order Accurate)</div>
                  <button
                    onClick={() => setShowPOModal(true)}
                    className="px-3.5 py-2 bg-[#0B1628] text-white text-xs font-semibold rounded-xl flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" /> Buat PO Baru
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
                      <tr>
                        <th className="px-4 py-3">No PO</th>
                        <th className="px-4 py-3">Tanggal</th>
                        <th className="px-4 py-3">Kios</th>
                        <th className="px-4 py-3">Sales</th>
                        <th className="px-4 py-3 text-right">Omzet</th>
                        <th className="px-4 py-3 text-right">Est. Laba (HPP)</th>
                        <th className="px-4 py-3">Status / Accurate</th>
                        <th className="px-4 py-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {orders.map((o) => (
                        <tr key={o.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">{o.order_no}</td>
                          <td className="px-4 py-3 text-xs text-slate-600">{formatDate(o.order_date)}</td>
                          <td className="px-4 py-3 font-medium text-slate-800">{o.kiosk?.name || "-"}</td>
                          <td className="px-4 py-3 text-xs text-slate-600">{o.sales?.name || "-"}</td>
                          <td className="px-4 py-3 text-right font-semibold">{formatIDR(o.subtotal)}</td>
                          <td className="px-4 py-3 text-right text-emerald-700 font-medium">{formatIDR(o.estimated_profit)}</td>
                          <td className="px-4 py-3">
                            <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">
                              {o.status}
                            </span>
                            {o.accurate_so_no && (
                              <div className="text-[10px] text-sky-600 font-mono mt-0.5">{o.accurate_so_no}</div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {o.status === "pending_approval" && user?.role !== "sales" && (
                              <button
                                onClick={() => handleApprovePO(o.id)}
                                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg"
                              >
                                Approve &amp; Sync Accurate
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* ========== PENAGIHAN (AR) & SETORAN TUNAI ========== */}
            {activeNav === "penagihan" && (
              <div className="space-y-6">
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                  <div className="p-4 border-b border-slate-100 font-bold text-sm text-slate-800">
                    Setoran Tunai &amp; Penerimaan Pembayaran Sales
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
                        <tr>
                          <th className="px-4 py-3">No Kwitansi</th>
                          <th className="px-4 py-3">Sales</th>
                          <th className="px-4 py-3">Kios</th>
                          <th className="px-4 py-3">Tgl Terima</th>
                          <th className="px-4 py-3 text-right">Nominal</th>
                          <th className="px-4 py-3">Status Setoran</th>
                          <th className="px-4 py-3 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {collections.map((c) => (
                          <tr key={c.id} className="hover:bg-slate-50">
                            <td className="px-4 py-3 font-mono text-xs">{c.receipt_no}</td>
                            <td className="px-4 py-3 font-medium">{c.sales?.name || "-"}</td>
                            <td className="px-4 py-3 text-xs">{c.kiosk?.name || "-"}</td>
                            <td className="px-4 py-3 text-xs">{formatDate(c.collected_at)}</td>
                            <td className="px-4 py-3 text-right font-bold">{formatIDR(c.amount)}</td>
                            <td className="px-4 py-3">
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                                  c.deposit_status === "verified"
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-rose-50 text-rose-700"
                                }`}
                              >
                                {c.deposit_status === "held_by_sales" ? "Dipegang Sales" : c.deposit_status}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right">
                              {c.deposit_status !== "verified" && user?.role !== "sales" && (
                                <button
                                  onClick={() => handleVerifyDeposit(c.id)}
                                  className="px-3 py-1.5 bg-[#0B1628] text-white text-xs font-semibold rounded-lg"
                                >
                                  Verifikasi Setoran
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                  <div className="p-4 border-b border-slate-100 font-bold text-sm text-slate-800">
                    Daftar Piutang Kios (AR)
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
                        <tr>
                          <th className="px-4 py-3">Invoice</th>
                          <th className="px-4 py-3">Kios</th>
                          <th className="px-4 py-3">Jatuh Tempo</th>
                          <th className="px-4 py-3 text-right">Total</th>
                          <th className="px-4 py-3 text-right">Sisa Piutang</th>
                          <th className="px-4 py-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {invoices.map((inv) => (
                          <tr key={inv.id}>
                            <td className="px-4 py-3 font-mono text-xs">{inv.invoice_no}</td>
                            <td className="px-4 py-3 font-medium">{inv.kiosk?.name || "-"}</td>
                            <td className="px-4 py-3 text-xs">{formatDate(inv.due_date)}</td>
                            <td className="px-4 py-3 text-right">{formatIDR(inv.amount)}</td>
                            <td className="px-4 py-3 text-right font-bold">{formatIDR(inv.remaining)}</td>
                            <td className="px-4 py-3">
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                                  inv.status === "overdue"
                                    ? "bg-rose-50 text-rose-700"
                                    : inv.status === "paid"
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-amber-50 text-amber-700"
                                }`}
                              >
                                {inv.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* ========== HUTANG USAHA (AP) ========== */}
            {activeNav === "hutang" && (
              <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="p-4 border-b border-slate-100 font-bold text-sm text-slate-800">
                  Hutang Usaha ke Vendor (AP)
                </div>
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-3">No Tagihan</th>
                      <th className="px-4 py-3">Vendor</th>
                      <th className="px-4 py-3">Jatuh Tempo</th>
                      <th className="px-4 py-3 text-right">Sisa Hutang</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payables.map((ap) => (
                      <tr key={ap.id}>
                        <td className="px-4 py-3 font-mono text-xs">{ap.bill_no}</td>
                        <td className="px-4 py-3 font-medium">{ap.vendor?.name || "-"}</td>
                        <td className="px-4 py-3 text-xs">{formatDate(ap.due_date)}</td>
                        <td className="px-4 py-3 text-right font-bold">{formatIDR(ap.remaining)}</td>
                        <td className="px-4 py-3">
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700">
                            {ap.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {ap.status !== "paid" && (user?.role === "direktur" || user?.role === "manager") && (
                            <button
                              onClick={() => handleApproveAP(ap.id)}
                              className="px-3 py-1.5 bg-emerald-600 text-white text-xs font-semibold rounded-lg"
                            >
                              Approve Bayar
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* ========== MASTER VENDOR ========== */}
            {activeNav === "vendor" && (
              <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="p-4 border-b border-slate-100 font-bold text-sm text-slate-800">
                  Master Vendor / Supplier (Synced Accurate)
                </div>
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-3">Kode</th>
                      <th className="px-4 py-3">Nama Vendor</th>
                      <th className="px-4 py-3">Kategori</th>
                      <th className="px-4 py-3">Kontak</th>
                      <th className="px-4 py-3 text-right">Saldo AP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {vendors.map((v) => (
                      <tr key={v.id}>
                        <td className="px-4 py-3 font-mono text-xs">{v.code}</td>
                        <td className="px-4 py-3 font-semibold">{v.name}</td>
                        <td className="px-4 py-3 text-xs">{v.category}</td>
                        <td className="px-4 py-3 text-xs">{v.contact_name} · {v.phone}</td>
                        <td className="px-4 py-3 text-right font-semibold">{formatIDR(v.ap_balance)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* ========== MASTER KIOS ========== */}
            {activeNav === "kios" && (
              <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="p-4 border-b border-slate-100 font-bold text-sm text-slate-800">
                  Master Kios / Pelanggan Pertanian (Synced Accurate)
                </div>
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-3">Kode</th>
                      <th className="px-4 py-3">Nama Kios</th>
                      <th className="px-4 py-3">Kota</th>
                      <th className="px-4 py-3 text-right">Limit Kredit</th>
                      <th className="px-4 py-3 text-right">Saldo Piutang</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {kiosks.map((k) => (
                      <tr key={k.id}>
                        <td className="px-4 py-3 font-mono text-xs">{k.code}</td>
                        <td className="px-4 py-3 font-semibold">{k.name}</td>
                        <td className="px-4 py-3 text-xs">{k.city}</td>
                        <td className="px-4 py-3 text-right">{formatIDR(k.credit_limit)}</td>
                        <td className="px-4 py-3 text-right font-semibold text-rose-700">{formatIDR(k.ar_balance)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* ========== TIM SALES ========== */}
            {activeNav === "sales" && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {salesTeam.map((s) => {
                  const pct = s.monthly_target > 0 ? Math.round((s.omzet_month / s.monthly_target) * 100) : 0;
                  return (
                    <div key={s.id} className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200">
                      <div className="font-bold text-slate-900">{s.name}</div>
                      <div className="text-xs text-slate-500 mb-3">{s.region} · {s.phone}</div>
                      <div className="text-xl font-bold text-sky-700">{formatIDR(s.omzet_month)}</div>
                      <div className="text-xs text-slate-500 mb-2">
                        Target {formatShortIDR(s.monthly_target)} ({pct}%) · {s.po_count} PO · {s.visits_month} Kunjungan GPS
                      </div>
                      <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden mb-3">
                        <div className="bg-sky-500 h-full rounded-full" style={{ width: `${Math.min(100, pct)}%` }} />
                      </div>
                      {s.cash_held > 0 && (
                        <div className="text-xs bg-rose-50 text-rose-700 px-3 py-1.5 rounded-lg font-semibold">
                          Kas Tunai Dipegang: {formatIDR(s.cash_held)}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* ========== INVENTORI GUDANG ========== */}
            {activeNav === "inventori" && (
              <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                  <div className="font-bold text-sm text-slate-800">Inventori Gudang &amp; Harga HPP (Accurate)</div>
                  <button
                    onClick={handleAccurateSync}
                    className="px-3.5 py-2 bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Sync Stok Accurate
                  </button>
                </div>
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-3">SKU</th>
                      <th className="px-4 py-3">Produk</th>
                      <th className="px-4 py-3">Gudang</th>
                      <th className="px-4 py-3 text-right">Harga Jual</th>
                      <th className="px-4 py-3 text-right">HPP</th>
                      <th className="px-4 py-3 text-right">Stok</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {products.map((p) => {
                      const low = p.stock <= p.min_stock;
                      return (
                        <tr key={p.id}>
                          <td className="px-4 py-3 font-mono text-xs">{p.sku}</td>
                          <td className="px-4 py-3 font-medium">{p.name}</td>
                          <td className="px-4 py-3 text-xs text-slate-600">{p.warehouse_name}</td>
                          <td className="px-4 py-3 text-right">{formatIDR(p.sell_price)}</td>
                          <td className="px-4 py-3 text-right text-slate-500">{formatIDR(p.hpp)}</td>
                          <td className="px-4 py-3 text-right">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                                low ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"
                              }`}
                            >
                              {p.stock} {p.unit} {low ? "(Rendah)" : ""}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* ========== LOG, AUDIT & INTEGRASI ACCURATE ========== */}
            {activeNav === "audit" && (
              <div className="space-y-6">
                <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <div>
                      <h3 className="font-bold text-slate-900">Pengaturan Integrasi Accurate (Pluggable Adapter)</h3>
                      <p className="text-xs text-slate-500">
                        Mendukung <b>Mock Sandbox</b>, <b>Accurate Online (OAuth 2.0)</b>, maupun <b>Accurate 5 Desktop (Firebird/XML Bridge)</b>.
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={handleAccurateSync}
                        className="px-3.5 py-2 bg-sky-600 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5"
                      >
                        <RefreshCw className="w-3.5 h-3.5" /> Sync Sekarang
                      </button>
                      <a
                        href={`${API_URL}/api/v1/accurate/export-xml`}
                        className="px-3.5 py-2 bg-slate-900 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" /> Export XML Accurate 5
                      </a>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {[
                      { id: "mock", title: "Sandbox / Mock Mode", desc: "Aktif langsung untuk uji coba penuh tanpa kredensial live." },
                      { id: "accurate_online", title: "Accurate Online (Cloud API)", desc: "Integrasi REST API OAuth 2.0 + X-Session-ID." },
                      { id: "accurate_5_bridge", title: "Accurate 5 Desktop (Bridge)", desc: "Cocok untuk akun Desktop (seperti user MARTIN): XML SO & Firebird." },
                    ].map((m) => (
                      <button
                        key={m.id}
                        onClick={() => handleSaveAccurateMode(m.id)}
                        className={`text-left p-4 rounded-xl border transition ${
                          accConfig?.mode === m.id
                            ? "border-sky-500 bg-sky-50/70 ring-1 ring-sky-500"
                            : "border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        <div className="font-bold text-sm text-slate-900">{m.title}</div>
                        <div className="text-xs text-slate-500 mt-1">{m.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200">
                    <h3 className="font-bold text-sm mb-3">Riwayat Sinkronisasi Accurate</h3>
                    <div className="space-y-2 max-h-80 overflow-y-auto">
                      {syncLogs.map((l) => (
                        <div key={l.id} className="p-3 rounded-xl bg-slate-50 text-xs flex justify-between gap-2">
                          <div>
                            <div className="font-semibold text-slate-800">
                              [{l.adapter_mode}] {l.direction.toUpperCase()} {l.entity}
                            </div>
                            <div className="text-slate-500 mt-0.5">{l.message}</div>
                          </div>
                          <span className="text-emerald-600 font-semibold shrink-0">{l.status}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200">
                    <h3 className="font-bold text-sm mb-3">Log &amp; Audit Aktivitas User</h3>
                    <div className="space-y-2 max-h-80 overflow-y-auto">
                      {auditLogs.map((a) => (
                        <div key={a.id} className="p-3 rounded-xl bg-slate-50 text-xs">
                          <div className="flex justify-between">
                            <span className="font-semibold text-slate-800">{a.action}</span>
                            <span className="text-slate-400">{formatDate(a.created_at)}</span>
                          </div>
                          <div className="text-slate-600 mt-0.5">{a.detail}</div>
                          <div className="text-[11px] text-slate-400 mt-0.5">Oleh: {a.user_name || "System"} ({a.user_role})</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ========== LAPORAN ========== */}
            {activeNav === "laporan" && (
              <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 space-y-4">
                <h3 className="font-bold text-slate-900">Pusat Laporan Eksekutif</h3>
                <p className="text-sm text-slate-600">
                  Unduh rekap PO lengkap dengan Snapshot HPP, Estimasi Laba Kotor, dan status Accurate dalam format CSV/Excel.
                </p>
                <a
                  href={`${API_URL}/api/v1/reports/sales.csv`}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl"
                >
                  <FileSpreadsheet className="w-4 h-4" /> Export Laporan PO &amp; Margin (.CSV)
                </a>
              </div>
            )}

            {/* ========== ROLE & AKSES ========== */}
            {activeNav === "role" && (
              <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="p-4 border-b border-slate-100 font-bold text-sm text-slate-800">
                  Manajemen Pengguna &amp; Role (RBAC)
                </div>
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-3">Nama</th>
                      <th className="px-4 py-3">Email</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Wilayah</th>
                      <th className="px-4 py-3 text-right">Target Bulanan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {usersList.map((u) => (
                      <tr key={u.id}>
                        <td className="px-4 py-3 font-semibold">{u.name}</td>
                        <td className="px-4 py-3 text-xs font-mono">{u.email}</td>
                        <td className="px-4 py-3 uppercase text-xs font-bold text-sky-700">{u.role}</td>
                        <td className="px-4 py-3 text-xs">{u.region}</td>
                        <td className="px-4 py-3 text-right">{u.monthly_target > 0 ? formatIDR(u.monthly_target) : "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* ========== DISTRIBUSI & UNDUH APK SALES (ZERO-SETUP GO-LIVE) ========== */}
            {activeNav === "apk" && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-slate-900 flex items-center gap-2">
                      <Smartphone className="w-5 h-5 text-sky-600" /> Link Download Publik untuk Sales
                    </h3>
                    <Link
                      href="/download-apk"
                      className="text-xs font-semibold text-sky-600 hover:underline"
                    >
                      Buka Halaman Publik →
                    </Link>
                  </div>
                  <p className="text-xs text-slate-600">
                    Bagikan link di bawah ke grup WhatsApp Sales saat Go-Live. Tim Sales cukup klik link atau scan QR untuk install APK — <b>tanpa Play Store dan tanpa setup server</b>.
                  </p>
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl font-mono text-xs break-all text-slate-700">
                    {permanentApkUrl}
                  </div>
                  <div className="flex gap-2">
                    <a
                      href={permanentApkUrl}
                      className="px-4 py-2.5 bg-[#0B1628] text-white text-xs font-semibold rounded-xl flex items-center gap-2"
                    >
                      <Download className="w-4 h-4" /> Unduh APK Terbaru
                    </a>
                  </div>
                  <div className="pt-3 border-t border-slate-100">
                    <div className="text-xs font-bold text-slate-700 mb-2">Riwayat Rilis APK ({releases.length})</div>
                    {releases.length === 0 ? (
                      <div className="text-xs text-slate-400">Belum ada file APK yang diunggah.</div>
                    ) : (
                      <div className="space-y-2">
                        {releases.map((r) => (
                          <div key={r.id} className="p-3 bg-slate-50 rounded-xl flex items-center justify-between text-xs">
                            <div>
                              <div className="font-bold text-slate-800">
                                v{r.version_name} (Build {r.version_code}) {r.is_latest && <span className="text-emerald-600">· TERBARU</span>}
                              </div>
                              <div className="text-slate-500">{r.file_name}</div>
                            </div>
                            <a href={r.download_url} className="text-sky-600 font-semibold hover:underline">
                              Download
                            </a>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <form onSubmit={handleUploadAPK} className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 space-y-4">
                  <h3 className="font-bold text-slate-900 flex items-center gap-2">
                    <Upload className="w-5 h-5 text-emerald-600" /> Publish Versi APK Baru (Admin / Direktur)
                  </h3>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Versi (e.g. 1.0.0)</label>
                      <input
                        value={apkVersion}
                        onChange={(e) => setApkVersion(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Build Code</label>
                      <input
                        type="number"
                        value={apkCode}
                        onChange={(e) => setApkCode(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                        required
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Catatan Rilis</label>
                    <textarea
                      value={apkNotes}
                      onChange={(e) => setApkNotes(e.target.value)}
                      rows={3}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">File Android (.apk)</label>
                    <input
                      type="file"
                      accept=".apk"
                      onChange={(e) => setApkFile(e.target.files?.[0] || null)}
                      className="w-full text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl"
                  >
                    Upload &amp; Publish ke Link Sales
                  </button>
                </form>
              </div>
            )}
          </>
        )}

        {/* MODAL BUAT PO */}
        {showPOModal && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
            <form
              onSubmit={handleCreatePO}
              className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-slate-900">Buat PO Baru (Snapshot HPP Otomatis)</h3>
                <button type="button" onClick={() => setShowPOModal(false)}>
                  <X className="w-5 h-5 text-slate-400" />
                </button>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Pilih Kios</label>
                <select
                  value={poKioskId}
                  onChange={(e) => setPoKioskId(e.target.value)}
                  required
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                >
                  <option value="">-- Pilih Kios --</option>
                  {kiosks.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.name} ({k.city})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Pilih Produk Gudang</label>
                <select
                  value={poProductId}
                  onChange={(e) => setPoProductId(e.target.value)}
                  required
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                >
                  <option value="">-- Pilih Produk --</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {formatIDR(p.sell_price)} (Stok: {p.stock})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Jumlah (Qty)</label>
                <input
                  type="number"
                  min={1}
                  value={poQty}
                  onChange={(e) => setPoQty(e.target.value)}
                  required
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Catatan</label>
                <input
                  value={poNotes}
                  onChange={(e) => setPoNotes(e.target.value)}
                  placeholder="Contoh: Kirim dari Gudang Karawang"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPOModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#0B1628] text-white text-xs font-semibold rounded-xl"
                >
                  Simpan PO
                </button>
              </div>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
