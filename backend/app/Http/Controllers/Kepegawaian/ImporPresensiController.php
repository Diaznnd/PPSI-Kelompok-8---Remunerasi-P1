<?php

namespace App\Http\Controllers\Kepegawaian;

use App\Http\Controllers\Controller;
use App\Models\PresensiBulanan;
use App\Models\PresensiReport;
use App\Services\PresensiImportService;
use App\Services\PresensiStatusService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ImporPresensiController extends Controller
{
    public function __construct(
        private PresensiImportService $importService,
        private PresensiStatusService $statusService
    ) {}

    /**
     * Impor Presensi Dosen
     * POST /api/kepegawaian/presensi/impor-dosen
     */
    public function imporDosen(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'file' => 'required|file|mimes:xlsx,xls|max:10240',
            'unit_id' => 'required|integer|exists:unit_kerja,id',
            'periode' => 'required|string|date_format:Y-m',
            'mode' => 'required|string|in:replace,merge',
        ]);

        $nipOperator = $request->user()->NIP;

        $result = $this->importService->importPresensi(
            $request->file('file'),
            $validated['unit_id'],
            'dosen',
            $validated['periode'],
            $nipOperator,
            $validated['mode']
        );

        if (! $result['success']) {
            return response()->json([
                'success' => false,
                'message' => $result['message'],
            ], 422);
        }

        return response()->json([
            'success' => true,
            'message' => $result['message'],
            'data' => [
                'report_id' => $result['report_id'],
                'jumlah_valid' => $result['jumlah_valid'],
                'jumlah_gagal' => $result['jumlah_gagal'],
            ],
        ], 201);
    }

    /**
     * Impor Presensi Tendik
     * POST /api/kepegawaian/presensi/impor-tendik
     */
    public function imporTendik(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'file' => 'required|file|mimes:xlsx,xls|max:10240',
            'unit_id' => 'required|integer|exists:unit_kerja,id',
            'periode' => 'required|string|date_format:Y-m',
            'mode' => 'required|string|in:replace,merge',
        ]);

        $nipOperator = $request->user()->NIP;

        $result = $this->importService->importPresensi(
            $request->file('file'),
            $validated['unit_id'],
            'tendik',
            $validated['periode'],
            $nipOperator,
            $validated['mode']
        );

        if (! $result['success']) {
            return response()->json([
                'success' => false,
                'message' => $result['message'],
            ], 422);
        }

        return response()->json([
            'success' => true,
            'message' => $result['message'],
            'data' => [
                'report_id' => $result['report_id'],
                'jumlah_valid' => $result['jumlah_valid'],
                'jumlah_gagal' => $result['jumlah_gagal'],
            ],
        ], 201);
    }

    /**
     * Edit Manual Presensi Bulanan (per baris)
     * PUT /api/kepegawaian/presensi-bulanan/{id}
     */
    public function editPresensiBulanan(Request $request, int $id): JsonResponse
    {
        $presensiBulanan = PresensiBulanan::findOrFail($id);

        // Cek lock via report
        $report = $presensiBulanan->presensiReport;
        if ($report->isLocked()) {
            return response()->json([
                'success' => false,
                'message' => 'Rekap presensi sudah disetujui dan terkunci. Tidak dapat diedit.',
            ], 403);
        }

        $validated = $request->validate([
            'jam_masuk' => 'nullable|date_format:H:i:s',
            'jam_pulang' => 'nullable|date_format:H:i:s',
            'hadir' => 'nullable|numeric|min:0',
            'tidak_hadir' => 'nullable|numeric|min:0',
            'cuti_izin' => 'nullable|numeric|min:0',
            's1' => 'nullable|numeric|min:0',
            's2' => 'nullable|numeric|min:0',
            's3' => 'nullable|numeric|min:0',
            's4' => 'nullable|numeric|min:0',
            's5' => 'nullable|numeric|min:0',
            's6' => 'nullable|numeric|min:0',
            'pw1' => 'nullable|numeric|min:0',
            'pw2' => 'nullable|numeric|min:0',
            'pw3' => 'nullable|numeric|min:0',
            'pw4' => 'nullable|numeric|min:0',
            'pw5' => 'nullable|numeric|min:0',
            'pw6' => 'nullable|numeric|min:0',
            'cuti_sakit' => 'nullable|numeric|min:0',
            'cuti_bersalin_1_2' => 'nullable|numeric|min:0',
            'cuti_bersalin_3' => 'nullable|numeric|min:0',
            'cuti_bersalin_4_plus' => 'nullable|numeric|min:0',
            'cuti_alasan_penting' => 'nullable|numeric|min:0',
            'cuti_besar' => 'nullable|numeric|min:0',
            'cuti_tahunan' => 'nullable|numeric|min:0',
            'izin' => 'nullable|numeric|min:0',
            'tugas_kedinasan' => 'nullable|numeric|min:0',
            'alfa' => 'nullable|numeric|min:0',
            'alasan_koreksi' => 'nullable|string|max:500',
        ]);

        // Mark as corrected jika ada perubahan
        $validated['dikoreksi'] = true;

        $presensiBulanan->update($validated);

        // Hitung ulang keterlambatan jika jam diubah
        if (isset($validated['jam_masuk']) || isset($validated['jam_pulang'])) {
            app(PresensiCalculationService::class)->recalculatePresensiBulanan($presensiBulanan);
        }

        return response()->json([
            'success' => true,
            'message' => 'Data presensi berhasil diperbarui.',
            'data' => $presensiBulanan->fresh(),
        ]);
    }

    /**
     * Ajukan Rekap Presensi ke PJ Unit
     * POST /api/kepegawaian/presensi/{report_id}/ajukan
     */
    public function ajukanKePJ(Request $request, int $reportId): JsonResponse
    {
        $nipPengaju = $request->user()->NIP;

        $result = $this->statusService->ajukanKePJ($reportId, $nipPengaju);

        if (! $result['success']) {
            return response()->json([
                'success' => false,
                'message' => $result['message'],
            ], 422);
        }

        return response()->json([
            'success' => true,
            'message' => $result['message'],
        ]);
    }

    /**
     * Batalkan Pengajuan (tarik kembali dari PJ)
     * POST /api/kepegawaian/presensi/{report_id}/batalkan-pengajuan
     */
    public function batalkanPengajuan(Request $request, int $reportId): JsonResponse
    {
        $nipPembatal = $request->user()->NIP;

        $result = $this->statusService->batalkanPengajuan($reportId, $nipPembatal);

        if (! $result['success']) {
            return response()->json([
                'success' => false,
                'message' => $result['message'],
            ], 422);
        }

        return response()->json([
            'success' => true,
            'message' => $result['message'],
        ]);
    }

    /**
     * Hapus Rekap Presensi (hanya Draft)
     * DELETE /api/kepegawaian/presensi/{report_id}
     */
    public function hapusRekap(int $reportId): JsonResponse
    {
        $report = PresensiReport::findOrFail($reportId);

        if (! $report->canBeDeleted()) {
            return response()->json([
                'success' => false,
                'message' => 'Hanya rekap dengan status Draft yang dapat dihapus.',
            ], 403);
        }

        // Delete cascade akan menghapus presensi_bulanan juga
        $report->delete();

        return response()->json([
            'success' => true,
            'message' => 'Rekap presensi berhasil dihapus.',
        ]);
    }

    /**
     * List Rekap Presensi (untuk Kepegawaian Unit)
     * GET /api/kepegawaian/presensi
     */
    public function index(Request $request): JsonResponse
    {
        $unitId = $request->input('unit_id');
        $jenisPegawai = $request->input('jenis_pegawai'); // dosen, tendik, atau null (semua)
        $status = $request->input('status'); // draft, diajukan, disetujui, dikembalikan

        $query = PresensiReport::with(['unitKerja', 'pegawai', 'pengaju', 'approver'])
            ->when($unitId, fn ($q) => $q->where('unit_id', $unitId))
            ->when($jenisPegawai, fn ($q) => $q->where('jenis_pegawai', $jenisPegawai))
            ->when($status, fn ($q) => $q->where('status_approval', $status))
            ->orderBy('created_at', 'desc');

        $reports = $query->paginate(20);

        return response()->json([
            'success' => true,
            'data' => $reports,
        ]);
    }

    /**
     * Detail Rekap Presensi
     * GET /api/kepegawaian/presensi/{report_id}
     */
    public function show(int $reportId): JsonResponse
    {
        $report = PresensiReport::with([
            'unitKerja',
            'pegawai',
            'pengaju',
            'approver',
            'pengembalikan',
            'pembatal',
            'presensiBulanan.pegawai.jabatan',
            'presensiBulanan.pegawai.grade',
        ])->findOrFail($reportId);

        return response()->json([
            'success' => true,
            'data' => $report,
        ]);
    }
}
