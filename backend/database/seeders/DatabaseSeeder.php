<?php

namespace Database\Seeders;

use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        $this->call([
            ParameterRemunerasiSeeder::class,
            MasterUnitKerjaSeeder::class,
            MasterGradeJabatanSeeder::class,
            DataUjiFiktif50PegawaiSeeder::class, // Sudah buat pegawai + akun lengkap
            AkunSeeder::class, // Hanya buat akun Verifikator & UPT
            // KepegawaianSeeder::class, // Skip - hanya untuk testing engine
        ]);
    }
}
