<?php

namespace App\Http\Controllers\PjUnit;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\RoleUnit;
use App\Models\UsulanJabatan;
use App\Services\NotifikasiService;
use App\Services\PengajuanGradeService;
use App\Services\UsulanJabatanService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\Response;

class UsulanJabatanController extends Controller
{
    protected UsulanJabatanService $usulanService;

    public function __construct(UsulanJabatanService $usulanService)
    {
        $this->usulanService = $usulanService;
    }

    /**
     * Get PJ Unit dari user yang sedang login
     */
    protected function getPjUnitRole(Request $request): ?RoleUnit
    {
        $user = $request->user();
        if (! $user) {
            return null;
        }

        return RoleUnit::with('unitKerja')
            ->where('role_id', $user->id)
            ->where('peran', 'penanggung_jawab')
            ->where('aktif', true)
            ->first();
    }

    /**
     * Resolve usulan by id
     */
    protected function resolveUsulan(string|int $id, ?int $unitId = null): UsulanJabatan
    {
        $query = UsulanJabatan::with([
            'pegawai.unitKerja',
            'jabatan.grade',
            'jabatanLama.grade',
            'unitKerja',
            'unitBaru',
            'effectiveUnit',
            'dokumen',
            'dokumenSpmt',
            'approvedByPj.pegawai',
            'rejectedByPj.pegawai',
        ]);

        if ($unitId) {
            $query->where('unit_id', $unitId);
        }

        if (is_numeric($id)) {
            return $query->findOrFail((int) $id);
        }

        // Try to extract numeric ID from formatted code like JBG-2026-10-0001
        if (preg_match('/(\d+)$/', (string) $id, $matches)) {
            $numericId = (int) $matches[1];

            return $query->findOrFail($numericId);
        }

        return $query->findOrFail($id);
    }

    /**
     * Format status untuk frontend
     */
    protected function formatStatus(?string $status): string
    {
        $st = strtolower(trim($status ?? 'diajukan'));

        return match ($st) {
            'menunggu_pj' => 'Menunggu Persetujuan',
            'disetujui_pj' => 'Disetujui PJ Unit',
            'ditolak_pj' => 'Ditolak PJ Unit',
            'ditetapkan' => 'Ditetapkan',
            default => 'Diajukan',
        };
    }

