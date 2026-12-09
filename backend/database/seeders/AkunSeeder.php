<?php

namespace Database\Seeders;

use App\Models\Akun;
use App\Models\Pegawai;
use App\Models\RoleUnit;
use App\Models\UnitKerja;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class AkunSeeder extends Seeder
{
    /**
     * Seed akun Verifikator & UPT Remunerasi (level universitas)
     * Akun pegawai per-unit sudah dibuat oleh PegawaiRoleSeeder
     */
    public function run(): void
    {
        $passwordHash = Hash::make('password123');

        // Unit UPT Remunerasi untuk admin UPT & Verifikator
        $unitUpt = UnitKerja::where('nama', 'UPT Remunerasi')->first();

        if (! $unitUpt) {
            $this->command->warn('Unit UPT Remunerasi tidak ditemukan. Pastikan MasterUnitKerjaSeeder sudah dijalankan.');

            return;
        }

        // 1. Akun Verifikator Universitas (scope: seluruh universitas, unit_id = NULL)
        $pegVerifikator = Pegawai::where('NIP', '197801012005011001')->first();

        if (! $pegVerifikator) {
            $this->command->warn('Pegawai Verifikator (NIP: 197801012005011001) tidak ditemukan dalam database.');
        } else {
            $akunVerif = Akun::updateOrCreate(
                ['username' => 'verifikator'],
                [
                    'NIP' => $pegVerifikator->NIP,
                    'password' => $passwordHash,
                    'peran' => 'verifikator',
                    'aktif' => true,
                ]
            );

            RoleUnit::firstOrCreate(
                [
                    'role_id' => $akunVerif->id,
                    'peran' => 'verifikator',
                ],
                [
                    'unit_id' => null, // Verifikator scope universitas
                    'aktif' => true,
                ]
            );

            $this->command->info('✅ Akun Verifikator (username: verifikator) berhasil dibuat');
        }

        // 2. Akun UPT Remunerasi
        $pegUpt = Pegawai::where('NIP', '197501012000031001')->first();

        if (! $pegUpt) {
            $this->command->warn('Pegawai UPT Remunerasi (NIP: 197501012000031001) tidak ditemukan dalam database.');
        } else {
            $akunUpt = Akun::updateOrCreate(
                ['username' => 'upt'],
                [
                    'NIP' => $pegUpt->NIP,
                    'password' => $passwordHash,
                    'peran' => 'upt_remunerasi',
                    'aktif' => true,
                ]
            );

            RoleUnit::firstOrCreate(
                [
                    'role_id' => $akunUpt->id,
                    'peran' => 'upt_remunerasi',
                ],
                [
                    'unit_id' => $unitUpt->id,
                    'aktif' => true,
                ]
            );

            $this->command->info('✅ Akun UPT Remunerasi (username: upt) berhasil dibuat');
        }

        $this->command->info('📝 Akun level universitas (Verifikator & UPT) selesai di-seed');
        $this->command->info('🔐 Password default: password123');
    }
}
