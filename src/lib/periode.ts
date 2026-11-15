import { tanggalKolom, tanggalPanjang } from "./format";

/**
 * Periode rekap — revisi client 3 Nov 2026:
 * client meminta rekap tersedia dalam **harian, mingguan, dan bulanan**.
 *
 * Semua aritmetika tanggal di sini bekerja pada **tanggal kalender**
 * (`YYYY-MM-DD`) dan batas query dikirim sebagai wall-clock polos
 * (`2026-11-15T00:00:00`), tanpa konversi zona. Alasannya: kolom
 * `pesanan.tanggal` adalah TIMESTAMP tanpa zona yang menyimpan tengah malam
 * apa adanya. Kalau batas dikonversi ke UTC, rentangnya bergeser mengikuti
 * zona perangkat — di perangkat barat UTC rekap harian bisa kosong.
 */
export type Periode = "harian" | "mingguan" | "bulanan";

export const LABEL_PERIODE: Record<Periode, string> = {
  harian: "Harian",
  mingguan: "Mingguan",
  bulanan: "Bulanan",
};

export const DAFTAR_PERIODE: Periode[] = ["harian", "mingguan", "bulanan"];

export interface Rentang {
  periode: Periode;
  /** Batas awal (inklusif), wall-clock `YYYY-MM-DDTHH:mm:ss` tanpa zona. */
  mulaiIso: string;
  /** Batas akhir (inklusif), wall-clock `YYYY-MM-DDTHH:mm:ss.SSS` tanpa zona. */
  selesaiIso: string;
  /** Label siap tampil, mis. "Senin, 3 November 2026" */
  label: string;
  /** Periode sebelumnya — untuk hitung naik/turun */
  sebelumnya: { mulaiIso: string; selesaiIso: string; label: string };
}

/** Komponen tanggal kalender dari `YYYY-MM-DD`. */
function bagian(tanggal: string): { tahun: number; bulan: number; hari: number } {
  const [tahun, bulan, hari] = tanggalKolom(tanggal).split("-").map(Number);
  return { tahun, bulan, hari };
}

/** `YYYY-MM-DD` dari komponen kalender (dinormalisasi lewat UTC, tanpa zona). */
function kalender(tahun: number, bulan: number, hari: number): string {
  const d = new Date(Date.UTC(tahun, bulan - 1, hari));
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const h = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${h}`;
}

/** Geser tanggal kalender sebanyak `n` hari. */
function tambahHari(tanggal: string, n: number): string {
  const { tahun, bulan, hari } = bagian(tanggal);
  return kalender(tahun, bulan, hari + n);
}

/** 0 = Minggu … 6 = Sabtu (sama seperti `Date.getDay()`). */
function hariMinggu(tanggal: string): number {
  const { tahun, bulan, hari } = bagian(tanggal);
  return new Date(Date.UTC(tahun, bulan - 1, hari)).getUTCDay();
}

const awalHari = (tanggal: string) => `${tanggal}T00:00:00`;
const akhirHari = (tanggal: string) => `${tanggal}T23:59:59.999`;

/** Wadah tengah malam UTC agar `Intl` memformat tanggal kalender apa adanya. */
const wadahUtc = (tanggal: string) => {
  const { tahun, bulan, hari } = bagian(tanggal);
  return new Date(Date.UTC(tahun, bulan - 1, hari));
};

const namaBulan = (tanggal: string) =>
  new Intl.DateTimeFormat("id-ID", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(wadahUtc(tanggal));

const hariBulan = (tanggal: string) =>
  new Intl.DateTimeFormat("id-ID", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
  }).format(wadahUtc(tanggal));

/**
 * Hitung rentang untuk sebuah periode berdasarkan tanggal acuan.
 * Batas berupa wall-clock polos — tidak ada konversi zona sama sekali.
 */
export function rentangPeriode(periode: Periode, tanggal: string): Rentang {
  const acuan = tanggalKolom(tanggal);

  if (periode === "harian") {
    const kemarin = tambahHari(acuan, -1);
    return {
      periode,
      mulaiIso: awalHari(acuan),
      selesaiIso: akhirHari(acuan),
      label: tanggalPanjang(acuan),
      sebelumnya: {
        mulaiIso: awalHari(kemarin),
        selesaiIso: akhirHari(kemarin),
        label: tanggalPanjang(kemarin),
      },
    };
  }

  if (periode === "mingguan") {
    // Senin sebagai awal minggu.
    const offset = (hariMinggu(acuan) + 6) % 7;
    const senin = tambahHari(acuan, -offset);
    const minggu = tambahHari(senin, 6);
    const seninLalu = tambahHari(senin, -7);
    const mingguLalu = tambahHari(seninLalu, 6);
    return {
      periode,
      mulaiIso: awalHari(senin),
      selesaiIso: akhirHari(minggu),
      label: `${hariBulan(senin)} – ${hariBulan(minggu)} ${bagian(minggu).tahun}`,
      sebelumnya: {
        mulaiIso: awalHari(seninLalu),
        selesaiIso: akhirHari(mingguLalu),
        label: `${hariBulan(seninLalu)} – ${hariBulan(mingguLalu)} ${bagian(mingguLalu).tahun}`,
      },
    };
  }

  const { tahun, bulan } = bagian(acuan);
  const awalBulan = kalender(tahun, bulan, 1);
  const akhirBulan = kalender(tahun, bulan + 1, 0);
  const awalBulanLalu = kalender(tahun, bulan - 1, 1);
  const akhirBulanLalu = kalender(tahun, bulan, 0);

  return {
    periode,
    mulaiIso: awalHari(awalBulan),
    selesaiIso: akhirHari(akhirBulan),
    label: namaBulan(awalBulan),
    sebelumnya: {
      mulaiIso: awalHari(awalBulanLalu),
      selesaiIso: akhirHari(akhirBulanLalu),
      label: namaBulan(awalBulanLalu),
    },
  };
}

/** Geser tanggal acuan satu periode ke depan/belakang. */
export function geserPeriode(
  periode: Periode,
  tanggal: string,
  arah: 1 | -1
): string {
  const acuan = tanggalKolom(tanggal);
  if (periode === "harian") return tambahHari(acuan, arah);
  if (periode === "mingguan") return tambahHari(acuan, 7 * arah);
  const { tahun, bulan } = bagian(acuan);
  return kalender(tahun, bulan + arah, 1);
}

/** Kata ganti pembanding, mis. "dari kemarin" / "dari minggu lalu". */
export function labelPembanding(periode: Periode): string {
  if (periode === "harian") return "dari kemarin";
  if (periode === "mingguan") return "dari minggu lalu";
  return "dari bulan lalu";
}
