import { useEffect, useState } from "react"
import { Link, useParams } from "react-router-dom"
import { ArrowLeft, Download, FileSpreadsheet, Loader2, Printer } from "lucide-react"
import { toast } from "sonner"
import { useAuth } from "@/context/AuthContext"
import { Button } from "@/components/ui/button"
import { PageHeading, Panel } from "@/components/pegawai/shared"
import { AmprahDokumenResmi } from "@/components/bendahara/AmprahDokumenResmi"
import { downloadAmprahPdf } from "@/components/bendahara/amprahPdf"
import { bendaharaService } from "@/services/bendaharaService"

export default function AmprahDetailPage() {
  const { akun } = useAuth()
  const { id } = useParams()
  const [loading, setLoading] = useState(true)
  const [exportingPdf, setExportingPdf] = useState(false)
  const [amprah, setAmprah] = useState<any>(null)

  useEffect(() => {
    const fetchAmprahDetail = async () => {
      if (!id) return
      try {
        setLoading(true)
        const res = await bendaharaService.getAmprahDetail(id)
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
          <Link to="/bendahara/amprah">Kembali</Link>
        </Button>
      </Panel>
    )
  }

  const unitNama = amprah.unit_nama || akun?.unit_nama || "Unit Kerja"
  const rows = Array.isArray(amprah.data) ? amprah.data : []

  const unduhExcel = () => {
    const headers = [
      "No",
      "Nama",
      "NIP",
      "Golongan",
      "NPWP",
      "Jabatan",
      "Unit Kerja",
      "Grade",
      "Nilai Grade (Rp)",
      "Remunerasi P1 (Rp)",
      "Pengurangan Kehadiran (Rp)",
      "Jumlah Bruto (Rp)",
      "Pajak (Rp)",
      "Pajak TER (Rp)",
      "Tab. Pajak (Rp)",
      "Jumlah Netto (Rp)",
    ]
    const csvRows = [
      [`DAFTAR AMPRAH REMUNERASI P1 - ${unitNama}`],
      [`Nomor: ${amprah.nomor}`, `Periode: ${amprah.periode}`, `Tanggal Terbit: ${amprah.terbit}`],
      [],
      headers,
      ...rows.map((item: any, i: number) => [
        String(i + 1),
        item.nama || "",
        item.nip || "",
        item.pangkat || "",
        item.npwp || "-",
        item.jabatan || "",
        unitNama,
        `G${item.grade || ""}`,
        String(item.remGrade || 0),
        String(item.remP1 || 0),
        String(item.pengurangan || 0),
        String(item.bruto || 0),
        String(item.pajak || 0),
        String(item.pajakTer ?? item.pajak_ter ?? 0),
        String(item.tabPajak ?? item.tab_pajak ?? 0),
        String(item.netto || 0),
      ]),
    ]
    const csvContent =
      "\uFEFF" +
      csvRows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\r\n")
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `Amprah_${String(amprah.nomor || id).replace(/[^a-zA-Z0-9_-]/g, "_")}.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
    toast.success("Dokumen Amprah Excel (CSV) berhasil diunduh.")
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
        to="/bendahara/amprah"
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
