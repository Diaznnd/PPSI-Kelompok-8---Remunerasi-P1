import { Link } from "react-router-dom"
import { ArrowRight, Building2, CalendarCheck2, FileText, Info, Lock, MessageSquare, Plus, User, Wallet } from "lucide-react"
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
  const [rekapMode, setRekapMode] = useState<"ringkasan" | "harian">("ringkasan")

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
  const rekapAbsensi = data?.rekap_absensi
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

      {/* Rekap Absensi Terbaru (Draft vs ACC PJ Unit) */}
      <Panel>
        <PanelTitle
          icon={CalendarCheck2}
          title="Rekap Absensi Anda (Dasar P1)"
          desc={
            rekapAbsensi
              ? `Periode ${rekapAbsensi.periode} • Data hasil impor Bidang Kepegawaian`
              : "Belum ada data rekap absensi yang diimpor oleh Bidang Kepegawaian"
          }
          right={
            rekapAbsensi && (
              <Badge
                variant="outline"
                className={
                  rekapAbsensi.status_approval === "disetujui"
                    ? "border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300"
                    : rekapAbsensi.status_approval === "menunggu_approval"
                    ? "border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200"
                    : "border-sky-200 dark:border-sky-800/60 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200"
                }
              >
                {rekapAbsensi.status_approval === "disetujui"
                  ? "Disetujui PJ Unit (Final)"
                  : rekapAbsensi.status_approval === "menunggu_approval"
                  ? "Menunggu Persetujuan PJ Unit"
                  : rekapAbsensi.status_approval === "ditolak"
                  ? "Ditolak PJ Unit (Sedang Diperbaiki)"
                  : "Draft (Belum Diajukan ke PJ Unit)"}
              </Badge>
            )
          }
        />

        {rekapAbsensi ? (
          <div className="mt-4 space-y-4 border-t pt-4">
            {rekapAbsensi.daily_cells && Object.keys(rekapAbsensi.daily_cells).length > 0 && (
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  {rekapMode === "ringkasan"
                    ? "Ringkasan jumlah hari kehadiran, cuti/izin, dan TL/PSW."
                    : "Rincian status kehadiran per tanggal (termasuk jam IN/OUT bila Tendik)."}
                </p>
                <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setRekapMode("ringkasan")}
                    className={`rounded-md px-3 py-1 font-medium transition-colors ${
                      rekapMode === "ringkasan" ? "bg-card text-foreground shadow-2xs" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Ringkasan
                  </button>
                  <button
                    type="button"
                    onClick={() => setRekapMode("harian")}
                    className={`rounded-md px-3 py-1 font-medium transition-colors ${
                      rekapMode === "harian" ? "bg-card text-foreground shadow-2xs" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Rincian Harian
                  </button>
                </div>
              </div>
            )}

            {rekapMode === "harian" && rekapAbsensi.daily_cells && Object.keys(rekapAbsensi.daily_cells).length > 0 ? (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-7">
                {Object.entries(rekapAbsensi.daily_cells as Record<string, string>).map(([tgl, val]) => {
                  const text = String(val || "-").trim()
                  const upper = text.toUpperCase()
                  const isOff = upper.startsWith("OFF") || text === "-"
                  const isAbsent = upper === "A" || upper === "TD"
                  const isLeave = ["C", "I", "S"].includes(upper)
                  const isDl = upper === "DL"
                  return (
                    <div
                      key={tgl}
                      className={`rounded-lg border p-2 text-center text-[11px] ${
                        isOff
                          ? "border-border/60 bg-muted/30 text-muted-foreground"
                          : isAbsent
                          ? "border-rose-200 dark:border-rose-800/60 bg-rose-50/60 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200"
                          : isLeave
                          ? "border-amber-200 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200"
                          : isDl
                          ? "border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200"
                          : "border-border bg-card text-foreground"
                      }`}
                    >
                      <p className="text-[10px] font-medium text-muted-foreground">
                        {tgl.replace(/\b([a-z])/g, (m) => m.toUpperCase())}
                      </p>
                      <p className="mt-1 whitespace-pre-line font-mono text-[10px] font-semibold leading-tight">
                        {text}
                      </p>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-4 lg:grid-cols-6">
                <Field label="Hari Kerja" value={`${rekapAbsensi.hari_kerja} hari`} />
                <Field label="Hadir" value={`${rekapAbsensi.hadir} hari`} />
                <Field label="Tidak Hadir" value={`${rekapAbsensi.tidak_hadir} hari`} />
                <Field label="Cuti / Izin" value={`${rekapAbsensi.cuti_izin} hari`} />
                {String(rekapAbsensi.jenis || "").toLowerCase() !== "dosen" && (
                  <>
                    <Field label="Terlambat (TL)" value={`${rekapAbsensi.tl_total} hari`} />
                    <Field label="Pulang Cepat (PSW)" value={`${rekapAbsensi.psw_total} hari`} />
                  </>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/25 px-4 py-3 text-xs">
              {rekapAbsensi.bisa_pengaduan ? (
                <>
                  <span className="text-muted-foreground">
                    Rekap absensi masih berstatus <strong>{rekapAbsensi.status_approval === "draft" ? "Draft" : "Belum Di-ACC PJ Unit"}</strong>. Jika ada ketidaksesuaian kehadiran, segera ajukan pengaduan beserta bukti sebelum disahkan PJ Unit.
                  </span>
                  <Button asChild size="sm" variant="outline" className="shrink-0">
                    <Link to={`/pegawai/pengaduan/baru?kategori=${encodeURIComponent("Kesalahan data presensi/absensi")}&periode=${encodeURIComponent(rekapAbsensi.periode)}`}>
                      Ajukan Pengaduan Absensi
                    </Link>
                  </Button>
                </>
              ) : (
                <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-200">
                  <Lock className="size-4 shrink-0" />
                  <span>
                    Rekap absensi periode ini telah <strong>Disetujui (ACC) oleh Penanggung Jawab Unit</strong> sehingga sudah final dan tidak dapat diubah lagi.
                  </span>
                </div>
              )}
            </div>
          </div>
        ) : (
          <p className="mt-4 border-t pt-4 text-xs text-muted-foreground">
            Rekap absensi akan tampil di sini setelah Bidang Kepegawaian Unit mengimpor data presensi bulanan.
          </p>
        )}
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
                      {rupiah(slip.JumlahBruto)}
                    </p>
                    <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-400">
                      Nilai Bruto setelah verifikasi UPT Remunerasi. Pajak &amp; transfer dilakukan oleh unit masing-masing.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Wallet className="size-4 text-slate-500 dark:text-slate-400" />
                    <span>
                      {pegawai.NamaBank ? `${pegawai.NamaBank} • ${pegawai.NoRekening || "-"}` : pegawai.NoRekening || "-"}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
                  <div className="rounded-lg border p-3">
                    <p className="text-[11px] text-muted-foreground">Remunerasi P1</p>
                    <p className="mt-1 font-semibold tabular-nums">{rupiah(slip.RemunerasiP1 || 0)}</p>
                  </div>
                  <div className="rounded-lg border p-3">
                    <p className="text-[11px] text-muted-foreground">Potongan Kehadiran</p>
                    <p className="mt-1 font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                      -{rupiah(slip.PenguranganKehadiran || 0)}
                    </p>
                  </div>
                  <div className="rounded-lg border p-3">
                    <p className="text-[11px] text-muted-foreground">Bruto P1</p>
                    <p className="mt-1 font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">{rupiah(slip.JumlahBruto || 0)}</p>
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
              desc="Pengaduan absensi Anda yang sedang diproses."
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
                Apabila absensi harian Anda tercatat tidak sesuai (mis. dinas luar tercatat Alpa), ajukan pengaduan absensi beserta bukti seperti surat tugas.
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
