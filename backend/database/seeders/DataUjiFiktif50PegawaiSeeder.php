<?php

namespace Database\Seeders;

use App\Models\Akun;
use App\Models\Jabatan;
use App\Models\Pegawai;
use App\Models\RoleUnit;
use App\Models\UnitKerja;
use App\Models\UsulanJabatan;
use App\Services\JabatanP1Service;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DataUjiFiktif50PegawaiSeeder extends Seeder
{
    /**
     * Seed 50 pegawai fiktif per unit (FTI, FT, FEB, FK) untuk testing
     * Total: 200 pegawai dengan distribusi role per unit:
     * - 1 Penanggung Jawab
     * - 2 Bendahara
     * - 2 Kepegawaian
     * - 45 Pegawai biasa
     *
     * Plus 2 pegawai level universitas:
     * - 1 Verifikator
     * - 1 UPT Remunerasi
     */
    public function run(): void
    {
        $passwordHash = Hash::make('password123');

        // 1. Ambil 4 Unit Kerja Utama + UPT
        $unitFti = UnitKerja::where('nama', 'Fakultas Teknologi Informasi')->first();
        $unitFt = UnitKerja::where('nama', 'Fakultas Teknik')->first();
        $unitFeb = UnitKerja::where('nama', 'Fakultas Ekonomi dan Bisnis')->first();
        $unitFk = UnitKerja::where('nama', 'Fakultas Kedokteran')->first();
        $unitUpt = UnitKerja::where('nama', 'UPT Remunerasi')->first();

        if (! $unitFti || ! $unitFt || ! $unitFeb || ! $unitFk || ! $unitUpt) {
            $this->command->error('Unit kerja tidak lengkap! Pastikan MasterUnitKerjaSeeder sudah dijalankan.');

            return;
        }

        // 2. Ambil Master Jabatan dari database (sudah di-seed oleh MasterGradeJabatanSeeder)
        $jabatanDefs = [
            ['nama' => 'Kelompok Pelaksana Tk. 7 / Pengadministrasi Umum', 'jenis' => 'Tendik'],
            ['nama' => 'Pranata Komputer Ahli Pertama', 'jenis' => 'Tendik'],
            ['nama' => 'Asisten Ahli', 'jenis' => 'Dosen'],
            ['nama' => 'Lektor', 'jenis' => 'Dosen'],
            ['nama' => 'Lektor Kepala', 'jenis' => 'Dosen'],
            ['nama' => 'Pranata Komputer Ahli Madya', 'jenis' => 'Tendik'],
            ['nama' => 'Manajer Fakultas / Kepala Kantor Sekretariat', 'jenis' => 'Tendik'],
            ['nama' => 'Guru Besar / Profesor', 'jenis' => 'Dosen'],
        ];

        $jabatans = [];
        foreach ($jabatanDefs as $def) {
            $model = Jabatan::where('nama_jabatan', $def['nama'])->first();
            if (! $model) {
                $this->command->warn("Jabatan '{$def['nama']}' tidak ditemukan, skip...");

                continue;
            }
            $jabatans[] = [
                'model' => $model,
                'jenis' => $def['jenis'],
            ];
        }

        if (empty($jabatans)) {
            $this->command->error('Tidak ada jabatan yang ditemukan! Pastikan MasterGradeJabatanSeeder sudah dijalankan.');

            return;
        }

        $pangkatList = [
            'Penata Muda III/a',
            'Penata Muda Tk. I III/b',
            'Penata III/c',
            'Penata Tk. I III/d',
            'Pembina IV/a',
            'Pembina Tk. I IV/b',
        ];

        $namaDepanPool = [
            'Ahmad', 'Budi', 'Citra', 'Dewi', 'Eko', 'Fajar', 'Gita', 'Hadi', 'Indah', 'Joko',
            'Kartika', 'Lukman', 'Maya', 'Nugroho', 'Oki', 'Putri', 'Qori', 'Rahmat', 'Siti', 'Taufik',
            'Utami', 'Vina', 'Wahyu', 'Xaverius', 'Yuliana', 'Zainal', 'Andi', 'Bambang', 'Chairul', 'Dina',
            'Endang', 'Firman', 'Grace', 'Hendra', 'Irma', 'Jamal', 'Kurniawan', 'Lestari', 'Maulana', 'Nurul',
            'Oscar', 'Prasetyo', 'Ratna', 'Surya', 'Tri', 'Untung', 'Vera', 'Wulandari', 'Yusuf', 'Zulkifli',
        ];

        $namaBelakangPool = [
            'Pratama', 'Saputra', 'Wijaya', 'Kusuma', 'Santoso', 'Setiawan', 'Hidayat', 'Nugraha', 'Wibowo', 'Siregar',
            'Nasution', 'Lubis', 'Harahap', 'Gultom', 'Simanjuntak', 'Pasaribu', 'Tanjung', 'Chaniago', 'Koto', 'Piliang',
        ];

        // 3. Konfigurasi Unit untuk Seeding
        $unitConfigs = [
            ['unit' => $unitFti, 'slug' => 'fti', 'prefix' => '1981', 'pj' => 'Husnil Kamil, M.T.'],
            ['unit' => $unitFt,  'slug' => 'ft',  'prefix' => '1982', 'pj' => 'Devi Chandra, S.T., M.T., Ph.D.'],
            ['unit' => $unitFeb, 'slug' => 'feb', 'prefix' => '1983', 'pj' => "Dr. Annisaa' Rahman, S.E., M.Si."],
            ['unit' => $unitFk,  'slug' => 'fk',  'prefix' => '1984', 'pj' => 'Dr. dr. Noza Hilbertina, Sp.P.A., M.Biomed.'],
        ];

        $fixtureDir = storage_path('fixtures');
        if (! is_dir($fixtureDir)) {
            mkdir($fixtureDir, 0755, true);
        }

        $totalPegawai = 0;

        // 4. Seed 50 Pegawai per Unit
        foreach ($unitConfigs as $uIdx => $cfg) {
            /** @var UnitKerja $unit */
            $unit = $cfg['unit'];
            $slug = $cfg['slug'];
            $prefix = $cfg['prefix'];

            $csvLines = [];
            $csvLines[] = 'nip,nama,hari_kerja,hadir,tidak_hadir,cuti_tahunan,cuti_sakit,izin,s1,s2,s3,s4,s5,s6,pw1,pw2,pw3,pw4,pw5,pw6';

            for ($i = 0; $i < 50; $i++) {
                $nip = $prefix.sprintf('%02d', 1 + ($i % 12)).'201501'.sprintf('%04d', 1001 + $i);
                $nama = $namaDepanPool[$i].' '.$namaBelakangPool[($i + $uIdx * 3) % count($namaBelakangPool)];

                // Tentukan peran berdasarkan slot:
                // 0 => penanggung_jawab, 1..2 => bendahara, 3..4 => kepegawaian, 5..49 => pegawai
                $peran = 'pegawai';
                $username = $nip;

                if ($i === 0) {
                    $peran = 'penanggung_jawab';
                    $username = "pj.{$slug}";
                    // Nama asli Wakil Dekan II (bidang keuangan & SDM) dari situs resmi fakultas; NIP/NPWP/rekening tetap fiktif.
                    $nama = $cfg['pj'];
                } elseif ($i === 1 || $i === 2) {
                    $peran = 'bendahara';
                    $username = "bendahara{$i}.{$slug}";
                } elseif ($i === 3 || $i === 4) {
                    $peran = 'kepegawaian';
                    $kepegNo = $i - 2;
                    $username = "kepegawaian{$kepegNo}.{$slug}";
                }

                $jabInfo = $jabatans[$i % count($jabatans)];
                $statusPegawai = match (true) {
                    in_array($i, [8, 9], true) => 'PT',
                    in_array($i, [10, 20], true) => 'CPNS',
                    in_array($i, [12, 22], true) => 'CPT',
                    in_array($i, [18, 25], true) => 'PTT',
                    default => 'PNS',
                };
                $statusTubel = ($i === 15) ? 'tugas_belajar' : 'aktif';

                $pegawai = Pegawai::updateOrCreate(
                    ['NIP' => $nip],
                    [
                        'unit_id' => $unit->id,
                        'jabatan_id' => $jabInfo['model']->id,
                        'jabatan_fungsional_id' => $jabInfo['model']->id,
                        'grade_id' => $jabInfo['model']->kode_id,
                        'nama' => $nama,
                        'email' => strtolower(str_replace([' ', '.', '(', ')'], ['', '', '', ''], $username)).'@unand.ac.id',
                        'jenis' => $jabInfo['jenis'],
                        'status_kepegawaian' => $statusPegawai,
                        'status_tugas_belajar' => $statusTubel,
                        'pangkat_golongan' => $pangkatList[$i % count($pangkatList)],
                        'tmt' => '2024-01-01',
                        'npwp' => '08.'.sprintf('%03d', $i + 100 + $uIdx * 50).'.'.sprintf('%03d', 500 + $i).'.1-201.000',
                        'status_skp' => 92 + ($i % 9),
                        'no_rekening' => '01000'.sprintf('%08d', 12000000 + $uIdx * 1000 + $i),
                        'aktif' => true,
                    ]
                );

                $akun = Akun::updateOrCreate(
                    ['username' => $username],
                    [
                        'NIP' => $pegawai->NIP,
                        'password' => $passwordHash,
                        'peran' => $peran,
                        'aktif' => true,
                    ]
                );

                // Ikat role_unit sesuai peran (+ hak pegawai dasar untuk non-pegawai)
                RoleUnit::firstOrCreate(
                    [
                        'role_id' => $akun->id,
                        'unit_id' => $unit->id,
                        'peran' => $peran,
                    ],
                    [
                        'aktif' => true,
                    ]
                );

                // Non-pegawai juga punya hak pegawai
                if ($peran !== 'pegawai') {
                    RoleUnit::firstOrCreate(
                        [
                            'role_id' => $akun->id,
                            'unit_id' => $unit->id,
                            'peran' => 'pegawai',
                        ],
                        [
                            'aktif' => true,
                        ]
                    );
                }

                // Jabatan resmi awal (ditetapkan) agar perhitungan P1 langsung memiliki dasar grade
                UsulanJabatan::firstOrCreate(
                    [
                        'NIP' => $pegawai->NIP,
                        'jabatan_id' => $jabInfo['model']->id,
                    ],
                    [
                        'unit_id' => $unit->id,
                        'akun_id' => $akun->id,
                        'nomor_urutan' => 1,
                        'tanggal_berlaku' => '2026-01-01',
                        'status' => 'ditetapkan',
                        'jenis_perubahan' => 'Penetapan Awal',
                        'diajukan_at' => now()->subMonths(2),
                    ]
                );

                // Siapkan baris CSV absensi siap upload oleh kepegawaian
                $s1 = ($i % 8 === 1) ? 1 : 0;
                $pw1 = ($i % 9 === 2) ? 1 : 0;
                $cutiSakit = ($i % 12 === 3) ? 1 : 0;
                $hadir = 22 - $cutiSakit;

                $csvLines[] = sprintf(
                    '%s,"%s",22,%d,0,0,%d,0,%d,0,0,0,0,0,%d,0,0,0,0,0',
                    $pegawai->NIP,
                    str_replace('"', '""', $pegawai->nama),
                    $hadir,
                    $cutiSakit,
                    $s1,
                    $pw1
                );

                $totalPegawai++;
            }

            // Simpan CSV presensi untuk unit ini
            file_put_contents($fixtureDir."/presensi_50_pegawai_{$slug}.csv", implode("\n", $csvLines));
        }

        // 5. Seed Pegawai Level Universitas (Verifikator & UPT)
        $pegVerifikator = Pegawai::updateOrCreate(
            ['NIP' => '197801012005011001'],
            [
                'unit_id' => $unitUpt->id,
                'jabatan_id' => $jabatans[6]['model']->id, // Manajer Fakultas (Grade 13)
                'grade_id' => $jabatans[6]['model']->kode_id,
                'nama' => 'Drs. Andi Verifikator, M.M.',
                'email' => 'verifikator@unand.ac.id',
                'jenis' => 'Tendik',
                'status_kepegawaian' => 'PNS',
                'status_tugas_belajar' => 'aktif',
                'pangkat_golongan' => 'Pembina IV/a',
                'tmt' => '2024-01-01',
                'status_skp' => 98,
                'aktif' => true,
            ]
        );

        $pegUpt = Pegawai::updateOrCreate(
            ['NIP' => '197501012000031001'],
            [
                'unit_id' => $unitUpt->id,
                'jabatan_id' => $jabatans[6]['model']->id, // Manajer Fakultas (Grade 13)
                'grade_id' => $jabatans[6]['model']->kode_id,
                'nama' => 'Hendra Admin UPT, M.Kom.',
                'email' => 'upt@unand.ac.id',
                'jenis' => 'Tendik',
                'status_kepegawaian' => 'PNS',
                'status_tugas_belajar' => 'aktif',
                'pangkat_golongan' => 'Pembina Tk. I IV/b',
                'tmt' => '2024-01-01',
                'status_skp' => 99,
                'aktif' => true,
            ]
        );

        $totalPegawai += 2;

        // Jabatan pengelola (struktural/tugas tambahan) dicatat di riwayat tersendiri, bukan kolom fungsional.
        JabatanP1Service::normalisasiDariMaster();

        $this->command->info("✅ Berhasil seed {$totalPegawai} pegawai fiktif:");
        $this->command->info('   - 50 pegawai per unit (FTI, FT, FEB, FK) = 200 pegawai');
        $this->command->info('   - Distribusi per unit: 1 PJ, 2 Bendahara, 2 Kepegawaian, 45 Pegawai');
        $this->command->info('   - 2 pegawai level universitas (Verifikator & UPT)');
        $this->command->info("📂 File CSV presensi disimpan di: {$fixtureDir}");
        $this->command->info('🔐 Password default semua akun: password123');
    }
}
