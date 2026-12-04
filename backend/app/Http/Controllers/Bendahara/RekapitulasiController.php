<?php

namespace App\Http\Controllers\Bendahara;

use App\Http\Controllers\Controller;
use App\Models\HasilPerhitungan;
use App\Models\RoleUnit;
use App\Models\UnitKerja;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class RekapitulasiController extends Controller
{
    /**
     * Dapatkan unit kerja aktif milik bendahara atau penanggung jawab unit (Isolasi Unit Kerja Ketat)
     */
    protected function getUnitForUser($user): ?UnitKerja
    {
        if (!$user) {
            return null;
        }

        $roleUnit = RoleUnit::where('role_id', $user->id)
            ->whereIn('peran', ['bendahara', 'penanggung_jawab'])
            ->where('aktif', true)
            ->whereNotNull('unit_id')
            ->first();

        $unitId = $roleUnit?->unit_id ?? $user->pegawai?->unit_id;
        if (!$unitId) {
            return null;
        }

        return UnitKerja::find($unitId);
    }

    /**
     * Rekapitulasi P1 unit kerja per periode dan tren tahunan
     */
    public function index(Request $request): JsonResponse
    {
        /** @var \App\Models\Akun|null $user */
        $user = $request->user();
        if (!$user || (!$user->hasRole('bendahara') && !$user->hasRole('penanggung_jawab') && !$user->hasRole('upt_remunerasi'))) {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }

        $unit = $this->getUnitForUser($user);
        if (!$unit) {
            return response()->json(['message' => 'Akses ditolak: Unit kerja tidak ditemukan.'], 403);
        }

        $periodeInput = $request->query('periode_id') ?? $request->query('periode');
        $periodeId = $this->normalizePeriode($periodeInput);
        $periode = $this->formatPeriodeLabel($periodeId);

        $hasilList = HasilPerhitungan::with(['pegawai.unitKerja', 'usulanJabatan.jabatan.grade'])
            ->whereHas('pegawai', fn ($q) => $q->where('unit_id', $unit->id)->where('aktif', true))
            ->where('periode', $periodeId)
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
                'pajak' => (float) $h->pajak_pph21,
                'netto' => (float) $h->p1_netto,
            ];
        })->values();

        $totalPegawai = $rows->count();
        $totalRemP1 = (float) $rows->sum('remP1');
        $totalPengurangan = (float) $rows->sum('pengurangan');
        $totalBruto = (float) $rows->sum('bruto');
        $totalPajak = (float) $rows->sum('pajak');
        $totalNetto = (float) $rows->sum('netto');

        // Tren bulanan 6 bulan terakhir (Total Netto P1) dari data real di database
        $namaBulanSingkat = [
            '01' => 'Jan', '02' => 'Feb', '03' => 'Mar', '04' => 'Apr',
            '05' => 'Mei', '06' => 'Jun', '07' => 'Jul', '08' => 'Agu',
            '09' => 'Sep', '10' => 'Okt', '11' => 'Nov', '12' => 'Des',
        ];
        $bulanNetto = [];
        $trenNettoBulanan = [];
        $now = now()->startOfMonth();
        for ($i = 5; $i >= 0; $i--) {
            $d = (clone $now)->subMonths($i);
            $kodeB = $d->format('Y-m');
            $bulanSingkat = $namaBulanSingkat[$d->format('m')] ?? $d->format('m');
            $nettoB = (float) HasilPerhitungan::whereHas('pegawai', fn ($q) => $q->where('unit_id', $unit->id)->where('aktif', true))
                ->where('periode', $kodeB)
                ->sum('p1_netto');
            $nettoJuta = round($nettoB / 1000000, 2);
            $bulanNetto[] = [
                $bulanSingkat,
                $nettoJuta,
            ];
            $trenNettoBulanan[] = [
                'bulan' => $bulanSingkat,
                'periode' => $kodeB,
                'total_netto_p1' => $nettoB,
                'total_netto_juta' => $nettoJuta,
            ];
        }

        // Komposisi potongan real dari hasil perhitungan periode ini
        $totalPotHadir = (float) $hasilList->sum('potongan_hadir');
        $totalPotHukdis = (float) $hasilList->sum('potongan_hukdis');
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
            'readonly' => !$user->hasRole('bendahara'),
            'ringkasan' => [
                'pegawai' => $totalPegawai,
                'remP1' => $totalRemP1,
                'pengurangan' => $totalPengurangan,
                'bruto' => $totalBruto,
                'pajak' => $totalPajak,
                'netto' => $totalNetto,
            ],
            'tren_bulanan' => $bulanNetto,
            'tren_netto_bulanan' => $trenNettoBulanan,
            'komposisi_potongan' => $komposisi,
            'data' => $rows,
        ]);
    }
}
