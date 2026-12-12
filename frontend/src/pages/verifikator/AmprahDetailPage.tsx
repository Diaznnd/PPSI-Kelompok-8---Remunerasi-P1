import { useEffect, useState } from "react"
import { Link, useParams } from "react-router-dom"
import { ArrowLeft, Download, FileSpreadsheet, Loader2, Printer } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { PageHeading, Panel } from "@/components/pegawai/shared"
import { AmprahDokumenResmi } from "@/components/bendahara/AmprahDokumenResmi"
import { downloadAmprahPdf } from "@/components/bendahara/amprahPdf"
import { verifikatorService } from "@/services/verifikatorService"
import { aksiLunak } from "@/lib/aksi"

/**
 * Dokumen Amprah P1 (Bruto) untuk Verifikator — hanya-baca.
 * Pratinjau, PDF, dan Excel identik dengan Bendahara Unit, PJ Unit, dan UPT Remunerasi.
 */
export default function AmprahDetailPage() {
  const { id } = useParams<{ id: string }>()
  const [loading, setLoading] = useState(true)
  const [dokumen, setDokumen] = useState<any>(null)
  const [unduh, setUnduh] = useState<"PDF" | "Excel" | null>(null)

  useEffect(() => {
    if (!id) return
    setLoading(true)
    verifikatorService
      .getAmprahDetail(id)
      .then(setDokumen)
      .catch((error) => {
        console.error("Error loading amprah detail:", error)
        toast.error("Gagal memuat dokumen amprah")
      })
      .finally(() => setLoading(false))
  }, [id])

  const unitNama = dokumen?.unit?.nama || dokumen?.unit_nama || "Unit Kerja"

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
      const blob = await verifikatorService.downloadAmprahExcel(dokumen.id)
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `Amprah_${String(dokumen.nomor || dokumen.id).replace(/[^a-zA-Z0-9_-]/g, "_")}_${dokumen.periode_kode}.xlsx`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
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
      <Panel className="flex flex-col items-center justify-center gap-2.5 py-16 text-muted-foreground">
        <Loader2 className="size-6 animate-spin text-primary" />
        <p className="text-xs font-medium">Memuat dokumen amprah...</p>
      </Panel>
    )
  }

  if (!dokumen) {
    return (
      <Panel className="py-12 text-center text-sm text-muted-foreground">
        <p>Dokumen amprah tidak ditemukan.</p>
        <Button asChild variant="outline" size="sm" className="mt-3">
          <Link to="/verifikator/status">Kembali</Link>
        </Button>
      </Panel>
    )
  }

  return (
    <>
      <Link to="/verifikator/status" className={aksiLunak("primary", "mb-3 text-xs print:hidden")}>
        <ArrowLeft className="size-3" /> Kembali ke Pantau Status
      </Link>
      <div className="print:hidden">
        <PageHeading
          title="Dokumen Amprah"
          desc={`${dokumen.nomor} • ${unitNama} • ${dokumen.periode}`}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => window.print()} className="h-9 gap-1.5 text-xs">
                <Printer className="size-3.5" /> Cetak
              </Button>
              <Button variant="outline" size="sm" onClick={unduhExcel} disabled={!!unduh} className="h-9 gap-1.5 text-xs">
                {unduh === "Excel" ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <FileSpreadsheet className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                )}
                Ekspor Excel
              </Button>
              <Button
                size="sm"
                onClick={unduhPdf}
                disabled={!!unduh}
                className="h-9 gap-1.5 bg-emerald-700 text-xs text-white hover:bg-emerald-800"
              >
                {unduh === "PDF" ? <Loader2 className="size-3.5 animate-spin" /> : <Download className="size-3.5" />}
                Unduh Amprah (PDF)
              </Button>
            </div>
          }
        />
      </div>

      <div className="overflow-x-auto rounded-xl border bg-muted/50 p-4 md:p-6 print:overflow-visible print:border-none print:bg-white print:p-0">
        <AmprahDokumenResmi amprah={dokumen} unitNamaFallback={unitNama} />
      </div>
    </>
  )
}
