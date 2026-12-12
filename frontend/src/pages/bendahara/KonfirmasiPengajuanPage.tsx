import { useState, useEffect } from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import {
  ArrowLeft,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Lock,
  ShieldCheck,
  TriangleAlert,
  Users,
  Wallet,
} from "lucide-react"
import { toast } from "sonner"
import { useAuth } from "@/context/AuthContext"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { PageHeading, Panel } from "@/components/pegawai/shared"
import { bendaharaService } from "@/services/bendaharaService"
import { rupiah } from "@/lib/format"
import { getPeriodeSekarang, kodeKeLabelPeriode } from "@/lib/periode"
import { cn } from "@/lib/utils"
import { aksiLunak } from "@/lib/aksi"

export default function KonfirmasiPengajuanPage() {
  const { akun } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const periodeKode = searchParams.get("periode") || getPeriodeSekarang().kode
  const [periodeLabel, setPeriodeLabel] = useState(() => kodeKeLabelPeriode(periodeKode))
  const [unitApiNama, setUnitApiNama] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [setuju, setSetuju] = useState(false)
  const [modal, setModal] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [showPreviewTable, setShowPreviewTable] = useState(false)
  const [rows, setRows] = useState<any[]>([])
  const [ringkasan, setRingkasan] = useState<any>({
    pegawai: 0,
    remP1: 0,
    pengurangan: 0,
    bruto: 0,
    nolCount: 0,
    disiplinCount: 0,
  })
  const [catatan, setCatatan] = useState("")

  const unitNama = unitApiNama || akun?.unit_nama || "Unit Kerja"

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true)
        const res = await bendaharaService.getPratinjau(periodeKode)

        if (res?.unit?.nama) {
          setUnitApiNama(res.unit.nama)
        }
        if (res?.periode_label) {
          setPeriodeLabel(res.periode_label)
        }
        if (res?.ringkasan) {
          setRingkasan(res.ringkasan)
        }
        if (Array.isArray(res?.data)) {
          setRows(res.data)
        } else if (Array.isArray(res?.pegawai)) {
          setRows(res.pegawai)
        }

        const statusRes = await bendaharaService.getStatus()
        if (statusRes?.data && statusRes.data.length > 0) {
          const targetLabel = res?.periode_label || kodeKeLabelPeriode(periodeKode)
          const match =
            statusRes.data.find((s: any) => s.periode === targetLabel || s.periode === periodeKode) ||
            statusRes.data[0]
          if (match?.dikembalikan && match?.riwayat && match.riwayat.length > 0) {
            setCatatan(match.riwayat[0].catatan || "")
          }
        }
      } catch (error) {
        console.error("Error fetching data:", error)
        toast.error("Gagal memuat data ringkasan")
      } finally {
        setLoading(false)
      }
    }
    fetchData()
  }, [periodeKode])

  async function handleKonfirmasi() {
    setSubmitting(true)
    try {
      await bendaharaService.ajukan({
        periode: periodeKode,
        psk_nama: "Dekan " + unitNama,
        catatan: `Pengajuan perhitungan P1 ${unitNama} periode ${periodeLabel} diajukan oleh Bendahara.`,
      })
      toast.success("Pengajuan P1 berhasil dikirimkan ke Verifikator.")
      navigate("/bendahara/perhitungan/berhasil")
    } catch (error) {
      console.error("Error submitting pengajuan:", error)
      toast.error("Gagal mengirim pengajuan")
    } finally {
      setSubmitting(false)
      setModal(false)
    }
  }

  const totalBruto = ringkasan.bruto || Math.max(0, (ringkasan.remP1 || 0) - (ringkasan.pengurangan || 0))

  return (
    <>
      {loading && (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="size-8 animate-spin text-primary" />
          <span className="ml-3 text-sm text-muted-foreground">Memuat data ringkasan pengajuan...</span>
        </div>
      )}

      {!loading && (
        <>
          <Link
            to={`/bendahara/perhitungan/hasil?periode=${periodeKode}`}
            className={aksiLunak("primary", "mb-3 text-xs")}
          >
            <ArrowLeft className="size-3" /> Kembali ke Pratinjau Perhitungan
          </Link>
          <PageHeading
            title="Konfirmasi & Pengajuan P1"
            desc={`Validasi akhir ringkasan perhitungan bruto dan daftar pegawai sebelum dikunci ke Verifikator • ${unitNama}`}
          />

          <div className="space-y-6 pb-10">
            {/* Header Card Informasi Formal & Minimalis */}
            <Panel className="border-l-4 border-l-emerald-600 p-5 sm:p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    <ShieldCheck className="size-4" />
                    Checkpoint Kepatuhan &amp; Validasi Akhir
                  </div>
                  <h2 className="text-lg font-bold text-foreground">
                    Validasi Terakhir Sebelum Pengajuan Resmi
                  </h2>
                  <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground">
                    Pastikan seluruh data perhitungan P1 periode <strong>{periodeLabel}</strong> sudah akurat hingga tahap{" "}
                    <strong>Jumlah Bruto</strong> dan sesuai dengan dokumen absensi resmi. Setelah diajukan, data akan
                    terkunci selama proses pemeriksaan Verifikator.
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2 sm:flex-col sm:items-end">
                  <Badge variant="outline" className="border-slate-200 dark:border-border bg-slate-50 dark:bg-muted/40 text-slate-700 dark:text-slate-200 gap-1.5 px-3 py-1">
                    <Users className="size-3.5 text-slate-500 dark:text-slate-400" /> {ringkasan.pegawai} Pegawai Tervalidasi
                  </Badge>
                  <Badge variant="outline" className="border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 gap-1.5 px-3 py-1">
                    <Wallet className="size-3.5 text-emerald-600 dark:text-emerald-400" /> {rupiah(totalBruto)} Total Bruto
                  </Badge>
                </div>
              </div>
            </Panel>

            {catatan && (
              <Panel className="border-l-4 border-l-amber-500 bg-amber-50/60 dark:bg-amber-950/20">
                <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                  Catatan Pengembalian Sebelumnya
                </p>
                <p className="mt-1 text-xs text-amber-800 dark:text-amber-300">{catatan}</p>
                <Button asChild variant="outline" size="sm" className="mt-3">
                  <Link to={`/bendahara/perhitungan/hasil?periode=${periodeKode}`}>Tinjau Ulang Perhitungan</Link>
                </Button>
              </Panel>
            )}

            {/* Kartu Ringkasan Anggaran (Hingga Total Bruto) */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Panel className="p-5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[11px] font-medium text-muted-foreground">Unit &amp; Periode</p>
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-muted text-slate-600 dark:text-slate-300">
                    <Users className="size-4" />
                  </span>
                </div>
                <p className="mt-2 truncate text-base font-bold text-foreground">{unitNama}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {periodeLabel} • <strong>{ringkasan.pegawai} Pegawai</strong>
                </p>
              </Panel>

              <Panel className="p-5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[11px] font-medium text-muted-foreground">Total P1 Awal (40%)</p>
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Calculator className="size-4" />
                  </span>
                </div>
                <p className="mt-2 text-lg font-bold tabular-nums text-foreground">{rupiah(ringkasan.remP1 || 0)}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">Bruto dasar sebelum potongan</p>
              </Panel>

              <Panel className="p-5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[11px] font-medium text-muted-foreground">Total Pengurangan</p>
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400">
                    <TriangleAlert className="size-4" />
                  </span>
                </div>
                <p className="mt-2 text-lg font-bold tabular-nums text-rose-700 dark:text-rose-300">
                  -{rupiah(ringkasan.pengurangan || 0)}
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground">Kehadiran, status &amp; hukdis</p>
              </Panel>

              <Panel className="border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/40 p-5 dark:bg-emerald-950/20">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                    Total Bruto Diajukan
                  </p>
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300">
                    <Wallet className="size-4" />
                  </span>
                </div>
                <p className="mt-2 text-xl font-bold tabular-nums text-emerald-800 dark:text-emerald-300">
                  {rupiah(totalBruto)}
                </p>
                <p className="mt-1 text-[11px] text-emerald-700/80 dark:text-emerald-400">
                  Siap diajukan ke Verifikator
                </p>
              </Panel>
            </div>

            {/* Preview Rincian Pegawai (Collapsible, hanya sampai Bruto) */}
            {rows.length > 0 && (
              <Panel className="p-0">
                <button
                  type="button"
                  onClick={() => setShowPreviewTable((v) => !v)}
                  className="flex w-full items-center justify-between px-5 py-4 text-left transition-colors hover:bg-muted/30"
                >
                  <div>
                    <h3 className="text-sm font-semibold">Pratinjau Daftar Pegawai ({rows.length} orang)</h3>
                    <p className="text-xs text-muted-foreground">
                      Klik untuk memeriksa rincian nominal bruto per pegawai sebelum dikunci.
                    </p>
                  </div>
                  {showPreviewTable ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
                </button>
                {showPreviewTable && (
                  <div className="max-h-72 overflow-auto border-t">
                    <table className="w-full min-w-[40rem] text-xs">
                      <thead className="sticky top-0 bg-muted/70 text-left text-[11px] text-muted-foreground backdrop-blur">
                        <tr>
                          <th className="px-4 py-2.5">NIP / Nama</th>
                          <th className="px-4 py-2.5">Jabatan &amp; Grade</th>
                          <th className="px-4 py-2.5 text-right">P1 Awal</th>
                          <th className="px-4 py-2.5 text-right">Potongan</th>
                          <th className="px-4 py-2.5 text-right font-bold text-emerald-800 dark:text-emerald-200">Jumlah Bruto</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {rows.map((r: any) => (
                          <tr key={r.nip || r.NIP} className="hover:bg-muted/20">
                            <td className="px-4 py-2.5">
                              <p className="font-medium text-foreground">{r.nama}</p>
                              <p className="font-mono text-[10px] text-muted-foreground">{r.nip || r.NIP}</p>
                            </td>
                            <td className="px-4 py-2.5 text-muted-foreground">
                              {r.jabatan || "-"} ({r.grade || "-"})
                            </td>
                            <td className="px-4 py-2.5 text-right tabular-nums">
                              {rupiah(r.remP1 || r.p1_gross || 0)}
                            </td>
                            <td className="px-4 py-2.5 text-right tabular-nums text-rose-600 dark:text-rose-400">
                              -{rupiah(r.pengurangan || r.pengurangan_rp || 0)}
                            </td>
                            <td className="px-4 py-2.5 text-right font-bold tabular-nums text-emerald-800 dark:text-emerald-200">
                              {rupiah(r.bruto || r.p1_setelah_potongan || 0)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Panel>
            )}

            {/* Pemeriksaan Anomali & Pernyataan Kepatuhan */}
            <Panel className="overflow-hidden p-0">
              <div className="flex items-center justify-between border-b bg-muted/20 px-5 py-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <ShieldCheck className="size-4 text-emerald-600 dark:text-emerald-400" />
                  Pemeriksaan Kepatuhan &amp; Anomali
                </div>
                <Badge variant="outline" className="border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 text-[11px]">
                  Wajib Konfirmasi
                </Badge>
              </div>
              <div className="divide-y">
                {[
                  {
                    text: `${ringkasan.nolCount} pegawai memiliki Remunerasi P1 Rp 0`,
                    aman: ringkasan.nolCount === 0,
                    status: ringkasan.nolCount === 0 ? "Aman" : "Sudah Ditinjau",
                  },
                  {
                    text: `${ringkasan.disiplinCount} pegawai memiliki hukuman disiplin aktif`,
                    aman: ringkasan.disiplinCount === 0,
                    status: ringkasan.disiplinCount === 0 ? "Aman" : "Sudah Ditinjau",
                  },
                ].map((item) => (
                  <div key={item.text} className="flex items-center justify-between px-5 py-3.5 text-xs">
                    <span className="text-foreground">{item.text}</span>
                    <Badge
                      variant="outline"
                      className={cn(
                        "text-[11px] font-medium",
                        item.aman
                          ? "border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300"
                          : "border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200"
                      )}
                    >
                      {item.status}
                    </Badge>
                  </div>
                ))}
              </div>
              <label className="flex cursor-pointer items-start gap-3 border-t bg-slate-50/80 dark:bg-muted/40 px-5 py-4 text-xs leading-relaxed text-foreground">
                <input
                  type="checkbox"
                  className="mt-0.5 size-4 rounded border-slate-300 dark:border-border accent-emerald-600"
                  checked={setuju}
                  onChange={(e) => setSetuju(e.target.checked)}
                />
                <span>
                  Saya menyatakan bahwa seluruh data perhitungan bruto P1 <strong>{unitNama}</strong> periode{" "}
                  <strong>{periodeLabel}</strong> telah diperiksa dan sesuai dengan dokumen absensi resmi.
                </span>
              </label>
              <div className="flex flex-wrap items-center justify-end gap-2.5 border-t bg-card px-5 py-4">
                <Button asChild variant="outline" size="sm">
                  <Link to={`/bendahara/perhitungan/hasil?periode=${periodeKode}`}>Kembali ke Pratinjau</Link>
                </Button>
                <Button
                  size="sm"
                  disabled={!setuju}
                  onClick={() => setModal(true)}
                  className="gap-2 bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  <Lock className="size-3.5" />
                  Kunci &amp; Ajukan ke Verifikator
                </Button>
              </div>
            </Panel>
          </div>

          <Dialog open={modal} onOpenChange={setModal}>
            <DialogContent showCloseButton={false} className="sm:max-w-lg">
              <DialogHeader className="items-center space-y-3 text-center">
                <div className="flex size-12 items-center justify-center rounded-full border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">
                  <ShieldCheck className="size-6" />
                </div>
                <DialogTitle className="text-lg">Konfirmasi Pengajuan Resmi P1</DialogTitle>
                <DialogDescription className="text-xs leading-relaxed">
                  Anda akan mengajukan perhitungan P1 periode <strong>{periodeLabel}</strong> dengan total bruto{" "}
                  <strong className="text-emerald-700 dark:text-emerald-300">{rupiah(totalBruto)}</strong> untuk{" "}
                  <strong>{ringkasan.pegawai} pegawai</strong>.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-2 rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/40 p-4 text-xs">
                <div className="flex items-center gap-2 font-semibold text-amber-800 dark:text-amber-200">
                  <TriangleAlert className="size-4" />
                  Perhatian: Data Akan Terkunci
                </div>
                <p className="leading-relaxed text-amber-900/80 dark:text-amber-200">
                  Setelah diajukan, data perhitungan akan <strong>terkunci</strong> selama proses verifikasi. Anda tidak
                  dapat melakukan koreksi hingga pengajuan selesai diperiksa atau dikembalikan oleh Verifikator.
                </p>
              </div>

              <div className="space-y-2 rounded-lg border bg-slate-50 dark:bg-muted/40 p-4 text-xs">
                <p className="font-semibold text-foreground">Tahap Selanjutnya:</p>
                <ol className="list-inside list-decimal space-y-1 text-muted-foreground">
                  <li>Verifikator memeriksa kelengkapan &amp; kepatuhan data bruto unit</li>
                  <li>Jika disetujui, lanjut ke UPT Remunerasi untuk pengesahan P1 Bruto</li>
                  <li>Setelah disahkan, dokumen Amprah &amp; Slip P1 diterbitkan</li>
                </ol>
              </div>

              <DialogFooter className="mt-2 flex-col gap-2 sm:flex-row sm:justify-center">
                <Button variant="outline" onClick={() => setModal(false)} disabled={submitting} className="w-full sm:w-auto">
                  Tinjau Ulang
                </Button>
                <Button
                  onClick={handleKonfirmasi}
                  disabled={submitting}
                  className="w-full gap-2 bg-emerald-700 text-white hover:bg-emerald-800 sm:w-auto"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Mengirim Pengajuan...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="size-4" />
                      Ya, Kunci &amp; Ajukan
                    </>
                  )}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      )}
    </>
  )
}
