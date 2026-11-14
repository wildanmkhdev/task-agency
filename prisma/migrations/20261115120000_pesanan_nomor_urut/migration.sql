-- Posisi tampil transaksi di dalam tanggalnya (urutan input).
--
-- MASALAH: `pesanan.tanggal` hanya menyimpan tanggal (tengah malam), sehingga
-- SEMUA transaksi pada hari yang sama bernilai identik. Urutan di layar
-- sepenuhnya bergantung pada kolom penentu (tiebreaker):
--   • `created_at` = waktu baris masuk database, bukan urutan input.
--     Import/restore/rebuild menulis banyak baris dengan satu timestamp yang
--     sama, dan re-insert menghapus jejak urutan aslinya.
--   • `kode` = 4 karakter acak untuk input manual (mis. TRX-20261115-ARUO),
--     jadi saat `created_at` seri, urutannya benar-benar acak.
--
-- SOLUSI: kolom `nomor_urut` yang diisi sequence saat INSERT dan menjadi
-- SATU-SATUNYA penentu urutan setelah `tanggal`. Nilainya boleh diubah
-- (mis. menyelaraskan dengan Google Sheet) karena kolom ini adalah POSISI
-- TAMPIL, bukan jejak waktu — UPDATE/import tidak lagi bisa mengacaknya.
--
-- Backfill memakai urutan yang saat ini tampil (tanggal, created_at, kode)
-- supaya tidak ada satu baris pun yang berpindah posisi saat migrasi ini jalan.

CREATE SEQUENCE IF NOT EXISTS public.pesanan_nomor_urut_seq;

ALTER TABLE public.pesanan ADD COLUMN nomor_urut BIGINT;

UPDATE public.pesanan p
SET nomor_urut = o.rn
FROM (
  SELECT
    id,
    row_number() OVER (ORDER BY tanggal ASC, created_at ASC, kode ASC) AS rn
  FROM public.pesanan
) o
WHERE p.id = o.id;

ALTER TABLE public.pesanan ALTER COLUMN nomor_urut SET NOT NULL;
ALTER TABLE public.pesanan
  ALTER COLUMN nomor_urut SET DEFAULT nextval('public.pesanan_nomor_urut_seq');
ALTER SEQUENCE public.pesanan_nomor_urut_seq OWNED BY public.pesanan.nomor_urut;

-- nextval berikutnya harus di atas nilai backfill terbesar.
SELECT setval(
  'public.pesanan_nomor_urut_seq',
  COALESCE((SELECT max(nomor_urut) FROM public.pesanan), 0) + 1,
  false
);

ALTER TABLE public.pesanan
  ADD CONSTRAINT pesanan_nomor_urut_key UNIQUE (nomor_urut);

CREATE INDEX pesanan_tanggal_nomor_urut_idx
  ON public.pesanan (tanggal, nomor_urut);
