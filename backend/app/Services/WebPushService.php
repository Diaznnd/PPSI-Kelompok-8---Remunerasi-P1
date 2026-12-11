<?php

namespace App\Services;

use App\Models\LanggananPush;
use App\Models\Notifikasi;
use GuzzleHttp\Client;
use Illuminate\Support\Facades\Log;
use Minishlink\WebPush\Subscription;
use Minishlink\WebPush\WebPush;
use Throwable;

class WebPushService
{
    /**
     * Halaman notifikasi frontend per peran tujuan.
     *
     * @var array<string, string>
     */
    public const URL_PER_PERAN = [
        'pegawai' => '/pegawai/notifikasi',
        'kepegawaian' => '/kepegawaian/notifikasi',
        'bendahara' => '/bendahara/notifikasi',
        'verifikator' => '/verifikator/notifikasi',
        'penanggung_jawab' => '/pj-unit/notifikasi',
        'upt_remunerasi' => '/upt-remunerasi/notifikasi',
    ];

    public static function aktif(): bool
    {
        return filled(config('services.webpush.public_key')) && filled(config('services.webpush.private_key'));
    }

    public static function urlUntukPeran(?string $peran): string
    {
        return self::URL_PER_PERAN[strtolower((string) $peran)] ?? '/';
    }

    public function kirimNotifikasi(Notifikasi $notifikasi): int
    {
        return $this->kirimKeAkun($notifikasi->akun_id, [
            'judul' => $notifikasi->judul,
            'pesan' => $notifikasi->pesan,
            'url' => self::urlUntukPeran($notifikasi->peran_tujuan),
            'tag' => 'notifikasi-'.$notifikasi->id,
        ]);
    }

    /**
     * Kirim payload ke semua perangkat akun. Langganan yang kedaluwarsa dihapus.
     *
     * @param  array{judul: string, pesan: string, url: string, tag?: string}  $payload
     * @return int jumlah perangkat yang berhasil dikirimi
     */
    public function kirimKeAkun(int $akunId, array $payload): int
    {
        if (! self::aktif()) {
            return 0;
        }

        $langganan = LanggananPush::where('akun_id', $akunId)->get();
        if ($langganan->isEmpty()) {
            return 0;
        }

        try {
            $webPush = new WebPush([
                'VAPID' => [
                    'subject' => config('services.webpush.subject'),
                    'publicKey' => config('services.webpush.public_key'),
                    'privateKey' => config('services.webpush.private_key'),
                ],
            ], ['TTL' => 86400, 'urgency' => 'high'], new Client(['timeout' => 10, 'connect_timeout' => 5]));

            $json = json_encode($payload, JSON_UNESCAPED_UNICODE);
            foreach ($langganan as $l) {
                $webPush->queueNotification(Subscription::create([
                    'endpoint' => $l->endpoint,
                    'keys' => ['p256dh' => $l->kunci_p256dh, 'auth' => $l->kunci_auth],
                ]), $json);
            }

            $berhasil = 0;
            foreach ($webPush->flush() as $laporan) {
                if ($laporan->isSuccess()) {
                    $berhasil++;
                } elseif ($laporan->isSubscriptionExpired()) {
                    LanggananPush::where('endpoint_hash', hash('sha256', $laporan->getEndpoint()))->delete();
                } else {
                    Log::warning('Web push gagal: '.$laporan->getReason());
                }
            }

            return $berhasil;
        } catch (Throwable $e) {
            Log::warning('Web push error: '.$e->getMessage());

            return 0;
        }
    }
}
