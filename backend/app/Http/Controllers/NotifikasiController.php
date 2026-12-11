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

    private function normalizePeran(?string $peran): ?string
    {
        if ($peran === null || trim($peran) === '') {
            return null;
        }
        $p = strtolower(trim($peran));

        return match ($p) {
            'pj_unit', 'pj-unit', 'pj' => 'penanggung_jawab',
            'upt', 'upt-remunerasi' => 'upt_remunerasi',
            default => $p,
        };
    }

    private function isOperationalLegacyNotif(Notifikasi $n): bool
    {
        $teks = strtolower((string) $n->judul.' '.(string) $n->pesan);
        foreach ([
            'menunggu persetujuan',
            'menunggu verifikasi',
            'siap hitung',
            'untuk perhitungan',
            'dikirim ke verifikator',
            'pengajuan p1 baru',
            'pengajuan p1 unit',
            'pengajuan p1 ',
            'rekap presensi',
            'pengaduan absensi baru',
            'usulan jabatan',
            'hukuman disiplin',
        ] as $needle) {
            if (str_contains($teks, $needle)) {
                return true;
            }
        }

        return false;
    }

    private function matchesPeran(Notifikasi $n, ?string $peran): bool
    {
        if ($peran === null) {
            return true;
        }
        if ($n->peran_tujuan !== null && $n->peran_tujuan !== '') {
            return strtolower($n->peran_tujuan) === $peran;
        }

        // Fallback untuk data notifikasi lama sebelum kolom peran_tujuan ada
        if ($peran === 'pegawai') {
            return ! $this->isOperationalLegacyNotif($n);
        }

        return true;
    }

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $peranFilter = $this->normalizePeran($request->query('peran'));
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

        $rawItems = $query->orderByDesc('dibuat_at')
            ->orderByDesc('id')
            ->limit(120)
            ->get()
            ->filter(fn (Notifikasi $n) => $this->matchesPeran($n, $peranFilter))
            ->take(80);

        $items = $rawItems->map(function (Notifikasi $n) {
            $waktu = $n->dibuat_at ?? $n->created_at;
            $pesan = $n->pesan ?? '';
            $kategori = $this->inferKategori((string) $n->judul, $pesan);

            return [
                'id' => $n->id,
                'peran_tujuan' => $n->peran_tujuan,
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
            ->get()
            ->filter(fn (Notifikasi $n) => $this->matchesPeran($n, $peranFilter))
            ->count();

        return response()->json([
            'success' => true,
            'total' => $items->count(),
            'belum_dibaca' => $belumDibaca,
            'data' => $items->values(),
        ]);
    }

    /**
     * Ringkasan ringan untuk polling lonceng: jumlah belum dibaca dan id notifikasi terbaru.
     * Frontend memuat daftar lengkap hanya bila terbaru_id berubah.
     */
    public function ringkas(Request $request): JsonResponse
    {
        $akunId = $request->user()->id;

        return response()->json([
            'belum_dibaca' => Notifikasi::where('akun_id', $akunId)->where('dibaca', false)->count(),
            'terbaru_id' => (int) Notifikasi::where('akun_id', $akunId)->max('id'),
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
        $peranFilter = $this->normalizePeran($request->query('peran') ?? $request->input('peran'));

        if ($peranFilter !== null) {
            $ids = Notifikasi::where('akun_id', $user->id)
                ->where('dibaca', false)
                ->get()
                ->filter(fn (Notifikasi $n) => $this->matchesPeran($n, $peranFilter))
                ->pluck('id')
                ->all();

            if (! empty($ids)) {
                Notifikasi::whereIn('id', $ids)->update(['dibaca' => true]);
            }
        } else {
            Notifikasi::where('akun_id', $user->id)
                ->where('dibaca', false)
                ->update(['dibaca' => true]);
        }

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
