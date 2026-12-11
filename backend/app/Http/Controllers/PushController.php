<?php

namespace App\Http\Controllers;

use App\Models\LanggananPush;
use App\Services\WebPushService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class PushController extends Controller
{
    /**
     * Kunci publik VAPID untuk pushManager.subscribe di browser.
     */
    public function kunci(): JsonResponse
    {
        return response()->json([
            'aktif' => WebPushService::aktif(),
            'public_key' => WebPushService::aktif() ? config('services.webpush.public_key') : null,
        ]);
    }

    public function simpan(Request $request): JsonResponse
    {
        $data = $request->validate([
            'endpoint' => ['required', 'url:https', 'max:2000'],
            'keys.p256dh' => ['required', 'string', 'max:255'],
            'keys.auth' => ['required', 'string', 'max:255'],
        ]);

        LanggananPush::updateOrCreate(
            ['endpoint_hash' => hash('sha256', $data['endpoint'])],
            [
                'akun_id' => $request->user()->id,
                'endpoint' => $data['endpoint'],
                'kunci_p256dh' => $data['keys']['p256dh'],
                'kunci_auth' => $data['keys']['auth'],
                'user_agent' => Str::limit((string) $request->userAgent(), 250, ''),
            ],
        );

        return response()->json(['message' => 'Notifikasi perangkat diaktifkan.']);
    }

    public function hapus(Request $request): JsonResponse
    {
        $data = $request->validate(['endpoint' => ['required', 'string', 'max:2000']]);

        LanggananPush::where('akun_id', $request->user()->id)
            ->where('endpoint_hash', hash('sha256', $data['endpoint']))
            ->delete();

        return response()->json(['message' => 'Notifikasi perangkat dinonaktifkan.']);
    }

    public function uji(Request $request, WebPushService $webPush): JsonResponse
    {
        $terkirim = $webPush->kirimKeAkun($request->user()->id, [
            'judul' => 'Uji Notifikasi SIREMUN',
            'pesan' => 'Notifikasi perangkat sudah aktif.',
            'url' => '/',
            'tag' => 'uji-notifikasi',
        ]);

        return response()->json(['terkirim' => $terkirim]);
    }
}
