-- ============================================================
-- D8 final — 8 Desember 2026
--
-- 1) profiles.penjoki_id  : hubung akun login ke baris `penjoki`
-- 2) Helper is_penjoki()  : deteksi peran PENJOKI
-- 3) RLS                  : penjoki hanya bisa membaca
--                           - profilnya sendiri
--                           - baris penjoki miliknya sendiri
--                           - pesanan miliknya yang berstatus SELESAI
--                           dan TIDAK bisa menulis data apa pun.
--
-- Semua perbandingan peran memakai ::text / app_role() agar aman
-- dijalankan pada transaksi yang sama dengan penambahan nilai enum.
-- ============================================================

-- ------------------------------------------------------------
-- 1) Hubungan profil login ↔ data penjoki
-- ------------------------------------------------------------
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS penjoki_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'profiles_penjoki_id_fkey'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_penjoki_id_fkey
      FOREIGN KEY (penjoki_id) REFERENCES public.penjoki(id) ON DELETE SET NULL;
  END IF;
END $$;

-- Satu data penjoki hanya boleh punya satu akun login. NULL berulang aman.
CREATE UNIQUE INDEX IF NOT EXISTS profiles_penjoki_id_key
  ON public.profiles (penjoki_id);

-- ------------------------------------------------------------
-- 2) Helper peran penjoki (SECURITY DEFINER, hindari rekursi RLS)
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.app_penjoki_id()
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT penjoki_id FROM public.profiles WHERE id = auth.uid() $$;

CREATE OR REPLACE FUNCTION public.is_penjoki()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT COALESCE(public.app_role(), '') = 'PENJOKI' $$;

-- ------------------------------------------------------------
-- 3) Profile baru dari auth.users ikut membawa penjoki_id
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, role, team_id, penjoki_id, nama_lengkap)
  VALUES (
    NEW.id,
    COALESCE((NEW.raw_user_meta_data ->> 'role')::public.role, 'ADMIN'),
    NULLIF(NEW.raw_user_meta_data ->> 'team_id', '')::uuid,
    NULLIF(NEW.raw_user_meta_data ->> 'penjoki_id', '')::uuid,
    COALESCE(NEW.raw_user_meta_data ->> 'nama_lengkap', NEW.email)
  );
  RETURN NEW;
END;
$$;

-- ------------------------------------------------------------
-- 4) profiles
--    Admin/owner tetap melihat semua profil (kebutuhan rekap).
--    Penjoki hanya boleh melihat profilnya sendiri.
-- ------------------------------------------------------------
DROP POLICY IF EXISTS profiles_select_all ON public.profiles;
CREATE POLICY profiles_select_all ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = auth.uid()
    OR public.app_role() IN ('OWNER', 'ADMIN')
  );

-- Update diri sendiri tidak boleh mengubah role, tim, atau tautan penjoki.
DROP POLICY IF EXISTS profiles_update_self ON public.profiles;
CREATE POLICY profiles_update_self ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (
    id = auth.uid()
    AND role::text = COALESCE(public.app_role(), '')
    AND (team_id IS NOT DISTINCT FROM public.app_team_id())
    AND (penjoki_id IS NOT DISTINCT FROM public.app_penjoki_id())
  );

-- ------------------------------------------------------------
-- 5) teams — penjoki hanya perlu nama timnya sendiri
-- ------------------------------------------------------------
DROP POLICY IF EXISTS teams_select ON public.teams;
CREATE POLICY teams_select ON public.teams
  FOR SELECT TO authenticated
  USING (
    NOT public.is_penjoki()
    OR id = public.app_team_id()
  );

-- ------------------------------------------------------------
-- 6) penjoki — admin/owner lihat semua; penjoki hanya barisnya sendiri.
--    Penjoki tidak boleh insert/update/hapus.
-- ------------------------------------------------------------
DROP POLICY IF EXISTS penjoki_select ON public.penjoki;
CREATE POLICY penjoki_select ON public.penjoki
  FOR SELECT TO authenticated
  USING (
    public.app_role() IN ('OWNER', 'ADMIN')
    OR (public.is_penjoki() AND id = public.app_penjoki_id())
  );

DROP POLICY IF EXISTS penjoki_insert ON public.penjoki;
CREATE POLICY penjoki_insert ON public.penjoki FOR INSERT TO authenticated
  WITH CHECK (
    NOT public.is_sosmed()
    AND NOT public.is_penjoki()
    AND (public.is_owner() OR team_id = public.app_team_id())
  );

