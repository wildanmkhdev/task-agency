/**
 * Satu sumber urutan untuk SEMUA daftar transaksi.
 *
 * Kenapa dipusatkan: halaman Transaksi dan Rincian Transaksi (Detail Rekap)
 * pernah memberi urutan berbeda untuk data yang sama, sehingga penjoki yang
 * sama tampak "berpindah posisi" antar menu. Semua halaman sekarang memanggil
 * `urutkanTransaksi()` agar tidak bisa menyimpang lagi.
 *
 * Kenapa `nomor_urut` dan bukan `created_at`:
 * `pesanan.tanggal` hanya tanggal (tengah malam), jadi SELURUH transaksi pada
 * hari yang sama bernilai identik dan urutannya ditentukan kolom penentu.
 * `created_at` adalah waktu baris MASUK DATABASE, bukan urutan input:
 *   - import/restore/rebuild menulis banyak baris dengan satu timestamp sama,
 *     sehingga jatuh ke `kode` — dan `kode` input manual berakhiran 4 karakter
 *     ACAK (TRX-20261115-ARUO), jadi urutannya benar-benar ngacak;
 *   - re-insert menghapus jejak urutan asli secara permanen.
 * `nomor_urut` (BIGINT) diisi sequence saat INSERT, unik, dan tidak pernah
 * berubah karena UPDATE/import. Input manual → urutan ketik; import → urutan
 * baris Google Sheet. Itulah arti "urutan input" yang diminta admin.
 *
 * Susunan yang dipakai:
 *   1. `tanggal`    NAIK  → 01 Jan di atas, mirip Google Sheet / kalender.
 *   2. `created_at` NAIK  → WAKTU INPUT: baris yang diketik lebih dulu tampil
 *                           lebih atas, walau tanggal transaksinya sama.
 *   3. `nomor_urut` NAIK  → penentu terakhir yang unik dan tidak pernah
 *                           berubah, untuk baris yang masuk pada waktu yang
 *                           sama (import/restore sekali jalan). Ini
 *                           menggantikan `kode` yang berakhiran acak.
 *
 * Untuk membalik seluruh aplikasi (mis. terbaru di atas), ubah `true` pertama
 * jadi `false` — tidak perlu menyentuh halaman mana pun.
 */
export const URUTAN_TRANSAKSI = [
  ["tanggal",    true],
  ["created_at", true],
  ["nomor_urut", true],
] as const satisfies readonly (readonly [string, boolean])[];

/** Bentuk minimal query builder Supabase yang dibutuhkan (order bisa dirantai). */
type Berurut = {
  order: (kolom: string, opsi: { ascending: boolean }) => Berurut;
};

/** Terapkan `URUTAN_TRANSAKSI` ke query builder Supabase. */
export function urutkanTransaksi<T>(q: T): T {
  const awal = q as unknown as Berurut;
  const hasil = URUTAN_TRANSAKSI.reduce<Berurut>(
    (acc, [kolom, naik]) => acc.order(kolom, { ascending: naik }),
    awal
  );
  return hasil as unknown as T;
}
