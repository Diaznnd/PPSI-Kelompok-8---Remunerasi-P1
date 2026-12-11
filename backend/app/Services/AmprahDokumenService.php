<?php

namespace App\Services;

use App\Exports\AmprahRemunerasiP1Export;
use App\Exports\RekapitulasiPenguranganExport;
use App\Models\Amprah;
use App\Models\HasilPerhitungan;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Sumber tunggal isi dokumen Amprah P1 (Bruto) agar Bendahara Unit, PJ Unit,
 * dan UPT Remunerasi menampilkan serta mengekspor dokumen yang identik.
 */
class AmprahDokumenService
{
    private const NAMA_BULAN = [
        '01' => 'Januari', '02' => 'Februari', '03' => 'Maret', '04' => 'April',
        '05' => 'Mei', '06' => 'Juni', '07' => 'Juli', '08' => 'Agustus',
        '09' => 'September', '10' => 'Oktober', '11' => 'November', '12' => 'Desember',
    ];

    /**
     * Hasil perhitungan pegawai yang tercakup dalam satu amprah.
     *
     * @return Collection<int, HasilPerhitungan>
     */
    public function hasilPerhitungan(Amprah $amprah, ?int $unitId = null): Collection
    {
        $query = HasilPerhitungan::with([
            'pegawai.unitKerja',
            'pegawai.jabatan.grade',
            'usulanJabatan.jabatan.grade',
            'presensiBulanan',
        ]);

        if ($amprah->pengajuan_id) {
            $query->where('pengajuan_id', $amprah->pengajuan_id);
        } else {
            // Amprah universitas yang disusun manual per kelompok status pegawai
            $query->where('periode', $this->periodeKode($amprah))
                ->where('persen_status', match ($amprah->kelompok) {
                    'Tugas Belajar' => 60,
                    'CPNS dan CPT-PTNBH' => 80,
                    default => 100,
                });
        }

        if ($unitId) {
            $query->whereHas('pegawai', fn ($q) => $q->where('unit_id', $unitId));
        }

        return $query->get();
    }

    /**
     * Payload dokumen amprah (dipakai pratinjau & PDF di frontend untuk semua peran).
     *
     * @return array<string, mixed>
     */
    public function susunDokumen(Amprah $amprah, ?int $unitId = null): array
    {
        $amprah->loadMissing('pengajuanP1.unitKerja');
        $hasil = $this->hasilPerhitungan($amprah, $unitId);
        $unit = $amprah->pengajuanP1?->unitKerja;
        $unitNama = $unit?->nama ?? 'Universitas Andalas';

        $rows = $hasil->map(function (HasilPerhitungan $h) use ($unitNama) {
            $jabatan = $h->usulanJabatan?->jabatan ?? $h->pegawai?->jabatan;
            $kodeGrade = $jabatan?->grade?->kode_grade ?? ($h->rincian_potongan['grade_kode'] ?? null);
            $gradeNum = $kodeGrade !== null ? ((int) preg_replace('/[^0-9]/', '', (string) $kodeGrade) ?: null) : null;

            return [
                'nip' => $h->NIP,
                'nama' => $h->pegawai?->nama ?? $h->NIP,
                'pangkat' => $h->pegawai?->pangkat_golongan ?? '-',
                'npwp' => $h->pegawai?->npwp ?? '-',
                'jabatan' => $jabatan?->nama_jabatan ?? '-',
                'unit' => $h->pegawai?->unitKerja?->nama ?? $unitNama,
                'grade' => $gradeNum,
                'remGrade' => (float) ($h->nilai_jabatan ?? $jabatan?->grade?->nilai ?? 0),
                'remP1' => (float) $h->p1_gross,
                'pengurangan' => (float) $h->pengurangan_rp,
                'bruto' => (float) $h->p1_setelah_potongan,
                'no_rekening' => $h->pegawai?->no_rekening ?? '-',
            ];
        })->values();

        $periodeKode = $this->periodeKode($amprah);
        $bulanBayar = preg_match('/^(\d{4})-(\d{2})$/', $periodeKode, $m)
            ? $this->labelPeriode(Carbon::createFromDate((int) $m[1], (int) $m[2], 1)->addMonth()->format('Y-m'))
            : $this->labelPeriode($periodeKode);
        $nomor = $amprah->nomor_amprah ?? ('AMP-'.$amprah->id);
        $terbit = $amprah->tanggal_terbit?->translatedFormat('d F Y') ?? '-';
        $totalBruto = $unitId ? (float) $rows->sum('bruto') : (float) ($amprah->total_bruto ?? $rows->sum('bruto'));

        return [
            'unit' => ['id' => $unit?->id, 'nama' => $unitNama],
            'unit_nama' => $unitNama,
            'id' => (string) $amprah->id,
            'pengajuan_id' => $amprah->pengajuan_id,
            'nomor' => $nomor,
            'kelompok' => $amprah->kelompok ?? 'Semua Pegawai',
            'status' => $amprah->status ?? 'terbit',
            'periode' => $this->labelPeriode($periodeKode),
            'periode_kode' => $periodeKode,
            'bulan_bayar' => $bulanBayar,
            'terbit' => $terbit,
            'ppk_nama' => $amprah->psk_nama ?? 'Pejabat Pembuat Komitmen (PPK)',
            'ppk_nip' => $amprah->psk_nip ?? '-',
            'bendahara_nama' => $amprah->bendahara_nama ?? $amprah->pengajuanP1?->bendahara_nama,
            'bendahara_nip' => $amprah->bendahara_nip ?? $amprah->pengajuanP1?->bendahara_nip,
            'ringkasan' => [
                'pegawai' => $rows->count(),
                'remP1' => (float) $rows->sum('remP1'),
                'pengurangan' => (float) $rows->sum('pengurangan'),
                'bruto' => $totalBruto,
            ],
            'data' => $rows->all(),
        ];
    }

