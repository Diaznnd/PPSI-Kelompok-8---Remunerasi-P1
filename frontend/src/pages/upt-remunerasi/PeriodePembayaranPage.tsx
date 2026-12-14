import { useState, useMemo, useEffect } from "react"
import {
  Plus,
  Lock,
  Unlock,
  ChevronRight,
  Search,
  CheckCircle2,
  Loader2,
} from "lucide-react"
import {
  PageHeader,
  StatusBadge,
  Button,
  Input,
  ConfirmDialog,
  FormDialog,
  WarningBanner,
} from "./components"
import { uptRemunerasiService } from "@/services/uptRemunerasiService"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Label } from "@/components/ui/label"
import { toast } from "sonner"

type PeriodeStatus = "aktif" | "tutup" | "draft" | "terbuka" | "terkunci"

type TahapanItem = {
  nama: string
  jadwalDefault?: string
  tanggalMulai: string
  tanggalSelesai: string
  status: "berjalan" | "menunggu" | "selesai" | string
  penanggungJawab: string
}

type UnitStatusItem = {
  unit: string
  statusPengajuan: string
  amprahTersedia: boolean
  nominalBruto: number
}

type PeriodeDetailItem = {
  id: string
  kode: string
  nama: string
  bulan: number
  tahun: number
  status: PeriodeStatus
  totalPengajuan: number
  totalPegawai: number
  totalNominal: number
  hariKalender: number
  hariKerja: number
  unitSelesai: number
  unitTotal: number
  tahapan: TahapanItem[]
  unitStatusList: UnitStatusItem[]
}

const NAMA_BULAN = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
]

