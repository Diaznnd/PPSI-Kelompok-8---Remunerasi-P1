import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { Bell, CheckCheck, Clock, FileCheck2, FileText, TriangleAlert } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { bendaharaService } from "@/services/bendaharaService"
import { getPeriodeSekarang } from "@/lib/periode"
import { cn } from "@/lib/utils"

type BendaharaNotif = {
  id: string
  judul: string
  pesan: string
  waktu: string
  link: string
  tipe: "info" | "warning" | "success"
  dibaca: boolean
  sortPriority: number
  sortTime: number
}

const STORAGE_KEY = "siremun_bendahara_notif_read"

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

export function BendaharaNotificationBell() {
  const navigate = useNavigate()
  const periodeAktif = getPeriodeSekarang()
  const [notifikasi, setNotifikasi] = useState<BendaharaNotif[]>([])

  useEffect(() => {
    let active = true
    const loadNotifications = async () => {
      const readIds = getReadIds()
      const items: BendaharaNotif[] = []

      try {
        const [dashRes, statusRes, amprahRes] = await Promise.allSettled([
          bendaharaService.getDashboard(periodeAktif.kode),
          bendaharaService.getStatus(),
          bendaharaService.getAmprahList(),
        ])

        const dash = dashRes.status === "fulfilled" ? dashRes.value : null
        const statusData = statusRes.status === "fulfilled" ? statusRes.value?.data : null
        const amprahList = amprahRes.status === "fulfilled" ? amprahRes.value : []

        const alur = dash?.alur_bulan_ini
        const latestStatus = Array.isArray(statusData) ? statusData[0] : null
        const latestHistory = Array.isArray(latestStatus?.riwayat) ? latestStatus.riwayat[0] : null

        // 1. Dokumen Amprah P1 Tersedia (prioritas terbaru/tertinggi di siklus P1)
        const amprahTersedia = Array.isArray(amprahList)
          ? amprahList.filter((a) => a.tersedia)
          : []

        if (amprahTersedia.length > 0) {
          const latestAmprah = amprahTersedia[0]
          const id = `amprah-${latestAmprah.id || latestAmprah.nomor}`
          items.push({
            id,
            judul: "Dokumen Amprah P1 Tersedia",
            pesan: `Amprah ${latestAmprah.nomor} periode ${latestAmprah.periode} telah diterbitkan.`,
            waktu: latestAmprah.terbit || latestAmprah.periode,
            link: `/bendahara/amprah/${latestAmprah.id}`,
            tipe: "success",
            dibaca: readIds.has(id),
            sortPriority: 400,
            sortTime: parseTimestamp(latestAmprah.terbit),
          })
        } else if (
          alur?.status === "amprah_tersedia" ||
          alur?.status === "disahkan" ||
          alur?.status === "selesai"
        ) {
          const id = `amprah-${periodeAktif.kode}`
          items.push({
            id,
            judul: "Dokumen Amprah P1 Tersedia",
            pesan: `Amprah remunerasi P1 periode ${periodeAktif.label} sudah diterbitkan.`,
            waktu: latestHistory?.tglKeputusan || periodeAktif.label,
            link: "/bendahara/amprah",
            tipe: "success",
            dibaca: readIds.has(id),
            sortPriority: 400,
            sortTime: parseTimestamp(latestHistory?.tglKeputusan),
          })
        }

        // 2. Pengajuan Dikembalikan / Revisi
        if (alur?.dikembalikan || latestStatus?.dikembalikan) {
          const id = `revisi-${periodeAktif.kode}-${latestHistory?.ke || 1}`
          items.push({
            id,
            judul: "Pengajuan P1 Perlu Revisi",
            pesan:
              alur?.catatan_pengembalian ||
              latestHistory?.catatan ||
              "Verifikator mengembalikan pengajuan P1 untuk diperbaiki.",
            waktu: latestHistory?.tglKeputusan || periodeAktif.label,
            link: `/bendahara/perhitungan/hasil?periode=${periodeAktif.kode}`,
            tipe: "warning",
            dibaca: readIds.has(id),
            sortPriority: 300,
            sortTime: parseTimestamp(latestHistory?.tglKeputusan),
          })
        }

        // 3. Pengajuan P1 Dikirim ke Verifikator / Sedang Diproses
        if (
          (alur?.status === "diajukan" ||
            (alur?.done_step && alur.done_step >= 3) ||
            (latestStatus?.done && latestStatus.done >= 2)) &&
          !alur?.dikembalikan &&
          !latestStatus?.dikembalikan
        ) {
          const id = `pengajuan-${periodeAktif.kode}-${latestHistory?.ke || alur?.status || "diajukan"}`
          items.push({
            id,
            judul: "Pengajuan P1 Dikirim ke Verifikator",
            pesan: `Pengajuan P1 periode ${latestStatus?.periode || periodeAktif.label} sedang dalam pemeriksaan.`,
            waktu: latestHistory?.diajukan || periodeAktif.label,
            link: "/bendahara/status",
            tipe: "info",
            dibaca: readIds.has(id),
            sortPriority: 200,
            sortTime: parseTimestamp(latestHistory?.diajukan),
          })
        }

        // 4. Data Presensi Periode Siap
        if (dash?.kesiapan?.presensi_siap) {
          const id = `presensi-${periodeAktif.kode}`
          items.push({
            id,
            judul: "Data Presensi Periode Siap",
            pesan: `Rekap absensi periode ${periodeAktif.label} telah disetujui dan siap dihitung.`,
            waktu: dash?.kesiapan?.waktu_unggah || periodeAktif.label,
            link: "/bendahara/perhitungan",
            tipe: "success",
            dibaca: readIds.has(id),
            sortPriority: 100,
            sortTime: parseTimestamp(dash?.kesiapan?.waktu_unggah),
          })
        }

        // Urutkan dari terbaru ke terlama (descending)
        items.sort((a, b) => {
          if (b.sortTime !== a.sortTime && b.sortTime > 0 && a.sortTime > 0) {
            return b.sortTime - a.sortTime
          }
          return b.sortPriority - a.sortPriority
        })
      } catch {
        // biarkan kosong jika API belum merespons
      }

      if (active) {
        setNotifikasi(items)
      }
    }

    loadNotifications()
    return () => {
      active = false
    }
  }, [periodeAktif.kode, periodeAktif.label])

  const unreadCount = notifikasi.filter((n) => !n.dibaca).length

  const handleOpenNotif = (item: BendaharaNotif) => {
    const readIds = getReadIds()
    readIds.add(item.id)
    saveReadIds(readIds)
    setNotifikasi((prev) => prev.map((n) => (n.id === item.id ? { ...n, dibaca: true } : n)))
    navigate(item.link)
  }

  const handleMarkAllRead = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const readIds = getReadIds()
    notifikasi.forEach((n) => readIds.add(n.id))
    saveReadIds(readIds)
    setNotifikasi((prev) => prev.map((n) => ({ ...n, dibaca: true })))
  }

  const renderIcon = (tipe: BendaharaNotif["tipe"]) => {
    if (tipe === "warning") return <TriangleAlert className="size-4 text-amber-600 dark:text-amber-400" />
    if (tipe === "success") return <FileCheck2 className="size-4 text-emerald-600 dark:text-emerald-400" />
    return <Clock className="size-4 text-slate-600 dark:text-slate-300" />
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          aria-label="Notifikasi Bendahara"
          className="relative border-border/80 bg-background hover:bg-muted"
        >
          <Bell className="size-4 text-foreground" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-emerald-600 text-[10px] font-bold text-white ring-2 ring-card">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-0 sm:w-96">
        <div className="flex items-center justify-between px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <DropdownMenuLabel className="p-0 text-xs font-semibold text-foreground">
              Notifikasi Bendahara
            </DropdownMenuLabel>
            {unreadCount > 0 && (
              <span className="rounded-full border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                {unreadCount} baru
              </span>
            )}
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 transition-colors hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
            >
              <CheckCheck className="size-3" />
              Tandai semua sudah dibaca
            </button>
          )}
        </div>
        <DropdownMenuSeparator className="m-0" />
        <div className="max-h-80 divide-y overflow-y-auto">
          {notifikasi.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-center text-xs text-muted-foreground">
              <FileText className="mb-2 size-6 text-muted-foreground/50" />
              Belum ada aktivitas notifikasi
            </div>
          ) : (
            notifikasi.map((item) => (
              <DropdownMenuItem
                key={item.id}
                onSelect={() => handleOpenNotif(item)}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-none px-3.5 py-3 text-xs focus:bg-muted/60",
                  !item.dibaca && "bg-emerald-50/40 dark:bg-emerald-950/40"
                )}
              >
                <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md border bg-card">
                  {renderIcon(item.tipe)}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className={cn("truncate font-semibold text-foreground", !item.dibaca && "text-emerald-950 dark:text-emerald-100")}>
                      {item.judul}
                    </span>
                    {!item.dibaca && <span className="size-2 shrink-0 rounded-full bg-emerald-600" />}
                  </div>
                  <p className="line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">{item.pesan}</p>
                  <p className="text-[10px] font-medium text-muted-foreground/70">{item.waktu}</p>
                </div>
              </DropdownMenuItem>
            ))
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
