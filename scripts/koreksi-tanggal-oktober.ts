/**
 * Koreksi 3 tanggal Oktober yang salah ketik (off 1 hari).
 *
 * Konvensi kolom `pesanan.tanggal` = TIMESTAMP tanpa zona, disimpan sebagai
 * tengah malam lokal ("2026-10-02 00:00:00"), lihat `tanggalDb()` di
 * src/lib/format.ts. Karena itu nilai ditulis sebagai string polos + cast
 * `::timestamp`, TANPA konversi zona, supaya tidak bergeser sehari.
 *
 * Setiap UPDATE dijaga: hanya jalan kalau tanggalnya masih nilai lama.
 *
 * Jalankan: npx tsx scripts/koreksi-tanggal-oktober.ts
 */
import { PrismaClient } from "@prisma/client";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
for (const nama of [".env", ".env.local"]) {
  const f = path.join(__dirname, "..", nama);
  if (!fs.existsSync(f)) continue;
  for (const line of fs.readFileSync(f, "utf8").split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
  }
}

const prisma = new PrismaClient();

/** tanggal lama -> tanggal benar (format YYYY-MM-DD). */
const KOREKSI = [
  { kode: "TRX-20261114-P51Y", dari: "2026-10-01", ke: "2026-10-02", ket: "Rania Zahrotul Khumairo 12.000" },
  { kode: "TRX-20261114-XAS7", dari: "2026-10-03", ke: "2026-10-04", ket: "Zulfa Jalila 30.000" },
  { kode: "TRX-20261114-HB0W", dari: "2026-10-05", ke: "2026-10-06", ket: "Akmal Falasifa 15.000" },
];

/** "2026-10-02" -> "2026-10-02T00:00:00" (tanpa konversi zona). */
const tanggalDb = (t: string) => `${t}T00:00:00`;

async function perHari(): Promise<Map<string, { n: number; t: number }>> {
  const rows = await prisma.$queryRaw<{ hari: string; n: bigint; total: bigint }[]>`
    select to_char(tanggal, 'YYYY-MM-DD') as hari, count(*) as n, coalesce(sum(harga), 0) as total
    from pesanan
    where tanggal >= '2026-10-01T00:00:00'::timestamp and tanggal < '2026-11-01T00:00:00'::timestamp
    group by 1 order by 1`;
  return new Map(rows.map((r) => [r.hari, { n: Number(r.n), t: Number(r.total) }]));
}

async function main(): Promise<void> {
  const sebelum = await perHari();
  const totalSebelum = { n: [...sebelum.values()].reduce((a, v) => a + v.n, 0), t: [...sebelum.values()].reduce((a, v) => a + v.t, 0) };
  console.log(`SEBELUM: Oktober ${totalSebelum.n} baris / Rp${totalSebelum.t.toLocaleString("id-ID")}\n`);

  for (const k of KOREKSI) {
    const hasil = await prisma.$executeRaw`
      update pesanan
         set tanggal = ${tanggalDb(k.ke)}::timestamp,
             updated_at = now()
       where kode = ${k.kode}
         and tanggal = ${tanggalDb(k.dari)}::timestamp`;
    console.log(`  ${k.kode}  ${k.dari} -> ${k.ke}  (${k.ket})  baris terubah: ${hasil}`);
    if (hasil !== 1) throw new Error(`Gagal: ${k.kode} tidak terubah persis 1 baris. Dibatalkan.`);
  }

  console.log("\nVERIFIKASI NILAI MENTAH:");
  const cek = await prisma.$queryRaw<{ kode: string; tanggal: string }[]>`
    select kode, tanggal::text as tanggal from pesanan
    where kode in (${KOREKSI[0].kode}, ${KOREKSI[1].kode}, ${KOREKSI[2].kode})
    order by tanggal`;
  for (const r of cek) console.log(`  ${r.kode}  ${r.tanggal}`);

  const sesudah = await perHari();
  const totalSesudah = { n: [...sesudah.values()].reduce((a, v) => a + v.n, 0), t: [...sesudah.values()].reduce((a, v) => a + v.t, 0) };
  console.log(`\nSESUDAH: Oktober ${totalSesudah.n} baris / Rp${totalSesudah.t.toLocaleString("id-ID")}`);
  console.log(`Selisih: ${totalSesudah.n - totalSebelum.n} baris, Rp${(totalSesudah.t - totalSebelum.t).toLocaleString("id-ID")}`);

  console.log("\nPER HARI (yang berubah):");
  for (const hari of [...new Set([...sebelum.keys(), ...sesudah.keys()])].sort()) {
    const a = sebelum.get(hari), b = sesudah.get(hari);
    if (a?.n === b?.n && a?.t === b?.t) continue;
    console.log(`  ${hari}: ${a?.n ?? 0} -> ${b?.n ?? 0} baris | Rp${(a?.t ?? 0).toLocaleString("id-ID")} -> Rp${(b?.t ?? 0).toLocaleString("id-ID")}`);
  }
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
