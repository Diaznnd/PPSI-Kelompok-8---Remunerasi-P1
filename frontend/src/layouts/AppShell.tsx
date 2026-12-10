import { useState } from "react"
import { NavLink, Outlet } from "react-router-dom"
import {
  LayoutGrid, FileText, MessageCircle, LogOut,
  Bell, Archive, BarChart3, History, Users, Menu,
} from "lucide-react"
import { useAuth } from "@/context/AuthContext"
import { menuByRole } from "./menu-by-role"
import { labelPeran } from "@/lib/peran"
import { Button } from "@/components/ui/button"
import { NavbarTimePhaseIndicator } from "@/components/NavbarTimePhaseIndicator"
import { getPeriodeSekarang } from "@/lib/periode"
import {
  Dialog, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle,
} from "@/components/ui/dialog"
import { ThemeToggle } from "@/components/ThemeToggle"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"

const PERIODE_AKTIF_APP = getPeriodeSekarang().label

// Map label menu ke ikon Lucide
const menuIcon: Record<string, React.ReactNode> = {
  "Dashboard": <LayoutGrid size={16} />,
  "Beranda":   <LayoutGrid size={16} />,
  "Slip P1":   <FileText size={16} />,
  "Pengaduan": <MessageCircle size={16} />,
  "Perhitungan P1": <BarChart3 size={16} />,
  "Status Pengajuan": <History size={16} />,
  "Amprah": <FileText size={16} />,
  "Rekapitulasi P1": <Archive size={16} />,
  "Data Pegawai": <Users size={16} />,
  "Usulan Jabatan": <FileText size={16} />,
  "Verifikasi Pengajuan": <FileText size={16} />,
  "Pengajuan Unit": <FileText size={16} />,
  "Parameter": <BarChart3 size={16} />,
  "Jejak Audit": <History size={16} />,
}

