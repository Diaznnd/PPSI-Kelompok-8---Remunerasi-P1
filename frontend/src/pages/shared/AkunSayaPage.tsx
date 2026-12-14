import { useEffect, useState } from "react"
import { isAxiosError } from "axios"
import {
  Building,
  CheckCircle2,
  Clock,
  CreditCard,
  KeyRound,
  Loader2,
  Mail,
  Shield,
  User,
} from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useAuth } from "@/context/AuthContext"
import { api } from "@/lib/api"

interface PasswordErrors {
  oldPass?: string
  newPass?: string
  confirmPass?: string
}

const FIELD_SERVER: Record<string, keyof PasswordErrors> = {
  current_password: "oldPass",
  new_password: "newPass",
  new_password_confirmation: "confirmPass",
}

function formatWaktuLogin(iso?: string | null): string {
  if (!iso) return "-"
  const waktu = new Date(iso)
  if (Number.isNaN(waktu.getTime())) return "-"
  const tanggal = waktu.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })
  const jam = waktu.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })
  return `${tanggal}, ${jam}`
}

export default function AkunSayaPage() {
  const { akun: user } = useAuth()
  const profilSaya = {
    nama: user?.nama || user?.username || "Pegawai",
    inisial: (user?.nama || user?.username || "P").substring(0, 2).toUpperCase(),
    nip: user?.NIP || "-",
    unit: user?.unit_nama || "-",
    email: user?.email || "-",
    peranSistem: user?.peran || "-",
  }
  const [oldPass, setOldPass] = useState("")
  const [newPass, setNewPass] = useState("")
  const [confirmPass, setConfirmPass] = useState("")
  const [errors, setErrors] = useState<PasswordErrors>({})
  const [saving, setSaving] = useState(false)
  const [terhubungPegawai, setTerhubungPegawai] = useState(false)
  const [npwp, setNpwp] = useState("")
  const [noRekening, setNoRekening] = useState("")
  const [loadingBank, setLoadingBank] = useState(false)
  const [savingBank, setSavingBank] = useState(false)

  useEffect(() => {
    if (!user?.NIP) return
    setLoadingBank(true)
    api
      .get("/profil-saya")
      .then((res) => {
        setTerhubungPegawai(Boolean(res.data?.terhubung_pegawai))
        setNpwp(res.data?.npwp ?? "")
        setNoRekening(res.data?.no_rekening ?? "")
      })
      .catch(() => {})
      .finally(() => setLoadingBank(false))
  }, [user?.NIP])

  const handleSimpanDataBank = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingBank(true)
    try {
      const res = await api.put("/profil-saya", {
        npwp: npwp.trim(),
        no_rekening: noRekening.trim(),
      })
      setNpwp(res.data?.npwp ?? "")
      setNoRekening(res.data?.no_rekening ?? "")
      toast.success(res.data?.message || "Data NPWP dan nomor rekening berhasil diperbarui.")
    } catch (error) {
      const data = isAxiosError(error) ? error.response?.data : undefined
      toast.error(data?.message || "Gagal menyimpan data NPWP dan nomor rekening.")
    } finally {
      setSavingBank(false)
    }
  }

  const hasMinLength = newPass.length >= 8
  const hasUppercase = /[A-Z]/.test(newPass)
  const hasNumber = /[0-9]/.test(newPass)

  const handleUbahPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    const nextErrors: PasswordErrors = {}

    if (!oldPass) {
      nextErrors.oldPass = "Kata sandi lama wajib diisi."
    }
    if (!newPass) {
      nextErrors.newPass = "Kata sandi baru wajib diisi."
    } else if (!hasMinLength || !hasUppercase || !hasNumber) {
      nextErrors.newPass =
        "Kata sandi baru minimal 8 karakter serta mengandung huruf kapital dan angka."
    }
    if (!confirmPass) {
      nextErrors.confirmPass = "Konfirmasi kata sandi wajib diisi."
    } else if (newPass !== confirmPass) {
      nextErrors.confirmPass = "Konfirmasi kata sandi baru tidak cocok."
    }

    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setSaving(true)
    try {
      await api.put("/update-password", {
        current_password: oldPass,
        new_password: newPass,
        new_password_confirmation: confirmPass,
      })
      setOldPass("")
      setNewPass("")
      setConfirmPass("")
      toast.success("Kata sandi berhasil diperbarui.")
    } catch (error) {
      const data = isAxiosError(error) ? error.response?.data : undefined
      const serverErrors: PasswordErrors = {}
      Object.entries((data?.errors ?? {}) as Record<string, string[]>).forEach(([field, pesan]) => {
        const target = FIELD_SERVER[field]
        if (target && pesan?.[0]) serverErrors[target] = pesan[0]
      })
      setErrors(serverErrors)
      toast.error(data?.message || "Gagal memperbarui kata sandi.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Profil &amp; Kata Sandi</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Informasi akun hanya-baca, pengaturan kata sandi, dan ringkasan sesi login.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="rounded-xl">
          <CardContent className="space-y-5 p-6">
            <div className="flex items-center gap-4 border-b pb-4">
              <div className="flex size-14 shrink-0 items-center justify-center rounded-full bg-primary text-lg font-bold text-primary-foreground">
                {profilSaya.inisial}
              </div>
              <div>
                <h2 className="text-lg font-bold text-foreground">{profilSaya.nama}</h2>
                <p className="text-sm text-muted-foreground">{profilSaya.peranSistem}</p>
              </div>
            </div>

            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <User className="size-4" /> Nama Lengkap
                </span>
                <span className="font-semibold text-foreground">{profilSaya.nama}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Shield className="size-4" /> NIP
                </span>
                <span className="font-mono font-semibold text-foreground">{profilSaya.nip}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Building className="size-4" /> Unit Kerja
                </span>
                <span className="font-medium text-foreground">{profilSaya.unit}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Mail className="size-4" /> Email Institusi
                </span>
                <span className="font-medium text-foreground">{profilSaya.email}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Peran Sistem</span>
                <Badge variant="outline" className="border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">
                  {profilSaya.peranSistem}
                </Badge>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl">
          <CardContent className="space-y-4 p-6">
            <div className="flex items-center gap-2 border-b pb-3">
              <KeyRound className="size-5 text-primary" />
              <h2 className="text-base font-bold text-foreground">Ubah Kata Sandi</h2>
            </div>

            <form onSubmit={handleUbahPassword} className="space-y-4">
              <div className="space-y-1">
                <Label htmlFor="sandi-lama" className="text-xs">Kata Sandi Lama</Label>
                <Input
                  id="sandi-lama"
                  type="password"
                  autoComplete="current-password"
                  value={oldPass}
                  onChange={(e) => {
                    setOldPass(e.target.value)
                    setErrors((prev) => ({ ...prev, oldPass: undefined }))
                  }}
                  placeholder="Masukkan kata sandi saat ini"
                  aria-invalid={Boolean(errors.oldPass)}
                  disabled={saving}
                />
                {errors.oldPass && <p className="text-xs text-rose-600 dark:text-rose-400">{errors.oldPass}</p>}
              </div>

              <div className="space-y-1">
                <Label htmlFor="sandi-baru" className="text-xs">Kata Sandi Baru</Label>
                <Input
                  id="sandi-baru"
                  type="password"
                  autoComplete="new-password"
                  value={newPass}
                  onChange={(e) => {
                    setNewPass(e.target.value)
                    setErrors((prev) => ({ ...prev, newPass: undefined }))
                  }}
                  placeholder="Minimal 8 karakter (huruf kapital & angka)"
                  aria-invalid={Boolean(errors.newPass)}
                  disabled={saving}
                />
                {errors.newPass && <p className="text-xs text-rose-600 dark:text-rose-400">{errors.newPass}</p>}
                <div className="grid grid-cols-1 gap-1 pt-1 sm:grid-cols-3 sm:gap-2 text-[11px]">
                  <span className={hasMinLength ? "text-emerald-700 dark:text-emerald-300 font-medium" : "text-muted-foreground"}>
                    {hasMinLength ? "✓" : "•"} Min. 8 karakter
                  </span>
                  <span className={hasUppercase ? "text-emerald-700 dark:text-emerald-300 font-medium" : "text-muted-foreground"}>
                    {hasUppercase ? "✓" : "•"} Huruf kapital
                  </span>
                  <span className={hasNumber ? "text-emerald-700 dark:text-emerald-300 font-medium" : "text-muted-foreground"}>
                    {hasNumber ? "✓" : "•"} Angka
                  </span>
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="sandi-konfirmasi" className="text-xs">Konfirmasi Kata Sandi Baru</Label>
                <Input
                  id="sandi-konfirmasi"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPass}
                  onChange={(e) => {
                    setConfirmPass(e.target.value)
                    setErrors((prev) => ({ ...prev, confirmPass: undefined }))
                  }}
                  placeholder="Ulangi kata sandi baru"
                  aria-invalid={Boolean(errors.confirmPass)}
                  disabled={saving}
                />
                {errors.confirmPass && <p className="text-xs text-rose-600 dark:text-rose-400">{errors.confirmPass}</p>}
              </div>

              <Button type="submit" className="w-full" disabled={saving}>
                {saving && <Loader2 className="mr-2 size-4 animate-spin" />}
                {saving ? "Menyimpan..." : "Simpan Kata Sandi Baru"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {terhubungPegawai && (
        <Card className="rounded-xl">
          <CardContent className="space-y-4 p-6">
            <div className="flex items-center gap-2 border-b pb-3">
              <CreditCard className="size-5 text-primary" />
              <div>
                <h2 className="text-base font-bold text-foreground">Data NPWP &amp; Rekening Pencairan</h2>
                <p className="text-xs text-muted-foreground">
                  Opsional. Jika diisi (oleh Anda atau Kepegawaian), data akan tampil pada dokumen Amprah dan Slip P1.
                </p>
              </div>
            </div>

            {loadingBank ? (
              <div className="flex items-center gap-2 py-4 text-xs text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Memuat data pajak &amp; rekening...
              </div>
            ) : (
              <form onSubmit={handleSimpanDataBank} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="profil-npwp" className="text-xs">NPWP (Opsional)</Label>
                  <Input
                    id="profil-npwp"
                    value={npwp}
                    onChange={(e) => setNpwp(e.target.value)}
                    placeholder="Contoh: 09.876.543.2-201.000"
                    disabled={savingBank}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="profil-rekening" className="text-xs">Nomor Rekening (Opsional)</Label>
                  <Input
                    id="profil-rekening"
                    value={noRekening}
                    onChange={(e) => setNoRekening(e.target.value)}
                    placeholder="Contoh: BNI 1234567890"
                    disabled={savingBank}
                  />
                </div>
                <div className="sm:col-span-2 flex justify-end">
                  <Button type="submit" disabled={savingBank}>
                    {savingBank && <Loader2 className="mr-2 size-4 animate-spin" />}
                    {savingBank ? "Menyimpan..." : "Simpan NPWP & Rekening"}
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      )}

      <Card className="rounded-xl">
        <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5 text-sm">
          <div className="flex items-center gap-3">
            <Clock className="size-5 shrink-0 text-primary" />
            <div>
              <p className="font-semibold text-foreground">Keamanan Sesi Aktif</p>
              <p className="text-xs text-muted-foreground">
                Sesi berakhir otomatis setelah {user?.sesi_tanpa_aktivitas_menit ?? 30} menit tanpa aktivitas (peringatan muncul 2 menit sebelumnya), saat Anda keluar (logout), atau saat tab browser ini ditutup.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
            <span>Login sesi ini: {formatWaktuLogin(user?.login_at)}</span>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
