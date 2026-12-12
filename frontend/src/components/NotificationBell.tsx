import { useCallback, useEffect, useRef, useState } from "react"
import { useNavigate } from "react-router-dom"
import { Bell, BellRing, CheckCheck, ChevronRight } from "lucide-react"
import { toast } from "sonner"
import { api, EVENT_NOTIFIKASI_BARU, EVENT_SEGARKAN_NOTIFIKASI, HEADER_LATAR } from "@/lib/api"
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
import {
  aktifkanPush,
  nonaktifkanPush,
  siapkanPush,
  tawaranPushDitutup,
  tutupTawaranPush,
  ujiPush,
  type StatusPush,
} from "@/lib/webPush"

const KUNCI_TAWARAN_SESI = "siremun:tawaran-push-tampil"

const KETERANGAN_PUSH: Partial<Record<StatusPush, string>> = {
  aktif: "Aktif di perangkat ini",
  nonaktif: "Belum diizinkan di perangkat ini",
  ditolak: "Diblokir browser. Izinkan lewat ikon gembok di bilah alamat.",
  "tidak-didukung": "Browser tidak mendukung. Di iPhone/iPad, tambahkan ke Layar Utama dulu.",
}

type NotifItem = {
  id: number
  kategori: string
  judul: string
  pesan: string
  dibaca: boolean
  waktu: string
  waktu_relatif: string
}

function deteksiKonteksPeran(url: string): { peran?: string; label: string } {
  if (url.startsWith("/bendahara")) return { peran: "bendahara", label: "Notifikasi Bendahara" }
  if (url.startsWith("/kepegawaian")) return { peran: "kepegawaian", label: "Notifikasi Kepegawaian" }
  if (url.startsWith("/pj-unit")) return { peran: "penanggung_jawab", label: "Notifikasi PJ Unit" }
  if (url.startsWith("/verifikator")) return { peran: "verifikator", label: "Notifikasi Verifikator" }
  if (url.startsWith("/upt-remunerasi")) return { peran: "upt_remunerasi", label: "Notifikasi UPT" }
  if (url.startsWith("/pegawai")) return { peran: "pegawai", label: "Notifikasi Pegawai" }
  return { label: "Notifikasi" }
}

