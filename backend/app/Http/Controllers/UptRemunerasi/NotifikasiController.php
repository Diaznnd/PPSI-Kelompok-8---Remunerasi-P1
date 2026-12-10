<?php

namespace App\Http\Controllers\UptRemunerasi;

use App\Http\Controllers\Controller;
use App\Models\Notifikasi;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotifikasiController extends Controller
{
    protected function authorizeUpt(Request $request): void
    {
        $user = $request->user();
        if (!$user || !$user->hasRole('upt_remunerasi')) {
            abort(403, 'Akses ditolak: Anda tidak memiliki wewenang sebagai UPT Remunerasi.');
        }
    }

    /**
     * Daftar notifikasi untuk UPT Remunerasi
     */
    public function index(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $user = $request->user();

        $query = Notifikasi::where('akun_id', $user->id);

        // Filter berdasarkan status baca
        if ($request->filled('status')) {
            $status = $request->query('status');
            if ($status === 'belum_dibaca') {
                $query->where('dibaca', false);
            } elseif ($status === 'sudah_dibaca') {
                $query->where('dibaca', true);
            }
        }

        // Filter berdasarkan kata kunci judul/kategori
        if ($request->filled('kategori') && $request->query('kategori') !== 'Semua') {
            $kat = $request->query('kategori');
            $query->where(function ($q) use ($kat) {
                $q->where('judul', 'like', "%{$kat}%")
                    ->orWhere('pesan', 'like', "%{$kat}%");
            });
        }

        $notifikasi = $query->orderByDesc('dibuat_at')
            ->orderByDesc('id')
            ->limit(50)
            ->get()
            ->map(function ($n) {
                $waktu = $n->dibuat_at ?? $n->created_at;
                return [
                    'id' => $n->id,
                    'kategori' => 'Sistem',
                    'judul' => $n->judul,
                    'isi' => $n->pesan ?? '',
                    'pesan' => $n->pesan ?? '',
                    'dibaca' => (bool) $n->dibaca,
                    'waktu' => $waktu?->translatedFormat('d F Y, H:i') ?? '-',
                    'waktu_relatif' => $waktu?->diffForHumans() ?? '-',
                ];
            });

        $belumDibaca = Notifikasi::where('akun_id', $user->id)
            ->where('dibaca', false)
            ->count();

        return response()->json([
            'success' => true,
            'total' => $notifikasi->count(),
            'belum_dibaca' => $belumDibaca,
            'data' => $notifikasi,
        ]);
    }

    /**
     * Tandai notifikasi sebagai dibaca
     */
    public function markAsRead(Request $request, string $id): JsonResponse
    {
        $this->authorizeUpt($request);

        $notifikasi = Notifikasi::findOrFail($id);

        $user = $request->user();
        if ((int) $notifikasi->akun_id !== (int) $user->id) {
            abort(403, 'Notifikasi ini bukan milik Anda.');
        }

        $notifikasi->dibaca = true;
        $notifikasi->save();

        return response()->json([
            'success' => true,
            'message' => 'Notifikasi ditandai sebagai dibaca.',
        ]);
    }

    /**
     * Tandai semua notifikasi sebagai dibaca
     */
    public function markAllAsRead(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $user = $request->user();

        $updated = Notifikasi::where('akun_id', $user->id)
            ->where('dibaca', false)
            ->update([
                'dibaca' => true,
            ]);

        return response()->json([
            'success' => true,
            'message' => $updated . ' notifikasi ditandai sebagai dibaca.',
            'jumlah' => $updated,
        ]);
    }

    /**
     * Hapus notifikasi
     */
    public function destroy(Request $request, string $id): JsonResponse
    {
        $this->authorizeUpt($request);

        $notifikasi = Notifikasi::findOrFail($id);

        $user = $request->user();
        if ((int) $notifikasi->akun_id !== (int) $user->id) {
            abort(403, 'Notifikasi ini bukan milik Anda.');
        }

        $notifikasi->delete();

        return response()->json([
            'success' => true,
            'message' => 'Notifikasi berhasil dihapus.',
        ]);
    }

    /**
     * Kirim notifikasi broadcast ke target pengguna
     */
    public function broadcast(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $validated = $request->validate([
            'judul' => 'required|string|max:200',
            'isi' => 'required|string|max:1000',
            'kategori' => 'nullable|string|max:50',
            'target' => 'required|string|in:semua,bendahara,pegawai',
        ]);

        if ($validated['target'] === 'bendahara') {
            $targetAkunIds = \App\Models\Akun::where('aktif', true)
                ->where(function ($q) {
                    $q->where('peran', 'bendahara')
                        ->orWhereHas('roleUnits', fn ($ru) => $ru->where('peran', 'bendahara')->where('aktif', true));
                })
                ->pluck('id')
                ->toArray();
        } elseif ($validated['target'] === 'pegawai') {
            $targetAkunIds = \App\Models\Akun::where('aktif', true)
                ->whereNotNull('NIP')
                ->pluck('id')
                ->toArray();
        } else {
            $targetAkunIds = \App\Models\Akun::where('aktif', true)->pluck('id')->toArray();
        }

        $peranTujuan = match ($validated['target']) {
            'bendahara' => 'bendahara',
            'pegawai' => 'pegawai',
            default => null,
        };

        $now = now();
        foreach ($targetAkunIds as $akunId) {
            Notifikasi::create([
                'akun_id' => $akunId,
                'peran_tujuan' => $peranTujuan,
                'judul' => $validated['judul'],
                'pesan' => $validated['isi'],
                'dibaca' => false,
                'dibuat_at' => $now,
            ]);
        }

        return response()->json([
            'success' => true,
            'message' => 'Notifikasi broadcast berhasil dikirim.',
            'target' => $validated['target'],
            'jumlah_penerima' => count($targetAkunIds),
        ]);
    }
}
