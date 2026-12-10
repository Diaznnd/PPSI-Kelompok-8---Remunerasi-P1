import { useState, useEffect, type FormEvent } from "react"
import { useNavigate, useLocation } from "react-router-dom"
import {
  BarChart3,
  Eye,
  EyeOff,
  FileText,
  Lock,
  Shield,
  User,
  Workflow,
  Zap,
  Loader2,
  Clock,
} from "lucide-react"
import { toast } from "sonner"
import { useAuth } from "@/context/AuthContext"
import { labelPeran, prefixPeran, type Peran } from "@/lib/peran"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ThemeToggle } from "@/components/ThemeToggle"

// Shortcut login untuk development (berdasarkan ResetDanSeedAwalSeeder.php)
// Password: password123 (sesuai line 102: $passwordHash = Hash::make('password123');)
const LOGIN_SHORTCUTS: Record<"fti" | "teknik" | "feb" | "fk" | "upt", { role: string; username: string; password: string; color: string }[]> = {
  fti: [
    { role: "Penanggung Jawab FTI", username: "pj.fti", password: "password123", color: "bg-purple-500" },
    { role: "Bendahara 1 FTI", username: "bendahara1.fti", password: "password123", color: "bg-blue-500" },
    { role: "Bendahara 2 FTI", username: "bendahara2.fti", password: "password123", color: "bg-blue-600" },
    { role: "Kepegawaian 1 FTI", username: "kepegawaian1.fti", password: "password123", color: "bg-green-500" },
    { role: "Kepegawaian 2 FTI", username: "kepegawaian2.fti", password: "password123", color: "bg-green-600" },
    { role: "Pegawai FTI", username: "1981062015011006", password: "password123", color: "bg-gray-500" },
  ],
  teknik: [
    { role: "Penanggung Jawab FT", username: "pj.ft", password: "password123", color: "bg-purple-500" },
    { role: "Bendahara 1 FT", username: "bendahara1.ft", password: "password123", color: "bg-blue-500" },
    { role: "Bendahara 2 FT", username: "bendahara2.ft", password: "password123", color: "bg-blue-600" },
    { role: "Kepegawaian 1 FT", username: "kepegawaian1.ft", password: "password123", color: "bg-green-500" },
    { role: "Kepegawaian 2 FT", username: "kepegawaian2.ft", password: "password123", color: "bg-green-600" },
    { role: "Pegawai FT", username: "1982062015011006", password: "password123", color: "bg-gray-500" },
  ],
  feb: [
    { role: "Penanggung Jawab FEB", username: "pj.feb", password: "password123", color: "bg-purple-500" },
    { role: "Bendahara 1 FEB", username: "bendahara1.feb", password: "password123", color: "bg-blue-500" },
    { role: "Bendahara 2 FEB", username: "bendahara2.feb", password: "password123", color: "bg-blue-600" },
    { role: "Kepegawaian 1 FEB", username: "kepegawaian1.feb", password: "password123", color: "bg-green-500" },
    { role: "Kepegawaian 2 FEB", username: "kepegawaian2.feb", password: "password123", color: "bg-green-600" },
    { role: "Pegawai FEB", username: "1983062015011006", password: "password123", color: "bg-gray-500" },
  ],
  fk: [
    { role: "Penanggung Jawab FK", username: "pj.fk", password: "password123", color: "bg-purple-500" },
    { role: "Bendahara 1 FK", username: "bendahara1.fk", password: "password123", color: "bg-blue-500" },
    { role: "Bendahara 2 FK", username: "bendahara2.fk", password: "password123", color: "bg-blue-600" },
    { role: "Kepegawaian 1 FK", username: "kepegawaian1.fk", password: "password123", color: "bg-green-500" },
    { role: "Kepegawaian 2 FK", username: "kepegawaian2.fk", password: "password123", color: "bg-green-600" },
    { role: "Pegawai FK", username: "1984062015011006", password: "password123", color: "bg-gray-500" },
  ],
  upt: [
    { role: "Verifikator", username: "verifikator", password: "password123", color: "bg-orange-500" },
    { role: "UPT Remunerasi", username: "upt", password: "password123", color: "bg-red-500" },
  ],
}

const FITUR = [
  {
    icon: Shield,
    judul: "Otorisasi Berbasis Peran (RBAC)",
    desk: "6 tingkat peran dengan batasan wewenang dan permissions granular.",
  },
  {
    icon: BarChart3,
    judul: "Perhitungan transparan",
    desk: "Rincian remunerasi tercatat secara akurat dan akuntabel.",
  },
  {
    icon: Workflow,
    judul: "Alur verifikasi terdokumentasi",
    desk: "Setiap tahapan pengajuan diproses sesuai wewenang peran terkait.",
  },
  {
    icon: FileText,
    judul: "Slip P1 dapat diakses mandiri",
    desk: "Dokumen tersedia aman untuk setiap periode remunerasi.",
  },
]

