import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import logoMark from "../assets/logo-mark.png";
import { ArrowRightStartOnRectIcon } from "./icons";

/**
 * Kerangka minimal untuk akun penjoki.
 *
 * Sengaja TIDAK memakai sidebar/menu aplikasi: penjoki hanya boleh melihat
 * pendapatan & tugas selesainya, informasi akun, dan tombol keluar.
 */
export function PenjokiLayout({ children }: { children: ReactNode }) {
  const { profile, signOut } = useAuth();
  const navigate = useNavigate();

  const keluar = async () => {
    await signOut();
    navigate("/login", { replace: true });
  };

  return (
    <div className="app-canvas min-h-screen">
      <header className="sticky top-0 z-20 border-b border-line/60 bg-bg-main/85 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-4xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <img
              src={logoMark}
              alt="Logo Jokitugasa_ID"
              className="h-9 w-auto shrink-0"
              draggable={false}
            />
            <div className="min-w-0">
              <p className="truncate font-display text-[12px] font-extrabold tracking-[0.06em] text-gold-soft">
                JOKITUGASAJA_ID
              </p>
              <p className="truncate text-[10px] font-semibold text-text-muted">
                Akun Penjoki · {profile?.nama_lengkap ?? "-"}
              </p>
            </div>
          </div>

          <button
            onClick={keluar}
            className="inline-flex shrink-0 items-center gap-2 rounded-full border border-line bg-surface-2 px-3.5 py-2 text-xs font-bold text-text-secondary transition-all hover:border-red-400/30 hover:bg-red-400/10 hover:text-danger"
          >
            <ArrowRightStartOnRectIcon className="h-4 w-4" />
            Keluar
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl px-4 py-4 pb-16 sm:px-6 lg:py-6">
        {children}
      </main>
    </div>
  );
}