    /**
     * Format usulan untuk response
     */
    protected function formatUsulan(UsulanJabatan $u): array
    {
        $nomor = sprintf('JBG-%s-%04d', date('Y-m'), $u->id);
        $pegawai = $u->pegawai;
        $tglDiajukan = $u->diajukan_at ?? $u->created_at ?? Carbon::now();
        $statusFormatted = $this->formatStatus($u->status);

        $unitNama = $u->unitKerja?->nama ?? 'Unit Kerja';
        $unitBaruNama = $u->unitBaru?->nama ?? null;

        $jabatanBaru = $u->jabatan?->nama_jabatan ?? '-';
        $gradeBaru = (int) preg_replace('/\D/', '', $u->jabatan?->grade?->kode_grade ?? '11') ?: 11;
        $nilaiBaru = (int) round((float) ($u->jabatan?->grade?->nilai ?? 0));

        $jabatanLama = $u->jabatanLama?->nama_jabatan ?? '-';
        $gradeLama = (int) preg_replace('/\D/', '', $u->jabatanLama?->grade?->kode_grade ?? '10') ?: 10;
        $nilaiLama = (int) round((float) ($u->jabatanLama?->grade?->nilai ?? 0));

        $effectiveUnitNama = $u->effectiveUnit?->nama ?? $unitNama;
        $cutoffMutasi = null;

        if ($u->tanggal_berlaku && $u->unit_baru_id) {
            $cutoffMutasi = $this->usulanService->hitungCutoffMutasi($u->tanggal_berlaku);
        }

        // Format dokumen SK dan SPMT dengan URL download
        $dokumenSk = null;
        if ($u->dokumen) {
            $dokumenSk = [
                'id' => $u->dokumen->id,
                'jenis_dokumen' => $u->dokumen->jenis_dokumen ?? 'SK Jabatan',
                'nama_file' => $u->dokumen->nama_file ?? 'SK.pdf',
                'file_path' => $u->dokumen->file_path,
                'ukuran_kb' => $u->dokumen->ukuran_kb ?? 0,
                'url' => url("/api/pj-unit/usulan-jabatan/{$u->id}/dokumen/{$u->dokumen->id}"),
            ];
        }

        $dokumenSpmt = null;
        if ($u->dokumenSpmt) {
            $dokumenSpmt = [
                'id' => $u->dokumenSpmt->id,
                'jenis_dokumen' => $u->dokumenSpmt->jenis_dokumen ?? 'SPMT',
                'nama_file' => $u->dokumenSpmt->nama_file ?? 'SPMT.pdf',
                'file_path' => $u->dokumenSpmt->file_path,
                'ukuran_kb' => $u->dokumenSpmt->ukuran_kb ?? 0,
                'url' => url("/api/pj-unit/usulan-jabatan/{$u->id}/dokumen/{$u->dokumenSpmt->id}"),
            ];
        }

        return [
            'id' => $nomor,
            'raw_id' => $u->id,
            'nomor' => $nomor,
            'nama' => $pegawai?->nama ?? $u->NIP,
            'nip' => $u->NIP,
            'unit' => $unitNama,
            'unit_id' => $u->unit_id,
            'unit_baru' => $unitBaruNama,
            'unit_baru_id' => $u->unit_baru_id,
            'effective_unit' => $effectiveUnitNama,
            'effective_unit_id' => $u->effective_unit_id,
            'cutoff_mutasi' => $cutoffMutasi, // 'awal' (1-15, unit baru) atau 'akhir' (16-31, unit lama)
            'statusKepegawaian' => $pegawai?->status_kepegawaian ?? 'PNS',
            'jenis' => PengajuanGradeService::LABEL_JENIS[$u->jenis_perubahan] ?? ($u->jenis_perubahan ?? '-'),
            'nomor_pak' => $u->nomor_pak,
            'dicocokkan_sumber' => $u->dicocokkan_sumber,
            'jabatanLama' => $jabatanLama,
            'jabatanBaru' => $jabatanBaru,
            'gradeLama' => $gradeLama,
            'gradeBaru' => $gradeBaru,
            'nilaiLama' => $nilaiLama,
            'nilaiBaru' => $nilaiBaru,
            'dampak' => $nilaiBaru - $nilaiLama,
            'mulai' => $u->tanggal_berlaku ? $u->tanggal_berlaku->translatedFormat('d F Y') : '-',
            'tanggal_berlaku' => $u->tanggal_berlaku?->format('Y-m-d'),
            'diajukan' => Carbon::parse($tglDiajukan)->translatedFormat('d F Y'),
            'diajukanOleh' => "Bidang Kepegawaian {$unitNama}",
            'status' => $statusFormatted,
            'status_raw' => $u->status,
            'catatan_pj' => $u->catatan_pj,
            'alasan' => $u->alasan,
            'sumber' => $u->sumber ?? 'kepegawaian',
            'nomor_sk' => $u->nomor_sk,
            'catatan_kepegawaian' => $u->catatan_kepegawaian,
            'approved_by_pj' => $u->approvedByPj?->pegawai?->nama,
            'approved_by_pj_at' => $u->approved_by_pj_at?->translatedFormat('d F Y, H.i').' WIB',
            'rejected_by_pj' => $u->rejectedByPj?->pegawai?->nama,
            'rejected_by_pj_at' => $u->rejected_by_pj_at?->translatedFormat('d F Y, H.i').' WIB',
            'ditetapkan_at' => $u->ditetapkan_at?->translatedFormat('d F Y, H.i').' WIB',
            // Pelaku keputusan PJ (setuju/tolak) dalam ISO agar kartu statistik dapat menampilkan keputusan terakhir.
            'diputuskan_oleh' => $u->approvedByPj?->pegawai?->nama ?? $u->rejectedByPj?->pegawai?->nama,
            'diputuskan_at' => ($u->approved_by_pj_at ?? $u->rejected_by_pj_at)?->format('Y-m-d H:i:s'),
            'bisa_memutuskan' => strtolower($u->status ?? '') === 'menunggu_pj',
            'diperbarui' => Carbon::parse($u->updated_at ?? $tglDiajukan)->translatedFormat('d F Y, H.i').' WIB',
            'dokumen' => $dokumenSk,
            'dokumen_sk' => $dokumenSk,
            'dokumen_spmt' => $dokumenSpmt,
        ];
    }

