import { BarChart3, BookOpen, CheckCircle2, FileText, Gauge, Gavel, History, Users, FileCheck, ShieldAlert } from "lucide-react"
import { useAuth } from "@/context/AuthContext"
import PortalShell, { type NavItem } from "@/layouts/PortalShell"
import { NavbarTimePhaseIndicator } from "@/components/NavbarTimePhaseIndicator"
import { NotificationBell } from "@/components/NotificationBell"

const NAV_PJUNIT: NavItem[] = [
  { to: "/pj-unit/dashboard", label: "Beranda", icon: Gauge },
  { to: "/pj-unit/approval-presensi", label: "Rekap Absensi", icon: CheckCircle2, grup: "PERSETUJUAN (APPROVAL)" },
  { to: "/pj-unit/usulan-jabatan", label: "Usulan Jabatan", icon: FileCheck, grup: "PERSETUJUAN (APPROVAL)" },
  { to: "/pj-unit/hukuman-disiplin", label: "Hukuman Disiplin", icon: Gavel, grup: "PERSETUJUAN (APPROVAL)" },
  { to: "/pj-unit/pegawai", label: "Data Pegawai dan Jabatan", icon: Users, grup: "DATA UNIT" },
  { to: "/pj-unit/status", label: "Status Pengajuan P1", icon: History, grup: "PENGAJUAN & LAPORAN P1" },
  { to: "/pj-unit/amprah", label: "Amprah", icon: FileText, grup: "PENGAJUAN & LAPORAN P1" },
  { to: "/pj-unit/rekapitulasi", label: "Rekapitulasi P1", icon: BarChart3, grup: "PENGAJUAN & LAPORAN P1" },
  { to: "/pj-unit/pengaduan-grade", label: "Pengaduan Grade", icon: ShieldAlert, grup: "PENGAJUAN & LAPORAN P1" },
  { to: "/pj-unit/peraturan", label: "Peraturan P1", icon: BookOpen, grup: "REFERENSI" },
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
