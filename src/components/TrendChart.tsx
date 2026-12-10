"use client";

import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatIDR, formatShortIDR } from "@/lib/format";

export interface TrendPoint {
  month_label: string;
  omzet_po: number;
  cash_in: number;
  est_gross_profit: number;
  monthly_target: number;
}

export default function TrendChart({ data }: { data: TrendPoint[] }) {
  return (
    <div className="w-full h-72">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 10, right: 16, left: 10, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
          <XAxis dataKey="month_label" tick={{ fill: "#475569", fontSize: 12 }} axisLine={false} tickLine={false} />
          <YAxis
            tickFormatter={(v) => formatShortIDR(v).replace("Rp ", "")}
            tick={{ fill: "#64748b", fontSize: 12 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            formatter={(value: number, name: string) => [formatIDR(value), name]}
            contentStyle={{ borderRadius: 12, border: "1px solid #e2e8f0", boxShadow: "0 10px 25px rgba(0,0,0,0.08)" }}
          />
          <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
          <Bar dataKey="omzet_po" name="Omzet PO" fill="#0284c7" radius={[6, 6, 0, 0]} maxBarSize={42} />
          <Bar dataKey="cash_in" name="Cash-In (Uang Masuk)" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={42} />
          <Bar dataKey="est_gross_profit" name="Est. Laba Kotor" fill="#0f172a" radius={[6, 6, 0, 0]} maxBarSize={42} />
          <Line
            type="monotone"
            dataKey="monthly_target"
            name="Target Bulanan"
            stroke="#f59e0b"
            strokeWidth={2}
            strokeDasharray="6 4"
            dot={{ r: 4 }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
