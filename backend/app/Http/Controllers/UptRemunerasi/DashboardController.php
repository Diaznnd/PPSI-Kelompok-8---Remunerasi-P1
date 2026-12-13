<?php

namespace App\Http\Controllers\UptRemunerasi;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\HasilPerhitungan;
use App\Models\PengajuanP1;
use App\Models\UnitKerja;
use App\Services\TunggakanPeriodeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DashboardController extends Controller
{
    protected function authorizeUpt(Request $request): void
    {
        $user = $request->user();
        if (! $user || ! $user->hasRole('upt_remunerasi')) {
            abort(403, 'Akses ditolak: Anda tidak memiliki wewenang sebagai UPT Remunerasi.');
        }
    }

    public function index(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $periode = $this->normalizePeriode($request->query('periode'));

        $totalUnit = UnitKerja::where('aktif', true)->count();

        $pengajuanList = PengajuanP1::with(['unitKerja'])
            ->where('periode', $periode)
            ->get();

        $menungguPengesahan = $pengajuanList->filter(fn ($p) => in_array($p->status, ['diverifikasi', 'terverifikasi']))->count();
        $selesaiPengesahan = $pengajuanList->filter(fn ($p) => in_array($p->status, ['disetujui', 'selesai', 'netto_ditetapkan', 'disahkan', 'amprah_tersedia']))->count();

        $menungguPenetapanJabatan = 0;

        $totalRemunerasi = (float) $pengajuanList->sum('total_remunerasi');
        $totalPengurangan = (float) $pengajuanList->sum('total_pengurangan');
        $totalBruto = (float) $pengajuanList->sum('total_bruto');

        $daftarUnitKerja = UnitKerja::where('aktif', true)->get()->map(function ($unit) use ($pengajuanList, $periode) {
            $p = $pengajuanList->firstWhere('unit_id', $unit->id);
            $status = $p ? $p->status : 'belum_mengajukan';

            $step = 0;
            if ($status === 'diajukan') {
                $step = 1;
            } elseif (in_array($status, ['diverifikasi', 'terverifikasi'])) {
                $step = 2;
            } elseif (in_array($status, ['netto_ditetapkan', 'disahkan'])) {
                $step = 3;
            } elseif (in_array($status, ['disetujui', 'selesai', 'amprah_tersedia'])) {
                $step = 4;
            }

            return [
                'id' => $p ? (string) $p->id : 'unit-'.$unit->id,
                'unit_id' => $unit->id,
                'unit' => $unit->nama,
                'tipe' => $unit->jenis,
                'periode' => $periode,
                'bendahara' => $p?->bendahara_nama ?? 'Belum Ditugaskan',
                'pegawai' => $p ? HasilPerhitungan::where('pengajuan_id', $p->id)->count() : 0,
                'total' => (float) ($p?->total_bruto ?? 0),
                'status' => $status,
                'step' => $step,
                'diajukan_pada' => $p?->diajukan_at?->translatedFormat('d F Y, H.i'),
            ];
        });

        $auditTerbaru = AuditLog::with(['pegawai', 'unitKerja'])
            ->latest('id')
            ->limit(5)
            ->get()
            ->map(fn ($a) => [
                'id' => $a->id,
                'aktor' => $a->pegawai?->nama ?? 'Sistem',
                'aksi' => $a->aksi,
                'objek' => $a->objek_type,
                'alasan' => $a->alasan,
                'waktu' => $a->created_at?->diffForHumans() ?? 'Baru saja',
            ]);

        return response()->json([
            'tunggakan_periode' => app(TunggakanPeriodeService::class)->daftar(),
            'periode' => $periode,
            'statistik' => [
                'total_unit' => $totalUnit,
                'unit_mengajukan' => $pengajuanList->count(),
                'menunggu_pengesahan' => $menungguPengesahan,
                'selesai_pengesahan' => $selesaiPengesahan,
                'menunggu_penetapan_jabatan' => $menungguPenetapanJabatan,
                'total_remunerasi' => $totalRemunerasi,
                'total_pengurangan' => $totalPengurangan,
                'total_bruto' => $totalBruto,
            ],
            'pengajuan_unit' => $daftarUnitKerja,
            'audit_terbaru' => $auditTerbaru,
        ]);
    }
}
