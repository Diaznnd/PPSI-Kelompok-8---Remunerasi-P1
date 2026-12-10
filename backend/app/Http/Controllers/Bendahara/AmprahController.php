<?php

namespace App\Http\Controllers\Bendahara;

use App\Http\Controllers\Controller;
use App\Models\Amprah;
use App\Models\PengajuanP1;
use App\Models\RoleUnit;
use App\Models\UnitKerja;
use App\Services\AmprahDokumenService;
use App\Services\PeriodeLockService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AmprahController extends Controller
{
    /**
     * Dapatkan unit kerja aktif milik bendahara (Isolasi Unit Kerja Ketat)
     */
    protected function getBendaharaUnit($user): ?UnitKerja
    {
        $roleUnit = RoleUnit::where('role_id', $user->id)
            ->where('peran', 'bendahara')
            ->where('aktif', true)
            ->first();

        if (! $roleUnit || ! $roleUnit->unit_id) {
            return null;
        }

        return UnitKerja::find($roleUnit->unit_id);
    }

    /**
     * Daftar dokumen amprah P1 untuk unit kerja bendahara
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $unit = $this->getBendaharaUnit($user);

        if (! $unit) {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }

        $pengajuanIds = PengajuanP1::where('unit_id', $unit->id)->pluck('id');

        $amprahList = Amprah::with('pengajuanP1')
            ->whereIn('pengajuan_id', $pengajuanIds)
            ->orderByDesc('tanggal_terbit')
            ->get();

        $formatted = $amprahList->map(fn ($a) => [
            'id' => (string) $a->id,
            'periode' => $this->formatPeriodeLabel((string) ($a->pengajuanP1?->periode ?? PeriodeLockService::periodeBerjalan())),
            'nomor' => $a->nomor_amprah ?? '—',
            'kelompok' => $a->kelompok ?? 'Semua Pegawai',
            'jumlah' => (int) ($a->jumlah_pegawai ?? 0),
            'bruto' => (float) ($a->total_bruto ?? 0),
            'terbit' => $a->tanggal_terbit?->translatedFormat('d F Y') ?? '—',
            'tersedia' => in_array($a->status, ['terbit', 'dibayar']),
        ]);

        return response()->json([
            'unit' => [
                'id' => $unit->id,
                'nama' => $unit->nama,
            ],
            'data' => $formatted,
        ]);
    }

    /**
     * Detail satu dokumen amprah beserta daftar pegawai penerima
     */
    public function show(Request $request, string $id, AmprahDokumenService $dokumen): JsonResponse
    {
        $unit = $this->getBendaharaUnit($request->user());

        if (! $unit) {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }

        $amprah = $this->amprahUnit($id, $unit->id);
        if (! $amprah) {
            return response()->json(['message' => 'Dokumen amprah tidak ditemukan pada unit Anda.'], 404);
        }

        return response()->json($dokumen->susunDokumen($amprah, $unit->id));
    }

    /**
     * Unduh Excel amprah (format Rekapitulasi Pengurangan, sama dengan UPT Remunerasi)
     */
    public function excel(Request $request, string $id, AmprahDokumenService $dokumen): StreamedResponse|JsonResponse
    {
        $unit = $this->getBendaharaUnit($request->user());

        if (! $unit) {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }

        $amprah = $this->amprahUnit($id, $unit->id);
        if (! $amprah) {
            return response()->json(['message' => 'Dokumen amprah tidak ditemukan pada unit Anda.'], 404);
        }

        return $dokumen->unduhExcel($amprah, $unit->id);
    }

    protected function amprahUnit(string $id, int $unitId): ?Amprah
    {
        return Amprah::with('pengajuanP1.unitKerja')
            ->where('id', $id)
            ->whereHas('pengajuanP1', fn ($q) => $q->where('unit_id', $unitId))
            ->first();
    }
}
