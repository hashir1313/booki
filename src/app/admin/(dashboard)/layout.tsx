import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { getAdminSession } from "@/lib/admin-session";
import { getShopSettings } from "@/lib/booking-service";
import { AdminNav } from "@/components/admin/AdminNav";

export const dynamic = "force-dynamic";

export default async function AdminDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getAdminSession();
  if (!session) {
    redirect("/admin/login");
  }

  const db = getDb();
  const settings = await getShopSettings(db);

  return (
    <div className="min-h-dvh bg-canvas">
      <AdminNav shopName={settings.shopName} username={session.username} />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