export default function AppShell() {
  const { akun, logout } = useAuth()
  const [logoutOpen, setLogoutOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const periode = PERIODE_AKTIF_APP
  if (!akun) return null

  const initials = akun.username
    .split(".")
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() ?? "")
    .join("")

  function renderSidebar(tutup?: () => void) {
    return (
      <>
        {/* Logo */}
        <div className="flex items-center gap-3 px-5 py-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 dark:bg-card/10 p-1">
            <img
              src="/LOGO UNAND.svg"
              alt="Logo Universitas Andalas"
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <p className="text-sm font-bold leading-tight text-white">SIREMUN-P1</p>
            <p className="text-[10px] text-sidebar-foreground/60 leading-tight">Universitas Andalas</p>
          </div>
        </div>

        <div className="mx-4 border-t border-sidebar-border" />

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto px-3 py-4">
          <p className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-widest text-sidebar-foreground/40">
            {akun.peran === "pegawai" ? "Menu Utama" : `TUGAS UNIT (${labelPeran[akun.peran].toUpperCase()})`}
          </p>
          <ul className="space-y-0.5">
            {menuByRole[akun.peran].map((m) => (
              <li key={m.to}>
                <NavLink
                  to={m.to}
                  onClick={tutup}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-md px-3 py-2.5 text-sm transition-colors ${
                      isActive
                        ? "bg-sidebar-accent text-white font-medium"
                        : "text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-white"
                    }`
                  }
                >
                  <span className="opacity-80">
                    {menuIcon[m.label] ?? <LayoutGrid size={16} />}
                  </span>
                  {m.label}
                </NavLink>
              </li>
            ))}
          </ul>

          {/* Menu Portal Pegawai (Jika pengguna memiliki peran operasional unit) */}
          {akun.peran !== "pegawai" && (
            <>
              <p className="mb-2 mt-6 px-2 text-[10px] font-semibold uppercase tracking-widest text-sidebar-foreground/40">
                PORTAL MANDIRI PEGAWAI
              </p>
              <ul className="space-y-0.5">
                {menuByRole.pegawai.map((m) => (
                  <li key={m.to}>
                    <NavLink
                      to={m.to}
                      onClick={tutup}
                      className={({ isActive }) =>
                        `flex items-center gap-3 rounded-md px-3 py-2.5 text-sm transition-colors ${
                          isActive
                            ? "bg-sidebar-accent text-white font-medium"
                            : "text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-white"
                        }`
                      }
                    >
                      <span className="opacity-80">
                        {menuIcon[m.label] ?? <LayoutGrid size={16} />}
                      </span>
                      {m.label} Saya
                    </NavLink>
                  </li>
                ))}
              </ul>
            </>
          )}

          <p className="mb-2 mt-6 px-2 text-[10px] font-semibold uppercase tracking-widest text-sidebar-foreground/40">
            Akun
          </p>
          <button
            onClick={() => { tutup?.(); setLogoutOpen(true) }}
            className="flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent/50 hover:text-white"
          >
            <LogOut size={16} className="opacity-80" />
            Keluar
          </button>
        </nav>

        {/* Periode aktif */}
        <div className="border-t border-sidebar-border px-5 py-4">
          <p className="text-[10px] text-sidebar-foreground/40">Periode aktif</p>
          <p className="mt-0.5 text-sm font-semibold text-white">{periode}</p>
        </div>
      </>
    )
  }

  return (
    <div className="flex h-screen overflow-hidden">
      {/* ===== SIDEBAR (desktop ≥1024px) ===== */}
      <aside className="hidden w-60 flex-shrink-0 flex-col bg-sidebar text-sidebar-foreground lg:flex">
        {renderSidebar()}
      </aside>

      {/* ===== DRAWER (tablet & HP) ===== */}
      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" showCloseButton={false} className="w-[85vw] max-w-60 gap-0 border-0 bg-sidebar p-0 text-sidebar-foreground">
          <SheetTitle className="sr-only">Menu navigasi</SheetTitle>
          {renderSidebar(() => setMenuOpen(false))}
        </SheetContent>
      </Sheet>

      {/* ===== MAIN AREA ===== */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Header */}
        <header className="flex h-14 flex-shrink-0 items-center justify-between gap-2 border-b bg-card px-3 sm:gap-3 sm:px-6 lg:px-8">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Button variant="outline" size="icon" className="shrink-0 lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Buka menu navigasi">
              <Menu className="size-4" />
            </Button>
            <div className="min-w-0 truncate"><NavbarTimePhaseIndicator /></div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-4">
            <ThemeToggle />
            <button className="relative rounded-full p-1.5 hover:bg-muted">
              <Bell size={18} className="text-muted-foreground" />
              <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-primary" />
            </button>
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-white">
                {initials || "UN"}
              </div>
              <div className="hidden min-w-0 max-w-48 text-right md:block">
                <p className="truncate text-sm font-semibold leading-tight">
                  {akun.nama || akun.username.split("@")[0].split(".").map(
                    (s) => s.charAt(0).toUpperCase() + s.slice(1)
                  ).join(" ")}
                </p>
                <p className="truncate text-xs text-muted-foreground leading-tight">
                  {labelPeran[akun.peran]} {akun.unit_nama ? `• ${akun.unit_nama}` : ""}
                </p>
              </div>
            </div>
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 overflow-x-hidden overflow-y-auto bg-background px-4 py-4 sm:px-6 sm:py-6 lg:px-8">
          <Outlet />
        </main>
      </div>

      {/* Logout Dialog */}
      <Dialog open={logoutOpen} onOpenChange={setLogoutOpen}>
        <DialogContent className="text-center sm:max-w-sm">
          <DialogHeader className="items-center">
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
              <LogOut size={22} className="text-primary" />
            </div>
            <DialogTitle>Apakah Anda yakin ingin keluar?</DialogTitle>
            <DialogDescription>
              Anda perlu masuk kembali untuk mengakses SIREMUN-P1.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-2 flex-row justify-center gap-3 sm:justify-center">
            <Button variant="outline" onClick={() => setLogoutOpen(false)}>Batal</Button>
            <Button onClick={logout}>Keluar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
