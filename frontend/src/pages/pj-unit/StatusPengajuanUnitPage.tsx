import { useEffect, useState } from "react"
import { Calendar, CheckCircle2, Clock, FileCheck2, Loader2, RotateCcw, TriangleAlert } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { PageHeading, Panel } from "@/components/pegawai/shared"
import { Stepper } from "@/components/bendahara/Stepper"
import type { RiwayatUnit } from "@/types/pjunit"
import { pjUnitService } from "@/services/pjUnitService"
import { getPeriodeSekarang } from "@/lib/periode"
import { cn } from "@/lib/utils"

const warna = (s: string) => {
  if (s === "Disetujui") return "border-emerald-200 dark:border-emerald-800/60 bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200"
  if (s === "Dikembalikan") return "border-red-200 dark:border-red-800/60 bg-red-100 dark:bg-red-900/40 text-red-800 dark:text-red-200"
  if (s === "Diajukan") return "border-blue-200 dark:border-blue-800/60 bg-blue-100 dark:bg-blue-900/40 text-blue-800 dark:text-blue-200"
  return "border-purple-200 dark:border-purple-800/60 bg-purple-100 dark:bg-purple-900/40 text-purple-800 dark:text-purple-200"
}

export default function StatusPengajuanUnitPage() {
  const [loading, setLoading] = useState(true)
  const [riwayatList, setRiwayatList] = useState<RiwayatUnit[]>([])
  const [periode, setPeriode] = useState(getPeriodeSekarang().label)
  const [info, setInfo] = useState<RiwayatUnit | null>(null)

  useEffect(() => {
    setLoading(true)
    pjUnitService
      .getStatusPengajuan()
      .then((res) => {
        if (res?.data?.length) {
          setRiwayatList(res.data)
          setPeriode(res.data[0].periode)
        } else {
          setRiwayatList([])
        }
      })
      .catch(() => setRiwayatList([]))
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <Panel className="flex flex-col items-center justify-center gap-2.5 py-16 text-muted-foreground">
        <Loader2 className="size-6 animate-spin text-primary" />
        <p className="text-xs font-medium">Memuat status pengajuan P1 unit...</p>
      </Panel>
    )
  }

  if (riwayatList.length === 0) {
    return (
      <>
        <PageHeading
          title="Status & Timeline Pengajuan P1 Unit"
          desc="Pantau progres verifikasi dan penerbitan Amprah P1 Bruto unit Anda."
        />
        <Panel className="flex flex-col items-center justify-center gap-2 py-14 text-center">
          <FileCheck2 className="size-8 text-muted-foreground/50" />
          <p className="text-sm font-semibold text-foreground">Belum ada pengajuan P1</p>
          <p className="max-w-md text-xs text-muted-foreground">
            Bendahara unit kerja Anda belum membuat atau mengajukan perhitungan P1 ke Verifikator.
          </p>
        </Panel>
      </>
    )
  }

  const r = riwayatList.find((x) => x.periode === periode) ?? riwayatList[0]

  const doneStep = (r as any).done_step || (r.status === "Disetujui" || r.status === "Amprah Bruto Terbit" ? 4 : r.status === "Diverifikasi" ? 3 : r.status === "Diajukan" || r.status === "Dikembalikan" ? 2 : 1)

  return (
    <>
      <PageHeading
        title="Status & Timeline Pengajuan P1 Unit"
        desc="Pantau progres verifikasi dan penerbitan Amprah P1 unit Anda."
      />
      <div className="space-y-6 pb-10">
        {/* Ringkasan Status Pengajuan */}
        <Panel className="p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <Calendar className="size-3.5" />
                Periode: {periode || "Belum ada pengajuan"}
              </div>
              <h2 className="mt-1.5 text-xl font-bold tracking-tight text-foreground">
                {r.status === "Dikembalikan" ? "Pengajuan Memerlukan Perbaikan" : r.status}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {r.status === "Dikembalikan"
                  ? "Verifikator telah mengembalikan pengajuan dengan catatan perbaikan"
                  : r.status === "Disetujui" || r.status === "Amprah Bruto Terbit"
                  ? "Pengajuan telah disahkan dan Amprah Bruto serta slip P1 sudah terbit ke pegawai"
                  : "Progres pengajuan sedang berjalan sesuai alur verifikasi"}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="border-slate-200 dark:border-border bg-muted/50 text-foreground">
                  Tahap {doneStep} dari 4
                </Badge>
                {r.kembali > 0 && (
                  <Badge variant="outline" className="border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200">
                    {r.kembali} Kali Dikembalikan
                  </Badge>
                )}
                {r.diajukan && r.diajukan !== "-" && (
                  <Badge variant="outline" className="border-slate-200 dark:border-border bg-muted/50 text-muted-foreground">
                    Diajukan: {r.diajukan}
                  </Badge>
                )}
              </div>
            </div>
            <div className="hidden sm:flex">
              {r.status === "Dikembalikan" ? (
                <div className="flex size-14 items-center justify-center rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300">
                  <TriangleAlert className="size-7" />
                </div>
              ) : r.status === "Disetujui" || r.status === "Amprah Bruto Terbit" ? (
                <div className="flex size-14 items-center justify-center rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="size-7" />
                </div>
              ) : (
                <div className="flex size-14 items-center justify-center rounded-xl border border-slate-200 dark:border-border bg-slate-50 dark:bg-muted/40 text-slate-600 dark:text-slate-300">
                  <Clock className="size-7" />
                </div>
              )}
            </div>
          </div>
        </Panel>

        {/* KPI Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Panel className="flex flex-col justify-between">
            <p className="text-xs font-medium text-muted-foreground">Periode Dipantau</p>
            {riwayatList.length > 0 ? (
              <Select value={periode} onValueChange={setPeriode}>
                <SelectTrigger className="mt-2 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {riwayatList.map((x) => (
                    <SelectItem key={x.periode} value={x.periode}>
                      {x.periode}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <p className="mt-2 text-sm font-semibold text-muted-foreground">Belum ada pengajuan</p>
            )}
          </Panel>

          <Panel className="border-l-4 border-l-primary">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Status Terkini</span>
              <Clock className="size-4 text-primary" />
            </div>
            <p className="mt-2 text-base font-bold">{r.status_pelaku || r.status}</p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">{r.terkini || `Tahap ${doneStep} dari 4`}</p>
          </Panel>

          <Panel className="border-l-4 border-l-sky-500">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Tanggal Pengajuan</span>
              <Calendar className="size-4 text-sky-600 dark:text-sky-400" />
            </div>
            <p className="mt-2 text-base font-bold">{r.diajukan || "-"}</p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">Keputusan: {r.keputusan || "-"}</p>
          </Panel>

          <Panel className="border-l-4 border-l-amber-500">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Frekuensi Pengembalian</span>
              {r.kembali > 0 ? (
                <TriangleAlert className="size-4 text-amber-600 dark:text-amber-400" />
              ) : (
                <RotateCcw className="size-4 text-emerald-600 dark:text-emerald-400" />
              )}
            </div>
            <p className="mt-2 text-base font-bold">{r.kembali === 0 ? "0 Kali" : `${r.kembali} Kali`}</p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {r.kembali === 0 ? "Belum ada catatan revisi" : "Klik baris tabel untuk detail"}
            </p>
          </Panel>
        </div>

        <Panel className="p-0">
          <div className="flex items-start justify-between gap-3 border-b p-5">
            <div>
              <h2 className="font-semibold">Progres Pengajuan {r.periode}</h2>
              <p className="text-xs text-muted-foreground">Status terkini: {r.terkini}</p>
            </div>
            <Badge variant="outline" className={warna(r.status)}>
              {r.status === "Disetujui" && <CheckCircle2 className="mr-1 size-3" />}
              {r.status_pelaku || r.status}
            </Badge>
          </div>
          <div className="px-6 py-8">
            <Stepper steps={["Draft", "Diajukan", "Diverifikasi", "Amprah Bruto Terbit"]} done={doneStep} />
          </div>
        </Panel>

        <Panel className="p-0">
          <div className="flex items-center justify-between border-b p-5">
            <div>
              <h2 className="font-semibold">Riwayat Pengajuan Unit</h2>
              <p className="text-xs text-muted-foreground">Klik baris untuk melihat informasi pengembalian.</p>
            </div>
            <FileCheck2 className="size-4 text-muted-foreground" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-xs">
              <thead className="bg-muted/50 text-left text-[11px] text-muted-foreground">
                <tr>
                  {["Periode", "Status", "Tanggal Diajukan", "Keputusan Verifikator", "Jumlah Pengembalian"].map((h) => (
                    <th key={h} className="px-5 py-3 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {riwayatList.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-muted-foreground">
                      Belum ada pengajuan P1 yang tercatat untuk unit kerja Anda.
                    </td>
                  </tr>
                )}
                {riwayatList.map((x) => (
                  <tr
                    key={x.periode}
                    onClick={() => setInfo(x)}
                    className={cn(
                      "cursor-pointer border-t odd:bg-muted/20 hover:bg-primary/5",
                      x.periode === periode && "bg-primary/5"
                    )}
                  >
                    <td className="px-5 py-4 font-bold">{x.periode}</td>
                    <td className="px-5 py-4">
                      <Badge variant="outline" className={warna(x.status)}>
                        {x.status_pelaku || x.status}
                      </Badge>
                    </td>
                    <td className="px-5 py-4">{x.diajukan}</td>
                    <td className="px-5 py-4">{x.keputusan}</td>
                    <td className="px-5 py-4">{x.kembali === 0 ? "0" : `${x.kembali} kali`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      <Dialog open={!!info} onOpenChange={(o) => !o && setInfo(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Informasi Pengembalian — {info?.periode}</DialogTitle>
            <DialogDescription>
              {info && (info.kembali === 0 ? "Tidak ada pengembalian pada periode ini." : info.catatan)}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setInfo(null)}>
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
