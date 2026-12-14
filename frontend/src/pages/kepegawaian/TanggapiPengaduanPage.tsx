import { useEffect, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { ArrowLeft, ArrowRight, ExternalLink, Info, Loader2, Paperclip, Send } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { AreaTeks } from "@/components/kepegawaian/ui"
import { Stepper } from "@/components/bendahara/Stepper"
import { Field, HasilPengaduanBadge, PageHeading, Panel } from "@/components/pegawai/shared"
import { warnaAduan } from "@/components/kepegawaian/warna"
import { kepegawaianService } from "@/services/kepegawaianService"
import { api } from "@/lib/api"
import { STATUS_HARIAN, labelStatusHarian, tampilSel } from "@/lib/absensiHarian"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { aksiLunak } from "@/lib/aksi"
import { PilihanTampilan } from "@/components/PilihanTampilan"

type RiwayatAduan = { id: number; tipe: string; dari: string; waktu?: string | null; isi: string; lampiran_url?: string | null }

const Sub = ({ t }: { t: string }) => <span className="text-[10px] text-muted-foreground">{t}</span>

export default function TanggapiPengaduanPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [a, setA] = useState<any | null>(null)
  const [loading, setLoading] = useState(true)
  const [viewMode, setViewMode] = useState<"ringkasan" | "harian">("ringkasan")
  const [tanggapan, setTanggapan] = useState("")
  const [saving, setSaving] = useState(false)
  const [openingFile, setOpeningFile] = useState(false)
  const [terapkan, setTerapkan] = useState(true)
  const [statusKoreksi, setStatusKoreksi] = useState("")
  const [jamMasuk, setJamMasuk] = useState("")
  const [jamPulang, setJamPulang] = useState("")
  const [konfirmasiBatalRekap, setKonfirmasiBatalRekap] = useState(false)
  const [membatalkanRekap, setMembatalkanRekap] = useState(false)
  const [muatUlang, setMuatUlang] = useState(0)

  useEffect(() => {
    if (!id) {
      setLoading(false)
      return
    }
    setLoading(true)
    kepegawaianService
      .getPengaduanDetail(id)
      .then((res) => {
        setA(res?.data ?? null)
        setStatusKoreksi(res?.data?.status_diajukan ?? "")
        setJamMasuk(res?.data?.jam_masuk_diajukan ?? "")
        setJamPulang(res?.data?.jam_pulang_diajukan ?? "")
      })
      .catch(() => {
        setA(null)
      })
      .finally(() => setLoading(false))
  }, [id, muatUlang])

  async function bukaLampiran() {
    if (!a || openingFile) return
    try {
      setOpeningFile(true)
      const res = await api.get(`/kepegawaian/pengaduan/${a.raw_id || a.id}/lampiran`, {
        responseType: "blob",
      })
      const blobUrl = URL.createObjectURL(res.data)
      window.open(blobUrl, "_blank", "noopener,noreferrer")
    } catch {
      toast.error("Gagal membuka berkas lampiran.")
    } finally {
      setOpeningFile(false)
    }
  }

  if (loading) {
    return (
      <Panel className="flex flex-col items-center justify-center gap-2.5 py-16 text-muted-foreground">
        <Loader2 className="size-6 animate-spin text-primary" />
        <p className="text-xs font-medium">Memuat detail pengaduan...</p>
      </Panel>
    )
  }

  if (!a) {
    return (
      <Panel>
        <p className="text-sm">Pengaduan tidak ditemukan.</p>
        <Button asChild variant="outline" className="mt-4">
          <Link to="/kepegawaian/pengaduan">Kembali</Link>
        </Button>
      </Panel>
    )
  }

  const presensi = a.diagnosis?.presensi ?? null
  const isDosen = String(presensi?.jenis || "").toLowerCase() === "dosen"
  const terbuka = a.status === "Diajukan"
  const done = a.status === "Diajukan" ? 1 : 3
  const adaKoreksi = !!a.tanggal_absensi
  const rekapTerkunci = ["menunggu_approval", "diajukan", "disetujui"].includes(String(presensi?.status_approval ?? ""))
  const akanTerapkan = adaKoreksi && terapkan && !rekapTerkunci
  const bisaBatalkanRekap = ["menunggu_approval", "diajukan"].includes(String(presensi?.status_approval ?? ""))
  const periodeRekap = String(presensi?.periode ?? a.periode ?? "")

  async function batalkanPengajuanRekap() {
    setMembatalkanRekap(true)
    try {
      const res = await kepegawaianService.batalkanApprovalPresensi(periodeRekap)
      toast.success(res?.message || "Pengajuan rekap dibatalkan. Koreksi absensi sekarang dapat diterapkan.")
      setKonfirmasiBatalRekap(false)
      setMuatUlang((n) => n + 1)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Gagal membatalkan pengajuan rekap absensi.")
    } finally {
      setMembatalkanRekap(false)
    }
  }
  const statusSaatIni = presensi?.status_harian_saat_ini

  async function kirim() {
    if (tanggapan.trim().length < 10) return toast.error("Tanggapan minimal 10 karakter.")
    setSaving(true)
    try {
      await kepegawaianService.tanggapiPengaduan(a.raw_id || a.id, {
        tindakan: "selesai",
        tanggapan: tanggapan.trim(),
        ...(akanTerapkan
          ? {
              terapkan_koreksi: true,
              status_koreksi: statusKoreksi,
              ...(!isDosen && jamMasuk ? { jam_masuk: jamMasuk } : {}),
              ...(!isDosen && jamPulang ? { jam_pulang: jamPulang } : {}),
            }
          : {}),
      })
      toast.success(
        akanTerapkan
          ? "Absensi harian dikoreksi, ringkasan rekap diperbarui, dan pengaduan diselesaikan."
          : "Tanggapan terkirim dan pengaduan diselesaikan."
      )
      navigate("/kepegawaian/pengaduan?tab=selesai")
    } catch (err: any) {
      const errs = err?.response?.data?.errors
      toast.error((errs && (Object.values(errs)[0] as string[])?.[0]) || err?.response?.data?.message || "Gagal mengirim tanggapan.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Link
        to="/kepegawaian/pengaduan"
        className={aksiLunak("primary", "mb-3 text-xs")}
      >
        <ArrowLeft className="size-3" /> Kembali <span className="text-muted-foreground">Pengaduan Absensi</span>
      </Link>
      <PageHeading
        title={`Pengaduan ${a.id}`}
        desc={`${a.nama} • Periode ${a.periode} • masuk ${a.masuk}`}
        action={
          <div className="flex flex-wrap items-center gap-1.5">
            <HasilPengaduanBadge status={a.status} koreksiDiterapkan={a.koreksi_diterapkan} adaTanggal={!!a.tanggal_absensi} />
            <Badge variant="outline" className={warnaAduan[a.status]}>
              {a.status}
            </Badge>
          </div>
        }
      />

      <div className="space-y-5">
        <Panel>
          <Stepper
            steps={[
              "Diajukan pegawai",
              "Diagnosis kepegawaian unit",
              terbuka || !a.tanggal_absensi ? "Selesai" : a.koreksi_diterapkan ? "Selesai · Absensi dikoreksi" : "Selesai · Tanpa koreksi",
            ]}
            done={done}
            notes={{
              0: <Sub t={a.masuk} />,
              1: <Sub t="Bidang Kepegawaian" />,
              2: <Sub t={terbuka || !a.tanggal_absensi ? "Tanggapan ke pegawai" : a.koreksi_diterapkan ? "Absensi harian diperbaiki" : "Absensi harian tidak diubah"} />,
            }}
          />
        </Panel>

        <Panel>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Pegawai" value={a.nama} />
            <Field label="NIP" value={a.nip} />
            <Field label="Jabatan / Grade" value={a.jabatan ? `${a.jabatan} (${a.grade})` : "-"} />
            <Field label="Status kepegawaian" value={a.status_kepegawaian ?? "-"} />
            <Field label="Periode terkait" value={a.periode} />
            <Field label="Tanggal masuk" value={a.masuk} />
          </div>
        </Panel>

        <Panel className="space-y-3">
          <p className="text-xs font-semibold">{a.judul || "Isi pengaduan"}</p>
          <p className="text-sm text-muted-foreground whitespace-pre-line">“{a.isi}”</p>
          {a.lampiran_url && (
            <div className="border-t pt-3">
              <p className="mb-1.5 text-xs text-muted-foreground">Lampiran Bukti</p>
              <button
                type="button"
                onClick={bukaLampiran}
                disabled={openingFile}
                className="inline-flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-xs font-medium text-primary hover:bg-muted/40 transition-colors"
              >
                <Paperclip className="size-3.5 text-slate-500 dark:text-slate-400" />
                <span>{a.lampiran_nama || "Lihat Lampiran Bukti"}</span>
                <ExternalLink className="size-3" />
              </button>
            </div>
          )}
        </Panel>

        <Panel className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">Rekap Absensi Pegawai (Sumber Data Portal Pegawai)</h2>
              <p className="text-xs text-muted-foreground">
                {presensi?.dikoreksi && presensi?.alasan_koreksi
                  ? `Catatan Koreksi: ${presensi.alasan_koreksi}`
                  : "Data kehadiran pegawai periode terkait yang tampil di portal pegawai."}
              </p>
            </div>
            {presensi?.daily_cells && Object.keys(presensi.daily_cells).length > 0 && (
              <PilihanTampilan
                label="Tampilan data kehadiran"
                nilai={viewMode}
                onChange={setViewMode}
                opsi={[
                  { nilai: "ringkasan", label: "Ringkasan", ikon: "ringkasan" },
                  { nilai: "harian", label: "Rincian Harian (Tanggal & IN/OUT)", ikon: "harian" },
                ]}
              />
            )}
          </div>

          {!presensi ? (
            <p className="text-xs text-muted-foreground">Data rekap presensi untuk periode ini tidak ditemukan.</p>
          ) : viewMode === "harian" && presensi.daily_cells && Object.keys(presensi.daily_cells).length > 0 ? (
            <div className="grid grid-cols-2 gap-2 border-t pt-4 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-7">
              {Object.entries(presensi.daily_cells as Record<string, string>).map(([tgl, val]) => {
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
                      {tampilSel(text)}
                    </p>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="grid gap-4 border-t pt-4 sm:grid-cols-3 lg:grid-cols-6">
              <Field label="Hari Kerja" value={`${presensi.hari_kerja} hari`} />
              <Field label="Hadir" value={`${presensi.hadir} hari`} />
              <Field label="Tidak Hadir (Alpa)" value={`${presensi.tidak_hadir} hari`} />
              <Field label="Cuti / Izin" value={`${presensi.cuti_izin} hari`} />
              <Field label="Tugas Kedinasan (DL)" value={`${presensi.tugas_kedinasan ?? 0} hari`} />
              {!isDosen && (
                <>
                  <Field label="Terlambat (TL)" value={`${presensi.tl_total ?? 0} hari`} />
                  <Field label="Pulang Cepat (PSW)" value={`${presensi.psw_total ?? 0} hari`} />
                </>
              )}
            </div>
          )}
        </Panel>

        {adaKoreksi && (
          <Panel className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-semibold">Koreksi Absensi yang Diajukan</h2>
                <p className="text-xs text-muted-foreground">{a.tanggal_absensi_label}</p>
              </div>
              {a.koreksi_diterapkan && (
                <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-200">
                  Koreksi sudah diterapkan
                </Badge>
              )}
              {!terbuka && !a.koreksi_diterapkan && (
                <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
                  Diselesaikan tanpa koreksi — absensi tidak diubah
                </Badge>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <div className="rounded-lg border bg-muted/40 px-3 py-2">
                <p className="text-[10px] text-muted-foreground">Tercatat saat ini</p>
                <p className="font-bold">
                  {statusSaatIni?.kode || "-"} · {statusSaatIni?.label ?? labelStatusHarian(a.status_tercatat)}
                </p>
                {statusSaatIni?.sel && statusSaatIni.sel !== statusSaatIni.kode && (
                  <p className="whitespace-pre-line text-[10px] text-muted-foreground">{statusSaatIni.sel}</p>
                )}
              </div>
              <ArrowRight className="size-4 text-muted-foreground" />
              <div className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2">
                <p className="text-[10px] text-muted-foreground">Diajukan pegawai</p>
                <p className="font-bold text-primary">
                  {a.status_diajukan} · {a.status_diajukan_label}
                </p>
                {a.jam_masuk_diajukan && (
                  <p className="font-mono text-[10px] text-muted-foreground">
                    IN {a.jam_masuk_diajukan} · OUT {a.jam_pulang_diajukan ?? "—"}
                  </p>
                )}
              </div>
            </div>

            {terbuka && ["H", "TL"].includes(a.status_diajukan) && (
              <div className="flex gap-2 rounded-lg border bg-muted/30 p-3 text-[11px] text-muted-foreground">
                <Info className="mt-0.5 size-4 shrink-0" />
                <p>
                  {isDosen
                    ? "Dosen cukup satu kali presensi untuk dihitung hadir. Pastikan lampiran (foto kegiatan, daftar hadir kuliah, atau bukti lain) menunjukkan kehadiran pada tanggal tersebut."
                    : "Cocokkan jam yang diklaim pegawai dengan lampiran bukti (tangkapan layar/log mesin presensi, daftar hadir, atau keterangan atasan langsung). Jam yang diterapkan menentukan potongan Terlambat/Pulang Cepat, jadi ubah bila bukti menunjukkan jam berbeda."}
                </p>
              </div>
            )}

            {terbuka && (
              rekapTerkunci ? (
                <div className="flex flex-col gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 sm:flex-row sm:items-center dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
                  <div className="flex flex-1 gap-2">
                    <Info className="mt-0.5 size-4 shrink-0" />
                    <p>
                      {bisaBatalkanRekap
                        ? "Rekap absensi periode ini sedang menunggu persetujuan PJ Unit sehingga absensi harian terkunci. Batalkan pengajuan rekap agar koreksi dapat diterapkan, lalu ajukan kembali rekap ke PJ Unit setelah pengaduan selesai."
                        : "Rekap absensi periode ini sudah disetujui PJ Unit sehingga absensi harian tidak dapat dikoreksi lagi. Pengaduan hanya dapat diselesaikan tanpa koreksi."}
                    </p>
                  </div>
                  {bisaBatalkanRekap && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="shrink-0 border-amber-300 bg-white text-amber-900 hover:bg-amber-100 dark:bg-transparent dark:text-amber-200"
                      onClick={() => setKonfirmasiBatalRekap(true)}
                    >
                      Batalkan Pengajuan Rekap
                    </Button>
                  )}
                </div>
              ) : (
                <div className="space-y-3 rounded-lg border p-3">
                  <label className="flex items-center gap-2 text-xs font-semibold">
                    <input type="checkbox" checked={terapkan} onChange={(e) => setTerapkan(e.target.checked)} className="size-4 accent-primary" />
                    Terapkan koreksi ke absensi harian (ringkasan rekap dihitung ulang otomatis)
                  </label>
                  {terapkan && (
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div className="space-y-1">
                        <p className="text-[11px] text-muted-foreground">Status ditetapkan</p>
                        <select
                          value={statusKoreksi}
                          onChange={(e) => setStatusKoreksi(e.target.value)}
                          className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                        >
                          {STATUS_HARIAN.map((s) => (
                            <option key={s.kode} value={s.kode}>
                              {s.kode} — {s.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      {!isDosen && ["H", "TL"].includes(statusKoreksi) && (
                        <>
                          <div className="space-y-1">
                            <p className="text-[11px] text-muted-foreground">Jam masuk{a.jam_masuk_diajukan ? " (diisi dari klaim pegawai)" : " (opsional)"}</p>
                            <Input type="time" value={jamMasuk} onChange={(e) => setJamMasuk(e.target.value)} className="h-9 text-xs" />
                          </div>
                          <div className="space-y-1">
                            <p className="text-[11px] text-muted-foreground">Jam pulang{a.jam_pulang_diajukan ? " (diisi dari klaim pegawai)" : " (opsional)"}</p>
                            <Input type="time" value={jamPulang} onChange={(e) => setJamPulang(e.target.value)} className="h-9 text-xs" />
                          </div>
                        </>
                      )}
                    </div>
                  )}
                  {!terapkan && (
                    <p className="text-[11px] text-muted-foreground">Pengaduan akan diselesaikan tanpa mengubah absensi (mis. bukti tidak sah).</p>
                  )}
                </div>
              )
            )}
          </Panel>
        )}

        <Panel className="space-y-4">
          <h2 className="font-semibold">Tanggapan & Penyelesaian</h2>
          {terbuka ? (
            <>
              {!adaKoreksi && rekapTerkunci && (
                <div className="flex flex-col gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 sm:flex-row sm:items-center dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
                  <div className="flex flex-1 gap-2">
                    <Info className="mt-0.5 size-4 shrink-0" />
                    <p>
                      {bisaBatalkanRekap
                        ? "Rekap absensi periode ini sedang menunggu persetujuan PJ Unit sehingga data presensi terkunci. Batalkan pengajuan rekap jika Anda perlu memperbaiki data di menu Presensi & Cuti/Izin, lalu ajukan kembali ke PJ Unit setelah selesai."
                        : "Rekap absensi periode ini sudah disetujui PJ Unit sehingga data presensi tidak dapat diubah lagi. Pengaduan hanya dapat diselesaikan dengan tanggapan tanpa koreksi."}
                    </p>
                  </div>
                  {bisaBatalkanRekap && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="shrink-0 border-amber-300 bg-white text-amber-900 hover:bg-amber-100 dark:bg-transparent dark:text-amber-200"
                      onClick={() => setKonfirmasiBatalRekap(true)}
                    >
                      Batalkan Pengajuan Rekap
                    </Button>
                  )}
                </div>
              )}
              <div className="flex gap-2 rounded-lg border border-sky-200 dark:border-sky-800/60 bg-sky-50 dark:bg-sky-950/40 p-3 text-xs text-sky-900 dark:text-sky-200">
                <Info className="mt-0.5 size-4 shrink-0" />
                <p>
                  {adaKoreksi
                    ? "Periksa lampiran bukti dari pegawai. Bila sah, centang \"Terapkan koreksi\" agar absensi tanggal tersebut langsung diperbaiki; bila tidak, hapus centang dan jelaskan alasannya di tanggapan."
                    : <>Bila terdapat ketidaksesuaian pada rekap kehadiran, perbaiki data di menu <strong>Presensi &amp; Cuti/Izin</strong> terlebih dahulu sebelum rekap disahkan oleh PJ Unit, lalu kirim tanggapan penyelesaian kepada pegawai.</>}
                </p>
              </div>
              <div className="space-y-1.5">
                <p className="text-xs">Tanggapan resmi untuk pegawai</p>
                <AreaTeks
                  rows={4}
                  value={tanggapan}
                  onChange={(e) => setTanggapan(e.target.value)}
                  placeholder="Contoh: Data kehadiran tanggal 12 November telah diperbaiki menjadi Dinas Luar sesuai surat tugas."
                />
                <p className="text-[11px] text-muted-foreground">Tanggapan akan langsung tampil pada portal pegawai.</p>
              </div>
            </>
          ) : (
            <div className="space-y-3 text-xs">
              <p>
                <b>Penanganan:</b> {a.penanganan}
                {a.diselesaikan && <span className="text-muted-foreground"> · {a.diselesaikan} WIB</span>}
              </p>
              {Array.isArray(a.riwayat) && a.riwayat.length > 0 ? (
                <ol className="space-y-2 border-l-2 border-muted pl-4">
                  {a.riwayat.map((r: RiwayatAduan) => (
                    <li key={r.id} className="relative">
                      <span
                        className={`absolute top-1.5 -left-[21px] size-2.5 rounded-full ${r.tipe === "jawaban" ? "bg-emerald-500" : "bg-primary"}`}
                      />
                      <div className={`rounded-lg p-3 ${r.tipe === "jawaban" ? "bg-emerald-50 dark:bg-emerald-950/30" : "bg-muted/60"}`}>
                        <p className="flex flex-wrap justify-between gap-2 text-[11px] text-muted-foreground">
                          <span className="font-semibold text-foreground">{r.dari}</span>
                          {r.waktu && <span>{r.waktu} WIB</span>}
                        </p>
                        <p className="mt-1 whitespace-pre-line">{r.isi}</p>
                        {r.lampiran_url && (
                          <button type="button" onClick={bukaLampiran} className={aksiLunak("primary", "mt-1")}>
                            <Paperclip className="size-3" /> Lihat lampiran
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                a.tanggapan && <p className="rounded-lg bg-muted/60 p-3 text-muted-foreground">Tanggapan ke pegawai: {a.tanggapan}</p>
              )}
            </div>
          )}
        </Panel>
      </div>

      {terbuka && (
        <div className="flex justify-end pt-4">
          <Button onClick={kirim} disabled={tanggapan.trim().length < 10 || saving}>
            <Send className="mr-1.5 size-4" />{" "}
            {saving
              ? "Mengirim..."
              : akanTerapkan
                ? "Terapkan Koreksi & Selesaikan"
                : adaKoreksi
                  ? "Selesaikan Tanpa Koreksi"
                  : "Kirim Tanggapan & Selesaikan"}
          </Button>
        </div>
      )}

      <Dialog open={konfirmasiBatalRekap} onOpenChange={setKonfirmasiBatalRekap}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Batalkan Pengajuan Rekap Absensi?</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 text-xs text-muted-foreground">
            <p>
              Pengajuan rekap absensi <strong className="text-foreground">{periodeRekap}</strong> seluruh unit akan ditarik dari PJ Unit dan dikembalikan menjadi <strong>Draft</strong>.
            </p>
            <p>Setelah koreksi pengaduan diterapkan, ajukan kembali rekap ke PJ Unit melalui menu Presensi &amp; Cuti/Izin.</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setKonfirmasiBatalRekap(false)} disabled={membatalkanRekap}>
              Kembali
            </Button>
            <Button onClick={batalkanPengajuanRekap} disabled={membatalkanRekap}>
              {membatalkanRekap ? "Membatalkan..." : "Ya, Batalkan Pengajuan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
