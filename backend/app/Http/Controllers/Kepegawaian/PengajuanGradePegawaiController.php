<?php

namespace App\Http\Controllers\Kepegawaian;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\DokumenPendukung;
use App\Models\RoleUnit;
use App\Models\UsulanJabatan;
use App\Services\NotifikasiService;
use App\Services\PengajuanGradeService;
use App\Services\UsulanJabatanService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Antrean pengajuan perubahan jabatan dari pegawai: Kepegawaian Unit memeriksa lalu meneruskan ke PJ Unit atau menolak.
 */
class PengajuanGradePegawaiController extends Controller
{
    public function __construct(
        private PengajuanGradeService $layanan,
        private UsulanJabatanService $usulanService,
    ) {}

    private function unitId(Request $request): int
    {
        $unitId = RoleUnit::where('role_id', $request->user()?->id)
            ->where('peran', 'kepegawaian')
            ->where('aktif', true)
            ->value('unit_id');

        abort_unless($unitId, 403, 'Akses ditolak: unit kerja Kepegawaian tidak ditemukan.');

        return (int) $unitId;
    }

    private function cari(Request $request, int $id): UsulanJabatan
    {
        return UsulanJabatan::where('sumber', 'pegawai')
            ->where('unit_id', $this->unitId($request))
            ->findOrFail($id);
    }

    public function index(Request $request): JsonResponse
    {
        $semua = UsulanJabatan::where('sumber', 'pegawai')
            ->where('unit_id', $this->unitId($request))
            ->where('status', '!=', 'dibatalkan')
            ->latest('id')
            ->get();

        return response()->json([
            'stats' => [
                'menunggu' => $semua->where('status', 'diajukan_pegawai')->count(),
                'diteruskan' => $semua->whereIn('status', ['menunggu_pj', 'disetujui_pj', 'ditetapkan', 'ditolak_pj'])->count(),
                'ditolak' => $semua->where('status', 'ditolak_kepegawaian')->count(),
            ],
            'data' => $semua->map(fn (UsulanJabatan $u) => $this->layanan->format($u))->values(),
        ]);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        return response()->json(['data' => $this->layanan->format($this->cari($request, $id))]);
    }

    public function teruskan(Request $request, int $id): JsonResponse
    {
        $usulan = $this->cari($request, $id);
        if ($usulan->status !== 'diajukan_pegawai') {
            return response()->json(['message' => 'Pengajuan ini sudah diproses.'], 422);
        }

        $sumber = $usulan->pegawai ? $this->layanan->sumberResmi($usulan->pegawai) : 'SISTER/SIASN';
        $data = $request->validate([
            'catatan' => ['nullable', 'string', 'max:2000'],
            'dicocokkan' => ['accepted'],
        ], [
            'dicocokkan.accepted' => "Pastikan SK sudah dicocokkan dengan data di {$sumber} sebelum diteruskan.",
        ]);
        $akun = $request->user();
        $nama = $akun?->pegawai?->nama ?? 'Kepegawaian Unit';

        $usulan->fill([
            'dicocokkan_sumber' => $sumber,
            'status' => 'menunggu_pj',
            'diteruskan_kepegawaian_id' => $akun?->id,
            'diteruskan_kepegawaian_at' => now(),
            'catatan_kepegawaian' => $data['catatan'] ?? null,
        ]);
        $this->layanan->catatJejak($usulan, "Dicocokkan dengan {$sumber} & diteruskan ke PJ Unit", "{$nama} (Kepegawaian Unit)");
        $usulan->save();

        $this->catatAudit($request, $usulan, 'Teruskan Pengajuan Jabatan Pegawai ke PJ Unit');
        $this->usulanService->kirimNotifikasiKepadaPj($usulan);
        NotifikasiService::kirimKePegawai(
            $usulan->NIP,
            'Pengajuan Jabatan Diteruskan ke PJ Unit',
            "Pengajuan jabatan Anda (SK {$usulan->nomor_sk}) telah dicocokkan Kepegawaian Unit dan diteruskan ke PJ Unit."
        );

        return response()->json(['message' => 'Pengajuan diteruskan ke PJ Unit.', 'data' => $this->layanan->format($usulan->fresh())]);
    }

    public function tolak(Request $request, int $id): JsonResponse
    {
        $usulan = $this->cari($request, $id);
        if ($usulan->status !== 'diajukan_pegawai') {
            return response()->json(['message' => 'Pengajuan ini sudah diproses.'], 422);
        }

        $data = $request->validate(
            ['catatan' => ['required', 'string', 'min:5', 'max:2000']],
            ['catatan.required' => 'Alasan penolakan wajib diisi agar pegawai dapat memperbaiki pengajuannya.']
        );
        $akun = $request->user();
        $nama = $akun?->pegawai?->nama ?? 'Kepegawaian Unit';

        $usulan->fill([
            'status' => 'ditolak_kepegawaian',
            'ditolak_kepegawaian_id' => $akun?->id,
            'ditolak_kepegawaian_at' => now(),
            'catatan_kepegawaian' => $data['catatan'],
        ]);
        $this->layanan->catatJejak($usulan, 'Ditolak Kepegawaian Unit', "{$nama} (Kepegawaian Unit)");
        $usulan->save();

        $this->catatAudit($request, $usulan, 'Tolak Pengajuan Jabatan Pegawai');
        NotifikasiService::kirimKePegawai(
            $usulan->NIP,
            'Pengajuan Jabatan Ditolak Kepegawaian',
            "Pengajuan jabatan Anda ditolak Kepegawaian Unit. Alasan: {$data['catatan']}"
        );

        return response()->json(['message' => 'Pengajuan ditolak.', 'data' => $this->layanan->format($usulan->fresh())]);
    }

    public function dokumen(Request $request, int $id, int $dokumenId): BinaryFileResponse|JsonResponse
    {
        $usulan = $this->cari($request, $id);
        if (! in_array($dokumenId, [(int) $usulan->dokumen_id, (int) $usulan->dokumen_spmt_id, (int) $usulan->dokumen_pak_id], true)) {
            return response()->json(['message' => 'Dokumen tidak ditemukan.'], 404);
        }

        $dok = DokumenPendukung::findOrFail($dokumenId);
        if (! Storage::disk('public')->exists($dok->file_path)) {
            return response()->json(['message' => 'Berkas tidak ditemukan.'], 404);
        }

        return response()->file(Storage::disk('public')->path($dok->file_path), [
            'Content-Disposition' => 'inline; filename="'.str_replace('"', '', (string) $dok->nama_file).'"',
        ]);
    }

    private function catatAudit(Request $request, UsulanJabatan $usulan, string $aksi): void
    {
        AuditLog::create([
            'NIP' => $request->user()?->NIP,
            'unit_id' => $usulan->unit_id,
            'aksi' => $aksi,
            'objek_type' => 'UsulanJabatan',
            'objek_id' => $usulan->id,
            'nilai_sesudah' => ['status' => $usulan->status, 'catatan' => $usulan->catatan_kepegawaian],
            'dicatat_at' => now(),
        ]);
    }
}
