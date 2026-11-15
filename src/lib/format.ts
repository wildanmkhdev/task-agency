const rupiahFmt = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/** Rp 250.000 */
export function rupiah(n: number): string {
  return rupiahFmt.format(n).replace(/\s/g, " ");
}

/**
 * Zona acuan aplikasi: **Indonesia (WIB, UTC+7)**.
 *
 * Semua "hari ini", batas periode, dan tampilan jam memakai zona ini — bukan
 * zona perangkat pengguna. Tanpa ini, admin yang perangkatnya WITA/WIT (atau
 * di luar Indonesia) bisa mendapat tanggal default yang sudah maju/mundur
 * sehari saat input lewat tengah malam.
 */
export const ZONA_ID = "Asia/Jakarta";

const fmtTanggalIndonesia = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONA_ID,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * Tanggal Indonesia hari ini menurut WIB → `"2026-11-15"`.
 *
 * Ini sumber tunggal untuk "hari ini" (default input tanggal, prefix kode
 * transaksi, batas filter). JANGAN memakai `new Date().getDate()` — itu ikut
 * zona perangkat.
 */
export function tanggalIndonesia(d: Date = new Date()): string {
  const bagian = fmtTanggalIndonesia.formatToParts(d);
  const ambil = (tipe: string) =>
    bagian.find((b) => b.type === tipe)?.value ?? "";
  return `${ambil("year")}-${ambil("month")}-${ambil("day")}`;
}

/**
 * Tanggal kalender (`YYYY-MM-DD`) dari nilai kolom `pesanan.tanggal`.
 *
 * Kolom itu TIMESTAMP tanpa zona yang menyimpan tengah malam apa adanya
 * ("2026-10-05T00:00:00"). Cukup ambil 10 karakter pertama — JANGAN di-parse
 * menjadi `Date`, karena parsing mengikuti zona perangkat dan bisa menggeser
 * tanggal satu hari (mis. perangkat WITA membaca 00:00 sebagai hari sebelum).
 */
export function tanggalKolom(nilai: string | Date): string {
  if (nilai instanceof Date) return tanggalIndonesia(nilai);
  const cocok = /^(\d{4})-(\d{2})-(\d{2})/.exec(nilai);
  return cocok ? `${cocok[1]}-${cocok[2]}-${cocok[3]}` : String(nilai).slice(0, 10);
}

/**
 * `Date` tengah malam UTC untuk sebuah tanggal kalender.
 *
 * Dipakai hanya sebagai wadah agar `Intl` bisa memformat tanggal tanpa jam
 * secara deterministik (formatter-nya diberi `timeZone: "UTC"`), sehingga
 * hasilnya sama di perangkat mana pun.
 */
function dasarTanggalUtc(tanggal: string): Date {
  const [tahun, bulan, hari] = tanggalKolom(tanggal).split("-").map(Number);
  return new Date(Date.UTC(tahun || 1970, (bulan || 1) - 1, hari || 1));
}

