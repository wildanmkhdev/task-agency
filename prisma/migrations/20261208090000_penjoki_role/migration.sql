-- ============================================================
-- D8 final — 8 Desember 2026
--
-- Penjoki sekarang punya akun login sendiri dengan akses terbatas:
-- hanya pendapatan dan tugas yang sudah ia kerjakan. Tidak ada akses
-- ke data tim/bisnis lain. Pagar utama tetap RLS di database.
--
-- Nilai enum ditambah di migrasi terpisah agar tidak dipakai dalam
-- transaksi yang sama (PostgreSQL: "unsafe use of new value").
-- ============================================================

ALTER TYPE public.role ADD VALUE IF NOT EXISTS 'PENJOKI';
