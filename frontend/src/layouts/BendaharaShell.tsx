import { Archive, BarChart3, FileText, Gauge, History, LayoutGrid, MessageSquare } from "lucide-react"
import { useAuth } from "@/context/AuthContext"
import PortalShell from "@/layouts/PortalShell"
import { NavbarTimePhaseIndicator } from "@/components/NavbarTimePhaseIndicator"
import { BendaharaNotificationBell } from "@/components/bendahara/BendaharaNotificationBell"

const NAV_BENDAHARA = [
  { to: "/bendahara/dashboard", label: "Beranda", icon: Gauge },
  { to: "/bendahara/perhitungan", label: "Perhitungan P1", icon: BarChart3 },
  { to: "/bendahara/status", label: "Status Pengajuan", icon: History },
  { to: "/bendahara/amprah", label: "Amprah", icon: FileText },
  { to: "/bendahara/rekapitulasi", label: "Rekapitulasi P1", icon: Archive },
]

const NAV_PORTAL_PEGAWAI = [
  { to: "/bendahara/slip-saya", label: "Slip P1 Saya", icon: FileText },
  { to: "/bendahara/pengaduan-saya", label: "Pengaduan Saya", icon: MessageSquare },
  { to: "/bendahara/beranda-saya", label: "Portal Pegawai", icon: LayoutGrid },
]

export default function BendaharaShell() {
  const { akun } = useAuth()

  const nama = akun?.nama || akun?.username || "Bendahara Unit"
  const inisial =
    nama
      .split(" ")
      .filter((s) => s.length > 0)
      .map((s) => s[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "BD"

  const unitNama = akun?.unit_nama || "Unit Kerja"

  return (
    <PortalShell
      home="/bendahara/dashboard"
      lebar="max-w-full"
      nav={NAV_BENDAHARA}
      secondaryNav={{
        title: "PORTAL MANDIRI PEGAWAI",
        items: NAV_PORTAL_PEGAWAI,
      }}
      headerLeft={<NavbarTimePhaseIndicator />}
      notificationSlot={<BendaharaNotificationBell />}
      profileUrl="/bendahara/akun-saya"
      user={{
        nama,
        inisial,
        peran: "Bendahara",
        unit: unitNama,
      }}
    />
  )
}
