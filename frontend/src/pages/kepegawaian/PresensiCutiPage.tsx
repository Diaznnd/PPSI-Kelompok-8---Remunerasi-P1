import { useEffect, useMemo, useState } from "react"
import { Link, useParams } from "react-router-dom"
import { AlertCircle, ArrowLeft, CalendarClock, CheckCircle2, Clock, Download, Info, Loader2, Lock, Plus, Printer, Search, Send, TriangleAlert, XCircle } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { AreaTeks, Bidang, Dropzone, TabBar } from "@/components/kepegawaian/ui"
import { PageHeading, Panel } from "@/components/pegawai/shared"
import { usePeriodeKepeg } from "@/layouts/KepegawaianShell"
import { hitungPresensi, statusHukuman, type BarisPresensi } from "@/types/kepegawaian"
import { persenStr } from "@/types/bendahara"
import { imporPresensi, koreksiPresensi } from "@/data/store-kepegawaian"
import { kepegawaianService } from "@/services/kepegawaianService"
import { buatDaftarPeriode, labelKeKodePeriode, labelPencairan } from "@/lib/periode"
import { STATUS_HARIAN, bulanDariKunci, jamSel, labelStatusHarian, parseStatusSel, tampilSel, tanggalDariKunci } from "@/lib/absensiHarian"
import { cn } from "@/lib/utils"
import { KalenderAbsensi } from "@/components/absensi/KalenderAbsensi"
import { GAYA_PENANDA, jenisPenandaBulan, penandaDariServer } from "@/components/absensi/kalender"
import { labelBulanAbsensi } from "@/lib/absensiHarian"
import { PilihanTampilan } from "@/components/PilihanTampilan"

const DAFTAR_PERIODE = buatDaftarPeriode(6)

type PeriodeOpsi = {
  kode: string
  label: string
  terkunci: boolean
  dibuka_upt?: boolean
  alasan_kunci?: string | null
  jadwal_input?: string
  bulan_pencairan?: string
}

const warnaStatus: Record<string, string> = {
  Valid: "border-emerald-200 dark:border-emerald-800/60 bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200",
  "Tidak Layak Bayar": "border-red-200 dark:border-red-800/60 bg-red-100 dark:bg-red-900/40 text-red-800 dark:text-red-200",
  "Hukuman Aktif": "border-amber-200 dark:border-amber-800/60 bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200",
}
const angka = (v: string) => Math.max(0, Math.floor(Number(v) || 0))

const TL_LABELS = [
  "TL.1 (0-60m)",
  "TL.2 (61-75m)",
  "TL.3 (76-90m)",
  "TL.4 (91-105m)",
  "TL.5 (106-120m)",
  "TL.6 (>120m)",
]
const PSW_LABELS = [
  "PSW.1 (0-60m)",
  "PSW.2 (61-75m)",
  "PSW.3 (76-90m)",
  "PSW.4 (91-105m)",
  "PSW.5 (106-120m)",
  "PSW.6 (>120m)",
]

