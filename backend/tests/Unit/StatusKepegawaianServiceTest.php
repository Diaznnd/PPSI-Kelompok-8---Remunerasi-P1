<?php

namespace Tests\Unit;

use App\Models\Pegawai;
use App\Services\StatusKepegawaianService;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

class StatusKepegawaianServiceTest extends TestCase
{
    /**
     * @return array<string, array{0: string, 1: ?string, 2: int}>
     */
    public static function statusProvider(): array
    {
        return [
            'PNS' => ['PNS', null, 100],
            'PT setara PNS' => ['PT', null, 100],
            'Pegawai Tetap ejaan lama' => ['Pegawai Tetap', null, 100],
            'CPNS' => ['CPNS', null, 80],
            'CPT' => ['CPT', null, 80],
            'CPT-PTNBH ejaan lama' => ['CPT-PTNBH', null, 80],
            'PTT bukan penerima' => ['PTT', null, 0],
            'Tugas belajar menggantikan CPNS' => ['CPNS', 'tugas_belajar', 60],
            'PTT tetap nol walau tubel' => ['PTT', 'tugas_belajar', 0],
        ];
    }

    #[DataProvider('statusProvider')]
    public function test_persen_hak_p1_sesuai_peraturan_rektor(string $status, ?string $tubel, int $persen): void
    {
        $pegawai = new Pegawai(['status_kepegawaian' => $status, 'status_tugas_belajar' => $tubel ?? 'aktif']);

        $this->assertSame($persen, StatusKepegawaianService::persenP1($pegawai));
    }
}
