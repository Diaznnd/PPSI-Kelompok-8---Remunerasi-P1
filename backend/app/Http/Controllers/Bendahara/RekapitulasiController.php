<?php

namespace App\Http\Controllers\Bendahara;

use App\Http\Controllers\Controller;
use App\Models\Akun;
use App\Models\HasilPerhitungan;
use App\Models\PengajuanP1;
use App\Models\RoleUnit;
use App\Models\UnitKerja;
use App\Services\RincianHasilPerhitungan;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class RekapitulasiController extends Controller
{
    /**
     * Dapatkan unit kerja aktif milik bendahara atau penanggung jawab unit (Isolasi Unit Kerja Ketat)
     */
    protected function getUnitForUser($user): ?UnitKerja
    {
        if (! $user) {
            return null;
        }

        $roleUnit = RoleUnit::where('role_id', $user->id)
            ->whereIn('peran', ['bendahara', 'penanggung_jawab'])
            ->where('aktif', true)
            ->whereNotNull('unit_id')
            ->first();

        $unitId = $roleUnit?->unit_id ?? $user->pegawai?->unit_id;
        if (! $unitId) {
            return null;
        }

        return UnitKerja::find($unitId);
    }

    /**
     * Rekapitulasi P1 unit kerja per periode dan tren tahunan
     */
    public function index(Request $request): JsonResponse
    {
        /** @var Akun|null $user */
        $user = $request->user();
        if (! $user || (! $user->hasRole('bendahara') && ! $user->hasRole('penanggung_jawab') && ! $user->hasRole('upt_remunerasi'))) {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }

        $unit = $this->getUnitForUser($user);
        if (! $unit) {
            return response()->json(['message' => 'Akses ditolak: Unit kerja tidak ditemukan.'], 403);
        }

        $periodeInput = $request->query('periode_id') ?? $request->query('periode');
        $pengajuanIdParam = $request->query('pengajuan_id');

        $pengajuan = null;
        if ($pengajuanIdParam) {
            $pengajuan = PengajuanP1::where('unit_id', $unit->id)
                ->where('id', $pengajuanIdParam)
                ->first();
        }

        $periodeId = $pengajuan
            ? (string) $pengajuan->periode
            : $this->normalizePeriode($periodeInput);
        $periode = $this->formatPeriodeLabel($periodeId);

        if (! $pengajuan) {
            $pengajuan = PengajuanP1::where('unit_id', $unit->id)
                ->where('periode', $periodeId)
                ->latest('id')
                ->first();
        }

        $daftarPengajuan = PengajuanP1::where('unit_id', $unit->id)
            ->orderByDesc('periode')
            ->orderByDesc('id')
            ->get()
            ->map(function ($p) {
                $jmlPegawai = HasilPerhitungan::where('pengajuan_id', $p->id)->count();
                if ($jmlPegawai === 0) {
                    $jmlPegawai = HasilPerhitungan::whereHas('pegawai', fn ($q) => $q->where('unit_id', $p->unit_id)->where('aktif', true))
                        ->where('periode', $p->periode)
                        ->count();
                }

                return [
                    'id' => $p->id,
                    'nomor_pengajuan' => $p->nomor_pengajuan ?? ('P1-'.$p->id),
                    'periode' => $this->formatPeriodeLabel((string) $p->periode),
                    'periode_kode' => (string) $p->periode,
                    'status' => $p->status,
                    'jumlah_pegawai' => $jmlPegawai,
                    'total_remunerasi' => (float) $p->total_remunerasi,
                    'total_pengurangan' => (float) $p->total_pengurangan,
                    'total_bruto' => (float) $p->total_bruto,
                    'diajukan_pada' => $p->diajukan_at?->translatedFormat('d F Y, H.i') ?? '-',
                ];
            })->values();

        $hasilList = HasilPerhitungan::with(['pegawai.unitKerja', 'usulanJabatan.jabatan.grade', 'presensiBulanan'])
            ->whereHas('pegawai', fn ($q) => $q->where('unit_id', $unit->id)->where('aktif', true))
            ->when($pengajuanIdParam && $pengajuan, fn ($q) => $q->where('pengajuan_id', $pengajuan->id), fn ($q) => $q->where('periode', $periodeId))
            ->get();

        $rows = $hasilList->map(function ($h) {
            $jabatan = $h->usulanJabatan?->jabatan;
            $kodeGrade = $jabatan?->grade?->kode_grade ?? 'Grade 10';
            $gradeNum = (int) preg_replace('/\D/', '', $kodeGrade);
            $potongDisiplin = (float) ($h->potongan_hukdis ?? round(((float) $h->p1_pertimbang * (float) $h->persen_hukdis) / 100));

            return [
                'nip' => $h->NIP,
                'nama' => $h->pegawai?->nama ?? $h->NIP,
                'jabatan' => $jabatan?->nama_jabatan ?? 'Pegawai',
                'grade' => $gradeNum ?: $kodeGrade,
                'remGrade' => (float) $h->nilai_jabatan,
                'remP1' => (float) ($h->p1_gross ?? $h->p1_pertimbang ?? 0),
                'pengurangan' => (float) ($h->potongan_total ?? ($h->pengurangan_rp + $potongDisiplin)),
                'bruto' => (float) $h->p1_setelah_potongan,
            ];
        })->values();

        $totalPegawai = $rows->count();
        $totalRemP1 = (float) $rows->sum('remP1');
        $totalPengurangan = (float) $rows->sum('pengurangan');
        $totalBruto = (float) $rows->sum('bruto');

        // Tren bulanan 12 bulan (Jan-Des) pada tahun terpilih dari data real di database
        $namaBulanSingkat = [
            '01' => 'Jan', '02' => 'Feb', '03' => 'Mar', '04' => 'Apr',
            '05' => 'Mei', '06' => 'Jun', '07' => 'Jul', '08' => 'Agu',
            '09' => 'Sep', '10' => 'Okt', '11' => 'Nov', '12' => 'Des',
        ];
        $tahun = substr($periodeId, 0, 4) ?: date('Y');
        $brutoPerPeriode = HasilPerhitungan::whereHas('pegawai', fn ($q) => $q->where('unit_id', $unit->id)->where('aktif', true))
            ->where('periode', 'like', "{$tahun}-%")
            ->selectRaw('periode, SUM(p1_setelah_potongan) as total_bruto')
            ->groupBy('periode')
            ->pluck('total_bruto', 'periode');

        $bulanBruto = [];
        $trenBrutoBulanan = [];
        foreach ($namaBulanSingkat as $mm => $bulanSingkat) {
            $kodeB = "{$tahun}-{$mm}";
            $brutoB = (float) ($brutoPerPeriode[$kodeB] ?? 0);
            $brutoJuta = round($brutoB / 1000000, 2);
            $bulanBruto[] = [
                $bulanSingkat,
                $brutoJuta,
            ];
            $trenBrutoBulanan[] = [
                'bulan' => $bulanSingkat,
                'periode' => $kodeB,
                'total_bruto_p1' => $brutoB,
                'total_bruto_juta' => $brutoJuta,
            ];
        }

        // Komposisi potongan real dari hasil perhitungan periode ini
        $totalPotHadir = (float) $hasilList->sum(function ($h) {
            $rinc = is_array($h->rincian_potongan) ? $h->rincian_potongan : [];
            if (isset($rinc['pengurangan_hadir_rp'])) {
                return (float) $rinc['pengurangan_hadir_rp'];
            }

            return round(((float) ($h->p1_gross ?? 0) * (float) ($h->persen_potongan_hadir ?? 0)) / 100);
        });
        $totalPotHukdis = (float) $hasilList->sum(function ($h) {
            $rinc = is_array($h->rincian_potongan) ? $h->rincian_potongan : [];
            if (isset($rinc['potong_disiplin_rp'])) {
                return (float) $rinc['potong_disiplin_rp'];
            }

            return round(((float) ($h->p1_gross ?? 0) * (float) ($h->persen_hukdis ?? 0)) / 100);
        });
        $totalPotStatus = max(0, $totalPengurangan - $totalPotHadir - $totalPotHukdis);
        $sumPotKomp = $totalPotHadir + $totalPotHukdis + $totalPotStatus;

        if ($sumPotKomp > 0) {
            $pctHadir = (int) round(($totalPotHadir / $sumPotKomp) * 100);
            $pctHukdis = (int) round(($totalPotHukdis / $sumPotKomp) * 100);
            $pctStatus = max(0, 100 - $pctHadir - $pctHukdis);
            $komposisi = [
                ['label' => 'Kehadiran & Ketidakhadiran', 'persen' => $pctHadir, 'warna' => '#14532d'],
                ['label' => 'Hukuman Disiplin', 'persen' => $pctHukdis, 'warna' => '#d9701c'],
                ['label' => 'Status Kepegawaian', 'persen' => $pctStatus, 'warna' => '#2e8b57'],
            ];
        } else {
            $komposisi = [
                ['label' => 'Kehadiran & Ketidakhadiran', 'persen' => 0, 'warna' => '#14532d'],
                ['label' => 'Hukuman Disiplin', 'persen' => 0, 'warna' => '#d9701c'],
                ['label' => 'Status Kepegawaian', 'persen' => 0, 'warna' => '#2e8b57'],
            ];
        }

        return response()->json([
            'unit' => [
                'id' => $unit->id,
                'nama' => $unit->nama,
            ],
            'periode' => $periode,
            'periode_kode' => $periodeId,
            'pengajuan_id' => $pengajuan?->id,
            'nomor_pengajuan' => $pengajuan?->nomor_pengajuan,
            'status_pengajuan' => $pengajuan?->status,
            'readonly' => ! $user->hasRole('bendahara'),
            'ringkasan' => [
                'pegawai' => $totalPegawai,
                'remP1' => $totalRemP1,
                'pengurangan' => $totalPengurangan,
                'bruto' => $totalBruto,
            ],
            'tren_bulanan' => $bulanBruto,
            'tren_bruto_bulanan' => $trenBrutoBulanan,
            'komposisi_potongan' => $komposisi,
            'daftar_pengajuan' => $daftarPengajuan,
            'data' => $rows,
            // Rincian lengkap (format Hasil Perhitungan P1) hanya saat membuka detail satu pengajuan.
            'data_lengkap' => $pengajuanIdParam ? $hasilList->map(fn (HasilPerhitungan $h) => RincianHasilPerhitungan::baris($h))->values() : [],
        ]);
    }
}