function KoreksiDialog({ baris, periode, reportId, isBarisGagal, onClose, onSuccess }: { baris: any; periode?: string; reportId?: number; isBarisGagal?: boolean; onClose: () => void; onSuccess?: () => void }) {
  const isDosen = String(baris.jenis || "Dosen").toLowerCase() === "dosen"
  const [nip, setNip] = useState(String(baris.nip || ""))
  const [hk, setHk] = useState(String(baris.hariKerja ?? 22))
  const [hadir, setHadir] = useState(String(baris.hadir ?? 0))
  const [tidak, setTidak] = useState(String(baris.tidakHadir ?? 0))
  const [cuti, setCuti] = useState(String(baris.cuti ?? 0))
  const [cutiSakit, setCutiSakit] = useState(String(baris.cuti_sakit ?? 0))
  const [cutiB12, setCutiB12] = useState(String(baris.cuti_bersalin_1_2 ?? 0))
  const [cutiB3, setCutiB3] = useState(String(baris.cuti_bersalin_3 ?? 0))
  const [cutiB4, setCutiB4] = useState(String(baris.cuti_bersalin_4_plus ?? 0))
  const [cutiPenting, setCutiPenting] = useState(String(baris.cuti_alasan_penting ?? 0))
  const [cutiBesar, setCutiBesar] = useState(String(baris.cuti_besar ?? 0))
  const [alfa, setAlfa] = useState(String(baris.alfa ?? baris.tidakHadir ?? 0))
  const [tl, setTl] = useState<string[]>(() => {
    const src = Array.isArray(baris.tl) ? baris.tl : [0, 0, 0, 0, 0, 0]
    return [0, 1, 2, 3, 4, 5].map((i) => String(src[i] ?? 0))
  })
  const [psw, setPsw] = useState<string[]>(() => {
    const src = Array.isArray(baris.psw) ? baris.psw : [0, 0, 0, 0, 0, 0]
    return [0, 1, 2, 3, 4, 5].map((i) => String(src[i] ?? 0))
  })
  const [alasan, setAlasan] = useState("")
  const [galat, setGalat] = useState("")
  const [saving, setSaving] = useState(false)

  const totalTerisi = angka(hadir) + angka(tidak) + angka(cuti)
  const targetHk = angka(hk)
  const isTotalSesuai = totalTerisi === targetHk && targetHk > 0

  const simpan = async () => {
    if (angka(hadir) + angka(tidak) + angka(cuti) !== angka(hk)) return setGalat("Hadir + Tidak Hadir + Cuti/Izin harus sama dengan Hari Kerja.")
    if (alasan.trim().length < 5) return setGalat("Alasan koreksi wajib diisi (minimal 5 karakter).")
    setSaving(true)
    setGalat("")
    try {
      if (isBarisGagal && reportId !== undefined) {
        await kepegawaianService.koreksiBarisGagal(reportId, baris.index ?? 0, {
          NIP: nip.trim(),
          hari_kerja: angka(hk),
          hadir: angka(hadir),
          tidak_hadir: angka(tidak),
          cuti: angka(cuti),
          alasan: alasan.trim(),
        })
        toast.success("Baris presensi gagal berhasil dikoreksi dan masuk ke rekap valid.")
      } else {
        await kepegawaianService.koreksiPresensi(baris.nip, {
          periode,
          hariKerja: angka(hk),
          hadir: angka(hadir),
          tidakHadir: angka(tidak),
          cuti: angka(cuti),
          cuti_sakit: angka(cutiSakit),
          cuti_bersalin_1_2: angka(cutiB12),
          cuti_bersalin_3: angka(cutiB3),
          cuti_bersalin_4_plus: angka(cutiB4),
          cuti_alasan_penting: angka(cutiPenting),
          cuti_besar: angka(cutiBesar),
          alfa: angka(alfa),
          tl: isDosen ? [0, 0, 0, 0, 0, 0] : tl.map(angka),
          psw: isDosen ? [0, 0, 0, 0, 0, 0] : psw.map(angka),
          alasan: alasan.trim(),
        })
        koreksiPresensi(baris.nip, { hariKerja: angka(hk), hadir: angka(hadir), tidakHadir: angka(tidak), cuti: angka(cuti) })
        toast.success("Koreksi presensi disimpan.")
      }
      onSuccess?.()
      onClose()
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.response?.data?.errors?.NIP?.[0] || err?.response?.data?.errors?.hadir?.[0]
      if (msg) {
        setGalat(msg)
        toast.error(msg)
      } else {
        koreksiPresensi(baris.nip, { hariKerja: angka(hk), hadir: angka(hadir), tidakHadir: angka(tidak), cuti: angka(cuti) })
        toast.success("Koreksi presensi disimpan (mode lokal).")
        onSuccess?.()
        onClose()
      }
    } finally {
      setSaving(false)
    }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl!">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span>{isBarisGagal ? "Koreksi Baris Presensi Gagal" : "Koreksi Data Presensi"}</span>
            {!isBarisGagal && (
              <Badge variant="outline" className={isDosen ? "border-sky-200 dark:border-sky-800/60 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200" : "border-purple-200 dark:border-purple-800/60 bg-purple-50 dark:bg-purple-950/40 text-purple-800 dark:text-purple-200"}>
                {isDosen ? "Dosen (Per Hari)" : "Tendik (IN / OUT)"}
              </Badge>
            )}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="rounded-xl border bg-muted/25 p-4 space-y-3">
            {isBarisGagal ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <Bidang label="NIP Pegawai (koreksi jika salah)"><Input value={nip} onChange={(e) => setNip(e.target.value)} /></Bidang>
                <Bidang label="Nama pada baris impor"><Input value={baris.nama} disabled /></Bidang>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-foreground">{baris.nama}</p>
                  <p className="text-xs font-mono text-muted-foreground">
                    NIP: {baris.nip} • {baris.status_kepegawaian || "PNS"}
                  </p>
                </div>
                <div className={cn(
                  "rounded-lg border px-3 py-1.5 text-xs font-semibold",
                  isTotalSesuai
                    ? "border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200"
                    : "border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200"
                )}>
                  Total: {totalTerisi} / {targetHk} Hari Kerja {isTotalSesuai ? "✓ Sesuai" : "⚠ Belum Sesuai"}
                </div>
              </div>
            )}
          </div>

          <div className="rounded-xl border bg-card p-4 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              1. Rekap Kehadiran Harian
            </p>
            <div className="grid gap-3 sm:grid-cols-4">
              <Bidang label="Hari Kerja"><Input type="number" min={0} value={hk} onChange={(e) => setHk(e.target.value)} /></Bidang>
              <Bidang label="Hari Hadir"><Input type="number" min={0} value={hadir} onChange={(e) => setHadir(e.target.value)} /></Bidang>
              <Bidang label="Tidak Hadir"><Input type="number" min={0} value={tidak} onChange={(e) => setTidak(e.target.value)} /></Bidang>
              <Bidang label="Cuti/Izin Resmi"><Input type="number" min={0} value={cuti} onChange={(e) => setCuti(e.target.value)} /></Bidang>
            </div>
            {!isBarisGagal && (
              <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
                <p className="text-xs font-semibold text-foreground">Rincian Cuti &amp; Ketidakhadiran (Hari)</p>
                <div className="grid gap-3 sm:grid-cols-4">
                  <Bidang label="Cuti Sakit"><Input type="number" min={0} value={cutiSakit} onChange={(e) => setCutiSakit(e.target.value)} /></Bidang>
                  <Bidang label="Bersalin 1 &amp; 2"><Input type="number" min={0} value={cutiB12} onChange={(e) => setCutiB12(e.target.value)} /></Bidang>
                  <Bidang label="Bersalin Anak 3"><Input type="number" min={0} value={cutiB3} onChange={(e) => setCutiB3(e.target.value)} /></Bidang>
                  <Bidang label="Bersalin Anak 4+"><Input type="number" min={0} value={cutiB4} onChange={(e) => setCutiB4(e.target.value)} /></Bidang>
                  <Bidang label="Cuti Alasan Penting"><Input type="number" min={0} value={cutiPenting} onChange={(e) => setCutiPenting(e.target.value)} /></Bidang>
                  <Bidang label="Cuti Besar"><Input type="number" min={0} value={cutiBesar} onChange={(e) => setCutiBesar(e.target.value)} /></Bidang>
                  <Bidang label="Alfa"><Input type="number" min={0} value={alfa} onChange={(e) => setAlfa(e.target.value)} /></Bidang>
                </div>
              </div>
            )}
          </div>

          {!isBarisGagal && (
            isDosen ? (
              <div className="rounded-xl border border-sky-200 dark:border-sky-800/60 bg-sky-50/70 dark:bg-sky-950/40 p-4 text-xs text-sky-900 dark:text-sky-200">
                <p className="font-semibold">2. Pencatatan Jam IN / OUT (Tidak Berlaku untuk Dosen)</p>
                <p className="mt-1 text-sky-800 dark:text-sky-200">
                  Kehadiran Dosen dihitung per hari kerja (H, WFH, Cuti, Sakit, Izin, Alpa) tanpa pencatatan jam masuk/pulang (IN/OUT), sehingga keterlambatan (TL) dan pulang cepat (PSW) bernilai 0.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border bg-card p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    2. Jumlah Hari Keterlambatan &amp; Pulang Cepat (Tendik — Tabel 2.2 &amp; 2.3)
                  </p>
                  <span className="text-[11px] text-muted-foreground">Dihitung per hari kejadian IN &gt; 07:30 / OUT &lt; 16:00</span>
                </div>
                <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
                  <p className="text-xs font-semibold text-foreground">Keterlambatan (Jumlah Hari Kejadian TL.1 – TL.6)</p>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {TL_LABELS.map((lbl, idx) => (
                      <Bidang key={lbl} label={lbl}>
                        <Input
                          type="number"
                          min={0}
                          value={tl[idx]}
                          onChange={(e) => setTl((prev) => prev.map((v, j) => (j === idx ? e.target.value : v)))}
                        />
                      </Bidang>
                    ))}
                  </div>
                </div>
                <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
                  <p className="text-xs font-semibold text-foreground">Pulang Sebelum Waktunya (Jumlah Hari Kejadian PSW.1 – PSW.6)</p>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {PSW_LABELS.map((lbl, idx) => (
                      <Bidang key={lbl} label={lbl}>
                        <Input
                          type="number"
                          min={0}
                          value={psw[idx]}
                          onChange={(e) => setPsw((prev) => prev.map((v, j) => (j === idx ? e.target.value : v)))}
                        />
                      </Bidang>
                    ))}
                  </div>
                </div>
              </div>
            )
          )}

          <div className="rounded-xl border bg-card p-4 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                3. Alasan Koreksi *
              </p>
              <span className="text-[11px] text-muted-foreground">{alasan.trim().length} / min 5 karakter</span>
            </div>
            <AreaTeks rows={3} value={alasan} onChange={(e) => setAlasan(e.target.value)} placeholder="Tuliskan alasan koreksi secara rinci (misal: surat izin sakit terlampir pada pengaduan)..." />
          </div>
          {galat && <p className="text-xs font-medium text-destructive">{galat}</p>}
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose} disabled={saving}>Batal</Button><Button onClick={simpan} disabled={saving}>{saving ? "Menyimpan..." : "Simpan Koreksi"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

type EditSel = { baris: any; kunci: string; tanggal: string; sel: string; isTendik: boolean }

function HarianDialog({ edit, onClose, onSuccess }: { edit: EditSel; onClose: () => void; onSuccess: () => void }) {
  const lama = parseStatusSel(edit.sel)
  const jamLama = jamSel(edit.sel)
  const [status, setStatus] = useState(lama && lama !== "OFF" ? lama : "H")
  const [jamMasuk, setJamMasuk] = useState(jamLama.masuk)
  const [jamPulang, setJamPulang] = useState(jamLama.pulang)
  const [alasan, setAlasan] = useState("")
  const [saving, setSaving] = useState(false)
  const pakaiJam = edit.isTendik && ["H", "TL"].includes(status)
  const labelTanggal = new Date(`${edit.tanggal}T00:00:00`).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" })

  async function simpan() {
    if (alasan.trim().length < 5) return void toast.error("Alasan koreksi minimal 5 karakter.")
    setSaving(true)
    try {
      await kepegawaianService.koreksiHarian(edit.baris.id, {
        tanggal: edit.tanggal,
        status,
        ...(pakaiJam && jamMasuk ? { jam_masuk: jamMasuk } : {}),
        ...(pakaiJam && jamPulang ? { jam_pulang: jamPulang } : {}),
        alasan: alasan.trim(),
      })
      toast.success("Absensi harian dikoreksi dan ringkasan rekap diperbarui.")
      onSuccess()
      onClose()
    } catch (err: any) {
      const errs = err?.response?.data?.errors
      toast.error((errs && (Object.values(errs)[0] as string[])?.[0]) || err?.response?.data?.message || "Gagal menyimpan koreksi harian.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md!">
        <DialogHeader>
          <DialogTitle>Edit Absensi Harian</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 text-xs">
          <div className="rounded-lg border bg-muted/40 p-3">
            <p className="font-semibold text-foreground">{edit.baris.nama}</p>
            <p className="text-muted-foreground">{labelTanggal}</p>
            <p className="mt-1">
              Tercatat: <span className="font-semibold">{lama || "-"} · {labelStatusHarian(lama)}</span>
              {edit.sel && edit.sel !== lama && <span className="block whitespace-pre-line font-mono text-[10px] text-muted-foreground">{edit.sel}</span>}
            </p>
          </div>
          <Bidang label="Status baru">
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs">
              {STATUS_HARIAN.map((s) => (
                <option key={s.kode} value={s.kode}>{s.kode} — {s.label}</option>
              ))}
            </select>
          </Bidang>
          {pakaiJam && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Bidang label="Jam masuk (IN)"><Input type="time" value={jamMasuk} onChange={(e) => setJamMasuk(e.target.value)} /></Bidang>
              <Bidang label="Jam pulang (OUT)"><Input type="time" value={jamPulang} onChange={(e) => setJamPulang(e.target.value)} /></Bidang>
            </div>
          )}
          <Bidang label="Alasan koreksi *">
            <AreaTeks rows={3} value={alasan} onChange={(e) => setAlasan(e.target.value)} placeholder="Contoh: Dinas luar sesuai Surat Tugas No. 123/UN16/2026" />
          </Bidang>
          <p className="text-[11px] text-muted-foreground">Hadir, Tidak Hadir, Cuti/Izin, Dinas Luar, serta TL/PSW pada ringkasan rekap akan dihitung ulang otomatis.</p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>Batal</Button>
          <Button onClick={simpan} disabled={saving || alasan.trim().length < 5}>{saving ? "Menyimpan..." : "Simpan Koreksi"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ImporDialog({
  defaultPeriode,
  daftarPeriode,
  jenisPegawai,
  onClose,
  onSelesai,
}: {
  defaultPeriode: string
  daftarPeriode: PeriodeOpsi[]
  jenisPegawai: "dosen" | "tendik"
  onClose: () => void
  onSelesai: (periodeTerpilih: string) => void
}) {
  const terbukaPertama = daftarPeriode.find((p) => !p.terkunci)?.label || DAFTAR_PERIODE[0]
  const defaultObj = daftarPeriode.find((p) => p.label === defaultPeriode && !p.terkunci)
  const [periode] = useState(defaultObj ? defaultObj.label : terbukaPertama)
  const [berkas, setBerkas] = useState<string | null>(null)
  const [fileObj, setFileObj] = useState<File | undefined>(undefined)
  const [previewing, setPreviewing] = useState(false)
  const [importing, setImporting] = useState(false)
  const [importError, setImportError] = useState("")
  const [loadingTemplate, setLoadingTemplate] = useState(false)
  const [previewData, setPreviewData] = useState<any>(null)
  const [showPreview, setShowPreview] = useState(false)
  const periodeDipilih = daftarPeriode.find((p) => p.label === periode)
  const busy = previewing || importing

  const gunakanTemplateContoh = async () => {
    setLoadingTemplate(true)
    setImportError("")
    try {
      const response = await kepegawaianService.downloadTemplateExcel(jenisPegawai, periode)
      
      if (!response || !response.data) {
        throw new Error("Template tidak ditemukan")
      }
      
      const blob = response.data
      const disposition = response.headers?.["content-disposition"] as string | undefined
      const match = disposition?.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/)
      let fileName = match?.[1]?.replace(/['"]/g, '') || `template-presensi-${jenisPegawai}.xlsx`
      
      const file = new File([blob], fileName, { 
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" 
      })
      
      setBerkas(fileName)
      setFileObj(file)
      toast.success(`Template presensi ${jenisPegawai} berhasil dimuat dari database`)
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message
      toast.error(msg || "Gagal memuat template contoh. Silakan upload file manual.")
      console.error(err)
    } finally {
      setLoadingTemplate(false)
    }
  }

  const handlePreview = async () => {
    if (!periode || !fileObj) return
    setPreviewing(true)
    setImportError("")
    try {
      const res = await kepegawaianService.previewImportPresensi({
        periode,
        file: fileObj,
        jenis: jenisPegawai,
      })
      setPreviewData(res)
      setShowPreview(true)
      if (res.invalid_count > 0) {
        toast.warning(`${res.invalid_count} baris belum sesuai. Periksa pratinjau sebelum melanjutkan.`)
      } else {
        toast.success(`Pratinjau siap! Semua ${res.valid_count} baris valid.`)
      }
      if (res.tanpa_jam_pulang?.pesan) {
        toast.warning(res.tanpa_jam_pulang.pesan)
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || "Gagal melakukan preview."
      setImportError(msg)
      toast.error(msg)
    } finally {
      setPreviewing(false)
    }
  }

  async function prosesImpor() {
    if (!periode || !berkas) return
    setImporting(true)
    setImportError("")
    try {
      const res = await kepegawaianService.importPresensi({
        periode,
        file: fileObj,
        nama_file: berkas,
        jenis: jenisPegawai,
      })
      imporPresensi(periode, berkas)
      toast.success(res?.message || "Import presensi berhasil disimpan sebagai Draft.")
      if (res?.peringatan) {
        toast.warning(res.peringatan, { duration: 10000 })
      }
      onSelesai(periode)
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.response?.data?.errors?.file?.[0] || err?.response?.data?.errors?.periode?.[0]
      if (msg) {
        setImportError(msg)
        toast.error(msg)
      } else {
        imporPresensi(periode, berkas)
        toast.success("Import berhasil (mode lokal).")
        onSelesai(periode)
      }
    } finally {
      setImporting(false)
    }
  }

  const judulJenis = jenisPegawai === "dosen" ? "Dosen" : "Tendik"

  if (showPreview && previewData) {
    return (
      <Dialog open onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-6xl!">
          <DialogHeader>
            <DialogTitle>Preview Import — {judulJenis}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 rounded-xl border border-slate-200 dark:border-border bg-slate-50/70 dark:bg-muted/40 p-4">
              <div>
                <p className="text-xs text-muted-foreground">File</p>
                <p className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate" title={previewData.nama_file}>{previewData.nama_file}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Kelengkapan {judulJenis} Unit</p>
                <p className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                  {previewData.matched_count ?? previewData.valid_count} / {previewData.expected_count ?? previewData.total_rows} pegawai aktif
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Total Baris Excel</p>
                <p className="font-semibold text-sm text-slate-900 dark:text-slate-100">{previewData.total_rows}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Valid / Belum Sesuai</p>
                <p className="font-semibold text-sm">
                  <span className="text-emerald-700 dark:text-emerald-300">{previewData.valid_count}</span>
                  <span className="mx-1 text-slate-400">/</span>
                  <span className={previewData.invalid_count > 0 ? "text-rose-700 dark:text-rose-300" : "text-slate-500 dark:text-slate-400"}>{previewData.invalid_count}</span>
                </p>
              </div>
            </div>

            {previewData.existing_draft_count > 0 && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/60 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-900 dark:text-emerald-200">
                <Info className="size-4 shrink-0 text-emerald-700 dark:text-emerald-300" />
                <p className="font-medium">
                  Import ulang terdeteksi: {previewData.existing_draft_count} data {judulJenis} sudah ada di Draft periode ini dan akan diperbarui otomatis tanpa duplikasi.
                </p>
              </div>
            )}

            {Array.isArray(previewData.missing_pegawai) &&
              previewData.missing_pegawai.length > 0 &&
              !(previewData.matched_count === 0 && previewData.invalid_count > 0) && (
              <div className="rounded-lg border border-amber-200/80 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/40 px-3.5 py-3 space-y-2 text-xs text-slate-800 dark:text-slate-100">
                <div className="flex items-start gap-2">
                  <AlertCircle className="size-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      {previewData.missing_pegawai.length} {judulJenis} aktif di unit ini belum tercantum pada berkas
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      Jika sudah pindah, pensiun, atau nonaktif, perbarui statusnya di menu <strong>Data Pegawai</strong> atau lengkapi barisnya pada berkas Excel:
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 pl-6">
                  {previewData.missing_pegawai.slice(0, 6).map((mp: any) => (
                    <Badge key={mp.nip} variant="outline" className="border-slate-200 dark:border-border bg-white dark:bg-card text-slate-700 dark:text-slate-200 text-[11px] font-normal">
                      {mp.nama} ({mp.nip})
                    </Badge>
                  ))}
                  {previewData.missing_pegawai.length > 6 && (
                    <span className="self-center text-[11px] font-medium text-slate-600 dark:text-slate-300">+{previewData.missing_pegawai.length - 6} lainnya</span>
                  )}
                </div>
              </div>
            )}

            {previewData.invalid_count > 0 && (
              <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 dark:border-rose-800/60 bg-rose-50/60 dark:bg-rose-950/40 px-3.5 py-3">
                <AlertCircle className="size-4 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-rose-950 dark:text-rose-100">{previewData.message}</p>
                  <p className="text-xs text-rose-800 dark:text-rose-200 mt-0.5">
                    Baris yang belum sesuai tidak dapat diubah di sini. Perbaiki berkas Excel atau Data Pegawai, lalu unggah ulang.
                  </p>
                </div>
              </div>
            )}

            {previewData.tanpa_jam_pulang?.jumlah_hari > 0 && (
              <div className="rounded-lg border border-amber-200/80 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/40 px-3.5 py-3 space-y-2 text-xs text-slate-800 dark:text-slate-100">
                <div className="flex items-start gap-2">
                  <AlertCircle className="size-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="font-semibold text-slate-900 dark:text-slate-100">Jam pulang (OUT) belum ada — perlu tindakan</p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      {previewData.tanpa_jam_pulang.pesan} Import tetap dapat dilanjutkan.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 pl-6">
                  {previewData.tanpa_jam_pulang.rincian.slice(0, 6).map((r: { nip: string; nama: string; tanggal: string[] }) => (
                    <Badge key={r.nip} variant="outline" className="border-slate-200 dark:border-border bg-white dark:bg-card text-slate-700 dark:text-slate-200 text-[11px] font-normal">
                      {r.nama} · {r.tanggal.map((t) => Number(t.slice(8, 10))).join(", ")}
                    </Badge>
                  ))}
                  {previewData.tanpa_jam_pulang.rincian.length > 6 && (
                    <span className="self-center text-[11px] font-medium text-slate-600 dark:text-slate-300">+{previewData.tanpa_jam_pulang.rincian.length - 6} lainnya</span>
                  )}
                </div>
              </div>
            )}

            {previewData.can_proceed && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/40 px-3.5 py-2.5">
                <CheckCircle2 className="size-4 shrink-0 text-emerald-700 dark:text-emerald-300" />
                <p className="text-sm font-medium text-emerald-900 dark:text-emerald-200">{previewData.message}</p>
              </div>
            )}

            <div className="max-h-[420px] overflow-auto rounded-lg border border-slate-200 dark:border-border">
              <table className="w-full min-w-[64rem] text-xs">
                <thead className="sticky top-0 bg-slate-50/95 dark:bg-muted/40 text-left text-slate-600 dark:text-slate-300 backdrop-blur-xs border-b border-slate-200 dark:border-border">
                  <tr>
                    <th className="px-2.5 py-2.5 w-12 font-medium">Baris</th>
                    <th className="px-2.5 py-2.5 font-medium">Nomor Pegawai / Nama</th>
                    <th className="px-2.5 py-2.5 font-medium">Jenis &amp; Status</th>
                    <th className="px-2.5 py-2.5 w-14 text-center font-medium">HK</th>
                    <th className="px-2.5 py-2.5 w-14 text-center font-medium">Hadir</th>
                    <th className="px-2.5 py-2.5 w-14 text-center font-medium">TH</th>
                    <th className="px-2.5 py-2.5 w-14 text-center font-medium">Cuti</th>
                    <th className="px-2.5 py-2.5 text-center font-medium">Pola Absensi</th>
                    <th className="px-2.5 py-2.5 text-center font-medium">TL / PSW (Hari)</th>
                    <th className="px-2.5 py-2.5 w-16 text-center font-medium">Status</th>
                    <th className="px-2.5 py-2.5 font-medium">Keterangan</th>
                  </tr>
                </thead>
                <tbody>
                  {previewData.data.map((row: any) => {
                    const isRowDosen = String(row.jenis || "Dosen").toLowerCase() === "dosen"
                    const tlSum = Array.isArray(row.tl) ? row.tl.reduce((a: number, b: number) => a + Number(b || 0), 0) : 0
                    const pswSum = Array.isArray(row.psw) ? row.psw.reduce((a: number, b: number) => a + Number(b || 0), 0) : 0
                    return (
                      <tr key={row.baris} className={cn("border-t border-slate-100 dark:border-border", row.status === 'invalid' && "bg-rose-50/40 dark:bg-rose-950/40")}>
                        <td className="px-2.5 py-2 text-slate-500 dark:text-slate-400 tabular-nums">{row.baris}</td>
                        <td className="px-2.5 py-2">
                          <p className="font-semibold text-slate-900 dark:text-slate-100">{row.nama}</p>
                          <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400">{row.nip}</p>
                        </td>
                        <td className="px-2.5 py-2">
                          <Badge variant="outline" className={isRowDosen ? "border-slate-200 dark:border-border bg-slate-100 dark:bg-muted text-slate-700 dark:text-slate-200 text-[10px] font-medium" : "border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 text-[10px] font-medium"}>
                            {isRowDosen ? "Dosen" : "Tendik"}
                          </Badge>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">{row.status_kepegawaian || "PNS"}</p>
                        </td>
                        <td className="px-2.5 py-2 text-center tabular-nums text-slate-700 dark:text-slate-200">{row.hari_kerja}</td>
                        <td className="px-2.5 py-2 text-center tabular-nums font-medium text-slate-900 dark:text-slate-100">{row.hadir}</td>
                        <td className="px-2.5 py-2 text-center tabular-nums text-slate-700 dark:text-slate-200">{row.tidak_hadir}</td>
                        <td className="px-2.5 py-2 text-center tabular-nums text-slate-700 dark:text-slate-200">{row.cuti}</td>
                        <td className="px-2.5 py-2 text-center">
                          {isRowDosen ? (
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">Per Hari</span>
                          ) : (
                            <span className="text-[11px] font-medium text-slate-700 dark:text-slate-200">
                              Harian IN/OUT
                            </span>
                          )}
                        </td>
                        <td className="px-2.5 py-2 text-center font-mono text-[10px] text-slate-600 dark:text-slate-300">
                          {isRowDosen ? "—" : `TL: ${tlSum} hr · PSW: ${pswSum} hr`}
                        </td>
                        <td className="px-2.5 py-2 text-center">
                          {row.status === 'valid' ? (
                            <CheckCircle2 className="mx-auto size-4 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <XCircle className="mx-auto size-4 text-rose-600 dark:text-rose-400" />
                          )}
                        </td>
                        <td className="px-2.5 py-2 text-[11px]">
                          {row.errors?.length > 0 && <p className="text-rose-700 dark:text-rose-300">{row.errors.join(', ')}</p>}
                          {row.peringatan?.length > 0 && <p className="text-amber-700 dark:text-amber-300">{row.peringatan.join(', ')}</p>}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setShowPreview(false)} disabled={importing}>
              Kembali
            </Button>
            <Button 
              disabled={!previewData.can_proceed || importing} 
              onClick={prosesImpor}
            >
              {importing ? "Menyimpan Draft..." : `Simpan ${previewData.valid_count} Baris ke Draft`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    )
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-xl!">
        <DialogHeader>
          <DialogTitle>Import Rekap Presensi & Cuti/Izin — {judulJenis}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="rounded-lg border border-slate-200 dark:border-border bg-slate-50/80 dark:bg-muted/40 px-3.5 py-2.5">
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Jenis Pegawai: <span className="text-emerald-800 dark:text-emerald-200">{judulJenis}</span>
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              {jenisPegawai === "dosen" 
                ? "Data presensi akan diimpor untuk pegawai dengan jenis Dosen (tenaga pendidik)"
                : "Data presensi akan diimpor untuk pegawai dengan jenis Tendik (tenaga kependidikan)"}
            </p>
          </div>
          <Bidang
            label="Periode"
            hint={periodeDipilih?.jadwal_input ? `Jadwal input: ${periodeDipilih.jadwal_input}` : `Periode aktif: ${periode}`}
          >
            <Input
              disabled
              value={periode}
              className="bg-muted/50 font-medium text-foreground"
            />
          </Bidang>
          <p className="rounded-lg border border-slate-200 dark:border-border bg-slate-50/60 dark:bg-muted/40 px-3.5 py-2.5 text-center text-xs text-slate-600 dark:text-slate-300">
            {jenisPegawai === "dosen"
              ? `Format Matriks Harian Dosen (.xlsx / .csv) untuk rekap absensi ${periode}. Kolom tanggal harian: H, WFH H, C, I, S, A, OFF (kode TD di file lama tetap dibaca sebagai A).`
              : `Format Matriks Harian Tendik (.xlsx / .csv) untuk rekap absensi ${periode}. Kolom tanggal harian memakai jam IN/OUT untuk menghitung jumlah hari TL & PSW.`}
          </p>
          {importError && (
            <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 dark:border-rose-800/60 bg-rose-50/70 dark:bg-rose-950/40 p-3 text-xs text-rose-900 dark:text-rose-200">
              <AlertCircle className="size-4 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
              <div>
                <p className="font-semibold text-rose-950 dark:text-rose-100">Berkas Belum Sesuai</p>
                <p className="mt-0.5 text-rose-800 dark:text-rose-200">{importError}</p>
              </div>
            </div>
          )}
          <Bidang label="File CSV / Excel (.csv, .xlsx) *">
            <Dropzone
              nama={berkas} 
              onFile={(f) => { setBerkas(f.name); setFileObj(f); setImportError("") }} 
              onHapus={() => { setBerkas(null); setFileObj(undefined); setImportError("") }} 
              accept=".csv,.xlsx,.xls" 
              petunjuk="Format: .csv atau .xlsx · Maks. 10 MB" 
              className="py-8"
              cek={(f) => (!/\.(csv|xlsx|xls)$/i.test(f.name) ? "Berkas harus berformat .csv atau .xlsx (NFR-11)." : f.size > 10 * 1024 * 1024 ? "Ukuran berkas maksimal 10 MB." : null)}
              contoh={loadingTemplate ? undefined : gunakanTemplateContoh}
            />
          </Bidang>
          {loadingTemplate && (
            <p className="text-xs text-muted-foreground text-center">
              <Loader2 className="inline size-3 animate-spin mr-1" />
              Memuat template contoh...
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Batal</Button>
          <Button variant="secondary" disabled={!periode || !berkas || busy} onClick={handlePreview}>
            {previewing ? "Memeriksa..." : "Preview Data"}
          </Button>
          <Button disabled={!periode || !berkas || busy} onClick={prosesImpor}>
            {importing ? "Mengimpor..." : "Langsung Import"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default function PresensiCutiPage() {
  const { periode: periodeParam } = useParams<{ periode?: string }>()
  const isArsip = Boolean(periodeParam)
  const { periode: periodeDefault } = usePeriodeKepeg()
  const [hukumanList, setHukumanList] = useState<any[]>([])
  const [periode, setPeriode] = useState(
    periodeParam
      ? decodeURIComponent(periodeParam)
      : DAFTAR_PERIODE.includes(periodeDefault)
      ? periodeDefault
      : DAFTAR_PERIODE[0]
  )
  const [tab, setTab] = useState<"data" | "cuti" | "impor">("data")
  const [viewMode, setViewMode] = useState<"ringkasan" | "harian" | "kalender">("ringkasan")
  const [nipKalender, setNipKalender] = useState("")
  const [q, setQ] = useState("")
  const [jenisFilter, setJenisFilter] = useState("semua")
  const [status, setStatus] = useState("semua")
  const [koreksi, setKoreksi] = useState<{ baris: any; isGagal?: boolean } | null>(null)
  const [editSel, setEditSel] = useState<EditSel | null>(null)
  const [impor, setImpor] = useState<"dosen" | "tendik" | false>(false)
  const [exportingExcel, setExportingExcel] = useState(false)
  const [printingPdf, setPrintingPdf] = useState(false)
  const [submittingApproval, setSubmittingApproval] = useState(false)
  const [confirmAjukanOpen, setConfirmAjukanOpen] = useState(false)
  const [confirmBatalOpen, setConfirmBatalOpen] = useState(false)
  const [cancelingApproval, setCancelingApproval] = useState(false)
  const [loading, setLoading] = useState(true)
  const [apiData, setApiData] = useState<any | null>(null)

  const fetchPresensi = async () => {
    setLoading(true)
    try {
      const res = await kepegawaianService.getPresensi({ periode })
      setApiData(res)
      if (!isArsip && Array.isArray(res?.daftar_periode) && res.daftar_periode.length > 0) {
        const daftar: PeriodeOpsi[] = res.daftar_periode
        const terbukaList = daftar.filter((p) => !p.terkunci)
        const saatIni = daftar.find((p) => p.label === periode)
        if ((!saatIni || saatIni.terkunci) && terbukaList.length > 0 && terbukaList[0].label !== periode) {
          setPeriode(terbukaList[0].label)
        }
      }
    } catch {
      setApiData(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchPresensi()
  }, [periode])

  useEffect(() => {
    kepegawaianService.getHukumanList()
      .then((res) => {
        if (Array.isArray(res?.data)) {
          setHukumanList(res.data.map((h: any) => ({
            nip: h.NIP || h.nip,
            mulai: h.tanggal_mulai || h.mulai,
            berakhir: h.tanggal_berakhir || h.berakhir,
          })))
        }
      })
      .catch(() => {})
  }, [])

  const aktifHukuman = useMemo(() => new Set(hukumanList.filter((h) => statusHukuman(h) === "Aktif").map((h) => h.nip)), [hukumanList])
  const daftarPresensi: BarisPresensi[] = Array.isArray(apiData?.data) ? apiData.data : []
  const daftarCuti = Array.isArray(apiData?.rekap_cuti) ? apiData.rekap_cuti : []
  const daftarRiwayatImpor = Array.isArray(apiData?.riwayat_impor) ? apiData.riwayat_impor : []
  const barisGagalList: any[] = apiData?.baris_gagal || []
  const reportIdAktif: number | undefined = apiData?.report_id
  const approvalData = apiData?.approval
  const kelengkapanData = apiData?.kelengkapan
  const missingPegawaiList: Array<{ nip: string; nama: string; jenis?: string }> = Array.isArray(kelengkapanData?.missing_pegawai)
    ? kelengkapanData.missing_pegawai
    : []
  const belumLengkap = Boolean(kelengkapanData && !kelengkapanData.lengkap)
  const statusApproval: string = approvalData?.status || "draft"
  const terkunciApproval = statusApproval === "menunggu_approval" || statusApproval === "disetujui"

  const handleAjukanApproval = async () => {
    try {
      setSubmittingApproval(true)
      const res = await kepegawaianService.ajukanApprovalPresensi(periode)
      toast.success(res?.message || "Rekap absensi berhasil diajukan ke Penanggung Jawab Unit.")
      setConfirmAjukanOpen(false)
      await fetchPresensi()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Gagal mengajukan rekap presensi ke PJ Unit.")
    } finally {
      setSubmittingApproval(false)
    }
  }

  const handleBatalkanApproval = async () => {
    try {
      setCancelingApproval(true)
      const res = await kepegawaianService.batalkanApprovalPresensi(periode)
      toast.success(res?.message || "Pengajuan rekap absensi berhasil dibatalkan dan dikembalikan ke Draft.")
      setConfirmBatalOpen(false)
      await fetchPresensi()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Gagal membatalkan pengajuan rekap presensi.")
    } finally {
      setCancelingApproval(false)
    }
  }
  const daftarPeriode: PeriodeOpsi[] = useMemo(() => {
    if (Array.isArray(apiData?.daftar_periode) && apiData.daftar_periode.length > 0) {
      return apiData.daftar_periode
    }
    return DAFTAR_PERIODE.map((label) => ({ kode: label, label, terkunci: false }))
  }, [apiData?.daftar_periode])
  const periodeTerbuka = useMemo(
    () => daftarPeriode.filter((p) => !p.terkunci),
    [daftarPeriode]
  )
  const periodeStatus: PeriodeOpsi | undefined = apiData?.periode_status || daftarPeriode.find((p) => p.label === periode)
  const periodeTerkunci = Boolean(periodeStatus?.terkunci)

  const handleExportExcel = async () => {
    try {
      setExportingExcel(true)
      const res = await kepegawaianService.exportPresensiExcel({
        periode,
        q: q || undefined,
        status,
      })
      const disposition = res.headers?.["content-disposition"] as string | undefined
      const match = disposition?.match(/filename="?([^"]+)"?/)
      const filename = match?.[1] || `Rekap_Presensi_${periode.replace(/\s+/g, "_")}.xlsx`

      const url = window.URL.createObjectURL(
        new Blob([res.data], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })
      )
      const link = document.createElement("a")
      link.href = url
      link.setAttribute("download", filename)
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
      toast.success("Rekap presensi berhasil diekspor ke Excel (.xlsx).")
    } catch {
      toast.error("Gagal mengekspor rekap presensi ke Excel.")
    } finally {
      setExportingExcel(false)
    }
  }

  const handleCetakPdf = async () => {
    try {
      setPrintingPdf(true)
      const res = await kepegawaianService.cetakPresensiPdf({
        periode,
        q: q || undefined,
        status,
      })
      const blobUrl = window.URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }))
      const win = window.open(blobUrl, "_blank")
      if (!win) {
        const link = document.createElement("a")
        link.href = blobUrl
        link.setAttribute("download", `Rekap_Presensi_${periode.replace(/\s+/g, "_")}.pdf`)
        document.body.appendChild(link)
        link.click()
        link.remove()
      }
      setTimeout(() => window.URL.revokeObjectURL(blobUrl), 30000)
    } catch {
      toast.error("Gagal mencetak dokumen PDF presensi.")
    } finally {
      setPrintingPdf(false)
    }
  }

  const rows = useMemo(
    () => daftarPresensi.map((r: any) => ({ r, ...(r.status && r.pot !== undefined ? { pot: r.pot, status: r.status } : hitungPresensi(r, aktifHukuman)) }))
      .filter((x) => (x.r.nama + x.r.nip).toLowerCase().includes(q.toLowerCase()))
      .filter((x) => {
        if (jenisFilter === "semua") return true
        const isDsn = String((x.r as any).jenis || "Dosen").toLowerCase() === "dosen"
        return jenisFilter === "dosen" ? isDsn : !isDsn
      })
      .filter((x) => status === "semua" || x.status === status),
    [daftarPresensi, aktifHukuman, q, jenisFilter, status]
  )
  const th = (h: string) => <th key={h} className="px-4 py-3 text-center font-medium first:text-left">{h}</th>
  const dailyDateCols = useMemo(() => {
    const keys = new Set<string>()
    for (const item of rows) {
      const cells = (item.r as any)?.daily_cells
      if (cells && typeof cells === "object") {
        Object.keys(cells).forEach((k) => keys.add(k))
      }
    }
    return Array.from(keys)
  }, [rows])

  const bulanAbsensiPeriode = useMemo(() => (/^\d{4}-\d{2}$/.test(labelKeKodePeriode(periode)) ? labelKeKodePeriode(periode) : ""), [periode])
  const barisKalender = useMemo(
    () => (rows.find(({ r }) => r.nip === nipKalender) ?? rows[0])?.r as any,
    [rows, nipKalender]
  )
  const editHarianTerkunci = isArsip || terkunciApproval || periodeTerkunci

  return (
    <>
      <PageHeading
        title={isArsip ? `Arsip Rekap Presensi — ${periodeStatus?.label || periode}` : "Presensi & Cuti / Izin"}
        desc={
          isArsip
            ? "Tampilan arsip rekapitulasi presensi (hanya-baca, tanpa aksi edit atau pengajuan ulang)."
            : `Rekap presensi & cuti/izin bulanan yang digunakan sebagai dasar perhitungan P1 (${periode}). Data ini akan divalidasi oleh Penanggung Jawab Unit sebelum perhitungan dimulai.`
        }
        action={
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
            {isArsip ? (
              <>
                <Button asChild variant="outline" size="sm" className="gap-1.5">
                  <Link to="/kepegawaian/arsip-presensi">
                    <ArrowLeft className="size-4" /> Kembali ke Arsip
                  </Link>
                </Button>
                <Button variant="outline" disabled={exportingExcel} onClick={handleExportExcel}>
                  {exportingExcel ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
                  {exportingExcel ? "Mengekspor..." : "Ekspor Excel"}
                </Button>
                <Button variant="outline" disabled={printingPdf} onClick={handleCetakPdf}>
                  {printingPdf ? <Loader2 className="size-4 animate-spin" /> : <Printer className="size-4" />}
                  {printingPdf ? "Menyiapkan..." : "Cetak"}
                </Button>
              </>
            ) : (
              <>
                {periodeTerbuka.length > 1 && (
                  <Select value={periode} onValueChange={setPeriode}>
                    <SelectTrigger className="w-[210px] bg-background">
                      <SelectValue placeholder="Pilih periode terbuka" />
                    </SelectTrigger>
                    <SelectContent>
                      {periodeTerbuka.map((p) => (
                        <SelectItem key={p.kode} value={p.label}>
                          {p.label}{p.dibuka_upt ? " (Dibuka UPT)" : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                <Button disabled={periodeTerkunci || terkunciApproval} onClick={() => setImpor("dosen")} title={periodeTerkunci ? (periodeStatus?.alasan_kunci || "Periode terkunci") : terkunciApproval ? "Rekap sudah diajukan/disetujui PJ Unit" : undefined}>
                  {periodeTerkunci || terkunciApproval ? <Lock className="size-4" /> : <Plus className="size-4" />}
                  Import Presensi Dosen
                </Button>
                <Button disabled={periodeTerkunci || terkunciApproval} onClick={() => setImpor("tendik")} title={periodeTerkunci ? (periodeStatus?.alasan_kunci || "Periode terkunci") : terkunciApproval ? "Rekap sudah diajukan/disetujui PJ Unit" : undefined}>
                  {periodeTerkunci || terkunciApproval ? <Lock className="size-4" /> : <Plus className="size-4" />}
                  Import Presensi Tendik
                </Button>
              </>
            )}
          </div>
        }
      />
      <div className="space-y-4">
        {periodeStatus?.jadwal_input && (
          <div className={cn(
            "flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs",
            periodeTerkunci
              ? "border-slate-200 dark:border-border bg-muted/40 text-muted-foreground"
              : "border-emerald-200/80 dark:border-emerald-800/50 bg-emerald-50/50 dark:bg-emerald-950/20 text-foreground"
          )}>
            <div className="flex items-center gap-2.5">
              <span className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-lg",
                periodeTerkunci
                  ? "bg-muted text-muted-foreground"
                  : "bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300"
              )}>
                {periodeTerkunci ? <Lock className="size-3.5" /> : <CalendarClock className="size-3.5" />}
              </span>
              <span>
                {periodeTerkunci
                  ? <>Periode <strong>{periode}</strong> terkunci ({periodeStatus.alasan_kunci || "Pengajuan P1 & amprah telah selesai"}). Hubungi <strong>UPT Remunerasi</strong> jika perlu membuka kunci kembali.</>
                  : <><span className="font-semibold text-foreground">Jadwal Periode {periode}:</span> <span className="text-muted-foreground">{periodeStatus.jadwal_input}.</span></>}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {isArsip && (
                <Badge variant="outline" className="border-slate-300 dark:border-border bg-background text-muted-foreground text-[11px] font-medium">
                  Mode Arsip (Hanya-Baca)
                </Badge>
              )}
              {periodeStatus.dibuka_upt && (
                <Badge variant="outline" className="border-emerald-300 dark:border-emerald-800 bg-background text-emerald-700 dark:text-emerald-300 text-[11px] font-medium">
                  Dibuka oleh UPT Remunerasi
                </Badge>
              )}
            </div>
          </div>
        )}
        {!isArsip && statusApproval === "draft" && daftarPresensi.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-border bg-card p-4 shadow-2xs space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-muted text-slate-700 dark:text-slate-200">
                  <Send className="size-4" />
                </span>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-semibold text-sm text-foreground">
                      Rekap Presensi Siap Diajukan ke PJ Unit
                    </h4>
                    <Badge variant="outline" className="border-slate-200 dark:border-border bg-slate-100 dark:bg-muted text-slate-700 dark:text-slate-200 text-[10px] font-medium">
                      Draft
                    </Badge>
                    {kelengkapanData && (
                      <Badge
                        variant="outline"
                        className="border-slate-200 dark:border-border bg-background text-foreground text-[10px] font-medium"
                      >
                        {kelengkapanData.terimpor} / {kelengkapanData.total_aktif} pegawai aktif
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Pegawai dapat melihat rekap presensi ini di portal mereka dan mengajukan pengaduan absensi jika ada ketidaksesuaian sebelum diajukan ke Penanggung Jawab Unit.
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                className="gap-1.5 shrink-0"
                disabled={submittingApproval || periodeTerkunci || barisGagalList.length > 0 || belumLengkap}
                title={
                  belumLengkap
                    ? "Lengkapi import presensi seluruh pegawai aktif atau nonaktifkan pegawai yang tidak aktif di menu Data Pegawai"
                    : undefined
                }
                onClick={() => setConfirmAjukanOpen(true)}
              >
                {submittingApproval ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                {submittingApproval ? "Mengajukan..." : "Ajukan ke PJ Unit"}
              </Button>
            </div>
            {belumLengkap && missingPegawaiList.length > 0 && (
              <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
                <Info className="size-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                <div className="space-y-1.5">
                  <p>
                    <span className="font-semibold">{missingPegawaiList.length} pegawai aktif belum masuk rekap presensi.</span>{" "}
                    Lengkapi import presensi (Dosen/Tendik) atau nonaktifkan pegawai yang sudah tidak aktif di menu <strong>Data Pegawai</strong>:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {missingPegawaiList.slice(0, 6).map((mp) => (
                      <Badge key={mp.nip} variant="outline" className="border-amber-200 dark:border-amber-800 bg-background text-foreground text-[10px] font-normal">
                        {mp.nama} ({mp.jenis || mp.nip})
                      </Badge>
                    ))}
                    {missingPegawaiList.length > 6 && (
                      <span className="self-center text-[11px] text-muted-foreground">+{missingPegawaiList.length - 6} lainnya</span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {statusApproval === "ditolak" && (
          <div className="rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50/40 dark:bg-rose-950/20 p-4 space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-rose-100 dark:bg-rose-900/50 text-rose-700 dark:text-rose-300">
                  <XCircle className="size-4" />
                </span>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-semibold text-sm text-foreground">
                      Rekap Presensi Ditolak oleh Penanggung Jawab Unit
                    </h4>
                    <Badge variant="outline" className="border-rose-200 dark:border-rose-800/60 bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 text-[10px] font-medium">
                      Ditolak
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Silakan perbaiki data kehadiran langsung pada tabel di bawah atau unggah ulang berkas Excel, lalu ajukan kembali ke Penanggung Jawab Unit.
                  </p>
                </div>
              </div>
              {!isArsip && (
                <Button
                  size="sm"
                  className="gap-1.5 shrink-0"
                  disabled={submittingApproval || periodeTerkunci || barisGagalList.length > 0 || belumLengkap}
                  title={
                    belumLengkap
                      ? "Lengkapi import presensi seluruh pegawai aktif atau nonaktifkan pegawai yang tidak aktif di menu Data Pegawai"
                      : undefined
                  }
                  onClick={() => setConfirmAjukanOpen(true)}
                >
                  {submittingApproval ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                  {submittingApproval ? "Mengajukan..." : "Ajukan Kembali ke PJ Unit"}
                </Button>
              )}
            </div>
            <div className="rounded-lg border border-rose-200/80 dark:border-rose-800/60 bg-background/80 px-3.5 py-2.5 text-xs text-rose-900 dark:text-rose-200">
              <span className="font-semibold">Catatan PJ Unit: </span>
              <span>
                {approvalData?.alasan_penolakan || "Terdapat ketidaksesuaian data presensi. Mohon lakukan perbaikan sebelum diajukan kembali."}
              </span>
            </div>
          </div>
        )}

        {statusApproval === "menunggu_approval" && (
          <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/40 dark:bg-amber-950/20 p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300">
                  <Clock className="size-4" />
                </span>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-semibold text-sm text-foreground">
                      Menunggu Persetujuan Penanggung Jawab Unit
                    </h4>
                    <Badge variant="outline" className="border-amber-200 dark:border-amber-800/60 bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 text-[10px] font-medium">
                      Menunggu Approval
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Rekap absensi <strong>{periode}</strong> (pencairan P1 {labelPencairan(periode)}) sedang menunggu persetujuan PJ Unit. Data presensi terkunci sementara; Anda dapat membatalkan pengajuan jika masih ada perbaikan sebelum disetujui PJ Unit.
                  </p>
                </div>
              </div>
              {!isArsip && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={cancelingApproval || periodeTerkunci}
                  onClick={() => setConfirmBatalOpen(true)}
                  className="shrink-0 bg-background text-xs"
                >
                  {cancelingApproval ? <Loader2 className="size-3.5 animate-spin mr-1.5" /> : null}
                  Batalkan Pengajuan
                </Button>
              )}
            </div>
          </div>
        )}

        {statusApproval === "disetujui" && (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/40 dark:bg-emerald-950/20 p-4">
            <div className="flex items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="size-4" />
              </span>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="font-semibold text-sm text-foreground">
                    Rekap Presensi Telah Disetujui PJ Unit
                  </h4>
                  <Badge variant="outline" className="border-emerald-200 dark:border-emerald-800/60 bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-medium">
                    Disetujui &amp; Siap Hitung
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  Disetujui {approvalData?.approved_by ? `oleh ${approvalData.approved_by}` : ""} {approvalData?.approved_at ? `pada ${approvalData.approved_at}` : ""}. Bendahara unit kini dapat memproses kalkulasi P1.
                </p>
                {approvalData?.catatan_approval && (
                  <p className="text-[11px] italic text-muted-foreground">
                    Catatan PJ Unit: &ldquo;{approvalData.catatan_approval}&rdquo;
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {barisGagalList.length > 0 && (
          <Panel className="space-y-3 border-amber-300 dark:border-amber-700/70 bg-amber-50/60 dark:bg-amber-950/40 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-200">
              <TriangleAlert className="size-4 text-amber-600 dark:text-amber-400" />
              <span>{barisGagalList.length} Baris Presensi Gagal Validasi pada Periode {periode} (Perlu Koreksi Sebelum Perhitungan P1)</span>
            </div>
            <div className="overflow-x-auto rounded-lg border bg-card">
              <table className="w-full min-w-[40rem] text-xs">
                <thead className="bg-muted/50 text-left text-[11px] text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">Baris</th>
                    <th className="px-3 py-2">NIP / Nama</th>
                    <th className="px-3 py-2">Hari Kerja / Hadir / Tidak Hadir / Cuti</th>
                    <th className="px-3 py-2">Alasan Gagal</th>
                    <th className="px-3 py-2">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {barisGagalList.map((bg, i) => (
                    <tr key={i} className="border-t">
                      <td className="px-3 py-2">#{bg.baris}</td>
                      <td className="px-3 py-2"><p className="font-semibold">{bg.nama}</p><p className="text-[10px] text-muted-foreground">{bg.nip || "(NIP kosong)"}</p></td>
                      <td className="px-3 py-2">{bg.hariKerja} HK · {bg.hadir} H · {bg.tidakHadir} TH · {bg.cuti} C</td>
                      <td className="px-3 py-2 text-destructive">{bg.alasan}</td>
                      <td className="px-3 py-2">
                        <Button size="sm" variant="outline" onClick={() => setKoreksi({ baris: bg, isGagal: true })}>Koreksi Baris</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        )}

        <TabBar<"data" | "cuti" | "impor"> segmen aktif={tab} onChange={setTab} tabs={[["data", "Data Presensi"], ["cuti", "Rekap Cuti/Izin"], ["impor", "Riwayat Import"]]} />

        <Panel className="space-y-4 p-4">
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-2.5 py-16 text-muted-foreground">
              <Loader2 className="size-6 animate-spin text-primary" />
              <p className="text-xs font-medium">Memuat data presensi...</p>
            </div>
          ) : tab === "data" && (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative min-w-60 flex-1"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" placeholder="Cari Nama/NIP" value={q} onChange={(e) => setQ(e.target.value)} /></div>
                <Select value={jenisFilter} onValueChange={setJenisFilter}><SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="semua">Semua (Dosen &amp; Tendik)</SelectItem>
                    <SelectItem value="dosen">Dosen (Per Hari)</SelectItem>
                    <SelectItem value="tendik">Tendik (IN / OUT)</SelectItem>
                  </SelectContent>
                </Select>
                <Input className="w-36 text-center" disabled value={periode} aria-label="Periode" />
                <Select value={status} onValueChange={setStatus}><SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="semua">Semua Status</SelectItem>{Object.keys(warnaStatus).map((k) => <SelectItem key={k} value={k}>{k}</SelectItem>)}</SelectContent></Select>
                <PilihanTampilan
                  label="Tampilan rekap absensi"
                  className="ml-auto"
                  nilai={viewMode}
                  onChange={setViewMode}
                  opsi={[
                    { nilai: "ringkasan", label: "Ringkasan Rekap", ikon: "ringkasan", keterangan: "Jumlah hari per status untuk setiap pegawai" },
                    { nilai: "harian", label: "Matriks Harian (Tanggal & IN/OUT)", ikon: "harian", keterangan: "Klik sel tanggal untuk mengedit absensi" },
                    { nilai: "kalender", label: "Kalender per Pegawai", ikon: "kalender", keterangan: "Kalender kehadiran satu pegawai" },
                  ]}
                />
              </div>
              {viewMode === "kalender" ? (
                rows.length === 0 ? (
                  <div className="rounded-lg border py-10 text-center text-xs text-muted-foreground">Tidak ada data yang cocok.</div>
                ) : (
                  <div className="grid gap-4 lg:grid-cols-[18rem_1fr]">
                    <div className="max-h-[34rem] space-y-1 overflow-y-auto rounded-lg border p-1.5">
                      {rows.map(({ r }) => {
                        const raw = r as any
                        const aktifDipilih = barisKalender?.nip === r.nip
                        return (
                          <button
                            key={r.nip}
                            type="button"
                            onClick={() => setNipKalender(r.nip)} aria-pressed={aktifDipilih}
                            className={cn(
                              "w-full cursor-pointer rounded-lg border border-l-4 px-2.5 py-2 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                              aktifDipilih
                                ? "border-primary border-l-primary bg-primary/10 text-primary shadow-xs"
                                : "border-border border-l-transparent bg-card hover:border-primary/40 hover:bg-primary/5"
                            )}
                          >
                            <p className="flex items-center justify-between gap-2">
                              <span className="truncate font-semibold">{r.nama}</span>
                              <span className="flex shrink-0 gap-0.5">
                                {jenisPenandaBulan(raw.penanda_harian).map((p) => (
                                  <span key={p.jenis} title={p.label} className={cn("size-2 rounded-full", GAYA_PENANDA[p.jenis].titik)} />
                                ))}
                              </span>
                            </p>
                            <p className="flex items-center justify-between font-mono text-[10px] text-muted-foreground">
                              <span>{r.nip}</span>
                              <span>{String(raw.jenis || "Dosen").toLowerCase() === "dosen" ? "Dosen" : "Tendik"}</span>
                            </p>
                          </button>
                        )
                      })}
                    </div>

                    {barisKalender && (
                      <div className="space-y-3 rounded-lg border p-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="font-semibold">{barisKalender.nama}</p>
                            <p className="text-[11px] text-muted-foreground">
                              {barisKalender.nip} · Absensi {bulanAbsensiPeriode ? labelBulanAbsensi(bulanAbsensiPeriode) : periode}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-1.5 text-[11px]">
                            {[
                              ["Hari kerja", barisKalender.hariKerja],
                              ["Hadir", barisKalender.hadir],
                              ["Tidak hadir", barisKalender.tidakHadir],
                              ["Cuti/Izin", barisKalender.cuti],
                            ].map(([label, nilai]) => (
                              <span key={String(label)} className="rounded-md border bg-muted/30 px-2 py-0.5">
                                {label}: <strong>{nilai ?? 0}</strong>
                              </span>
                            ))}
                          </div>
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          {editHarianTerkunci
                            ? "Rekap sedang diajukan/disetujui PJ Unit atau periode terkunci — absensi harian tidak dapat diedit."
                            : "Klik tanggal hari kerja untuk mengedit absensi harian. Ringkasan rekap dihitung ulang otomatis."}
                        </p>
                        {barisKalender.daily_cells && Object.keys(barisKalender.daily_cells).length > 0 && bulanAbsensiPeriode ? (
                          <KalenderAbsensi
                            bulanAbsensi={bulanAbsensiPeriode}
                            cells={barisKalender.daily_cells}
                            tampilkanJam={String(barisKalender.jenis || "Dosen").toLowerCase() !== "dosen"}
                            tanggalDipilih={editSel?.baris?.nip === barisKalender.nip ? editSel?.tanggal : undefined}
                            bisaDipilih={(h) => !h.akhirPekan && !editHarianTerkunci && !!barisKalender.id}
                            penanda={(t) => penandaDariServer(barisKalender.penanda_harian?.[t])}
                            onPilih={(h) =>
                              setEditSel({
                                baris: barisKalender,
                                kunci: h.tanggal.slice(8, 10),
                                tanggal: h.tanggal,
                                sel: h.raw,
                                isTendik: String(barisKalender.jenis || "Dosen").toLowerCase() !== "dosen",
                              })
                            }
                          />
                        ) : (
                          <div className="rounded-lg border border-dashed py-10 text-center text-xs text-muted-foreground">
                            Rincian harian pegawai ini belum tersedia. Unggah ulang berkas Excel harian untuk periode ini.
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )
              ) : viewMode === "harian" ? (
                dailyDateCols.length === 0 ? (
                  <div className="rounded-lg border py-10 text-center text-xs text-muted-foreground">
                    Data matriks harian per tanggal belum tersedia. Silakan unggah ulang berkas Excel harian pada periode ini untuk melihat rincian tanggal dan jam IN/OUT.
                  </div>
                ) : (
                  <div className="space-y-2">
                  <p className="text-[11px] text-muted-foreground">
                    {terkunciApproval || periodeTerkunci
                      ? "Rekap sedang diajukan/disetujui PJ Unit atau periode terkunci — absensi harian tidak dapat diedit."
                      : "Klik sel tanggal (hari kerja) untuk mengedit absensi harian. Ringkasan rekap dihitung ulang otomatis."}
                  </p>
                  <div className="overflow-x-auto rounded-lg border">
                    <table className="w-full min-w-max text-[11px]">
                      <thead className="bg-muted/50 text-muted-foreground">
                        <tr>
                          <th className="sticky left-0 z-10 bg-muted/95 px-3 py-2.5 text-left font-medium min-w-48 border-r">Pegawai</th>
                          <th className="px-2.5 py-2.5 text-center font-medium whitespace-nowrap border-r">Jenis</th>
                          {dailyDateCols.map((dKey) => (
                            <th key={dKey} className="px-2 py-2.5 text-center font-medium whitespace-nowrap min-w-20 border-r last:border-r-0">
                              {dKey.replace(/\b([a-z])/g, (m) => m.toUpperCase())}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {rows.length === 0 ? (
                          <tr>
                            <td colSpan={2 + dailyDateCols.length} className="py-10 text-center text-muted-foreground">
                              Tidak ada data yang cocok.
                            </td>
                          </tr>
                        ) : (
                          rows.map(({ r }) => {
                            const rawRow = r as any
                            const isRowDosen = String(rawRow.jenis || "Dosen").toLowerCase() === "dosen"
                            const cells: Record<string, string> = rawRow.daily_cells || {}
                            return (
                              <tr key={r.nip} className="border-t odd:bg-muted/15">
                                <td className="sticky left-0 z-10 bg-card px-3 py-2 border-r">
                                  <p className="font-semibold text-foreground truncate max-w-44">{r.nama}</p>
                                  <p className="font-mono text-[10px] text-muted-foreground">{r.nip}</p>
                                </td>
                                <td className="px-2.5 py-2 text-center border-r">
                                  <Badge variant="outline" className={isRowDosen ? "border-slate-200 dark:border-border bg-slate-100 dark:bg-muted text-slate-700 dark:text-slate-200 text-[10px]" : "border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 text-[10px]"}>
                                    {isRowDosen ? "Dosen" : "Tendik"}
                                  </Badge>
                                </td>
                                {dailyDateCols.map((dKey) => {
                                  const rawVal = (cells[dKey] ?? "-").trim()
                                  const bulanAbsensi = bulanDariKunci(dKey, labelKeKodePeriode(periode))
                                  const tanggal = bulanAbsensi ? tanggalDariKunci(dKey, bulanAbsensi) : ""
                                  const hariDalamPekan = tanggal ? new Date(`${tanggal}T00:00:00`).getDay() : 0
                                  const bisaEdit = !!tanggal && hariDalamPekan !== 0 && hariDalamPekan !== 6 && !terkunciApproval && !periodeTerkunci && !!rawRow.id
                                  const upper = rawVal.toUpperCase()
                                  const isOff = upper.startsWith("OFF") || rawVal === "-"
                                  const isAbsent = upper === "A" || upper === "TD"
                                  const isLeave = ["C", "I", "S"].includes(upper)
                                  const isDl = upper === "DL"
                                  return (
                                    <td
                                      key={dKey}
                                      className={cn(
                                        "px-1.5 py-1.5 text-center align-middle border-r last:border-r-0 whitespace-pre-line font-mono text-[10px] leading-tight",
                                        bisaEdit && "cursor-pointer hover:outline hover:outline-2 hover:-outline-offset-2 hover:outline-primary/60",
                                        isOff ? "text-muted-foreground/60 bg-muted/20"
                                          : isAbsent ? "bg-rose-50/70 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-semibold"
                                          : isLeave ? "bg-amber-50/60 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 font-semibold"
                                          : isDl ? "bg-emerald-50/60 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 font-semibold"
                                          : "text-foreground"
                                      )}
                                      title={bisaEdit ? "Klik untuk mengedit absensi tanggal ini" : undefined}
                                      onClick={bisaEdit ? () => setEditSel({ baris: rawRow, kunci: dKey, tanggal, sel: cells[dKey] ?? "", isTendik: !isRowDosen }) : undefined}
                                    >
                                      {tampilSel(rawVal)}
                                    </td>
                                  )
                                })}
                              </tr>
                            )
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                  </div>
                )
              ) : (
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full min-w-[74rem] text-xs">
                  <thead className="bg-muted/50 text-[11px] text-muted-foreground">
                    <tr>
                      {[
                        "Nomor Pegawai / Nama",
                        "Jenis & Status",
                        "Pola Kehadiran",
                        "Hari Kerja",
                        "Hadir",
                        "Tidak Hadir",
                        "Cuti/Izin",
                        "TL (1–6)",
                        "PSW (1–6)",
                        "Jam Lembur",
                        "Pot. Kehadiran",
                        "Status Validasi",
                        "Aksi",
                      ].map(th)}
                    </tr>
                  </thead>
                  <tbody>
                    {!loading && rows.length === 0 && (
                      <tr><td colSpan={13} className="py-10 text-center text-muted-foreground">Tidak ada data yang cocok.</td></tr>
                    )}
                    {rows.map(({ r, pot, status: st }) => {
                      const rawRow = r as any
                      const isRowDosen = String(rawRow.jenis || "Dosen").toLowerCase() === "dosen"
                      const tlArr: number[] = Array.isArray(rawRow.tl) ? rawRow.tl : [0, 0, 0, 0, 0, 0]
                      const pswArr: number[] = Array.isArray(rawRow.psw) ? rawRow.psw : [0, 0, 0, 0, 0, 0]
                      const tlNonZero = tlArr.map((v, i) => (v > 0 ? `TL.${i + 1}:${v}` : null)).filter(Boolean)
                      const pswNonZero = pswArr.map((v, i) => (v > 0 ? `PSW.${i + 1}:${v}` : null)).filter(Boolean)
                      return (
                        <tr key={r.nip} className="border-t text-center odd:bg-muted/20">
                          <td className="px-4 py-3 text-left">
                            <p className="font-semibold text-foreground">{r.nama}</p>
                            <p className="font-mono text-[10px] text-muted-foreground">{r.nip}</p>
                            {rawRow.dikoreksi && rawRow.alasan_koreksi && (
                              <p className="mt-1 inline-block rounded border border-border bg-muted/40 px-1.5 py-0.5 text-[10px] text-muted-foreground">
                                <span className="font-medium text-foreground">Koreksi:</span> {rawRow.alasan_koreksi}
                              </p>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            <Badge variant="outline" className={isRowDosen ? "border-slate-200 dark:border-border bg-slate-100 dark:bg-muted text-slate-700 dark:text-slate-200 text-[10px] font-medium" : "border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 text-[10px] font-medium"}>
                              {isRowDosen ? "Dosen" : "Tendik"}
                            </Badge>
                            <p className="text-[10px] text-muted-foreground mt-0.5">{rawRow.status_kepegawaian || "PNS"}</p>
                          </td>
                          <td className="px-3 py-3">
                            {isRowDosen ? (
                              <span className="text-[11px] text-muted-foreground">Per Hari (Non-IN/OUT)</span>
                            ) : (
                              <span className="text-[11px] font-medium text-emerald-800 dark:text-emerald-200">
                                IN/OUT ({tlNonZero.length + pswNonZero.length > 0 ? "Ada TL/PSW" : "Tepat Waktu"})
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3 tabular-nums">{r.hariKerja}</td>
                          <td className="px-3 py-3 tabular-nums font-medium">{r.hadir}</td>
                          <td className="px-3 py-3 tabular-nums">{r.tidakHadir}</td>
                          <td className="px-3 py-3 tabular-nums">{r.cuti}</td>
                          <td className="px-3 py-3">
                            {isRowDosen ? (
                              <span className="text-muted-foreground">—</span>
                            ) : tlNonZero.length > 0 ? (
                              <div className="flex flex-wrap justify-center gap-1">
                                {tlNonZero.map((txt) => (
                                  <Badge key={txt} variant="outline" className="border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 font-mono text-[10px] px-1.5">
                                    {txt}
                                  </Badge>
                                ))}
                              </div>
                            ) : (
                              <span className="text-muted-foreground font-mono text-[11px]">0</span>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            {isRowDosen ? (
                              <span className="text-muted-foreground">—</span>
                            ) : pswNonZero.length > 0 ? (
                              <div className="flex flex-wrap justify-center gap-1">
                                {pswNonZero.map((txt) => (
                                  <Badge key={txt} variant="outline" className="border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 font-mono text-[10px] px-1.5">
                                    {txt}
                                  </Badge>
                                ))}
                              </div>
                            ) : (
                              <span className="text-muted-foreground font-mono text-[11px]">0</span>
                            )}
                          </td>
                          <td
                            className="px-3 py-3 tabular-nums"
                            title={isRowDosen ? undefined : `Hari normal ${rawRow.lembur_normal ?? "00:00"} · Hari libur ${rawRow.lembur_libur ?? "00:00"} (hari kerja: setelah 16:00 maks. 4 jam/hari; hari libur: maks. 8 jam/hari)`}
                          >
                            {isRowDosen || !rawRow.lembur_total || rawRow.lembur_total === "00:00" ? (
                              <span className="text-muted-foreground">—</span>
                            ) : (
                              <span className="font-mono font-medium">{rawRow.lembur_total}</span>
                            )}
                          </td>
                          <td className="px-3 py-3 font-medium tabular-nums">{persenStr(pot)}</td>
                          <td className="px-3 py-3"><Badge variant="outline" className={cn(warnaStatus[st])}>{st}</Badge></td>
                          <td className="px-3 py-3"><Button variant="outline" size="sm" disabled={terkunciApproval || periodeTerkunci} onClick={() => setKoreksi({ baris: r, isGagal: false })}>Edit</Button></td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              )}
              <div className="flex justify-between text-[11px] text-muted-foreground"><span>{rows.length} data ditampilkan · sesuai pencarian dan filter</span><span>Halaman 1 dari 1</span></div>
            </>
          )}

          {!loading && tab === "cuti" && (
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full min-w-[44rem] text-xs">
                <thead className="bg-muted/50 text-[11px] text-muted-foreground">
                  <tr>{["NIP / Nama", "Jenis Cuti / Izin", "Tanggal Tercatat", "Durasi", "Tarif Potongan", "Status Rekap"].map(th)}</tr>
                </thead>
                <tbody>
                  {daftarCuti.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-muted-foreground">
                        Tidak ada data cuti atau izin pada periode ini.
                      </td>
                    </tr>
                  ) : (
                    daftarCuti.map((c: any, idx: number) => (
                      <tr key={c.nip + c.jenis + idx} className="border-t text-center odd:bg-muted/20">
                        <td className="px-4 py-3 text-left">
                          <p className="font-semibold">{c.nama}</p>
                          <p className="font-mono text-[10px] text-muted-foreground">{c.nip}</p>
                        </td>
                        <td className="px-4 py-3 font-medium">{c.jenis}</td>
                        <td className="px-4 py-3 text-muted-foreground">{c.tanggal_tercatat || "-"}</td>
                        <td className="px-4 py-3 tabular-nums">{c.durasi}</td>
                        <td className="px-4 py-3 font-mono text-[11px] text-muted-foreground">{c.tarif_potongan || "-"}</td>
                        <td className="px-4 py-3">
                          <Badge
                            variant="outline"
                            className={
                              c.status === "Disetujui PJ Unit"
                                ? "border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200"
                                : c.status === "Ditolak PJ Unit"
                                ? "border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200"
                                : "border-slate-200 dark:border-border bg-slate-100 dark:bg-muted text-slate-700 dark:text-slate-200"
                            }
                          >
                            {c.status || "Draft"}
                          </Badge>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {!loading && tab === "impor" && (
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full min-w-[48rem] text-xs">
                <thead className="bg-muted/50 text-[11px] text-muted-foreground">
                  <tr>{["Periode", "Jenis", "Berkas", "Jumlah Pegawai", "Diunggah Oleh", "Status", "Approval PJ Unit", "Waktu"].map(th)}</tr>
                </thead>
                <tbody>
                  {daftarRiwayatImpor.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-muted-foreground">
                        Belum ada riwayat impor pada unit ini.
                      </td>
                    </tr>
                  ) : (
                    daftarRiwayatImpor.map((i: any, n: number) => {
                      const stApp = i.status_approval || "draft"
                      return (
                        <tr key={n} className="border-t text-center odd:bg-muted/20">
                          <td className="px-4 py-3 text-left font-medium">{i.periode}</td>
                          <td className="px-4 py-3">
                            <Badge variant="outline" className={String(i.jenis).toLowerCase() === "tendik" ? "border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 text-[10px]" : "border-slate-200 dark:border-border bg-slate-100 dark:bg-muted text-slate-700 dark:text-slate-200 text-[10px]"}>
                              {i.jenis || "Dosen"}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px]">{i.file}</td>
                          <td className="px-4 py-3 tabular-nums">{i.pegawai}</td>
                          <td className="px-4 py-3">{i.oleh}</td>
                          <td className="px-4 py-3">
                            <Badge variant="outline" className="border-emerald-200 dark:border-emerald-800/60 bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200">
                              {i.status || "Berhasil"}
                            </Badge>
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant="outline" className={cn(
                              stApp === "disetujui" ? "border-emerald-300 dark:border-emerald-700/70 bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200" :
                                stApp === "ditolak" ? "border-red-300 dark:border-red-700/70 bg-red-100 dark:bg-red-900/40 text-red-800 dark:text-red-200" :
                                  stApp === "menunggu_approval" ? "border-amber-300 dark:border-amber-700/70 bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200" :
                                    "border-slate-300 dark:border-border bg-slate-100 dark:bg-muted text-slate-800 dark:text-slate-100"
                            )}>
                              {stApp === "disetujui" ? "Disetujui" :
                                stApp === "ditolak" ? "Ditolak" :
                                  stApp === "menunggu_approval" ? "Menunggu" :
                                    "Draft"}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{i.waktu || "-"}</td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      {!isArsip && editSel && <HarianDialog edit={editSel} onClose={() => setEditSel(null)} onSuccess={fetchPresensi} />}
      {!isArsip && koreksi && <KoreksiDialog baris={koreksi.baris} periode={periode} reportId={reportIdAktif} isBarisGagal={koreksi.isGagal} onClose={() => setKoreksi(null)} onSuccess={fetchPresensi} />}
      
      {impor && (
        <ImporDialog
          defaultPeriode={periode}
          daftarPeriode={daftarPeriode}
          jenisPegawai={impor}
          onClose={() => setImpor(false)}
          onSelesai={(p) => {
            setImpor(false)
            setPeriode(p)
            fetchPresensi()
          }}
        />
      )}

      <Dialog open={confirmAjukanOpen} onOpenChange={setConfirmAjukanOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Ajukan Rekap Absensi ke PJ Unit?</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 text-xs text-muted-foreground">
            <p>
              Rekap absensi <strong className="text-foreground">{periode}</strong> (pencairan P1 {labelPencairan(periode)}) akan dikirim ke Penanggung Jawab Unit untuk diperiksa dan disahkan.
            </p>
            <p>
              Setelah diajukan, data presensi dan import ulang akan <strong>dikunci sementara</strong> hingga disetujui PJ Unit atau Anda membatalkan pengajuan.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setConfirmAjukanOpen(false)} disabled={submittingApproval}>
              Batal
            </Button>
            <Button size="sm" onClick={handleAjukanApproval} disabled={submittingApproval} className="gap-1.5">
              {submittingApproval ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />}
              {submittingApproval ? "Mengajukan..." : "Ya, Ajukan Sekarang"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmBatalOpen} onOpenChange={setConfirmBatalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Batalkan Pengajuan Rekap Absensi?</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 text-xs text-muted-foreground">
            <p>
              Pengajuan rekap absensi <strong className="text-foreground">{periode}</strong> akan ditarik kembali dan statusnya dikembalikan menjadi <strong>Draft</strong>.
            </p>
            <p>
              Setelah dibatalkan, Anda dapat melakukan koreksi atau import ulang berkas presensi sebelum mengajukannya kembali ke PJ Unit.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setConfirmBatalOpen(false)} disabled={cancelingApproval}>
              Tutup
            </Button>
            <Button variant="destructive" size="sm" onClick={handleBatalkanApproval} disabled={cancelingApproval}>
              {cancelingApproval ? <Loader2 className="size-3.5 animate-spin mr-1.5" /> : null}
              {cancelingApproval ? "Membatalkan..." : "Ya, Batalkan Pengajuan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
