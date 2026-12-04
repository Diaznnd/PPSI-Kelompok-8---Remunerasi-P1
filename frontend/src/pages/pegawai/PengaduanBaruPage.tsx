import { useRef, useState, type DragEvent } from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { ArrowLeft, CheckCircle2, HelpCircle, Send, UploadCloud, X } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { IconBox, PageHeading, Panel } from "@/components/pegawai/shared"
import { cn } from "@/lib/utils"
import { pegawaiService } from "@/services/pegawaiService"
import { buatDaftarPeriode, getPeriodeSekarang } from "@/lib/periode"

const DAFTAR_PERIODE = buatDaftarPeriode(6)
const PERIODE_AKTIF = getPeriodeSekarang().label
const KATEGORI_PENGADUAN = [
  "Kesalahan data pribadi",
  "Kesalahan perhitungan",
  "Ketidaksesuaian jabatan/grade",
  "Masalah pembayaran",
  "Lainnya",
]

const MAKS_BYTE = 5 * 1024 * 1024
const TIPE = ["application/pdf", "image/jpeg", "image/png"]

export default function PengaduanBaruPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const inputFile = useRef<HTMLInputElement>(null)

  const [kategori, setKategori] = useState(KATEGORI_PENGADUAN[0])
  const [periode, setPeriode] = useState(params.get("periode") ?? PERIODE_AKTIF)
  const [judul, setJudul] = useState("")
  const [uraian, setUraian] = useState("")
  const [berkas, setBerkas] = useState<File | null>(null)
  const [drag, setDrag] = useState(false)
  const [submitting, setSubmitting] = useState(false)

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

  const valid = judul.trim().length > 0 && uraian.trim().length > 0

  async function kirim() {
    if (!valid || submitting) return
    try {
      setSubmitting(true)
      await pegawaiService.kirimPengaduan({
        kategori,
        periode,
        judul: judul.trim(),
        uraian: uraian.trim(),
        berkas,
      })
      toast.success("Pengaduan berhasil diajukan.")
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
        <PageHeading title="Buat Pengaduan Baru" desc="Sampaikan kendala terkait slip atau perhitungan P1 Anda." />
      </div>

      <div className="grid w-full items-start gap-6 lg:grid-cols-12">
        <Panel className="space-y-5 lg:col-span-8">
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>
                Kategori <span className="text-destructive">*</span>
              </Label>
              <Select value={kategori} onValueChange={setKategori}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {KATEGORI_PENGADUAN.map((k) => (
                    <SelectItem key={k} value={k}>
                      {k}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>
                Periode terkait <span className="text-destructive">*</span>
              </Label>
              <Select value={periode} onValueChange={setPeriode}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DAFTAR_PERIODE.map((p) => (
                    <SelectItem key={p} value={p}>
                      {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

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
              placeholder="Contoh: Grade pada slip belum diperbarui"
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
              placeholder="Jelaskan kondisi yang Anda alami, data yang seharusnya, dan informasi pendukung lainnya."
              className="w-full resize-y rounded-md border bg-transparent px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
            />
            <p className="text-right text-[11px] text-muted-foreground">{uraian.length} karakter</p>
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
                    SK, SPMT, atau tangkapan layar • PDF, JPG, PNG • Maks. 5 MB
                  </p>
                </>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t pt-5">
            <Button asChild variant="outline">
              <Link to="/pegawai/pengaduan">Batal</Link>
            </Button>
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
              Sertakan uraian dan bukti yang membantu petugas memeriksa perhitungan P1 Anda dengan cepat dan akurat.
            </p>
            <ul className="space-y-2">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-slate-500" />
                <span>Pastikan kategori dan periode P1 yang dipilih sudah sesuai.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-slate-500" />
                <span>Gunakan bahasa yang jelas, singkat, dan faktual.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-slate-500" />
                <span>Lampirkan dokumen pendukung (SK, SPMT, atau bukti absensi) bila tersedia.</span>
              </li>
            </ul>
          </div>
        </Panel>
      </div>
    </div>
  )
}
