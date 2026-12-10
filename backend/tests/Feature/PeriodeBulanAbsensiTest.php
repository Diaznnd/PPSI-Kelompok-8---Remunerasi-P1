<?php

namespace Tests\Feature;

use App\Models\HukumanDisiplin;
use App\Models\Pegawai;
use App\Models\UnitKerja;
use App\Services\PeriodeLockService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class PeriodeBulanAbsensiTest extends TestCase
{
    use DatabaseTransactions;

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    public function test_periode_berjalan_adalah_bulan_absensi_yang_sudah_lengkap(): void
    {
        Carbon::setTestNow('2026-12-10 09:00:00');
        $layanan = app(PeriodeLockService::class);

        $this->assertSame('2026-11', PeriodeLockService::periodeBerjalan());
        $this->assertSame('2026-12', PeriodeLockService::bulanPencairan('2026-11')->format('Y-m'));

        $november = $layanan->getStatusPeriode('2026-11');
        $this->assertFalse($november['terkunci']);
        $this->assertSame('Desember 2026', $november['bulan_pencairan']);
        $this->assertStringContainsString('Rekap absensi November 2026 diinput pada 1–5 Desember 2026', $november['jadwal_input']);

        $this->assertTrue($layanan->getStatusPeriode('2026-12')['terkunci'], 'Absensi Desember belum lengkap sehingga belum bisa diolah.');
    }

    public function test_hukuman_mengikuti_bulan_absensi_yang_diolah(): void
    {
        $unit = UnitKerja::create(['nama' => 'Unit Uji Periode '.uniqid(), 'jenis' => 'Fakultas', 'aktif' => true]);
        $pegawai = Pegawai::create([
            'NIP' => '1987'.random_int(10000000000000, 99999999999999),
            'nama' => 'Pegawai Uji Periode',
            'unit_id' => $unit->id,
            'jenis' => 'Tendik',
            'status_kepegawaian' => 'PNS',
            'aktif' => true,
        ]);

        $hukuman = HukumanDisiplin::create([
            'NIP' => $pegawai->NIP,
            'nomor_sk' => 'SK/'.uniqid(),
            'tingkat' => 'Sedang',
            'jenis' => 'Pemotongan tunjangan kinerja 25% selama 6 bulan',
            'tanggal_mulai' => '2026-11-15',
            'tanggal_berakhir' => '2026-12-15',
            'status' => HukumanDisiplin::STATUS_DISETUJUI,
        ]);

        $berlaku = fn (string $periode): bool => HukumanDisiplin::whereKey($hukuman->id)->berlakuUntukPeriode($periode)->exists();

        $this->assertFalse($berlaku('2026-11'), 'Absensi November: pada 1 November hukuman belum berlaku.');
        $this->assertTrue($berlaku('2026-12'), 'Absensi Desember: pada 1 Desember hukuman masih berlaku walau berakhir 15 Desember.');
        $this->assertFalse($berlaku('2027-01'), 'Absensi Januari: hukuman sudah berakhir.');
    }
}
