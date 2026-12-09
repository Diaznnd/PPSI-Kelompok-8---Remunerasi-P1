import { useEffect, useState } from "react"
import { Link, useParams } from "react-router-dom"
import { ArrowLeft, Download, FileSpreadsheet, FileText, Loader2, Printer } from "lucide-react"
import { toast } from "sonner"
import { useAuth } from "@/context/AuthContext"
import { Button } from "@/components/ui/button"
import { PageHeading, Panel } from "@/components/pegawai/shared"
import { AmprahDokumenResmi } from "@/components/bendahara/AmprahDokumenResmi"
import { downloadAmprahPdf } from "@/components/bendahara/amprahPdf"
import { bendaharaService } from "@/services/bendaharaService"
import { pjUnitService } from "@/services/pjUnitService"

export default function AmprahDetailPage() {
  const { akun } = useAuth()
  const isPjUnit = akun?.peran === "penanggung_jawab"
  const amprahBasePath = isPjUnit ? "/pj-unit/amprah" : "/bendahara/amprah"
  const { id } = useParams()
  const [loading, setLoading] = useState(true)
  const [exportingPdf, setExportingPdf] = useState(false)
  const [amprah, setAmprah] = useState<any>(null)

  useEffect(() => {
    const fetchAmprahDetail = async () => {
      if (!id) return
      try {
        setLoading(true)
        const res = isPjUnit
          ? await pjUnitService.getAmprahDetail(id)
          : await bendaharaService.getAmprahDetail(id)
        setAmprah(res)
      } catch (error) {
        console.error("Error fetching amprah detail:", error)
        toast.error("Gagal memuat detail amprah")
      } finally {
        setLoading(false)
      }
    }
    fetchAmprahDetail()
  }, [id])

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="size-8 animate-spin text-primary" />
        <span className="ml-3 text-sm text-muted-foreground">Memuat detail amprah...</span>
      </div>
    )
  }

  if (!amprah) {
    return (
        <Panel>
        <p className="text-sm">Amprah tidak ditemukan.</p>
        <Button asChild variant="outline" className="mt-4">
          <Link to={amprahBasePath}>Kembali</Link>
        </Button>
      </Panel>
    )
  }

  const unitNama = amprah.unit_nama || akun?.unit_nama || "Unit Kerja"
  const rows = Array.isArray(amprah.data) ? amprah.data : []

  const unduhExcel = async () => {
    const periodeKode = amprah.periode_kode
    if (!periodeKode) {
      toast.error("Periode amprah tidak tersedia untuk ekspor Excel.")
      return
    }
    try {
      const blob = isPjUnit
        ? await pjUnitService.downloadRekapExcel(periodeKode)
        : await bendaharaService.downloadRekapExcel(periodeKode)
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `Amprah_${String(amprah.nomor || id).replace(/[^a-zA-Z0-9_-]/g, "_")}_${periodeKode}.xlsx`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
      toast.success("Dokumen Amprah Excel (.xlsx) berhasil diunduh.")
    } catch (error) {
      console.error("Error downloading amprah excel:", error)
      toast.error("Gagal mengunduh dokumen Amprah Excel (.xlsx).")
    }
  }

  const unduhPdf = async () => {
    try {
      setExportingPdf(true)
      await downloadAmprahPdf(amprah, unitNama)
      toast.success("File PDF Amprah berhasil diunduh.")
    } catch (error) {
      console.error("PDF export error:", error)
      toast.error("Gagal membuat file PDF Amprah.")
    } finally {
      setExportingPdf(false)
    }
  }

  return (
    <>
      <Link
        to={amprahBasePath}
        className="mb-3 inline-flex items-center gap-1 text-xs text-primary hover:underline print:hidden"
      >
        <ArrowLeft className="size-3" /> Kembali
      </Link>
      <div className="print:hidden">
        <PageHeading
          title="Detail Amprah"
          desc={`${amprah.nomor} • ${amprah.kelompok}`}
          action={
            <div className="flex flex-wrap items-center gap-2">
              {amprah.pengajuan_id && (
                <Button asChild variant="outline" size="sm" className="h-9 gap-1.5 text-xs">
                  <Link to={`/${isPjUnit ? "pj-unit" : "bendahara"}/lembar-verifikasi/${amprah.pengajuan_id}`}>
                    <FileText className="size-3.5 text-primary" /> Lembar Verifikasi
                  </Link>
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => window.print()} className="h-9 gap-1.5 text-xs">
                <Printer className="size-3.5 text-slate-600" /> Cetak
              </Button>
              <Button variant="outline" size="sm" onClick={unduhExcel} className="h-9 gap-1.5 text-xs">
                <FileSpreadsheet className="size-3.5 text-emerald-600" /> Ekspor Excel
              </Button>
              <Button
                size="sm"
                disabled={exportingPdf}
                onClick={unduhPdf}
                className="h-9 gap-1.5 bg-emerald-700 text-xs text-white hover:bg-emerald-800"
              >
                {exportingPdf ? <Loader2 className="size-3.5 animate-spin" /> : <Download className="size-3.5" />}
                Unduh Amprah (PDF)
              </Button>
            </div>
          }
        />
      </div>

      <div className="overflow-x-auto rounded-xl border bg-muted/50 p-4 md:p-6 print:overflow-visible print:border-none print:bg-white print:p-0">
        <AmprahDokumenResmi amprah={amprah} unitNamaFallback={unitNama} />
      </div>
    </>
  )
}
