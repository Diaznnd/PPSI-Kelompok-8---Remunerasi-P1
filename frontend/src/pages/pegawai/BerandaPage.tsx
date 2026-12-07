import { Link } from "react-router-dom"
import { ArrowRight, Building2, FileText, Info, MessageSquare, Plus, User, Wallet } from "lucide-react"
import { useEffect, useState } from "react"
import { usePeriode } from "@/layouts/PegawaiShell"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Field, PageHeading, Panel, PanelTitle } from "@/components/pegawai/shared"
import { rupiah } from "@/lib/format"
import { pegawaiService } from "@/services/pegawaiService"

export default function BerandaPage() {
  const { periode } = usePeriode()
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true)
        const result = await pegawaiService.getBeranda()
        setData(result)
      } catch (error) {
        console.error("Failed to load beranda:", error)
      } finally {
        setLoading(false)
      }
    }
    fetchData()
  }, [])

  if (loading) {
    return (
      <div className="w-full">
        <PageHeading title="Beranda Pegawai" desc="Memuat ringkasan data remunerasi P1..." />
        <Panel className="flex items-center justify-center py-12">
          <p className="text-sm text-muted-foreground">Memuat data...</p>
        </Panel>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="w-full">
        <PageHeading title="Beranda Pegawai" desc="Data tidak tersedia" />
        <Panel className="flex items-center justify-center py-12">
          <p className="text-sm text-muted-foreground">Data tidak dapat dimuat</p>
        </Panel>
      </div>
    )
  }

  const pegawai = data?.profil || {}
  const slip = data?.slip_terbaru
  const aktif = Number(data?.pengaduan_aktif || 0)

  if (!pegawai || !pegawai.Nama) {
    return (
      <div className="w-full">
        <PageHeading title="Beranda Pegawai" desc="Data profil tidak lengkap" />
        <Panel className="flex items-center justify-center py-12">
          <p className="text-sm text-muted-foreground">Data profil pegawai tidak tersedia</p>
        </Panel>
      </div>
    )
  }

  return (
    <div className="w-full space-y-6 pb-8">
      <PageHeading
        title="Beranda Pegawai"
        desc={`Ringkasan identitas kepegawaian dan remunerasi P1 Anda untuk periode ${slip?.Periode || periode}.`}
      />

      {/* Identitas Pegawai */}
      <Panel>
        <PanelTitle
          icon={User}
          title="Identitas Pegawai"
          desc="Data kepegawaian aktif yang digunakan sebagai dasar perhitungan Remunerasi P1."
          right={
            pegawai.StatusPegawai && (
              <Badge
                variant="outline"
                className="border-slate-200 bg-slate-50 font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {pegawai.StatusPegawai}
              </Badge>
            )
          }
        />
        <div className="mt-5 grid gap-5 border-t pt-5 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Nama Lengkap" value={pegawai.Nama || "-"} />
          <Field label="NIP" value={<span className="font-mono">{pegawai.NIP || "-"}</span>} />
          <Field label="Jenis Pegawai" value={pegawai.JenisPegawai || "-"} />
          <Field label="Unit Kerja" value={pegawai.NamaUnit || "-"} />
          <Field label="Jabatan" value={pegawai.NamaJabatan || "-"} />
          <Field label="Grade" value={pegawai.KodeGrade || "-"} />
          <Field label="Pangkat / Golongan" value={pegawai.Pangkat || "-"} />
          <Field label="NPWP" value={<span className="font-mono">{pegawai.NPWP || "-"}</span>} />
        </div>
      </Panel>

      {/* Slip P1 Terbaru & Pengaduan Saya */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Panel className="flex flex-col justify-between lg:col-span-7">
          <div>
            <PanelTitle
              icon={FileText}
              title="Slip P1 Terbaru (Bruto)"
              desc={slip ? `Periode ${slip.Periode} • ${slip.NomorSlip || "-"}` : "Belum ada slip P1 terbit"}
              right={
                slip && (
                  <Badge
                    variant="outline"
                    className="border-emerald-200 bg-emerald-50 font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                  >
                    {slip.StatusSlip || "Terverifikasi (Bruto)"}
                  </Badge>
                )
              }
            />

            {slip ? (
              <div className="mt-5 space-y-4 border-t pt-5">
                <div className="flex flex-wrap items-end justify-between gap-4 rounded-xl border bg-slate-50/70 p-4 dark:bg-slate-900/40">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">Jumlah Bruto P1 (Terverifikasi)</p>
                    <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums text-foreground">
                      {rupiah(slip.JumlahBruto ?? slip.JumlahNetto)}
                    </p>
                    <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-400">
                      Nilai Bruto setelah verifikasi UPT Remunerasi. Pajak &amp; transfer dilakukan oleh unit masing-masing.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Wallet className="size-4 text-slate-500" />
                    <span>
                      {pegawai.NamaBank ? `${pegawai.NamaBank} • ${pegawai.NoRekening || "-"}` : pegawai.NoRekening || "-"}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 text-xs">
                  <div className="rounded-lg border p-3">
                    <p className="text-[11px] text-muted-foreground">Bruto P1</p>
                    <p className="mt-1 font-semibold tabular-nums">{rupiah(slip.JumlahBruto || 0)}</p>
                  </div>
                  <div className="rounded-lg border p-3">
                    <p className="text-[11px] text-muted-foreground">Potongan Kehadiran</p>
                    <p className="mt-1 font-semibold tabular-nums text-rose-600">
                      -{rupiah(slip.PenguranganKehadiran || 0)}
                    </p>
                  </div>
                  <div className="rounded-lg border p-3">
                    <p className="text-[11px] text-muted-foreground">Pajak PPh 21</p>
                    <p className="mt-1 font-semibold tabular-nums text-amber-700">
                      -{rupiah(slip.PajakPPh21 || 0)}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-5 rounded-xl border border-dashed bg-muted/20 p-6 text-center text-xs text-muted-foreground">
                Slip P1 terbaru akan muncul di sini setelah disahkan dan diterbitkan oleh UPT Remunerasi.
              </div>
            )}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2 border-t pt-4">
            {slip ? (
              <Button asChild>
                <Link to={`/pegawai/slip/${slip.IDSlip}`}>
                  Lihat Rincian Slip <ArrowRight className="ml-1.5 size-4" />
                </Link>
              </Button>
            ) : (
              <Button asChild variant="outline">
                <Link to="/pegawai/slip">Lihat Daftar Slip</Link>
              </Button>
            )}
            <Button asChild variant="outline">
              <Link to="/pegawai/slip">Riwayat Semua Slip</Link>
            </Button>
          </div>
        </Panel>

        <Panel className="flex flex-col justify-between lg:col-span-5">
          <div>
            <PanelTitle
              icon={MessageSquare}
              title="Pengaduan Saya"
              desc="Tiket pengaduan remunerasi P1 yang sedang diproses."
              right={
                <Badge
                  variant="outline"
                  className="border-slate-200 bg-slate-50 font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  Layanan Pegawai
                </Badge>
              }
            />

            <div className="mt-5 rounded-xl border bg-slate-50/70 p-5 dark:bg-slate-900/40">
              <p className="text-xs font-medium text-muted-foreground">Pengaduan Aktif</p>
              <div className="mt-2 flex items-baseline gap-2.5">
                <span className="text-4xl font-bold tracking-tight tabular-nums text-foreground">{aktif}</span>
                <span className="text-xs text-muted-foreground">tiket dalam proses pemeriksaan</span>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                Apabila terdapat ketidaksesuaian data jabatan, kehadiran, atau nominal P1, Anda dapat mengajukan tiket pengaduan resmi beserta dokumen pendukung.
              </p>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-2 border-t pt-4">
            <Button asChild variant="outline" className="flex-1">
              <Link to="/pegawai/pengaduan">Lihat Semua</Link>
            </Button>
            <Button asChild className="flex-1">
              <Link to="/pegawai/pengaduan/baru">
                <Plus className="mr-1.5 size-4" /> Buat Pengaduan
              </Link>
            </Button>
          </div>
        </Panel>
      </div>

      {/* Informasi Pembayaran P1 */}
      <div className="flex items-start gap-3.5 rounded-xl border bg-slate-50/70 p-5 text-sm dark:bg-slate-900/40">
        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border bg-card text-slate-600 dark:text-slate-300">
          <Info className="size-4" />
        </span>
        <div className="space-y-1">
          <p className="text-sm font-semibold text-foreground flex items-center gap-2">
            Informasi Pembayaran P1
            <span className="inline-flex items-center gap-1 text-[11px] font-normal text-muted-foreground">
              <Building2 className="size-3" /> UPT Remunerasi Universitas Andalas
            </span>
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Pembayaran P1 periode {slip?.Periode || periode} diproses setelah amprah unit disahkan dan slip resmi diterbitkan oleh UPT Remunerasi.
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Perubahan jabatan atau grade berlaku mengikuti ketentuan Surat Pernyataan Melaksanakan Tugas (SPMT) yang telah diverifikasi oleh Bidang Kepegawaian.
          </p>
        </div>
      </div>
    </div>
  )
}
