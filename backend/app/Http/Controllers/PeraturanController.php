<?php

namespace App\Http\Controllers;

use App\Models\Grade;
use App\Models\ParameterRemunerasi;
use Illuminate\Http\JsonResponse;

/**
 * Data halaman "Peraturan Remunerasi P1" untuk semua peran: nilai parameter dan tabel grade
 * diambil langsung dari konfigurasi aktif agar penjelasan selalu sama dengan perhitungan.
 */
class PeraturanController extends Controller
{
    public function index(): JsonResponse
    {
        $parameter = ParameterRemunerasi::query()
            ->orderBy('kategori')
            ->orderBy('id')
            ->get(['kode', 'nama', 'kategori', 'nilai', 'satuan', 'keterangan', 'dasar_hukum'])
            ->map(fn (ParameterRemunerasi $p) => [
                'kode' => $p->kode,
                'nama' => $p->nama,
                'kategori' => $p->kategori,
                'nilai' => (float) $p->nilai,
                'satuan' => $p->satuan,
                'keterangan' => $p->keterangan,
                'dasar_hukum' => $p->dasar_hukum,
            ])
            ->values();

        $grade = Grade::query()
            ->where('aktif', true)
            ->orderByDesc('nilai')
            ->get(['kode_grade', 'nilai'])
            ->map(fn (Grade $g) => ['kode_grade' => $g->kode_grade, 'nilai' => (float) $g->nilai])
            ->values();

        return response()->json([
            'parameter' => $parameter,
            'grade' => $grade,
        ]);
    }
}
