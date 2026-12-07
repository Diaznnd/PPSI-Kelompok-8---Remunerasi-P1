import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { Bell, CheckCheck, Clock, FileText, MessageSquare } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { pegawaiService } from "@/services/pegawaiService"
import { rupiah } from "@/lib/format"
import { cn } from "@/lib/utils"

type PegawaiNotif = {
  id: string
  judul: string
  pesan: string
  waktu: string
  link: string
  kategori: "slip" | "pengaduan"
  dibaca: boolean
  sortTime: number
}

const STORAGE_KEY = "siremun_pegawai_notif_read"

function getReadIds(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? new Set(JSON.parse(raw)) : new Set()
  } catch {
    return new Set()
  }
}

function saveReadIds(ids: Set<string>) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...ids]))
  } catch {
    // ignore storage errors
  }
}

function parseTimestamp(dateStr?: string | null): number {
  if (!dateStr) return 0
  const parsed = Date.parse(dateStr)
  return Number.isNaN(parsed) ? 0 : parsed
}

function formatWaktu(dateStr?: string | null, fallback = "Terbaru"): string {
  if (!dateStr) return fallback
  const ts = Date.parse(dateStr)
  if (Number.isNaN(ts)) return dateStr
  return new Date(ts).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
}

export function PegawaiNotificationBell() {
  const navigate = useNavigate()
  const [notifikasi, setNotifikasi] = useState<PegawaiNotif[]>([])

  useEffect(() => {
    let active = true

    const loadNotifications = async () => {
      const readIds = getReadIds()
      const items: PegawaiNotif[] = []

      try {
        const [slipsRes, pengaduanRes] = await Promise.allSettled([
          pegawaiService.getSlips(),
          pegawaiService.getPengaduanList(),
        ])

        const slips = slipsRes.status === "fulfilled" && Array.isArray(slipsRes.value) ? slipsRes.value : []
        const pengaduanList =
          pengaduanRes.status === "fulfilled" && Array.isArray(pengaduanRes.value) ? pengaduanRes.value : []

        for (const s of slips) {
          const id = `slip-${s.IDSlip}-${s.StatusSlip || "terbit"}`
          const tanggalRaw = s.TanggalTerbit || s.created_at || s.updated_at || null
          items.push({
            id,
            judul: `Slip P1 ${s.Periode} (${s.StatusSlip || "Terbit"})`,
            pesan: `Bruto P1 sebesar ${rupiah(Number(s.JumlahBruto || 0))} telah tercatat (${s.NomorSlip || "-"}).`,
            waktu: formatWaktu(tanggalRaw, s.Periode || "Terbaru"),
            link: `/pegawai/slip/${s.IDSlip}`,
            kategori: "slip",
            dibaca: readIds.has(id),
            sortTime: parseTimestamp(tanggalRaw) || Number(s.IDSlip || 0),
          })
        }

        for (const p of pengaduanList) {
          const status = p.StatusPengaduan || "Diajukan"
          const id = `pengaduan-${p.IDPengaduan}-${status}`
          const tanggalRaw = p.updated_at || p.TanggalPengaduan || null
          items.push({
            id,
            judul: `Pengaduan ${p.NomorPengaduan || ""}: ${status}`.trim(),
            pesan: p.Judul || p.Kategori || "Pembaruan status pengaduan remunerasi P1 Anda.",
            waktu: formatWaktu(tanggalRaw, p.Periode || "Terbaru"),
            link: `/pegawai/pengaduan/${p.IDPengaduan}`,
            kategori: "pengaduan",
            dibaca: readIds.has(id),
            sortTime: parseTimestamp(tanggalRaw) || Number(p.IDPengaduan || 0),
          })
        }
      } catch {
        // Biarkan kosong jika gagal memuat
      }

      if (!active) return
      items.sort((a, b) => b.sortTime - a.sortTime)
      setNotifikasi(items)
    }

    loadNotifications()
    return () => {
      active = false
    }
  }, [])

  const unreadCount = notifikasi.filter((n) => !n.dibaca).length

  const markAsRead = (id: string) => {
    const readIds = getReadIds()
    readIds.add(id)
    saveReadIds(readIds)
    setNotifikasi((prev) => prev.map((n) => (n.id === id ? { ...n, dibaca: true } : n)))
  }

  const markAllAsRead = () => {
    const readIds = getReadIds()
    notifikasi.forEach((n) => readIds.add(n.id))
    saveReadIds(readIds)
    setNotifikasi((prev) => prev.map((n) => ({ ...n, dibaca: true })))
  }

  const handleClick = (notif: PegawaiNotif) => {
    markAsRead(notif.id)
    navigate(notif.link)
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Notifikasi Pegawai"
          className="relative text-muted-foreground hover:text-foreground"
        >
          <Bell className="size-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-slate-800 px-1 text-[10px] font-bold text-white dark:bg-slate-200 dark:text-slate-900">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 sm:w-96">
        <div className="flex items-center justify-between px-3 py-2">
          <DropdownMenuLabel className="p-0 text-xs font-semibold">
            Notifikasi Pegawai ({unreadCount} belum dibaca)
          </DropdownMenuLabel>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={markAllAsRead}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-700 hover:underline dark:text-slate-300"
            >
              <CheckCheck className="size-3" /> Tandai semua dibaca
            </button>
          )}
        </div>
        <DropdownMenuSeparator />

        {notifikasi.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs text-muted-foreground">
            Belum ada notifikasi slip atau pengaduan untuk Anda.
          </div>
        ) : (
          <div className="max-h-80 overflow-y-auto">
            {notifikasi.map((n) => (
              <DropdownMenuItem
                key={n.id}
                onClick={() => handleClick(n)}
                className={cn(
                  "flex cursor-pointer items-start gap-2.5 px-3 py-2.5 focus:bg-muted/60",
                  !n.dibaca && "bg-slate-50/90 dark:bg-slate-900/50"
                )}
              >
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md border bg-card text-slate-600 dark:text-slate-300">
                  {n.kategori === "slip" ? (
                    <FileText className="size-3.5" />
                  ) : (
                    <MessageSquare className="size-3.5" />
                  )}
                </span>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className={cn("truncate text-xs", !n.dibaca ? "font-semibold text-foreground" : "font-medium")}>
                      {n.judul}
                    </p>
                    {!n.dibaca && <span className="size-2 shrink-0 rounded-full bg-slate-800 dark:bg-slate-200" />}
                  </div>
                  <p className="line-clamp-2 text-[11px] leading-snug text-muted-foreground">{n.pesan}</p>
                  <p className="inline-flex items-center gap-1 text-[10px] text-muted-foreground/80">
                    <Clock className="size-2.5" /> {n.waktu}
                  </p>
                </div>
              </DropdownMenuItem>
            ))}
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
