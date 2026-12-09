import { useEffect, useMemo, useState } from "react"
import { CalendarClock, CheckCircle2, Clock, Download, Loader2, Lock, Plus, Printer, RefreshCw, Search, TriangleAlert, XCircle } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { AreaTeks, Bidang, Dropzone, TabBar } from "@/components/kepegawaian/ui"
import { PageHeading, Panel } from "@/components/pegawai/shared"
import { usePeriodeKepeg } from "@/layouts/KepegawaianShell"
import { REKAP_CUTI, hitungPresensi, statusHukuman, type BarisPresensi } from "@/types/kepegawaian"
import { persenStr } from "@/types/bendahara"
import { imporPresensi, koreksiPresensi, useKepeg } from "@/data/store-kepegawaian"
import { kepegawaianService } from "@/services/kepegawaianService"
import { buatDaftarPeriode } from "@/lib/periode"
import { cn } from "@/lib/utils"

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
  Valid: "border-emerald-200 bg-emerald-100 text-emerald-800",
  "Tidak Layak Bayar": "border-red-200 bg-red-100 text-red-800",
  "Hukuman Aktif": "border-amber-200 bg-amber-100 text-amber-800",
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
          tl: tl.map(angka),
          psw: psw.map(angka),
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
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl!">
        <DialogHeader><DialogTitle>{isBarisGagal ? "Koreksi Baris Presensi Gagal" : "Koreksi Data Presensi"}</DialogTitle></DialogHeader>
        <div className="space-y-4">
          {isBarisGagal ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Bidang label="NIP Pegawai (koreksi jika salah)"><Input value={nip} onChange={(e) => setNip(e.target.value)} /></Bidang>
              <Bidang label="Nama pada baris impor"><Input value={baris.nama} disabled /></Bidang>
            </div>
          ) : (
            <Bidang label="Pegawai"><Input value={baris.nama} disabled /></Bidang>
          )}
          <div className="grid gap-3 sm:grid-cols-4">
            <Bidang label="Hari Kerja"><Input type="number" min={0} value={hk} onChange={(e) => setHk(e.target.value)} /></Bidang>
            <Bidang label="Hari Hadir"><Input type="number" min={0} value={hadir} onChange={(e) => setHadir(e.target.value)} /></Bidang>
            <Bidang label="Tidak Hadir"><Input type="number" min={0} value={tidak} onChange={(e) => setTidak(e.target.value)} /></Bidang>
            <Bidang label="Cuti/Izin Resmi"><Input type="number" min={0} value={cuti} onChange={(e) => setCuti(e.target.value)} /></Bidang>
          </div>
          {!isBarisGagal && (
            <>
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
              <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
                <p className="text-xs font-semibold text-foreground">Keterlambatan (TL.1 – TL.6)</p>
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
                <p className="text-xs font-semibold text-foreground">Pulang Sebelum Waktunya (PSW.1 – PSW.6)</p>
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
            </>
          )}
          <Bidang label="Alasan Koreksi"><AreaTeks rows={3} value={alasan} onChange={(e) => setAlasan(e.target.value)} placeholder="Tuliskan alasan koreksi secara rinci ..." /></Bidang>
          {galat && <p className="text-xs text-destructive">{galat}</p>}
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose} disabled={saving}>Batal</Button><Button onClick={simpan} disabled={saving}>{saving ? "Menyimpan..." : "Simpan Koreksi"}</Button></DialogFooter>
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
  const [periode, setPeriode] = useState(defaultObj ? defaultObj.label : terbukaPertama)
  const [berkas, setBerkas] = useState<string | null>(null)
  const [fileObj, setFileObj] = useState<File | undefined>(undefined)
  const [saving, setSaving] = useState(false)
  const [loadingTemplate, setLoadingTemplate] = useState(false)
  const [previewData, setPreviewData] = useState<any>(null)
  const [showPreview, setShowPreview] = useState(false)
  const periodeDipilih = daftarPeriode.find((p) => p.label === periode)

  const gunakanTemplateContoh = async () => {
    setLoadingTemplate(true)
    try {
      const response = await kepegawaianService.downloadTemplateExcel(jenisPegawai)
      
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
    setSaving(true)
    try {
      const res = await kepegawaianService.previewImportPresensi({
        periode,
        file: fileObj,
      })
      setPreviewData(res)
      setShowPreview(true)
      if (res.invalid_count > 0) {
        toast.warning(`Ditemukan ${res.invalid_count} baris dengan error. Periksa preview sebelum melanjutkan.`)
      } else {
        toast.success(`Preview berhasil! Semua ${res.valid_count} baris valid.`)
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message
      toast.error(msg || "Gagal melakukan preview.")
    } finally {
      setSaving(false)
    }
  }

  async function prosesImpor() {
    if (!periode || !berkas) return
    setSaving(true)
    try {
      const res = await kepegawaianService.importPresensi({
        periode,
        file: fileObj,
        nama_file: berkas,
      })
      imporPresensi(periode, berkas)
      toast.success(res?.message || "Import presensi berhasil.")
      onSelesai(periode)
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.response?.data?.errors?.file?.[0]
      if (msg) {
        toast.error(msg)
      } else {
        imporPresensi(periode, berkas)
        toast.success("Import berhasil (mode lokal).")
        onSelesai(periode)
      }
    } finally {
      setSaving(false)
    }
  }

  const judulJenis = jenisPegawai === "dosen" ? "Dosen" : "Tendik"

  if (showPreview && previewData) {
    return (
      <Dialog open onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-5xl">
          <DialogHeader>
            <DialogTitle>Preview Import — {judulJenis}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4 rounded-lg border bg-muted/30 p-4">
              <div>
                <p className="text-xs text-muted-foreground">File</p>
                <p className="font-semibold text-sm">{previewData.nama_file}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Format</p>
                <p className="font-semibold text-sm">{previewData.format_type === 'daily_attendance' ? 'Daily Attendance' : 'Summary'}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Total Baris</p>
                <p className="font-semibold text-sm">{previewData.total_rows}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Valid / Invalid</p>
                <p className="font-semibold text-sm">
                  <span className="text-green-600">{previewData.valid_count}</span> / <span className="text-red-600">{previewData.invalid_count}</span>
                </p>
              </div>
            </div>

            {previewData.invalid_count > 0 && (
              <div className="rounded-lg border border-red-300 bg-red-50 p-3">
                <p className="text-sm font-semibold text-red-900">⚠️ {previewData.message}</p>
              </div>
            )}

            {previewData.can_proceed && (
              <div className="rounded-lg border border-green-300 bg-green-50 p-3">
                <p className="text-sm font-semibold text-green-900">✓ {previewData.message}</p>
              </div>
            )}

            <div className="max-h-[400px] overflow-auto rounded-lg border">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-muted/80 text-left">
                  <tr>
                    <th className="px-2 py-2 w-12">Baris</th>
                    <th className="px-2 py-2 w-32">NIP</th>
                    <th className="px-2 py-2">Nama</th>
                    <th className="px-2 py-2 w-16 text-center">HK</th>
                    <th className="px-2 py-2 w-16 text-center">Hadir</th>
                    <th className="px-2 py-2 w-16 text-center">TH</th>
                    <th className="px-2 py-2 w-16 text-center">Cuti</th>
                    <th className="px-2 py-2 w-20 text-center">Status</th>
                    <th className="px-2 py-2">Error</th>
                  </tr>
                </thead>
                <tbody>
                  {previewData.data.map((row: any) => (
                    <tr key={row.baris} className={cn("border-t", row.status === 'invalid' && "bg-red-50")}>
                      <td className="px-2 py-1.5">{row.baris}</td>
                      <td className="px-2 py-1.5 font-mono text-[10px]">{row.nip}</td>
                      <td className="px-2 py-1.5">{row.nama}</td>
                      <td className="px-2 py-1.5 text-center">{row.hari_kerja}</td>
                      <td className="px-2 py-1.5 text-center">{row.hadir}</td>
                      <td className="px-2 py-1.5 text-center">{row.tidak_hadir}</td>
                      <td className="px-2 py-1.5 text-center">{row.cuti}</td>
                      <td className="px-2 py-1.5 text-center">
                        {row.status === 'valid' ? (
                          <span className="text-green-600 font-semibold">✓</span>
                        ) : (
                          <span className="text-red-600 font-semibold">✗</span>
                        )}
                      </td>
                      <td className="px-2 py-1.5 text-red-600">{row.errors?.join(', ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setShowPreview(false)}>
              Kembali Edit
            </Button>
            <Button 
              disabled={!previewData.can_proceed || saving} 
              onClick={prosesImpor}
            >
              {saving ? "Menyimpan..." : `Simpan ${previewData.valid_count} Baris`}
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
          <div className="rounded-md border border-sky-200 bg-sky-50 px-3 py-2">
            <p className="text-xs font-semibold text-sky-900">
              Jenis Pegawai: <span className="font-bold">{judulJenis}</span>
            </p>
            <p className="text-xs text-sky-700 mt-1">
              {jenisPegawai === "dosen" 
                ? "Data presensi akan diimpor untuk pegawai dengan jenis Dosen (tenaga pendidik)"
                : "Data presensi akan diimpor untuk pegawai dengan jenis Tendik (tenaga kependidikan)"}
            </p>
          </div>
          <Bidang
            label="Periode *"
            hint={periodeDipilih?.jadwal_input ? `Jadwal input: ${periodeDipilih.jadwal_input}` : `Maksimal hingga bulan berjalan (${DAFTAR_PERIODE[0]})`}
          >
            <Select value={periode} onValueChange={setPeriode}>
              <SelectTrigger className="w-full"><SelectValue placeholder="Pilih periode" /></SelectTrigger>
              <SelectContent>
                {daftarPeriode.map((p) => (
                  <SelectItem
                    key={p.label}
                    value={p.label}
                    disabled={p.terkunci}
                    className={p.terkunci ? "text-muted-foreground opacity-50" : undefined}
                  >
                    {p.label}{p.terkunci ? " (Terkunci — P1 Selesai)" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Bidang>
          <p className="rounded-md bg-sky-50 px-3 py-2 text-center text-xs font-semibold text-sky-700">Pastikan format file sesuai template (.csv / .xlsx). Kolom wajib: NIP, Nama, Hari Kerja, Hadir, Tidak Hadir, Cuti, Izin.</p>
          <Bidang label="File CSV / Excel (.csv, .xlsx) *">
            <Dropzone
              nama={berkas} 
              onFile={(f) => { setBerkas(f.name); setFileObj(f) }} 
              onHapus={() => { setBerkas(null); setFileObj(undefined) }} 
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
          <Button variant="outline" onClick={onClose} disabled={saving}>Batal</Button>
          <Button variant="secondary" disabled={!periode || !berkas || saving} onClick={handlePreview}>
            {saving ? "Loading..." : "Preview Data"}
          </Button>
          <Button disabled={!periode || !berkas || saving} onClick={prosesImpor}>{saving ? "Mengimpor..." : "Langsung Import"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default function PresensiCutiPage() {
  const s = useKepeg()
  const { periode: periodeDefault } = usePeriodeKepeg()
  const [periode, setPeriode] = useState(
    DAFTAR_PERIODE.includes(periodeDefault) ? periodeDefault : DAFTAR_PERIODE[0]
  )
  const [tab, setTab] = useState<"data" | "cuti" | "impor">("data")
  const [q, setQ] = useState("")
  const [status, setStatus] = useState("semua")
  const [koreksi, setKoreksi] = useState<{ baris: any; isGagal?: boolean } | null>(null)
  const [impor, setImpor] = useState<"dosen" | "tendik" | false>(false)
  const [exportingExcel, setExportingExcel] = useState(false)
  const [printingPdf, setPrintingPdf] = useState(false)
  const [apiData, setApiData] = useState<any | null>(null)

  const fetchPresensi = async () => {
    try {
      const res = await kepegawaianService.getPresensi({ periode })
      setApiData(res)
      if (Array.isArray(res?.daftar_periode) && res.daftar_periode.length > 0) {
        const saatIni = res.daftar_periode.find((p: PeriodeOpsi) => p.label === periode)
        const terbuka = res.daftar_periode.find((p: PeriodeOpsi) => !p.terkunci)
        if (saatIni?.terkunci && terbuka && terbuka.label !== periode) {
          setPeriode(terbuka.label)
        }
      }
    } catch {
      setApiData(null)
    }
  }

  useEffect(() => {
    fetchPresensi()
  }, [periode])

  const aktifHukuman = useMemo(() => new Set(s.hukuman.filter((h) => statusHukuman(h) === "Aktif").map((h) => h.nip)), [s.hukuman])
  const daftarPresensi: BarisPresensi[] = apiData?.data || s.presensi
  const daftarCuti = apiData?.rekap_cuti?.length ? apiData.rekap_cuti : REKAP_CUTI
  const daftarRiwayatImpor = apiData?.riwayat_impor?.length ? apiData.riwayat_impor : s.riwayatImpor
  const barisGagalList: any[] = apiData?.baris_gagal || []
  const reportIdAktif: number | undefined = apiData?.report_id
  const approvalData = apiData?.approval
  const statusApproval: string = approvalData?.status || "draft"
  const daftarPeriode: PeriodeOpsi[] = useMemo(() => {
    if (Array.isArray(apiData?.daftar_periode) && apiData.daftar_periode.length > 0) {
      return apiData.daftar_periode
    }
    return DAFTAR_PERIODE.map((label) => ({ kode: label, label, terkunci: false }))
  }, [apiData?.daftar_periode])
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
      .filter((x) => status === "semua" || x.status === status),
    [daftarPresensi, aktifHukuman, q, status]
  )
  const th = (h: string) => <th key={h} className="px-4 py-3 text-center font-medium first:text-left">{h}</th>

  return (
    <>
      <PageHeading
        title={`Presensi & Cuti / Izin — Periode ${periode}`}
        desc={`Rekap presensi & cuti/izin bulanan yang digunakan sebagai dasar perhitungan P1 periode ${periode}. Data ini akan divalidasi oleh Penanggung Jawab Unit sebelum perhitungan dimulai.`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Select value={periode} onValueChange={setPeriode}>
              <SelectTrigger className="w-52 text-xs">
                <SelectValue placeholder="Pilih periode P1" />
              </SelectTrigger>
              <SelectContent>
                {daftarPeriode.map((p) => (
                  <SelectItem
                    key={p.label}
                    value={p.label}
                    disabled={p.terkunci}
                    className={p.terkunci ? "text-muted-foreground opacity-50" : undefined}
                  >
                    P1: {p.label}{p.terkunci ? " (Terkunci)" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" disabled={exportingExcel} onClick={handleExportExcel}>
              {exportingExcel ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
              {exportingExcel ? "Mengekspor..." : "Ekspor Excel"}
            </Button>
            <Button variant="outline" disabled={printingPdf} onClick={handleCetakPdf}>
              {printingPdf ? <Loader2 className="size-4 animate-spin" /> : <Printer className="size-4" />}
              {printingPdf ? "Menyiapkan..." : "Cetak"}
            </Button>
            <Button disabled={periodeTerkunci} onClick={() => setImpor("dosen")} title={periodeTerkunci ? (periodeStatus?.alasan_kunci || "Periode terkunci") : undefined}>
              {periodeTerkunci ? <Lock className="size-4" /> : <Plus className="size-4" />}
              Import Presensi Dosen
            </Button>
            <Button disabled={periodeTerkunci} onClick={() => setImpor("tendik")} title={periodeTerkunci ? (periodeStatus?.alasan_kunci || "Periode terkunci") : undefined}>
              {periodeTerkunci ? <Lock className="size-4" /> : <Plus className="size-4" />}
              Import Presensi Tendik
            </Button>
          </div>
        }
      />
      <div className="space-y-5">
        {periodeStatus?.jadwal_input && (
          <div className={cn(
            "flex flex-wrap items-center justify-between gap-2 rounded-lg border px-4 py-2.5 text-xs",
            periodeTerkunci
              ? "border-slate-300 bg-slate-100/80 text-slate-700"
              : "border-sky-200 bg-sky-50/70 text-sky-900"
          )}>
            <div className="flex items-center gap-2">
              {periodeTerkunci ? <Lock className="size-4 shrink-0 text-slate-500" /> : <CalendarClock className="size-4 shrink-0 text-sky-700" />}
              <span>
                {periodeTerkunci
                  ? <>Periode <strong>{periode}</strong> terkunci ({periodeStatus.alasan_kunci || "Pengajuan P1 & amprah telah selesai"}). Hubungi <strong>UPT Remunerasi</strong> jika perlu membuka kunci kembali.</>
                  : <><strong>Jadwal Periode {periode}:</strong> {periodeStatus.jadwal_input}.</>}
              </span>
            </div>
            {periodeStatus.dibuka_upt && (
              <Badge variant="outline" className="border-sky-300 bg-white text-sky-800">
                Dibuka oleh UPT Remunerasi
              </Badge>
            )}
          </div>
        )}
        {/* Banner Status Approval PJ Unit */}
        {statusApproval === "ditolak" && (
          <div className="rounded-xl border border-red-300 bg-red-50/80 p-4 shadow-xs dark:border-red-900/60 dark:bg-red-950/30">
            <div className="flex items-start gap-3">
              <XCircle className="mt-0.5 size-5 shrink-0 text-red-600 dark:text-red-400" />
              <div className="flex-1 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-semibold text-sm text-red-900 dark:text-red-200">
                    Rekap Presensi Ditolak oleh Penanggung Jawab Unit
                  </h4>
                  <Badge variant="outline" className="border-red-300 bg-red-100 text-red-800 font-semibold">
                    Status: Ditolak
                  </Badge>
                </div>
                <div className="rounded-lg border border-red-200 bg-white/80 p-3 text-xs text-red-900 dark:border-red-900/40 dark:bg-red-950/50 dark:text-red-200">
                  <p className="font-semibold text-[11px] uppercase tracking-wider text-red-700 dark:text-red-300">
                    Catatan Alasan Penolakan:
                  </p>
                  <p className="mt-1">
                    {approvalData?.alasan_penolakan || "Terdapat ketidaksesuaian data presensi. Mohon lakukan perbaikan dan unggah ulang berkas rekap presensi."}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-red-800 dark:text-red-300">
                  <span>Perhitungan P1 oleh Bendahara diblokir hingga berkas diperbaiki dan disetujui ulang.</span>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="destructive"
                      className="gap-2"
                      onClick={() => setImpor("dosen")}
                    >
                      <RefreshCw className="size-3.5" />
                      Perbaiki Presensi Dosen
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      className="gap-2"
                      onClick={() => setImpor("tendik")}
                    >
                      <RefreshCw className="size-3.5" />
                      Perbaiki Presensi Tendik
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {statusApproval === "menunggu_approval" && (
          <div className="rounded-xl border border-amber-300 bg-amber-50/80 p-4 shadow-xs dark:border-amber-900/60 dark:bg-amber-950/30">
            <div className="flex items-start gap-3">
              <Clock className="mt-0.5 size-5 shrink-0 text-amber-600 dark:text-amber-400" />
              <div className="flex-1 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-semibold text-sm text-amber-900 dark:text-amber-200">
                    Menunggu Persetujuan Penanggung Jawab Unit
                  </h4>
                  <Badge variant="outline" className="border-amber-300 bg-amber-100 text-amber-800 font-semibold">
                    Menunggu Approval
                  </Badge>
                </div>
                <p className="text-xs text-amber-800 dark:text-amber-300">
                  Data rekap presensi periode <strong>{periode}</strong> telah berhasil divalidasi. Perhitungan P1 oleh Bendahara saat ini <strong>terkunci</strong> hingga disetujui oleh Penanggung Jawab Unit.
                </p>
              </div>
            </div>
          </div>
        )}

        {statusApproval === "disetujui" && (
          <div className="rounded-xl border border-emerald-300 bg-emerald-50/80 p-4 shadow-xs dark:border-emerald-900/60 dark:bg-emerald-950/30">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div className="flex-1 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-semibold text-sm text-emerald-900 dark:text-emerald-200">
                    Rekap Presensi Telah Disetujui PJ Unit
                  </h4>
                  <Badge variant="outline" className="border-emerald-300 bg-emerald-100 text-emerald-800 font-semibold">
                    Disetujui & Siap Hitung
                  </Badge>
                </div>
                <p className="text-xs text-emerald-800 dark:text-emerald-300">
                  Disetujui {approvalData?.approved_by ? `oleh ${approvalData.approved_by}` : ""} {approvalData?.approved_at ? `pada ${approvalData.approved_at}` : ""}. Bendahara unit kini telah diizinkan memproses kalkulasi P1.
                </p>
                {approvalData?.catatan_approval && (
                  <p className="text-[11px] italic text-emerald-700 dark:text-emerald-400">
                    Catatan PJ Unit: &ldquo;{approvalData.catatan_approval}&rdquo;
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {barisGagalList.length > 0 && (
          <Panel className="space-y-3 border-amber-300 bg-amber-50/60 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
              <TriangleAlert className="size-4 text-amber-600" />
              <span>{barisGagalList.length} Baris Presensi Gagal Validasi pada Periode {periode} (Perlu Koreksi Sebelum Perhitungan P1)</span>
            </div>
            <div className="overflow-x-auto rounded-lg border bg-card">
              <table className="w-full text-xs">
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
          {tab === "data" && (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative min-w-60 flex-1"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" placeholder="Cari Nama/NIP" value={q} onChange={(e) => setQ(e.target.value)} /></div>
                <Input className="w-36 text-center" disabled value={periode} aria-label="Periode" />
                <Select value={status} onValueChange={setStatus}><SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="semua">Semua Status</SelectItem>{Object.keys(warnaStatus).map((k) => <SelectItem key={k} value={k}>{k}</SelectItem>)}</SelectContent></Select>
              </div>
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full min-w-[78rem] text-xs">
                  <thead className="bg-muted/50 text-[11px] text-muted-foreground">
                    <tr>
                      {[
                        "NIP / Nama",
                        "Hari Kerja",
                        "Hadir",
                        "Tidak hadir",
                        "Cuti/izin",
                        "TL.1",
                        "TL.2",
                        "TL.3",
                        "TL.4",
                        "TL.5",
                        "TL.6",
                        "PSW.1",
                        "PSW.2",
                        "PSW.3",
                        "PSW.4",
                        "PSW.5",
                        "PSW.6",
                        "Pot. Kehadiran",
                        "Status Validasi",
                        "Aksi",
                      ].map(th)}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.length === 0 && <tr><td colSpan={20} className="py-10 text-center text-muted-foreground">Tidak ada data yang cocok.</td></tr>}
                    {rows.map(({ r, pot, status: st }) => {
                      const tlArr = Array.isArray((r as any).tl) ? (r as any).tl : [0, 0, 0, 0, 0, 0]
                      const pswArr = Array.isArray((r as any).psw) ? (r as any).psw : [0, 0, 0, 0, 0, 0]
                      return (
                        <tr key={r.nip} className="border-t text-center odd:bg-muted/20">
                          <td className="px-4 py-3 text-left"><p className="font-semibold">{r.nama}</p><p className="text-[10px] text-muted-foreground">{r.nip}</p></td>
                          <td className="px-3 py-3">{r.hariKerja}</td><td className="px-3 py-3">{r.hadir}</td><td className="px-3 py-3">{r.tidakHadir}</td><td className="px-3 py-3">{r.cuti}</td>
                          {[0, 1, 2, 3, 4, 5].map((i) => (
                            <td key={`tl-${i}`} className="px-2 py-3 tabular-nums">{tlArr[i] ?? 0}</td>
                          ))}
                          {[0, 1, 2, 3, 4, 5].map((i) => (
                            <td key={`psw-${i}`} className="px-2 py-3 tabular-nums">{pswArr[i] ?? 0}</td>
                          ))}
                          <td className="px-3 py-3">{persenStr(pot)}</td>
                          <td className="px-3 py-3"><Badge variant="outline" className={cn(warnaStatus[st])}>{st}</Badge></td>
                          <td className="px-3 py-3"><Button variant="outline" size="sm" onClick={() => setKoreksi({ baris: r, isGagal: false })}>Edit</Button></td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <div className="flex justify-between text-[11px] text-muted-foreground"><span>{rows.length} data ditampilkan · sesuai pencarian dan filter</span><span>Halaman 1 dari 1</span></div>
            </>
          )}

          {tab === "cuti" && (
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full min-w-[40rem] text-xs">
                <thead className="bg-muted/50 text-[11px] text-muted-foreground"><tr>{["NIP / Nama", "Jenis", "Tanggal Mulai", "Tanggal Selesai", "Durasi", "Status Validasi"].map(th)}</tr></thead>
                <tbody>
                  {daftarCuti.map((c: any, idx: number) => (
                    <tr key={c.nip + idx} className="border-t text-center odd:bg-muted/20">
                      <td className="px-4 py-3 text-left"><p className="font-semibold">{c.nama}</p><p className="text-[10px] text-muted-foreground">{c.nip}</p></td>
                      <td className="px-4 py-3">{c.jenis}</td><td className="px-4 py-3">{c.mulai}</td><td className="px-4 py-3">{c.selesai}</td><td className="px-4 py-3">{c.durasi}</td>
                      <td className="px-4 py-3"><Badge variant="outline" className="border-emerald-200 bg-emerald-100 text-emerald-800">Disetujui</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === "impor" && (
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full min-w-[48rem] text-xs">
                <thead className="bg-muted/50 text-[11px] text-muted-foreground">
                  <tr>{["Periode", "File", "Jml Pegawai", "Error", "Diimport Oleh", "Durasi", "Status Validasi", "Approval PJ Unit"].map(th)}</tr>
                </thead>
                <tbody>
                  {daftarRiwayatImpor.map((i: any, n: number) => {
                    const stApp = i.status_approval || "draft"
                    return (
                      <tr key={n} className="border-t text-center odd:bg-muted/20">
                        <td className="px-4 py-3 text-left font-medium">{i.periode}</td>
                        <td className="px-4 py-3">{i.file}</td>
                        <td className="px-4 py-3">{i.pegawai}</td>
                        <td className="px-4 py-3">{i.error}</td>
                        <td className="px-4 py-3">{i.oleh}</td>
                        <td className="px-4 py-3">{i.durasi}</td>
                        <td className="px-4 py-3">
                          <Badge variant="outline" className={i.error > 0 ? "border-amber-200 bg-amber-100 text-amber-800" : "border-emerald-200 bg-emerald-100 text-emerald-800"}>
                            {i.status}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant="outline" className={cn(
                            stApp === "disetujui" ? "border-emerald-300 bg-emerald-100 text-emerald-800" :
                              stApp === "ditolak" ? "border-red-300 bg-red-100 text-red-800" :
                                stApp === "menunggu_approval" ? "border-amber-300 bg-amber-100 text-amber-800" :
                                  "border-slate-300 bg-slate-100 text-slate-800"
                          )}>
                            {stApp === "disetujui" ? "Disetujui" :
                              stApp === "ditolak" ? "Ditolak" :
                                stApp === "menunggu_approval" ? "Menunggu" :
                                  "Draft"}
                          </Badge>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      {koreksi && <KoreksiDialog baris={koreksi.baris} periode={periode} reportId={reportIdAktif} isBarisGagal={koreksi.isGagal} onClose={() => setKoreksi(null)} onSuccess={fetchPresensi} />}
      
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
    </>
  )
}
