import { useEffect, useMemo, useState } from "react"
import { useLocation } from "react-router-dom"
import { Bell, Check, CheckCheck, Search, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { api, EVENT_NOTIFIKASI_BARU } from "@/lib/api"
import { PageHeading, Panel } from "@/components/pegawai/shared"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"

type NotifItem = {
  id: number
  kategori: string
  judul: string
  pesan: string
  dibaca: boolean
  waktu: string
  waktu_relatif: string
}

const KATEGORI_OPSI = [
  "Semua",
  "Presensi",
  "Pengajuan P1",
  "Pengaduan",
  "Usulan Jabatan",
  "Amprah & Slip",
  "Sistem",
]

function deteksiKonteksPeran(pathname: string): { peran?: string; label: string } {
  if (pathname.startsWith("/bendahara")) return { peran: "bendahara", label: "Notifikasi Bendahara" }
  if (pathname.startsWith("/kepegawaian")) return { peran: "kepegawaian", label: "Notifikasi Kepegawaian" }
  if (pathname.startsWith("/pj-unit")) return { peran: "penanggung_jawab", label: "Notifikasi PJ Unit" }
  if (pathname.startsWith("/verifikator")) return { peran: "verifikator", label: "Notifikasi Verifikator" }
  if (pathname.startsWith("/upt-remunerasi")) return { peran: "upt_remunerasi", label: "Notifikasi UPT" }
  if (pathname.startsWith("/pegawai")) return { peran: "pegawai", label: "Notifikasi Pegawai" }
  return { label: "Notifikasi" }
}

export default function NotifikasiPage() {
  const { pathname } = useLocation()
  const { peran, label } = deteksiKonteksPeran(pathname)
  const [items, setItems] = useState<NotifItem[]>([])
  const [filterStatus, setFilterStatus] = useState<"semua" | "belum_dibaca">("semua")
  const [kategori, setKategori] = useState("Semua")
  const [q, setQ] = useState("")
  const [loaded, setLoaded] = useState(false)

  const fetchList = async () => {
    try {
      const res = await api.get("/notifikasi", {
        params: peran ? { peran } : undefined,
      })
      const data = Array.isArray(res.data?.data) ? res.data.data : []
      setItems(data)
    } catch {
      toast.error("Gagal memuat notifikasi.")
    } finally {
      setLoaded(true)
    }
  }

  useEffect(() => {
    fetchList()
    // Daftar ikut diperbarui begitu lonceng mendeteksi notifikasi baru.
    window.addEventListener(EVENT_NOTIFIKASI_BARU, fetchList)
    return () => window.removeEventListener(EVENT_NOTIFIKASI_BARU, fetchList)
  }, [peran])

  const unreadCount = useMemo(() => items.filter((i) => !i.dibaca).length, [items])

  const filtered = useMemo(() => {
    return items
      .filter((i) => (filterStatus === "belum_dibaca" ? !i.dibaca : true))
      .filter((i) => (kategori === "Semua" ? true : i.kategori === kategori))
      .filter((i) => {
        if (!q.trim()) return true
        const needle = q.toLowerCase()
        return i.judul.toLowerCase().includes(needle) || i.pesan.toLowerCase().includes(needle)
      })
  }, [items, filterStatus, kategori, q])

  const handleMarkRead = async (id: number) => {
    setItems((prev) => prev.map((x) => (x.id === id ? { ...x, dibaca: true } : x)))
    try {
      await api.patch(`/notifikasi/${id}/baca`)
    } catch {
      toast.error("Gagal menandai notifikasi.")
    }
  }

  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return
    setItems((prev) => prev.map((x) => ({ ...x, dibaca: true })))
    try {
      await api.patch("/notifikasi/baca-semua", null, {
        params: peran ? { peran } : undefined,
      })
      toast.success("Semua notifikasi ditandai sudah dibaca.")
    } catch {
      toast.error("Gagal memperbarui notifikasi.")
    }
  }

  const handleDelete = async (id: number) => {
    const prev = items
    setItems((cur) => cur.filter((x) => x.id !== id))
    try {
      await api.delete(`/notifikasi/${id}`)
      toast.success("Notifikasi dihapus.")
    } catch {
      setItems(prev)
      toast.error("Gagal menghapus notifikasi.")
    }
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title={label}
        desc="Pusat pemberitahuan pembaruan status presensi, pengajuan P1, pengaduan, usulan jabatan, dan penerbitan slip."
        action={
          <Button variant="outline" size="sm" disabled={unreadCount === 0} onClick={handleMarkAllRead} className="gap-1.5">
            <CheckCheck className="size-4" />
            Tandai Semua Dibaca
          </Button>
        }
      />

      <Panel className="space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setFilterStatus("semua")}
              className={cn(
                "rounded-md px-3 py-1.5 font-medium transition-colors",
                filterStatus === "semua" ? "bg-card text-foreground shadow-2xs" : "text-muted-foreground hover:text-foreground"
              )}
            >
              Semua ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterStatus("belum_dibaca")}
              className={cn(
                "rounded-md px-3 py-1.5 font-medium transition-colors",
                filterStatus === "belum_dibaca" ? "bg-card text-foreground shadow-2xs" : "text-muted-foreground hover:text-foreground"
              )}
            >
              Belum Dibaca ({unreadCount})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 flex-1 justify-end min-w-60">
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Cari notifikasi..."
                className="h-9 pl-8 text-xs"
              />
            </div>
            <Select value={kategori} onValueChange={setKategori}>
              <SelectTrigger className="h-9 w-40 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {KATEGORI_OPSI.map((k) => (
                  <SelectItem key={k} value={k}>
                    {k === "Semua" ? "Semua Kategori" : k}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="divide-y divide-border rounded-lg border border-border bg-card">
          {loaded && filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <div className="mb-3 flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <Bell className="size-5" />
              </div>
              <p className="text-sm font-medium text-foreground">Tidak ada notifikasi</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {filterStatus === "belum_dibaca"
                  ? "Semua notifikasi Anda sudah dibaca."
                  : "Pemberitahuan baru akan muncul di sini saat ada pembaruan tugas atau status."}
              </p>
            </div>
          ) : (
            filtered.map((item) => (
              <div
                key={item.id}
                className={cn(
                  "flex items-start justify-between gap-4 px-4 py-3.5 transition-colors",
                  !item.dibaca ? "bg-emerald-50/25 dark:bg-emerald-950/40" : "hover:bg-muted/30"
                )}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span
                    className={cn(
                      "mt-2 size-2 shrink-0 rounded-full",
                      item.dibaca ? "bg-transparent" : "bg-emerald-600"
                    )}
                    title={item.dibaca ? "Sudah dibaca" : "Belum dibaca"}
                  />
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className={cn("text-sm", item.dibaca ? "font-medium text-foreground" : "font-semibold text-foreground")}>
                        {item.judul}
                      </p>
                      <Badge variant="outline" className="border-slate-200 dark:border-border bg-slate-100 dark:bg-muted text-slate-700 dark:text-slate-200 text-[10px] font-normal">
                        {item.kategori}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">{item.pesan}</p>
                    <p className="text-[11px] text-muted-foreground/80">
                      {item.waktu_relatif} · {item.waktu}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {!item.dibaca && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleMarkRead(item.id)}
                      className="h-8 gap-1 text-xs text-emerald-700 dark:text-emerald-300 hover:text-emerald-800 dark:hover:text-emerald-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                    >
                      <Check className="size-3.5" />
                      <span className="hidden sm:inline">Tandai dibaca</span>
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => handleDelete(item.id)}
                    aria-label="Hapus notifikasi"
                    className="size-8 text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </Panel>
    </div>
  )
}
