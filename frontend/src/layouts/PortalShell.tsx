import { useState, useSyncExternalStore, type ReactNode } from "react"
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom"
import {
  ArrowRightLeft,
  Bell,
  ChevronDown,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  User,
  type LucideIcon,
} from "lucide-react"
import { useAuth } from "@/context/AuthContext"
import { labelPeran, prefixPeran } from "@/lib/peran"
import { getActiveGetCount, subscribeApiLoading } from "@/lib/api"
import { getPeriodeSekarang, labelPencairan } from "@/lib/periode"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { ThemeToggle } from "@/components/ThemeToggle"

export type NavItem = { to: string; label: string; icon: LucideIcon; grup?: string; group?: string }

type Props = {
  home: string
  nav: NavItem[]
  user: { nama: string; inisial: string; peran: string; unit?: string }
  secondaryNav?: { title: string; items: NavItem[] }
  headerLeft?: ReactNode
  notificationSlot?: ReactNode
  profileUrl?: string
  outletContext?: unknown
  lebar?: string
}

export default function PortalShell({
  home,
  nav,
  user,
  secondaryNav,
  headerLeft,
  notificationSlot,
  profileUrl,
  outletContext,
  lebar = "max-w-7xl",
}: Props) {
  const { akun, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const activeGetCount = useSyncExternalStore(subscribeApiLoading, getActiveGetCount, () => 0)
  const isFetching = activeGetCount > 0
  const canSwitchPortal = Boolean(akun && akun.peran !== "pegawai" && (akun.NIP || akun.pegawai_id || akun.peran !== "upt_remunerasi"))
  const isInPegawaiPortal = location.pathname.startsWith("/pegawai")
  const switchTargetUrl = isInPegawaiPortal && akun ? `${prefixPeran[akun.peran]}/dashboard` : "/pegawai/dashboard"
  const switchTargetLabel = isInPegawaiPortal && akun ? `Portal ${labelPeran[akun.peran]}` : "Portal Pegawai"
  const [konfirmasi, setKonfirmasi] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const toggleSidebar = () => setCollapsed((c) => !c)

  const kelompok = nav.reduce<{ judul: string; item: NavItem[] }[]>((acc, n) => {
    const judul = n.grup ?? n.group ?? "MENU UTAMA"
    const akhir = acc[acc.length - 1]
    if (akhir && akhir.judul === judul) akhir.item.push(n)
    else acc.push({ judul, item: [n] })
    return acc
  }, [])

  function renderNav(onClick?: () => void, isMobile = false) {
    const isCollapsed = isMobile ? false : collapsed
    return (
      <>
        {kelompok.map((g, i) => (
          <div key={g.judul}>
            {i > 0 && <div className="my-2 border-t border-border/50" />}
            <div className="space-y-0.5">
              {!isCollapsed && (
                <p className="mb-1 px-3 pt-1 text-[10px] font-semibold tracking-widest text-muted-foreground/60 uppercase select-none">
                  {g.judul}
                </p>
              )}
              {g.item.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={onClick}
                  title={isCollapsed ? label : undefined}
                  className={({ isActive }) =>
                    cn(
                      "relative flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                      isCollapsed && "justify-center",
                      isActive
                        ? "bg-primary/10 font-medium text-primary before:absolute before:-left-3 before:bottom-1 before:top-1 before:w-0.5 before:bg-primary"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    )
                  }
                >
                  <Icon className="size-4 shrink-0" />
                  {!isCollapsed && label}
                </NavLink>
              ))}
            </div>
          </div>
        ))}

        {secondaryNav && secondaryNav.items.length > 0 && (
          <div>
            <div className="my-2 border-t border-border/50" />
            <div className="space-y-0.5">
              {!isCollapsed && (
                <p className="mb-1 px-3 pt-1 text-[10px] font-semibold tracking-widest text-muted-foreground/60 uppercase select-none">
                  {secondaryNav.title}
                </p>
              )}
              {secondaryNav.items.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={onClick}
                  title={isCollapsed ? label : undefined}
                  className={({ isActive }) =>
                    cn(
                      "relative flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                      isCollapsed && "justify-center",
                      isActive
                        ? "bg-primary/10 font-medium text-primary before:absolute before:-left-3 before:bottom-1 before:top-1 before:w-0.5 before:bg-primary"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    )
                  }
                >
                  <Icon className="size-4 shrink-0" />
                  {!isCollapsed && label}
                </NavLink>
              ))}
            </div>
          </div>
        )}
      </>
    )
  }

  return (
    <div className="flex min-h-screen overflow-x-clip bg-muted/30">
      <aside
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 flex-col overflow-x-hidden border-r bg-card transition-[width] duration-200 ease-in-out lg:flex",
          collapsed ? "w-[72px]" : "w-[272px]"
        )}
      >
        <Link
          to={home}
          title={collapsed ? "SIREMUN-P1 — Universitas Andalas" : undefined}
          className={cn(
            "flex h-20 shrink-0 items-center border-b transition-all",
            collapsed ? "justify-center px-2" : "gap-3 px-5"
          )}
        >
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl text-primary-foreground shadow-sm">
            <img
              src="/LOGO UNAND.svg"
              alt="Logo Universitas Andalas"
              className="h-full w-full object-contain"
            />
          </div>
          {!collapsed && (
            <div className="min-w-0 leading-tight">
              <p className="truncate text-[15px] font-bold tracking-tight">SIREMUN-P1</p>
              <p className="mt-1 truncate text-[11px] text-muted-foreground">Universitas Andalas</p>
            </div>
          )}
        </Link>

        <nav className="flex-1 space-y-0 overflow-y-auto px-3 py-4">
          {renderNav()}

          <div>
            <div className="my-2 border-t border-border/50" />
            <div className="space-y-0.5">
              {!collapsed && (
                <p className="mb-1 px-3 pt-1 text-[10px] font-semibold tracking-widest text-muted-foreground/60 uppercase select-none">AKUN</p>
              )}
              <button
                onClick={() => setKonfirmasi(true)}
                title={collapsed ? "Keluar" : undefined}
                className={cn(
                  "flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-destructive transition-colors hover:bg-destructive/10",
                  collapsed && "justify-center"
                )}
              >
                <LogOut className="size-4 shrink-0" />
                {!collapsed && "Keluar"}
              </button>
            </div>
          </div>
        </nav>

        {!collapsed && (
          <div className="m-3 shrink-0 rounded-lg bg-primary/5 p-3">
            <p className="text-[11px] text-muted-foreground">Periode diolah (bulan absensi)</p>
            <p className="text-sm font-bold">{getPeriodeSekarang().label}</p>
            <p className="text-[11px] text-muted-foreground">Pencairan {labelPencairan(getPeriodeSekarang().kode)}</p>
          </div>
        )}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex h-16 items-center justify-between gap-2 border-b bg-card px-3 sm:gap-3 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
              <SheetTrigger asChild>
                <button
                  type="button"
                  className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-background p-1 shadow-xs transition-colors hover:bg-muted lg:hidden"
                  aria-label="Buka menu navigasi"
                  title="Buka menu navigasi"
                >
                  <img
                    src="/LOGO UNAND.svg"
                    alt="Logo Universitas Andalas"
                    className="h-full w-full object-contain"
                  />
                </button>
              </SheetTrigger>
              <SheetContent side="left" className="flex w-[85vw] max-w-72 flex-col p-0">
                <SheetHeader className="shrink-0 border-b px-5 py-4 text-left">
                  <SheetTitle className="flex items-center gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl shadow-sm">
                      <img
                        src="/LOGO UNAND.svg"
                        alt="Logo Universitas Andalas"
                        className="h-full w-full object-contain"
                      />
                    </span>
                    <span className="min-w-0 leading-tight">
                      <span className="block truncate text-[15px] font-bold tracking-tight">SIREMUN-P1</span>
                      <span className="mt-0.5 block truncate text-[11px] font-normal text-muted-foreground">Universitas Andalas</span>
                    </span>
                  </SheetTitle>
                </SheetHeader>
                <nav className="min-h-0 flex-1 space-y-0 overflow-y-auto px-3 py-4">
                  {renderNav(() => setMobileMenuOpen(false), true)}
                  <div>
                    <div className="my-2 border-t border-border/50" />
                    <div className="space-y-0.5">
                      <p className="mb-1 px-3 pt-1 text-[10px] font-semibold tracking-widest text-muted-foreground/60 uppercase select-none">AKUN</p>
                      <button
                        onClick={() => { setMobileMenuOpen(false); setKonfirmasi(true) }}
                        className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-destructive transition-colors hover:bg-destructive/10"
                      >
                        <LogOut className="size-4 shrink-0" />
                        Keluar
                      </button>
                    </div>
                  </div>
                </nav>
                <div className="m-3 shrink-0 rounded-lg bg-primary/5 p-3">
                  <p className="text-[11px] text-muted-foreground">Periode diolah (bulan absensi)</p>
                  <p className="text-sm font-bold">{getPeriodeSekarang().label}</p>
                  <p className="text-[11px] text-muted-foreground">Pencairan {labelPencairan(getPeriodeSekarang().kode)}</p>
                </div>
              </SheetContent>
            </Sheet>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={toggleSidebar}
              aria-label={collapsed ? "Buka sidebar" : "Tutup sidebar"}
              title={collapsed ? "Buka sidebar" : "Tutup sidebar"}
              className="hidden size-9 shrink-0 text-muted-foreground hover:bg-muted hover:text-foreground lg:inline-flex"
            >
              {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
            </Button>

            <div className="min-w-0 flex-1 truncate">{headerLeft}</div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
            {canSwitchPortal && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => navigate(switchTargetUrl)}
                className="hidden xl:inline-flex items-center gap-1.5 text-xs font-medium"
                title={`Beralih ke ${switchTargetLabel}`}
              >
                <ArrowRightLeft className="size-3.5 text-muted-foreground" />
                <span>{switchTargetLabel}</span>
              </Button>
            )}
            <ThemeToggle />
            {notificationSlot ?? (
              <Button variant="outline" size="icon" aria-label="Notifikasi">
                <Bell className="size-4" />
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="flex min-w-0 items-center gap-2 rounded-md px-1 py-1 outline-none hover:bg-muted">
                  <span className="flex size-8 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                    {user.inisial}
                  </span>
                  <span className="hidden min-w-0 max-w-44 text-left leading-tight md:block xl:max-w-60">
                    <span className="block truncate text-sm font-semibold">{user.nama}</span>
                    <span className="block truncate text-[11px] text-muted-foreground">
                      {user.peran}{user.unit ? ` • ${user.unit}` : ""}
                    </span>
                  </span>
                  <ChevronDown className="hidden size-4 text-muted-foreground sm:block" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {canSwitchPortal && (
                  <>
                    <DropdownMenuItem onSelect={() => navigate(switchTargetUrl)}>
                      <ArrowRightLeft /> Beralih ke {switchTargetLabel}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                  </>
                )}
                {profileUrl && (
                  <>
                    <DropdownMenuItem onSelect={() => navigate(profileUrl)}>
                      <User /> Profil &amp; Kata Sandi
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                  </>
                )}
                <DropdownMenuItem variant="destructive" onSelect={() => setKonfirmasi(true)}>
                  <LogOut /> Keluar
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {isFetching && (
          <div className="sticky top-16 z-20 h-0.5 w-full overflow-hidden bg-emerald-100 dark:bg-emerald-900/40">
            <div className="h-full w-full animate-pulse bg-emerald-600/80" />
          </div>
        )}

        <main className={cn("mx-auto w-full min-w-0 flex-1 px-4 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8", lebar)}>
          <Outlet context={outletContext} />
        </main>
      </div>

      <Dialog open={konfirmasi} onOpenChange={setKonfirmasi}>
        <DialogContent showCloseButton={false} className="sm:max-w-sm">
          <DialogHeader className="items-center text-center">
            <div className="mb-1 flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
              <LogOut className="size-5" />
            </div>
            <DialogTitle>Apakah Anda yakin ingin keluar?</DialogTitle>
            <DialogDescription>Anda perlu masuk kembali untuk mengakses SIREMUN-P1.</DialogDescription>
          </DialogHeader>
          <DialogFooter className="sm:justify-center">
            <Button variant="outline" onClick={() => setKonfirmasi(false)}>Batal</Button>
            <Button onClick={() => logout()}>Keluar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
