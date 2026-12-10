<?php

namespace App\Http\Controllers\UptRemunerasi;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Services\AuditLogFormatter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AuditLogController extends Controller
{
    protected function authorizeUpt(Request $request): void
    {
        $user = $request->user();
        if (! $user || ! $user->hasRole('upt_remunerasi')) {
            abort(403, 'Akses ditolak: Anda tidak memiliki wewenang sebagai UPT Remunerasi.');
        }
    }

    /**
     * Menampilkan daftar jejak audit aktivitas sistem
     */
    public function index(Request $request, AuditLogFormatter $formatter): JsonResponse
    {
        $this->authorizeUpt($request);

        $query = AuditLog::query();

        if ($request->filled('aksi')) {
            $query->where('aksi', 'like', '%'.$request->query('aksi').'%');
        }

        if ($request->filled('q')) {
            $q = $request->query('q');
            $query->where(function ($sub) use ($q) {
                $sub->where('aksi', 'like', "%{$q}%")
                    ->orWhere('alasan', 'like', "%{$q}%")
                    ->orWhere('objek_type', 'like', "%{$q}%")
                    ->orWhere('NIP', 'like', "%{$q}%");
            });
        }

        $data = $formatter->format($query->orderByDesc('dicatat_at')->orderByDesc('id')->get());

        return response()->json([
            'status' => 'success',
            'total' => $data->count(),
            'data' => $data->all(),
        ]);
    }
}
