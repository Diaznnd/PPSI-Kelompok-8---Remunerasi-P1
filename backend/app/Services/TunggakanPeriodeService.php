<?php

namespace App\Services;

use App\Models\PengajuanP1;
use App\Models\PresensiReport;
use Illuminate\Support\Carbon;

/**
 * Mendeteksi proses periode lampau (sebelum periode yang sedang diolah) yang belum tuntas:
 * rekap presensi yang belum disetujui PJ, presensi siap tetapi P1 belum diajukan,
 * dan pengajuan P1 yang belum sampai tahap Amprah Bruto Terbit.
 */
class TunggakanPeriodeService
{
    /** Jumlah bulan ke belakang yang diperiksa. */
    public const RENTANG_BULAN = 6;

    public const PIHAK_KEPEGAWAIAN = 'kepegawaian';

    public const PIHAK_PJ = 'pj_unit';

    public const PIHAK_BENDAHARA = 'bendahara';

    public const PIHAK_VERIFIKATOR = 'verifikator';

    public const PIHAK_UPT = 'upt_remunerasi';

    /** @var array<string, string> */
    private const LABEL_PIHAK = [
        self::PIHAK_KEPEGAWAIAN => 'Bidang Kepegawaian',
        self::PIHAK_PJ => 'PJ Unit',
        self::PIHAK_BENDAHARA => 'Bendahara Unit',
        self::PIHAK_VERIFIKATOR => 'Verifikator',
        self::PIHAK_UPT => 'UPT Remunerasi',
    ];

    /** Status pengajuan P1 yang dianggap masih berjalan, beserta tahap & pihak yang harus bertindak. */
    private const TAHAP_PENGAJUAN = [
        'draft' => ['Perhitungan P1 belum diajukan', self::PIHAK_BENDAHARA],
        'dikembalikan' => ['Pengajuan P1 dikembalikan untuk diperbaiki', self::PIHAK_BENDAHARA],
        'diajukan' => ['Pengajuan P1 menunggu verifikasi', self::PIHAK_VERIFIKATOR],
        'diverifikasi' => ['Pengajuan P1 menunggu pengesahan', self::PIHAK_UPT],
        'terverifikasi' => ['Pengajuan P1 menunggu pengesahan', self::PIHAK_UPT],
    ];

    /** Status persetujuan rekap presensi yang belum tuntas. */
    private const TAHAP_PRESENSI = [
        'draft' => ['Rekap absensi belum diajukan ke PJ Unit', self::PIHAK_KEPEGAWAIAN],
        'ditolak' => ['Rekap absensi dikembalikan PJ Unit', self::PIHAK_KEPEGAWAIAN],
        'dikembalikan' => ['Rekap absensi dikembalikan PJ Unit', self::PIHAK_KEPEGAWAIAN],
        'menunggu_approval' => ['Rekap absensi menunggu persetujuan', self::PIHAK_PJ],
        'diajukan' => ['Rekap absensi menunggu persetujuan', self::PIHAK_PJ],
    ];

    /**
     * Daftar tunggakan periode lampau, terlama lebih dulu. $unitId null = seluruh unit.
     *
     * @return list<array{periode: string, periode_label: string, unit_id: int, unit: string, tahap: string, pihak: string, pihak_label: string, status: string}>
     */
    public function daftar(?int $unitId = null): array
    {
        $periodeBerjalan = PeriodeLockService::periodeBerjalan();
        $batasAwal = Carbon::createFromFormat('Y-m-d', $periodeBerjalan.'-01')->subMonthsNoOverflow(self::RENTANG_BULAN)->format('Y-m');

        $pengajuan = PengajuanP1::query()
            ->with('unitKerja:id,nama')
            ->when($unitId, fn ($q) => $q->where('unit_id', $unitId))
            ->where('periode', '<', $periodeBerjalan)
            ->where('periode', '>=', $batasAwal)
            ->orderByDesc('id')
            ->get()
            ->unique(fn (PengajuanP1 $p) => $p->unit_id.'|'.$p->periode);

        $presensi = PresensiReport::query()
            ->with('unitKerja:id,nama')
            ->when($unitId, fn ($q) => $q->where('unit_id', $unitId))
            ->where('periode', '<', $periodeBerjalan)
            ->where('periode', '>=', $batasAwal)
            ->get();

        $hasil = [];

        foreach ($pengajuan as $p) {
            if (isset(self::TAHAP_PENGAJUAN[$p->status])) {
                [$tahap, $pihak] = self::TAHAP_PENGAJUAN[$p->status];
                $hasil[] = $this->item($p->periode, (int) $p->unit_id, $p->unitKerja?->nama, $tahap, $pihak, $p->status);
            }
        }

        $sudahAdaPengajuan = $pengajuan->map(fn (PengajuanP1 $p) => $p->unit_id.'|'.$p->periode)->flip();

        // Satu unit dapat punya rekap dosen & tendik pada periode yang sama: cukup laporkan satu baris per tahap.
        $presensiTercatat = [];
        foreach ($presensi as $r) {
            $kunci = $r->unit_id.'|'.$r->periode;
            $status = (string) ($r->status_approval ?? 'draft');

            if (isset(self::TAHAP_PRESENSI[$status])) {
                [$tahap, $pihak] = self::TAHAP_PRESENSI[$status];
                if (! isset($presensiTercatat[$kunci.'|'.$tahap])) {
                    $presensiTercatat[$kunci.'|'.$tahap] = true;
                    $hasil[] = $this->item($r->periode, (int) $r->unit_id, $r->unitKerja?->nama, $tahap, $pihak, $status);
                }

                continue;
            }

            if ($status === 'disetujui' && ! isset($sudahAdaPengajuan[$kunci]) && ! isset($presensiTercatat[$kunci.'|hitung'])) {
                $presensiTercatat[$kunci.'|hitung'] = true;
                $hasil[] = $this->item($r->periode, (int) $r->unit_id, $r->unitKerja?->nama, 'Rekap absensi disetujui, P1 belum dihitung', self::PIHAK_BENDAHARA, 'belum_dihitung');
            }
        }

        usort($hasil, fn (array $a, array $b) => [$a['periode'], $a['unit']] <=> [$b['periode'], $b['unit']]);

        return $hasil;
    }

    /**
     * @return array{periode: string, periode_label: string, unit_id: int, unit: string, tahap: string, pihak: string, pihak_label: string, status: string}
     */
    private function item(string $periode, int $unitId, ?string $unit, string $tahap, string $pihak, string $status): array
    {
        return [
            'periode' => $periode,
            'periode_label' => Carbon::createFromFormat('Y-m-d', $periode.'-01')->locale('id')->translatedFormat('F Y'),
            'unit_id' => $unitId,
            'unit' => $unit ?? '-',
            'tahap' => $tahap,
            'pihak' => $pihak,
            'pihak_label' => self::LABEL_PIHAK[$pihak],
            'status' => $status,
        ];
    }
}
