<?php

namespace Tests\Feature;

use App\Models\Akun;
use App\Models\Jabatan;
use App\Models\Pegawai;
use App\Models\PegawaiJabatanPengelola;
use App\Models\RoleUnit;
use App\Models\UsulanJabatan;
use App\Services\JabatanP1Service;
use App\Services\PengajuanGradeService;
use App\Services\StatusKepegawaianService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

class PengajuanGradePegawaiTest extends TestCase
{
    use DatabaseTransactions;

    private Akun $akunPegawai;

    private Pegawai $pegawai;

    private Akun $kepegawaian;

    private Akun $pj;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');

        $this->pj = Akun::where('username', 'pj.fti')->firstOrFail();
        $this->kepegawaian = Akun::where('username', 'kepegawaian1.fti')->firstOrFail();
        $unitId = RoleUnit::where('role_id', $this->pj->id)->where('peran', 'penanggung_jawab')->value('unit_id');

        // Dosen biasa di unit PJ, fungsional Asisten Ahli/Lektor (masih bisa naik), tanpa jabatan pengelola & usulan aktif.
        $this->akunPegawai = Akun::with('pegawai.jabatanFungsional.grade')
            ->where('peran', 'pegawai')
            ->get()
            ->first(fn (Akun $a) => $a->pegawai
                && (int) $a->pegawai->unit_id === (int) $unitId
                && strtolower((string) $a->pegawai->jenis) === 'dosen'
                && $a->pegawai->status_kepegawaian === 'PNS'
                && $a->pegawai->status_tugas_belajar !== 'tugas_belajar'
                && $a->pegawai->jabatanFungsional?->kategori === 'dosen_fungsional'
                && in_array($a->pegawai->jabatanFungsional->nama_jabatan, ['Asisten Ahli', 'Lektor'], true)
                && ! PegawaiJabatanPengelola::where('NIP', $a->NIP)->exists()
                && ! UsulanJabatan::where('NIP', $a->NIP)->whereIn('status', ['diajukan', 'diajukan_pegawai', 'menunggu_pj', 'disetujui_pj'])->exists());
        $this->assertNotNull($this->akunPegawai, 'Seeder harus memiliki dosen AA/Lektor di unit FTI.');
        $this->pegawai = $this->akunPegawai->pegawai;
    }

    /**
     * @param  array<string, mixed>  $isian
     */
    private function kirim(array $isian): TestResponse
    {
        return $this->actingAs($this->akunPegawai, 'sanctum')->post('/api/pegawai/kenaikan-grade', $isian + [
            'nomor_sk' => 'SK/123/UN16/KP/2026',
            'tanggal_berlaku' => '2026-12-05',
            'dokumen_sk' => UploadedFile::fake()->create('sk.pdf', 200, 'application/pdf'),
            'dokumen_spmt' => UploadedFile::fake()->create('spmt.pdf', 100, 'application/pdf'),
        ], ['Accept' => 'application/json']);
    }

    /**
     * @param  array<string, mixed>  $isian
     */
    private function ajukanDanTetapkan(array $isian): UsulanJabatan
    {
        $this->kirim($isian)->assertCreated()->assertJsonPath('data.status', 'diajukan_pegawai');
        $usulan = UsulanJabatan::where('NIP', $this->pegawai->NIP)->where('sumber', 'pegawai')->latest('id')->firstOrFail();

        $this->actingAs($this->kepegawaian, 'sanctum')
            ->postJson("/api/kepegawaian/pengajuan-grade/{$usulan->id}/teruskan", ['dicocokkan' => true])
            ->assertOk();
        $this->actingAs($this->pj, 'sanctum')
            ->postJson("/api/pj-unit/usulan-jabatan/{$usulan->id}/setujui", ['catatan' => 'Setuju'])
            ->assertOk();

        $this->assertSame('ditetapkan', $usulan->fresh()->status);

        return $usulan->fresh();
    }

    private function jabatanPengelola(string $nama): Jabatan
    {
        return Jabatan::with('grade')->where('kategori', 'pejabat_pengelola_dosen')->where('nama_jabatan', $nama)->firstOrFail();
    }

    private function jabatanP1(string $periode): ?string
    {
        return JabatanP1Service::untukPeriode(Pegawai::findOrFail($this->pegawai->NIP), $periode)?->nama_jabatan;
    }

    public function test_kenaikan_fungsional_dosen_hanya_satu_jenjang_dan_wajib_dicocokkan_sebelum_diteruskan(): void
    {
        $opsi = app(PengajuanGradeService::class)->opsiFungsional($this->pegawai)->where('kategori', 'dosen_fungsional');
        $this->assertCount(1, $opsi->pluck('grade.nilai')->unique(), 'Jabatan akademik dosen hanya boleh naik satu jenjang.');
        $tujuan = $opsi->first();

        // Lompat jenjang ditolak.
        $guruBesar = Jabatan::where('kategori', 'dosen_fungsional')->where('nama_jabatan', 'like', 'Guru Besar%')->firstOrFail();
        if ($tujuan->id !== $guruBesar->id) {
            $this->kirim(['jenis' => PengajuanGradeService::JENIS_FUNGSIONAL, 'jabatan_id' => $guruBesar->id])
                ->assertUnprocessable()->assertJsonValidationErrors('jabatan_id');
        }

        // SPMT wajib (Pasal 16 ayat 4).
        $this->actingAs($this->akunPegawai, 'sanctum')->post('/api/pegawai/kenaikan-grade', [
            'jenis' => PengajuanGradeService::JENIS_FUNGSIONAL,
            'jabatan_id' => $tujuan->id,
            'nomor_sk' => 'SK/1',
            'tanggal_berlaku' => '2026-12-05',
            'dokumen_sk' => UploadedFile::fake()->create('sk.pdf', 100, 'application/pdf'),
        ], ['Accept' => 'application/json'])->assertUnprocessable()->assertJsonValidationErrors('dokumen_spmt');

        $this->kirim(['jenis' => PengajuanGradeService::JENIS_FUNGSIONAL, 'jabatan_id' => $tujuan->id])->assertCreated();
        $usulan = UsulanJabatan::where('NIP', $this->pegawai->NIP)->latest('id')->firstOrFail();

        // Pengajuan belum terlihat PJ sebelum diteruskan; Kepegawaian wajib mencocokkan ke SISTER.
        $daftarPj = $this->actingAs($this->pj, 'sanctum')->getJson('/api/pj-unit/usulan-jabatan?status=semua')->assertOk();
        $this->assertNull(collect($daftarPj->json('data'))->firstWhere('raw_id', $usulan->id));

        $this->actingAs($this->kepegawaian, 'sanctum')
            ->postJson("/api/kepegawaian/pengajuan-grade/{$usulan->id}/teruskan", [])
            ->assertUnprocessable()->assertJsonValidationErrors('dicocokkan');

        $this->actingAs($this->kepegawaian, 'sanctum')
            ->postJson("/api/kepegawaian/pengajuan-grade/{$usulan->id}/teruskan", ['dicocokkan' => true])
            ->assertOk()
            ->assertJsonPath('data.status', 'menunggu_pj')
            ->assertJsonPath('data.dicocokkan_sumber', 'SISTER');

        $this->actingAs($this->pj, 'sanctum')
            ->postJson("/api/pj-unit/usulan-jabatan/{$usulan->id}/setujui", ['catatan' => 'Setuju'])
            ->assertOk();

        $this->assertSame($tujuan->id, (int) Pegawai::findOrFail($this->pegawai->NIP)->jabatan_fungsional_id);
    }

    public function test_rangkap_jabatan_pengelola_tersimpan_semua_dan_p1_memakai_grade_tertinggi_sesuai_tmt(): void
    {
        $fungsional = JabatanP1Service::jabatanFungsional($this->pegawai)->nama_jabatan;
        $wakilDekan = $this->jabatanPengelola('Wakil Dekan');
        $kaprodi = Jabatan::with('grade')->where('kategori', 'pejabat_pengelola_dosen')
            ->get()
            ->first(fn (Jabatan $j) => (float) $j->grade->nilai < (float) $wakilDekan->grade->nilai
                && (float) $j->grade->nilai > (float) (JabatanP1Service::jabatanFungsional($this->pegawai)->grade->nilai ?? 0));

        // Wakil Dekan, SPMT tanggal 20 → baru dihitung bulan berikutnya.
        $this->ajukanDanTetapkan([
            'jenis' => PengajuanGradeService::JENIS_PENGANGKATAN,
            'jabatan_id' => $wakilDekan->id,
            'tanggal_berlaku' => '2026-10-20',
        ]);
        // Jabatan pengelola kedua yang lebih rendah tetap boleh diajukan dan disimpan.
        $this->ajukanDanTetapkan([
            'jenis' => PengajuanGradeService::JENIS_PENGANGKATAN,
            'jabatan_id' => $kaprodi->id,
            'tanggal_berlaku' => '2026-10-01',
        ]);

        $this->assertSame(2, PegawaiJabatanPengelola::where('NIP', $this->pegawai->NIP)->whereNull('tmt_selesai')->count());
        $this->assertSame($wakilDekan->id, (int) Pegawai::findOrFail($this->pegawai->NIP)->jabatan_struktural_id);

        $this->assertSame($fungsional, $this->jabatanP1('2026-09'));
        $this->assertSame($kaprodi->nama_jabatan, $this->jabatanP1('2026-10'));
        $this->assertSame($wakilDekan->nama_jabatan, $this->jabatanP1('2026-11'));

        // Wakil Dekan berakhir per TMT 20 Februari 2027 (lewat batas tanggal 15) → Februari masih dihitung,
        // mulai Maret kembali ke jabatan pengelola lain.
        $baris = PegawaiJabatanPengelola::where('NIP', $this->pegawai->NIP)->where('jabatan_id', $wakilDekan->id)->firstOrFail();
        $this->actingAs($this->akunPegawai, 'sanctum')->post('/api/pegawai/kenaikan-grade', [
            'jenis' => PengajuanGradeService::JENIS_BERAKHIR,
            'pengelola_id' => $baris->id,
            'nomor_sk' => 'SK/BERHENTI/1',
            'tanggal_berlaku' => '2026-09-01',
            'dokumen_sk' => UploadedFile::fake()->create('sk.pdf', 100, 'application/pdf'),
        ], ['Accept' => 'application/json'])->assertUnprocessable()->assertJsonValidationErrors('tanggal_berlaku');

        $berakhir = $this->ajukanDanTetapkan([
            'jenis' => PengajuanGradeService::JENIS_BERAKHIR,
            'pengelola_id' => $baris->id,
            'tanggal_berlaku' => '2027-02-20',
        ]);
        $this->assertSame($kaprodi->id, (int) $berakhir->jabatan_id);

        $this->assertSame($wakilDekan->nama_jabatan, $this->jabatanP1('2027-02'));
        $this->assertSame($kaprodi->nama_jabatan, $this->jabatanP1('2027-03'));
        // TMT berakhir masih di masa depan: data master tetap mencatat Wakil Dekan sampai tanggalnya tiba.
        $this->assertSame($wakilDekan->id, (int) Pegawai::findOrFail($this->pegawai->NIP)->jabatan_struktural_id);

        // TMT berakhir tanggal 1 s.d. 15 → bulan itu sudah tidak dihitung.
        $barisKaprodi = PegawaiJabatanPengelola::where('NIP', $this->pegawai->NIP)->where('jabatan_id', $kaprodi->id)->firstOrFail();
        $this->ajukanDanTetapkan([
            'jenis' => PengajuanGradeService::JENIS_BERAKHIR,
            'pengelola_id' => $barisKaprodi->id,
            'tanggal_berlaku' => '2027-05-10',
        ]);
        $this->assertSame($kaprodi->nama_jabatan, $this->jabatanP1('2027-04'));
        $this->assertSame($fungsional, $this->jabatanP1('2027-05'));
    }

    public function test_status_kepegawaian_membatasi_jenis_pengajuan(): void
    {
        $tujuan = app(PengajuanGradeService::class)->opsiFungsional($this->pegawai)->first();

        $this->pegawai->update(['status_kepegawaian' => 'CPNS']);
        $this->actingAs($this->akunPegawai, 'sanctum')->getJson('/api/pegawai/kenaikan-grade')
            ->assertOk()
            ->assertJsonPath('status_kepegawaian.kode', 'CPNS')
            ->assertJsonPath('status_kepegawaian.persen_p1', 80)
            ->assertJsonPath('aturan_status.berakhir_pengelola', null);
        $this->kirim(['jenis' => PengajuanGradeService::JENIS_FUNGSIONAL, 'jabatan_id' => $tujuan->id])
            ->assertUnprocessable()->assertJsonValidationErrors('jenis');

        $this->pegawai->update(['status_kepegawaian' => 'PTT']);
        $this->kirim(['jenis' => PengajuanGradeService::JENIS_FUNGSIONAL, 'jabatan_id' => $tujuan->id])
            ->assertUnprocessable()->assertJsonValidationErrors('jenis');

        // Tendik Pegawai Tetap (non-ASN) dicocokkan dengan SK Rektor, bukan SIASN.
        $this->pegawai->update(['status_kepegawaian' => 'PT', 'jenis' => 'Tendik']);
        $this->assertSame('SK Rektor', app(PengajuanGradeService::class)->sumberResmi($this->pegawai->fresh()));
    }

    public function test_perubahan_status_mengikuti_tmt_dan_batas_tanggal(): void
    {
        $this->pegawai->update(['status_kepegawaian' => 'CPNS']);

        $this->actingAs($this->kepegawaian, 'sanctum')
            ->putJson("/api/kepegawaian/pegawai/{$this->pegawai->NIP}", ['status_kepegawaian' => 'PNS', 'tmt_status' => '2027-03-20'])
            ->assertOk();

        $pegawai = Pegawai::findOrFail($this->pegawai->NIP);
        $this->assertSame('PNS', $pegawai->status_kepegawaian);
        $this->assertSame('CPNS', StatusKepegawaianService::statusUntukPeriode($pegawai, '2027-03'));
        $this->assertSame('PNS', StatusKepegawaianService::statusUntukPeriode($pegawai, '2027-04'));
    }

    public function test_jabatan_pengelola_berakhir_tepat_pada_tmt(): void
    {
        $wakilDekan = $this->jabatanPengelola('Wakil Dekan');
        $this->ajukanDanTetapkan([
            'jenis' => PengajuanGradeService::JENIS_PENGANGKATAN,
            'jabatan_id' => $wakilDekan->id,
            'tanggal_berlaku' => now()->subMonths(2)->format('Y-m-d'),
        ]);
        $baris = PegawaiJabatanPengelola::where('NIP', $this->pegawai->NIP)->where('jabatan_id', $wakilDekan->id)->firstOrFail();

        $tmtBerakhir = now()->addDays(10)->startOfDay();
        $this->ajukanDanTetapkan([
            'jenis' => PengajuanGradeService::JENIS_BERAKHIR,
            'pengelola_id' => $baris->id,
            'tanggal_berlaku' => $tmtBerakhir->format('Y-m-d'),
        ]);

        // Sebelum TMT masih menjabat, tidak bisa diajukan berakhir dua kali.
        $pegawai = Pegawai::findOrFail($this->pegawai->NIP);
        $this->assertSame($wakilDekan->id, (int) $pegawai->jabatan_struktural_id);
        $this->assertTrue(JabatanP1Service::pengelolaBelumDiakhiri($pegawai)->isEmpty());

        // Pada TMT jabatan berakhir; sinkronisasi harian memperbarui data master.
        $this->travelTo($tmtBerakhir->copy()->addHour());
        $this->artisan('jabatan:sinkronkan')->assertSuccessful();
        $this->assertNull(Pegawai::findOrFail($this->pegawai->NIP)->jabatan_struktural_id);
    }

    public function test_kepegawaian_menolak_wajib_alasan_dan_pegawai_tidak_bisa_batal_setelahnya(): void
    {
        $tujuan = app(PengajuanGradeService::class)->opsiFungsional($this->pegawai)->first();
        $this->kirim(['jenis' => PengajuanGradeService::JENIS_FUNGSIONAL, 'jabatan_id' => $tujuan->id])->assertCreated();
        $usulan = UsulanJabatan::where('NIP', $this->pegawai->NIP)->latest('id')->firstOrFail();

        $this->actingAs($this->kepegawaian, 'sanctum')
            ->postJson("/api/kepegawaian/pengajuan-grade/{$usulan->id}/tolak", [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('catatan');

        $this->actingAs($this->kepegawaian, 'sanctum')
            ->postJson("/api/kepegawaian/pengajuan-grade/{$usulan->id}/tolak", ['catatan' => 'Nomor SK tidak sesuai berkas'])
            ->assertOk()
            ->assertJsonPath('data.status', 'ditolak_kepegawaian');

        $this->actingAs($this->akunPegawai, 'sanctum')
            ->postJson("/api/pegawai/kenaikan-grade/{$usulan->id}/batal")
            ->assertUnprocessable();
    }
}
