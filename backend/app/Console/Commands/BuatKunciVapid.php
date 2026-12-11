<?php

namespace App\Console\Commands;

use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Minishlink\WebPush\VAPID;

#[Signature('webpush:vapid {--tulis : Tulis langsung ke file .env alih-alih menampilkannya}')]
#[Description('Membuat pasangan kunci VAPID untuk Web Push')]
class BuatKunciVapid extends Command
{
    public function handle(): int
    {
        $kunci = VAPID::createVapidKeys();

        if (! $this->option('tulis')) {
            $this->line('VAPID_PUBLIC_KEY='.$kunci['publicKey']);
            $this->line('VAPID_PRIVATE_KEY='.$kunci['privateKey']);
            $this->comment('Salin ke .env / variables hosting. Jangan commit kunci privat.');

            return self::SUCCESS;
        }

        $path = base_path('.env');
        $isi = is_file($path) ? (string) file_get_contents($path) : '';
        foreach (['VAPID_PUBLIC_KEY' => $kunci['publicKey'], 'VAPID_PRIVATE_KEY' => $kunci['privateKey']] as $nama => $nilai) {
            $baris = $nama.'='.$nilai;
            $isi = preg_match("/^{$nama}=.*$/m", $isi)
                ? (string) preg_replace("/^{$nama}=.*$/m", $baris, $isi)
                : rtrim($isi).PHP_EOL.$baris.PHP_EOL;
        }
        file_put_contents($path, $isi);
        $this->info('Kunci VAPID ditulis ke .env.');

        return self::SUCCESS;
    }
}
