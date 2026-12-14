import { Link } from "react-router-dom"
import { useEffect, useMemo, useState } from "react"
import { AlertCircle, ArrowRight, CalendarCheck, Download, FileText, TrendingUp, Wallet } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { PageHeading, Panel } from "@/components/pegawai/shared"
import { downloadSlipP1Pdf } from "@/components/pegawai/pegawaiPdf"
import { rupiah } from "@/lib/format"
import { pegawaiService } from "@/services/pegawaiService"

export default function SlipListPage() {
  const [slips, setSlips] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)

  useEffect(() => {
    const fetchSlips = async () => {
      try {
        setLoading(true)
        const result = await pegawaiService.getSlips()
        setSlips(result)
      } catch (error) {
        console.error("Failed to load slips:", error)
      } finally {
        setLoading(false)
      }
    }
    fetchSlips()
  }, [])

  const ringkasan = useMemo(() => {
    const terbaru = slips[0]
    const totalBruto = slips.reduce((sum, s) => sum + Number(s.JumlahBruto || 0), 0)
    const rataBruto = slips.length > 0 ? Math.round(totalBruto / slips.length) : 0
    const avgKehadiran =
      slips.length > 0
        ? (
            slips.reduce((sum, s) => sum + Number(s.absensi?.persen_kehadiran ?? 100), 0) /
            slips.length
          ).toFixed(1)
        : "0.0"

    return { terbaru, totalBruto, rataBruto, avgKehadiran }
  }, [slips])

  const unduhPdf = async (idSlip: string, _nomorSlip: string) => {
    try {
      setDownloadingId(idSlip)
      const detail = await pegawaiService.getSlipDetail(idSlip)
      if (!detail) throw new Error("Data slip tidak ditemukan")
      await downloadSlipP1Pdf(detail)
      toast.success("Slip P1 PDF resmi berhasil diunduh.")
    } catch {
      toast.error("Gagal mengunduh PDF slip.")
    } finally {
      setDownloadingId(null)
    }
  }

  return (
    <>
      <PageHeading
        title="Slip Remunerasi P1 (Bruto Terverifikasi)"
        desc="Riwayat perhitungan P1 Bruto yang telah diverifikasi, komponen potongan kehadiran, dan laporan absensi resmi Anda."
      />

      <div className="mb-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
        <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <div>
          <p className="font-semibold">Informasi Perhitungan Bruto</p>
          <p className="mt-0.5">
            Nominal yang ditampilkan pada slip P1 ini masih merupakan <strong>perhitungan Bruto</strong> (P1 setelah
            potongan kehadiran/hukdis) yang telah diverifikasi oleh Tim Verifikator UPT Remunerasi. Perhitungan
            pajak PPh 21 dan transfer dana dilakukan oleh unit kerja masing-masing di luar sistem SIREMUN-P1.
          </p>
        </div>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-2.5 sm:mb-6 sm:gap-4 lg:grid-cols-4">
        <Panel className="border-l-4 border-l-emerald-500 p-3.5 sm:p-6">
          <div className="flex items-center justify-between gap-1 text-[11px] text-muted-foreground sm:text-xs">
            <span>P1 Bruto Terbaru</span>
            <Wallet className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400 sm:size-4" />
          </div>
          <p className="mt-1.5 text-base font-bold tabular-nums text-foreground sm:mt-2 sm:text-xl">
            {ringkasan.terbaru ? rupiah(ringkasan.terbaru.JumlahBruto) : "Rp 0"}
          </p>
          <p className="mt-0.5 text-[10px] text-muted-foreground sm:mt-1 sm:text-[11px]">
            {ringkasan.terbaru ? `Periode ${ringkasan.terbaru.Periode} (Bruto)` : "Belum ada periode terbit"}
          </p>
        </Panel>

        <Panel className="border-l-4 border-l-primary p-3.5 sm:p-6">
          <div className="flex items-center justify-between gap-1 text-[11px] text-muted-foreground sm:text-xs">
            <span>Akumulasi P1 Bruto</span>
            <TrendingUp className="size-3.5 shrink-0 text-primary sm:size-4" />
          </div>
          <p className="mt-1.5 text-base font-bold tabular-nums text-foreground sm:mt-2 sm:text-xl">{rupiah(ringkasan.totalBruto)}</p>
          <p className="mt-0.5 text-[10px] text-muted-foreground sm:mt-1 sm:text-[11px]">Dari {slips.length} periode terverifikasi</p>
        </Panel>

        <Panel className="border-l-4 border-l-sky-500 p-3.5 sm:p-6">
          <div className="flex items-center justify-between gap-1 text-[11px] text-muted-foreground sm:text-xs">
            <span>Rata-rata Bruto</span>
            <FileText className="size-3.5 shrink-0 text-sky-600 dark:text-sky-400 sm:size-4" />
          </div>
          <p className="mt-1.5 text-base font-bold tabular-nums text-foreground sm:mt-2 sm:text-xl">{rupiah(ringkasan.rataBruto)}</p>
          <p className="mt-0.5 text-[10px] text-muted-foreground sm:mt-1 sm:text-[11px]">Nilai Bruto per periode</p>
        </Panel>

        <Panel className="border-l-4 border-l-amber-500 p-3.5 sm:p-6">
          <div className="flex items-center justify-between gap-1 text-[11px] text-muted-foreground sm:text-xs">
            <span>Rata-rata Kehadiran</span>
            <CalendarCheck className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400 sm:size-4" />
          </div>
          <p className="mt-1.5 text-base font-bold tabular-nums text-foreground sm:mt-2 sm:text-xl">{ringkasan.avgKehadiran}%</p>
          <p className="mt-0.5 text-[10px] text-muted-foreground sm:mt-1 sm:text-[11px]">Dasar indeks kinerja P1</p>
        </Panel>
      </div>

      <Panel className="p-0">
        <div className="border-b px-4 py-3.5 sm:px-6 sm:py-4">
          <h2 className="text-sm font-semibold">Daftar Slip P1 per Periode</h2>
          <p className="text-xs text-muted-foreground">
            Klik Lihat Detail untuk melihat rincian potongan, grafik komposisi, dan laporan absensi resmi.
          </p>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <p className="text-sm text-muted-foreground">Memuat data slip P1...</p>
          </div>
        ) : slips.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <FileText className="mb-2 size-8 text-muted-foreground/50" />
            <p className="text-sm font-medium text-foreground">Belum ada slip P1 tersedia</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Slip akan muncul setelah perhitungan P1 unit Anda disahkan dan diterbitkan oleh UPT Remunerasi.
            </p>
          </div>
        ) : (
          <>
            <div className="divide-y md:hidden">
              {slips.map((s) => (
                <div key={s.IDSlip} className="space-y-2.5 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground">{s.Periode}</p>
                      <p className="truncate font-mono text-[11px] text-muted-foreground">{s.NomorSlip}</p>
                    </div>
                    <Badge variant="secondary" className="shrink-0 bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                      {s.StatusSlip}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted/30 p-2.5 text-xs">
                    <div>
                      <p className="text-[11px] text-muted-foreground">Jumlah Bruto</p>
                      <p className="font-bold tabular-nums text-primary">{rupiah(s.JumlahBruto)}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground">Kehadiran</p>
                      <p className="font-medium text-emerald-700 dark:text-emerald-400">
                        {s.absensi?.hadir ?? 0}/{s.absensi?.hari_kerja ?? 22} hari ({s.absensi?.persen_kehadiran ?? 100}%)
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground">P1 Awal</p>
                      <p className="tabular-nums">{rupiah(s.RemunerasiP1 ?? s.JumlahBruto)}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground">Potongan</p>
                      <p className="tabular-nums text-rose-600 dark:text-rose-400">- {rupiah(Number(s.PenguranganKehadiran || 0))}</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 flex-1 text-xs"
                      disabled={downloadingId === s.IDSlip}
                      onClick={() => unduhPdf(s.IDSlip, s.NomorSlip)}
                    >
                      <Download className="mr-1.5 size-3.5" />
                      Unduh PDF
                    </Button>
                    <Button asChild size="sm" className="h-8 flex-1 text-xs">
                      <Link to={`/pegawai/slip/${s.IDSlip}`}>
                        Lihat Detail <ArrowRight className="ml-1.5 size-3.5" />
                      </Link>
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-6">Periode</TableHead>
                    <TableHead>Nomor Slip</TableHead>
                    <TableHead>Kehadiran</TableHead>
                    <TableHead>P1 Awal</TableHead>
                    <TableHead>Potongan Kehadiran</TableHead>
                    <TableHead>Jumlah Bruto</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="pr-6 text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {slips.map((s) => (
                    <TableRow key={s.IDSlip} className="hover:bg-muted/30">
                      <TableCell className="pl-6 font-semibold">{s.Periode}</TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">{s.NomorSlip}</TableCell>
                      <TableCell className="text-xs">
                        <span className="font-medium text-emerald-700 dark:text-emerald-400">
                          {s.absensi?.hadir ?? 0}/{s.absensi?.hari_kerja ?? 22} hari
                        </span>{" "}
                        <span className="text-muted-foreground">({s.absensi?.persen_kehadiran ?? 100}%)</span>
                      </TableCell>
                      <TableCell className="text-xs">{rupiah(s.RemunerasiP1 ?? s.JumlahBruto)}</TableCell>
                      <TableCell className="text-xs text-rose-600 dark:text-rose-400">
                        - {rupiah(Number(s.PenguranganKehadiran || 0))}
                      </TableCell>
                      <TableCell className="font-bold text-primary">{rupiah(s.JumlahBruto)}</TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                          {s.StatusSlip}
                        </Badge>
                      </TableCell>
                      <TableCell className="pr-6 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2.5 text-xs"
                            disabled={downloadingId === s.IDSlip}
                            onClick={() => unduhPdf(s.IDSlip, s.NomorSlip)}
                          >
                            <Download className="mr-1 size-3" />
                            PDF
                          </Button>
                          <Button asChild size="sm" className="h-7 px-2.5 text-xs">
                            <Link to={`/pegawai/slip/${s.IDSlip}`}>
                              Detail <ArrowRight className="ml-1 size-3" />
                            </Link>
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </Panel>
    </>
  )
}
