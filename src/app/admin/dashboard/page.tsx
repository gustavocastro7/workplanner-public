export const dynamic = "force-dynamic";

export const metadata = {
  title: "Dashboard",
  subtitle: "Visão geral do negócio",
  breadcrumbs: [{ label: "Admin", href: "/admin" }, { label: "Dashboard" }],
};

import { AdminDashboardClient } from "./AdminDashboardClient";

export default function AdminDashboardPage() {
  return <AdminDashboardClient />;
}