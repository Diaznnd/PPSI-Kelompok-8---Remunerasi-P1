<?php

namespace Tests\Feature;

use App\Models\Akun;
use App\Models\Grade;
use App\Models\HukumanDisiplin;
use App\Models\Jabatan;
use App\Models\Pegawai;
use App\Models\RoleUnit;
use App\Models\UnitKerja;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class HukumanDisiplinPersetujuanTest extends TestCase
{
    use DatabaseTransactions;

    private UnitKerja $unit;

    private Pegawai $pegawai;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');

        $this->unit = UnitKerja::create(['nama' => 'Unit Uji Hukdis '.uniqid(), 'jenis' => 'Fakultas', 'aktif' => true]);
        $this->pegawai = Pegawai::create([
            'NIP' => '1985'.random_int(10000000000000, 99999999999999),
            'nama' => 'Pegawai Uji Hukdis',
            'unit_id' => $this->unit->id,
            'jenis' => 'Tendik',
            'status_kepegawaian' => 'PNS',
            'aktif' => true,
        ]);
    }

    private function login(string $peran): void
    {
        $akun = Akun::create(['username' => $peran.'-'.uniqid(), 'password' => bcrypt('x'), 'peran' => $peran, 'aktif' => true]);
        RoleUnit::create(['role_id' => $akun->id, 'unit_id' => $this->unit->id, 'peran' => $peran, 'aktif' => true]);
        Sanctum::actingAs($akun, ['*']);
    }

    /**
     * @return array<string, mixed>
     */
    private function dataHukuman(array $tambahan = []): array
    {
        return $tambahan + [
            'NIP' => $this->pegawai->NIP,
            'tingkat' => 'Sedang',
            'jenis' => 'Pemotongan tunjangan kinerja/P1 sebesar 25% selama 6 bulan',
            'nomor_sk' => 'SK/'.uniqid(),
            'tanggal_mulai' => '2027-06-15',
            'tanggal_berakhir' => '2027-12-14',
        ];
    }

    private function buatHukuman(array $atribut): HukumanDisiplin
    {
        return HukumanDisiplin::create($atribut + [
            'NIP' => $this->pegawai->NIP,
            'nomor_sk' => 'SK/'.uniqid(),
            'status' => HukumanDisiplin::STATUS_DISETUJUI,
        ]);
    }

    public function test_hukuman_wajib_sk_dan_baru_berlaku_setelah_disetujui_pj_unit(): void
    {
        $this->login('kepegawaian');

        $this->post('/api/kepegawaian/hukuman', $this->dataHukuman(), ['Accept' => 'application/json'])
            ->assertStatus(422)
            ->assertJsonValidationErrors('sk');

        $this->post('/api/kepegawaian/hukuman', $this->dataHukuman([
            'sk' => UploadedFile::fake()->create('sk-hukdis.pdf', 100, 'application/pdf'),
        ]), ['Accept' => 'application/json'])->assertCreated();

        $hukuman = HukumanDisiplin::where('NIP', $this->pegawai->NIP)->firstOrFail();
        $this->assertSame(HukumanDisiplin::STATUS_MENUNGGU, $hukuman->status);
        Storage::disk('local')->assertExists($hukuman->sk_path);
        $this->assertNull(HukumanDisiplin::terberatUntukPeriode($this->pegawai->NIP, '2027-07'));

        $this->login('penanggung_jawab');
        $this->getJson('/api/pj-unit/hukuman-disiplin')->assertOk()->assertJsonPath('statistik.menunggu', 1);
        $this->get("/api/pj-unit/hukuman-disiplin/{$hukuman->id}/sk")->assertOk();
        $this->getJson("/api/pj-unit/hukuman-disiplin/{$hukuman->id}")
            ->assertOk()
            ->assertJsonPath('data.pegawai.nip', $this->pegawai->NIP)
            ->assertJsonPath('data.periode_terdampak.jumlah', 6)
            ->assertJsonPath('data.periode_terdampak.daftar.0', 'Juli 2027')
            ->assertJsonPath('data.riwayat_proses.0.aksi', 'Catat Hukuman Disiplin');
        $this->postJson("/api/pj-unit/hukuman-disiplin/{$hukuman->id}/setujui")->assertOk();

        $this->assertSame(HukumanDisiplin::STATUS_DISETUJUI, $hukuman->refresh()->status);
        $this->assertSame($hukuman->id, HukumanDisiplin::terberatUntukPeriode($this->pegawai->NIP, '2027-07')?->id);

        // Sudah disetujui: tidak bisa diubah, hanya dibatalkan dengan alasan
        $this->login('kepegawaian');
        $this->putJson("/api/kepegawaian/hukuman/{$hukuman->id}", ['tingkat' => 'Ringan'])->assertStatus(422);
        $this->postJson("/api/kepegawaian/hukuman/{$hukuman->id}/batalkan", ['alasan' => 'x'])->assertStatus(422);
        $this->postJson("/api/kepegawaian/hukuman/{$hukuman->id}/batalkan", ['alasan' => 'Salah input pegawai, SK milik pegawai lain.'])->assertOk();

        $this->assertSame(HukumanDisiplin::STATUS_DIBATALKAN, $hukuman->refresh()->status);
        $this->assertNull(HukumanDisiplin::terberatUntukPeriode($this->pegawai->NIP, '2027-07'));
    }

    public function test_hukuman_ditolak_pj_dapat_direvisi_dan_kembali_menunggu(): void
    {
        $hukuman = $this->buatHukuman([
            'tingkat' => 'sedang',
            'jenis' => 'Pemotongan tunjangan kinerja/P1 sebesar 25% selama 6 bulan',
            'tanggal_mulai' => '2027-06-01',
            'tanggal_berakhir' => '2027-11-30',
            'status' => HukumanDisiplin::STATUS_MENUNGGU,
            'sk_path' => 'hukuman-disiplin/sk.pdf',
        ]);

        $this->login('penanggung_jawab');
        $this->postJson("/api/pj-unit/hukuman-disiplin/{$hukuman->id}/tolak", [])->assertStatus(422)->assertJsonValidationErrors('alasan');
        $this->postJson("/api/pj-unit/hukuman-disiplin/{$hukuman->id}/tolak", ['alasan' => 'Tanggal TMT tidak sesuai SK terlampir.'])->assertOk();
        $this->assertSame(HukumanDisiplin::STATUS_DITOLAK, $hukuman->refresh()->status);

        $this->login('kepegawaian');
        $this->putJson("/api/kepegawaian/hukuman/{$hukuman->id}", ['tanggal_mulai' => '2027-07-01', 'tanggal_berakhir' => '2027-12-31'])->assertOk();
        $this->assertSame(HukumanDisiplin::STATUS_MENUNGGU, $hukuman->refresh()->status);
    }

    public function test_hukuman_dihitung_per_periode_dan_memakai_yang_terberat(): void
    {
        // Mulai 15 Juni selama 6 bulan: memotong periode Juli s.d. Desember (berlaku pada tanggal 1 bulan periode)
        $sedang = $this->buatHukuman([
            'tingkat' => 'sedang',
            'jenis' => 'Pemotongan tunjangan kinerja/P1 sebesar 25% selama 6 bulan',
            'tanggal_mulai' => '2027-06-15',
            'tanggal_berakhir' => '2027-12-14',
        ]);
        $this->assertNull(HukumanDisiplin::terberatUntukPeriode($this->pegawai->NIP, '2027-06'));
        $this->assertSame($sedang->id, HukumanDisiplin::terberatUntukPeriode($this->pegawai->NIP, '2027-07')?->id);
        $this->assertSame($sedang->id, HukumanDisiplin::terberatUntukPeriode($this->pegawai->NIP, '2027-12')?->id);
        $this->assertNull(HukumanDisiplin::terberatUntukPeriode($this->pegawai->NIP, '2028-01'));

        $this->buatHukuman([
            'tingkat' => 'ringan',
            'jenis' => 'Teguran tertulis',
            'tanggal_mulai' => '2027-08-01',
        ]);
        $this->assertSame($sedang->id, HukumanDisiplin::terberatUntukPeriode($this->pegawai->NIP, '2027-09')?->id);
    }

    public function test_hukdis_berat_turun_jabatan_tidak_memotong_tetapi_pemberhentian_memotong_penuh(): void
    {
        $parameter = ['ringan' => 0, 'sedang' => 25, 'berat' => 100];

        $turunJabatan = new HukumanDisiplin(['tingkat' => 'berat', 'jenis' => 'Penurunan jabatan setingkat lebih rendah selama 12 bulan']);
        $bebasJabatan = new HukumanDisiplin(['tingkat' => 'berat', 'jenis' => 'Pembebasan dari jabatannya menjadi jabatan pelaksana selama 12 bulan']);
        $berhenti = new HukumanDisiplin(['tingkat' => 'berat', 'jenis' => 'Pemberhentian dengan hormat tidak atas permintaan sendiri sebagai PNS']);

        $this->assertTrue($turunJabatan->isPerubahanJabatan());
        $this->assertSame(0.0, $turunJabatan->persenPotongan($parameter));
        $this->assertSame(0.0, $bebasJabatan->persenPotongan($parameter));
        $this->assertFalse($berhenti->isPerubahanJabatan());
        $this->assertSame(100.0, $berhenti->persenPotongan($parameter));
    }

    private function jabatan(string $nama, string $kategori, float $nilai): Jabatan
    {
        $grade = Grade::create(['kode_grade' => 'UJI-'.uniqid(), 'nilai' => $nilai, 'aktif' => true]);

        return Jabatan::create(['nama_jabatan' => $nama.' '.uniqid(), 'kategori' => $kategori, 'kode_id' => $grade->id]);
    }

    public function test_hukdis_turun_jabatan_wajib_jabatan_tujuan_dengan_grade_lebih_rendah(): void
    {
        $kasubbag = $this->jabatan('Kepala Subbagian Uji', 'pejabat_pengelola_tendik', 6000000);
        $setara = $this->jabatan('Kepala Urusan Uji', 'pejabat_pengelola_tendik', 6000000);
        $pelaksana = $this->jabatan('Pengadministrasi Uji', 'tendik_fungsional_pelaksana', 3000000);
        $this->pegawai->update(['jabatan_id' => $kasubbag->id]);

        $this->login('kepegawaian');
        $dasar = [
            'NIP' => $this->pegawai->NIP,
            'tingkat' => 'Berat',
            'jenis' => 'Pembebasan dari jabatannya menjadi jabatan pelaksana selama 12 bulan',
            'nomor_sk' => 'SK/'.uniqid(),
            'tanggal_mulai' => '2027-03-01',
            'tanggal_berakhir' => '2028-02-29',
            'sk' => UploadedFile::fake()->create('sk.pdf', 50, 'application/pdf'),
        ];

        $this->post('/api/kepegawaian/hukuman', $dasar, ['Accept' => 'application/json'])
            ->assertStatus(422)->assertJsonValidationErrors('jabatan_tujuan_id');
        $this->post('/api/kepegawaian/hukuman', $dasar + ['jabatan_tujuan_id' => $setara->id], ['Accept' => 'application/json'])
            ->assertStatus(422)->assertJsonValidationErrors('jabatan_tujuan_id');
        $this->post('/api/kepegawaian/hukuman', $dasar + ['jabatan_tujuan_id' => $pelaksana->id], ['Accept' => 'application/json'])
            ->assertCreated()
            ->assertJsonPath('data.jabatan_tujuan.id', $pelaksana->id)
            ->assertJsonPath('data.jabatan_asal.id', $kasubbag->id);
    }

    public function test_pengingat_tinjau_jabatan_setelah_masa_hukuman_berakhir(): void
    {
        $asal = $this->jabatan('Lektor Kepala Uji', 'dosen_fungsional', 8000000);
        $tujuan = $this->jabatan('Lektor Uji', 'dosen_fungsional', 6500000);
        $hukuman = $this->buatHukuman([
            'tingkat' => 'berat',
            'jenis' => 'Penurunan jabatan setingkat lebih rendah selama 12 bulan',
            'jabatan_asal_id' => $asal->id,
            'jabatan_tujuan_id' => $tujuan->id,
            'tanggal_mulai' => '2025-11-01',
            'tanggal_berakhir' => '2026-10-31',
        ]);

        Carbon::setTestNow('2026-12-10 07:00:00');
        $this->artisan('hukdis:ingatkan-pemulihan')->assertSuccessful();
        $this->assertNotNull($hukuman->refresh()->pemulihan_diingatkan_at);

        $this->login('kepegawaian');
        $this->getJson('/api/kepegawaian/hukuman')->assertOk()
            ->assertJsonPath('data.0.perlu_tinjau_pemulihan', true);
        $this->postJson("/api/kepegawaian/hukuman/{$hukuman->id}/tinjau-pemulihan", ['catatan' => 'Dikembalikan ke Lektor Kepala sesuai keputusan PPK.'])
            ->assertOk()
            ->assertJsonPath('data.perlu_tinjau_pemulihan', false);
        $this->postJson("/api/kepegawaian/hukuman/{$hukuman->id}/tinjau-pemulihan")->assertStatus(422);

        Carbon::setTestNow();
    }

    public function test_generate_dan_hapus_data_uji_hukdis_di_lokal(): void
    {
        $tinggi = $this->jabatan('Kepala Subbagian Uji', 'pejabat_pengelola_tendik', 9000000);
        $this->jabatan('Pengadministrasi Uji', 'tendik_fungsional_pelaksana', 1000);
        $this->pegawai->update(['jabatan_id' => $tinggi->id]);
        foreach (range(1, 4) as $i) {
            Pegawai::create([
                'NIP' => '1986'.random_int(10000000000000, 99999999999999),
                'nama' => "Pegawai Uji {$i}",
                'unit_id' => $this->unit->id,
                'jenis' => 'Tendik',
                'status_kepegawaian' => 'PNS',
                'aktif' => true,
                'jabatan_id' => $i <= 2 ? $tinggi->id : null,
            ]);
        }

        $this->login('kepegawaian');
        $this->postJson('/api/kepegawaian/hukuman-uji/generate')->assertCreated()->assertJsonCount(5, 'dibuat');

        $ujiUnit = fn () => HukumanDisiplin::where('nomor_sk', 'like', 'UJI-HUKDIS-%')
            ->whereHas('pegawai', fn ($q) => $q->where('unit_id', $this->unit->id));
        $uji = $ujiUnit()->get();
        $this->assertCount(5, $uji);
        $this->assertSame(1, $uji->where('status', HukumanDisiplin::STATUS_DITOLAK)->count());
        $this->assertNotNull($uji->firstWhere('jenis', 'Pembebasan dari jabatannya menjadi jabatan pelaksana selama 12 bulan')?->pemulihan_diingatkan_at);

        $this->deleteJson('/api/kepegawaian/hukuman-uji')->assertOk();
        $this->assertSame(0, $ujiUnit()->count());
    }
}
