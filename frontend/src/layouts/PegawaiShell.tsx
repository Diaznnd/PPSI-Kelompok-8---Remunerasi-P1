import { useOutletContext } from "react-router-dom"
import { BookOpen, CalendarCheck2, FileText, Gauge, MessageSquare, ShieldAlert, TrendingUp } from "lucide-react"
import { useAuth } from "@/context/AuthContext"
import PortalShell, { type NavItem } from "@/layouts/PortalShell"
import { NavbarTimePhaseIndicator } from "@/components/NavbarTimePhaseIndicator"
import { NotificationBell } from "@/components/NotificationBell"
import { getPeriodeSekarang } from "@/lib/periode"

const PERIODE_AKTIF = getPeriodeSekarang().label

const NAV: NavItem[] = [
  { to: "/pegawai/dashboard", label: "Beranda", icon: Gauge },
  { to: "/pegawai/presensi", label: "Rekap Absensi", icon: CalendarCheck2, grup: "KEHADIRAN" },
  { to: "/pegawai/pengaduan", label: "Pengaduan Absensi", icon: MessageSquare, grup: "KEHADIRAN" },
  { to: "/pegawai/slip", label: "Slip P1", icon: FileText, grup: "REMUNERASI P1" },
  { to: "/pegawai/pengaduan-grade", label: "Pengaduan Grade", icon: ShieldAlert, grup: "REMUNERASI P1" },
  { to: "/pegawai/kenaikan-grade", label: "Jabatan & Grade", icon: TrendingUp, grup: "KEPEGAWAIAN" },
  { to: "/pegawai/peraturan", label: "Peraturan P1", icon: BookOpen, grup: "REFERENSI" },
]

// eslint-disable-next-line react-refresh/only-export-components
export function usePeriode() {
  return useOutletContext<{ periode: string }>()
}

export default function PegawaiShell() {
  const { akun } = useAuth()
  const periode = PERIODE_AKTIF

  return (
    <PortalShell
      home="/pegawai/dashboard"
      nav={NAV}
      user={{
        nama: akun?.nama || "Pegawai",
        inisial: (akun?.nama || "Pegawai")
          .split(" ")
          .map((n) => n[0])
          .slice(0, 2)
          .join("")
          .toUpperCase() || "PG",
        peran: "Pegawai",
        unit: akun?.unit_nama || "Unit Kerja",
      }}
      lebar="max-w-full"
      outletContext={{ periode }}
      profileUrl="/pegawai/akun-saya"
      headerLeft={<NavbarTimePhaseIndicator />}
      notificationSlot={<NotificationBell notifikasiUrl="/pegawai/notifikasi" />}
    />
  )
}
