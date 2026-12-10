import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { Calendar, Download, Eye, FileSpreadsheet, FileText, Loader2, Printer } from "lucide-react"
import { toast } from "sonner"
import { useAuth } from "@/context/AuthContext"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { PageHeading, Panel } from "@/components/pegawai/shared"
import { AmprahDokumenResmi } from "@/components/bendahara/AmprahDokumenResmi"
import { downloadAmprahPdf } from "@/components/bendahara/amprahPdf"
import { type Amprah } from "@/types/bendahara"
import { bendaharaService } from "@/services/bendaharaService"
import { pjUnitService } from "@/services/pjUnitService"
import { rupiah } from "@/lib/format"
import { buatDaftarPeriode } from "@/lib/periode"

export default function AmprahListPage() {
  const { akun } = useAuth()
  const isPjUnit = akun?.peran === "penanggung_jawab"
  const amprahBasePath = isPjUnit ? "/pj-unit/amprah" : "/bendahara/amprah"
  const [loading, setLoading] = useState(true)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)
  const [printingId, setPrintingId] = useState<string | null>(null)
  const [printAmprah, setPrintAmprah] = useState<any>(null)
  const [daftar, setDaftar] = useState<Amprah[]>([])
  const [periodeFilter, setPeriodeFilter] = useState("semua")

  useEffect(() => {
    const fetchAmprahList = async () => {
      try {
        setLoading(true)
        const res = isPjUnit
          ? await pjUnitService.getAmprahList()
          : await bendaharaService.getAmprahList()
        if (res && res.length > 0) setDaftar(res)
      } catch (error) {
        console.error("Error fetching amprah list:", error)
        toast.error("Gagal memuat daftar amprah")
      } finally {
        setLoading(false)
      }
    }
    fetchAmprahList()
  }, [])

  const unitNama = akun?.unit_nama || "Unit Kerja"

  const periodeOptions = useMemo(() => {
    const fromData = daftar.map((d) => d.periode).filter(Boolean)
    const defaults = buatDaftarPeriode(6)
    return Array.from(new Set([...fromData, ...defaults]))
  }, [daftar])

  const filteredDaftar = useMemo(() => {
    if (periodeFilter === "semua") return daftar
    return daftar.filter((d) => d.periode === periodeFilter)
  }, [daftar, periodeFilter])

  const firstAvailable = useMemo(
    () => filteredDaftar.find((d) => d.tersedia) ?? null,
    [filteredDaftar]
  )

  const handleUnduhAmprahPdf = async (amprahItem: Amprah) => {
    try {
      setDownloadingId(amprahItem.id)
      const detail = isPjUnit
        ? await pjUnitService.getAmprahDetail(amprahItem.id)
        : await bendaharaService.getAmprahDetail(amprahItem.id)
      await downloadAmprahPdf(detail, unitNama)
      toast.success(`Dokumen PDF Amprah ${amprahItem.periode} berhasil diunduh.`)
    } catch {
      toast.error("Gagal mengunduh dokumen PDF amprah.")
    } finally {
      setDownloadingId(null)
    }
  }

  const handleCetakAmprah = async (amprahItem: Amprah) => {
    try {
      setPrintingId(amprahItem.id)
      const detail = isPjUnit
        ? await pjUnitService.getAmprahDetail(amprahItem.id)
        : await bendaharaService.getAmprahDetail(amprahItem.id)
      setPrintAmprah(detail)
      setTimeout(() => {
        window.print()
      }, 150)
    } catch {
      toast.error("Gagal menyiapkan dokumen cetak amprah.")
    } finally {
      setPrintingId(null)
    }
  }

  const exportDaftarExcel = () => {
    if (filteredDaftar.length === 0) {
      toast.error("Tidak ada data amprah untuk diekspor.")
      return
    }
    const headers = ["Periode", "Nomor Amprah", "Kelompok", "Jumlah Pegawai", "Total Bruto (Rp)", "Tanggal Terbit", "Status"]
    const csvRows = [
      headers,
      ...filteredDaftar.map((a) => [
        a.periode,
        a.nomor,
        a.kelompok,
        a.tersedia ? String(a.jumlah) : "0",
        a.tersedia ? String(a.bruto ?? 0) : "0",
        a.terbit,
        a.tersedia ? "Amprah Tersedia" : "Belum Tersedia",
      ]),
    ]
    const csvContent =
      "\uFEFF" +
      csvRows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\r\n")
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `Daftar_Amprah_P1_${periodeFilter === "semua" ? "Semua_Periode" : periodeFilter.replace(/\s+/g, "_")}.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
    toast.success("Daftar Amprah berhasil diekspor ke Excel (CSV).")
  }

  return (
    <>
      {loading && (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="size-8 animate-spin text-primary" />
          <span className="ml-3 text-sm text-muted-foreground">Memuat daftar amprah...</span>
        </div>
      )}

      {!loading && (
        <>
          <div className="print:hidden">
            <PageHeading
              title="Amprah Remunerasi P1"
              desc={`Daftar dokumen amprah P1 ${unitNama} yang diterbitkan setelah pengesahan UPT Remunerasi.`}
            />

            <div className="space-y-5 pb-10">
              {/* Toolbar Pemilih Periode & Aksi */}
              <Panel className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <Calendar className="size-3.5 text-slate-500 dark:text-slate-400" />
                    Periode:
                  </span>
                  <Select value={periodeFilter} onValueChange={setPeriodeFilter}>
                    <SelectTrigger className="h-9 w-52 text-xs">
                      <SelectValue placeholder="Pilih periode" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="semua">Semua Periode</SelectItem>
                      {periodeOptions.map((p) => (
                        <SelectItem key={p} value={p}>
                          {p}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!firstAvailable || printingId !== null}
                    onClick={() => firstAvailable && handleCetakAmprah(firstAvailable)}
                    className="h-9 gap-1.5 text-xs"
                  >
                    {printingId ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Printer className="size-3.5 text-slate-600 dark:text-slate-300" />
                    )}
                    Cetak
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={exportDaftarExcel}
                    className="h-9 gap-1.5 text-xs"
                  >
                    <FileSpreadsheet className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                    Ekspor Excel
                  </Button>
                  <Button
                    size="sm"
                    disabled={!firstAvailable || downloadingId !== null}
                    onClick={() => firstAvailable && handleUnduhAmprahPdf(firstAvailable)}
                    className="h-9 gap-1.5 bg-emerald-700 text-xs text-white hover:bg-emerald-800"
                  >
                    {downloadingId ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Download className="size-3.5" />
                    )}
                    Unduh Amprah
                  </Button>
                </div>
              </Panel>

              {/* Tabel Daftar Amprah */}
              <Panel className="overflow-x-auto p-0">
                <table className="w-full min-w-[56rem] text-xs">
                  <thead className="bg-muted/50 text-left text-[11px] font-semibold text-muted-foreground">
                    <tr>
                      {[
                        "Periode",
                        "Nomor Amprah",
                        "Kelompok",
                        "Jumlah Pegawai",
                        "Total Bruto (Rp)",
                        "Tanggal Terbit",
                        "Status",
                        "Aksi",
                      ].map((h) => (
                        <th key={h} className="px-4 py-3">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {filteredDaftar.length === 0 && (
                      <tr>
                        <td colSpan={8} className="py-12 text-center text-muted-foreground">
                          <FileText className="mx-auto mb-2 size-6 text-muted-foreground/40" />
                          Belum ada dokumen amprah untuk periode yang dipilih.
                        </td>
                      </tr>
                    )}
                    {filteredDaftar.map((a) => (
                      <tr key={a.id} className="transition-colors hover:bg-muted/30">
                        <td className="px-4 py-4">
                          <p className="font-semibold text-foreground">{a.periode}</p>
                          {!a.tersedia && (
                            <p className="mt-0.5 text-[10px] text-muted-foreground">
                              Menunggu pengesahan oleh UPT Remunerasi.
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-4 font-mono text-[11px] text-foreground">{a.nomor}</td>
                        <td className="px-4 py-4 text-muted-foreground">{a.kelompok}</td>
                        <td className="px-4 py-4 tabular-nums">{a.tersedia ? `${a.jumlah} org` : "—"}</td>
                        <td className="px-4 py-4 font-semibold tabular-nums text-emerald-800 dark:text-emerald-200">
                          {a.tersedia ? rupiah(a.bruto ?? 0) : "—"}
                        </td>
                        <td className="px-4 py-4 text-muted-foreground">{a.terbit}</td>
                        <td className="px-4 py-4">
                          {a.tersedia ? (
                            <Badge
                              variant="outline"
                              className="border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[11px]"
                            >
                              Amprah Tersedia
                            </Badge>
                          ) : (
                            <Badge
                              variant="outline"
                              className="border-slate-200 dark:border-border bg-slate-100 dark:bg-muted text-slate-600 dark:text-slate-300 text-[11px]"
                            >
                              Belum Tersedia
                            </Badge>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4">
                          {a.tersedia ? (
                            <div className="flex items-center gap-1.5">
                              <Button asChild variant="outline" size="sm" className="h-7 gap-1 px-2.5 text-[11px]">
                                <Link to={`${amprahBasePath}/${a.id}`}>
                                  <Eye className="size-3" /> Lihat
                                </Link>
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                disabled={printingId === a.id}
                                onClick={() => handleCetakAmprah(a)}
                                className="h-7 gap-1 px-2 text-[11px] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-muted"
                              >
                                {printingId === a.id ? (
                                  <Loader2 className="size-3 animate-spin" />
                                ) : (
                                  <Printer className="size-3" />
                                )}
                                Cetak
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                disabled={downloadingId === a.id}
                                onClick={() => handleUnduhAmprahPdf(a)}
                                className="h-7 gap-1 px-2 text-[11px] text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 hover:text-emerald-800 dark:hover:text-emerald-200"
                              >
                                {downloadingId === a.id ? (
                                  <Loader2 className="size-3 animate-spin" />
                                ) : (
                                  <Download className="size-3" />
                                )}
                                Unduh
                              </Button>
                            </div>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Panel>
            </div>
          </div>

          {/* Template Cetak Resmi (Hanya tampil saat @media print) */}
          {printAmprah && (
            <div className="hidden print:block">
              <AmprahDokumenResmi amprah={printAmprah} unitNamaFallback={unitNama} />
            </div>
          )}
        </>
      )}
    </>
  )
}