DROP POLICY IF EXISTS penjoki_update ON public.penjoki;
CREATE POLICY penjoki_update ON public.penjoki FOR UPDATE TO authenticated
  USING (
    NOT public.is_sosmed()
    AND NOT public.is_penjoki()
    AND (public.is_owner() OR team_id = public.app_team_id())
  )
  WITH CHECK (
    NOT public.is_sosmed()
    AND NOT public.is_penjoki()
    AND (public.is_owner() OR team_id = public.app_team_id())
  );

-- Admin boleh menghapus penjoki di timnya sendiri — penjoki TIDAK.
DROP POLICY IF EXISTS penjoki_delete ON public.penjoki;
CREATE POLICY penjoki_delete ON public.penjoki FOR DELETE TO authenticated
  USING (
    NOT public.is_penjoki()
    AND (public.is_owner() OR team_id = public.app_team_id())
  );

-- ------------------------------------------------------------
-- 7) customers — data customer tidak boleh terlihat penjoki
-- ------------------------------------------------------------
DROP POLICY IF EXISTS customers_select ON public.customers;
CREATE POLICY customers_select ON public.customers
  FOR SELECT TO authenticated
  USING (
    NOT public.is_penjoki()
    AND (public.is_owner() OR team_id = public.app_team_id())
  );

DROP POLICY IF EXISTS customers_insert ON public.customers;
CREATE POLICY customers_insert ON public.customers FOR INSERT TO authenticated
  WITH CHECK (
    NOT public.is_sosmed()
    AND NOT public.is_penjoki()
    AND (public.is_owner() OR team_id = public.app_team_id())
  );

DROP POLICY IF EXISTS customers_update ON public.customers;
CREATE POLICY customers_update ON public.customers FOR UPDATE TO authenticated
  USING (
    NOT public.is_sosmed()
    AND NOT public.is_penjoki()
    AND (public.is_owner() OR team_id = public.app_team_id())
  )
  WITH CHECK (
    NOT public.is_sosmed()
    AND NOT public.is_penjoki()
    AND (public.is_owner() OR team_id = public.app_team_id())
  );

-- ------------------------------------------------------------
-- 8) pesanan — penjoki hanya membaca tugasnya sendiri yang SELESAI.
--    Semua operasi tulis ditutup untuk penjoki.
-- ------------------------------------------------------------
DROP POLICY IF EXISTS pesanan_select_all ON public.pesanan;
CREATE POLICY pesanan_select_all ON public.pesanan
  FOR SELECT TO authenticated
  USING (
    public.app_role() IN ('OWNER', 'ADMIN')
    OR (
      public.is_penjoki()
      AND penjoki_id = public.app_penjoki_id()
      AND status = 'SELESAI'
    )
  );

DROP POLICY IF EXISTS pesanan_insert ON public.pesanan;
CREATE POLICY pesanan_insert ON public.pesanan FOR INSERT TO authenticated
  WITH CHECK (
    NOT public.is_sosmed()
    AND NOT public.is_penjoki()
    AND (public.is_owner() OR team_id = public.app_team_id())
    AND dibuat_oleh = auth.uid()
  );

DROP POLICY IF EXISTS pesanan_update ON public.pesanan;
CREATE POLICY pesanan_update ON public.pesanan FOR UPDATE TO authenticated
  USING (
    NOT public.is_sosmed()
    AND NOT public.is_penjoki()
    AND (public.is_owner() OR team_id = public.app_team_id())
  )
  WITH CHECK (
    NOT public.is_sosmed()
    AND NOT public.is_penjoki()
    AND (public.is_owner() OR team_id = public.app_team_id())
  );

-- Admin boleh menghapus transaksi di timnya sendiri — penjoki TIDAK.
DROP POLICY IF EXISTS pesanan_delete ON public.pesanan;
CREATE POLICY pesanan_delete ON public.pesanan FOR DELETE TO authenticated
  USING (
    NOT public.is_penjoki()
    AND (public.is_owner() OR team_id = public.app_team_id())
  );

-- ------------------------------------------------------------
-- 9) jenis_tugas — penjoki tidak boleh menambah master data
-- ------------------------------------------------------------
DROP POLICY IF EXISTS jenis_insert ON public.jenis_tugas;
CREATE POLICY jenis_insert ON public.jenis_tugas FOR INSERT TO authenticated
  WITH CHECK (
    NOT public.is_sosmed()
    AND NOT public.is_penjoki()
    AND length(btrim(nama)) > 0
  );
