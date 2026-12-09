<?php

namespace Database\Seeders;

use App\Http\Controllers\PjUnit\PjUnitController;
use App\Models\Pegawai;
use App\Models\UnitKerja;
use Illuminate\Database\Seeder;
use Illuminate\Http\Request;

class KepegawaianSeeder extends Seeder
{
    public function run(): void
    {
        $fti = UnitKerja::where('nama', 'Fakultas Teknologi Informasi')->first();

        if (! $fti) {
            $this->command->warn('Unit FTI tidak ditemukan. Skip KepegawaianSeeder.');

            return;
        }

        // Ambil 10 pegawai pertama FTI dari DataUjiFiktif50PegawaiSeeder untuk testing
        $pegawaiFti = Pegawai::where('unit_id', $fti->id)
            ->orderBy('NIP')
            ->take(10)
            ->get();

        if ($pegawaiFti->count() < 10) {
            $this->command->warn('Pegawai FTI kurang dari 10. Pastikan DataUjiFiktif50PegawaiSeeder sudah dijalankan.');

            return;
        }

        // Jalankan sinkronisasi HasilPerhitungan & Amprah untuk 10 pegawai sampel
        $pjController = new PjUnitController;
        $pjController->ujiSilangEngineP1(new Request(['periode' => '2026-10']));

        $this->command->info('✅ KepegawaianSeeder selesai - Uji silang engine P1 untuk 10 pegawai FTI');
    }
}
