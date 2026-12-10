<?php

namespace App\Http\Controllers\Verifikator;

use App\Http\Controllers\Controller;
use App\Models\Amprah;
use App\Services\AmprahDokumenService;
use Illuminate\Http\JsonResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Akses baca & ekspor dokumen Amprah P1 (Bruto) untuk Verifikator (lintas unit).
 * Isi dan format identik dengan Bendahara Unit, PJ Unit, dan UPT Remunerasi.
 */
class AmprahVerifikatorController extends Controller
{
    public function show(string $id, AmprahDokumenService $dokumen): JsonResponse
    {
        $amprah = Amprah::with('pengajuanP1.unitKerja')->findOrFail($id);

        return response()->json(array_merge($dokumen->susunDokumen($amprah), ['readonly' => true]));
    }

    public function excel(string $id, AmprahDokumenService $dokumen): StreamedResponse
    {
        return $dokumen->unduhExcel(Amprah::with('pengajuanP1.unitKerja')->findOrFail($id));
    }
}
