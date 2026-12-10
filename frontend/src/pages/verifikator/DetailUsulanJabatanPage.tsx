import { useCallback, useEffect, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { AlertTriangle, ArrowLeft, CheckCircle2, Download, FileText, Info, Loader2, TrendingUp } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Field, PageHeading, Panel } from "@/components/pegawai/shared"
import { StatusVerifBadge } from "@/components/verifikator/shared"
import { verifikatorService } from "@/services/verifikatorService"
import { api } from "@/lib/api"
import type { StatusVerif } from "@/types/verifikator"
import { rupiah } from "@/lib/format"
import { cn } from "@/lib/utils"

interface DokumenItem {
  id: number
  judul: string
  ket?: string
  ukuran_kb?: number | null
  ada_file?: boolean
  preview_url?: string
  download_url?: string | null
}

interface UsulanDetail {
  id: string
  nama: string
  nip: string
  unit: string
  statusKepegawaian: string
  jenis: string
  jabatanLama: string
  jabatanBaru: string
  gradeLama: number
  gradeBaru: number
  nilaiLama: number
  nilaiBaru: number
  berlakuLama: string
  berlakuBaru: string
  mulai?: string
  diajukan: string
  diajukanOleh: string
  status: StatusVerif
  dasar: string
  dokumen?: DokumenItem | null
  dokumen_sk?: DokumenItem | null
  dokumen_spmt?: DokumenItem | null
  penanda?: { tipe: "ok" | "warn"; judul: string; ket: string }[]
  dampak?: number
  bisa_memutuskan?: boolean
}

const Nomor = ({ n, judul, desk }: { n: string; judul: string; desk: string }) => (
  <div className="flex items-center gap-3 border-b pb-4">
    <span className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">{n}</span>
    <div>
      <h2 className="font-semibold leading-tight">{judul}</h2>
      <p className="text-xs text-muted-foreground">{desk}</p>
    </div>
  </div>
)

