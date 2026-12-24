import { eq } from "drizzle-orm";
import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as schema from "./schema";
import { hashPassword } from "../lib/auth";

async function main() {
  const connectionString =
    process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL environment variable is required");
  }

  const pool = new Pool({ connectionString });
  const db = drizzle(pool, { schema });

  console.log("Seeding shop_settings...");
  await db
    .insert(schema.shopSettings)
    .values({
      id: 1,
      shopName: process.env.NEXT_PUBLIC_SHOP_NAME || "Booki Gaming Zone",
      currency: process.env.NEXT_PUBLIC_CURRENCY || "Rs.",
      timezone: process.env.NEXT_PUBLIC_SHOP_TIMEZONE || "Asia/Karachi",
      openMinute: 720, // 12:00 PM
      closeMinute: 1560, // 02:00 AM next day
      slotIntervalMinutes: 60,
      gracePeriodMinutes: 15,
      maxAdvanceDays: 7,
    })
    .onConflictDoNothing();

  console.log("Seeding consoles...");
  const defaultConsoles = [
    {
      name: "Station 1 — PS5 Standard",
      slug: "ps5-standard",
      description: '55" 4K 120Hz OLED · 2 DualSense controllers · FC 25, Tekken 8, GTA V',
      hourlyRate: 800,
      isActive: true,
      sortOrder: 1,
    },
    {
      name: "Station 2 — Xbox Series X",
      slug: "xbox-series-x",
      description: '55" 4K 120Hz · 2 Wireless controllers · Game Pass Ultimate, Forza, COD',
      hourlyRate: 1000,
      isActive: true,
      sortOrder: 2,
    },
    {
      name: "Station 3 — VIP PS5 Lounge",
      slug: "vip-ps5-lounge",
      description: '65" 4K OLED · 4 DualSense controllers · Private sofa & surround sound',
      hourlyRate: 1200,
      isActive: true,
      sortOrder: 3,
    },
  ];

  for (const c of defaultConsoles) {
    await db.insert(schema.consoles).values(c).onConflictDoNothing();
  }

  const adminUsername = process.env.SEED_ADMIN_USERNAME || "admin";
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || "booki1234";

  console.log(`Seeding admin user "${adminUsername}"...`);
  const existingAdmin = await db
    .select()
    .from(schema.adminUsers)
    .where(eq(schema.adminUsers.username, adminUsername))
    .limit(1);

  if (existingAdmin.length === 0) {
    await db.insert(schema.adminUsers).values({
      username: adminUsername,
      passwordHash: hashPassword(adminPassword),
    });
    console.log(`Created admin user "${adminUsername}".`);
  } else {
    console.log(`Admin user "${adminUsername}" already exists, skipping.`);
  }

  await pool.end();
  console.log("Seed complete.");
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
