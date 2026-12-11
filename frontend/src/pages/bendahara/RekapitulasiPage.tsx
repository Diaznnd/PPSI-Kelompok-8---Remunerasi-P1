import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { ArrowLeft, Calculator, Calendar, Download, Eye, FileText, Loader2, Search, TrendingDown, TrendingUp, Users, Wallet } from "lucide-react"
import { toast } from "sonner"
import { useAuth } from "@/context/AuthContext"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PageHeading, Panel } from "@/components/pegawai/shared"
import { HasilPerhitunganView } from "@/components/bendahara/HasilPerhitunganView"
import type { PegawaiP1 } from "@/types/bendahara"
import { bendaharaService } from "@/services/bendaharaService"
import { pjUnitService } from "@/services/pjUnitService"
import { rupiah } from "@/lib/format"
import { getPeriodeSekarang, labelKeKodePeriode } from "@/lib/periode"
import { cn } from "@/lib/utils"

type TrenBrutoItem = {
  bulan: string
  periode?: string
  total_bruto_p1: number
  total_bruto_juta: number
}

const TREN_DATA_KEY: "total_bruto_p1" = "total_bruto_p1"

export default function RekapitulasiPage() {
  const { akun } = useAuth()
  const [loading, setLoading] = useState(true)
  const [periode, setPeriode] = useState(getPeriodeSekarang().label)
  const [tab, setTab] = useState<"periode" | "tahunan">("periode")
  const [cari, setCari] = useState("")
  const [hoveredTrenIdx, setHoveredTrenIdx] = useState<number | null>(null)
  const [ringkasan, setRingkasan] = useState<any>({
    pegawai: 0,
    remP1: 0,
    pengurangan: 0,
    bruto: 0,
  })
  const [trenData, setTrenData] = useState<TrenBrutoItem[]>([])
  const [rows, setRows] = useState<any[]>([])
  // Rincian lengkap per pegawai (format Hasil Perhitungan P1) untuk detail satu pengajuan
  const [rowsLengkap, setRowsLengkap] = useState<PegawaiP1[]>([])
  const [daftarPengajuan, setDaftarPengajuan] = useState<any[]>([])
  const [selectedPengajuanId, setSelectedPengajuanId] = useState<string | number | null>(null)
  const [komposisi, setKomposisi] = useState<{ label: string; persen: number; warna: string }[]>([])
  const [pengajuanInfo, setPengajuanInfo] = useState<{ id: string | number; nomor?: string; status?: string } | null>(null)

  const tahunAktif = periode.match(/\d{4}/)?.[0] || String(new Date().getFullYear())

  const konik = (() => {
    let akum = 0
    return komposisi
      .map((k) => {
        const dari = akum
        akum += k.persen
        return `${k.warna} ${dari}% ${akum}%`
      })
      .join(", ")
  })()

  useEffect(() => {
    const fetchRekapitulasi = async () => {
      try {
        setLoading(true)
        const res =
          akun?.peran === "penanggung_jawab"
            ? await pjUnitService.getRekapitulasi({
                periode,
                ...(selectedPengajuanId ? { pengajuan_id: selectedPengajuanId } : {}),
              })
            : await bendaharaService.getRekapitulasi(periode, selectedPengajuanId ?? undefined)
        if (res?.ringkasan) setRingkasan(res.ringkasan)
        if (Array.isArray(res?.daftar_pengajuan)) setDaftarPengajuan(res.daftar_pengajuan)
        if (Array.isArray(res?.tren_bruto_bulanan) && res.tren_bruto_bulanan.length > 0) {
          setTrenData(
            res.tren_bruto_bulanan.map((item: any) => ({
              bulan: String(item.bulan || ""),
              periode: item.periode ? String(item.periode) : undefined,
              total_bruto_p1: Number(item.total_bruto_p1 || 0),
              total_bruto_juta: Number(item.total_bruto_juta || 0),
            }))
          )
        } else if (Array.isArray(res?.tren_bulanan)) {
          setTrenData(
            res.tren_bulanan.map(([b, v]: [string, number]) => ({
              bulan: String(b || ""),
              total_bruto_p1: Math.round(Number(v || 0) * 1_000_000),
              total_bruto_juta: Number(v || 0),
            }))
          )
        } else {
          setTrenData([])
        }
        if (res?.komposisi_potongan) setKomposisi(res.komposisi_potongan)
        if (res?.data) setRows(res.data)
        setRowsLengkap(Array.isArray(res?.data_lengkap) ? res.data_lengkap : [])
        if (res?.pengajuan_id) {
          setPengajuanInfo({
            id: res.pengajuan_id,
            nomor: res.nomor_pengajuan,
            status: res.status_pengajuan,
          })
        } else {
          setPengajuanInfo(null)
        }
      } catch (error) {
        console.error("Error fetching rekapitulasi:", error)
        toast.error("Gagal memuat rekapitulasi P1")
      } finally {
        setLoading(false)
      }
    }
    fetchRekapitulasi()
  }, [periode, selectedPengajuanId, akun?.peran])

  const filteredRows = useMemo(() => {
    const q = cari.trim().toLowerCase()
    if (!q) return rows
    return rows.filter(
      (item: any) =>
        String(item.nama || "").toLowerCase().includes(q) ||
        String(item.nip || "").toLowerCase().includes(q) ||
        String(item.jabatan || "").toLowerCase().includes(q)
    )
  }, [rows, cari])

  const ringkasanTahunan = useMemo(() => {
    const totalTahun = trenData.reduce((sum, item) => sum + Number(item[TREN_DATA_KEY] || 0), 0)
    const bulanAktif = trenData.filter((item) => Number(item[TREN_DATA_KEY] || 0) > 0).length
    const rataBulan = bulanAktif > 0 ? Math.round(totalTahun / bulanAktif) : 0
    const puncak = trenData.reduce<TrenBrutoItem>(
      (best, cur) => (Number(cur[TREN_DATA_KEY] || 0) > Number(best[TREN_DATA_KEY] || 0) ? cur : best),
      trenData[0] || { bulan: "-", total_bruto_p1: 0, total_bruto_juta: 0 }
    )
    return { totalTahun, bulanAktif, rataBulan, puncak }
  }, [trenData])

  const [downloadingExcel, setDownloadingExcel] = useState(false)

  const exportExcel = async () => {
    if (rows.length === 0) {
      toast.error("Tidak ada data rekapitulasi P1 untuk diekspor.")
      return
    }
    const periodeKode = labelKeKodePeriode(periode)

    try {
      setDownloadingExcel(true)
      const blob =
        akun?.peran === "penanggung_jawab"
          ? await pjUnitService.downloadRekapExcel(periodeKode)
          : await bendaharaService.downloadRekapExcel(periodeKode)
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url
      link.download = `Rekapitulasi_Pengurangan_Remunerasi_P1_${periodeKode}.xlsx`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
      toast.success(`Rekapitulasi P1 ${periode} berhasil diekspor ke Excel (.xlsx).`)
    } catch (error) {
      console.error("Error exporting Excel:", error)
      toast.error("Gagal mengekspor Rekapitulasi Excel (.xlsx).")
    } finally {
      setDownloadingExcel(false)
    }
  }

  const nilaiTren = trenData.map((item) => Number(item[TREN_DATA_KEY] || 0))
  const maksBruto = Math.max(...nilaiTren, 1)
  const unitNama = akun?.unit_nama || "Unit Kerja"
  const tampilFormatPerhitungan = tab === "periode" && !!selectedPengajuanId && rowsLengkap.length > 0

  return (
    <>
      {loading && (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="size-8 animate-spin text-primary" />
          <span className="ml-3 text-sm text-muted-foreground">Memuat rekapitulasi P1...</span>
        </div>
      )}

      {!loading && (
        <>
          <PageHeading
            title={`Rekapitulasi & Analisis P1 — ${unitNama}`}
            desc={
              akun?.peran === "penanggung_jawab"
                ? `Analisis rekapitulasi Remunerasi P1 ${unitNama} (Mode Pemantauan).`
                : `Analisis rekapitulasi dan tren Remunerasi P1 ${unitNama} periode ${periode}.`
            }
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={exportExcel}
                disabled={downloadingExcel}
                className="h-9 gap-1.5 text-xs"
              >
                {downloadingExcel ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Download className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                )}
                Ekspor Excel (.xlsx)
              </Button>
            }
          />

          <div className="space-y-6 pb-10">
            {/* Navigasi Tab & Filter */}
            <Panel className="space-y-4 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      ["periode", "Detail Rekapitulasi Pengajuan", Calendar],
                      ["tahunan", "Tren Tahunan", TrendingUp],
                    ] as const
                  ).map(([k, l, Icon]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setTab(k)}
                      className={cn(
                        "inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors",
                        tab === k
                          ? "bg-primary text-primary-foreground shadow-xs"
                          : "bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground"
                      )}
                    >
                      <Icon className="size-3.5" />
                      {l}
                    </button>
                  ))}
                </div>

                <Badge variant="outline" className="border-slate-200 dark:border-border bg-slate-50 dark:bg-muted/40 text-slate-700 dark:text-slate-200 text-[11px]">
                  Ringkasan Bruto P1
                </Badge>
              </div>

              {tab === "periode" && !selectedPengajuanId && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-muted-foreground">
                    Pilih salah satu riwayat pengajuan P1 di bawah ini untuk melihat detail rekapitulasi dan lembar verifikasi.
                  </p>
                </div>
              )}

              {tab === "periode" && selectedPengajuanId && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setSelectedPengajuanId(null)}
                      className="h-9 gap-1.5 text-xs"
                    >
                      <ArrowLeft className="size-3.5" /> Kembali ke Daftar Pengajuan
                    </Button>
                    {pengajuanInfo?.nomor && (
                      <Badge variant="outline" className="border-slate-200 dark:border-border bg-slate-50 dark:bg-muted/40 text-slate-700 dark:text-slate-200 text-[11px]">
                        {pengajuanInfo.nomor}
                      </Badge>
                    )}
                    {pengajuanInfo?.id && (
                      <Button asChild variant="outline" size="sm" className="h-9 gap-1.5 text-xs">
                        <Link
                          to={`/${akun?.peran === "penanggung_jawab" ? "pj-unit" : "bendahara"}/lembar-verifikasi/${pengajuanInfo.id}`}
                        >
                          <FileText className="size-3.5 text-primary" /> Lihat Lembar Verifikasi
                        </Link>
                      </Button>
                    )}
                  </div>
                  {!tampilFormatPerhitungan && (
                  <div className="relative w-full sm:w-64">
                    <Search className="pointer-events-none absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
                    <Input
                      value={cari}
                      onChange={(e) => setCari(e.target.value)}
                      placeholder="Cari NIP, nama, atau jabatan..."
                      className="h-9 pl-8 text-xs"
                    />
                  </div>
                  )}
                </div>
              )}
            </Panel>

            {/* Kartu Statistik Bruto P1 (hanya saat melihat detail pengajuan) */}
            {tab === "periode" && selectedPengajuanId && !tampilFormatPerhitungan ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Panel className="p-5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[11px] font-medium text-muted-foreground">Total Pegawai P1</p>
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-muted text-slate-600 dark:text-slate-300">
                      <Users className="size-4" />
                    </span>
                  </div>
                  <p className="mt-2 text-2xl font-bold text-foreground">{ringkasan.pegawai} Orang</p>
                  <p className="mt-1 text-[11px] text-muted-foreground">Periode {periode}</p>
                </Panel>

                <Panel className="p-5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[11px] font-medium text-muted-foreground">Remunerasi P1 Awal (40%)</p>
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <Calculator className="size-4" />
                    </span>
                  </div>
                  <p className="mt-2 text-lg font-bold tabular-nums text-foreground">{rupiah(ringkasan.remP1 || 0)}</p>
                  <p className="mt-1 text-[11px] text-muted-foreground">Sebelum pengurangan</p>
                </Panel>

                <Panel className="p-5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[11px] font-medium text-muted-foreground">Total Pengurangan P1</p>
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400">
                      <TrendingDown className="size-4" />
                    </span>
                  </div>
                  <p className="mt-2 text-lg font-bold tabular-nums text-rose-700 dark:text-rose-300">
                    -{rupiah(ringkasan.pengurangan || 0)}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">TL, PSW, Cuti &amp; Alfa</p>
                </Panel>

                <Panel className="border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/40 p-5 dark:bg-emerald-950/20">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                      Total Bruto P1
                    </p>
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300">
                      <Wallet className="size-4" />
                    </span>
                  </div>
                  <p className="mt-2 text-lg font-bold tabular-nums text-emerald-800 dark:text-emerald-300">
                    {rupiah(ringkasan.bruto || 0)}
                  </p>
                  <p className="mt-1 text-[11px] text-emerald-700/80 dark:text-emerald-400">
                    Hasil verifikasi UPT
                  </p>
                </Panel>
              </div>
            ) : tab === "tahunan" ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Panel className="border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/40 dark:bg-emerald-950/40 p-5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-200">Akumulasi Bruto P1 ({tahunAktif})</p>
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300">
                      <Wallet className="size-4" />
                    </span>
                  </div>
                  <p className="mt-2 text-xl font-bold tabular-nums text-emerald-800 dark:text-emerald-200">
                    {rupiah(ringkasanTahunan.totalTahun)}
                  </p>
                  <p className="mt-1 text-[11px] text-emerald-700/80 dark:text-emerald-300">Total realisasi P1 setahun</p>
                </Panel>

                <Panel className="p-5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[11px] font-medium text-muted-foreground">Rata-rata P1 per Bulan</p>
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <TrendingUp className="size-4" />
                    </span>
                  </div>
                  <p className="mt-2 text-xl font-bold tabular-nums text-foreground">
                    {rupiah(ringkasanTahunan.rataBulan)}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Dari {ringkasanTahunan.bulanAktif} bulan aktif
                  </p>
                </Panel>

                <Panel className="p-5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[11px] font-medium text-muted-foreground">Realisasi P1 Tertinggi</p>
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-muted text-slate-600 dark:text-slate-300">
                      <TrendingUp className="size-4" />
                    </span>
                  </div>
                  <p className="mt-2 text-xl font-bold tabular-nums text-foreground">
                    {rupiah(Number(ringkasanTahunan.puncak[TREN_DATA_KEY] || 0))}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">Bulan {ringkasanTahunan.puncak.bulan} {tahunAktif}</p>
                </Panel>

                <Panel className="p-5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[11px] font-medium text-muted-foreground">Cakupan Periode</p>
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-muted text-slate-600 dark:text-slate-300">
                      <Calendar className="size-4" />
                    </span>
                  </div>
                  <p className="mt-2 text-xl font-bold text-foreground">{ringkasanTahunan.bulanAktif} / 12 Bulan</p>
                  <p className="mt-1 text-[11px] text-muted-foreground">Tahun Anggaran {tahunAktif}</p>
                </Panel>
              </div>
            ) : null}

            {/* Detail pengajuan memakai format yang sama dengan halaman Perhitungan P1 */}
            {tampilFormatPerhitungan ? (
              <HasilPerhitunganView
                data={rowsLengkap}
                ringkasanApi={ringkasan}
                periodeKode={labelKeKodePeriode(periode)}
                periodeLabel={periode}
                unitNama={unitNama}
                locked={true}
                unduhRekapExcel={
                  akun?.peran === "penanggung_jawab"
                    ? (kode: string) => pjUnitService.downloadRekapExcel(kode)
                    : (kode: string) => bendaharaService.downloadRekapExcel(kode)
                }
              />
            ) : (
            /* Tabel Utama: Riwayat Pengajuan P1 atau Detail Rekapitulasi */
            <Panel className="overflow-x-auto p-0">
              {tab === "periode" && !selectedPengajuanId ? (
                <table className="w-full min-w-[56rem] text-xs">
                  <thead className="bg-muted/50 text-left text-[11px] font-semibold text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3">Periode</th>
                      <th className="px-4 py-3">Nomor Pengajuan</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-center">Pegawai</th>
                      <th className="px-4 py-3 text-right">Total Bruto P1</th>
                      <th className="px-4 py-3">Tanggal Diajukan</th>
                      <th className="px-4 py-3 text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {daftarPengajuan.length === 0 && (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-muted-foreground">
                          Belum ada riwayat pengajuan P1 yang tercatat untuk unit kerja Anda.
                        </td>
                      </tr>
                    )}
                    {daftarPengajuan.map((p: any) => (
                      <tr key={p.id} className="transition-colors hover:bg-muted/30">
                        <td className="px-4 py-3.5 font-semibold text-foreground">{p.periode}</td>
                        <td className="px-4 py-3.5 font-mono text-[11px] text-foreground">{p.nomor_pengajuan}</td>
                        <td className="px-4 py-3.5">
                          <Badge variant="outline" className="text-[11px]">
                            {p.status}
                          </Badge>
                        </td>
                        <td className="px-4 py-3.5 text-center tabular-nums">{p.jumlah_pegawai} org</td>
                        <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-emerald-800 dark:text-emerald-200">
                          {rupiah(p.total_bruto || 0)}
                        </td>
                        <td className="px-4 py-3.5 text-muted-foreground">{p.diajukan_pada}</td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center justify-center gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-7 gap-1 px-2.5 text-[11px]"
                              onClick={() => {
                                setPeriode(p.periode)
                                setSelectedPengajuanId(p.id)
                              }}
                            >
                              <Eye className="size-3" /> Detail Rekapitulasi
                            </Button>
                            <Button asChild variant="ghost" size="sm" className="h-7 gap-1 px-2.5 text-[11px]">
                              <Link
                                to={`/${akun?.peran === "penanggung_jawab" ? "pj-unit" : "bendahara"}/lembar-verifikasi/${p.id}`}
                              >
                                <FileText className="size-3 text-primary" /> Lembar Verifikasi
                              </Link>
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : tab === "periode" ? (
                <table className="w-full min-w-[58rem] text-xs">
                  <thead className="bg-muted/50 text-left text-[11px] font-semibold text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3">NIP / Nama</th>
                      <th className="px-4 py-3">Jabatan &amp; Grade</th>
                      <th className="px-4 py-3 text-right">Remunerasi P1 Awal</th>
                      <th className="px-4 py-3 text-right">Pengurangan Kehadiran</th>
                      <th className="px-4 py-3 text-right font-bold text-emerald-800 dark:text-emerald-200">Jumlah Bruto P1</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {filteredRows.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-muted-foreground">
                          Tidak ada data rekapitulasi P1 untuk periode {periode}.
                        </td>
                      </tr>
                    )}
                    {filteredRows.map((item: any) => (
                      <tr key={item.nip} className="transition-colors hover:bg-muted/30">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-foreground">{item.nama}</p>
                          <p className="font-mono text-[10px] text-muted-foreground">{item.nip}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-foreground">{item.jabatan}</p>
                          <p className="text-[10px] text-muted-foreground">{item.grade}</p>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">{rupiah(item.remP1 || 0)}</td>
                        <td className="px-4 py-3 text-right tabular-nums text-rose-600 dark:text-rose-400">
                          -{rupiah(item.pengurangan || 0)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums font-medium">{rupiah(item.bruto || 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-xs">
                  <thead className="bg-muted/50 text-left text-[11px] font-semibold text-muted-foreground">
                    <tr>
                      <th className="px-5 py-3">Bulan ({tahunAktif})</th>
                      <th className="px-5 py-3 text-right">Total Bruto P1</th>
                      <th className="px-5 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {trenData.length === 0 && (
                      <tr>
                        <td colSpan={3} className="py-10 text-center text-muted-foreground">
                          Belum ada data tren bulanan untuk tahun {tahunAktif}.
                        </td>
                      </tr>
                    )}
                    {trenData.map((item) => {
                      const nilai = Number(item[TREN_DATA_KEY] || 0)
                      const labelTahun = item.periode ? item.periode.slice(0, 4) : tahunAktif
                      return (
                        <tr key={item.periode || item.bulan} className="transition-colors hover:bg-muted/30">
                          <td className="px-5 py-3 font-semibold text-foreground">
                            {item.bulan} {labelTahun}
                          </td>
                          <td className="px-5 py-3 text-right font-semibold tabular-nums text-foreground">
                            {rupiah(nilai)}
                          </td>
                          <td className="px-5 py-3">
                            {nilai > 0 ? (
                              <Badge variant="outline" className="border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[11px]">
                                Tercatat
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="border-slate-200 dark:border-border bg-slate-50 dark:bg-muted/40 text-slate-500 dark:text-slate-400 text-[11px]">
                                Belum ada data P1
                              </Badge>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}
            </Panel>
            )}

            {/* Grafik Tren & Komposisi */}
            <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
              <Panel className="p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold">Tren Total Bruto P1</h2>
                    <p className="text-xs text-muted-foreground">Tahun {tahunAktif} (dalam Juta Rupiah)</p>
                  </div>
                  {trenData.some((d) => Number(d[TREN_DATA_KEY] || 0) > 0) && (
                    <span className="rounded-md bg-emerald-50 dark:bg-emerald-950/40 px-2 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                      Puncak: {ringkasanTahunan.puncak.bulan} ({ringkasanTahunan.puncak.total_bruto_juta.toLocaleString("id-ID", { maximumFractionDigits: 2 })} jt)
                    </span>
                  )}
                </div>
                {trenData.length === 0 ? (
                  <div className="mt-4 flex h-[260px] items-center justify-center border-t text-xs text-muted-foreground">
                    Belum ada data tren bulanan.
                  </div>
                ) : (
                  <div className="mt-4 border-t pt-6">
                    <div className="relative flex h-[260px] gap-3">
                      {/* Skala Sumbu Y */}
                      <div className="flex h-full flex-col justify-between pb-6 text-right text-[10px] tabular-nums text-muted-foreground">
                        {[1, 0.75, 0.5, 0.25, 0].map((ratio) => (
                          <span key={ratio} className="leading-none">
                            {((maksBruto * ratio) / 1_000_000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt
                          </span>
                        ))}
                      </div>

                      {/* Area Chart dengan Tinggi Eksplisit */}
                      <div className="relative flex h-full flex-1 items-end gap-2 sm:gap-4">
                        {/* Garis Grid Horizontal */}
                        <div className="pointer-events-none absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between">
                          {[0, 1, 2, 3, 4].map((idx) => (
                            <div
                              key={idx}
                              className={cn(
                                "w-full border-t",
                                idx === 4 ? "border-border" : "border-dashed border-border/60"
                              )}
                            />
                          ))}
                        </div>

                        {trenData.map((item, idx) => {
                          const nilai = Number(item[TREN_DATA_KEY] || 0)
                          const heightPct = nilai > 0 ? Math.max(4, (nilai / maksBruto) * 100) : 0
                          const isHovered = hoveredTrenIdx === idx
                          const labelTahun = item.periode ? item.periode.slice(0, 4) : tahunAktif

                          return (
                            <div
                              key={item.periode || item.bulan}
                              tabIndex={0}
                              onMouseEnter={() => setHoveredTrenIdx(idx)}
                              onMouseLeave={() => setHoveredTrenIdx(null)}
                              onFocus={() => setHoveredTrenIdx(idx)}
                              onBlur={() => setHoveredTrenIdx(null)}
                              className="group relative z-10 flex h-full flex-1 cursor-pointer flex-col items-center justify-end outline-none"
                              aria-label={`${item.bulan} ${labelTahun}: ${rupiah(nilai)}`}
                            >
                              {/* Tooltip Interaktif */}
                              {isHovered && (
                                <div className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-2 -translate-x-1/2 whitespace-nowrap rounded-lg border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lg">
                                  <p className="font-semibold text-foreground">
                                    {item.bulan} {labelTahun}
                                  </p>
                                  <p className="mt-0.5 tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
                                    {rupiah(nilai)}
                                  </p>
                                  <p className="text-[10px] text-muted-foreground">
                                    ({item.total_bruto_juta.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Juta)
                                  </p>
                                </div>
                              )}

                              {/* Area Track Batang */}
                              <div className="flex w-full flex-1 flex-col items-center justify-end pb-0">
                                <span className="mb-1 whitespace-nowrap text-[10px] font-medium tabular-nums text-muted-foreground">
                                  {nilai > 0
                                    ? `${item.total_bruto_juta.toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt`
                                    : "0"}
                                </span>
                                <div className="flex w-full flex-1 items-end justify-center">
                                  {nilai > 0 ? (
                                    <div
                                      className="w-full max-w-[44px] rounded-t-md bg-emerald-600/90 shadow-xs transition-all duration-300 group-hover:bg-emerald-700 group-focus:bg-emerald-700"
                                      style={{ height: `${heightPct}%` }}
                                    />
                                  ) : (
                                    <div className="h-[3px] w-full max-w-[44px] rounded-full bg-slate-200 dark:bg-slate-700" />
                                  )}
                                </div>
                              </div>

                              {/* Label Sumbu X */}
                              <span className="mt-2 h-4 text-[11px] font-medium text-muted-foreground">
                                {item.bulan}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </Panel>

              <Panel className="p-5">
                <h2 className="text-sm font-semibold">Komposisi Pengurangan P1</h2>
                <p className="text-xs text-muted-foreground">{periode}</p>
                {komposisi.length === 0 ? (
                  <div className="mt-4 flex h-44 items-center justify-center border-t text-xs text-muted-foreground">
                    Belum ada data komposisi pengurangan.
                  </div>
                ) : (
                  <div className="mt-4 flex items-center gap-5">
                    <div className="relative size-28 shrink-0 rounded-full" style={{ background: `conic-gradient(${konik})` }}>
                      <div className="absolute inset-4 flex flex-col items-center justify-center rounded-full bg-card text-center">
                        <span className="text-[10px] font-bold leading-tight">{rupiah(ringkasan.pengurangan || 0)}</span>
                        <span className="text-[8px] text-muted-foreground">Potongan P1</span>
                      </div>
                    </div>
                    <ul className="space-y-2 text-[11px]">
                      {komposisi.map((k) => (
                        <li key={k.label} className="flex items-center gap-2">
                          <span className="size-2 rounded-sm" style={{ background: k.warna }} />
                          {k.label}
                          <b className="ml-auto pl-3">{k.persen}%</b>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </Panel>
            </div>
          </div>
        </>
      )}
    </>
  )
}
