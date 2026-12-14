import { useState } from "react"
import {
  BookOpen,
  Activity,
  Calendar,
  CheckCheck,
  ClipboardList,
  FileText,
  Files,
  Gauge,
  Landmark,
  Receipt,
  Settings2,
  Sheet as SheetIcon,
  ShieldAlert,
  ShieldCheck,
  Table2,
  Users,
  type LucideIcon,
} from "lucide-react"
import { useAuth } from "@/context/AuthContext"
import PortalShell from "@/layouts/PortalShell"
import { NavbarTimePhaseIndicator } from "@/components/NavbarTimePhaseIndicator"
import { NotificationBell } from "@/components/NotificationBell"
import { buatDaftarPeriode } from "@/lib/periode"
import { PeriodeContext } from "@/pages/upt-remunerasi/components"

const PERIODE_UPT_LIST = buatDaftarPeriode(6)

export const NAV_UPT: { to: string; label: string; icon: LucideIcon; grup: string }[] = [
  { to: "/upt-remunerasi/dashboard", label: "Beranda UPT", icon: Gauge, grup: "MENU UTAMA" },

  { to: "/upt-remunerasi/hitung", label: "Persetujuan Pengajuan P1", icon: CheckCheck, grup: "APPROVAL & PENGESAHAN" },
  { to: "/upt-remunerasi/status", label: "Pantau Status Pengajuan", icon: Activity, grup: "APPROVAL & PENGESAHAN" },
  { to: "/upt-remunerasi/pengaduan-grade", label: "Pengaduan Grade", icon: ShieldAlert, grup: "APPROVAL & PENGESAHAN" },

  { to: "/upt-remunerasi/amprah", label: "Amprah & Lembar Verifikasi", icon: FileText, grup: "OUTPUT & PENERBITAN" },
  { to: "/upt-remunerasi/slip", label: "Penerbitan Slip P1 Bruto", icon: Receipt, grup: "OUTPUT & PENERBITAN" },
  { to: "/upt-remunerasi/rekapitulasi", label: "Rekapitulasi P1", icon: Table2, grup: "OUTPUT & PENERBITAN" },

  { to: "/upt-remunerasi/unit", label: "Struktur Unit Kerja", icon: Landmark, grup: "MASTER DATA (SUPER ADMIN)" },
  { to: "/upt-remunerasi/master-grade", label: "Master Jabatan & Grade", icon: SheetIcon, grup: "MASTER DATA (SUPER ADMIN)" },
  { to: "/upt-remunerasi/parameter", label: "Parameter Remunerasi", icon: Settings2, grup: "MASTER DATA (SUPER ADMIN)" },
  { to: "/upt-remunerasi/periode", label: "Periode & Jadwal P1", icon: Calendar, grup: "MASTER DATA (SUPER ADMIN)" },
  { to: "/upt-remunerasi/dokumen", label: "Pengaturan Dokumen", icon: Files, grup: "MASTER DATA (SUPER ADMIN)" },
  { to: "/upt-remunerasi/pegawai", label: "Direktori Pegawai", icon: Users, grup: "MASTER DATA (SUPER ADMIN)" },

  { to: "/upt-remunerasi/akun", label: "Akun & Hak Akses", icon: ShieldCheck, grup: "SISTEM & KEAMANAN" },
  { to: "/upt-remunerasi/audit", label: "Jejak Audit", icon: ClipboardList, grup: "SISTEM & KEAMANAN" },
  { to: "/upt-remunerasi/peraturan", label: "Peraturan P1", icon: BookOpen, grup: "REFERENSI" },
]

export default function UptRemunerasiShell() {
  const { akun } = useAuth()
  const [periode, setPeriode] = useState(PERIODE_UPT_LIST[0])

  const nama = akun?.nama || akun?.username || "Admin UPT Remunerasi"
  const inisial =
    nama
      .split(" ")
      .filter((s) => s.length > 0)
      .map((s) => s[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "UR"

  const user = {
    nama,
    inisial,
    peran: "UPT Remunerasi",
    unit: "UPT Remunerasi",
  }

  return (
    <PeriodeContext.Provider value={{ periode, setPeriode }}>
      <PortalShell
        home="/upt-remunerasi/dashboard"
        nav={NAV_UPT}
        user={user}
        profileUrl="/upt-remunerasi/akun-saya"
        lebar="max-w-[1500px]"
        outletContext={{ periode, setPeriode }}
        headerLeft={<NavbarTimePhaseIndicator />}
        notificationSlot={<NotificationBell notifikasiUrl="/upt-remunerasi/notifikasi" />}
      />
    </PeriodeContext.Provider>
  )
}