export default function LoginPage() {
  const { akun, login, loading } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [lihat, setLihat] = useState(false)
  const [kirim, setKirim] = useState(false)
  const [peranTerpilih, setPeranTerpilih] = useState<Peran | null>(null)
  const [shortcutUnit, setShortcutUnit] = useState<"fti" | "teknik" | "feb" | "fk" | "upt">("fti")

  // Redirect otomatis jika sudah memiliki sesi login aktif
  useEffect(() => {
    if (!loading && akun) {
      const from = (location.state as any)?.from?.pathname
      const prefix = prefixPeran[akun.peran]
      const target = from || (prefix ? `${prefix}/dashboard` : "/error-peran")
      navigate(target, { replace: true })
    }
  }, [akun, loading, navigate, location])

  async function handleLogin(u: string, p: string) {
    setKirim(true)
    try {
      const userAkun = await login(u, p)
      const from = (location.state as any)?.from?.pathname
      const prefix = prefixPeran[userAkun.peran]
      const target = from || (prefix ? `${prefix}/dashboard` : "/error-peran")

      toast.success("Berhasil masuk!", {
        description: `Selamat datang, ${userAkun.username} (${labelPeran[userAkun.peran] ?? userAkun.peran}). Mengarahkan ke dashboard...`,
      })

      navigate(target, { replace: true })
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message ??
        "Gagal masuk. Periksa kembali username/email dan kata sandi Anda."
      )
    } finally {
      setKirim(false)
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!username.trim() || !password) return
    await handleLogin(username, password)
  }


  return (
    <div className="relative grid min-h-screen bg-white dark:bg-card lg:grid-cols-2">
      <div className="absolute right-4 top-4 z-20">
        <ThemeToggle />
      </div>
      {/* Panel kiri: Latar putih lembut dengan grid tipis */}
      <div
        className="relative hidden flex-col justify-between overflow-hidden border-r border-border/70 bg-[#fafcfb] dark:bg-background p-10 xl:p-14 lg:flex"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(15, 23, 42, 0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(15, 23, 42, 0.035) 1px, transparent 1px)",
          backgroundSize: "36px 36px",
        }}
      >
        {/* Aksen lingkaran tipis di sudut kanan bawah */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-36 -right-36 size-[420px] rounded-full border-[28px] border-primary/[0.04]"
        />

        {/* Brand */}
        <div className="relative z-10 flex items-center gap-3">
          <img
            src="/LOGO UNAND.svg"
            alt="Logo Universitas Andalas"
            className="size-9 object-contain"
          />
          <div className="leading-tight">
            <p className="text-sm font-semibold tracking-tight text-foreground">SIREMUN-P1</p>
            <p className="text-[11px] text-muted-foreground">Universitas Andalas</p>
          </div>
        </div>

        {/* Konten Utama */}
        <div className="relative z-10 my-auto max-w-md space-y-7 py-8">
          <div className="space-y-3.5">
            <span className="inline-flex items-center rounded-full border border-primary/15 bg-primary/[0.06] px-3 py-1 text-xs font-medium text-primary">
              Sistem Informasi Institusi
            </span>
            <h1 className="text-4xl font-semibold tracking-tight text-primary xl:text-[44px] xl:leading-[1.12]">
              SIREMUN-P1
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground xl:text-[15px]">
              Sistem Informasi Remunerasi Insentif Kerja Berdasarkan Jabatan P1 Universitas Andalas.
            </p>
          </div>

          <ul className="space-y-4 pt-1">
            {FITUR.map(({ icon: Icon, judul, desk }) => (
              <li key={judul} className="flex items-start gap-3.5">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border/80 bg-white dark:bg-card text-primary shadow-2xs">
                  <Icon className="size-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground">{judul}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{desk}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* Footer */}
        <div className="relative z-10 flex items-center justify-between text-xs text-muted-foreground">
          <p>© 2026 Universitas Andalas</p>
        </div>
      </div>

      {/* Panel kanan: Form Login */}
      <div className="flex flex-col justify-center bg-white dark:bg-card px-6 py-10 sm:px-10 lg:px-14">
        <div className="mx-auto w-full max-w-[380px] space-y-6">
          {/* Header brand khusus tampilan mobile/tablet */}
          <div className="flex items-center justify-center gap-3 lg:hidden">
            <img
              src="/LOGO UNAND.svg"
              alt="Logo Universitas Andalas"
              className="size-9 object-contain"
            />
            <div className="leading-tight">
              <p className="text-sm font-semibold text-foreground">SIREMUN-P1</p>
              <p className="text-[11px] text-muted-foreground">Universitas Andalas</p>
            </div>
          </div>

          <div className="space-y-2 text-center">
            <div className="mx-auto mb-3 flex size-30 items-center justify-center rounded-xl text-primary">
              <img src="/LOGO UNAND.svg" alt="Logo Universitas Andalas" className="size-30 object-contain"/>
            </div>
            <h2 className="text-2xl font-semibold tracking-tight text-foreground">
              Masuk ke SIREMUN-P1
            </h2>
            <p className="text-sm text-muted-foreground">
              Gunakan akun institusi Anda untuk melanjutkan.
            </p>
          </div>

          {new URLSearchParams(location.search).get("sesi") === "berakhir" && (
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
              <Clock className="mt-0.5 size-4 shrink-0" />
              <span>Sesi Anda telah berakhir karena tidak ada aktivitas. Silakan masuk kembali.</span>
            </div>
          )}

          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="username" className="text-xs font-medium text-foreground">
                Username / NIP / Email Institusi
              </Label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="username"
                  className="h-10 bg-white dark:bg-card pl-9 text-sm"
                  placeholder="nama@unand.ac.id atau username"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value)
                    setPeranTerpilih(null)
                  }}
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="password" className="text-xs font-medium text-foreground">
                  Kata Sandi
                </Label>
                {peranTerpilih && (
                  <span className="text-[11px] text-muted-foreground">
                    Peran aktif:{" "}
                    <strong className="text-primary">{labelPeran[peranTerpilih]}</strong>
                  </span>
                )}
              </div>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="password"
                  type={lihat ? "text" : "password"}
                  className="h-10 bg-white dark:bg-card px-9 text-sm"
                  placeholder="Masukkan kata sandi"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  onClick={() => setLihat((v) => !v)}
                  aria-label={lihat ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
                >
                  {lihat ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>

            <Button type="submit" className="h-10 w-full font-medium" disabled={kirim}>
              {kirim ? (
                <span className="flex items-center justify-center gap-2">
                  <Loader2 className="size-4 animate-spin" /> Memproses...
                </span>
              ) : (
                "Masuk"
              )}
            </Button>
          </form>

          {/* Development Shortcuts */}
          {import.meta.env.DEV && (
            <div className="space-y-2.5 rounded-xl border border-dashed border-border bg-muted/25 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <Zap className="size-3.5 text-primary" />
                  Akun Demo (Dev)
                </div>
                <div className="inline-flex rounded-md border bg-white dark:bg-card p-0.5 text-[10px] font-medium">
                  <button
                    type="button"
                    onClick={() => setShortcutUnit("fti")}
                    className={`rounded px-2 py-0.5 transition-colors ${shortcutUnit === "fti" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    FTI
                  </button>
                  <button
                    type="button"
                    onClick={() => setShortcutUnit("teknik")}
                    className={`rounded px-2 py-0.5 transition-colors ${shortcutUnit === "teknik" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    Teknik
                  </button>
                  <button
                    type="button"
                    onClick={() => setShortcutUnit("feb")}
                    className={`rounded px-2 py-0.5 transition-colors ${shortcutUnit === "feb" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    FEB
                  </button>
                  <button
                    type="button"
                    onClick={() => setShortcutUnit("fk")}
                    className={`rounded px-2 py-0.5 transition-colors ${shortcutUnit === "fk" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    FK
                  </button>
                  <button
                    type="button"
                    onClick={() => setShortcutUnit("upt")}
                    className={`rounded px-2 py-0.5 transition-colors ${shortcutUnit === "upt" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    UPT
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {LOGIN_SHORTCUTS[shortcutUnit].map((shortcut) => (
                  <Button
                    key={shortcut.username}
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-auto flex-col items-start gap-0.5 bg-white dark:bg-card px-2.5 py-1.5 text-left hover:border-primary/40"
                    onClick={() => handleLogin(shortcut.username, shortcut.password)}
                    disabled={kirim}
                  >
                    <span className="text-[11px] font-medium text-foreground">
                      {shortcut.role}
                    </span>
                    <span className="w-full truncate font-mono text-[10px] text-muted-foreground">
                      {shortcut.username}
                    </span>
                  </Button>
                ))}
              </div>
              <p className="text-[10px] text-muted-foreground">
                Password: <code className="rounded bg-muted px-1 py-0.5 font-mono">password123</code>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