    /**
     * List usulan jabatan yang perlu approval PJ Unit
     * GET /api/pj-unit/usulan-jabatan
     */
    /**
     * Keputusan PJ terakhir (nama & waktu) untuk keterangan kartu statistik.
     *
     * @return array{nama: ?string, waktu: ?string}|null
     */
    protected function keputusanTerakhir(int $unitId, callable $filter, string $kolomWaktu, string $relasi): ?array
    {
        $usulan = UsulanJabatan::with("{$relasi}.pegawai")
            ->where('unit_id', $unitId)
            ->where($filter)
            ->whereNotNull($kolomWaktu)
            ->latest($kolomWaktu)
            ->first();

        return $usulan ? [
            'nama' => $usulan->{$relasi}?->pegawai?->nama,
            'waktu' => $usulan->{$kolomWaktu}?->format('Y-m-d H:i:s'),
        ] : null;
    }

    public function index(Request $request): JsonResponse
    {
        $roleUnit = $this->getPjUnitRole($request);

        if (! $roleUnit) {
            return response()->json([
                'message' => 'Anda tidak memiliki akses sebagai PJ Unit.',
            ], 403);
        }

        $unitId = $roleUnit->unit_id;
        $unitNama = $roleUnit->unitKerja?->nama ?? 'Unit';

        // Penetapan awal tidak perlu persetujuan; pengajuan pegawai yang masih di Kepegawaian belum terlihat PJ.
        $excludePenetapanAwal = function ($q) {
            $q->where(fn ($s) => $s->whereNull('jenis_perubahan')->orWhere('jenis_perubahan', '!=', 'Penetapan Awal'))
                ->whereNotIn('status', UsulanJabatan::STATUS_TAHAP_KEPEGAWAIAN);
        };

        $query = UsulanJabatan::with([
            'pegawai',
            'jabatan.grade',
            'jabatanLama.grade',
            'unitKerja',
            'unitBaru',
            'dokumen',
            'dokumenSpmt',
            'approvedByPj.pegawai',
            'rejectedByPj.pegawai',
        ])->where('unit_id', $unitId)
            ->where($excludePenetapanAwal);

        // Filter status
        if ($request->filled('status') && $request->query('status') !== 'semua') {
            $status = strtolower($request->query('status'));
            if ($status === 'menunggu') {
                $query->where('status', 'menunggu_pj');
            } elseif ($status === 'disetujui') {
                $query->whereIn('status', ['disetujui_pj', 'ditetapkan']);
            } elseif ($status === 'ditolak') {
                $query->where('status', 'ditolak_pj');
            } else {
                $query->where('status', $status);
            }
        }

        // Filter jenis perubahan
        if ($request->filled('jenis') && $request->query('jenis') !== 'semua') {
            $query->where('jenis_perubahan', $request->query('jenis'));
        }

        // Search
        if ($request->filled('q')) {
            $q = $request->query('q');
            $query->where(function ($sub) use ($q) {
                $sub->where('NIP', 'like', "%{$q}%")
                    ->orWhereHas('pegawai', function ($pq) use ($q) {
                        $pq->where('nama', 'like', "%{$q}%");
                    });
            });
        }

        $usulanList = $query->orderByDesc('diajukan_at')->orderByDesc('id')->get()
            ->map(fn ($u) => $this->formatUsulan($u));

        $stats = [
            'menunggu' => UsulanJabatan::where('unit_id', $unitId)->where($excludePenetapanAwal)->where('status', 'menunggu_pj')->count(),
            'disetujui' => UsulanJabatan::where('unit_id', $unitId)->where($excludePenetapanAwal)->whereIn('status', ['disetujui_pj', 'ditetapkan'])->count(),
            'ditolak' => UsulanJabatan::where('unit_id', $unitId)->where($excludePenetapanAwal)->where('status', 'ditolak_pj')->count(),
            'terakhir_disetujui' => $this->keputusanTerakhir($unitId, $excludePenetapanAwal, 'approved_by_pj_at', 'approvedByPj'),
            'terakhir_ditolak' => $this->keputusanTerakhir($unitId, $excludePenetapanAwal, 'rejected_by_pj_at', 'rejectedByPj'),
            'terakhir_diajukan' => UsulanJabatan::where('unit_id', $unitId)->where($excludePenetapanAwal)->where('status', 'menunggu_pj')->max('diajukan_at'),
        ];

        return response()->json([
            'status' => 'success',
            'unit_kerja' => $unitNama,
            'unit_id' => $unitId,
            'total' => $usulanList->count(),
            'stats' => $stats,
            'data' => $usulanList,
        ]);
    }

