import { tanggalIndonesia } from "../lib/format";
import { geserPeriode, rentangPeriode, type Periode } from "../lib/periode";
import { CalendarIcon } from "./icons";

/**
 * Navigasi tanggal acuan periode: ◀ · pil tanggal · ▶.
 *
 * Markup dan gayanya sengaja sama dengan halaman admin supaya rekap penjoki
 * terasa satu aplikasi. Pil tanggal bisa diklik untuk memilih tanggal lain
 * (input date transparan menutupi pil).
 */
export function NavigasiPeriode({
  periode,
  tanggal,
  onChange,
}: {
  periode: Periode;
  tanggal: string;
  onChange: (tanggal: string) => void;
}) {
  const rentang = rentangPeriode(periode, tanggal);

  return (
    <div className="flex items-center justify-center gap-3">
      <button
        onClick={() => onChange(geserPeriode(periode, tanggal, -1))}
        className="rounded-full border border-line bg-surface-2 p-2 text-text-secondary hover:border-brand-border hover:text-gold"
        aria-label="Periode sebelumnya"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.2}
        >
          <path d="m15 6-6 6 6 6" />
        </svg>
      </button>
      <label className="relative flex items-center gap-2 rounded-full border border-brand-border bg-surface-2 px-4 py-2 text-xs font-bold text-gold-soft">
        <CalendarIcon className="h-4 w-4 text-gold" />
        <span>{rentang.label}</span>
        <input
          type="date"
          value={tanggal}
          onChange={(e) => onChange(e.target.value || tanggalIndonesia())}
          className="absolute inset-0 cursor-pointer opacity-0"
          aria-label="Pilih tanggal acuan"
        />
      </label>
      <button
        onClick={() => onChange(geserPeriode(periode, tanggal, 1))}
        className="rounded-full border border-line bg-surface-2 p-2 text-text-secondary hover:border-brand-border hover:text-gold"
        aria-label="Periode berikutnya"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.2}
        >
          <path d="m9 6 6 6-6 6" />
        </svg>
      </button>
    </div>
  );
}