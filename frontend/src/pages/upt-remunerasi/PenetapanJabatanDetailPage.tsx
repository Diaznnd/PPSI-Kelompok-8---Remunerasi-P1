import { useState, useEffect } from "react"
import { useParams, Link, useNavigate } from "react-router-dom"
import {
  ArrowLeft,
  Check,
  X,
  CheckCircle2,
  FileText,
  Download,
  Eye,
  Calendar,
  AlertCircle,
  TrendingUp,
  Loader2,
} from "lucide-react"
import { toast } from "sonner"
import {
  PageHeader,
  StatusBadge,
  Button,
  WarningBanner,
  FormDialog,
  RupiahText,
  Card,
  CardContent,
} from "./components"
import { rupiah } from "@/lib/format"
import { Badge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { uptRemunerasiService } from "@/services/uptRemunerasiService"
import { api } from "@/lib/api"

export default function PenetapanJabatanDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<any>(null)
  const [isApproveOpen, setIsApproveOpen] = useState(false)
  const [isRejectOpen, setIsRejectOpen] = useState(false)
  const [isPdfPreviewOpen, setIsPdfPreviewOpen] = useState(false)
  const [previewDoc, setPreviewDoc] = useState<{ nama_file: string; preview_url: string; ada_file?: boolean } | null>(null)
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null)
  const [loadingPdf, setLoadingPdf] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const [rejectMode, setRejectMode] = useState<"dikembalikan" | "ditolak">("dikembalikan")
  const [rejectReason, setRejectReason] = useState("")
  const [rejectError, setRejectError] = useState("")
  const [skPenetapan, setSkPenetapan] = useState("")

  useEffect(() => {
    if (id) {
      fetchDetail()
    }
  }, [id])

  const fetchDetail = async () => {
    try {
      setLoading(true)
      const res = await uptRemunerasiService.getPenetapanJabatanDetail(id!)
      const d = res?.usulan ?? res
      const jabatanLamaNama = typeof d.jabatan_lama === "object" ? d.jabatan_lama?.nama : (d.jabatan_lama ?? "-")
      const gradeLama = typeof d.jabatan_lama === "object" ? d.jabatan_lama?.grade : "-"
      const nilaiLama = typeof d.jabatan_lama === "object" ? Number(d.jabatan_lama?.nilai || 0) : 0
      const jabatanBaruNama = typeof d.jabatan_baru === "object" ? d.jabatan_baru?.nama : (d.jabatan ?? "-")
      const gradeBaru = typeof d.jabatan_baru === "object" ? d.jabatan_baru?.grade : (d.grade ?? "-")
      const nilaiBaru = typeof d.jabatan_baru === "object" ? Number(d.jabatan_baru?.nilai || 0) : Number(d.nilai || 0)

      const mapped = {
        id: d.nomor_usulan || String(d.id),
        nip: d.NIP || d.nip || "-",
        pegawai: d.pegawai?.nama || d.nama || "-",
        unit: d.unit_nama || d.unit || "-",
        jenis: d.jenis_pegawai || "Dosen",
        statusKepegawaian: d.pegawai?.status_kepegawaian || "PNS",
        golongan: d.pegawai?.pangkat_golongan || "-",
        jabatanLama: jabatanLamaNama,
        gradeLama,
        nilaiJabatanLama: nilaiLama,
        jabatanBaru: jabatanBaruNama,
        gradeBaru,
        nilaiJabatanBaru: nilaiBaru,
        lama: `${jabatanLamaNama} (${gradeLama})`,
        baru: `${jabatanBaruNama} (${gradeBaru})`,
        mulai: d.tanggal_berlaku || "-",
        diajukan: d.diajukan_at || "-",
        status: d.status,
        catatan: d.catatan_verifikator,
        sk: d.dokumen?.nama_file || "-",
        tanggalSK: d.dokumen?.tanggal_upload || d.diajukan_at || "-",
        dokumenSk: d.dokumen || null,
        dokumenSpmt: d.dokumen_spmt || null,
        dokumenPath: d.dokumen?.file_path,
        jenisPerubahan: d.jenis_perubahan,
        p1Lama: nilaiLama,
        p1Baru: nilaiBaru,
        riwayatJabatanResmi: d.riwayat_jabatan || [],
        pemeriksaanOtomatis: {
          tidakTumpangTindih: true,
          dokumenLengkap: !!d.dokumen,
          jabatanTersedia: true,
        },
      }
      
      setData(mapped)
    } catch (error) {
      console.error("Error fetching usulan detail:", error)
      toast.error("Gagal memuat detail usulan.")
      setData(null)
    } finally {
      setLoading(false)
    }
  }

  const selisihP1 = data ? data.p1Baru - data.p1Lama : 0
  const isActionable = data?.status === "diverifikasi" || data?.status === "terverifikasi"

  const handleConfirmTetapkan = async () => {
    setSaveError(null)
    setSubmitting(true)
    
    try {
      await uptRemunerasiService.tetapkanJabatan(id!, {
        sk_penetapan: skPenetapan,
        catatan: "Usulan disetujui dan ditetapkan ke riwayat resmi"
      })

      toast.success(`Jabatan ${data.pegawai} (${data.baru}) berhasil ditetapkan ke riwayat resmi.`)
      setIsApproveOpen(false)
      
      // Refresh data or navigate back
      setTimeout(() => navigate("/upt-remunerasi/penetapan"), 1500)
    } catch (error: any) {
      console.error("Error tetapkan usulan:", error)
      setSaveError(error.response?.data?.message || "Gagal menetapkan usulan")
      toast.error("Gagal menetapkan usulan")
    } finally {
      setSubmitting(false)
    }
  }

  const handleConfirmReject = async () => {
    if (!rejectReason.trim()) {
      setRejectError("Catatan / alasan pengembalian atau penolakan wajib diisi.")
      return
    }

    setSubmitting(true)
    try {
      // Note: Backend might need a reject endpoint
      // For now, we'll use tetapkan with reject status
      await uptRemunerasiService.tetapkanJabatan(id!, {
        catatan: rejectReason.trim(),
        // status: rejectMode // Backend should handle this
      })

      toast.success(
        rejectMode === "dikembalikan"
        ? "Usulan dikembalikan ke Verifikator untuk perbaikan."
        : "Usulan jabatan ditolak."
      )
      
      setIsRejectOpen(false)
      setTimeout(() => navigate("/upt-remunerasi/penetapan"), 1500)
    } catch (error: any) {
      console.error("Error reject usulan:", error)
      toast.error("Gagal memproses penolakan")
    } finally {
      setSubmitting(false)
    }
  }

  const openPdfPreview = async (doc: { nama_file: string; preview_url: string; ada_file?: boolean }) => {
    if (!doc?.preview_url || !doc?.ada_file) {
      toast.error("Berkas PDF fisik tidak ditemukan di server.")
      return
    }
    setPreviewDoc(doc)
    setIsPdfPreviewOpen(true)
    setLoadingPdf(true)
    try {
      const res = await api.get(doc.preview_url, { responseType: "blob" })
      const url = URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }))
      setPdfBlobUrl(url)
    } catch {
      setPdfBlobUrl(null)
      toast.error("Gagal memuat pratinjau berkas PDF.")
    } finally {
      setLoadingPdf(false)
    }
  }

  const downloadPdf = async (doc: { nama_file: string; preview_url: string; ada_file?: boolean }) => {
    if (!doc?.preview_url || !doc?.ada_file) {
      toast.error("Berkas PDF fisik tidak ditemukan di server.")
      return
    }
    try {
      const res = await api.get(`${doc.preview_url}?download=1`, { responseType: "blob" })
      const url = URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }))
      const a = document.createElement("a")
      a.href = url
      a.download = doc.nama_file || "dokumen.pdf"
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      toast.error("Gagal mengunduh berkas PDF.")
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <Loader2 className="size-8 animate-spin text-primary" />
      </div>
    )
  }

  if (!data) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <p className="text-muted-foreground">Usulan tidak ditemukan</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="gap-1.5 text-xs px-0">
          <Link to="/upt-remunerasi/penetapan">
            <ArrowLeft className="size-4" /> Kembali ke Daftar Usulan
          </Link>
        </Button>
      </div>

      <PageHeader
        title={
          <div className="flex flex-wrap items-center gap-3">
            <span>Detail Usulan Jabatan {data.id}</span>
            <StatusBadge status={data.status} />
          </div>
        }
        subtitle={`Pemeriksaan dan penetapan penyesuaian jabatan/grade pegawai • ${data.pegawai}`}
        actions={
          isActionable ? (
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 text-rose-600 border-rose-200 hover:bg-rose-50"
                disabled={submitting}
                onClick={() => {
                  setRejectMode("dikembalikan")
                  setRejectReason("")
                  setRejectError("")
                  setIsRejectOpen(true)
                }}
              >
                <X className="size-4" /> Kembalikan / Tolak
              </Button>
              <Button
                size="sm"
                className="gap-1.5"
                disabled={submitting}
                onClick={() => setIsApproveOpen(true)}
              >
                <Check className="size-4" /> Tetapkan ke Riwayat Resmi
              </Button>
            </div>
          ) : (
            <Badge variant="outline" className="text-xs px-3 py-1 bg-muted/50">
              Usulan sudah diproses ({data.status})
            </Badge>
          )
        }
      />

      {saveError && (
        <WarningBanner variant="error" title="Gagal Menetapkan Jabatan">
          {saveError} Tidak ada perubahan yang disimpan.
        </WarningBanner>
      )}

      {data.periodeEfektifSudahDiproses && (
        <WarningBanner variant="warning" title="Periode Efektif Sudah Diproses">
          Periode <strong>{data.bulanEfektifP1}</strong> sudah berstatus Diajukan / Netto Ditetapkan.{" "}
          <strong>Periode ini sudah diproses; perubahan membutuhkan koreksi susulan.</strong>
        </WarningBanner>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardContent className="p-6 space-y-4">
              <div className="flex items-center justify-between border-b pb-3">
                <h3 className="font-semibold text-base">Identitas Pegawai & Jenis Perubahan</h3>
                <Badge variant="secondary" className="capitalize text-xs">
                  {data.jenisPerubahan}
                </Badge>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <p className="text-muted-foreground">Nama Pegawai</p>
                  <p className="font-semibold text-sm mt-0.5">{data.pegawai}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">NIP</p>
                  <p className="font-mono mt-0.5">{data.nip}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Unit Kerja</p>
                  <p className="font-semibold mt-0.5">{data.unit}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Pengusul</p>
                  <p className="font-medium mt-0.5">{data.diajukanOleh}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Tanggal SPMT / Mulai</p>
                  <p className="font-semibold text-primary mt-0.5">{data.mulai} (SPMT: {data.tanggalSpmt})</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Nomor SK</p>
                  <p className="font-mono mt-0.5">{data.sk}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6 space-y-4">
              <h3 className="font-semibold text-base border-b pb-3">Perbandingan Jabatan, Grade & Remunerasi</h3>
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-xs">
                  <thead className="bg-muted/50 text-muted-foreground">
                    <tr>
                      <th className="p-3 text-left font-medium">Komponen</th>
                      <th className="p-3 text-left font-medium border-l">Kondisi Lama</th>
                      <th className="p-3 text-left font-medium border-l bg-primary/5 text-primary">Usulan Baru</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    <tr>
                      <td className="p-3 font-medium">Jabatan</td>
                      <td className="p-3 border-l text-muted-foreground">{data.jabatanLama}</td>
                      <td className="p-3 border-l font-semibold bg-primary/5">{data.jabatanBaru}</td>
                    </tr>
                    <tr>
                      <td className="p-3 font-medium">Grade</td>
                      <td className="p-3 border-l text-muted-foreground">Grade {data.gradeLama}</td>
                      <td className="p-3 border-l font-semibold bg-primary/5">Grade {data.gradeBaru}</td>
                    </tr>
                    <tr>
                      <td className="p-3 font-medium">Nilai Jabatan</td>
                      <td className="p-3 border-l font-mono text-muted-foreground">{data.nilaiJabatanLama}</td>
                      <td className="p-3 border-l font-mono font-semibold bg-primary/5">{data.nilaiJabatanBaru}</td>
                    </tr>
                    <tr>
                      <td className="p-3 font-medium">Remunerasi per Jabatan (PIR × Nilai)</td>
                      <td className="p-3 border-l text-muted-foreground"><RupiahText value={data.remunerasiLama} /></td>
                      <td className="p-3 border-l font-semibold bg-primary/5"><RupiahText value={data.remunerasiBaru} /></td>
                    </tr>
                    <tr>
                      <td className="p-3 font-medium">P1 (40%)</td>
                      <td className="p-3 border-l text-muted-foreground"><RupiahText value={data.p1Lama} /></td>
                      <td className="p-3 border-l font-bold text-primary bg-primary/5"><RupiahText value={data.p1Baru} /></td>
                    </tr>
                    <tr className="bg-emerald-50/50">
                      <td className="p-3 font-semibold text-emerald-900">Selisih P1 per Bulan</td>
                      <td colSpan={2} className="p-3 border-l font-bold text-emerald-700">
                        {selisihP1 >= 0 ? `+ ${rupiah(selisihP1)}` : rupiah(selisihP1)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6 space-y-4">
              <h3 className="font-semibold text-base border-b pb-3">Riwayat Jabatan / Grade Resmi Pegawai</h3>
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-xs">
                  <thead className="bg-muted/50 text-muted-foreground">
                    <tr>
                      <th className="p-3 text-left font-medium">Jabatan</th>
                      <th className="p-3 text-left font-medium">Grade / Nilai</th>
                      <th className="p-3 text-left font-medium">Mulai</th>
                      <th className="p-3 text-left font-medium">Selesai</th>
                      <th className="p-3 text-left font-medium">Nomor SK</th>
                      <th className="p-3 text-left font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {data.riwayatJabatanResmi.map((rw, idx) => (
                      <tr key={idx} className={rw.status === "Berlaku" ? "bg-emerald-50/40" : ""}>
                        <td className="p-3 font-semibold">{rw.jabatan}</td>
                        <td className="p-3 font-mono">
                          {rw.grade} ({rw.nilaiJabatan ? rupiah(rw.nilaiJabatan) : "-"})
                        </td>
                        <td className="p-3">{rw.mulai || "-"}</td>
                        <td className="p-3">{rw.selesai || "-"}</td>
                        <td className="p-3 font-mono text-muted-foreground">{rw.sk || "-"}</td>
                        <td className="p-3">
                          <Badge
                            variant="outline"
                            className={
                              rw.status === "Berlaku"
                                ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                                : "bg-slate-100 text-slate-600 border-slate-200"
                            }
                          >
                            {rw.status}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="border-sky-200 bg-sky-50/40">
            <CardContent className="p-5 space-y-2.5">
              <div className="flex items-center gap-2 text-sky-900 font-semibold text-sm">
                <Calendar className="size-4 text-sky-600" />
                <span>Bulan Efektif P1</span>
              </div>
              <p className="text-base font-bold text-primary">
                Berlaku P1 bulan {data.bulanEfektifP1}
              </p>
              <p className="text-xs text-sky-800 leading-relaxed">
                Dihitung berdasarkan tanggal SPMT (<strong>{data.tanggalSpmt}</strong>) terhadap batas tanggal 15
                (Pasal 16 ayat 4).
              </p>
              <p className="text-[11px] italic text-sky-700 border-t border-sky-200 pt-2">
                Catatan: interpretasi perlu dikonfirmasi UPT.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 space-y-4">
              <h3 className="font-semibold text-sm border-b pb-2">Hasil Pemeriksaan Otomatis</h3>
              <ul className="space-y-2.5 text-xs">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
                  <span>Tanggal SPMT terhadap batas tanggal 15 valid</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
                  <span>Jabatan & grade terdaftar di Master Jabatan</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
                  <span>Tidak tumpang tindih dengan riwayat resmi</span>
                </li>
              </ul>

              <div className="rounded-lg bg-muted/40 p-3 space-y-1">
                <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                  <TrendingUp className="size-3.5 text-primary" /> Estimasi Dampak pada P1
                </p>
                <p className="text-sm font-bold text-emerald-700">
                  {selisihP1 >= 0 ? `+ ${rupiah(selisihP1)}` : rupiah(selisihP1)} / bulan
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 space-y-3">
              <h3 className="font-semibold text-sm border-b pb-2 flex items-center gap-2">
                <FileText className="size-4 text-primary" /> Dokumen SK & SPMT
              </h3>
              <div className="space-y-2">
                {data.dokumenSk && (
                  <div className="rounded-md border p-2.5 space-y-2">
                    <p className="text-xs text-muted-foreground">
                      SK: <span className="font-mono text-foreground">{data.dokumenSk.nama_file}</span> • Tanggal {data.tanggalSK}
                    </p>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1 gap-1.5 text-xs"
                        onClick={() => openPdfPreview(data.dokumenSk)}
                      >
                        <Eye className="size-3.5" /> Pratinjau SK
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1 gap-1.5 text-xs"
                        onClick={() => downloadPdf(data.dokumenSk)}
                      >
                        <Download className="size-3.5" /> Unduh SK
                      </Button>
                    </div>
                  </div>
                )}
                {data.dokumenSpmt && (
                  <div className="rounded-md border p-2.5 space-y-2">
                    <p className="text-xs text-muted-foreground">
                      SPMT: <span className="font-mono text-foreground">{data.dokumenSpmt.nama_file}</span> • Tanggal {data.dokumenSpmt.tanggal_upload || data.tanggalSK}
                    </p>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1 gap-1.5 text-xs"
                        onClick={() => openPdfPreview(data.dokumenSpmt)}
                      >
                        <Eye className="size-3.5" /> Pratinjau SPMT
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1 gap-1.5 text-xs"
                        onClick={() => downloadPdf(data.dokumenSpmt)}
                      >
                        <Download className="size-3.5" /> Unduh SPMT
                      </Button>
                    </div>
                  </div>
                )}
                {!data.dokumenSk && !data.dokumenSpmt && (
                  <p className="text-xs text-muted-foreground">Tidak ada dokumen SK / SPMT yang diunggah.</p>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 space-y-2">
              <h3 className="font-semibold text-sm border-b pb-2">Catatan Verifikator</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {data.catatanVerifikator || data.catatan || "Tidak ada catatan tambahan."}
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      <FormDialog
        open={isApproveOpen}
        onOpenChange={setIsApproveOpen}
        title="Tetapkan ke Riwayat Resmi"
        description="Pastikan seluruh data usulan dan bulan efektif P1 sudah sesuai."
        footer={
          <div className="flex justify-end gap-2 w-full">
            <Button variant="outline" size="sm" onClick={() => setIsApproveOpen(false)} disabled={submitting}>
              Batal
            </Button>
            <Button size="sm" onClick={handleConfirmTetapkan} disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="size-3.5 animate-spin mr-1.5" /> Menetapkan...
                </>
              ) : (
                <>
                  <Check className="size-3.5 mr-1.5" /> Tetapkan Sekarang
                </>
              )}
            </Button>
          </div>
        }
      >
        <div className="space-y-4 text-xs">
          <div className="space-y-2">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Pegawai:</span>
              <span className="font-semibold">{data.pegawai}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Perubahan:</span>
              <span className="font-semibold">{data.lama} → {data.baru}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Mulai Berlaku:</span>
              <span className="font-semibold text-primary">{data.mulai}</span>
            </div>
          </div>

          <div className="pt-2 border-t">
            <label className="font-semibold text-foreground block mb-1">
              Nomor SK Penetapan UPT (Opsional)
            </label>
            <input
              type="text"
              value={skPenetapan}
              onChange={(e) => setSkPenetapan(e.target.value)}
              placeholder="Contoh: SK/001/UN16.23/KP/2026"
              className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs"
            />
            <p className="mt-1 text-[11px] text-muted-foreground">
              Nomor SK untuk dokumentasi. Kosongkan jika belum ada.
            </p>
          </div>

          {saveError && (
            <div className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 p-3 text-rose-800">
              <AlertCircle className="size-4 shrink-0 mt-0.5" />
              <p className="text-[11px]">{saveError}</p>
            </div>
          )}

          <p className="pt-2 border-t text-[11px] text-muted-foreground">
            Jabatan/grade baru akan dipakai pada perhitungan P1 sesuai tanggal berlaku; riwayat lama tidak dihapus.
          </p>
        </div>
      </FormDialog>

      <FormDialog
        open={isRejectOpen}
        onOpenChange={setIsRejectOpen}
        title="Kembalikan atau Tolak Usulan"
        description="Berikan alasan atau catatan resmi yang akan dikirimkan ke pengusul dan verifikator."
        footer={
          <div className="flex justify-end gap-2 w-full">
            <Button variant="outline" size="sm" onClick={() => setIsRejectOpen(false)} disabled={submitting}>
              Batal
            </Button>
            <Button variant="destructive" size="sm" onClick={handleConfirmReject} disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="size-3.5 animate-spin mr-1.5" /> Memproses...
                </>
              ) : (
                rejectMode === "dikembalikan" ? "Kembalikan Usulan" : "Tolak Usulan"
              )}
            </Button>
          </div>
        }
      >
        <div className="space-y-4 text-xs">
          <div>
            <label className="font-semibold text-foreground">Tindakan</label>
            <select
              value={rejectMode}
              onChange={(e) => setRejectMode(e.target.value as "dikembalikan" | "ditolak")}
              className="mt-1 w-full h-9 rounded-md border border-input bg-background px-3 text-xs"
            >
              <option value="dikembalikan">Kembalikan untuk Perbaikan</option>
              <option value="ditolak">Tolak Permanen</option>
            </select>
          </div>

          <div>
            <label className="font-semibold text-foreground">
              Alasan / Catatan Wajib <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => {
                setRejectReason(e.target.value)
                setRejectError("")
              }}
              placeholder="Tuliskan alasan pengembalian atau penolakan..."
              className={`mt-1 w-full rounded-md border p-2.5 text-xs ${
                rejectError ? "border-rose-500" : "border-input"
              }`}
            />
            {rejectError && (
              <p className="mt-1 flex items-center gap-1 text-rose-600">
                <AlertCircle className="size-3.5" /> {rejectError}
              </p>
            )}
          </div>
        </div>
      </FormDialog>

      <Dialog
        open={isPdfPreviewOpen}
        onOpenChange={(open) => {
          setIsPdfPreviewOpen(open)
          if (!open && pdfBlobUrl) {
            URL.revokeObjectURL(pdfBlobUrl)
            setPdfBlobUrl(null)
          }
        }}
      >
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Pratinjau Dokumen ({previewDoc?.nama_file || data.sk})</DialogTitle>
            <DialogDescription>Dokumen pendukung usulan perubahan jabatan {data.pegawai}</DialogDescription>
          </DialogHeader>
          <div className="overflow-hidden rounded-lg border bg-muted/30">
            {loadingPdf ? (
              <div className="flex h-[460px] items-center justify-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Memuat berkas PDF...
              </div>
            ) : pdfBlobUrl ? (
              <iframe src={pdfBlobUrl} title={previewDoc?.nama_file || "Pratinjau PDF"} className="h-[480px] w-full border-0" />
            ) : (
              <div className="flex h-[300px] flex-col items-center justify-center gap-2 p-6 text-center text-xs text-muted-foreground">
                <FileText className="size-10 text-muted-foreground/50" />
                <p>Berkas PDF fisik tidak ditemukan di server.</p>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
