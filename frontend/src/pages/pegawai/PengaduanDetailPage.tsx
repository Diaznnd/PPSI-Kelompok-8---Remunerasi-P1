import { useEffect, useState } from "react"
import { Link, useParams } from "react-router-dom"
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  CircleMinus,
  Clock,
  ExternalLink,
  FileText,
  MessageSquare,
  Paperclip,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { HasilPengaduanBadge, PageHeading, Panel, StatusBadge } from "@/components/pegawai/shared"
import { cn } from "@/lib/utils"
import { pegawaiService } from "@/services/pegawaiService"
import { api } from "@/lib/api"
import { toast } from "sonner"
import { aksiLunak } from "@/lib/aksi"

type TanggapanItem = {
  dari: string
  waktu: string
  teks: string
  lampiran?: string
}

export default function PengaduanDetailPage() {
  const { id } = useParams()
  const [p, setP] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [openingFile, setOpeningFile] = useState(false)
  const [tanggapanPetugas, setTanggapanPetugas] = useState<TanggapanItem[]>([])

  useEffect(() => {
    const fetchDetail = async () => {
      if (!id) return
      try {
        setLoading(true)
        const result = await pegawaiService.getPengaduanDetail(id)
        setP(result)

        if (result?.tanggapan && Array.isArray(result.tanggapan)) {
          // Tampilkan tanggapan resmi dari Bidang Kepegawaian (tipe === "jawaban" atau pengirim bukan pegawai/anda)
          const filtered = result.tanggapan
            .filter((t: any) => {
              if (t?.tipe === "jawaban") return true
              const role = String(t?.DariRole || "").trim().toLowerCase()
              return role !== "pegawai" && role !== "anda"
            })
            .map((t: any) => ({
              dari: t.DariRole || "Bidang Kepegawaian Unit",
              waktu: new Date(t.TanggalTanggapan).toLocaleString("id-ID"),
              teks: t.Isi,
              lampiran: t.FileLampiran,
            }))
          setTanggapanPetugas(filtered)
        } else {
          setTanggapanPetugas([])
        }
      } catch (error) {
        console.error("Failed to load pengaduan detail:", error)
      } finally {
        setLoading(false)
      }
    }
    fetchDetail()
  }, [id])

  if (loading) {
    return (
      <div className="w-full">
        <Panel>
          <p className="text-sm text-muted-foreground">Memuat data pengaduan...</p>
        </Panel>
      </div>
    )
  }

  if (!p) {
    return (
      <div className="w-full">
        <Panel>
          <p className="text-sm">Pengaduan tidak ditemukan.</p>
          <Button asChild variant="outline" className="mt-4">
            <Link to="/pegawai/pengaduan">Kembali</Link>
          </Button>
        </Panel>
      </div>
    )
  }

  async function bukaLampiran() {
    if (!p || openingFile) return
    try {
      setOpeningFile(true)
      const res = await api.get(`/pegawai/pengaduan/${p.IDPengaduan}/lampiran`, {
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

  const selesai = p.StatusPengaduan === "Selesai"
  const timeline = p.riwayat_status || []

  return (
    <div className="w-full space-y-6 pb-8">
      <div>
        <Link
          to="/pegawai/pengaduan"
          className={aksiLunak("netral", "mb-3")}
        >
          <ArrowLeft className="size-3.5" /> Kembali ke Daftar Pengaduan
        </Link>
        <PageHeading title="Detail Pengaduan" desc="Informasi laporan dan tanggapan resmi dari petugas." />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* Linimasa Status */}
        <Panel className="lg:col-span-4">
          <h2 className="font-semibold text-foreground">Linimasa Pengaduan</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">Progres penanganan tiket oleh petugas.</p>
          <ol className="mt-5">
            {timeline.map((l: any, i: number) => {
              const done = selesai || i < timeline.length - 1
              const current = !selesai && i === timeline.length - 1
              const hasil: string | undefined = l.Hasil
              return (
                <li key={l.IDRiwayat} className="relative flex gap-3 pb-6 last:pb-0">
                  {i < timeline.length - 1 && (
                    <span className="absolute left-[13px] top-8 h-[calc(100%-2rem)] w-px bg-border" />
                  )}
                  <span
                    className={cn(
                      "z-10 flex size-7 shrink-0 items-center justify-center rounded-full border-2",
                      done &&
                        !hasil &&
                        "border-slate-700 bg-slate-700 text-white dark:border-slate-300 dark:bg-slate-300 dark:text-slate-900",
                      hasil === "dikoreksi" && "border-emerald-600 bg-emerald-600 text-white",
                      hasil === "tanpa_koreksi" && "border-orange-600 bg-orange-600 text-white",
                      current && "border-slate-700 bg-card text-slate-700 dark:border-slate-300 dark:text-slate-300",
                      !done && !current && "border-border bg-card text-muted-foreground"
                    )}
                  >
                    {hasil === "tanpa_koreksi" ? (
                      <CircleMinus className="size-3.5" />
                    ) : done ? (
                      <Check className="size-3.5" />
                    ) : current ? (
                      <Clock className="size-3.5" />
                    ) : null}
                  </span>
                  <div className={cn(!done && !current && "opacity-60")}>
                    <p
                      className={cn(
                        "text-sm font-semibold leading-tight text-foreground",
                        hasil === "dikoreksi" && "text-emerald-700 dark:text-emerald-400",
                        hasil === "tanpa_koreksi" && "text-orange-700 dark:text-orange-400"
                      )}
                    >
                      {l.Status}
                    </p>
                    {l.Keterangan && <p className="mt-1 text-xs leading-snug text-foreground/80">{l.Keterangan}</p>}
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {new Date(l.TanggalStatus).toLocaleString("id-ID")}
                      <br />
                      {l.Oleh || "System"}
                    </p>
                  </div>
                </li>
              )
            })}
          </ol>
        </Panel>

        {/* Kolom Kanan: 1 Kartu Detail Pengaduan + 1 Kartu Tanggapan Petugas */}
        <div className="space-y-6 lg:col-span-8">
          {/* 1 Kartu Detail Pengaduan */}
          <Panel className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4">
              <div className="flex items-center gap-3">
                <span className="flex size-9 items-center justify-center rounded-lg border bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  <FileText className="size-4" />
                </span>
                <div>
                  <h2 className="font-semibold text-foreground">Detail Pengaduan</h2>
                  <p className="font-mono text-xs text-muted-foreground">{p.NomorPengaduan}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-1.5">
                <HasilPengaduanBadge status={p.StatusPengaduan} koreksiDiterapkan={p.koreksi_diterapkan} adaTanggal={!!p.tanggal_absensi} />
                <StatusBadge status={p.StatusPengaduan} />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted-foreground">Periode Terkait</p>
                <p className="mt-0.5 text-sm font-semibold text-foreground">{p.Periode}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Tanggal Diajukan</p>
                <p className="mt-0.5 text-sm font-semibold text-foreground">
                  {new Date(p.TanggalPengaduan).toLocaleDateString("id-ID", {
                    day: "2-digit",
                    month: "long",
                    year: "numeric",
                  })}
                </p>
              </div>
            </div>

            {p.tanggal_absensi && (
              <div className="rounded-lg border bg-muted/40 p-4">
                <p className="text-xs text-muted-foreground">Koreksi absensi yang diajukan</p>
                <p className="mt-1 text-sm font-semibold text-foreground">{p.tanggal_absensi_label}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-md border bg-card px-2 py-1 font-semibold">{p.status_tercatat_label || p.status_tercatat}</span>
                  <span className="text-muted-foreground">→</span>
                  <span className="rounded-md border border-primary/30 bg-primary/10 px-2 py-1 font-semibold text-primary">
                    {p.status_diajukan_label || p.status_diajukan}
                  </span>
                  {p.jam_masuk_diajukan && (
                    <span className="rounded-md border bg-card px-2 py-1 font-mono text-[11px] text-muted-foreground">
                      IN {p.jam_masuk_diajukan} · OUT {p.jam_pulang_diajukan ?? "—"}
                    </span>
                  )}
                </div>
                {selesai &&
                  (p.koreksi_diterapkan ? (
                    <p className="mt-3 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-200">
                      Absensi tanggal ini sudah dikoreksi oleh Kepegawaian sesuai pengajuan Anda.
                    </p>
                  ) : (
                    <p className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
                      Pengaduan diselesaikan tanpa koreksi: absensi tanggal ini tidak diubah (mis. rekap sudah disetujui PJ Unit). Baca tanggapan Kepegawaian di bawah untuk alasannya.
                    </p>
                  ))}
              </div>
            )}

            {p.Judul && (
              <div className="border-t pt-4">
                <p className="text-xs text-muted-foreground">Judul Pengaduan</p>
                <p className="mt-1 text-sm font-semibold text-foreground">{p.Judul}</p>
              </div>
            )}

            <div className="border-t pt-4">
              <p className="text-xs text-muted-foreground">Uraian Pengaduan</p>
              <p className="mt-1.5 text-sm leading-relaxed text-foreground whitespace-pre-line">{p.Isi}</p>
            </div>

            {p.FileLampiran && (
              <div className="border-t pt-4">
                <p className="mb-1.5 text-xs text-muted-foreground">Lampiran Bukti</p>
                <button
                  type="button"
                  onClick={bukaLampiran}
                  disabled={openingFile}
                  className="inline-flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-xs font-medium text-primary hover:bg-muted/40 transition-colors"
                >
                  <Paperclip className="size-3.5 text-slate-500 dark:text-slate-400" />
                  <span>{p.FileLampiran}</span>
                  <ExternalLink className="size-3" />
                </button>
              </div>
            )}
          </Panel>

          {/* Kartu Tanggapan Petugas */}
          <Panel className="space-y-4">
            <div className="flex items-center justify-between border-b pb-3.5">
              <div className="flex items-center gap-2.5">
                <span className="flex size-8 items-center justify-center rounded-lg border bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  <MessageSquare className="size-4" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-foreground">Tanggapan Petugas</h2>
                  <p className="text-[11px] text-muted-foreground">
                    Balasan dan tindak lanjut resmi dari Bidang Kepegawaian Unit.
                  </p>
                </div>
              </div>
              {tanggapanPetugas.length > 0 && (
                <span className="text-xs text-muted-foreground">{tanggapanPetugas.length} tanggapan</span>
              )}
            </div>

            {tanggapanPetugas.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                Belum ada tanggapan dari petugas.
              </p>
            ) : (
              <div className="space-y-3">
                {tanggapanPetugas.map((m, i) => (
                  <div key={i} className="rounded-lg border bg-card p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2.5">
                      <Badge
                        variant="outline"
                        className="border-sky-200 bg-sky-50 text-[11px] font-semibold text-sky-800 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300"
                      >
                        {m.dari}
                      </Badge>
                      <span className="text-[11px] text-muted-foreground">{m.waktu}</span>
                    </div>
                    <p className="mt-3 text-xs leading-relaxed text-foreground whitespace-pre-line">{m.teks}</p>
                    {m.lampiran && (
                      <div className="mt-3">
                        <span className="inline-flex items-center gap-2 rounded-md border bg-card px-2.5 py-1.5 text-[11px] font-medium text-foreground">
                          <Paperclip className="size-3 text-slate-500 dark:text-slate-400" />
                          {m.lampiran}
                          <ExternalLink className="size-3 text-muted-foreground" />
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {selesai && (
              <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50/60 p-4 dark:border-emerald-900 dark:bg-emerald-950/20">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                <div>
                  <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">Pengaduan Selesai</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    Tiket pengaduan ini telah diselesaikan sesuai ketentuan.
                  </p>
                </div>
              </div>
            )}
          </Panel>
        </div>
      </div>
    </div>
  )
}