export function NotificationBell({ notifikasiUrl }: { notifikasiUrl: string }) {
  const navigate = useNavigate()
  const { peran, label } = deteksiKonteksPeran(notifikasiUrl)
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<NotifItem[]>([])
  const [unread, setUnread] = useState(0)

  /** id notifikasi terbaru yang sudah diketahui; null = belum dimuat (muatan pertama tanpa toast). */
  const terbaruRef = useRef<number | null>(null)
  const [statusPush, setStatusPush] = useState<StatusPush>("memuat")
  const [prosesPush, setProsesPush] = useState(false)

  const aktifkanPerangkat = useCallback(async () => {
    setProsesPush(true)
    try {
      const hasil = await aktifkanPush()
      setStatusPush(hasil)
      if (hasil === "aktif") toast.success("Notifikasi perangkat diaktifkan.")
      else if (hasil === "ditolak") toast.error("Izin notifikasi diblokir di browser ini.")
    } catch {
      toast.error("Gagal mengaktifkan notifikasi perangkat.")
    } finally {
      setProsesPush(false)
    }
  }, [])

  const matikanPerangkat = async () => {
    setProsesPush(true)
    try {
      setStatusPush(await nonaktifkanPush())
      toast.success("Notifikasi perangkat dimatikan.")
    } finally {
      setProsesPush(false)
    }
  }

  const ujiPerangkat = async () => {
    setProsesPush(true)
    try {
      const terkirim = await ujiPush()
      if (terkirim > 0) toast.success("Notifikasi uji dikirim. Pindah ke tab/aplikasi lain untuk melihatnya.")
      else toast.error("Notifikasi uji gagal dikirim ke perangkat ini.")
    } catch {
      toast.error("Gagal mengirim notifikasi uji.")
    } finally {
      setProsesPush(false)
    }
  }

  useEffect(() => {
    let aktif = true
    siapkanPush().then((hasil) => {
      if (!aktif) return
      setStatusPush(hasil)
      if (hasil !== "nonaktif" || tawaranPushDitutup() || sessionStorage.getItem(KUNCI_TAWARAN_SESI)) return
      sessionStorage.setItem(KUNCI_TAWARAN_SESI, "1")
      toast("Aktifkan notifikasi perangkat?", {
        description: "Dapatkan pemberitahuan SIREMUN-P1 walau tab sedang tidak dibuka.",
        icon: <BellRing className="size-4" />,
        duration: 15000,
        action: { label: "Izinkan", onClick: () => void aktifkanPerangkat() },
        cancel: { label: "Jangan lagi", onClick: tutupTawaranPush },
      })
    })
    return () => {
      aktif = false
    }
  }, [aktifkanPerangkat])

  const fetchNotif = useCallback(async () => {
    try {
      const res = await api.get("/notifikasi", {
        params: peran ? { peran } : undefined,
        headers: HEADER_LATAR,
      })
      const data: NotifItem[] = Array.isArray(res.data?.data) ? res.data.data : []
      setItems(data)
      setUnread(Number(res.data?.belum_dibaca ?? data.filter((n) => !n.dibaca).length))
      return data
    } catch {
      // Abaikan jika gagal memuat diam-diam di header
      return null
    }
  }, [peran])

  /** Polling ringan: daftar lengkap hanya dimuat bila ada notifikasi baru. */
  const periksa = useCallback(async () => {
    try {
      const res = await api.get("/notifikasi/ringkas", {
        params: peran ? { peran } : undefined,
        headers: HEADER_LATAR,
      })
      const terbaru = Number(res.data?.terbaru_id ?? 0)
      setUnread(Number(res.data?.belum_dibaca ?? 0))
      const sebelumnya = terbaruRef.current
      if (sebelumnya !== null && terbaru <= sebelumnya) return
      terbaruRef.current = terbaru
      const data = await fetchNotif()
      if (sebelumnya === null || !data) return
      const baru = data.filter((n) => n.id > sebelumnya && !n.dibaca)
      if (baru.length > 0) {
        window.dispatchEvent(new Event(EVENT_NOTIFIKASI_BARU))
        toast.info(baru.length === 1 ? baru[0].judul : `${baru.length} notifikasi baru`, {
          description: baru.length === 1 ? baru[0].pesan : baru[0].judul,
          action: { label: "Lihat", onClick: () => navigate(notifikasiUrl) },
        })
      }
    } catch {
      // Abaikan: dicoba lagi pada siklus berikutnya
    }
  }, [fetchNotif, navigate, notifikasiUrl])

  useEffect(() => {
    periksa()
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") periksa()
    }, 10000)
    let tunda: number | undefined
    const segera = () => {
      window.clearTimeout(tunda)
      tunda = window.setTimeout(periksa, 600)
    }
    const saatTerlihat = () => {
      if (document.visibilityState === "visible") segera()
    }
    window.addEventListener(EVENT_SEGARKAN_NOTIFIKASI, segera)
    window.addEventListener("focus", segera)
    document.addEventListener("visibilitychange", saatTerlihat)
    return () => {
      window.clearInterval(timer)
      window.clearTimeout(tunda)
      window.removeEventListener(EVENT_SEGARKAN_NOTIFIKASI, segera)
      window.removeEventListener("focus", segera)
      document.removeEventListener("visibilitychange", saatTerlihat)
    }
  }, [periksa])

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
      await api.patch("/notifikasi/baca-semua", null, {
        params: peran ? { peran } : undefined,
      })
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
            <DropdownMenuLabel className="p-0 text-xs font-semibold">{label}</DropdownMenuLabel>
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
        {KETERANGAN_PUSH[statusPush] && (
          <>
            <DropdownMenuSeparator className="my-0" />
            <div className="flex items-center gap-2.5 px-3.5 py-2.5">
              <BellRing className={cn("size-4 shrink-0", statusPush === "aktif" ? "text-emerald-600" : "text-muted-foreground")} />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold text-foreground">Notifikasi perangkat</p>
                <p className="text-[10px] leading-snug text-muted-foreground">{KETERANGAN_PUSH[statusPush]}</p>
              </div>
              {statusPush === "nonaktif" && (
                <Button size="sm" className="h-7 px-2.5 text-[11px]" disabled={prosesPush} onClick={aktifkanPerangkat}>
                  Izinkan
                </Button>
              )}
              {statusPush === "aktif" && (
                <div className="flex shrink-0 gap-1">
                  <Button size="sm" variant="outline" className="h-7 px-2 text-[11px]" disabled={prosesPush} onClick={ujiPerangkat}>
                    Uji
                  </Button>
                  <Button size="sm" variant="ghost" className="h-7 px-2 text-[11px]" disabled={prosesPush} onClick={matikanPerangkat}>
                    Matikan
                  </Button>
                </div>
              )}
            </div>
          </>
        )}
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
