import { useEffect, useState } from "react"
import { useNavigate, useParams } from "react-router-dom"
import { ArrowLeft, Download, FileSpreadsheet, FileText, Loader2, Printer } from "lucide-react"
import { toast } from "sonner"
import { PageHeader, Button, PrintPreview } from "./components"
import { uptRemunerasiService } from "@/services/uptRemunerasiService"
import { AmprahDokumenResmi } from "@/components/bendahara/AmprahDokumenResmi"
import { downloadAmprahPdf } from "@/components/bendahara/amprahPdf"

/**
 * Detail Amprah P1 (Bruto) untuk UPT Remunerasi.
 * Pratinjau, PDF, dan Excel memakai sumber & generator yang sama dengan Bendahara Unit / PJ Unit
 * agar dokumen yang beredar di semua peran identik.
 */
export default function AmprahDetailPage() {
  const navigate = useNavigate()
  const { id } = useParams<{ id: string }>()

  const [loading, setLoading] = useState(true)
  const [dokumen, setDokumen] = useState<any>(null)
  const [isPrintOpen, setIsPrintOpen] = useState(false)
  const [unduh, setUnduh] = useState<"PDF" | "Excel" | null>(null)

  useEffect(() => {
    if (!id) return
    setLoading(true)
    uptRemunerasiService
      .getAmprahDetail(id)
      .then((res) => {
        if (!res?.dokumen) throw new Error("Data amprah kosong")
        setDokumen(res.dokumen)
      })
      .catch((error) => {
        console.error("Error loading amprah detail:", error)
        toast.error("Gagal memuat detail amprah")
      })
      .finally(() => setLoading(false))
  }, [id])

  const unitNama = dokumen?.unit?.nama || dokumen?.unit_nama || "Universitas Andalas"

  const unduhPdf = async () => {
    try {
      setUnduh("PDF")
      await downloadAmprahPdf(dokumen, unitNama)
      toast.success("File PDF Amprah berhasil diunduh.")
    } catch (error) {
      console.error("PDF export error:", error)
      toast.error("Gagal membuat file PDF Amprah.")
    } finally {
      setUnduh(null)
    }
  }

  const unduhExcel = async () => {
    try {
      setUnduh("Excel")
      const blob = await uptRemunerasiService.downloadAmprahExcel(dokumen.id)
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `Amprah_${String(dokumen.nomor || dokumen.id).replace(/[^a-zA-Z0-9_-]/g, "_")}_${dokumen.periode_kode}.xlsx`
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)
      toast.success("Dokumen Amprah Excel (.xlsx) berhasil diunduh.")
    } catch (error) {
      console.error("Error downloading amprah excel:", error)
      toast.error("Gagal mengunduh dokumen Amprah Excel (.xlsx).")
    } finally {
      setUnduh(null)
    }
  }

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <Loader2 className="size-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (!dokumen) {
    return (
      <div className="py-12 text-center">
        <p className="text-muted-foreground">Data amprah tidak ditemukan</p>
        <Button onClick={() => navigate("/upt-remunerasi/amprah")} className="mt-4">
          Kembali ke Daftar Amprah
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <Button variant="ghost" size="sm" className="gap-1.5 px-0 text-xs" onClick={() => navigate("/upt-remunerasi/amprah")}>
          <ArrowLeft className="size-4" /> Kembali ke Daftar Amprah
        </Button>
      </div>

      <PageHeader
        title={`Dokumen Amprah ${unitNama}`}
        subtitle={`${dokumen.nomor} • ${dokumen.kelompok} • Periode ${dokumen.periode}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {dokumen.pengajuan_id && (
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() =>
                  navigate(`/upt-remunerasi/hitung/${encodeURIComponent(String(dokumen.pengajuan_id))}/lembar-verifikasi`)
                }
              >
                <FileText className="size-4" /> Lembar Verifikasi
              </Button>
            )}
            <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setIsPrintOpen(true)} disabled={!!unduh}>
              <Printer className="size-4" /> Cetak
            </Button>
            <Button variant="outline" size="sm" className="gap-1.5" onClick={unduhExcel} disabled={!!unduh}>
              {unduh === "Excel" ? <Loader2 className="size-4 animate-spin" /> : <FileSpreadsheet className="size-4" />}
              Ekspor Excel
            </Button>
            <Button size="sm" className="gap-1.5" onClick={unduhPdf} disabled={!!unduh}>
              {unduh === "PDF" ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
              Unduh Amprah (PDF)
            </Button>
          </div>
        }
      />

      <div className="overflow-x-auto rounded-xl border bg-muted/50 p-4 md:p-6">
        <AmprahDokumenResmi amprah={dokumen} unitNamaFallback={unitNama} />
      </div>

      <PrintPreview open={isPrintOpen} onOpenChange={setIsPrintOpen} title={`Cetak Amprah — ${dokumen.nomor}`}>
        <AmprahDokumenResmi amprah={dokumen} unitNamaFallback={unitNama} />
      </PrintPreview>
    </div>
  )
}
