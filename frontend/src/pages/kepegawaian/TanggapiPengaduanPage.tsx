import { useEffect, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { ArrowLeft, ExternalLink, Info, Loader2, Paperclip, Send } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { AreaTeks } from "@/components/kepegawaian/ui"
import { Stepper } from "@/components/bendahara/Stepper"
import { Field, PageHeading, Panel } from "@/components/pegawai/shared"
import { warnaAduan } from "@/components/kepegawaian/warna"
import { kepegawaianService } from "@/services/kepegawaianService"
import { api } from "@/lib/api"

const Sub = ({ t }: { t: string }) => <span className="text-[10px] text-muted-foreground">{t}</span>

export default function TanggapiPengaduanPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [a, setA] = useState<any | null>(null)
  const [loading, setLoading] = useState(true)
  const [viewMode, setViewMode] = useState<"ringkasan" | "harian">("ringkasan")
  const [tanggapan, setTanggapan] = useState("")
  const [saving, setSaving] = useState(false)
  const [openingFile, setOpeningFile] = useState(false)

  useEffect(() => {
    if (!id) {
      setLoading(false)
      return
    }
    setLoading(true)
    kepegawaianService
      .getPengaduanDetail(id)
      .then((res) => {
        setA(res?.data ?? null)
      })
      .catch(() => {
        setA(null)
      })
      .finally(() => setLoading(false))
  }, [id])

  async function bukaLampiran() {
    if (!a || openingFile) return
    try {
      setOpeningFile(true)
      const res = await api.get(`/kepegawaian/pengaduan/${a.raw_id || a.id}/lampiran`, {
        responseType: "blob",
      })
      const blobUrl = URL.createObjectURL(res.data)
      window.open(blobUrl, "_blank", "noopener,noreferrer")
    } catch {
      toast.error("Gagal membuka berkas lampiran.")
    } finally {
      setOpeningFile(false)
    }
  }

  if (loading) {
    return (
      <Panel className="flex flex-col items-center justify-center gap-2.5 py-16 text-muted-foreground">
        <Loader2 className="size-6 animate-spin text-primary" />
        <p className="text-xs font-medium">Memuat detail pengaduan...</p>
      </Panel>
    )
  }

  if (!a) {
    return (
      <Panel>
        <p className="text-sm">Pengaduan tidak ditemukan.</p>
        <Button asChild variant="outline" className="mt-4">
          <Link to="/kepegawaian/pengaduan">Kembali</Link>
        </Button>
      </Panel>
    )
  }

  const presensi = a.diagnosis?.presensi ?? null
  const isDosen = String(presensi?.jenis || "").toLowerCase() === "dosen"
  const terbuka = a.status === "Diajukan"
  const done = a.status === "Diajukan" ? 1 : 3

  async function kirim() {
    if (tanggapan.trim().length < 10) return toast.error("Tanggapan minimal 10 karakter.")
    setSaving(true)
    try {
      await kepegawaianService.tanggapiPengaduan(a.raw_id || a.id, {
        tindakan: "selesai",
        tanggapan: tanggapan.trim(),
      })
      toast.success("Tanggapan terkirim dan pengaduan diselesaikan.")
      navigate("/kepegawaian/pengaduan")
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Gagal mengirim tanggapan.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Link
        to="/kepegawaian/pengaduan"
        className="mb-3 inline-flex items-center gap-1 text-xs text-primary hover:underline"
      >
        <ArrowLeft className="size-3" /> Kembali <span className="text-muted-foreground">Pengaduan Absensi</span>
      </Link>
      <PageHeading
        title={`Pengaduan ${a.id}`}
        desc={`${a.nama} • Periode ${a.periode} • masuk ${a.masuk}`}
        action={
          <Badge variant="outline" className={warnaAduan[a.status]}>
            {a.status}
          </Badge>
        }
      />

      <div className="space-y-5">
        <Panel>
          <Stepper
            steps={["Diajukan pegawai", "Diagnosis kepegawaian unit", "Selesai"]}
            done={done}
            notes={{
              0: <Sub t={a.masuk} />,
              1: <Sub t="Bidang Kepegawaian" />,
              2: <Sub t="Tanggapan ke pegawai" />,
            }}
          />
        </Panel>

        <Panel>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Pegawai" value={a.nama} />
            <Field label="NIP" value={a.nip} />
            <Field label="Jabatan / Grade" value={a.jabatan ? `${a.jabatan} (${a.grade})` : "-"} />
            <Field label="Status kepegawaian" value={a.status_kepegawaian ?? "-"} />
            <Field label="Periode terkait" value={a.periode} />
            <Field label="Tanggal masuk" value={a.masuk} />
          </div>
        </Panel>

        <Panel className="space-y-3">
          <p className="text-xs font-semibold">{a.judul || "Isi pengaduan"}</p>
          <p className="text-sm text-muted-foreground whitespace-pre-line">“{a.isi}”</p>
          {a.lampiran_url && (
            <div className="border-t pt-3">
              <p className="mb-1.5 text-xs text-muted-foreground">Lampiran Bukti</p>
              <button
                type="button"
                onClick={bukaLampiran}
                disabled={openingFile}
                className="inline-flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-xs font-medium text-primary hover:bg-muted/40 transition-colors"
              >
                <Paperclip className="size-3.5 text-slate-500" />
                <span>{a.lampiran_nama || "Lihat Lampiran Bukti"}</span>
                <ExternalLink className="size-3" />
              </button>
            </div>
          )}
        </Panel>

        <Panel className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">Rekap Absensi Pegawai (Sumber Data Portal Pegawai)</h2>
              <p className="text-xs text-muted-foreground">
                {presensi?.dikoreksi && presensi?.alasan_koreksi
                  ? `Catatan Koreksi: ${presensi.alasan_koreksi}`
                  : "Data kehadiran pegawai periode terkait yang tampil di portal pegawai."}
              </p>
            </div>
            {presensi?.daily_cells && Object.keys(presensi.daily_cells).length > 0 && (
              <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setViewMode("ringkasan")}
                  className={`rounded-md px-3 py-1 font-medium transition-colors ${
                    viewMode === "ringkasan" ? "bg-card text-foreground shadow-2xs" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Ringkasan
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("harian")}
                  className={`rounded-md px-3 py-1 font-medium transition-colors ${
                    viewMode === "harian" ? "bg-card text-foreground shadow-2xs" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Rincian Harian (Tanggal &amp; IN/OUT)
                </button>
              </div>
            )}
          </div>

          {!presensi ? (
            <p className="text-xs text-muted-foreground">Data rekap presensi untuk periode ini tidak ditemukan.</p>
          ) : viewMode === "harian" && presensi.daily_cells && Object.keys(presensi.daily_cells).length > 0 ? (
            <div className="grid grid-cols-2 gap-2 border-t pt-4 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-7">
              {Object.entries(presensi.daily_cells as Record<string, string>).map(([tgl, val]) => {
                const text = String(val || "-").trim()
                const upper = text.toUpperCase()
                const isOff = upper.startsWith("OFF") || text === "-"
                const isAbsent = upper === "A"
                const isLeave = ["C", "I", "S"].includes(upper)
                const isTd = upper === "TD"
                return (
                  <div
                    key={tgl}
                    className={`rounded-lg border p-2 text-center text-[11px] ${
                      isOff
                        ? "border-border/60 bg-muted/30 text-muted-foreground"
                        : isAbsent
                        ? "border-rose-200 bg-rose-50/60 text-rose-800"
                        : isLeave
                        ? "border-amber-200 bg-amber-50/50 text-amber-900"
                        : isTd
                        ? "border-emerald-200 bg-emerald-50/50 text-emerald-900"
                        : "border-border bg-card text-foreground"
                    }`}
                  >
                    <p className="text-[10px] font-medium text-muted-foreground">
                      {tgl.replace(/\b([a-z])/g, (m) => m.toUpperCase())}
                    </p>
                    <p className="mt-1 whitespace-pre-line font-mono text-[10px] font-semibold leading-tight">
                      {text}
                    </p>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="grid gap-4 border-t pt-4 sm:grid-cols-3 lg:grid-cols-6">
              <Field label="Hari Kerja" value={`${presensi.hari_kerja} hari`} />
              <Field label="Hadir" value={`${presensi.hadir} hari`} />
              <Field label="Tidak Hadir (Alpa)" value={`${presensi.tidak_hadir} hari`} />
              <Field label="Cuti / Izin" value={`${presensi.cuti_izin} hari`} />
              <Field label="Tugas Kedinasan (TD)" value={`${presensi.tugas_kedinasan ?? 0} hari`} />
              {!isDosen && (
                <>
                  <Field label="Terlambat (TL)" value={`${presensi.tl_total ?? 0} hari`} />
                  <Field label="Pulang Cepat (PSW)" value={`${presensi.psw_total ?? 0} hari`} />
                </>
              )}
            </div>
          )}
        </Panel>

        <Panel className="space-y-4">
          <h2 className="font-semibold">Tanggapan & Penyelesaian</h2>
          {terbuka ? (
            <>
              <div className="flex gap-2 rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs text-sky-900">
                <Info className="mt-0.5 size-4 shrink-0" />
                <p>
                  Bila terdapat ketidaksesuaian pada rekap kehadiran, perbaiki data di menu <strong>Presensi &amp; Cuti/Izin</strong> terlebih dahulu sebelum rekap disahkan oleh PJ Unit, lalu kirim tanggapan penyelesaian kepada pegawai.
                </p>
              </div>
              <div className="space-y-1.5">
                <p className="text-xs">Tanggapan resmi untuk pegawai</p>
                <AreaTeks
                  rows={4}
                  value={tanggapan}
                  onChange={(e) => setTanggapan(e.target.value)}
                  placeholder="Contoh: Data kehadiran tanggal 12 November telah diperbaiki menjadi Dinas Luar sesuai surat tugas."
                />
                <p className="text-[11px] text-muted-foreground">Tanggapan akan langsung tampil pada portal pegawai.</p>
              </div>
            </>
          ) : (
            <div className="space-y-2 text-xs">
              <p>
                <b>Penanganan:</b> {a.penanganan}
              </p>
              {a.tanggapan && <p className="rounded-lg bg-muted/60 p-3 text-muted-foreground">Tanggapan ke pegawai: {a.tanggapan}</p>}
            </div>
          )}
        </Panel>
      </div>

      {terbuka && (
        <div className="flex justify-end pt-4">
          <Button onClick={kirim} disabled={tanggapan.trim().length < 10 || saving}>
            <Send className="mr-1.5 size-4" /> {saving ? "Mengirim..." : "Kirim Tanggapan & Selesaikan"}
          </Button>
        </div>
      )}
    </>
  )
}
