<?php

namespace Database\Seeders;

use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    public function run(): void
    {
        $this->call([
            ParameterRemunerasiSeeder::class,
            MasterUnitKerjaSeeder::class,
            MasterGradeJabatanSeeder::class,
            DataUjiFiktif50PegawaiSeeder::class,
            AkunSeeder::class,
        ]);
    }
}