    /**
     * Detail usulan jabatan
     * GET /api/pj-unit/usulan-jabatan/{id}
     */
    public function show(Request $request, string|int $id): JsonResponse
    {
        $roleUnit = $this->getPjUnitRole($request);

        if (! $roleUnit) {
            return response()->json([
                'message' => 'Anda tidak memiliki akses sebagai PJ Unit.',
            ], 403);
        }

        $usulan = $this->resolveUsulan($id, $roleUnit->unit_id);

        return response()->json([
            'status' => 'success',
            'data' => $this->formatUsulan($usulan),
        ]);
    }

    /**
     * Pratinjau / unduh dokumen pendukung (SK / SPMT) usulan jabatan milik unit PJ.
     * GET /api/pj-unit/usulan-jabatan/{id}/dokumen/{dokumenId}?download=1
     */
    public function dokumen(Request $request, string|int $id, int $dokumenId): Response
    {
        $roleUnit = $this->getPjUnitRole($request);

        if (! $roleUnit) {
            return response()->json([
                'message' => 'Anda tidak memiliki akses sebagai PJ Unit.',
            ], 403);
        }

        $usulan = $this->resolveUsulan($id, $roleUnit->unit_id);

        $dokumen = collect([$usulan->dokumen, $usulan->dokumenSpmt])
            ->filter()
            ->firstWhere('id', $dokumenId);

        if (! $dokumen) {
            return response()->json([
                'message' => 'Dokumen tidak termasuk dalam usulan ini.',
            ], 404);
        }

        if (! $dokumen->file_path || ! Storage::disk('public')->exists($dokumen->file_path)) {
            return response()->json([
                'message' => 'Berkas PDF tidak ditemukan di server. Pastikan file sudah diunggah.',
            ], 404);
        }

        $namaFile = $dokumen->nama_file ?: basename($dokumen->file_path);

        if ($request->boolean('download')) {
            return Storage::disk('public')->download($dokumen->file_path, $namaFile, [
                'Content-Type' => 'application/pdf',
            ]);
        }

        return response()->file(Storage::disk('public')->path($dokumen->file_path), [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'inline; filename="'.$namaFile.'"',
        ]);
    }

    /**
     * Approve usulan jabatan oleh PJ Unit
     * POST /api/pj-unit/usulan-jabatan/{id}/setujui
     */
    public function setujui(Request $request, string|int $id): JsonResponse
    {
        $user = $request->user();
        $roleUnit = $this->getPjUnitRole($request);

        if (! $roleUnit) {
            return response()->json([
                'message' => 'Anda tidak memiliki akses sebagai PJ Unit.',
            ], 403);
        }

        $usulan = $this->resolveUsulan($id, $roleUnit->unit_id);

        // Validasi status
        if (strtolower($usulan->status ?? '') !== 'menunggu_pj') {
            return response()->json([
                'message' => "Usulan dengan status '{$usulan->status}' tidak dapat disetujui.",
            ], 422);
        }

        $validated = $request->validate([
            'catatan' => 'nullable|string|max:1000',
        ]);

        return DB::transaction(function () use ($usulan, $user, $validated) {
            $statusSebelum = $usulan->status;
            $catatan = $validated['catatan'] ?? 'Usulan perubahan jabatan telah diperiksa dan disetujui.';

            // Jika mutasi ke unit lain, teruskan ke Kepegawaian unit tujuan untuk persetujuan penerimaan
            $isMutasiLuarUnit = $usulan->unit_baru_id && (int) $usulan->unit_baru_id !== (int) $usulan->unit_id;
            if ($isMutasiLuarUnit) {
                $usulan->update([
                    'status' => 'menunggu_kepegawaian_tujuan',
                    'approved_by_pj_id' => $user->id,
                    'approved_by_pj_at' => now(),
                    'catatan_pj' => $catatan,
                ]);

                AuditLog::create([
                    'NIP' => $user->NIP,
                    'unit_id' => $usulan->unit_id,
                    'aksi' => 'Menyetujui Usulan Mutasi (Teruskan ke Unit Tujuan)',
                    'objek_type' => 'UsulanJabatan',
                    'objek_id' => $usulan->id,
                    'nilai_sebelum' => ['status' => $statusSebelum],
                    'nilai_sesudah' => ['status' => 'menunggu_kepegawaian_tujuan', 'unit_baru_id' => $usulan->unit_baru_id],
                    'alasan' => $catatan,
                    'dicatat_at' => now(),
                ]);

                $namaPeg = $usulan->pegawai?->nama ?? $usulan->NIP;
                $unitAsal = $usulan->unitKerja?->nama ?? 'Unit Asal';
                $unitTujuan = $usulan->unitBaru?->nama ?? 'Unit Tujuan';

                NotifikasiService::kirimKeRole(
                    'kepegawaian',
                    (int) $usulan->unit_baru_id,
                    'Mutasi Pegawai Masuk Menunggu Persetujuan',
                    "Usulan mutasi {$namaPeg} ({$usulan->NIP}) dari {$unitAsal} telah disetujui PJ Unit asal dan menunggu persetujuan penerimaan Anda."
                );
                NotifikasiService::kirimKeRole(
                    'kepegawaian',
                    (int) $usulan->unit_id,
                    'Usulan Mutasi Disetujui PJ Unit',
                    "Usulan mutasi {$namaPeg} ke {$unitTujuan} telah disetujui PJ Unit dan diteruskan ke Kepegawaian unit tujuan."
                );

                return response()->json([
                    'status' => 'success',
                    'message' => 'Usulan mutasi disetujui PJ Unit dan diteruskan ke Bidang Kepegawaian unit tujuan.',
                    'data' => $this->formatUsulan($usulan->fresh()),
                ]);
            }

            // Non-mutasi / internal unit: langsung update status & tetapkan ke data master
            $usulan->update([
                'status' => 'disetujui_pj',
                'approved_by_pj_id' => $user->id,
                'approved_by_pj_at' => now(),
                'catatan_pj' => $catatan,
            ]);

            // Log audit approval PJ
            AuditLog::create([
                'NIP' => $user->NIP,
                'unit_id' => $usulan->unit_id,
                'aksi' => 'Menyetujui Usulan Jabatan',
                'objek_type' => 'UsulanJabatan',
                'objek_id' => $usulan->id,
                'nilai_sebelum' => ['status' => $statusSebelum],
                'nilai_sesudah' => ['status' => 'disetujui_pj'],
                'alasan' => $catatan,
                'dicatat_at' => now(),
            ]);

            // Auto penetapan usulan
            $this->usulanService->tetapkanUsulan($usulan);

            return response()->json([
                'status' => 'success',
                'message' => 'Usulan perubahan jabatan berhasil disetujui dan ditetapkan otomatis.',
                'data' => $this->formatUsulan($usulan->fresh()),
            ]);
        });
    }

