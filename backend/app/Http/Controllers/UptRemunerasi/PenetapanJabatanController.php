<?php

namespace App\Http\Controllers\UptRemunerasi;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\DokumenPendukung;
use App\Models\HasilPerhitungan;
use App\Models\Pegawai;
use App\Models\UsulanJabatan;
use App\Services\NotifikasiService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class PenetapanJabatanController extends Controller
{
    protected function authorizeUpt(Request $request): void
    {
        $user = $request->user();
        if (!$user || !$user->hasRole('upt_remunerasi')) {
            abort(403, 'Akses ditolak: Anda tidak memiliki wewenang sebagai UPT Remunerasi.');
        }
    }

    /**
     * Daftar seluruh usulan jabatan dan grade pegawai se-universitas
     */
    public function index(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $query = UsulanJabatan::with(['pegawai.unitKerja', 'jabatan.grade', 'jabatanLama.grade', 'unitKerja'])
            ->where(function ($q) {
                $q->whereNull('jenis_perubahan')
                    ->orWhereNotIn('jenis_perubahan', ['Penetapan Awal', 'Penempatan Awal']);
            });

        // Filter status usulan (terverifikasi, ditetapkan, ditolak, dll)
        if ($request->filled('status') && $request->query('status') !== 'semua') {
            $status = $request->query('status');
            if ($status === 'menunggu') {
                $query->whereIn('status', ['diajukan', 'diverifikasi', 'terverifikasi']);
            } else {
                $query->where('status', $status);
            }
        }

        // Filter unit kerja
        if ($request->filled('unit_id') && $request->query('unit_id') !== 'semua') {
            $query->where('unit_id', $request->query('unit_id'));
        }

        // Filter pencarian nama / NIP
        if ($request->filled('q')) {
            $q = $request->query('q');
            $query->whereHas('pegawai', function ($sub) use ($q) {
                $sub->where('nama', 'like', "%{$q}%")
                    ->orWhere('NIP', 'like', "%{$q}%");
            });
        }

        $list = $query->latest('id')->get()->map(function ($u) {
            return [
                'id' => (string) $u->id,
                'nomor_usulan' => sprintf('JBG-%s-%04d', ($u->diajukan_at ?? $u->created_at ?? now())->format('Y-m'), $u->id),
                'nip' => $u->NIP,
                'nama' => $u->pegawai?->nama ?? $u->NIP,
                'unit' => $u->unitKerja?->nama ?? ($u->pegawai?->unitKerja?->nama ?? '-'),
                'unit_id' => $u->unit_id,
                'jenis_perubahan' => $u->jenis_perubahan ?? 'Kenaikan Jabatan',
                'jabatan_lama' => [
                    'nama' => $u->jabatanLama?->nama_jabatan ?? '-',
                    'grade' => $u->jabatanLama?->grade?->kode_grade ?? '-',
                    'nilai' => (float) ($u->jabatanLama?->grade?->nilai ?? 0),
                ],
                'jabatan_baru' => [
                    'nama' => $u->jabatan?->nama_jabatan ?? '-',
                    'grade' => $u->jabatan?->grade?->kode_grade ?? '-',
                    'nilai' => (float) ($u->jabatan?->grade?->nilai ?? 0),
                ],
                'grade_baru' => $u->jabatan?->grade?->kode_grade ?? '-',
                'nilai_grade' => (float) ($u->jabatan?->grade?->nilai ?? 0),
                'tanggal_berlaku' => $u->tanggal_berlaku?->format('Y-m-d'),
                'status' => $u->status,
                'catatan_verifikator' => $u->catatan_verifikator,
                'diajukan_oleh' => 'Bidang Kepegawaian ' . ($u->unitKerja?->nama ?? ''),
                'diajukan_pada' => $u->diajukan_at?->translatedFormat('d F Y') ?? $u->created_at?->translatedFormat('d F Y'),
            ];
        });

        return response()->json([
            'total' => $list->count(),
            'menunggu_penetapan' => $list->whereIn('status', ['diverifikasi', 'terverifikasi'])->count(),
            'ditetapkan' => $list->where('status', 'ditetapkan')->count(),
            'data' => $list,
        ]);
    }

    /**
     * Detail satu usulan jabatan
     */
    public function show(Request $request, string $id): JsonResponse
    {
        $this->authorizeUpt($request);

        $usulan = UsulanJabatan::with(['pegawai.unitKerja', 'jabatan.grade', 'jabatanLama.grade', 'unitKerja', 'dokumen', 'dokumenSpmt'])
            ->findOrFail($id);

        $riwayatRaw = UsulanJabatan::with(['jabatan.grade', 'unitKerja', 'dokumen'])
            ->where('NIP', $usulan->NIP)
            ->where('status', 'ditetapkan')
            ->orderByDesc('tanggal_berlaku')
            ->orderByDesc('id')
            ->get()
            ->values();

        $riwayatResmi = $riwayatRaw->map(function ($r, $idx) use ($riwayatRaw) {
            $selesai = '-';
            if ($idx > 0) {
                $nextStart = $riwayatRaw[$idx - 1]->tanggal_berlaku;
                $selesai = $nextStart ? $nextStart->copy()->subDay()->translatedFormat('d F Y') : '-';
            }
            return [
                'id' => $r->id,
                'jabatan' => $r->jabatan?->nama_jabatan ?? '-',
                'grade' => $r->jabatan?->grade?->kode_grade ?? '-',
                'nilaiJabatan' => (float) ($r->jabatan?->grade?->nilai ?? 0),
                'unit' => $r->unitKerja?->nama ?? '-',
                'mulai' => $r->tanggal_berlaku?->translatedFormat('d F Y') ?? '-',
                'selesai' => $selesai,
                'sk' => $r->dokumen?->nama_file ?? ($r->jenis_perubahan === 'Penetapan Awal' ? 'SK Penetapan Awal' : '-'),
                'status' => $idx === 0 ? 'Berlaku' : 'Selesai',
            ];
        });

        $formatDok = function (?DokumenPendukung $doc) {
            if (!$doc) {
                return null;
            }
            $adaFile = $doc->file_path && Storage::disk('public')->exists($doc->file_path);
            return [
                'id' => $doc->id,
                'nama_file' => $doc->nama_file,
                'file_path' => $doc->file_path,
                'ukuran_kb' => $doc->ukuran_kb,
                'tanggal_upload' => $doc->diunggah_at?->translatedFormat('d F Y') ?? $doc->created_at?->translatedFormat('d F Y') ?? '-',
                'ada_file' => $adaFile,
                'preview_url' => "/upt-remunerasi/dokumen/{$doc->id}",
            ];
        };

        return response()->json([
            'id' => $usulan->id,
            'nomor_usulan' => sprintf('JBG-%s-%04d', ($usulan->diajukan_at ?? $usulan->created_at ?? now())->format('Y-m'), $usulan->id),
            'NIP' => $usulan->NIP,
            'nip' => $usulan->NIP,
            'unit_nama' => $usulan->unitKerja?->nama ?? ($usulan->pegawai?->unitKerja?->nama ?? '-'),
            'jenis_pegawai' => $usulan->pegawai?->jenis ?? 'Dosen',
            'jenis_perubahan' => $usulan->jenis_perubahan,
            'tanggal_berlaku' => $usulan->tanggal_berlaku?->translatedFormat('d F Y'),
            'diajukan_at' => $usulan->diajukan_at?->translatedFormat('d F Y') ?? $usulan->created_at?->translatedFormat('d F Y'),
            'status' => $usulan->status,
            'catatan_verifikator' => $usulan->catatan_verifikator,
            'pegawai' => [
                'NIP' => $usulan->NIP,
                'nama' => $usulan->pegawai?->nama ?? $usulan->NIP,
                'status_kepegawaian' => $usulan->pegawai?->status_kepegawaian ?? 'PNS',
                'pangkat_golongan' => $usulan->pegawai?->pangkat_golongan ?? '-',
            ],
            'jabatan_lama' => [
                'nama' => $usulan->jabatanLama?->nama_jabatan ?? '-',
                'grade' => $usulan->jabatanLama?->grade?->kode_grade ?? '-',
                'nilai' => (float) ($usulan->jabatanLama?->grade?->nilai ?? 0),
            ],
            'jabatan_baru' => [
                'nama' => $usulan->jabatan?->nama_jabatan ?? '-',
                'grade' => $usulan->jabatan?->grade?->kode_grade ?? '-',
                'nilai' => (float) ($usulan->jabatan?->grade?->nilai ?? 0),
            ],
            'dokumen' => $formatDok($usulan->dokumen),
            'dokumen_spmt' => $formatDok($usulan->dokumenSpmt),
            'riwayat_jabatan' => $riwayatResmi,
        ]);
    }

    /**
     * Preview atau unduh dokumen SK/SPMT asli untuk UPT Remunerasi
     */
    public function previewDokumen(Request $request, int $dokumenId)
    {
        $this->authorizeUpt($request);
        $dokumen = DokumenPendukung::findOrFail($dokumenId);

        if (!$dokumen->file_path || !Storage::disk('public')->exists($dokumen->file_path)) {
            return response()->json([
                'message' => 'Berkas PDF tidak ditemukan di server.',
            ], 404);
        }

        $namaFile = $dokumen->nama_file ?: basename($dokumen->file_path);

        if ($request->boolean('download')) {
            return Storage::disk('public')->download(
                $dokumen->file_path,
                $namaFile,
                ['Content-Type' => 'application/pdf']
            );
        }

        return response()->file(
            Storage::disk('public')->path($dokumen->file_path),
            [
                'Content-Type' => 'application/pdf',
                'Content-Disposition' => 'inline; filename="' . $namaFile . '"',
            ]
        );
    }

    /**
     * Penetapan resmi usulan jabatan/grade oleh UPT Remunerasi
     */
    public function tetapkan(Request $request, string $id): JsonResponse
    {
        $this->authorizeUpt($request);

        $validated = $request->validate([
            'sk_penetapan' => 'nullable|string|max:150',
            'catatan' => 'nullable|string|max:500',
        ]);

        return DB::transaction(function () use ($id, $validated, $request) {
            $usulan = UsulanJabatan::with(['jabatan.grade', 'pegawai'])->findOrFail($id);
            $user = $request->user();

            $statusSebelum = $usulan->status;
            $usulan->status = 'ditetapkan';
            $usulan->catatan_verifikator = $validated['catatan'] ?? 'Telah ditetapkan secara resmi oleh UPT Remunerasi.';
            $usulan->save();

            // Update jabatan dan grade pegawai ke data terbaru yang ditetapkan (pertahankan riwayat fungsional vs struktural)
            if ($usulan->pegawai && $usulan->jabatan) {
                $pegawai = $usulan->pegawai;
                $jabatanBaru = $usulan->jabatan;
                $isStruktural = in_array($jabatanBaru->kategori, ['pejabat_pengelola_dosen', 'pejabat_pengelola_tendik'], true);

                $updateData = [];
                if ($usulan->jenis_perubahan === 'selesai_tugas_tambahan') {
                    // Tugas tambahan selesai: hapus jabatan struktural, kembalikan ke jabatan fungsional
                    $updateData['jabatan_struktural_id'] = null;
                    $updateData['jabatan_fungsional_id'] = $pegawai->jabatan_fungsional_id ?? $jabatanBaru->id;
                    $jabatanAktif = \App\Models\Jabatan::with('grade')->find($updateData['jabatan_fungsional_id']) ?? $jabatanBaru;
                } elseif ($isStruktural) {
                    // Jabatan struktural/pengelola baru: simpan tanpa menghapus jabatan_fungsional_id
                    $updateData['jabatan_struktural_id'] = $jabatanBaru->id;
                    $jabatanFungsional = $pegawai->jabatan_fungsional_id
                        ? \App\Models\Jabatan::with('grade')->find($pegawai->jabatan_fungsional_id)
                        : null;
                    $nilaiFungsional = (float) ($jabatanFungsional?->grade?->nilai ?? 0);
                    $nilaiStruktural = (float) ($jabatanBaru->grade?->nilai ?? 0);
                    $jabatanAktif = $nilaiStruktural >= $nilaiFungsional ? $jabatanBaru : $jabatanFungsional;
                } else {
                    // Kenaikan jabatan fungsional / pelaksana / dokter
                    $updateData['jabatan_fungsional_id'] = $jabatanBaru->id;
                    $jabatanStruktural = $pegawai->jabatan_struktural_id
                        ? \App\Models\Jabatan::with('grade')->find($pegawai->jabatan_struktural_id)
                        : null;
                    $nilaiStruktural = (float) ($jabatanStruktural?->grade?->nilai ?? 0);
                    $nilaiFungsional = (float) ($jabatanBaru->grade?->nilai ?? 0);
                    $jabatanAktif = $nilaiStruktural > $nilaiFungsional ? $jabatanStruktural : $jabatanBaru;
                }

                $updateData['jabatan_id'] = $jabatanAktif->id;
                if ($jabatanAktif->kode_id) {
                    $updateData['grade_id'] = $jabatanAktif->kode_id;
                }

                // Jika usulan disertai pindah unit, mutakhirkan unit pegawai sesuai effective_unit_id / unit_baru_id
                if ($usulan->unit_baru_id) {
                    $targetUnitId = $usulan->effective_unit_id ?? $usulan->unit_baru_id;
                    $updateData['unit_id'] = $targetUnitId;
                }

                $pegawai->update($updateData);
            }

            // Perbarui hasil perhitungan aktif jika ada
            if ($usulan->jabatan?->grade) {
                HasilPerhitungan::where('NIP', $usulan->NIP)
                    ->where('periode', now()->format('Y-m'))
                    ->update([
                        'usulan_jabatan_id' => $usulan->id,
                        'nilai_jabatan' => $usulan->jabatan->grade->nilai,
                    ]);
            }

            // Catat jejak audit
            AuditLog::create([
                'NIP' => $user->NIP,
                'unit_id' => $usulan->unit_id,
                'aksi' => 'Penetapan Jabatan/Grade',
                'objek_type' => 'UsulanJabatan',
                'objek_id' => $usulan->id,
                'nilai_sebelum' => ['status' => $statusSebelum],
                'nilai_sesudah' => ['status' => 'ditetapkan', 'sk' => $validated['sk_penetapan'] ?? null],
                'alasan' => $validated['catatan'] ?? 'Penetapan resmi oleh UPT Remunerasi',
                'dicatat_at' => Carbon::now(),
            ]);

            $namaPegawai = $usulan->pegawai?->nama ?? $usulan->NIP;
            $jabatanBaru = $usulan->jabatan?->nama_jabatan ?? 'Jabatan Baru';
            NotifikasiService::kirimKeRole(
                'kepegawaian',
                (int) $usulan->unit_id,
                'Penetapan SK Jabatan/Grade Selesai',
                "Usulan jabatan/grade atas nama {$namaPegawai} ({$jabatanBaru}) telah ditetapkan resmi oleh UPT Remunerasi."
            );
            NotifikasiService::kirimKePegawai(
                $usulan->NIP,
                'Perubahan Jabatan/Grade Anda Ditetapkan',
                "Selamat, penetapan jabatan/grade Anda menjadi {$jabatanBaru} telah resmi disahkan oleh UPT Remunerasi."
            );

            return response()->json([
                'message' => 'Usulan jabatan dan grade pegawai berhasil ditetapkan.',
                'usulan' => [
                    'id' => $usulan->id,
                    'nip' => $usulan->NIP,
                    'nama' => $usulan->pegawai?->nama,
                    'status' => $usulan->status,
                    'jabatan' => $usulan->jabatan?->nama_jabatan,
                    'grade' => $usulan->jabatan?->grade?->kode_grade,
                ],
            ]);
        });
    }
}
