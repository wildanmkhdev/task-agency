/**
 * Normalisasi `pesanan.tanggal` menjadi tengah malam lokal.
 *
 * Kenapa perlu: sebagian baris hasil skrip lama menyimpan tanggal pada
 * 17:00:00 — itu 00:00 WIB hari berikutnya yang terkonversi ke UTC oleh
 * `new Date(tahun, bulan, tanggal)` (lihat catatan `tanggalDb` di
 * src/lib/format.ts). Akibatnya baris tersebut:
 *   • tampil di TANGGAL YANG SALAH (satu hari lebih awal), dan
 *   • selalu berada di baris paling bawah hari itu (17:00 > 00:00), sehingga
 *     daftar terlihat "acak" dibanding Google Sheet.
 *
 * Aturan: hanya jam 17:00:00 yang digeser +7 jam (menjadi 00:00 hari
 * berikutnya). Jam lain dilaporkan saja — tidak ditebak.
 *
 * Pemakaian:
 *   npx tsx scripts/normalisasi-jam-pesanan.ts          # laporan saja
 *   npx tsx scripts/normalisasi-jam-pesanan.ts --yes    # terapkan
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const sebelum = await prisma.$queryRawUnsafe<
    { jam: string; jumlah: number }[]
  >(
    `select to_char(tanggal, 'HH24:MI:SS') as jam, count(*)::int as jumlah
       from pesanan
      where to_char(tanggal, 'HH24:MI:SS') <> '00:00:00'
      group by 1 order by 2 desc`
  );

  if (sebelum.length === 0) {
    console.log("✅ Semua tanggal sudah tengah malam. Tidak ada yang perlu diperbaiki.");
    return;
  }

  console.log("Baris dengan jam bukan 00:00:00:");
  for (const b of sebelum) console.log(`  ${b.jam} → ${b.jumlah} baris`);

  const lain = sebelum.filter((b) => b.jam !== "17:00:00");
  if (lain.length > 0) {
    console.log(
      `\n⚠️  ${lain.length} kelompok jam lain tidak disentuh (perlu keputusan manual).`
    );
  }

  if (!process.argv.includes("--yes")) {
    console.log("\nℹ️  Dry-run. Tambahkan --yes untuk menggeser baris 17:00:00.");
    return;
  }

  const jumlah = await prisma.$executeRawUnsafe(
    `update pesanan
        set tanggal = tanggal + interval '7 hours'
      where to_char(tanggal, 'HH24:MI:SS') = '17:00:00'`
  );
  console.log(`\n✔ ${jumlah} baris 17:00:00 digeser +7 jam ke 00:00:00 hari berikutnya.`);

  const sisa = await prisma.$queryRawUnsafe<{ jumlah: number }[]>(
    `select count(*)::int as jumlah from pesanan
      where to_char(tanggal, 'HH24:MI:SS') <> '00:00:00'`
  );
  console.log(`Sisa baris non-midnight: ${sisa[0]?.jumlah ?? 0}`);
}

main()
  .catch((e) => {
    console.error("❌", e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