    /**
     * Reject usulan jabatan oleh PJ Unit
     * POST /api/pj-unit/usulan-jabatan/{id}/tolak
     */
    public function tolak(Request $request, string|int $id): JsonResponse
    {
        $user = $request->user();
        $roleUnit = $this->getPjUnitRole($request);

        if (! $roleUnit) {
            return response()->json([
                'message' => 'Anda tidak memiliki akses sebagai PJ Unit.',
            ], 403);
        }

        $usulan = $this->resolveUsulan($id, $roleUnit->unit_id);

        // Validasi status
        if (strtolower($usulan->status ?? '') !== 'menunggu_pj') {
            return response()->json([
                'message' => "Usulan dengan status '{$usulan->status}' tidak dapat ditolak.",
            ], 422);
        }

        // Alasan wajib diisi
        $validated = $request->validate([
            'alasan' => 'required|string|min:10|max:1000',
            'catatan' => 'nullable|string|max:1000',
        ], [
            'alasan.required' => 'Alasan penolakan usulan wajib diisi.',
            'alasan.min' => 'Alasan penolakan minimal 10 karakter.',
        ]);

        $alasan = $validated['alasan'];

        return DB::transaction(function () use ($usulan, $user, $alasan) {
            $statusSebelum = $usulan->status;

            $usulan->update([
                'status' => 'ditolak_pj',
                'rejected_by_pj_id' => $user->id,
                'rejected_by_pj_at' => now(),
                'catatan_pj' => $alasan,
            ]);

            // Log audit rejection
            AuditLog::create([
                'NIP' => $user->NIP,
                'unit_id' => $usulan->unit_id,
                'aksi' => 'Menolak Usulan Jabatan',
                'objek_type' => 'UsulanJabatan',
                'objek_id' => $usulan->id,
                'nilai_sebelum' => ['status' => $statusSebelum],
                'nilai_sesudah' => ['status' => 'ditolak_pj'],
                'alasan' => $alasan,
                'dicatat_at' => now(),
            ]);

            // Kirim notifikasi penolakan ke Kepegawaian
            $this->usulanService->kirimNotifikasiPenolakan($usulan, $alasan);

            return response()->json([
                'status' => 'success',
                'message' => 'Usulan perubahan jabatan berhasil ditolak dan dikembalikan ke Kepegawaian.',
                'data' => $this->formatUsulan($usulan->fresh()),
            ]);
        });
    }
}
