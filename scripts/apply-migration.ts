/**
 * Terapkan satu file migrasi SQL ke database lewat Prisma Client.
 *
 * Kenapa tidak `prisma db execute`: perintah itu memakai DIRECT_URL (port
 * 5432) yang tidak bisa dijangkau dari jaringan ini. Prisma Client memakai
 * DATABASE_URL (pooler), jadi DDL tetap bisa dijalankan.
 *
 * Pemakaian:
 *   npx tsx scripts/apply-migration.ts prisma/migrations/<folder>/migration.sql
 *   npx tsx scripts/apply-migration.ts prisma/migrations/<folder>/migration.sql --yes
 *
 * Tanpa `--yes` script hanya menampilkan statement yang akan dijalankan.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/** Pecah per statement; abaikan komentar baris. */
function pecah(sql: string): string[] {
  return sql
    .split(";")
    .map((s) => s.replace(/--.*$/gm, "").trim())
    .filter(Boolean);
}

async function main(): Promise<void> {
  const file = process.argv[2];
  if (!file) throw new Error("Pemakaian: tsx scripts/apply-migration.ts <file.sql> [--yes]");

  const statements = pecah(readFileSync(resolve(file), "utf8"));
  console.log(`📄 ${file} — ${statements.length} statement`);

  if (!process.argv.includes("--yes")) {
    statements.forEach((s, i) => console.log(`\n[${i + 1}] ${s}`));
    console.log("\nℹ️  Dry-run. Tambahkan --yes untuk menerapkan.");
    return;
  }

  for (const [i, statement] of statements.entries()) {
    await prisma.$executeRawUnsafe(statement);
    console.log(`✔ [${i + 1}/${statements.length}] ${statement.split("\n")[0].slice(0, 70)}`);
  }
  console.log("✅ Migrasi diterapkan.");
}

main()
  .catch((e) => {
    console.error("❌", e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
