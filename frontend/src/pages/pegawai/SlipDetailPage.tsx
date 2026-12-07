import type { ReactNode } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  MessageSquare,
  ShieldCheck,
} from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Field, PageHeading, Panel } from "@/components/pegawai/shared"
import { downloadAbsensiPegawaiPdf, downloadSlipP1Pdf } from "@/components/pegawai/pegawaiPdf"
import { rupiah } from "@/lib/format"
import { cn } from "@/lib/utils"
import { pegawaiService } from "@/services/pegawaiService"

function Seksi({
  no,
  judul,
  desk,
  right,
  children,
}: {
  no: string
  judul: string
  desk: string
  right?: ReactNode
  children: ReactNode
}) {
  return (
    <Panel>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
        <div className="flex items-center gap-3">
          <span className="flex size-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {no}
          </span>
          <div>
            <h2 className="font-semibold leading-tight text-foreground">{judul}</h2>
            <p className="text-xs text-muted-foreground">{desk}</p>
          </div>
        </div>
        {right}
      </div>
      <div className="pt-5">{children}</div>
    </Panel>
  )
}

export default function SlipDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [slip, setSlip] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [downloading, setDownloading] = useState(false)
  const [downloadingAbsensi, setDownloadingAbsensi] = useState(false)
  const [showTlPswDetail, setShowTlPswDetail] = useState(false)

  useEffect(() => {
    const fetchSlip = async () => {
      if (!id) return
      try {
        setLoading(true)
        const result = await pegawaiService.getSlipDetail(id)
        setSlip(result)
      } catch (error) {
        console.error("Failed to load slip detail:", error)
      } finally {
        setLoading(false)
      }
    }
    fetchSlip()
  }, [id])

  if (loading) {
    return (
      <Panel>
        <p className="text-sm text-muted-foreground">Memuat rincian slip P1...</p>
      </Panel>
    )
  }

  if (!slip) {
    return (
      <Panel>
        <p className="text-sm">Slip tidak ditemukan.</p>
        <Button asChild variant="outline" className="mt-4">
          <Link to="/pegawai/slip">Kembali ke Daftar</Link>
        </Button>
      </Panel>
    )
  }

  const pegawai = slip.pegawai || {}
  const absensi = slip.absensi || {}
  const remP1Awal = Number(slip.RemunerasiP1 || 0)
  const pengurangan = Number(slip.PenguranganKehadiran || 0)
  const pajak = Number(slip.PajakPPh21 || 0)
  const netto = Number(slip.JumlahNetto || 0)
  const baseTotal = Math.max(remP1Awal, 1)
  const pctNetto = Math.min(100, Math.round((netto / baseTotal) * 100))
  const pctPajak = Math.min(100 - pctNetto, Math.round((pajak / baseTotal) * 100))
  const pctPotongan = Math.max(0, 100 - pctNetto - pctPajak)

  const unduhSlipPdf = async () => {
    if (!slip || downloading) return
    try {
      setDownloading(true)
      await downloadSlipP1Pdf(slip)
      toast.success("Slip P1 PDF resmi berhasil diunduh.")
    } catch (err: any) {
      toast.error(err?.message || "Gagal mengunduh file PDF.")
    } finally {
      setDownloading(false)
    }
  }

  const unduhAbsensiPdf = async () => {
    if (!slip || downloadingAbsensi) return
    try {
      setDownloadingAbsensi(true)
      await downloadAbsensiPegawaiPdf(slip)
      toast.success("Laporan Absensi PDF resmi berhasil diunduh.")
    } catch (err: any) {
      toast.error(err?.message || "Gagal mengunduh laporan absensi PDF.")
    } finally {
      setDownloadingAbsensi(false)
    }
  }

  const ajukan = () => navigate(`/pegawai/pengaduan/baru?periode=${encodeURIComponent(slip.Periode)}`)

  return (
    <div className="w-full space-y-6 pb-10">
      <div>
        <Link to="/pegawai/slip" className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-3.5" /> Kembali ke Daftar Slip P1
        </Link>
        <PageHeading
          title={`Slip P1 — ${slip.Periode}`}
          desc={`Dokumen rincian remunerasi dan laporan kehadiran resmi periode ${slip.Periode}.`}
          action={
            <Button onClick={unduhSlipPdf} disabled={downloading} className="bg-emerald-700 text-white hover:bg-emerald-800 shadow-xs">
              <Download className="mr-1.5 size-4" />
              {downloading ? "Menyiapkan..." : "Export Slip P1 Resmi (PDF)"}
            </Button>
          }
        />
      </div>

      {/* Ringkasan Slip Bersih & Formal */}
      <Panel className="p-6">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <Badge
                variant="outline"
                className="border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
              >
                <CheckCircle2 className="mr-1 size-3" /> {slip.StatusSlip || "Terbit"}
              </Badge>
              <span className="rounded-md border bg-muted/40 px-2 py-0.5 font-mono text-xs text-muted-foreground">
                {slip.NomorSlip}
              </span>
            </div>
            <h2 className="text-xl font-bold tracking-tight text-foreground">{pegawai.Nama || "-"}</h2>
            <p className="text-xs text-muted-foreground">
              NIP {pegawai.NIP || "-"} • {pegawai.NamaJabatan || "-"} ({pegawai.KodeGrade || "-"}) • {pegawai.NamaUnit || "-"}
            </p>
          </div>

          <div className="rounded-xl border bg-slate-50/80 px-5 py-4 dark:bg-slate-900/50 md:min-w-[280px] md:text-right">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Total P1 Bruto (Terverifikasi)
            </p>
            <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums text-foreground">
              {rupiah(slip.JumlahBruto || netto)}
            </p>
            <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-400">
              Masih perhitungan Bruto • PPh 21 &amp; Netto final diproses di SAKU
            </p>
          </div>
        </div>

        {/* Visual Breakdown Bar */}
        <div className="mt-6 space-y-2 border-t pt-5">
          <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
            <span>Komposisi dari P1 Awal ({rupiah(remP1Awal)})</span>
            <div className="flex flex-wrap items-center gap-4 text-[11px]">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-slate-700 dark:bg-slate-300" />
                Bruto Terverifikasi {pctNetto}%
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-rose-500" />
                Potongan Kehadiran {pctPotongan}%
              </span>
            </div>
          </div>
          <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="bg-slate-700 dark:bg-slate-300"
              style={{ width: `${pctNetto}%` }}
              title={`Bruto: ${rupiah(slip.JumlahBruto || netto)}`}
            />
            <div
              className="bg-rose-500"
              style={{ width: `${pctPotongan}%` }}
              title={`Potongan: ${rupiah(pengurangan)}`}
            />
          </div>
        </div>

        <div className="mt-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">Notice: Perhitungan Masih Berupa Nilai Bruto</p>
            <p className="mt-0.5">
              Slip ini menampilkan hasil perhitungan <strong>Bruto</strong> (P1 Awal dikurangi potongan kehadiran/hukdis)
              yang telah diverifikasi oleh Tim Verifikator UPT Remunerasi. Pemotongan pajak PPh 21 dan penetapan
              nominal <strong>Netto</strong> final yang ditransfer ke rekening Anda dilakukan oleh Bendahara Unit (BPP)
              melalui sistem <strong>SAKU</strong>.
            </p>
          </div>
        </div>
      </Panel>

      {/* 01. Identitas */}
      <Seksi no="01" judul="Identitas dan Periode" desk="Informasi pemilik slip dan periode pembayaran.">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Nama Lengkap" value={pegawai.Nama || "-"} />
          <Field label="NIP" value={<span className="font-mono">{pegawai.NIP || "-"}</span>} />
          <Field label="NPWP" value={<span className="font-mono">{pegawai.NPWP || "-"}</span>} />
          <Field label="Pangkat/Golongan" value={pegawai.Pangkat || "-"} />
          <Field label="Nama Jabatan" value={pegawai.NamaJabatan || "-"} />
          <Field label="Unit Kerja" value={pegawai.NamaUnit || "-"} />
          <Field label="Grade" value={pegawai.KodeGrade || "-"} />
          <Field label="Status Kepegawaian" value={pegawai.StatusPegawai || "-"} />
          <Field label="Periode" value={slip.Periode || "-"} />
        </div>
      </Seksi>

      {/* 02. Dasar Perhitungan */}
      <Seksi no="02" judul="Dasar Perhitungan P1" desk="Komponen pembentuk nilai Remunerasi P1 sebelum potongan.">
        <div className="grid overflow-hidden rounded-xl border sm:grid-cols-4">
          {[
            ["Remunerasi Grade", rupiah(slip.RemunerasiGrade || 0)],
            [`Porsi P1 (${slip.PersenP1 || 40}%)`, rupiah((Number(slip.RemunerasiGrade || 0) * Number(slip.PersenP1 || 40)) / 100)],
            ["Pengali Status", `${slip.PengaliStatus || 100}%`],
            ["Remunerasi P1 Awal", rupiah(remP1Awal)],
          ].map(([l, v], i) => (
            <div
              key={String(l)}
              className={cn(
                "border-b p-4 last:border-b-0 sm:border-b-0 sm:border-r sm:last:border-r-0",
                i === 3 && "bg-slate-50/90 dark:bg-slate-900/50"
              )}
            >
              <p className="text-[11px] font-medium text-muted-foreground">{l}</p>
              <p className="mt-1.5 text-base font-bold tabular-nums text-foreground">{v}</p>
            </div>
          ))}
        </div>
      </Seksi>

      {/* 03. Preview Laporan Absensi Resmi */}
      <Seksi
        no="03"
        judul="Preview Laporan Absensi Resmi"
        desk="Format laporan kehadiran resmi dari Bidang Kepegawaian yang mendasari perhitungan P1."
        right={
          <Button size="sm" variant="outline" onClick={unduhAbsensiPdf} disabled={downloadingAbsensi}>
            <Download className="mr-1.5 size-3.5" />
            {downloadingAbsensi ? "Menyiapkan..." : "Export Absensi PDF"}
          </Button>
        }
      >
        <div className="rounded-xl border bg-card p-5">
          {/* Mini Kop Surat Preview */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b pb-4">
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                <Building2 className="size-5" />
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Universitas Andalas
                </p>
                <p className="text-sm font-bold uppercase text-foreground">
                  {pegawai.NamaUnit || "-"}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Laporan Rekapitulasi Kehadiran Pegawai • Periode {slip.Periode}
                </p>
              </div>
            </div>
            <Badge
              variant="outline"
              className="border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
            >
              <ShieldCheck className="mr-1 size-3" /> {String(absensi.status_validasi || "VALID").toUpperCase()}
            </Badge>
          </div>

          {/* KPI Kehadiran */}
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="rounded-lg border bg-muted/20 p-3 text-center">
              <p className="text-[11px] text-muted-foreground">Hari Kerja Efektif</p>
              <p className="mt-1 text-base font-bold tabular-nums">{absensi.hari_kerja ?? 22} hari</p>
            </div>
            <div className="rounded-lg border bg-slate-50/70 p-3 text-center dark:bg-slate-900/40">
              <p className="text-[11px] text-muted-foreground">Total Hadir</p>
              <p className="mt-1 text-base font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                {absensi.hadir ?? 0} hari
              </p>
            </div>
            <div className="rounded-lg border bg-muted/20 p-3 text-center">
              <p className="text-[11px] text-muted-foreground">Cuti / Izin</p>
              <p className="mt-1 text-base font-bold tabular-nums">{absensi.cuti_izin ?? 0} hari</p>
            </div>
            <div className="rounded-lg border bg-rose-50/40 p-3 text-center dark:bg-rose-950/20">
              <p className="text-[11px] text-rose-700 dark:text-rose-300">Alfa</p>
              <p className="mt-1 text-base font-bold tabular-nums text-rose-700 dark:text-rose-300">
                {absensi.tidak_hadir ?? 0} hari
              </p>
            </div>
            <div className="rounded-lg border bg-slate-50/70 p-3 text-center dark:bg-slate-900/40">
              <p className="text-[11px] text-muted-foreground">Tingkat Kehadiran</p>
              <p className="mt-1 text-base font-bold tabular-nums text-foreground">
                {absensi.persen_kehadiran ?? 100}%
              </p>
            </div>
          </div>

          {/* Collapsible TL & PSW Detail */}
          <div className="rounded-lg border">
            <button
              type="button"
              onClick={() => setShowTlPswDetail((v) => !v)}
              className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-medium hover:bg-muted/40"
            >
              <span className="flex items-center gap-2">
                <CalendarCheck className="size-3.5 text-slate-600 dark:text-slate-300" />
                Rincian Keterlambatan (TL: {absensi.tl_total ?? 0}) &amp; Pulang Sebelum Waktunya (PSW: {absensi.psw_total ?? 0})
              </span>
              {showTlPswDetail ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
            </button>
            {showTlPswDetail && (
              <div className="overflow-x-auto border-t p-3">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="px-2 py-1.5">Komponen</th>
                      <th className="px-2 py-1.5">Jumlah</th>
                      <th className="px-2 py-1.5">Tarif</th>
                      <th className="px-2 py-1.5 text-right">Pengurangan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {(slip.komponen || []).map((k: any) => (
                      <tr key={k.Nama}>
                        <td className="px-2 py-1.5 font-medium">{k.Nama}</td>
                        <td className="px-2 py-1.5">{k.JumlahHari} hari</td>
                        <td className="px-2 py-1.5">{k.TarifPerHari}</td>
                        <td className="px-2 py-1.5 text-right tabular-nums">{k.PersenPengurangan}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </Seksi>

      {/* Rincian Tambahan jika ada */}
      {slip.rincianTambahan && slip.rincianTambahan.length > 0 && (
        <Seksi no="04" judul="Potongan Tambahan" desk="Potongan khusus berdasarkan status kepegawaian, SKP, atau hukuman disiplin.">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="px-3 py-2 font-medium">Jenis Potongan</th>
                  <th className="px-3 py-2 font-medium">Persentase</th>
                  <th className="px-3 py-2 font-medium text-right">Nominal</th>
                </tr>
              </thead>
              <tbody>
                {slip.rincianTambahan.map((r: any) => (
                  <tr key={r.label} className="odd:bg-muted/30">
                    <td className="flex items-center gap-2 px-3 py-3 font-semibold">
                      <AlertTriangle className="size-4 text-amber-500" />
                      {r.label}
                    </td>
                    <td className="px-3 py-3">{r.persen}%</td>
                    <td className="px-3 py-3 text-right tabular-nums text-rose-700">- {rupiah(r.nominal || 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Seksi>
      )}

      {/* Ringkasan Pembayaran Akhir */}
      <Panel className="p-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex-1 space-y-3">
            <h2 className="text-base font-semibold text-foreground">Ringkasan Pembayaran P1</h2>
            <dl className="space-y-2.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Remunerasi P1 Awal</dt>
                <dd className="font-semibold tabular-nums">{rupiah(remP1Awal)}</dd>
              </div>
              <div className="flex justify-between text-rose-700 dark:text-rose-400">
                <dt className="text-muted-foreground">Pengurangan Kehadiran ({slip.TotalPersenPengurangan || 0}%)</dt>
                <dd className="font-semibold tabular-nums">- {rupiah(pengurangan)}</dd>
              </div>
              <div className="flex justify-between border-t pt-2.5">
                <dt className="font-medium text-foreground">Jumlah Bruto (Terverifikasi)</dt>
                <dd className="font-semibold tabular-nums">{rupiah(slip.JumlahBruto || 0)}</dd>
              </div>
              <p className="text-[11px] text-amber-700 dark:text-amber-400">
                * Pajak PPh 21 dan Netto final dihitung &amp; dicairkan oleh BPP unit di SAKU.
              </p>
            </dl>
          </div>

          <div className="flex flex-col justify-between gap-4 rounded-xl border bg-slate-50/80 p-5 dark:bg-slate-900/50 lg:w-96">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Jumlah Bruto Terverifikasi
              </span>
              <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
                {rupiah(slip.JumlahBruto || netto)}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">Belum termasuk potongan pajak di SAKU</p>
            </div>
            <Button onClick={ajukan} className="w-full bg-emerald-700 text-white hover:bg-emerald-800 shadow-xs">
              <MessageSquare className="mr-1.5 size-4" /> Ajukan Pengaduan atas Slip Ini
            </Button>
          </div>
        </div>
      </Panel>
    </div>
  )
}
