import { BarChart3, BookOpen, CheckCircle2, FileText, Gauge, Gavel, History, Users, FileCheck } from "lucide-react"
import { useAuth } from "@/context/AuthContext"
import PortalShell from "@/layouts/PortalShell"
import { NavbarTimePhaseIndicator } from "@/components/NavbarTimePhaseIndicator"
import { NotificationBell } from "@/components/NotificationBell"

const NAV_PJUNIT = [
  { to: "/pj-unit/dashboard", label: "Beranda", icon: Gauge },
  { to: "/pj-unit/approval-presensi", label: "Approval Rekap Absensi", icon: CheckCircle2 },
  { to: "/pj-unit/usulan-jabatan", label: "Approval Usulan Jabatan", icon: FileCheck },
  { to: "/pj-unit/hukuman-disiplin", label: "Approval Hukuman Disiplin", icon: Gavel },
  { to: "/pj-unit/pegawai", label: "Data Pegawai dan Jabatan", icon: Users },
  { to: "/pj-unit/status", label: "Status Pengajuan P1", icon: History },
  { to: "/pj-unit/amprah", label: "Amprah", icon: FileText },
  { to: "/pj-unit/rekapitulasi", label: "Rekapitulasi P1", icon: BarChart3 },
  { to: "/pj-unit/peraturan", label: "Peraturan P1", icon: BookOpen },
]

export default function PjUnitShell() {
  const { akun } = useAuth()
  const nama = akun?.nama || akun?.username || "Penanggung Jawab Unit"
  const inisial =
    nama
      .split(" ")
      .filter((s) => s.length > 0)
      .map((s) => s[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "PJ"

  const unitNama = akun?.unit_nama || "Unit Kerja"

  return (
    <PortalShell
      home="/pj-unit/dashboard"
      profileUrl="/pj-unit/akun-saya"
      notificationSlot={<NotificationBell notifikasiUrl="/pj-unit/notifikasi" />}
      nav={NAV_PJUNIT}
      user={{
        nama,
        inisial,
        peran: "Penanggung Jawab",
        unit: unitNama,
      }}
      headerLeft={<NavbarTimePhaseIndicator />}
    />
  )
}
