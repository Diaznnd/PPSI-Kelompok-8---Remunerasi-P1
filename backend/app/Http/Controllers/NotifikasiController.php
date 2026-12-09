<?php

namespace App\Http\Controllers;

use App\Models\Notifikasi;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotifikasiController extends Controller
{
    private function inferKategori(string $judul, string $pesan): string
    {
        $teks = strtolower($judul.' '.$pesan);
        if (str_contains($teks, 'presensi') || str_contains($teks, 'absen')) {
            return 'Presensi';
        }
        if (str_contains($teks, 'pengaduan') || str_contains($teks, 'eskalasi')) {
            return 'Pengaduan';
        }
        if (str_contains($teks, 'jabatan') || str_contains($teks, 'grade') || str_contains($teks, 'sk ')) {
            return 'Usulan Jabatan';
        }
        if (str_contains($teks, 'amprah') || str_contains($teks, 'slip')) {
            return 'Amprah & Slip';
        }
        if (str_contains($teks, 'pengajuan') || str_contains($teks, 'p1') || str_contains($teks, 'verifikasi')) {
            return 'Pengajuan P1';
        }

        return 'Sistem';
    }

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = Notifikasi::where('akun_id', $user->id);

        if ($request->query('status') === 'belum_dibaca') {
            $query->where('dibaca', false);
        } elseif ($request->query('status') === 'sudah_dibaca') {
            $query->where('dibaca', true);
        }

        if ($request->filled('q')) {
            $q = trim((string) $request->query('q'));
            $query->where(function ($sub) use ($q) {
                $sub->where('judul', 'like', "%{$q}%")
                    ->orWhere('pesan', 'like', "%{$q}%");
            });
        }

        $items = $query->orderByDesc('dibuat_at')
            ->orderByDesc('id')
            ->limit(80)
            ->get()
            ->map(function (Notifikasi $n) {
                $waktu = $n->dibuat_at ?? $n->created_at;
                $pesan = $n->pesan ?? '';
                $kategori = $this->inferKategori((string) $n->judul, $pesan);

                return [
                    'id' => $n->id,
                    'kategori' => $kategori,
                    'judul' => $n->judul,
                    'pesan' => $pesan,
                    'dibaca' => (bool) $n->dibaca,
                    'waktu' => $waktu?->locale('id')->translatedFormat('d M Y, H:i').' WIB',
                    'waktu_relatif' => $waktu?->locale('id')->diffForHumans() ?? '-',
                ];
            });

        if ($request->filled('kategori') && $request->query('kategori') !== 'Semua') {
            $kat = $request->query('kategori');
            $items = $items->filter(fn ($item) => $item['kategori'] === $kat)->values();
        }

        $belumDibaca = Notifikasi::where('akun_id', $user->id)
            ->where('dibaca', false)
            ->count();

        return response()->json([
            'success' => true,
            'total' => $items->count(),
            'belum_dibaca' => $belumDibaca,
            'data' => $items->values(),
        ]);
    }

    public function markAsRead(Request $request, string $id): JsonResponse
    {
        $user = $request->user();
        $notifikasi = Notifikasi::where('akun_id', $user->id)->findOrFail($id);
        $notifikasi->dibaca = true;
        $notifikasi->save();

        return response()->json([
            'success' => true,
            'message' => 'Notifikasi ditandai sudah dibaca.',
        ]);
    }

    public function markAllAsRead(Request $request): JsonResponse
    {
        $user = $request->user();
        Notifikasi::where('akun_id', $user->id)
            ->where('dibaca', false)
            ->update(['dibaca' => true]);

        return response()->json([
            'success' => true,
            'message' => 'Semua notifikasi ditandai sudah dibaca.',
        ]);
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        $user = $request->user();
        $notifikasi = Notifikasi::where('akun_id', $user->id)->findOrFail($id);
        $notifikasi->delete();

        return response()->json([
            'success' => true,
            'message' => 'Notifikasi berhasil dihapus.',
        ]);
    }
}
