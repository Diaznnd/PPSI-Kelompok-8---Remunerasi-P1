<?php

namespace App\Console\Commands;

use App\Models\Pegawai;
use App\Models\PegawaiJabatanPengelola;
use App\Services\JabatanP1Service;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

#[Signature('jabatan:sinkronkan {--hari=7 : Rentang hari ke belakang untuk TMT mulai/berakhir yang diperiksa}')]
#[Description('Selaraskan data master pegawai dengan jabatan pengelola yang mulai/berakhir sesuai TMT')]
class SinkronkanJabatanPegawai extends Command
{
    public function handle(): int
    {
        $dari = now()->subDays(max(1, (int) $this->option('hari')))->toDateString();
        $sampai = now()->toDateString();

        $nip = PegawaiJabatanPengelola::query()
            ->where(fn ($q) => $q->whereBetween('tmt_selesai', [$dari, $sampai])->orWhereBetween('tmt_mulai', [$dari, $sampai]))
            ->distinct()
            ->pluck('NIP');

        Pegawai::whereIn('NIP', $nip)->get()->each(fn (Pegawai $p) => JabatanP1Service::sinkronkanMaster($p));

        $this->info("Disinkronkan: {$nip->count()} pegawai.");

        return self::SUCCESS;
    }
}
