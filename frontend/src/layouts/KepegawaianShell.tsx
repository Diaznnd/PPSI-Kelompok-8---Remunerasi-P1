import { useOutletContext } from "react-router-dom"
import { Archive, BookOpen, Building2, CalendarCheck, Gavel, House, MessageSquare, ShieldAlert, TrendingUp, Users } from "lucide-react"
import { useAuth } from "@/context/AuthContext"
import PortalShell, { type NavItem } from "@/layouts/PortalShell"
import { NavbarTimePhaseIndicator } from "@/components/NavbarTimePhaseIndicator"
import { NotificationBell } from "@/components/NotificationBell"
import { getPeriodeSekarang } from "@/lib/periode"

const PERIODE_AKTIF = getPeriodeSekarang().label

const NAV: NavItem[] = [
  { to: "/kepegawaian/dashboard", label: "Beranda", icon: House },
  { to: "/kepegawaian/pegawai", label: "Data Pegawai", icon: Users },
  { 
    to: "/kepegawaian/presensi", 
    label: "Presensi & Cuti/Izin", 
    icon: CalendarCheck, 
    grup: "SUMBER DATA P1" 
  },
  { to: "/kepegawaian/arsip-presensi", label: "Arsip Rekap Presensi", icon: Archive, grup: "SUMBER DATA P1" },
  { to: "/kepegawaian/hukuman", label: "Hukuman Disiplin", icon: Gavel, grup: "SUMBER DATA P1" },
  { to: "/kepegawaian/pengaduan", label: "Pengaduan Pegawai", icon: MessageSquare, grup: "LAYANAN PEGAWAI" },
  { to: "/kepegawaian/pengajuan-grade", label: "Pengajuan Jabatan Pegawai", icon: TrendingUp, grup: "LAYANAN PEGAWAI" },
  { to: "/kepegawaian/pengaduan-grade", label: "Pengaduan Grade", icon: ShieldAlert, grup: "LAYANAN PEGAWAI" },
  { to: "/kepegawaian/usulan", label: "Usulan Jabatan/Grade", icon: Building2, grup: "FITUR TAMBAHAN" },
  { to: "/kepegawaian/peraturan", label: "Peraturan P1", icon: BookOpen, grup: "REFERENSI" },
]

// eslint-disable-next-line react-refresh/only-export-components
export const usePeriodeKepeg = () => useOutletContext<{ periode: string }>()

export default function KepegawaianShell() {
  const { akun } = useAuth()
  const periode = PERIODE_AKTIF

  const nama = akun?.nama || akun?.username || "Bidang Kepegawaian"
  const inisial =
    nama
      .split(" ")
      .filter((s) => s.length > 0)
      .map((s) => s[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "KP"

  const unitNama = akun?.unit_nama || "Unit Kerja"

  return (
    <PortalShell
      home="/kepegawaian/dashboard"
      nav={NAV}
      outletContext={{ periode }}
      profileUrl="/kepegawaian/akun-saya"
      headerLeft={<NavbarTimePhaseIndicator />}
      notificationSlot={<NotificationBell notifikasiUrl="/kepegawaian/notifikasi" />}
      user={{
        nama,
        inisial,
        peran: "Bidang Kepegawaian",
        unit: unitNama,
      }}
    />
  )
}
