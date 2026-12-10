<?php

namespace App\Console\Commands;

use App\Models\AuditLog;
use App\Models\HukumanDisiplin;
use App\Services\NotifikasiService;
use Illuminate\Console\Command;

/**
 * Ingatkan Kepegawaian meninjau jabatan pegawai setelah masa hukdis penurunan/pembebasan jabatan berakhir.
 * Sejak hari setelah tanggal berakhir, P1 kembali dihitung dari jabatan master pegawai.
 */
class IngatkanPemulihanJabatanHukdis extends Command
{
    protected $signature = 'hukdis:ingatkan-pemulihan';

    protected $description = 'Kirim pengingat peninjauan jabatan untuk hukuman disiplin penurunan/pembebasan jabatan yang telah berakhir';

    public function handle(): int
    {
        $daftar = HukumanDisiplin::with(['pegawai', 'jabatanAsal', 'jabatanTujuan'])
            ->perluTinjauPemulihan()
            ->whereNull('pemulihan_diingatkan_at')
            ->get();

        foreach ($daftar as $hukuman) {
            $pegawai = $hukuman->pegawai;
            if (! $pegawai?->unit_id) {
                continue;
            }

            $jabatanMaster = $pegawai->jabatanP1Tertinggi()?->nama_jabatan ?? 'jabatan di data master';
            NotifikasiService::kirimKeRole(
                'kepegawaian',
                (int) $pegawai->unit_id,
                'Masa Hukuman Disiplin Berakhir — Tinjau Jabatan',
                "Masa hukuman {$hukuman->jenis} atas {$pegawai->nama} (SK {$hukuman->nomor_sk}) berakhir "
                    .$hukuman->tanggal_berakhir->locale('id')->translatedFormat('j F Y')
                    .". P1 kembali dihitung dari {$jabatanMaster}. Bila jabatan setelah hukuman berbeda, ajukan usulan perubahan jabatan, lalu tandai sudah ditinjau di menu Hukuman Disiplin."
            );

            $hukuman->update(['pemulihan_diingatkan_at' => now()]);

            AuditLog::create([
                'NIP' => null,
                'unit_id' => $pegawai->unit_id,
                'aksi' => 'Pengingat Tinjau Jabatan Pasca Hukuman Disiplin',
                'objek_type' => 'HukumanDisiplin',
                'objek_id' => $hukuman->id,
                'nilai_sebelum' => ['jabatan_selama_hukuman' => $hukuman->jabatanTujuan?->nama_jabatan],
                'nilai_sesudah' => ['jabatan_master' => $jabatanMaster],
                'alasan' => 'Pengingat otomatis: masa hukuman berakhir',
                'dicatat_at' => now(),
            ]);
        }

        $this->info("Pengingat terkirim: {$daftar->count()} hukuman.");

        return self::SUCCESS;
    }
}
