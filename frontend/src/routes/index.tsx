import type { ReactElement } from "react"
import { createBrowserRouter, Navigate, type RouteObject } from "react-router-dom"
import AppShell from "@/layouts/AppShell"
import PegawaiShell from "@/layouts/PegawaiShell"
import BendaharaShell from "@/layouts/BendaharaShell"
import PjUnitShell from "@/layouts/PjUnitShell"
import VerifikatorShell from "@/layouts/VerifikatorShell"
import UptRemunerasiShell from "@/layouts/UptRemunerasiShell"
import { RoleGuard } from "./RoleGuard"
import LoginPage from "@/pages/login/LoginPage"
import UnauthorizedPage from "@/pages/UnauthorizedPage"
import SystemErrorPage from "@/pages/SystemErrorPage"
import BerandaPage from "@/pages/pegawai/BerandaPage"
import PresensiSayaPage from "@/pages/pegawai/PresensiSayaPage"
import SlipListPage from "@/pages/pegawai/SlipListPage"
import SlipDetailPage from "@/pages/pegawai/SlipDetailPage"
import PengaduanListPage from "@/pages/pegawai/PengaduanListPage"
import PengaduanBaruPage from "@/pages/pegawai/PengaduanBaruPage"
import PengaduanDetailPage from "@/pages/pegawai/PengaduanDetailPage"
import BerandaBendaharaPage from "@/pages/bendahara/BerandaBendaharaPage"
import PersiapanPerhitunganPage from "@/pages/bendahara/PersiapanPerhitunganPage"
import HasilPratinjauPage from "@/pages/bendahara/HasilPratinjauPage"
import KonfirmasiPengajuanPage from "@/pages/bendahara/KonfirmasiPengajuanPage"
import PengajuanBerhasilPage from "@/pages/bendahara/PengajuanBerhasilPage"
import StatusPengajuanPage from "@/pages/bendahara/StatusPengajuanPage"
import AmprahListPage from "@/pages/bendahara/AmprahListPage"
import AmprahDetailPage from "@/pages/bendahara/AmprahDetailPage"
import RekapitulasiPage from "@/pages/bendahara/RekapitulasiPage"
import BerandaPjUnitPage from "@/pages/pj-unit/BerandaPjUnitPage"
import DataPegawaiPage from "@/pages/pj-unit/DataPegawaiPage"
import StatusPengajuanUnitPage from "@/pages/pj-unit/StatusPengajuanUnitPage"
import BerandaVerifikatorPage from "@/pages/verifikator/BerandaVerifikatorPage"
import VerifikasiPengajuanListPage from "@/pages/verifikator/VerifikasiPengajuanListPage"
import PemeriksaanPengajuanPage from "@/pages/verifikator/PemeriksaanPengajuanPage"
import PantauStatusPage from "@/pages/verifikator/PantauStatusPage"
import JejakAuditPage from "@/pages/verifikator/JejakAuditPage"
import AmprahVerifikatorPage from "@/pages/verifikator/AmprahDetailPage"
import KepegawaianShell from "@/layouts/KepegawaianShell"
import BerandaKepegawaianPage from "@/pages/kepegawaian/BerandaKepegawaianPage"
import PegawaiKepegawaianPage from "@/pages/kepegawaian/PegawaiKepegawaianPage"
import UsulanJabatanListPage from "@/pages/kepegawaian/UsulanJabatanListPage"
import BuatUsulanPage from "@/pages/kepegawaian/BuatUsulanPage"
import DetailUsulanPage from "@/pages/kepegawaian/DetailUsulanPage"
import PresensiCutiPage from "@/pages/kepegawaian/PresensiCutiPage"
import ArsipPresensiPage from "@/pages/kepegawaian/ArsipPresensiPage"
import HukumanDisiplinPage from "@/pages/kepegawaian/HukumanDisiplinPage"
import PengaduanKepegawaianPage from "@/pages/kepegawaian/PengaduanKepegawaianPage"
import TanggapiPengaduanPage from "@/pages/kepegawaian/TanggapiPengaduanPage"
import type { Peran } from "@/lib/peran"
import BerandaUptRemunerasiPage from "@/pages/upt-remunerasi/BerandaPage"
import PengesahanP1Page from "@/pages/upt-remunerasi/PengesahanP1Page"
import PengesahanP1DetailPage from "@/pages/upt-remunerasi/PengesahanP1DetailPage"
import LembarVerifikasiPage from "@/pages/upt-remunerasi/LembarVerifikasiPage"
import AmprahPage from "@/pages/upt-remunerasi/AmprahPage"
import UptAmprahDetailPage from "@/pages/upt-remunerasi/AmprahDetailPage"
import UptSlipP1Page from "@/pages/upt-remunerasi/SlipP1Page"
import UptSlipDetailPage from "@/pages/upt-remunerasi/SlipDetailPage"
import RekapitulasiUPTPage from "@/pages/upt-remunerasi/RekapitulasiPage"
import PantauStatusUPTPage from "@/pages/upt-remunerasi/PantauStatusPage"
import MasterGradePage from "@/pages/upt-remunerasi/MasterGradePage"
import ParameterRemunerasiPage from "@/pages/upt-remunerasi/ParameterRemunerasiPage"
import UnitKerjaPage from "@/pages/upt-remunerasi/UnitKerjaPage"
import AkunHakAksesPage from "@/pages/upt-remunerasi/AkunHakAksesPage"
import AkunHakAksesDetailPage from "@/pages/upt-remunerasi/AkunHakAksesDetailPage"
import JejakAuditUPTPage from "@/pages/upt-remunerasi/JejakAuditPage"
import PeriodePembayaranPage from "@/pages/upt-remunerasi/PeriodePembayaranPage"
import DokumenTemplatePage from "@/pages/upt-remunerasi/DokumenTemplatePage"
import DataPegawaiUPTPage from "@/pages/upt-remunerasi/DataPegawaiPage"
import AkunSayaPage from "@/pages/shared/AkunSayaPage"
import LaporanPage from "@/pages/upt-remunerasi/LaporanPage"
import EksporDataPage from "@/pages/upt-remunerasi/EksporDataPage"
import SharedNotifikasiPage from "@/pages/shared/NotifikasiPage"
import PeraturanPage from "@/pages/shared/PeraturanPage"
import KenaikanGradePage from "@/pages/pegawai/KenaikanGradePage"
import PengajuanGradePegawaiPage from "@/pages/kepegawaian/PengajuanGradePegawaiPage"
import ApprovalPresensiPage from "@/pages/pj-unit/ApprovalPresensiPage"
import ApprovalPresensiDetailPage from "@/pages/pj-unit/ApprovalPresensiDetailPage"
import UsulanJabatanPjPage from "@/pages/pj-unit/UsulanJabatanPjPage"
import UsulanJabatanDetailPjPage from "@/pages/pj-unit/UsulanJabatanDetailPage"
import HukumanDisiplinPjPage from "@/pages/pj-unit/HukumanDisiplinPjPage"
import PengaduanGradePage from "@/pages/shared/PengaduanGradePage"

