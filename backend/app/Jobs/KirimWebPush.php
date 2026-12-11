<?php

namespace App\Jobs;

use App\Models\Notifikasi;
use App\Services\WebPushService;
use Illuminate\Foundation\Bus\Dispatchable;

/**
 * Dikirim setelah respons HTTP selesai (dispatchAfterResponse), sehingga tidak
 * memperlambat aksi pengguna dan tidak butuh queue worker.
 */
class KirimWebPush
{
    use Dispatchable;

    public function __construct(public int $notifikasiId) {}

    public function handle(WebPushService $webPush): void
    {
        $notifikasi = Notifikasi::find($this->notifikasiId);
        if ($notifikasi !== null) {
            $webPush->kirimNotifikasi($notifikasi);
        }
    }
}
