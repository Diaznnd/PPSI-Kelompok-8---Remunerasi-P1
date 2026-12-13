<?php

namespace App\Http\Controllers\Bendahara;

use App\Http\Controllers\Controller;
use App\Models\HukumanDisiplin;
use App\Models\Pegawai;
use App\Models\PengajuanP1;
use App\Models\PresensiBulanan;
use App\Models\PresensiReport;
use App\Models\RiwayatStatus;
use App\Models\RoleUnit;
use App\Models\UnitKerja;
use App\Models\UsulanJabatan;
use App\Services\PeriodeLockService;
use App\Services\TunggakanPeriodeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DashboardController extends Controller
{
    protected function getBendaharaUnit($user): ?UnitKerja
    {
        $roleUnit = RoleUnit::where('role_id', $user->id)
            ->where('peran', 'bendahara')
            ->where('aktif', true)
            ->first();

        if (! $roleUnit || ! $roleUnit->unit_id) {
            return null;
        }

        return UnitKerja::find($roleUnit->unit_id);
    }

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $unit = $this->getBendaharaUnit($user);

        if (! $unit) {
            return response()->json([
                'message' => 'Akses ditolak: Anda tidak memiliki penugasan Bendahara pada unit kerja aktif.',
            ], 403);
        }

        $periodeAktif = $request->query('periode', PeriodeLockService::periodeBerjalan());

        $presensiReport = PresensiReport::where('unit_id', $unit->id)
            ->where('periode', $periodeAktif)
            ->first();

        $pengajuan = PengajuanP1::where('unit_id', $unit->id)
            ->where('periode', $periodeAktif)
            ->latest('id')
            ->first();

        $statusLabel = $pengajuan ? $pengajuan->status : 'belum_mulai';
        $doneStep = 0;
        $dikembalikan = false;
        $catatanPengembalian = null;

        $presensiSiap = $presensiReport && $presensiReport->siap_perhitungan === true;
        if ($presensiSiap) {
            $doneStep = 1;
        }

        if ($pengajuan) {
            if ($pengajuan->status === 'draft') {
                $doneStep = 2;
            } elseif ($pengajuan->status === 'diajukan') {
                $doneStep = 3;
            } elseif ($pengajuan->status === 'diverifikasi' || $pengajuan->status === 'terverifikasi') {
                $doneStep = 4;
            } elseif (in_array($pengajuan->status, ['disetujui', 'selesai', 'disahkan', 'amprah_tersedia'])) {
                $doneStep = 5;
            } elseif ($pengajuan->status === 'dikembalikan') {
                $doneStep = 2;
                $dikembalikan = true;
                $riwayatTerakhir = RiwayatStatus::where('pengajuan_id', $pengajuan->id)
                    ->where('ke_status', 'dikembalikan')
                    ->latest('id')
                    ->first();
                $catatanPengembalian = $riwayatTerakhir?->catatan_alasan ?? 'Presensi perlu dikoreksi kembali sesuai catatan Verifikator.';
            }
        }

        $pegawaiQuery = Pegawai::where('unit_id', $unit->id);
        $totalPegawaiAktif = (clone $pegawaiQuery)->where('aktif', true)->count();
        $nipList = (clone $pegawaiQuery)->where('aktif', true)->pluck('NIP');

$presensiLengkapCount = PresensiBulanan::whereIn('NIP', $nipList)
            ->when($presensiReport, fn ($q) => $q->where('presensi_report_id', $presensiReport->id))
            ->count();

        $perubahanJabatanCount = UsulanJabatan::where('unit_id', $unit->id)
            ->where(function ($q) {
                $q->whereNull('jenis_perubahan')
                    ->orWhere('jenis_perubahan', '!=', 'Penetapan Awal');
            })
            ->whereYear('created_at', now()->year)
            ->count();

        $hukdisCount = HukumanDisiplin::whereIn('NIP', $nipList)
            ->disetujui()
            ->berlakuPada(now())
            ->count();

        return response()->json([
            'tunggakan_periode' => app(TunggakanPeriodeService::class)->daftar($unit->id),
            'unit' => [
                'id' => $unit->id,
                'nama' => $unit->nama,
                'jenis' => $unit->jenis,
            ],
            'periode' => $periodeAktif,
            'alur_bulan_ini' => [
                'status' => $statusLabel,
                'done_step' => $doneStep,
                'dikembalikan' => $dikembalikan,
                'catatan_pengembalian' => $catatanPengembalian,
                'nomor_pengajuan' => $pengajuan?->nomor_pengajuan,
                'total_remunerasi' => (float) ($pengajuan?->total_remunerasi ?? 0),
                'total_pengurangan' => (float) ($pengajuan?->total_pengurangan ?? 0),
                'total_bruto' => (float) ($pengajuan?->total_bruto ?? 0),
            ],
            'statistik' => [
                'pegawai_aktif' => $totalPegawaiAktif,
                'presensi_lengkap' => $presensiLengkapCount > 0 ? $presensiLengkapCount : $totalPegawaiAktif,
                'perubahan_jabatan' => $perubahanJabatanCount,
                'hukuman_disiplin' => $hukdisCount,
            ],
            'kesiapan' => [
                'presensi_siap' => (bool) ($presensiReport?->siap_perhitungan ?? false),
                'presensi_terimpor' => $presensiReport !== null,
                'status_approval' => $presensiReport?->status_approval ?? 'belum_ada',
                'waktu_unggah' => $presensiReport?->dimpor_at?->format('d F Y, H.i') ?? 'Belum diunggah',
            ],
            'jadwal' => [
                ['tgl' => '1–5', 'judul' => 'Rekap absensi & Approval PJ Unit', 'status' => $presensiReport?->status_approval === 'disetujui' ? 'Selesai' : ($presensiReport ? 'Menunggu Approval' : 'Belum Selesai')],
                ['tgl' => '6–8', 'judul' => 'Perhitungan & Pengajuan oleh Bendahara', 'status' => $presensiReport?->status_approval === 'disetujui' ? 'Siap Dijalankan' : 'Terkunci'],
                ['tgl' => '9–13', 'judul' => 'Verifikasi UPT & Amprah Bruto', 'status' => 'Akan datang'],
            ],
        ]);
    }
}
