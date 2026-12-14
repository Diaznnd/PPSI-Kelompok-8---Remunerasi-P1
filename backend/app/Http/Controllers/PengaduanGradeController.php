<?php

namespace App\Http\Controllers;

use App\Models\Akun;
use App\Models\Pegawai;
use App\Models\PengaduanGrade;
use App\Services\PengaduanGradeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class PengaduanGradeController extends Controller
{
    public function __construct(private PengaduanGradeService $service) {}

    public function index(Request $request): JsonResponse
    {
        $akun = $request->user();
        $peran = $this->resolvePeran($request, $akun);

        $query = PengaduanGrade::with([
            'pegawai',
            'unitKerja',
            'hasilPerhitungan',
            'gradeLama',
            'gradeUsulan',
            'gradeBaru',
            'jabatanUsulan',
            'jabatanBaru',
            'verifikatorKepegawaian.pegawai',
            'penghitungBendahara.pegawai',
            'pemeriksaVerifikator.pegawai',
        ])->orderByDesc('id');

        if ($peran === 'pegawai') {
            if (! $akun->NIP) {
                return response()->json(['message' => 'Akun Anda belum ditautkan dengan NIP pegawai.'], 403);
            }
            $query->where('NIP', $akun->NIP);
        } elseif (in_array($peran, ['kepegawaian', 'bendahara', 'penanggung_jawab'], true)) {
            $unitIds = $this->unitIdsForAkun($akun, $peran);
            $query->whereIn('unit_id', $unitIds !== [] ? $unitIds : [-1]);
        }

        if ($status = $request->query('status')) {
            if ($status !== 'semua') {
                $query->where('status', $status);
            }
        }

        $items = $query->get()->map(fn (PengaduanGrade $pg) => $this->service->formatItem($pg))->values();

        $extra = [];
        if ($peran === 'pegawai' && $akun->NIP) {
            $pegawai = Pegawai::with(['jabatan.grade', 'jabatanFungsional.grade', 'jabatanStruktural.grade', 'jabatanPengelola.jabatan.grade'])
                ->where('NIP', $akun->NIP)
                ->first();
            $profilJabatan = $pegawai ? $this->service->profilJabatanPegawai($pegawai) : null;
            $gradeObj = $pegawai?->jabatan?->grade;
            $extra['slips'] = $this->service->daftarSlipPegawai($akun->NIP);
            $extra['grades'] = $this->service->daftarGradeAktif();
            $extra['jabatans'] = $this->service->daftarJabatanAktif($profilJabatan['jenis_pegawai'] ?? null);
            $extra['profil_jabatan'] = $profilJabatan;
            $extra['current_grade'] = $gradeObj ? [
                'id' => $gradeObj->id,
                'kode_grade' => $gradeObj->kode_grade,
                'nilai' => (float) $gradeObj->nilai,
                'jabatan_id' => $pegawai?->jabatan_id,
                'jabatan' => $pegawai?->jabatan?->nama_jabatan,
            ] : null;
        } elseif ($peran === 'kepegawaian') {
            $extra['grades'] = $this->service->daftarGradeAktif();
            $extra['jabatans'] = $this->service->daftarJabatanAktif();
        }

        return response()->json(array_merge([
            'status' => 'success',
            'data' => $items,
            'read_only' => in_array($peran, ['penanggung_jawab', 'upt_remunerasi'], true),
        ], $extra));
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $pg = $this->findAuthorized($request, $id);

        return response()->json([
            'status' => 'success',
            'data' => $this->service->formatItem($pg),
        ]);
    }

    public function lampiran(Request $request, int $id): StreamedResponse|JsonResponse
    {
        $pg = $this->findAuthorized($request, $id);

        if (! $pg->lampiran_path || ! Storage::disk('public')->exists($pg->lampiran_path)) {
            return response()->json(['message' => 'Berkas lampiran tidak ditemukan.'], 404);
        }

        return Storage::disk('public')->response(
            $pg->lampiran_path,
            $pg->lampiran_nama ?: basename($pg->lampiran_path)
        );
    }

    public function storePegawai(Request $request): JsonResponse
    {
        $akun = $request->user();
        if (! $akun?->NIP) {
            return response()->json(['message' => 'Akun Anda belum ditautkan dengan NIP pegawai.'], 403);
        }

        $pegawai = Pegawai::with(['jabatan.grade'])->where('NIP', $akun->NIP)->firstOrFail();

        $validated = $request->validate([
            'hasil_perhitungan_id' => 'required|integer|exists:hasil_perhitungan,id',
            'jenis_perubahan' => 'nullable|string|in:koreksi_grade,kenaikan_jabatan_fungsional,pengangkatan_pengelola',
            'target_grade' => 'nullable|string|in:fungsional,pengelola',
            'jabatan_usulan_id' => 'nullable|integer|exists:jabatan,id',
            'grade_usulan_id' => 'required_without:jabatan_usulan_id|nullable|integer|exists:grade,id',
            'nomor_sk' => 'nullable|string|max:100',
            'tanggal_berlaku' => 'nullable|date_format:Y-m-d',
            'nomor_pak' => 'nullable|string|max:100',
            'uraian' => 'required|string|min:10',
            'berkas' => 'required|file|mimes:pdf,jpg,jpeg,png|max:5120',
        ], [
            'hasil_perhitungan_id.required' => 'Pilih Slip P1 / periode yang dipermasalahkan.',
            'grade_usulan_id.required_without' => 'Pilih jabatan atau grade yang seharusnya.',
            'uraian.min' => 'Uraian pengaduan minimal 10 karakter.',
            'berkas.required' => 'Lampiran bukti SK/dokumen pendukung wajib diunggah.',
            'berkas.mimes' => 'Format berkas harus PDF, JPG, JPEG, atau PNG.',
            'berkas.max' => 'Ukuran berkas maksimal 5 MB.',
        ]);

        $pg = $this->service->ajukan($pegawai, $validated, $request->file('berkas'), $akun);

        return response()->json([
            'status' => 'success',
            'message' => 'Pengaduan kesalahan grade berhasil diajukan ke Bidang Kepegawaian.',
            'data' => $this->service->formatItem($pg),
        ], 201);
    }

    public function verifikasiKepegawaian(Request $request, int $id): JsonResponse
    {
        $pg = $this->findAuthorized($request, $id);
        if ($pg->status !== 'diajukan') {
            return response()->json(['message' => 'Pengaduan ini sudah diproses oleh Kepegawaian.'], 422);
        }

        $validated = $request->validate([
            'jabatan_baru_id' => 'nullable|integer|exists:jabatan,id',
            'grade_baru_id' => 'required_without:jabatan_baru_id|nullable|integer|exists:grade,id',
            'jabatan_baru_nama' => 'nullable|string|max:255',
            'catatan' => 'nullable|string|max:1000',
        ]);

        $updated = $this->service->verifikasiKepegawaian($pg, $request->user(), $validated);

        return response()->json([
            'status' => 'success',
            'message' => 'Pengaduan grade diverifikasi dan diteruskan ke Bendahara Unit.',
            'data' => $this->service->formatItem($updated),
        ]);
    }

    public function tolakKepegawaian(Request $request, int $id): JsonResponse
    {
        $pg = $this->findAuthorized($request, $id);
        if ($pg->status !== 'diajukan') {
            return response()->json(['message' => 'Pengaduan ini sudah diproses oleh Kepegawaian.'], 422);
        }

        $validated = $request->validate([
            'catatan' => 'required|string|min:5|max:1000',
        ], [
            'catatan.required' => 'Alasan penolakan wajib diisi.',
            'catatan.min' => 'Alasan penolakan minimal 5 karakter.',
        ]);

        $updated = $this->service->tolakKepegawaian($pg, $request->user(), $validated['catatan']);

        return response()->json([
            'status' => 'success',
            'message' => 'Pengaduan grade ditolak oleh Kepegawaian.',
            'data' => $this->service->formatItem($updated),
        ]);
    }

    public function simulasiBendahara(Request $request, int $id): JsonResponse
    {
        $pg = $this->findAuthorized($request, $id);
        if (! in_array($pg->status, ['menunggu_bendahara', 'dikembalikan_verifikator'], true)) {
            return response()->json(['message' => 'Pengaduan ini belum siap atau sudah selesai dihitung Bendahara.'], 422);
        }

        $simulasi = $this->service->hitungSimulasi($pg, $pg->grade_baru_id);

        return response()->json([
            'status' => 'success',
            'data' => $simulasi,
        ]);
    }

    public function hitungDanTeruskanBendahara(Request $request, int $id): JsonResponse
    {
        $pg = $this->findAuthorized($request, $id);
        if (! in_array($pg->status, ['menunggu_bendahara', 'dikembalikan_verifikator'], true)) {
            return response()->json(['message' => 'Pengaduan ini tidak berada pada tahap perhitungan Bendahara.'], 422);
        }

        $validated = $request->validate([
            'catatan' => 'nullable|string|max:1000',
        ]);

        $updated = $this->service->simpanDanTeruskanBendahara($pg, $request->user(), $validated);

        return response()->json([
            'status' => 'success',
            'message' => 'Perhitungan ulang grade disimpan dan diteruskan ke Verifikator.',
            'data' => $this->service->formatItem($updated),
        ]);
    }

    public function verifikasiVerifikator(Request $request, int $id): JsonResponse
    {
        $pg = $this->findAuthorized($request, $id);
        if ($pg->status !== 'menunggu_verifikator') {
            return response()->json(['message' => 'Pengaduan ini tidak berada pada tahap verifikasi Verifikator.'], 422);
        }

        $validated = $request->validate([
            'catatan' => 'nullable|string|max:1000',
        ]);

        $updated = $this->service->verifikasiAkhir($pg, $request->user(), $validated['catatan'] ?? null);

        return response()->json([
            'status' => 'success',
            'message' => 'Pengaduan grade terverifikasi. Slip Perbaikan telah diterbitkan untuk Pegawai dan Bendahara.',
            'data' => $this->service->formatItem($updated),
        ]);
    }

    public function kembalikanVerifikator(Request $request, int $id): JsonResponse
    {
        $pg = $this->findAuthorized($request, $id);
        if ($pg->status !== 'menunggu_verifikator') {
            return response()->json(['message' => 'Pengaduan ini tidak berada pada tahap verifikasi Verifikator.'], 422);
        }

        $validated = $request->validate([
            'catatan' => 'required|string|min:5|max:1000',
        ], [
            'catatan.required' => 'Catatan pengembalian wajib diisi.',
            'catatan.min' => 'Catatan pengembalian minimal 5 karakter.',
        ]);

        $updated = $this->service->kembalikanKeBendahara($pg, $request->user(), $validated['catatan']);

        return response()->json([
            'status' => 'success',
            'message' => 'Pengaduan grade dikembalikan ke Bendahara untuk dihitung ulang.',
            'data' => $this->service->formatItem($updated),
        ]);
    }

    private function resolvePeran(Request $request, Akun $akun): string
    {
        $path = $request->path();
        if (str_contains($path, 'api/pegawai')) {
            return 'pegawai';
        }
        if (str_contains($path, 'api/kepegawaian')) {
            return 'kepegawaian';
        }
        if (str_contains($path, 'api/bendahara')) {
            return 'bendahara';
        }
        if (str_contains($path, 'api/verifikator')) {
            return 'verifikator';
        }
        if (str_contains($path, 'api/pj-unit')) {
            return 'penanggung_jawab';
        }
        if (str_contains($path, 'api/upt-remunerasi')) {
            return 'upt_remunerasi';
        }

        return (string) $akun->peran;
    }

    private function findAuthorized(Request $request, int $id): PengaduanGrade
    {
        $akun = $request->user();
        $peran = $this->resolvePeran($request, $akun);

        $pg = PengaduanGrade::with([
            'pegawai',
            'unitKerja',
            'hasilPerhitungan',
            'gradeLama',
            'gradeUsulan',
            'gradeBaru',
            'jabatanUsulan',
            'jabatanBaru',
            'verifikatorKepegawaian.pegawai',
            'penghitungBendahara.pegawai',
            'pemeriksaVerifikator.pegawai',
        ])->findOrFail($id);

        if ($peran === 'pegawai' && $pg->NIP !== $akun->NIP) {
            abort(403, 'Anda tidak berhak mengakses pengaduan ini.');
        }

        if (in_array($peran, ['kepegawaian', 'bendahara', 'penanggung_jawab'], true) && ! in_array((int) $pg->unit_id, $this->unitIdsForAkun($akun, $peran), true)) {
            abort(403, 'Anda tidak berhak mengakses pengaduan unit lain.');
        }

        return $pg;
    }

    private function unitIdsForAkun(Akun $akun, string $peran): array
    {
        $ids = $akun->roleUnits()
            ->where('aktif', true)
            ->where('peran', $peran)
            ->pluck('unit_id')
            ->filter()
            ->map(fn ($v) => (int) $v)
            ->values()
            ->all();

        if ($ids === [] && $akun->pegawai?->unit_id) {
            $ids[] = (int) $akun->pegawai->unit_id;
        }

        return $ids;
    }
}
