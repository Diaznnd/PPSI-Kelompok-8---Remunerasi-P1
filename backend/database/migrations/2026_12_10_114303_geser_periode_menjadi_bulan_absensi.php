<?php

use App\Services\PeriodeLockService;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Definisi periode berubah: dari "bulan pencairan P1" menjadi "bulan absensi yang diolah".
 * Data lama (periode = bulan pencairan) digeser mundur satu bulan agar tetap menunjuk absensi yang sama.
 */
return new class extends Migration
{
    /**
     * @var list<string>
     */
    private array $tabel = ['presensi_report', 'pengajuan_p1', 'hasil_perhitungan', 'pengaduan'];

    public function up(): void
    {
        $this->geser(-1);
    }

    public function down(): void
    {
        $this->geser(1);
    }

    private function geser(int $bulan): void
    {
        $interval = $bulan < 0 ? 'DATE_SUB' : 'DATE_ADD';
        $urutan = $bulan < 0 ? 'ASC' : 'DESC';
        $jumlahDigeser = 0;

        foreach ($this->tabel as $tabel) {
            if (! DB::getSchemaBuilder()->hasColumn($tabel, 'periode')) {
                continue;
            }

            // Urutan baris menjaga indeks unik (unit_id, periode) tidak bentrok selama pergeseran.
            $jumlahDigeser += DB::update("UPDATE `{$tabel}`
                SET periode = DATE_FORMAT({$interval}(STR_TO_DATE(CONCAT(periode, '-01'), '%Y-%m-%d'), INTERVAL 1 MONTH), '%Y-%m')
                WHERE periode REGEXP '^[0-9]{4}-[0-9]{2}$'
                ORDER BY periode {$urutan}");
        }

        // Database kosong (mis. migrate:fresh): tidak ada data lama, jadi pengaturan periode tidak ikut digeser.
        if ($jumlahDigeser === 0) {
            return;
        }

        $geserKode = fn (string $kode): string => Carbon::createFromFormat('Y-m-d', $kode.'-01')
            ->addMonthsNoOverflow($bulan)
            ->format('Y-m');

        $baris = DB::table('konfigurasi_sistem')->where('kunci', 'periode_aktif')->first();
        if ($baris) {
            $nilai = json_decode((string) $baris->nilai, true);
            if (is_array($nilai) && preg_match('/^\d{4}-\d{2}$/', (string) ($nilai['v'] ?? ''))) {
                $nilai['v'] = $geserKode($nilai['v']);
                DB::table('konfigurasi_sistem')->where('kunci', 'periode_aktif')->update(['nilai' => json_encode($nilai)]);
            }
        }

        $overrides = Cache::get(PeriodeLockService::CACHE_KEY, []);
        if (is_array($overrides) && $overrides !== []) {
            $baru = [];
            foreach ($overrides as $kode => $aksi) {
                $baru[preg_match('/^\d{4}-\d{2}$/', (string) $kode) ? $geserKode((string) $kode) : $kode] = $aksi;
            }
            Cache::forever(PeriodeLockService::CACHE_KEY, $baru);
        }
    }
};
