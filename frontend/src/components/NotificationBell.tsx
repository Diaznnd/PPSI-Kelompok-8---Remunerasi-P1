import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { Bell, CheckCheck, ChevronRight } from "lucide-react"
import { api, HEADER_LATAR } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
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

export function NotificationBell({ notifikasiUrl }: { notifikasiUrl: string }) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<NotifItem[]>([])
  const [unread, setUnread] = useState(0)

  const fetchNotif = async () => {
    try {
      const res = await api.get("/notifikasi", { headers: HEADER_LATAR })
      const data = Array.isArray(res.data?.data) ? res.data.data : []
      setItems(data)
      setUnread(Number(res.data?.belum_dibaca ?? data.filter((n: NotifItem) => !n.dibaca).length))
    } catch {
      // Abaikan jika gagal memuat diam-diam di header
    }
  }

  useEffect(() => {
    fetchNotif()
    const timer = window.setInterval(fetchNotif, 45000)
    return () => window.clearInterval(timer)
  }, [])

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen)
    if (nextOpen) {
      fetchNotif()
    }
  }

  const handleMarkRead = async (item: NotifItem) => {
    if (!item.dibaca) {
      setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, dibaca: true } : x)))
      setUnread((prev) => Math.max(0, prev - 1))
      try {
        await api.patch(`/notifikasi/${item.id}/baca`)
      } catch {
        // ignore
      }
    }
    setOpen(false)
    navigate(notifikasiUrl)
  }

  const handleMarkAllRead = async () => {
    setItems((prev) => prev.map((x) => ({ ...x, dibaca: true })))
    setUnread(0)
    try {
      await api.patch("/notifikasi/baca-semua")
    } catch {
      // ignore
    }
  }

  return (
    <DropdownMenu open={open} onOpenChange={handleOpenChange}>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="icon" className="relative" aria-label="Notifikasi">
          <Bell className="size-4" />
          {unread > 0 && (
            <span className="absolute -top-1 -right-1 flex min-w-4 h-4 items-center justify-center rounded-full bg-emerald-600 px-1 text-[10px] font-semibold text-white">
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 sm:w-96 p-0">
        <div className="flex items-center justify-between px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <DropdownMenuLabel className="p-0 text-xs font-semibold">Notifikasi</DropdownMenuLabel>
            {unread > 0 && (
              <Badge variant="secondary" className="h-4 px-1.5 text-[10px] font-medium">
                {unread} baru
              </Badge>
            )}
          </div>
          {unread > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 hover:text-emerald-800 dark:hover:text-emerald-200"
            >
              <CheckCheck className="size-3.5" /> Tandai dibaca
            </button>
          )}
        </div>
        <DropdownMenuSeparator className="my-0" />
        <div className="max-h-80 overflow-y-auto divide-y divide-border/60">
          {items.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-muted-foreground">
              Belum ada notifikasi saat ini.
            </div>
          ) : (
            items.slice(0, 6).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleMarkRead(item)}
                className={cn(
                  "flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-muted/60",
                  !item.dibaca && "bg-emerald-50/40 dark:bg-emerald-950/40"
                )}
              >
                <span
                  className={cn(
                    "mt-1.5 size-2 shrink-0 rounded-full",
                    item.dibaca ? "bg-transparent" : "bg-emerald-600"
                  )}
                />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className={cn("truncate text-xs", item.dibaca ? "font-medium text-foreground" : "font-semibold text-foreground")}>
                      {item.judul}
                    </p>
                    <span className="shrink-0 text-[10px] text-muted-foreground">{item.waktu_relatif}</span>
                  </div>
                  <p className="line-clamp-2 text-[11px] text-muted-foreground leading-relaxed">{item.pesan}</p>
                </div>
              </button>
            ))
          )}
        </div>
        <DropdownMenuSeparator className="my-0" />
        <button
          type="button"
          onClick={() => {
            setOpen(false)
            navigate(notifikasiUrl)
          }}
          className="flex w-full items-center justify-center gap-1.5 py-2.5 text-xs font-medium text-primary hover:bg-muted/50"
        >
          <span>Lihat semua notifikasi</span>
          <ChevronRight className="size-3.5" />
        </button>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
