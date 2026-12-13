<?php

namespace App\Http\Controllers\PjUnit;

use App\Http\Controllers\Controller;
use App\Models\PresensiReport;
use App\Services\NotifikasiService;
use App\Services\PresensiCalculationService;
use App\Services\PresensiStatusService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PresensiApprovalController extends Controller
{
    public function __construct(
        private PresensiStatusService $statusService,
        private PresensiCalculationService $calculationService
    ) {}

    public function index(Request $request): JsonResponse
    {
        $unitId = $request->input('unit_id');
        $jenisPegawai = $request->input('jenis_pegawai');
        $status = $request->input('status', 'diajukan');

        $query = PresensiReport::with(['unitKerja', 'pegawai', 'pengaju'])
            ->when($unitId, fn ($q) => $q->where('unit_id', $unitId))
            ->when($jenisPegawai, fn ($q) => $q->where('jenis_pegawai', $jenisPegawai))
            ->when($status, fn ($q) => $q->where('status_approval', $status))
            ->orderBy('diajukan_at', 'desc');

        $reports = $query->paginate(20);

        return response()->json([
            'success' => true,
            'data' => $reports,
        ]);
    }

    public function show(Request $request, int $reportId): JsonResponse
    {
        $mode = $request->input('mode', 'ringkasan');

        $report = PresensiReport::with([
            'unitKerja',
            'pegawai',
            'pengaju',
            'approver',
            'pengembalikan',
        ])->findOrFail($reportId);

        $presensiBulanan = $report->presensiBulanan()
            ->with(['pegawai.jabatan', 'pegawai.grade'])
            ->get();

        $data = [
            'report' => $report,
        ];

        if ($mode === 'ringkasan') {
            $data['ringkasan'] = $this->calculationService->formatRingkasanRekap($presensiBulanan);
        } elseif ($mode === 'detail') {
            $data['detail'] = $this->calculationService->formatDetailRekap($presensiBulanan);
        } else {
            $data['ringkasan'] = $this->calculationService->formatRingkasanRekap($presensiBulanan);
            $data['detail'] = $this->calculationService->formatDetailRekap($presensiBulanan);
        }

        return response()->json([
            'success' => true,
            'data' => $data,
        ]);
    }

    public function setujui(Request $request, int $reportId): JsonResponse
    {
        $validated = $request->validate([
            'catatan' => 'nullable|string|max:1000',
        ]);

        $nipPJ = $request->user()->NIP;

        $result = $this->statusService->setujui(
            $reportId,
            $nipPJ,
            $validated['catatan'] ?? null
        );

        if (! $result['success']) {
            return response()->json([
                'success' => false,
                'message' => $result['message'],
            ], 422);
        }

        $report = PresensiReport::find($reportId);
        if ($report) {
            $periodeLabel = $report->masa_file ?? $report->periode;
            NotifikasiService::kirimKeRole(
                'kepegawaian',
                (int) $report->unit_id,
                'Rekap Presensi Disetujui PJ Unit',
                "Rekap presensi periode {$periodeLabel} telah disetujui Penanggung Jawab Unit."
            );
            NotifikasiService::kirimKeRole(
                'bendahara',
                (int) $report->unit_id,
                'Presensi Siap Dihitung (P1)',
                "Rekap presensi periode {$periodeLabel} telah disetujui PJ Unit dan siap digunakan untuk perhitungan P1."
            );
            NotifikasiService::kirimRekapDisetujuiKePegawai($report);
        }

        return response()->json([
            'success' => true,
            'message' => $result['message'],
        ]);
    }

    public function kembalikan(Request $request, int $reportId): JsonResponse
    {
        $validated = $request->validate([
            'catatan_dikembalikan' => 'required|string|max:1000',
        ]);

        $nipPJ = $request->user()->NIP;

        $result = $this->statusService->kembalikan(
            $reportId,
            $nipPJ,
            $validated['catatan_dikembalikan']
        );

        if (! $result['success']) {
            return response()->json([
                'success' => false,
                'message' => $result['message'],
            ], 422);
        }

        $report = PresensiReport::find($reportId);
        if ($report) {
            $periodeLabel = $report->masa_file ?? $report->periode;
            NotifikasiService::kirimKeRole(
                'kepegawaian',
                (int) $report->unit_id,
                'Rekap Presensi Dikembalikan PJ Unit',
                "Rekap presensi periode {$periodeLabel} dikembalikan untuk perbaikan: {$validated['catatan_dikembalikan']}"
            );
        }

        return response()->json([
            'success' => true,
            'message' => $result['message'],
        ]);
    }
}
