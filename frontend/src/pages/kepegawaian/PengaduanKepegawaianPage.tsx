import { useEffect, useMemo, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { CheckCircle2, Inbox, Search, type LucideIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Avatar, TabBar } from "@/components/kepegawaian/ui"
import { HasilPengaduanBadge, PageHeading, Panel } from "@/components/pegawai/shared"
import { warnaAduan } from "@/components/kepegawaian/warna"
import { type AduanKep, type StatusAduan } from "@/types/kepegawaian"
import { kepegawaianService } from "@/services/kepegawaianService"
import { cn } from "@/lib/utils"
import { aksiLunak } from "@/lib/aksi"

type Tab = "perlu" | "selesai" | "semua"
const cocok: Record<Tab, (s: StatusAduan) => boolean> = { perlu: (s) => s === "Diajukan", selesai: (s) => s === "Selesai", semua: () => true }

export default function PengaduanKepegawaianPage() {
  const [pengaduan, setPengaduan] = useState<AduanKep[]>([])
  const [loading, setLoading] = useState(true)
  const [searchParams] = useSearchParams()
  const tabAwal = searchParams.get("tab")
  const [tab, setTab] = useState<Tab>(tabAwal === "selesai" || tabAwal === "semua" ? tabAwal : "perlu")
  const [q, setQ] = useState("")

  useEffect(() => {
    setLoading(true)
    kepegawaianService
      .getPengaduanList()
      .then((res) => {
        setPengaduan(Array.isArray(res?.data) ? res.data : [])
      })
      .catch(() => setPengaduan([]))
      .finally(() => setLoading(false))
  }, [])
  const n = (t: Tab) => pengaduan.filter((a) => cocok[t](a.status)).length
  const rows = useMemo(() => pengaduan.filter((a) => cocok[tab](a.status)).filter((a) => (a.id + a.nama + a.isi).toLowerCase().includes(q.toLowerCase())), [pengaduan, tab, q])
  const kartu: [Tab, string, LucideIcon, string][] = [["perlu", "Perlu ditanggapi", Inbox, "bg-sky-100 dark:bg-sky-900/40 text-sky-700 dark:text-sky-300"], ["selesai", "Selesai", CheckCircle2, "bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300"]]

  return (
    <>
      <PageHeading title="Pengaduan Absensi Pegawai" desc="Tindak lanjuti pengaduan ketidaksesuaian presensi pegawai sebelum rekap disahkan (ACC) oleh Penanggung Jawab Unit." />
      <div className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-2">
          {kartu.map(([k, l, Icon, w]) => (
            <button key={k} onClick={() => setTab(k)} className={cn("flex items-center gap-3 rounded-xl border bg-card p-4 text-left", tab === k && "border-primary ring-1 ring-primary")}>
              <span className={cn("flex size-10 items-center justify-center rounded-lg", w)}><Icon className="size-5" /></span>
              <span><span className="block text-2xl font-bold leading-none">{n(k)}</span><span className="text-xs text-muted-foreground">{l}</span></span>
            </button>
          ))}
        </div>
        <TabBar<Tab> aktif={tab} onChange={setTab} tabs={[["perlu", `Perlu ditanggapi (${n("perlu")})`], ["selesai", `Selesai (${n("selesai")})`], ["semua", `Semua (${n("semua")})`]]} />
        <Panel className="space-y-4 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-60 max-w-sm flex-1"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" placeholder="Cari nomor, pegawai, atau isi pengaduan" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          </div>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[52rem] text-xs">
              <thead className="bg-muted/50 text-left text-[11px] text-muted-foreground"><tr>{["No", "Pegawai", "Periode", "Tanggal masuk", "Status", "Aksi"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
              <tbody>
                {loading && <tr><td colSpan={6} className="py-10 text-center text-muted-foreground">Memuat data pengaduan...</td></tr>}
                {!loading && rows.length === 0 && <tr><td colSpan={6} className="py-10 text-center text-muted-foreground">Tidak ada pengaduan pada tampilan ini.</td></tr>}
                {rows.map((a) => (
                  <tr key={a.id} className="border-t odd:bg-muted/20">
                    <td className="px-4 py-3 font-semibold">{a.id}</td>
                    <td className="px-4 py-3"><div className="flex items-center gap-2.5"><Avatar nama={a.nama} /><div><p className="font-semibold">{a.nama}</p><p className="text-[10px] text-muted-foreground">{a.nip}</p></div></div></td>
                    <td className="px-4 py-3">{a.periode}</td><td className="px-4 py-3">{a.masuk}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline" className={warnaAduan[a.status]}>{a.status}</Badge>
                        <HasilPengaduanBadge status={a.status} koreksiDiterapkan={a.koreksi_diterapkan} adaTanggal={!!a.tanggal_absensi} />
                      </div>
                    </td>
                    <td className="px-4 py-3 font-semibold text-primary"><Link to={`/kepegawaian/pengaduan/${a.id}`} className={aksiLunak("primary")}>{a.status === "Diajukan" ? "Tanggapi" : "Lihat"}</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-muted-foreground">Menampilkan {rows.length} dari {n("semua")} data</p>
        </Panel>
      </div>
    </>
  )
}