    /**
     * Unduhan Excel amprah untuk semua peran: sheet 1 format template Amprah Remunerasi P1 (D6 v3),
     * sheet 2 format lama lengkap (Rekapitulasi Pengurangan / PNS-PENGURANGAN).
     */
    public function unduhExcel(Amprah $amprah, ?int $unitId = null): StreamedResponse
    {
        $dokumen = $this->susunDokumen($amprah, $unitId);
        $periodeKode = $dokumen['periode_kode'];

        $writer = new Xlsx($this->bangunSpreadsheet($amprah, $dokumen['data'], $periodeKode, $unitId));

        $nomor = preg_replace('/[^A-Za-z0-9_-]/', '_', (string) ($amprah->nomor_amprah ?? $amprah->id));

        return response()->streamDownload(function () use ($writer) {
            $writer->save('php://output');
        }, "Amprah_{$nomor}_{$periodeKode}.xlsx", [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Cache-Control' => 'max-age=0',
        ]);
    }

    /**
     * Gabungkan format amprah baru (sheet aktif pertama) dengan format lama lengkap.
     * Sheet "Tukin Per Bulan" ikut disalin (tersembunyi) karena rumus VLOOKUP format lama merujuk ke sana.
     *
     * @param  array<int, array<string, mixed>>  $baris
     */
    public function bangunSpreadsheet(Amprah $amprah, array $baris, string $periodeKode, ?int $unitId = null): Spreadsheet
    {
        $spreadsheet = (new AmprahRemunerasiP1Export($baris))->buildSpreadsheet();

        $amprah->loadMissing('pengajuanP1.unitKerja');
        $unitNama = $amprah->pengajuanP1?->unitKerja?->nama ?? 'Universitas Andalas';
        $lama = (new RekapitulasiPenguranganExport($this->hasilPerhitungan($amprah, $unitId), $unitNama, $periodeKode))
            ->buildSpreadsheet();

        // Format lama tepat setelah sheet amprah utama; sheet bantu tersembunyi di akhir.
        foreach (['PNS-PENGURANGAN' => 1, 'Tukin Per Bulan' => null] as $judul => $posisi) {
            $sheet = $lama->getSheetByName($judul);
            if ($sheet !== null && $spreadsheet->getSheetByName($judul) === null) {
                $spreadsheet->addExternalSheet($sheet, $posisi);
            }
        }

        $spreadsheet->setActiveSheetIndex(0);

        return $spreadsheet;
    }

    public function periodeKode(Amprah $amprah): string
    {
        return (string) ($amprah->pengajuanP1?->periode ?? $amprah->tanggal_terbit?->format('Y-m') ?? PeriodeLockService::periodeBerjalan());
    }

    private function labelPeriode(string $kode): string
    {
        if (! preg_match('/^(\d{4})-(\d{2})$/', $kode, $m)) {
            return $kode;
        }

        return (self::NAMA_BULAN[$m[2]] ?? $m[2]).' '.$m[1];
    }
}
