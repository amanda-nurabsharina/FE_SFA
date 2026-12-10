import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Santani SFA — PT Santani Agro Perkasa",
  description: "Sales Force Automation, Warehouse Monitoring & Executive Dashboard terintegrasi Accurate",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body className="antialiased">{children}</body>
    </html>
  );
}
