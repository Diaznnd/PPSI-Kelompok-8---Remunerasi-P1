<?php

namespace Tests\Feature;

use App\Models\PengajuanP1;
use App\Models\PresensiReport;
use App\Models\UnitKerja;
use App\Services\TunggakanPeriodeService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class TunggakanPeriodeTest extends TestCase
{
    use DatabaseTransactions;

    private UnitKerja $unit;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2027-01-10 09:00:00'); // periode diolah: Desember 2026
        $this->unit = UnitKerja::create(['nama' => 'Unit Uji Tunggakan '.uniqid(), 'jenis' => 'Fakultas', 'aktif' => true]);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function rekap(string $periode, string $statusApproval): void
    {
        PresensiReport::create([
            'unit_id' => $this->unit->id,
            'jenis_pegawai' => 'Dosen',
            'nama_file' => 'uji.xlsx',
            'status' => 'valid',
            'status_approval' => $statusApproval,
            'periode' => $periode,
            'dimpor_at' => now(),
        ]);
    }

    private function pengajuan(string $periode, string $status): void
    {
        PengajuanP1::create([
            'unit_id' => $this->unit->id,
            'periode' => $periode,
            'nomor_pengajuan' => 'UJI-'.uniqid(),
            'pengajuan_ke' => 1,
            'status' => $status,
        ]);
    }

    public function test_menandai_proses_periode_lampau_yang_belum_tuntas_beserta_pihak_yang_harus_bertindak(): void
    {
        $this->rekap('2026-08', 'menunggu_approval');             // presensi tertahan di PJ
        $this->rekap('2026-09', 'disetujui');                     // presensi siap, P1 belum dihitung
        $this->rekap('2026-10', 'disetujui');
        $this->pengajuan('2026-10', 'diajukan');                  // menunggu verifikator
        $this->rekap('2026-11', 'disetujui');
        $this->pengajuan('2026-11', 'disahkan');                  // sudah tuntas → tidak ditandai
        $this->rekap('2026-12', 'draft');                         // periode berjalan → bukan tunggakan

        $hasil = collect(app(TunggakanPeriodeService::class)->daftar($this->unit->id))
            ->map(fn (array $t) => [$t['periode'], $t['pihak'], $t['status']])
            ->all();

        $this->assertSame([
            ['2026-08', TunggakanPeriodeService::PIHAK_PJ, 'menunggu_approval'],
            ['2026-09', TunggakanPeriodeService::PIHAK_BENDAHARA, 'belum_dihitung'],
            ['2026-10', TunggakanPeriodeService::PIHAK_VERIFIKATOR, 'diajukan'],
        ], $hasil);
    }

    public function test_pengajuan_dikembalikan_menjadi_tunggakan_bendahara(): void
    {
        $this->pengajuan('2026-11', 'dikembalikan');

        $daftar = app(TunggakanPeriodeService::class)->daftar($this->unit->id);

        $this->assertSame('November 2026', $daftar[0]['periode_label']);
        $this->assertSame('Bendahara Unit', $daftar[0]['pihak_label']);
    }
}
