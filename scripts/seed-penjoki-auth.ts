import { readFileSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

/** Mini .env loader (tsx tidak auto-load .env) */
function loadEnv(): void {
  const raw = readFileSync(new URL("../.env", import.meta.url), "utf8");
  for (const line of raw.split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
  }
}
loadEnv();

const url = process.env.VITE_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  throw new Error("VITE_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY belum terisi di .env");
}

const admin = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const DOMAIN = "penjoki.jokitugasaja.id";

interface PenjokiRow {
  id: string;
  nama: string;
  no_hp: string | null;
  team_id: string;
  aktif: boolean;
  team: { nama: string } | null;
}

/** "M. Radit Apriansyah" -> "m.radit.apriansyah" */
function slugEmail(nama: string): string {
  const dasar = nama
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "")
    .replace(/\.{2,}/g, ".");
  return dasar || "penjoki";
}

async function semuaUserAuth(): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  let page = 1;
  for (;;) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    for (const u of data.users) {
      if (u.email) map.set(u.email.toLowerCase(), u.id);
    }
    if (page >= (data.lastPage ?? page)) break;
    page += 1;
  }
  return map;
}

/**
 * Password awal penjoki.
 *
 * Sengaja SAMA dengan akun staf (lihat `scripts/seed-auth.ts`) supaya owner
 * hanya perlu mengingat satu password saat membagikan akun. Bisa ditimpa
 * lewat `PENJOKI_DEFAULT_PASSWORD` bila ingin password berbeda.
 */
const PASSWORD_AWAL = "Jokitugas2026";

function passwordAwal(): string {
  return process.env.PENJOKI_DEFAULT_PASSWORD || PASSWORD_AWAL;
}

/**
 * Membuat akun login untuk SEMUA penjoki yang ada (idempotent).
 *
 * - Email otomatis: `<nama>@penjoki.jokitugasaja.id`
 * - Satu password awal seragam, sama dengan akun staf (bisa diatur lewat
 *   PENJOKI_DEFAULT_PASSWORD)
 * - Profil langsung bertipe PENJOKI dan ditautkan ke baris penjoki
 * - Kredensial ditulis ke akun_penjoki.txt (tidak di-commit)
 *
 * Jalankan dengan `--reset-password` untuk memaksa password akun yang sudah
 * ada kembali ke password awal (mis. saat password awal diganti massal).
 */
async function main() {
  const resetPassword = process.argv.includes("--reset-password");
  const { data, error } = await admin
    .from("penjoki")
    .select("id, nama, no_hp, team_id, aktif, team:teams(nama)")
    .order("nama");
  if (error) throw error;
  const daftar = (data ?? []) as unknown as PenjokiRow[];
  if (daftar.length === 0) throw new Error("Belum ada data penjoki.");

  const password = passwordAwal();

  const userByEmail = await semuaUserAuth();

  // Jangan pernah menurunkan akun owner/admin menjadi penjoki.
  const { data: profil } = await admin.from("profiles").select("id, role");
  const roleById = new Map(
    (profil ?? []).map((p) => [p.id as string, p.role as string])
  );

  const dipakai = new Set<string>();
  const lines: string[] = [
    `Akun login penjoki — dibuat ${new Date().toISOString()}`,
    "Password awal BERLAKU SAMA untuk semua akun. WAJIB diganti saat login pertama.",
    "File ini berisi kredensial — jangan di-commit atau dibagikan publik.",
    "",
    `Password awal: ${password}`,
    "",
    "Nama | Tim | Email login | Status",
    "-----|-----|-------------|-------",
  ];

  let dibuat = 0;
  let sudahAda = 0;
  let gagal = 0;

  for (const p of daftar) {
    const dasar = slugEmail(p.nama);
    let email = `${dasar}@${DOMAIN}`;
    let n = 2;
    while (dipakai.has(email)) {
      email = `${dasar}${n}@${DOMAIN}`;
      n += 1;
    }
    dipakai.add(email);

    const userId = userByEmail.get(email.toLowerCase());

    if (userId && ["OWNER", "ADMIN"].includes(roleById.get(userId) ?? "")) {
      console.warn(`⚠ ${email}: sudah dipakai akun ${roleById.get(userId)} — dilewati.`);
      gagal += 1;
      continue;
    }

    let id = userId;
    if (!id) {
      const { data: created, error: createErr } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          role: "PENJOKI",
          team_id: p.team_id,
          nama_lengkap: p.nama,
          penjoki_id: p.id,
        },
      });
      if (createErr || !created.user) {
        console.error(`✖ ${email}: ${createErr?.message ?? "gagal membuat user"}`);
        gagal += 1;
        continue;
      }
      id = created.user.id;
      dibuat += 1;
      console.log(`✔ ${email} (${p.nama} · ${p.team?.nama ?? "-"})`);
    } else {
      sudahAda += 1;
      if (resetPassword) {
        const { error: pwErr } = await admin.auth.admin.updateUserById(id, {
          password,
        });
        if (pwErr) {
          console.error(`✖ password ${email}: ${pwErr.message}`);
          gagal += 1;
          continue;
        }
        console.log(`• ${email} sudah ada — password direset ke password awal.`);
      } else {
        console.log(`• ${email} sudah ada — profil disinkronkan.`);
      }
    }

    // Pastikan profil selalu menunjuk ke penjoki yang benar.
    const { error: updErr } = await admin.from("profiles").upsert(
      {
        id,
        role: "PENJOKI",
        team_id: p.team_id,
        penjoki_id: p.id,
        nama_lengkap: p.nama,
        no_hp: p.no_hp,
        aktif: p.aktif,
      },
      { onConflict: "id" }
    );
    if (updErr) {
      console.error(`✖ profil ${email}: ${updErr.message}`);
      gagal += 1;
      continue;
    }

    lines.push(
      `${p.nama} | ${p.team?.nama ?? "-"} | ${email} | ${
        userId
          ? resetPassword
            ? "sudah ada (password direset ke password awal)"
            : "sudah ada (password lama dipertahankan)"
          : "baru dibuat"
      }`
    );
  }

  writeFileSync("akun_penjoki.txt", lines.join("\n") + "\n", { mode: 0o600 });

  console.log("");
  console.log(`Total penjoki : ${daftar.length}`);
  console.log(`Akun baru     : ${dibuat}`);
  console.log(`Sudah ada     : ${sudahAda}`);
  console.log(`Gagal/dilewati: ${gagal}`);
  console.log("📄 Kredensial tersimpan di akun_penjoki.txt (gitignored).");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