const fmtPendek = new Intl.DateTimeFormat("id-ID", {
  timeZone: "UTC",
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const fmtPanjang = new Intl.DateTimeFormat("id-ID", {
  timeZone: "UTC",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

const fmtWaktu = new Intl.DateTimeFormat("id-ID", {
  timeZone: ZONA_ID,
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** 01 Nov 2026 (tanggal kalender, tidak bergantung zona perangkat) */
export function tanggalPendek(iso: string | Date): string {
  const dasar = dasarTanggalUtc(tanggalKolom(iso));
  if (Number.isNaN(dasar.getTime())) return String(iso);
  return fmtPendek.format(dasar);
}

/** 01 Nov 2026, 14:30 (waktu instan, selalu ditampilkan dalam WIB) */
export function tanggalWaktu(iso: string | Date): string {
  return fmtWaktu.format(new Date(iso));
}

/** Senin, 30 Juni 2025 */
export function tanggalPanjang(iso: string | Date): string {
  if (iso instanceof Date) {
    // Date dari kalender lokal (mis. sel kalender Jadwal Setor): pakai komponen
    // tanggalnya apa adanya, lalu format sebagai tanggal kalender murni.
    return fmtPanjang.format(
      new Date(Date.UTC(iso.getFullYear(), iso.getMonth(), iso.getDate()))
    );
  }
  const dasar = dasarTanggalUtc(iso);
  return Number.isNaN(dasar.getTime()) ? String(iso) : fmtPanjang.format(dasar);
}

/**
 * Nilai untuk kolom `pesanan.tanggal` (TIMESTAMP tanpa timezone).
 *
 * JANGAN memakai `new Date(`${tanggal}T00:00:00`).toISOString()`: konversi itu
 * menggeser tengah malam lokal (WIB, UTC+7) menjadi 17:00 UTC hari sebelumnya.
 * Supabase mengembalikan timestamp tanpa zona apa adanya (mis.
 * "2026-10-10T17:00:00"), lalu browser membacanya sebagai waktu lokal →
 * tanggal tampil mundur sehari. Kirim string polos agar simpan-baca tetap di
 * tanggal yang sama.
 */
export function tanggalDb(tanggal: string): string {
  return `${tanggal}T00:00:00`;
}

/**
 * Parse timestamp instant dari database (`created_at`, `updated_at`,
 * `selesai_at`). Kolom-kolom itu TIMESTAMP tanpa zona dan menyimpan UTC;
 * Supabase mengembalikannya tanpa `Z`. Kalau di-parse langsung, browser
 * menganggapnya waktu lokal (WIB) sehingga tampil 7 jam lebih awal.
 * Helper ini menambahkan `Z` bila zona belum ada.
 *
 * JANGAN dipakai untuk kolom `tanggal` — itu tanggal lokal tanpa jam.
 */
export function waktuDb(iso: string | Date): Date {
  if (iso instanceof Date) return iso;
  const sudahAdaZona = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(iso);
  return new Date(sudahAdaZona ? iso : `${iso}Z`);
}

/** Awal bulan berjalan menurut kalender Indonesia (`YYYY-MM-DD`). */
export function awalBulanIni(): string {
  return `${tanggalIndonesia().slice(0, 7)}-01`;
}

/** Awal bulan berikutnya (`YYYY-MM-DD`) — batas eksklusif "bulan berjalan". */
export function awalBulanDepan(): string {
  const [tahun, bulan] = tanggalIndonesia().split("-").map(Number);
  const y = bulan === 12 ? tahun + 1 : tahun;
  const m = bulan === 12 ? 1 : bulan + 1;
  return `${y}-${String(m).padStart(2, "0")}-01`;
}

/** Kode transaksi tampilan: TRX-20261101-XXXX (tanggal menurut WIB). */
export function kodeTransaksi(): string {
  const ymd = tanggalIndonesia().replace(/-/g, "");
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `TRX-${ymd}-${rand}`;
}

/** Selisih hari kalender `a - b` untuk dua tanggal `YYYY-MM-DD`. */
export function selisihHari(a: string, b: string): number {
  return Math.round(
    (dasarTanggalUtc(a).getTime() - dasarTanggalUtc(b).getTime()) / 86_400_000
  );
}

/**
 * Peringatan lunak untuk tanggal transaksi yang mencurigakan.
 *
 * `null` = wajar. Selain itu berisi kalimat siap tampil. Dipakai form input
 * untuk menangkap salah ketik tanggal (mis. 1 Okt ditulis 2 Okt) sebelum data
 * masuk — bukan memblokir, karena backfill tanggal lampau tetap sah.
 */
export function peringatanTanggal(
  tanggal: string,
  hariIni: string = tanggalIndonesia()
): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) return null;
  const selisih = selisihHari(tanggal, hariIni);
  if (selisih > 0)
    return `Tanggal ini ${selisih} hari di depan hari ini (${hariIni}). Pastikan tidak salah pilih.`;
  if (selisih <= -7)
    return `Tanggal ini ${Math.abs(selisih)} hari ke belakang (hari ini ${hariIni}). Pastikan bukan salah ketik.`;
  return null;
}

/**
 * Nama customer untuk tampilan.
 *
 * Data hasil import Excel lama menyimpan nama customer dengan penanda
 * teknis `[IMPORT] ` (mis. "[IMPORT] Eca"). Penanda itu tidak boleh terlihat
 * di UI. Data di DB sudah dibersihkan; helper ini pengaman kalau ada import
 * baru yang masih membawa penanda tersebut.
 */
export function namaCustomerTampil(nama?: string | null): string {
  const bersih = (nama ?? "").replace(/^\[IMPORT\]\s*/i, "").trim();
  return bersih || "-";
}