type Opsi = { shell?: ReactElement; dashboard: ReactElement; halaman?: RouteObject[] }

const grup = (path: string, peran: Peran, { shell = <AppShell />, dashboard, halaman = [] }: Opsi) => ({
  element: <RoleGuard allow={[peran]} />,
  children: [
    {
      element: shell,
      children: [
        { path: `${path}/dashboard`, element: dashboard },
        ...halaman,
      ],
    },
  ],
})

export const router = createBrowserRouter([
  { path: "/", element: <Navigate to="/login" replace /> },
  { path: "/login", element: <LoginPage /> },
  { path: "/unauthorized", element: <UnauthorizedPage /> },
  { path: "/pj_unit/*", element: <Navigate to="/pj-unit/dashboard" replace /> },
  { path: "/penanggung_jawab/*", element: <Navigate to="/pj-unit/dashboard" replace /> },
  { path: "/upt_remunerasi/*", element: <Navigate to="/upt-remunerasi/dashboard" replace /> },
  grup("pegawai", "pegawai", {
    shell: <PegawaiShell />,
    dashboard: <BerandaPage />,
    halaman: [
      { path: "pegawai/presensi", element: <PresensiSayaPage /> },
      { path: "pegawai/slip", element: <SlipListPage /> },
      { path: "pegawai/slip/:id", element: <SlipDetailPage /> },
      { path: "pegawai/pengaduan", element: <PengaduanListPage /> },
      { path: "pegawai/pengaduan/baru", element: <PengaduanBaruPage /> },
      { path: "pegawai/pengaduan/:id", element: <PengaduanDetailPage /> },
      { path: "pegawai/notifikasi", element: <SharedNotifikasiPage /> },
      { path: "pegawai/peraturan", element: <PeraturanPage /> },
      { path: "pegawai/kenaikan-grade", element: <KenaikanGradePage /> },
      { path: "pegawai/pengaduan-grade", element: <PengaduanGradePage role="pegawai" /> },
      { path: "pegawai/akun-saya", element: <AkunSayaPage /> },
    ],
  }),
  grup("kepegawaian", "kepegawaian", {
    shell: <KepegawaianShell />,
    dashboard: <BerandaKepegawaianPage />,
    halaman: [
      { path: "kepegawaian/pegawai", element: <PegawaiKepegawaianPage /> },
      { path: "kepegawaian/usulan", element: <UsulanJabatanListPage /> },
      { path: "kepegawaian/usulan/baru", element: <BuatUsulanPage /> },
      { path: "kepegawaian/usulan/:id", element: <DetailUsulanPage /> },
      { path: "kepegawaian/presensi", element: <PresensiCutiPage /> },
      { path: "kepegawaian/arsip-presensi", element: <ArsipPresensiPage /> },
      { path: "kepegawaian/arsip-presensi/:periode", element: <PresensiCutiPage /> },
      { path: "kepegawaian/hukuman", element: <HukumanDisiplinPage /> },
      { path: "kepegawaian/pengaduan", element: <PengaduanKepegawaianPage /> },
      { path: "kepegawaian/pengaduan/:id", element: <TanggapiPengaduanPage /> },
      { path: "kepegawaian/notifikasi", element: <SharedNotifikasiPage /> },
      { path: "kepegawaian/peraturan", element: <PeraturanPage /> },
      { path: "kepegawaian/pengajuan-grade", element: <PengajuanGradePegawaiPage /> },
      { path: "kepegawaian/pengaduan-grade", element: <PengaduanGradePage role="kepegawaian" /> },
      { path: "kepegawaian/akun-saya", element: <AkunSayaPage /> },
    ],
  }),
  grup("bendahara", "bendahara", {
    shell: <BendaharaShell />,
    dashboard: <BerandaBendaharaPage />,
    halaman: [
      { path: "bendahara/perhitungan", element: <PersiapanPerhitunganPage /> },
      { path: "bendahara/perhitungan/hasil", element: <HasilPratinjauPage /> },
      { path: "bendahara/perhitungan/konfirmasi", element: <KonfirmasiPengajuanPage /> },
      { path: "bendahara/perhitungan/berhasil", element: <PengajuanBerhasilPage /> },
      { path: "bendahara/status", element: <StatusPengajuanPage /> },
      { path: "bendahara/lembar-verifikasi/:id", element: <LembarVerifikasiPage /> },
      { path: "bendahara/amprah", element: <AmprahListPage /> },
      { path: "bendahara/amprah/:id", element: <AmprahDetailPage /> },
      { path: "bendahara/rekapitulasi", element: <RekapitulasiPage /> },
      { path: "bendahara/pengaduan-grade", element: <PengaduanGradePage role="bendahara" /> },
      { path: "bendahara/notifikasi", element: <SharedNotifikasiPage /> },
      { path: "bendahara/peraturan", element: <PeraturanPage /> },
      { path: "bendahara/akun-saya", element: <AkunSayaPage /> },
    ],
  }),
  grup("verifikator", "verifikator", {
    shell: <VerifikatorShell />,
    dashboard: <BerandaVerifikatorPage />,
    halaman: [
      { path: "verifikator/pengajuan", element: <VerifikasiPengajuanListPage /> },
      { path: "verifikator/pengajuan/:id", element: <PemeriksaanPengajuanPage /> },
      { path: "verifikator/status", element: <PantauStatusPage /> },
      { path: "verifikator/pengaduan-grade", element: <PengaduanGradePage role="verifikator" /> },
      { path: "verifikator/amprah/:id", element: <AmprahVerifikatorPage /> },
      { path: "verifikator/audit", element: <JejakAuditPage /> },
      { path: "verifikator/notifikasi", element: <SharedNotifikasiPage /> },
      { path: "verifikator/peraturan", element: <PeraturanPage /> },
      { path: "verifikator/akun-saya", element: <AkunSayaPage /> },
    ],
  }),
  grup("pj-unit", "penanggung_jawab", {
    shell: <PjUnitShell />,
    dashboard: <BerandaPjUnitPage />,
    halaman: [
      { path: "pj-unit/approval-presensi", element: <ApprovalPresensiPage /> },
      { path: "pj-unit/approval-presensi/:id", element: <ApprovalPresensiDetailPage /> },
      { path: "pj-unit/usulan-jabatan", element: <UsulanJabatanPjPage /> },
      { path: "pj-unit/usulan-jabatan/:id", element: <UsulanJabatanDetailPjPage /> },
      { path: "pj-unit/hukuman-disiplin", element: <HukumanDisiplinPjPage /> },
      { path: "pj-unit/pegawai", element: <DataPegawaiPage /> },
      { path: "pj-unit/status", element: <StatusPengajuanUnitPage /> },
      { path: "pj-unit/lembar-verifikasi/:id", element: <LembarVerifikasiPage /> },
      { path: "pj-unit/amprah", element: <AmprahListPage /> },
      { path: "pj-unit/amprah/:id", element: <AmprahDetailPage /> },
      { path: "pj-unit/rekapitulasi", element: <RekapitulasiPage /> },
      { path: "pj-unit/pengaduan-grade", element: <PengaduanGradePage role="pj-unit" /> },
      { path: "pj-unit/notifikasi", element: <SharedNotifikasiPage /> },
      { path: "pj-unit/peraturan", element: <PeraturanPage /> },
      { path: "pj-unit/akun-saya", element: <AkunSayaPage /> },
    ],
  }),
  grup("upt-remunerasi", "upt_remunerasi", {
    shell: <UptRemunerasiShell />,
    dashboard: <BerandaUptRemunerasiPage />,
    halaman: [
      { path: "upt-remunerasi/status", element: <PantauStatusUPTPage /> },
      { path: "upt-remunerasi/pengaduan-grade", element: <PengaduanGradePage role="upt-remunerasi" /> },
      { path: "upt-remunerasi/laporan", element: <LaporanPage /> },
      { path: "upt-remunerasi/ekspor", element: <EksporDataPage /> },
      { path: "upt-remunerasi/rekapitulasi", element: <RekapitulasiUPTPage /> },
      { path: "upt-remunerasi/hitung", element: <PengesahanP1Page /> },
      { path: "upt-remunerasi/hitung/:id", element: <PengesahanP1DetailPage /> },
      { path: "upt-remunerasi/hitung/:id/lembar-verifikasi", element: <LembarVerifikasiPage /> },
      { path: "upt-remunerasi/amprah", element: <AmprahPage /> },
      { path: "upt-remunerasi/amprah/:id", element: <UptAmprahDetailPage /> },
      { path: "upt-remunerasi/slip", element: <UptSlipP1Page /> },
      { path: "upt-remunerasi/slip/:id", element: <UptSlipDetailPage /> },
      { path: "upt-remunerasi/master-grade", element: <MasterGradePage /> },
      { path: "upt-remunerasi/parameter", element: <ParameterRemunerasiPage /> },
      { path: "upt-remunerasi/periode", element: <PeriodePembayaranPage /> },
      { path: "upt-remunerasi/unit", element: <UnitKerjaPage /> },
      { path: "upt-remunerasi/dokumen", element: <DokumenTemplatePage /> },
      { path: "upt-remunerasi/pegawai", element: <DataPegawaiUPTPage /> },
      { path: "upt-remunerasi/akun", element: <AkunHakAksesPage /> },
      { path: "upt-remunerasi/akun/:id", element: <AkunHakAksesDetailPage /> },
      { path: "upt-remunerasi/penugasan", element: <Navigate to="/upt-remunerasi/akun" replace /> },
      { path: "upt-remunerasi/hak-akses", element: <Navigate to="/upt-remunerasi/akun" replace /> },
      { path: "upt-remunerasi/audit", element: <JejakAuditUPTPage /> },
      { path: "upt-remunerasi/notifikasi", element: <SharedNotifikasiPage /> },
      { path: "upt-remunerasi/peraturan", element: <PeraturanPage /> },
      { path: "upt-remunerasi/akun-saya", element: <AkunSayaPage /> },
    ],
  }),
  { path: "*", element: <SystemErrorPage />, errorElement: <SystemErrorPage /> },
])