export default function DetailUsulanJabatanPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [u, setU] = useState<UsulanDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [tabDok, setTabDok] = useState<"sk" | "spmt">("sk")
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null)
  const [loadingPdf, setLoadingPdf] = useState(false)
  const [pdfError, setPdfError] = useState<string | null>(null)
  // Dialogs dihapus - read-only mode

  const loadDetail = useCallback(async () => {
    if (!id) return
    setLoading(true)
    setErrorMsg(null)
    try {
      const detail: UsulanDetail = await verifikatorService.getUsulanDetail(id)
      setU(detail)
      if (!detail.dokumen_sk && detail.dokumen_spmt) {
        setTabDok("spmt")
      } else {
        setTabDok("sk")
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || "Gagal memuat detail usulan jabatan.")
      setU(null)
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    loadDetail()
  }, [loadDetail])

  const aktifDok = u ? (tabDok === "sk" ? u.dokumen_sk ?? u.dokumen : u.dokumen_spmt) : null

  useEffect(() => {
    let revokedUrl: string | null = null
    if (!aktifDok?.preview_url || !aktifDok?.ada_file) {
      setPdfBlobUrl(null)
      setPdfError(aktifDok ? "Berkas PDF fisik belum tersedia di server." : null)
      return
    }

    setLoadingPdf(true)
    setPdfError(null)
    api
      .get(aktifDok.preview_url, { responseType: "blob" })
      .then((res) => {
        const blob = new Blob([res.data], { type: "application/pdf" })
        const url = URL.createObjectURL(blob)
        revokedUrl = url
        setPdfBlobUrl(url)
      })
      .catch((err) => {
        setPdfBlobUrl(null)
        setPdfError(err?.response?.data?.message || "Gagal memuat berkas PDF.")
      })
      .finally(() => setLoadingPdf(false))

    return () => {
      if (revokedUrl) URL.revokeObjectURL(revokedUrl)
    }
  }, [aktifDok?.preview_url, aktifDok?.ada_file])

  if (loading) {
    return (
      <Panel className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Memuat detail usulan jabatan...
      </Panel>
    )
  }

  if (!u) {
    return (
      <Panel className="space-y-3">
        <p className="text-sm text-destructive">{errorMsg || "Usulan tidak ditemukan."}</p>
        <Link to="/verifikator/jabatan" className="inline-block text-xs font-semibold text-primary hover:underline">
          Kembali ke daftar
        </Link>
      </Panel>
    )
  }

  const sudahDiputuskan = u.status !== "Diajukan" && !u.bisa_memutuskan
  const penandaList = Array.isArray(u.penanda) ? u.penanda : []
  const dampak = Number(u.dampak ?? 0)

  const baris: [string, string | number, string | number][] = [
    ["Jabatan", u.jabatanLama ?? "-", u.jabatanBaru ?? "-"],
    ["Grade", u.gradeLama ?? "-", u.gradeBaru ?? "-"],
    ["Nilai Jabatan", Number(u.nilaiLama ?? 0).toLocaleString("id-ID"), Number(u.nilaiBaru ?? 0).toLocaleString("id-ID")],
    ["Berlaku sejak", u.berlakuLama ?? "-", u.berlakuBaru ?? "-"],
  ]

  function handleDownload() {
    if (!aktifDok?.preview_url || !aktifDok?.ada_file) {
      toast.info("Berkas PDF belum tersedia untuk diunduh.")
      return
    }
    api
      .get(`${aktifDok.preview_url}?download=1`, { responseType: "blob" })
      .then((res) => {
        const blobUrl = URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }))
        const a = document.createElement("a")
        a.href = blobUrl
        a.download = aktifDok.judul || "dokumen.pdf"
        a.click()
        URL.revokeObjectURL(blobUrl)
      })
      .catch(() => toast.error("Gagal mengunduh dokumen PDF."))
  }



  return (
    <>
      <Link to="/verifikator/jabatan" className="mb-3 inline-flex items-center gap-1 text-xs text-primary hover:underline">
        <ArrowLeft className="size-3" /> Kembali Detail Usulan Perubahan Jabatan/Grade
      </Link>
      <PageHeading title="Detail Usulan Perubahan Jabatan/Grade" desc={u.id} action={<StatusVerifBadge status={u.status} />} />

      {/* READ-ONLY INFO BANNER */}
      <div className="mb-4 rounded-lg border border-blue-200 dark:border-blue-800/60 bg-blue-50 dark:bg-blue-950/40 p-4">
        <div className="flex items-start gap-3">
          <div className="rounded-full bg-blue-100 dark:bg-blue-900/40 p-2">
            <svg className="size-5 text-blue-600 dark:text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <div className="flex-1">
            <h4 className="text-sm font-semibold text-blue-900 dark:text-blue-200">Mode Audit Log (READ-ONLY)</h4>
            <p className="mt-1 text-xs text-blue-700 dark:text-blue-300">
              Halaman ini hanya untuk melihat histori usulan perubahan jabatan/grade. 
              Approval usulan kini dilakukan oleh PJ Unit, kemudian sistem akan otomatis menetapkan perubahan data pegawai.
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-6 pb-20">
        <Panel className="space-y-4">
          <Nomor n="01" judul="Identitas Pegawai" desk="Data pegawai yang diusulkan." />
          <div className="grid gap-5 sm:grid-cols-3">
            <Field label="Nama" value={u.nama} />
            <Field label="NIP" value={u.nip} />
            <Field label="Unit kerja" value={u.unit} />
            <Field label="Status kepegawaian" value={u.statusKepegawaian} />
            <Field label="Jenis perubahan" value={u.jenis} />
            <Field label="Diajukan oleh" value={u.diajukanOleh} />
          </div>
        </Panel>

        <Panel className="space-y-4">
          <Nomor n="02" judul="Perbandingan Data" desk="Baris hijau menunjukkan nilai yang berubah." />
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-xs">
              <thead className="bg-muted/50 text-left text-[11px] text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Komponen</th>
                  <th className="px-4 py-3 font-medium">Lama</th>
                  <th className="px-4 py-3 font-medium">Baru</th>
                </tr>
              </thead>
              <tbody>
                {baris.map(([k, lama, baru]) => (
                  <tr key={k} className={cn("border-t", String(lama) !== String(baru) && "bg-primary/5")}>
                    <td className="px-4 py-3 text-muted-foreground">{k}</td>
                    <td className="px-4 py-3 font-bold">{lama}</td>
                    <td className="px-4 py-3 font-bold">{baru}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-start gap-2 rounded-lg bg-primary/5 p-3 text-xs">
            <Info className="mt-0.5 size-4 shrink-0 text-primary" />
            <div>
              <p className="font-semibold text-primary">Dasar ketentuan</p>
              <p className="text-muted-foreground">“{u.dasar || "-"}”</p>
            </div>
          </div>
        </Panel>

        <Panel className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Nomor
              n="03"
              judul="Dokumen Pendukung"
              desk={aktifDok ? `${aktifDok.judul}${aktifDok.ukuran_kb ? ` (${aktifDok.ukuran_kb} KB)` : ""}` : "Belum ada dokumen diunggah"}
            />
            {(u.dokumen_sk || u.dokumen_spmt) && (
              <div className="flex items-center gap-1.5 rounded-lg border bg-muted/40 p-1 text-xs">
                {u.dokumen_sk && (
                  <button
                    type="button"
                    onClick={() => setTabDok("sk")}
                    className={cn(
                      "rounded-md px-3 py-1 font-medium transition-colors",
                      tabDok === "sk" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    SK Jabatan
                  </button>
                )}
                {u.dokumen_spmt && (
                  <button
                    type="button"
                    onClick={() => setTabDok("spmt")}
                    className={cn(
                      "rounded-md px-3 py-1 font-medium transition-colors",
                      tabDok === "spmt" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    SPMT
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="overflow-hidden rounded-lg border">
            <div className="flex items-center justify-between bg-slate-700 px-3 py-2 text-xs text-white">
              <span className="flex items-center gap-1.5 font-medium">
                <FileText className="size-3.5" />
                {aktifDok?.judul || "Pratinjau Dokumen PDF"}
              </span>
              <button type="button" className="flex items-center gap-1 hover:underline" onClick={handleDownload}>
                <Download className="size-4" /> Unduh PDF
              </button>
            </div>
            <div className="flex min-h-[480px] items-center justify-center bg-slate-100 dark:bg-muted">
              {loadingPdf ? (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" /> Memuat berkas PDF...
                </div>
              ) : pdfBlobUrl ? (
                <iframe src={pdfBlobUrl} title={aktifDok?.judul || "Dokumen PDF"} className="h-[520px] w-full border-0" />
              ) : (
                <div className="p-6 text-center text-xs text-muted-foreground">
                  {pdfError || "Tidak ada berkas PDF yang diunggah pada usulan ini."}
                </div>
              )}
            </div>
          </div>
        </Panel>

        <div className="grid gap-6 lg:grid-cols-3">
          <Panel className="lg:col-span-2">
            <h2 className="mb-3 font-semibold">Penanda Otomatis</h2>
            {penandaList.length === 0 ? (
              <p className="text-xs text-muted-foreground">Tidak ada penanda otomatis.</p>
            ) : (
              <ul className="divide-y">
                {penandaList.map((x) => (
                  <li key={x.judul} className="flex gap-3 py-3 text-xs">
                    {x.tipe === "ok" ? (
                      <CheckCircle2 className="size-4 shrink-0 text-primary" />
                    ) : (
                      <AlertTriangle className="size-4 shrink-0 text-orange-600 dark:text-orange-400" />
                    )}
                    <div>
                      <p className="font-semibold">{x.judul}</p>
                      <p className="text-[11px] text-muted-foreground">{x.ket}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel>
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <TrendingUp className="size-4" />
            </span>
            <p className="mt-3 text-[11px] text-muted-foreground">Estimasi Dampak</p>
            <p className="text-2xl font-bold">{dampak >= 0 ? `+ ${rupiah(dampak)}` : rupiah(dampak)}</p>
            <p className="mt-1 text-[10px] text-muted-foreground">Perkiraan selisih nilai jabatan per bulan. Informasi saja, bukan nilai penetapan.</p>
          </Panel>
        </div>

        {sudahDiputuskan && (
          <Panel className="flex items-center gap-3 p-4">
            <CheckCircle2 className="size-6 text-primary" />
            <div>
              <p className="text-xs font-semibold text-primary">
                {u.status === "Dikembalikan" ? "Usulan telah dikembalikan" : "Usulan telah diverifikasi"}
              </p>
              <p className="text-[11px] text-muted-foreground">Keputusan tercatat dan tidak dapat diubah.</p>
            </div>
          </Panel>
        )}
      </div>

      {/* READ-ONLY: No action buttons, hanya tombol kembali */}
      <div className="sticky bottom-0 -mx-4 flex justify-between border-t bg-card px-4 py-3 md:-mx-8 md:px-8">
        <Button variant="outline" onClick={() => navigate("/verifikator/jabatan")}>
          <ArrowLeft /> Kembali ke Log Usulan
        </Button>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Info className="size-4" />
          <span>Mode Read-Only: Approval dilakukan oleh PJ Unit</span>
        </div>
      </div>

      {/* Dialogs dihapus - tidak digunakan lagi */}
    </>
  )
}
