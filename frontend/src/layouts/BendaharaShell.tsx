import { Archive, BarChart3, BookOpen, FileText, Gauge, History } from "lucide-react"
import { useAuth } from "@/context/AuthContext"
import PortalShell from "@/layouts/PortalShell"
import { NavbarTimePhaseIndicator } from "@/components/NavbarTimePhaseIndicator"
import { NotificationBell } from "@/components/NotificationBell"

const NAV_BENDAHARA = [
  { to: "/bendahara/dashboard", label: "Beranda", icon: Gauge },
  { to: "/bendahara/perhitungan", label: "Perhitungan P1", icon: BarChart3 },
  { to: "/bendahara/status", label: "Status Pengajuan", icon: History },
  { to: "/bendahara/amprah", label: "Amprah", icon: FileText },
  { to: "/bendahara/rekapitulasi", label: "Rekapitulasi P1", icon: Archive },
  { to: "/bendahara/peraturan", label: "Peraturan P1", icon: BookOpen },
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
      headerLeft={<NavbarTimePhaseIndicator />}
      notificationSlot={<NotificationBell notifikasiUrl="/bendahara/notifikasi" />}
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