const rupiah = (n: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(n)

export default function PeriodePembayaranPage() {
  const [periodeList, setPeriodeList] = useState<PeriodeDetailItem[]>([])
  const [selectedPeriode, setSelectedPeriode] = useState<PeriodeDetailItem | null>(null)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")

  const [openNewPeriodDialog, setOpenNewPeriodDialog] = useState(false)
  const [newBulan, setNewBulan] = useState<number>(new Date().getMonth() + 1)
  const [newTahun, setNewTahun] = useState<number>(new Date().getFullYear())

  const [lockDialogOpen, setLockDialogOpen] = useState(false)
  const [submittingLock, setSubmittingLock] = useState(false)
  const [creatingPeriod, setCreatingPeriod] = useState(false)
  const [savingTahapan, setSavingTahapan] = useState(false)
  const [editingTahapanIndex, setEditingTahapanIndex] = useState<number | null>(null)
  const [editTglMulai, setEditTglMulai] = useState("")
  const [editTglSelesai, setEditTglSelesai] = useState("")
  const [jadwalDefault, setJadwalDefault] = useState({
    absensi_mulai: 1,
    absensi_selesai: 5,
    perhitungan_mulai: 6,
    perhitungan_selesai: 8,
    pengesahan_mulai: 9,
    pengesahan_selesai: 13,
  })

  const tahunOptions = useMemo(() => {
    const base = new Date().getFullYear()
    return Array.from({ length: 7 }, (_, i) => base - 1 + i)
  }, [])

  const Toast = toast

  useEffect(() => {
    loadPeriodeList()
  }, [])

  const loadPeriodeList = async (keepSelectedKode?: string) => {
    setLoading(true)
    try {
      const res = await uptRemunerasiService.getPeriodeList()
      if (res?.jadwal_default) {
        setJadwalDefault(res.jadwal_default)
      }
      const periods: PeriodeDetailItem[] = Array.isArray(res?.data) ? res.data : []

      setPeriodeList(periods)
      const target =
        (keepSelectedKode ? periods.find((p) => p.kode === keepSelectedKode) : null) ??
        periods.find((p) => p.status === "terbuka") ??
        periods[0] ??
        null
      setSelectedPeriode(target)
    } catch (error) {
      console.error("Error loading periode:", error)
      toast.error("Gagal memuat daftar periode")
    } finally {
      setLoading(false)
    }
  }

  const filteredPeriods = useMemo(() => {
    return periodeList.filter((p) => p.nama.toLowerCase().includes(search.toLowerCase()))
  }, [periodeList, search])

  const unitBelumSelesai = useMemo(() => {
    return selectedPeriode?.unitStatusList ? selectedPeriode.unitStatusList.filter((u) => !u.amprahTersedia) : []
  }, [selectedPeriode])

  const canLockPeriod = unitBelumSelesai.length === 0 && (selectedPeriode?.unitStatusList?.length ?? 0) > 0

  const handleCreatePeriod = async () => {
    const namaBulan = NAMA_BULAN[newBulan - 1]
    const namaPeriode = `${namaBulan} ${newTahun}`

    setCreatingPeriod(true)
    try {
      const res = await uptRemunerasiService.bukaPeriodeBaru(newBulan, newTahun)
      const created: PeriodeDetailItem | undefined = res?.data
      setOpenNewPeriodDialog(false)
      Toast.success(res?.message || `Periode ${namaPeriode} berhasil dibuka!`)
      await loadPeriodeList(created?.kode)
    } catch (error: any) {
      const msg = error?.response?.data?.message || `Gagal membuka periode ${namaPeriode}.`
      Toast.error(msg)
    } finally {
      setCreatingPeriod(false)
    }
  }

  const handleConfirmLock = async () => {
    if (!selectedPeriode) return
    setSubmittingLock(true)
    try {
      const res = await uptRemunerasiService.kunciPeriode(selectedPeriode.kode, "kunci")
      setPeriodeList((prev) =>
        prev.map((p) => (p.kode === selectedPeriode.kode ? { ...p, status: "terkunci" as PeriodeStatus } : p))
      )
      setSelectedPeriode((prev) => (prev ? { ...prev, status: "terkunci" } : null))
      setLockDialogOpen(false)
      Toast.success(res?.message || `Periode ${selectedPeriode.nama} berhasil dikunci menjadi Hanya-Baca.`)
    } catch (error: any) {
      Toast.error(error?.response?.data?.message || `Gagal mengunci periode ${selectedPeriode.nama}.`)
    } finally {
      setSubmittingLock(false)
    }
  }

  const handleUnlockPeriod = async () => {
    if (!selectedPeriode) return
    setSubmittingLock(true)
    try {
      const res = await uptRemunerasiService.kunciPeriode(selectedPeriode.kode, "buka")
      setPeriodeList((prev) =>
        prev.map((p) => (p.kode === selectedPeriode.kode ? { ...p, status: "terbuka" as PeriodeStatus } : p))
      )
      setSelectedPeriode((prev) => (prev ? { ...prev, status: "terbuka" } : null))
      Toast.success(res?.message || `Kunci periode ${selectedPeriode.nama} dibuka kembali.`)
    } catch (error: any) {
      Toast.error(error?.response?.data?.message || `Gagal membuka kunci periode ${selectedPeriode.nama}.`)
    } finally {
      setSubmittingLock(false)
    }
  }

  const handleSaveTahapanDate = async (index: number) => {
    if (!selectedPeriode) return
    if (!editTglMulai || !editTglSelesai) {
      Toast.error("Tanggal mulai dan tanggal selesai wajib diisi.")
      return
    }
    if (editTglSelesai < editTglMulai) {
      Toast.error("Tanggal selesai tidak boleh lebih awal dari tanggal mulai.")
      return
    }

    const updatedTahapan = [...selectedPeriode.tahapan]
    updatedTahapan[index] = {
      ...updatedTahapan[index],
      tanggalMulai: editTglMulai,
      tanggalSelesai: editTglSelesai,
    }

    setSavingTahapan(true)
    try {
      const res = await uptRemunerasiService.updateJadwalPeriode(selectedPeriode.kode, updatedTahapan)
      const savedTahapan: TahapanItem[] = Array.isArray(res?.data) ? res.data : updatedTahapan
      const updated = { ...selectedPeriode, tahapan: savedTahapan }
      setSelectedPeriode(updated)
      setPeriodeList((prev) => prev.map((p) => (p.kode === updated.kode ? updated : p)))
      setEditingTahapanIndex(null)
      Toast.success(res?.message || "Jadwal tahapan berhasil disimpan.")
    } catch (error: any) {
      const msg =
        error?.response?.data?.errors?.["tahapan.0.tanggalSelesai"]?.[0] ||
        error?.response?.data?.message ||
        "Gagal menyimpan jadwal tahapan."
      Toast.error(msg)
    } finally {
      setSavingTahapan(false)
    }
  }

  if (loading || !selectedPeriode) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Periode & Jadwal Siklus Remunerasi"
        subtitle="Kelola pembukaan periode bulanan, batas waktu tahapan siklus (Tabel 5.1), dan penguncian data remunerasi."
        actions={
          <Button onClick={() => setOpenNewPeriodDialog(true)} className="gap-2">
            <Plus className="size-4" /> Buka Periode Baru
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-xl border bg-card p-4 shadow-none lg:col-span-1 space-y-4">
          <div className="flex items-center justify-between border-b pb-2">
            <h3 className="font-bold text-sm">Daftar Periode</h3>
            <span className="text-xs text-muted-foreground">{periodeList.length} Periode</span>
          </div>

          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter periode..."
              className="pl-8 text-xs h-8"
            />
          </div>

          <div className="space-y-2">
            {filteredPeriods.map((p) => {
              const isSelected = p.kode === selectedPeriode?.kode
              return (
                <div
                  key={p.kode}
                  onClick={() => setSelectedPeriode(p)}
                  className={`flex cursor-pointer items-center justify-between rounded-lg border p-3 transition-colors ${
                    isSelected
                      ? "border-primary bg-primary/5 text-primary"
                      : "hover:bg-muted/50 text-foreground"
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-sm">{p.nama}</p>
                      <StatusBadge status={p.status} />
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Progres: {p.unitSelesai} / {p.unitTotal} Unit Selesai
                    </p>
                  </div>
                  <ChevronRight className={`size-4 ${isSelected ? "text-primary" : "text-muted-foreground"}`} />
                </div>
              )
            })}
          </div>
        </div>

        <div className="rounded-xl border bg-card p-6 shadow-none lg:col-span-2 space-y-6">
          <div className="flex flex-col justify-between gap-3 border-b pb-4 sm:flex-row sm:items-center">
            <div>
              <div className="flex items-center gap-3">
                <h3 className="text-xl font-bold">{selectedPeriode.nama}</h3>
                <StatusBadge status={selectedPeriode.status} />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {selectedPeriode.hariKalender} Hari Kalender • {selectedPeriode.hariKerja} Hari Kerja • {selectedPeriode.totalPengajuan} Pengajuan
              </p>
            </div>

            <div>
              {selectedPeriode.status === "terbuka" && (
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5 text-xs border-amber-300 dark:border-amber-700/70 text-amber-800 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                  onClick={() => setLockDialogOpen(true)}
                >
                  <Lock className="size-3.5" /> Kunci Periode
                </Button>
              )}
              {selectedPeriode.status === "terkunci" && (
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5 text-xs text-primary"
                  disabled={submittingLock}
                  onClick={handleUnlockPeriod}
                >
                  <Unlock className="size-3.5" /> {submittingLock ? "Membuka..." : "Buka Kunci"}
                </Button>
              )}
            </div>
          </div>

          {selectedPeriode.status === "terkunci" && (
            <WarningBanner variant="info" title="Periode Terkunci (Hanya-Baca)">
              Data perhitungan P1 dan amprah pada periode ini telah dikunci permanen. Seluruh unit
              dan bendahara hanya dapat mengunduh dokumen tanpa dapat melakukan pengajuan susulan.
            </WarningBanner>
          )}

          <div className="space-y-3">
            <h4 className="font-semibold text-xs text-muted-foreground uppercase tracking-wide">
              Jadwal Tahapan Siklus Bulanan (Tabel 5.1)
            </h4>

            <div className="space-y-3">
              {selectedPeriode.tahapan.map((tahap, idx) => {
                const isEditing = editingTahapanIndex === idx

                return (
                  <div key={idx} className="rounded-lg border p-4 bg-muted/10 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="flex size-5 items-center justify-center rounded-full bg-primary/10 text-primary font-bold text-[10px]">
                          {idx + 1}
                        </span>
                        <span className="font-bold text-sm text-foreground">{tahap.nama}</span>
                      </div>
                      <span className="font-mono text-muted-foreground">Default: {tahap.jadwalDefault}</span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t text-muted-foreground">
                      <span>Penanggung Jawab: <strong className="text-foreground">{tahap.penanggungJawab}</strong></span>

                      {isEditing ? (
                        <div className="flex items-center gap-2">
                          <Input
                            type="date"
                            value={editTglMulai}
                            onChange={(e) => setEditTglMulai(e.target.value)}
                            className="h-7 w-32 text-xs"
                          />
                          <span>s.d.</span>
                          <Input
                            type="date"
                            value={editTglSelesai}
                            onChange={(e) => setEditTglSelesai(e.target.value)}
                            className="h-7 w-32 text-xs"
                          />
                          <Button
                            size="sm"
                            className="h-7 px-2 text-xs"
                            disabled={savingTahapan}
                            onClick={() => handleSaveTahapanDate(idx)}
                          >
                            {savingTahapan ? "Menyimpan..." : "Simpan"}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={() => setEditingTahapanIndex(null)}
                          >
                            Batal
                          </Button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-foreground">
                            {tahap.tanggalMulai} s.d. {tahap.tanggalSelesai}
                          </span>
                          {selectedPeriode.status !== "terkunci" && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-6 px-1.5 text-xs text-primary"
                              onClick={() => {
                                setEditingTahapanIndex(idx)
                                setEditTglMulai(tahap.tanggalMulai)
                                setEditTglSelesai(tahap.tanggalSelesai)
                              }}
                            >
                              Sesuaikan
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="space-y-3 pt-2">
            <h4 className="font-semibold text-xs text-muted-foreground uppercase tracking-wide">
              Status & Progres Unit Kerja ({selectedPeriode.unitStatusList.length} Unit)
            </h4>

            {selectedPeriode.unitStatusList.length === 0 ? (
              <p className="text-xs text-muted-foreground italic">Belum ada pengajuan unit pada periode ini.</p>
            ) : (
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full min-w-[32rem] text-xs">
                  <thead className="bg-muted/40 text-left text-muted-foreground border-b">
                    <tr>
                      <th className="px-3 py-2 font-medium">Unit Kerja</th>
                      <th className="px-3 py-2 font-medium">Status Pengajuan</th>
                      <th className="px-3 py-2 font-medium">Amprah</th>
                      <th className="px-3 py-2 font-medium text-right">Nominal P1 Bruto</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {selectedPeriode.unitStatusList.map((u, i) => (
                      <tr key={i} className="hover:bg-muted/30">
                        <td className="px-3 py-2 font-medium">{u.unit}</td>
                        <td className="px-3 py-2">
                          <StatusBadge status={u.statusPengajuan} />
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`font-semibold ${
                              u.amprahTersedia ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"
                            }`}
                          >
                            {u.amprahTersedia ? "Tersedia" : "Belum Siap"}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right font-bold text-foreground">
                          {u.nominalBruto > 0 ? rupiah(u.nominalBruto) : "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      <FormDialog
        open={openNewPeriodDialog}
        onOpenChange={setOpenNewPeriodDialog}
        title="Buka Periode Pembayaran Baru"
        description="Pilih bulan dan tahun remunerasi. Sistem otomatis mengisi jadwal default siklus Tabel 5.1."
        footer={
          <div className="flex w-full justify-end gap-2">
            <Button variant="outline" onClick={() => setOpenNewPeriodDialog(false)} disabled={creatingPeriod}>
              Batal
            </Button>
            <Button onClick={handleCreatePeriod} disabled={creatingPeriod}>
              {creatingPeriod ? "Membuka..." : "Buka Periode"}
            </Button>
          </div>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <Label className="text-xs">Bulan Remunerasi *</Label>
            <Select value={String(newBulan)} onValueChange={(val) => setNewBulan(Number(val))}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {NAMA_BULAN.map((bln, idx) => (
                  <SelectItem key={idx + 1} value={String(idx + 1)}>
                    {bln}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Tahun *</Label>
            <Select value={String(newTahun)} onValueChange={(val) => setNewTahun(Number(val))}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {tahunOptions.map((th) => (
                  <SelectItem key={th} value={String(th)}>
                    {th}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="rounded-lg border bg-muted/20 p-3 text-xs space-y-1">
          <p className="font-semibold text-foreground">Jadwal Siklus Default (Mengikuti Parameter Remunerasi):</p>
          <p className="text-muted-foreground">
            • Tahap 1 (Rekap Absensi &amp; Pengajuan Unit): Tanggal {jadwalDefault.absensi_mulai} - {jadwalDefault.absensi_selesai} bulan berikutnya
          </p>
          <p className="text-muted-foreground">
            • Tahap 2 (Verifikasi Pengajuan P1 Bruto): Tanggal {jadwalDefault.perhitungan_mulai} - {jadwalDefault.perhitungan_selesai} bulan berikutnya
          </p>
          <p className="text-muted-foreground">
            • Tahap 3 (Pengesahan Bruto &amp; Amprah): Tanggal {jadwalDefault.pengesahan_mulai} - {jadwalDefault.pengesahan_selesai} bulan berikutnya
          </p>
        </div>
      </FormDialog>

      <ConfirmDialog
        open={lockDialogOpen}
        onOpenChange={setLockDialogOpen}
        title={`Kunci Periode ${selectedPeriode?.nama || ""}?`}
        description="Periode yang dikunci akan menjadi Hanya-Baca. Tidak ada unit yang dapat melakukan perbaikan atau pengajuan ulang."
        danger
        confirmText="Ya, Kunci Periode"
        summary={
          <div className="space-y-2">
            <p className="font-semibold text-xs text-foreground">Daftar Periksa Kesiapan Penguncian:</p>
            {unitBelumSelesai.length > 0 ? (
              <WarningBanner variant="error" title="Unit Belum Selesai Ditemukan!">
                Terdapat <strong>{unitBelumSelesai.length} unit</strong> yang amprah pembayarannya belum tersedia:
                <ul className="mt-1 list-disc pl-4 text-xs">
                  {unitBelumSelesai.map((u, idx) => (
                    <li key={idx}>
                      {u.unit} (<StatusBadge status={u.statusPengajuan} />)
                    </li>
                  ))}
                </ul>
                <p className="mt-2 font-bold text-rose-700 dark:text-rose-300">
                  Tombol kunci dinonaktifkan sampai seluruh unit menyelesaikan amprah.
                </p>
              </WarningBanner>
            ) : (
              <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300 font-semibold bg-emerald-50 dark:bg-emerald-950/40 p-2 rounded">
                <CheckCircle2 className="size-4" />
                Seluruh {selectedPeriode.unitTotal} unit telah selesai dan amprah tersedia. Periode aman untuk dikunci.
              </div>
            )}
          </div>
        }
        loading={submittingLock}
        onConfirm={canLockPeriod ? handleConfirmLock : () => Toast.error("Tidak dapat mengunci: masih ada unit yang belum selesai.")}
      />
    </div>
  )
}
