-- ============================================================
-- FIX 15 November 2026 — "new row violates row-level security
-- policy for table jenis_tugas" saat admin memilih
-- Jenis Tugas → "Lainnya" di dialog Tambah/Edit Transaksi.
--
-- Penyebab: policy jenis_insert hanya mengizinkan OWNER, padahal
-- flow "Lainnya" (client `TambahTransaksiModal`) membuat baris baru
-- on-the-fly untuk semua admin. Akibatnya transaksi admin gagal
-- disimpan (INSERT ke jenis_tugas ditolak 42501) dan perubahan
-- transaksi ikut batal.
--
-- Perbaikan: semua user login boleh menambah jenis tugas (master
-- data bersama), KECUALI admin Sosmed yang tetap read-only.
-- Ubah/hapus jenis tugas tetap khusus OWNER (jenis_update/delete
-- tidak diubah) agar data master tidak bisa diutak-atik admin.
-- ============================================================

DROP POLICY IF EXISTS jenis_insert ON public.jenis_tugas;

CREATE POLICY jenis_insert ON public.jenis_tugas FOR INSERT TO authenticated
  WITH CHECK (
    NOT public.is_sosmed()
    AND length(btrim(nama)) > 0
  );
