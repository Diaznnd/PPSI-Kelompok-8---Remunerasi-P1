<?php

namespace App\Http\Middleware;

use App\Models\PresensiReport;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class CheckPresensiLock
{
    public function handle(Request $request, Closure $next): Response
    {
        $reportId = $request->route('report_id') ?? $request->route('presensi_report_id') ?? $request->route('id');

        if (! $reportId) {
            return response()->json([
                'success' => false,
                'message' => 'ID rekap presensi tidak ditemukan.',
            ], 400);
        }

        $report = PresensiReport::find($reportId);

        if (! $report) {
            return response()->json([
                'success' => false,
                'message' => 'Rekap presensi tidak ditemukan.',
            ], 404);
        }

        if ($report->isLocked()) {
            return response()->json([
                'success' => false,
                'message' => 'Rekap presensi sudah disetujui dan terkunci permanen. Tidak dapat diubah atau dihapus.',
                'status' => $report->status_approval,
            ], 403);
        }

        return $next($request);
    }
}
