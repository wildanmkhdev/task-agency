import { useMemo, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "../lib/supabase";
import { useAuth } from "../context/AuthContext";
import {
  rupiah,
  tanggalIndonesia,
  tanggalKolom,
  tanggalPendek,
} from "../lib/format";
import { rentangPeriode, type Periode } from "../lib/periode";
import { belumAdaData, formatRate, gayaStatus, ratePenjoki } from "../lib/rate";
import type { Penjoki, StatusBayar } from "../lib/types";
import { NavigasiPeriode } from "../components/NavigasiPeriode";
import { PeriodeTabs } from "../components/PeriodeTabs";
import { Card, EmptyState, Field, Spinner, inputCls } from "../components/ui";
import {
  BanknotesIcon,
  CheckCircleIcon,
  LockClosedIcon,
  StarIcon,
  UserCircleIcon,
} from "../components/icons";

type Tab = "pendapatan" | "akun";

interface TugasSelesai {
  id: string;
  kode: string;
  tanggal: string;
  jumlah_keterangan: string;
  fee_penjoki: number;
  status_bayar: StatusBayar;
  rating: number | null;
  selesai_at: string | null;
  jenis_tugas: { nama: string } | null;
}

const LABEL_BAYAR: Record<StatusBayar, string> = {
  LUNAS: "Lunas",
  CICIL: "Dicicil",
  BELUM: "Belum dibayar",
};

const GAYA_BAYAR: Record<StatusBayar, string> = {
  LUNAS: "border-emerald-400/25 bg-emerald-400/10 text-emerald-300",
  CICIL: "border-amber-400/25 bg-amber-400/10 text-amber-300",
  BELUM: "border-red-400/25 bg-red-400/10 text-danger",
};

/**
 * Halaman akun penjoki.
 *
 * Isi sengaja dibatasi: pendapatan, tugas yang sudah selesai, informasi akun,
 * dan logout. Data mentah tetap dipagari RLS — halaman ini hanya lapisan UX.
 */
export function PenjokiSayaPage() {
  const { profile, session } = useAuth();
  const penjokiId = profile?.penjoki_id ?? null;

  const [tab, setTab] = useState<Tab>("pendapatan");
  const [periode, setPeriode] = useState<Periode>("bulanan");
  const [tanggal, setTanggal] = useState(tanggalIndonesia());

  const { data: penjoki, isLoading: loadingPenjoki } = useQuery({
    queryKey: ["penjoki-saya", penjokiId],
    enabled: Boolean(penjokiId),
    queryFn: async (): Promise<Penjoki | null> => {
      const { data, error } = await supabase
        .from("penjoki")
        .select("*, team:teams(nama)")
        .eq("id", penjokiId!)
        .maybeSingle();
      if (error) throw error;
      return (data as Penjoki | null) ?? null;
    },
  });

  const {
    data: tugas,
    isLoading: loadingTugas,
    error: errorTugas,
  } = useQuery({
    queryKey: ["penjoki-saya-tugas", penjokiId],
    enabled: Boolean(penjokiId),
    queryFn: async (): Promise<TugasSelesai[]> => {
      const { data, error } = await supabase
        .from("pesanan")
        .select(
          "id, kode, tanggal, jumlah_keterangan, fee_penjoki, status_bayar, rating, selesai_at, jenis_tugas:jenis_tugas(nama)"
        )
        .eq("penjoki_id", penjokiId!)
        .eq("status", "SELESAI")
        .order("tanggal", { ascending: false })
        .order("nomor_urut", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as TugasSelesai[];
    },
  });

  const rentang = useMemo(
    () => rentangPeriode(periode, tanggal),
    [periode, tanggal]
  );

  const daftar = useMemo(() => {
    const awal = rentang.mulaiIso.slice(0, 10);
    const akhir = rentang.selesaiIso.slice(0, 10);
    return (tugas ?? []).filter((r) => {
      const t = tanggalKolom(r.tanggal);
      return t >= awal && t <= akhir;
    });
  }, [tugas, rentang]);

  const ringkasan = useMemo(() => {
    let cair = 0;
    for (const r of daftar) {
      if (r.status_bayar === "LUNAS") cair += r.fee_penjoki;
    }
    return { cair, jumlah: daftar.length };
  }, [daftar]);

  /**
   * Rating = akumulasi seluruh tugas selesai yang sudah dinilai, tidak ikut
   * periode. Bila belum ada penilaian transaksi, pakai rating kualitas
   * (`rating_skill`) — sama seperti halaman admin, supaya angkanya konsisten.
   */
  const rating = useMemo(() => {
    const nilai = (tugas ?? [])
      .map((r) => r.rating)
      .filter(
        (n): n is number =>
          n != null && Number.isFinite(n) && n >= 1 && n <= 5
      );
    return {
      angka: ratePenjoki(nilai, penjoki?.rating_skill),
      kosong: belumAdaData(nilai, penjoki?.rating_skill),
    };
  }, [tugas, penjoki?.rating_skill]);

  if (!penjokiId) {
    return (
      <Card className="p-6">
        <EmptyState
          title="Akun belum terhubung ke data penjoki"
          hint="Hubungi admin untuk menautkan akun ini dengan data penjokimu."
        />
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-xl font-extrabold leading-tight text-text-main">
          Halo, {penjoki?.nama ?? profile?.nama_lengkap ?? "Penjoki"} 👋
        </h1>
        <p className="mt-1 text-[12px] leading-relaxed text-text-secondary">
          Ini rekap pendapatan dan tugas yang sudah kamu selesaikan.
        </p>
      </div>

      {/* Hanya dua tab: pendapatan/tugas dan informasi akun. */}
      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={() => setTab("pendapatan")}
          className={`rounded-full py-2.5 text-[13px] font-bold transition-all ${
            tab === "pendapatan"
              ? "bg-brand text-[#10231a] shadow-[0_8px_20px_-12px_rgba(217,180,95,0.9)]"
              : "border border-line bg-surface-2 text-text-secondary hover:border-brand-border"
          }`}
        >
          Pendapatan & Tugas
        </button>
        <button
          onClick={() => setTab("akun")}
          className={`rounded-full py-2.5 text-[13px] font-bold transition-all ${
            tab === "akun"
              ? "bg-brand text-[#10231a] shadow-[0_8px_20px_-12px_rgba(217,180,95,0.9)]"
              : "border border-line bg-surface-2 text-text-secondary hover:border-brand-border"
          }`}
        >
          Informasi Akun
        </button>
      </div>

      {tab === "pendapatan" ? (
        <>
          {/* Pemilih periode + navigasi tanggal — sama seperti halaman admin. */}
          <div className="space-y-3">
            <PeriodeTabs value={periode} onChange={setPeriode} />
            <NavigasiPeriode
              periode={periode}
              tanggal={tanggal}
              onChange={setTanggal}
            />
          </div>

          {/* Ringkasan */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <div className="card-premium rounded-2xl border-emerald-400/25 px-4 py-3.5">
              <div className="flex items-center gap-2 text-emerald-300">
                <BanknotesIcon className="h-4 w-4" />
                <p className="text-[10px] font-bold uppercase tracking-wide">
                  Pendapatan
                </p>
              </div>
              <p className="mt-1.5 font-display text-lg font-extrabold tabular-nums text-emerald-300">
                {rupiah(ringkasan.cair)}
              </p>
              <p className="text-[10px] text-text-muted">Tugas lunas</p>
            </div>

            <div className="card-premium rounded-2xl px-4 py-3.5">
              <div className="flex items-center gap-2 text-gold">
                <CheckCircleIcon className="h-4 w-4" />
                <p className="text-[10px] font-bold uppercase tracking-wide text-text-muted">
                  Tugas Selesai
                </p>
              </div>
              <p className="mt-1.5 font-display text-lg font-extrabold tabular-nums text-text-main">
                {ringkasan.jumlah}
              </p>
              <p className="text-[10px] text-text-muted">Tidak termasuk batal</p>
            </div>

            <div className="card-premium col-span-2 rounded-2xl px-4 py-3.5 sm:col-span-1">
              <div className="flex items-center gap-2 text-gold">
                <StarIcon className="h-4 w-4" />
                <p className="text-[10px] font-bold uppercase tracking-wide text-text-muted">
                  Rating Saya
                </p>
              </div>
              <p className="mt-1.5 font-display text-lg font-extrabold tabular-nums text-text-main">
                {rating.kosong ? "—" : formatRate(rating.angka)}
                {!rating.kosong && (
                  <span className="text-[11px] font-bold text-text-muted">
                    {" / 5"}
                  </span>
                )}
              </p>
              <p className="text-[10px] text-text-muted">
                {rating.kosong
                  ? "Belum ada penilaian"
                  : gayaStatus(rating.angka).label}
              </p>
            </div>
          </div>

          {/* Daftar tugas selesai */}
          {loadingTugas ? (
            <Spinner label="Memuat tugas…" />
          ) : errorTugas ? (
            <Card className="p-5">
              <p className="text-sm font-semibold text-danger">
                Gagal memuat data: {(errorTugas as Error).message}
              </p>
            </Card>
          ) : daftar.length === 0 ? (
            <Card>
              <EmptyState
                title="Belum ada tugas selesai"
                hint="Belum ada tugas selesai pada periode ini. Coba pilih Harian, Mingguan, atau Bulanan."
              />
            </Card>
          ) : (
            <div className="space-y-2">
              {daftar.map((r) => (
                <div
                  key={r.id}
                  className="card-premium flex items-start gap-3 rounded-2xl px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-bold text-text-main">
                      {r.jenis_tugas?.nama ?? "Tugas"}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-text-muted">
                      {tanggalPendek(r.tanggal)} · {r.jumlah_keterangan}
                    </p>
                    <p className="mt-1 text-[10px] font-mono text-text-muted">
                      {r.kode}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[13px] font-extrabold tabular-nums text-text-main">
                      {rupiah(r.fee_penjoki)}
                    </p>
                    <span
                      className={`mt-1 inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${GAYA_BAYAR[r.status_bayar]}`}
                    >
                      {LABEL_BAYAR[r.status_bayar]}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        <InformasiAkun
          penjoki={penjoki ?? null}
          loading={loadingPenjoki}
          email={session?.user?.email ?? "-"}
          namaLogin={profile?.nama_lengkap ?? "-"}
        />
      )}
    </div>
  );
}

function InformasiAkun({
  penjoki,
  loading,
  email,
  namaLogin,
}: {
  penjoki: Penjoki | null;
  loading: boolean;
  email: string;
  namaLogin: string;
}) {
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [pesan, setPesan] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const simpanPassword = async (e: FormEvent) => {
    e.preventDefault();
    setPesan(null);
    setError(null);
    if (pw.length < 6) {
      setError("Password minimal 6 karakter.");
      return;
    }
    if (pw !== pw2) {
      setError("Konfirmasi password tidak sama.");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) {
      setError(error.message);
      return;
    }
    setPw("");
    setPw2("");
    setPesan("Password berhasil diganti.");
  };

  return (
    <div className="space-y-3">
      <Card className="p-5">
        <div className="mb-4 flex items-center gap-2 text-gold">
          <UserCircleIcon className="h-5 w-5" />
          <p className="font-display text-[13px] font-extrabold">
            Informasi Akun
          </p>
        </div>

        {loading ? (
          <Spinner label="Memuat akun…" />
        ) : (
          <dl className="space-y-2.5 text-sm">
            <Baris label="Nama" value={penjoki?.nama ?? namaLogin} />
            <Baris label="Tim" value={penjoki?.team?.nama ?? "-"} />
            <Baris label="No. WhatsApp" value={penjoki?.no_hp || "-"} />
            <Baris label="Email login" value={email} />
            <Baris
              label="Status akun"
              value={penjoki?.aktif === false ? "Nonaktif" : "Aktif"}
            />
          </dl>
        )}
      </Card>

      <Card className="p-5">
        <div className="mb-1 flex items-center gap-2 text-gold">
          <LockClosedIcon className="h-5 w-5" />
          <p className="font-display text-[13px] font-extrabold">
            Ganti Password
          </p>
        </div>
        <p className="mb-4 text-[11px] leading-relaxed text-text-muted">
          Password awal dibagikan admin. Sebaiknya segera ganti dengan password
          milikmu sendiri.
        </p>

        <form onSubmit={simpanPassword} className="space-y-3">
          <Field label="Password baru">
            <input
              type="password"
              autoComplete="new-password"
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              className={inputCls}
              placeholder="Minimal 6 karakter"
            />
          </Field>
          <Field label="Ulangi password baru">
            <input
              type="password"
              autoComplete="new-password"
              value={pw2}
              onChange={(e) => setPw2(e.target.value)}
              className={inputCls}
              placeholder="Ulangi password"
            />
          </Field>

          {error && (
            <p className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-[12px] font-semibold text-danger">
              {error}
            </p>
          )}
          {pesan && (
            <p className="rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-3 text-[12px] font-semibold text-emerald-300">
              {pesan}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-full bg-brand px-4 py-2.5 text-sm font-bold text-[#10231a] transition-all hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? "Menyimpan…" : "Simpan Password Baru"}
          </button>
        </form>
      </Card>
    </div>
  );
}

function Baris({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-line-soft pb-2.5 last:border-0 last:pb-0">
      <dt className="shrink-0 text-[11px] font-bold uppercase tracking-wide text-text-muted">
        {label}
      </dt>
      <dd className="min-w-0 break-words text-right text-[13px] font-semibold text-text-main">
        {value}
      </dd>
    </div>
  );
}
