<?php

namespace Database\Seeders;

use App\Models\ParameterRemunerasi;
use Illuminate\Database\Seeder;

class PresensiTestDataSeeder extends Seeder
{
    /**
     * Seed parameter remunerasi untuk jam kerja standar
     */
    public function run(): void
    {
        $this->command->info('Seeding parameter jam kerja...');

        // Jam kerja standar
        ParameterRemunerasi::firstOrCreate(
            ['kode' => 'JAM_KERJA_MASUK'],
            [
                'nama' => 'Jam Kerja Masuk Standar',
                'kategori' => 'presensi',
                'nilai' => null,
                'satuan' => null,
                'keterangan' => 'Jam masuk standar untuk perhitungan keterlambatan',
                'berlaku_mulai' => now(),
                'berlaku_sampai' => null,
                'dasar_hukum' => 'Peraturan Rektor',
                'jam_kerja_masuk' => '07:30:00',
            ]
        );

        ParameterRemunerasi::firstOrCreate(
            ['kode' => 'JAM_KERJA_PULANG'],
            [
                'nama' => 'Jam Kerja Pulang Standar',
                'kategori' => 'presensi',
                'nilai' => null,
                'satuan' => null,
                'keterangan' => 'Jam pulang standar untuk perhitungan pulang cepat',
                'berlaku_mulai' => now(),
                'berlaku_sampai' => null,
                'dasar_hukum' => 'Peraturan Rektor',
                'jam_kerja_pulang' => '16:00:00',
            ]
        );

        ParameterRemunerasi::firstOrCreate(
            ['kode' => 'TOLERANSI_TERLAMBAT'],
            [
                'nama' => 'Toleransi Keterlambatan',
                'kategori' => 'presensi',
                'nilai' => null,
                'satuan' => null,
                'keterangan' => 'Toleransi keterlambatan dalam menit (untuk warning UI)',
                'berlaku_mulai' => now(),
                'berlaku_sampai' => null,
                'dasar_hukum' => 'Peraturan Rektor',
                'toleransi_terlambat_menit' => 15,
            ]
        );

        ParameterRemunerasi::firstOrCreate(
            ['kode' => 'TOLERANSI_PULANG_CEPAT'],
            [
                'nama' => 'Toleransi Pulang Cepat',
                'kategori' => 'presensi',
                'nilai' => null,
                'satuan' => null,
                'keterangan' => 'Toleransi pulang cepat dalam menit (untuk warning UI)',
                'berlaku_mulai' => now(),
                'berlaku_sampai' => null,
                'dasar_hukum' => 'Peraturan Rektor',
                'toleransi_pulang_cepat_menit' => 15,
            ]
        );

        $this->command->info('✓ Parameter jam kerja berhasil di-seed');
        $this->command->info('  - Jam Masuk: 07:30');
        $this->command->info('  - Jam Pulang: 16:00');
        $this->command->info('  - Toleransi Terlambat: 15 menit');
        $this->command->info('  - Toleransi Pulang Cepat: 15 menit');
    }
}
