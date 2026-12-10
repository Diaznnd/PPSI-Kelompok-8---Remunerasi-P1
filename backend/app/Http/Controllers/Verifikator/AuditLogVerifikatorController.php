<?php

namespace App\Http\Controllers\Verifikator;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Services\AuditLogFormatter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AuditLogVerifikatorController extends Controller
{
    /**
     * FR-26: Melihat log jejak audit seluruh aktivitas sistem (Read-Only).
     * Verifikator bersifat lintas unit, sehingga tidak ada filter unit.
     */
    public function index(Request $request, AuditLogFormatter $formatter): JsonResponse
    {
        $query = AuditLog::with(['pegawai.unitKerja', 'pegawai.akun', 'unitKerja']);

        if ($request->filled('dari')) {
            $query->whereDate('dicatat_at', '>=', $request->query('dari'));
        }
        if ($request->filled('sampai')) {
            $query->whereDate('dicatat_at', '<=', $request->query('sampai'));
        }
        if ($request->filled('aksi') && $request->query('aksi') !== 'semua') {
            $query->where('aksi', $request->query('aksi'));
        }
        if ($request->filled('q')) {
            $q = $request->query('q');
            $query->where(function ($sub) use ($q) {
                $sub->where('aksi', 'like', "%{$q}%")
                    ->orWhere('alasan', 'like', "%{$q}%")
                    ->orWhere('objek_id', 'like', "%{$q}%")
                    ->orWhereHas('pegawai', fn ($p) => $p->where('nama', 'like', "%{$q}%")->orWhere('NIP', 'like', "%{$q}%"));
            });
        }

        $data = $formatter->format($query->orderByDesc('dicatat_at')->orderByDesc('id')->get());

        if ($request->filled('peran') && $request->query('peran') !== 'semua') {
            $peran = $request->query('peran');
            $data = $data->filter(fn (array $row) => $row['peran'] === $peran || $row['peran_kode'] === $peran);
        }

        return response()->json([
            'status' => 'success',
            'total' => $data->count(),
            'data' => $data->values()->all(),
        ]);
    }
}
