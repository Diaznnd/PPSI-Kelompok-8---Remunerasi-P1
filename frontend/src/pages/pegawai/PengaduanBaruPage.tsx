import { useEffect, useRef, useState, type DragEvent } from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { ArrowLeft, CheckCircle2, HelpCircle, Loader2, Lock, Send, UploadCloud, X } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { IconBox, PageHeading, Panel } from "@/components/pegawai/shared"
import { cn } from "@/lib/utils"
import { pegawaiService } from "@/services/pegawaiService"

const MAKS_BYTE = 5 * 1024 * 1024
const TIPE = ["application/pdf", "image/jpeg", "image/png"]

interface OpenPeriodItem {
  periode: string
  periode_kode: string
  status_approval: string
  bisa_pengaduan: boolean
}

export default function PengaduanBaruPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const inputFile = useRef<HTMLInputElement>(null)

  const [aktifPeriod, setAktifPeriod] = useState<OpenPeriodItem | null>(null)
  const [loadingPeriod, setLoadingPeriod] = useState(true)
  const [judul, setJudul] = useState("")
  const [uraian, setUraian] = useState("")
  const [berkas, setBerkas] = useState<File | null>(null)
  const [drag, setDrag] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    setLoadingPeriod(true)
    pegawaiService
      .getPresensiSaya()
      .then((res) => {
        const list = (Array.isArray(res?.data) ? res.data : []) as OpenPeriodItem[]
        const terbuka = list.filter((x) => x.bisa_pengaduan)
        const fromParam = params.get("periode")
        const matched = fromParam
          ? terbuka.find((x) => x.periode === fromParam || x.periode_kode === fromParam)
          : undefined
        setAktifPeriod(matched ?? terbuka[0] ?? null)
      })
      .catch(() => setAktifPeriod(null))
      .finally(() => setLoadingPeriod(false))
  }, [])

  function pilih(f?: File) {
    if (!f) return
    if (!TIPE.includes(f.type)) return void toast.error("Format berkas harus PDF, JPG, atau PNG.")
    if (f.size > MAKS_BYTE) return void toast.error("Ukuran berkas maksimal 5 MB.")
    setBerkas(f)
  }

  function onDrop(e: DragEvent) {
    e.preventDefault()
    setDrag(false)
    pilih(e.dataTransfer.files[0])
  }

  const valid = !!aktifPeriod && judul.trim().length > 0 && uraian.trim().length >= 10

  async function kirim() {
    if (!valid || submitting || !aktifPeriod) return
    try {
      setSubmitting(true)
      await pegawaiService.kirimPengaduan({
        periode: aktifPeriod.periode_kode,
        judul: judul.trim(),
        uraian: uraian.trim(),
        berkas,
      })
      toast.success("Pengaduan absensi berhasil diajukan.")
      navigate("/pegawai/pengaduan")
    } catch (err: any) {
      toast.error(err.response?.data?.message || err.message || "Gagal mengirim pengaduan.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="w-full space-y-6 pb-8">
      <div>
        <Link
          to="/pegawai/pengaduan"
          className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" /> Kembali ke Daftar Pengaduan
        </Link>
        <PageHeading
          title="Ajukan Pengaduan Absensi"
          desc={
            aktifPeriod
              ? `Pengaduan ketidaksesuaian data kehadiran periode ${aktifPeriod.periode} sebelum disahkan Penanggung Jawab Unit.`
              : "Pengaduan ketidaksesuaian data kehadiran sebelum disahkan Penanggung Jawab Unit."
          }
        />
      </div>

      {loadingPeriod ? (
        <Panel className="flex flex-col items-center justify-center gap-2.5 py-16 text-muted-foreground">
          <Loader2 className="size-6 animate-spin text-primary" />
          <p className="text-xs font-medium">Memeriksa status rekap absensi periode berjalan...</p>
        </Panel>
      ) : !aktifPeriod ? (
        <Panel className="flex flex-col items-center justify-center gap-3 py-14 text-center">
          <Lock className="size-8 text-muted-foreground/60" />
          <p className="text-sm font-semibold text-foreground">Pengaduan Absensi Belum Tersedia / Sudah Ditutup</p>
          <p className="max-w-lg text-xs text-muted-foreground">
            Pengaduan absensi hanya dapat diajukan setelah Bidang Kepegawaian mengimpor rekap absensi dan selama rekap tersebut belum disetujui (ACC) oleh Penanggung Jawab Unit.
          </p>
          <Button asChild variant="outline" size="sm" className="mt-1">
            <Link to="/pegawai/presensi">Lihat Rekap Absensi Saya</Link>
          </Button>
        </Panel>
      ) : (
        <div className="grid w-full items-start gap-6 lg:grid-cols-12">
          <Panel className="space-y-5 lg:col-span-8">
            <div className="space-y-2">
              <div className="flex justify-between">
                <Label htmlFor="judul">
                  Judul singkat <span className="text-destructive">*</span>
                </Label>
                <span className="text-[11px] text-muted-foreground">{judul.length}/100</span>
              </div>
              <Input
                id="judul"
                maxLength={100}
                value={judul}
                onChange={(e) => setJudul(e.target.value)}
                placeholder="Contoh: Tanggal 12 November tercatat Alpa padahal Dinas Luar"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="uraian">
                Uraian <span className="text-destructive">*</span>
              </Label>
              <textarea
                id="uraian"
                rows={5}
                value={uraian}
                onChange={(e) => setUraian(e.target.value)}
                placeholder="Jelaskan tanggal dan ketidaksesuaian kehadiran yang perlu diperbaiki oleh Bidang Kepegawaian (minimal 10 karakter)."
                className="w-full resize-y rounded-md border bg-transparent px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
              />
              <p className="text-right text-[11px] text-muted-foreground">{uraian.length} karakter (min. 10)</p>
            </div>

            <div className="space-y-2">
              <Label>Lampiran Pendukung (Opsional)</Label>
              <div
                onDragOver={(e) => {
                  e.preventDefault()
                  setDrag(true)
                }}
                onDragLeave={() => setDrag(false)}
                onDrop={onDrop}
                onClick={() => inputFile.current?.click()}
                className={cn(
                  "flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-4 py-8 text-center transition-colors hover:bg-slate-100/70 dark:border-slate-700 dark:bg-slate-900/40",
                  drag && "border-slate-500 bg-slate-100 dark:bg-slate-800/60"
                )}
              >
                <input
                  ref={inputFile}
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  hidden
                  onChange={(e) => pilih(e.target.files?.[0])}
                />
                <UploadCloud className="size-6 text-slate-600 dark:text-slate-300" />
                {berkas ? (
                  <span className="flex items-center gap-2 text-xs font-semibold text-foreground">
                    {berkas.name}
                    <button
                      type="button"
                      aria-label="Hapus berkas"
                      onClick={(e) => {
                        e.stopPropagation()
                        setBerkas(null)
                      }}
                      className="rounded p-0.5 hover:bg-slate-200 dark:hover:bg-slate-700"
                    >
                      <X className="size-4" />
                    </button>
                  </span>
                ) : (
                  <>
                    <p className="text-xs font-semibold text-foreground">Seret berkas atau klik untuk memilih</p>
                    <p className="text-[11px] text-muted-foreground">
                      Surat Tugas, Surat Sakit, atau bukti presensi • PDF, JPG, PNG • Maks. 5 MB
                    </p>
                  </>
                )}
              </div>
            </div>

            <div className="flex justify-end border-t pt-5">
              <Button onClick={kirim} disabled={!valid || submitting}>
                <Send className="mr-1.5 size-4" /> {submitting ? "Mengirim..." : "Kirim Pengaduan"}
              </Button>
            </div>
          </Panel>

          <Panel className="space-y-4 lg:col-span-4">
            <div className="flex items-center gap-3">
              <IconBox icon={HelpCircle} />
              <div>
                <h2 className="font-semibold text-foreground">Petunjuk Pengaduan</h2>
                <p className="text-xs text-muted-foreground">Panduan agar tiket cepat diproses</p>
              </div>
            </div>
            <div className="space-y-3 border-t pt-4 text-xs leading-relaxed text-muted-foreground">
              <p>
                Pengaduan hanya diperuntukkan bagi perbaikan data kehadiran sebelum rekap absensi disahkan oleh Penanggung Jawab Unit.
              </p>
              <ul className="space-y-2">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-slate-500" />
                  <span>Sebutkan tanggal spesifik ketidaksesuaian (Hadir, Dinas Luar, Cuti, atau Sakit).</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-slate-500" />
                  <span>Gunakan bahasa yang jelas, singkat, dan faktual.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-slate-500" />
                  <span>Lampirkan bukti pendukung absensi (Surat Tugas, Surat Sakit, atau bukti presensi) bila tersedia.</span>
                </li>
              </ul>
            </div>
          </Panel>
        </div>
      )}
    </div>
  )
}
