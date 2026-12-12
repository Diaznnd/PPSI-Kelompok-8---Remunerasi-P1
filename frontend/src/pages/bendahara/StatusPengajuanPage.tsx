import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { Calendar, CheckCircle2, Clock, FileCheck2, Loader2, RotateCcw, TriangleAlert } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { PageHeading, Panel } from "@/components/pegawai/shared"
import { Stepper } from "@/components/bendahara/Stepper"
import { bendaharaService } from "@/services/bendaharaService"
import { kodeKeLabelPeriode } from "@/lib/periode"
import { cn } from "@/lib/utils"
import { olehPelaku } from "@/lib/pelaku"
import { aksiLunak } from "@/lib/aksi"

const STAGE_LABEL: Record<number, string> = {
  1: "Draft Perhitungan",
  2: "Menunggu Verifikasi",
  3: "Menunggu Pengesahan UPT",
  4: "Disetujui & Selesai",
}

export default function StatusPengajuanPage() {
  const [loading, setLoading] = useState(true)
  const [periodeList, setPeriodeList] = useState<string[]>([])
  const [periode, setPeriode] = useState("")
  const [catatan, setCatatan] = useState<string | null>(null)
  const [statusMap, setStatusMap] = useState<any>({})

  useEffect(() => {
    const fetchStatus = async () => {
      try {
        setLoading(true)
        const res = await bendaharaService.getStatus()

        if (res?.data && res.data.length > 0) {
          const map: Record<string, any> = {}
          const list: string[] = []
          res.data.forEach((item: any) => {
            const p = kodeKeLabelPeriode(String(item.periode ?? ""))
            list.push(p)
            map[p] = {
              id: item.id,
              done: item.done ?? 1,
              dikembalikan: item.dikembalikan ?? false,
              riwayat: item.riwayat ?? [],
            }
          })
          if (list.length > 0) {
            setPeriodeList(list)
            setPeriode(list[0])
          }
          setStatusMap(map)
        }
      } catch (error) {
        console.error("Error fetching status:", error)
        toast.error("Gagal memuat status pengajuan")
      } finally {
        setLoading(false)
      }
    }
    fetchStatus()
  }, [])

  const s = statusMap[periode] ?? { done: 0, dikembalikan: false, riwayat: [] }
  const latestHistory = s.riwayat?.[0]
  const jumlahPutaran =
    s.riwayat.length > 0
      ? Math.max(...s.riwayat.map((r: { ke?: number }) => Number(r.ke) || 1))
      : 0

  const statusBadgeClass = s.dikembalikan
    ? "border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200"
    : s.done >= 4
    ? "border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200"
    : "border-slate-200 dark:border-border bg-slate-100 dark:bg-muted text-slate-700 dark:text-slate-200"

  return (
    <>
      {loading && (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="size-8 animate-spin text-primary" />
          <span className="ml-3 text-sm text-muted-foreground">Memuat status pengajuan...</span>
        </div>
      )}

      {!loading && (
        <>
          <PageHeading
            title="Status & Timeline Pengajuan P1"
            desc="Pantau progres verifikasi, riwayat evaluasi, dan status pengajuan P1 unit kerja Anda."
          />

          <div className="space-y-6 pb-10">
            {/* Kartu Status Utama Bersih & Minimalis */}
            <Panel
              className={cn(
                "border-l-4 p-5 sm:p-6",
                s.dikembalikan
                  ? "border-l-amber-500"
                  : s.done >= 4
                  ? "border-l-emerald-600"
                  : "border-l-slate-600"
              )}
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-4">
                  <div
                    className={cn(
                      "flex size-11 shrink-0 items-center justify-center rounded-lg border",
                      s.dikembalikan
                        ? "border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400"
                        : s.done >= 4
                        ? "border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400"
                        : "border-slate-200 dark:border-border bg-slate-50 dark:bg-muted/40 text-slate-600 dark:text-slate-300"
                    )}
                  >
                    {s.dikembalikan ? (
                      <TriangleAlert className="size-5" />
                    ) : s.done >= 4 ? (
                      <CheckCircle2 className="size-5" />
                    ) : (
                      <Clock className="size-5" />
                    )}
                  </div>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
                        <Calendar className="size-3.5" />
                        Periode: {periode || "Belum ada pengajuan"}
                      </span>
                      <Badge variant="outline" className={cn("text-[11px]", statusBadgeClass)}>
                        {s.dikembalikan ? "Perlu Perbaikan" : STAGE_LABEL[s.done] || "Draft"}
                      </Badge>
                    </div>
                    <h2 className="text-lg font-bold text-foreground">
                      {s.dikembalikan
                        ? "Pengajuan Memerlukan Perbaikan"
                        : STAGE_LABEL[s.done] || "Belum Diajukan"}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      {s.dikembalikan
                        ? "Verifikator mengembalikan pengajuan dengan catatan perbaikan yang perlu ditindaklanjuti."
                        : s.done === 4
                        ? "Pengajuan telah disetujui dan dokumen Amprah telah tersedia untuk diunduh."
                        : "Progres pengajuan sedang berjalan sesuai alur verifikasi institusi."}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap gap-2 sm:flex-col sm:items-end">
                  <Badge variant="outline" className="border-slate-200 dark:border-border bg-slate-50 dark:bg-muted/40 text-slate-700 dark:text-slate-200 text-[11px]">
                    Tahap {s.done} dari 4
                  </Badge>
                  <Badge variant="outline" className="border-slate-200 dark:border-border bg-slate-50 dark:bg-muted/40 text-slate-700 dark:text-slate-200 text-[11px]">
                    {jumlahPutaran} Putaran Evaluasi
                  </Badge>
                </div>
              </div>
            </Panel>

            {/* Filter & Summary Cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Panel className="flex flex-col justify-between p-5">
                <p className="text-[11px] font-medium text-muted-foreground">Periode Dipantau</p>
                {periodeList.length > 0 ? (
                  <Select value={periode} onValueChange={setPeriode}>
                    <SelectTrigger className="mt-2 w-full text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {periodeList.map((p) => (
                        <SelectItem key={p} value={p}>
                          {p}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <p className="mt-2 text-sm font-semibold text-muted-foreground">Belum ada pengajuan</p>
                )}
              </Panel>

              <Panel className="p-5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[11px] font-medium text-muted-foreground">Tahap Saat Ini</p>
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Clock className="size-4" />
                  </span>
                </div>
                <p className="mt-2 text-base font-bold text-foreground">
                  {s.dikembalikan ? "Perlu Perbaikan" : STAGE_LABEL[s.done] || "Draft"}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">Tahap {s.done} dari 4</p>
              </Panel>

              <Panel className="p-5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[11px] font-medium text-muted-foreground">Putaran Pengajuan</p>
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-muted text-slate-600 dark:text-slate-300">
                    <RotateCcw className="size-4" />
                  </span>
                </div>
                <p className="mt-2 text-base font-bold text-foreground">{jumlahPutaran} Putaran</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {latestHistory ? `Terakhir: ${latestHistory.diajukan}` : "Belum diajukan"}
                </p>
              </Panel>

              <Panel className="p-5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[11px] font-medium text-muted-foreground">Keputusan Terakhir</p>
                  <span
                    className={cn(
                      "flex size-8 shrink-0 items-center justify-center rounded-lg",
                      s.dikembalikan ? "bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400" : "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400"
                    )}
                  >
                    {s.dikembalikan ? <TriangleAlert className="size-4" /> : <FileCheck2 className="size-4" />}
                  </span>
                </div>
                <p className="mt-2 text-base font-bold text-foreground">
                  {latestHistory ? `${latestHistory.keputusan} · ${latestHistory.pelaku_peran ?? ""}` : "Menunggu Verifikator"}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {latestHistory
                    ? olehPelaku(latestHistory.oleh, latestHistory.waktu_keputusan) || latestHistory.tglKeputusan
                    : "Belum ada keputusan"}
                </p>
              </Panel>
            </div>

            {/* Timeline Progres */}
            <Panel className="p-0">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
                <div>
                  <h2 className="text-sm font-semibold">Alur Progres Pengajuan — {periode || "Periode Aktif"}</h2>
                  <p className="text-xs text-muted-foreground">
                    {s.dikembalikan
                      ? "Pengajuan dikembalikan Verifikator untuk perbaikan data."
                      : "Pelacakan progres dari penyusunan hingga pengesahan UPT Remunerasi."}
                  </p>
                </div>
                <Badge variant="outline" className={cn("text-xs", statusBadgeClass)}>
                  {s.dikembalikan ? "Dikembalikan" : STAGE_LABEL[s.done] || "Draft"}
                </Badge>
              </div>
              <div className="px-6 py-8">
                <Stepper
                  steps={["Draft", "Diajukan", "Diverifikasi", "Disetujui"]}
                  done={s.done}
                  notes={
                    s.dikembalikan
                      ? {
                          1: (
                            <span className="flex items-center gap-1 text-[10px] text-amber-700 dark:text-amber-300">
                              <TriangleAlert className="size-3" /> Perlu dikoreksi
                            </span>
                          ),
                        }
                      : undefined
                  }
                />
              </div>
              {s.dikembalikan && (
                <div className="m-4 mt-0 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/40 px-4 py-3">
                  <p className="flex items-center gap-2 text-xs text-amber-900 dark:text-amber-200">
                    <TriangleAlert className="size-4 shrink-0 text-amber-600 dark:text-amber-400" /> Perbaikan diperlukan berdasarkan
                    catatan Verifikator.
                  </p>
                  <Button asChild size="sm">
                    <Link to="/bendahara/perhitungan">Perbaiki Pengajuan</Link>
                  </Button>
                </div>
              )}
            </Panel>

            {/* Tabel Riwayat Putaran Pengajuan */}
            <Panel className="p-0">
              <div className="flex items-center justify-between border-b px-5 py-4">
                <div>
                  <h2 className="text-sm font-semibold">Riwayat Putaran Pengajuan</h2>
                  <p className="text-xs text-muted-foreground">Jejak audit keputusan Verifikator tersimpan permanen.</p>
                </div>
                <Calendar className="size-4 text-muted-foreground" />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[40rem] text-xs">
                  <thead className="bg-muted/50 text-left text-[11px] font-semibold text-muted-foreground">
                    <tr>
                      {["Putaran", "Tanggal Diajukan", "Keputusan Verifikator", "Tanggal Keputusan", "Catatan"].map((h) => (
                        <th key={h} className="px-5 py-3">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {s.riwayat.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-muted-foreground">
                          Belum ada riwayat pengajuan untuk periode ini.
                        </td>
                      </tr>
                    )}
                    {s.riwayat.map((r: any) => (
                      <tr key={r.ke} className="transition-colors hover:bg-muted/30">
                        <td className="px-5 py-3.5 font-semibold text-foreground">Pengajuan ke-{r.ke}</td>
                        <td className="px-5 py-3.5 text-muted-foreground">{r.diajukan}</td>
                        <td className="px-5 py-3.5">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[11px] font-medium",
                              r.keputusan === "Disetujui"
                                ? "border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300"
                                : "border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200"
                            )}
                          >
                            {r.keputusan === "Disetujui" && <CheckCircle2 className="mr-1 size-3" />}
                            {r.keputusan}
                            {r.pelaku_peran ? ` · ${r.pelaku_peran}` : ""}
                          </Badge>
                          {r.oleh && <p className="mt-1 text-[10px] text-muted-foreground">oleh {r.oleh}</p>}
                        </td>
                        <td className="px-5 py-3.5 text-muted-foreground">{r.tglKeputusan}</td>
                        <td className="px-5 py-3.5">
                          {r.keputusan === "Dikembalikan" ? (
                            <button
                              type="button"
                              className={aksiLunak("primary")}
                              onClick={() => setCatatan(r.catatan)}
                            >
                              Lihat Catatan Pengembalian
                            </button>
                          ) : (
                            <span className="text-muted-foreground">{r.catatan}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          </div>

          <Dialog open={!!catatan} onOpenChange={(o) => !o && setCatatan(null)}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Catatan Pengembalian Verifikator</DialogTitle>
                <DialogDescription>Catatan evaluasi pengajuan yang harus diperbaiki.</DialogDescription>
              </DialogHeader>
              <div className="rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/40 p-4 text-xs leading-relaxed text-amber-950 dark:text-amber-100">
                {catatan}
              </div>
              <DialogFooter>
                <Button onClick={() => setCatatan(null)}>Tutup</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      )}
    </>
  )
}
