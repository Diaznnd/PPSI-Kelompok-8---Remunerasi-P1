import { BookOpen, FileCheck2, Gauge, History, ListChecks } from "lucide-react"
import { useAuth } from "@/context/AuthContext"
import PortalShell from "@/layouts/PortalShell"
import { NavbarTimePhaseIndicator } from "@/components/NavbarTimePhaseIndicator"
import { NotificationBell } from "@/components/NotificationBell"

const NAV = [
  { to: "/verifikator/dashboard", label: "Beranda", icon: Gauge },
  { to: "/verifikator/pengajuan", label: "Verifikasi Pengajuan P1", icon: FileCheck2 },
  { to: "/verifikator/status", label: "Pantau Status Pengajuan", icon: History },
  { to: "/verifikator/audit", label: "Jejak Audit", icon: ListChecks },
  { to: "/verifikator/peraturan", label: "Peraturan P1", icon: BookOpen },
]

export default function VerifikatorShell() {
  const { akun } = useAuth()

  const nama = akun?.nama || akun?.username || "Tim Verifikator"
  const inisial =
    nama
      .split(" ")
      .filter((s) => s.length > 0)
      .map((s) => s[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "VF"

  // Verifikator dan UPT Remunerasi adalah tim universitas (university-wide)
  // Tidak terikat pada unit tertentu
  const unitLabel = "UPT Remunerasi"

  return (
    <PortalShell
      home="/verifikator/dashboard"
      lebar="max-w-full"
      nav={NAV}
      user={{
        nama,
        inisial,
        peran: "Verifikator",
        unit: unitLabel,
      }}
      headerLeft={<NavbarTimePhaseIndicator />}
      notificationSlot={<NotificationBell notifikasiUrl="/verifikator/notifikasi" />}
      profileUrl="/verifikator/akun-saya"
    />
  )
}
