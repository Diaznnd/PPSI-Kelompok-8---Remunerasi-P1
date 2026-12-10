import { useEffect, useRef, useState, type DragEvent } from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { ArrowLeft, ArrowRight, CheckCircle2, HelpCircle, Loader2, Lock, Send, UploadCloud, X } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { IconBox, PageHeading, Panel } from "@/components/pegawai/shared"
import { cn } from "@/lib/utils"
import { pegawaiService } from "@/services/pegawaiService"
import {
  STATUS_HARIAN,
  WAJIB_JAM_TENDIK,
  WAJIB_LAMPIRAN,
  buktiPengaduan,
  hariKerjaBulan,
  jamTercatat,
  labelStatusHarian,
  parseStatusSel,
  selPadaTanggal,
} from "@/lib/absensiHarian"
import { Input } from "@/components/ui/input"

const MAKS_BYTE = 5 * 1024 * 1024
const TIPE = ["application/pdf", "image/jpeg", "image/png"]

interface OpenPeriodItem {
  periode: string
  periode_kode: string
  status_approval: string
  bisa_pengaduan: boolean
  bulan_absensi?: string
  daily_cells?: Record<string, string> | null
  jenis?: string
}

const selectCls =
  "h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"

export default function PengaduanBaruPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const inputFile = useRef<HTMLInputElement>(null)

  const [aktifPeriod, setAktifPeriod] = useState<OpenPeriodItem | null>(null)
  const [loadingPeriod, setLoadingPeriod] = useState(true)
  const [tanggal, setTanggal] = useState("")
  const [statusDiajukan, setStatusDiajukan] = useState("DL")
  const [uraian, setUraian] = useState("")
  const [berkas, setBerkas] = useState<File | null>(null)
  const [jamMasuk, setJamMasuk] = useState("")
  const [jamPulang, setJamPulang] = useState("")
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
        const periodeDipilih = matched ?? terbuka[0] ?? null
        setAktifPeriod(periodeDipilih)
        const tanggalParam = params.get("tanggal")
        if (tanggalParam && /^\d{4}-\d{2}-\d{2}$/.test(tanggalParam)) {
          setTanggal(tanggalParam)
          if (String(periodeDipilih?.jenis || "Dosen").toLowerCase() !== "dosen") {
            const jam = jamTercatat(selPadaTanggal(periodeDipilih?.daily_cells, tanggalParam))
            setJamMasuk(jam.masuk)
            setJamPulang(jam.pulang)
          }
        }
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

  const daftarTanggal = aktifPeriod?.bulan_absensi ? hariKerjaBulan(aktifPeriod.bulan_absensi) : []
  const statusTercatat = tanggal ? parseStatusSel(selPadaTanggal(aktifPeriod?.daily_cells, tanggal)) : ""
  const statusSama = !!tanggal && statusTercatat === statusDiajukan
  const lampiranWajib = WAJIB_LAMPIRAN.includes(statusDiajukan)
  const isDosen = String(aktifPeriod?.jenis || "Dosen").toLowerCase() === "dosen"
  const jamDicatat = tanggal && !isDosen ? jamTercatat(selPadaTanggal(aktifPeriod?.daily_cells, tanggal)) : { masuk: "", pulang: "" }
  const perluJam = !isDosen && WAJIB_JAM_TENDIK.includes(statusDiajukan)
  const jamTerbalik = !!jamMasuk && !!jamPulang && jamPulang <= jamMasuk
  const jamLengkap = !perluJam || (!!jamMasuk && !!jamPulang && !jamTerbalik)
  const valid =
    !!aktifPeriod &&
    !!tanggal &&
    !!statusDiajukan &&
    !statusSama &&
    uraian.trim().length >= 10 &&
    (!lampiranWajib || !!berkas) &&
    jamLengkap

  /** Ganti tanggal sekaligus isi awal jam dari catatan mesin (bila ada) agar pegawai cukup melengkapi yang kosong. */
  function gantiTanggal(nilai: string) {
    setTanggal(nilai)
    const jam = nilai && !isDosen ? jamTercatat(selPadaTanggal(aktifPeriod?.daily_cells, nilai)) : { masuk: "", pulang: "" }
    setJamMasuk(jam.masuk)
    setJamPulang(jam.pulang)
  }

  async function kirim() {
    if (!valid || submitting || !aktifPeriod) return
    try {
      setSubmitting(true)
      await pegawaiService.kirimPengaduan({
        periode: aktifPeriod.periode_kode,
        tanggal_absensi: tanggal,
        status_diajukan: statusDiajukan,
        uraian: uraian.trim(),
        berkas,
        ...(perluJam ? { jam_masuk: jamMasuk, jam_pulang: jamPulang } : {}),
      })
      toast.success("Pengaduan absensi berhasil diajukan.")
      navigate("/pegawai/pengaduan")
    } catch (err: any) {
      const errs = err.response?.data?.errors
      toast.error((errs && (Object.values(errs)[0] as string[])?.[0]) || err.response?.data?.message || err.message || "Gagal mengirim pengaduan.")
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
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="tanggal">
                  Tanggal absensi yang tidak sesuai <span className="text-destructive">*</span>
                </Label>
                <select id="tanggal" className={selectCls} value={tanggal} onChange={(e) => gantiTanggal(e.target.value)}>
                  <option value="">Pilih tanggal…</option>
                  {daftarTanggal.map((t) => {
                    const kode = parseStatusSel(selPadaTanggal(aktifPeriod?.daily_cells, t.tanggal))
                    return (
                      <option key={t.tanggal} value={t.tanggal}>
                        {t.label} — {kode || "-"}
                      </option>
                    )
                  })}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="status">
                  Status yang seharusnya <span className="text-destructive">*</span>
                </Label>
                <select id="status" className={selectCls} value={statusDiajukan} onChange={(e) => setStatusDiajukan(e.target.value)}>
                  {STATUS_HARIAN.filter((s) => s.kode !== "OFF").map((s) => (
                    <option key={s.kode} value={s.kode}>
                      {s.kode} — {s.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {tanggal && (
              <div
                className={cn(
                  "flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3 text-xs",
                  statusSama ? "border-amber-300 bg-amber-50 dark:border-amber-800/60 dark:bg-amber-950/40" : "bg-muted/40"
                )}
              >
                <div>
                  <p className="text-[10px] text-muted-foreground">Tercatat di rekap</p>
                  <p className="font-bold">{statusTercatat || "-"} · {labelStatusHarian(statusTercatat)}</p>
                  {!isDosen && (
                    <p className="font-mono text-[10px] text-muted-foreground">
                      IN {jamDicatat.masuk || "—"} · OUT {jamDicatat.pulang || "—"}
                    </p>
                  )}
                </div>
                <ArrowRight className="size-4 text-muted-foreground" />
                <div>
                  <p className="text-[10px] text-muted-foreground">Diajukan menjadi</p>
                  <p className="font-bold text-primary">{statusDiajukan} · {labelStatusHarian(statusDiajukan)}</p>
                </div>
                {statusSama && (
                  <p className="w-full text-amber-800 dark:text-amber-200">Status yang diajukan sama dengan yang sudah tercatat.</p>
                )}
              </div>
            )}

            {perluJam && (
              <div className="space-y-2 rounded-lg border p-4">
                <p className="text-sm font-medium">
                  Jam kehadiran sebenarnya <span className="text-destructive">*</span>
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="jam-masuk" className="text-xs font-normal text-muted-foreground">Jam masuk (IN)</Label>
                    <Input id="jam-masuk" type="time" value={jamMasuk} onChange={(e) => setJamMasuk(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="jam-pulang" className="text-xs font-normal text-muted-foreground">Jam pulang (OUT)</Label>
                    <Input id="jam-pulang" type="time" value={jamPulang} onChange={(e) => setJamPulang(e.target.value)} />
                  </div>
                </div>
                {jamTerbalik ? (
                  <p className="text-[11px] text-destructive">Jam pulang harus setelah jam masuk.</p>
                ) : (
                  <p className="text-[11px] text-muted-foreground">
                    Jam yang sudah terekam mesin diisi otomatis; lengkapi yang kosong. Jam ini diverifikasi Bidang Kepegawaian terhadap lampiran bukti
                    dan menentukan potongan Terlambat/Pulang Cepat.
                  </p>
                )}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="uraian">
                Keterangan <span className="text-destructive">*</span>
              </Label>
              <textarea
                id="uraian"
                rows={5}
                value={uraian}
                onChange={(e) => setUraian(e.target.value)}
                placeholder="Contoh: Saya melaksanakan dinas luar ke Jakarta sesuai Surat Tugas No. 123/UN16/2026 (minimal 10 karakter)."
                className="w-full resize-y rounded-md border bg-transparent px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
              />
              <p className="text-right text-[11px] text-muted-foreground">{uraian.length} karakter (min. 10)</p>
            </div>

            <div className="space-y-2">
              <Label>
                Lampiran bukti{" "}
                {lampiranWajib ? (
                  <span className="text-destructive">*</span>
                ) : (
                  <span className="font-normal text-muted-foreground">(opsional)</span>
                )}
              </Label>
              {lampiranWajib && (
                <p className="text-[11px] text-muted-foreground">
                  Wajib untuk {labelStatusHarian(statusDiajukan)}: lampirkan {buktiPengaduan(statusDiajukan, isDosen)}.
                </p>
              )}
              <div
                onDragOver={(e) => {
                  e.preventDefault()
                  setDrag(true)
                }}
                onDragLeave={() => setDrag(false)}
                onDrop={onDrop}
                onClick={() => inputFile.current?.click()}
                className={cn(
                  "flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-4 py-8 text-center transition-colors hover:bg-slate-100/70 dark:hover:bg-muted dark:border-slate-700 dark:bg-slate-900/40",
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
                      Surat tugas, surat sakit/cuti/izin, atau foto bukti kehadiran • PDF, JPG, PNG • Maks. 5 MB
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
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
                  <span>Pilih tanggal yang salah tercatat dan status yang seharusnya (mis. Tidak Datang → Dinas Luar).</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
                  <span>Bila disetujui, Bidang Kepegawaian langsung mengoreksi absensi tanggal tersebut dan ringkasan rekap Anda ikut diperbarui.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
                  <span>Lampiran bukti wajib untuk semua pengaduan: surat tugas (Dinas Luar), surat sakit/cuti/izin, serta bukti kehadiran untuk Hadir/Terlambat.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
                  <span>
                    {isDosen
                      ? "Dosen cukup satu kali presensi untuk dihitung hadir; lampirkan foto kegiatan, daftar hadir kuliah, atau bukti lain bahwa Anda hadir pada tanggal tersebut."
                      : "Tenaga kependidikan yang mengajukan Hadir/Terlambat wajib mengisi jam masuk & pulang sebenarnya beserta buktinya (log mesin, daftar hadir, atau keterangan atasan)."}
                  </span>
                </li>
              </ul>
            </div>
          </Panel>
        </div>
      )}
    </div>
  )
}
