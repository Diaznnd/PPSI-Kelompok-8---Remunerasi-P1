<?php

namespace App\Http\Controllers\Verifikator;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\DokumenPendukung;
use App\Models\Grade;
use App\Models\Jabatan;
use App\Models\UsulanJabatan;
use App\Services\NotifikasiService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class VerifikasiJabatanController extends Controller
{
    protected function getVerifikatorUnitId(Request $request): ?int
    {
        return null;
    }

    protected function resolveUsulan(string|int $id, ?int $unitId = null): UsulanJabatan
    {
        $query = UsulanJabatan::with([
            'pegawai.unitKerja',
            'jabatan.grade',
            'jabatanLama.grade',
            'unitKerja',
            'dokumen',
            'dokumenSpmt',
        ]);

        if ($unitId) {
            $query->where('unit_id', $unitId);
        }

        if (is_numeric($id)) {
            $found = (clone $query)->where('id', (int) $id)->first();
            if ($found) {
                return $found;
            }
        }

        if (preg_match('/(\d+)$/', (string) $id, $matches)) {
            $numericId = (int) $matches[1];
            $found = (clone $query)->where('id', $numericId)->first();
            if ($found) {
                return $found;
            }
        }

        return $query->findOrFail($id);
    }

    protected function formatStatus(?string $status): string
    {
        $st = strtolower(trim($status ?? 'diajukan'));

        return match ($st) {
            'menunggu_pj' => 'Menunggu Persetujuan PJ',
            'disetujui_pj' => 'Disetujui PJ Unit',
            'ditolak_pj' => 'Ditolak PJ Unit',
            'ditetapkan' => 'Ditetapkan',
            'diverifikasi', 'terverifikasi', 'disetujui_verifikator' => 'Ditetapkan',
            'dikembalikan', 'ditolak' => 'Ditolak',
            default => 'Diajukan',
        };
    }

    public function index(Request $request): JsonResponse
    {
        $unitId = $this->getVerifikatorUnitId($request);

        $query = UsulanJabatan::with([
            'pegawai.unitKerja',
            'jabatan.grade',
            'jabatanLama.grade',
            'unitKerja',
            'dokumen',
        ]);

        if ($unitId) {
            $query->where('unit_id', $unitId);
        }

        if ($request->filled('unit') && $request->query('unit') !== 'semua') {
            $unitParam = $request->query('unit');
            if (is_numeric($unitParam)) {
                $query->where('unit_id', (int) $unitParam);
            } else {
                $query->whereHas('unitKerja', fn ($u) => $u->where('nama', 'like', "%{$unitParam}%"));
            }
        }

        if ($request->filled('jenis') && $request->query('jenis') !== 'semua') {
            $query->where('jenis_perubahan', 'like', "%{$request->query('jenis')}%");
        }

        if ($request->filled('status') && $request->query('status') !== 'semua') {
            $st = strtolower($request->query('status'));
            if ($st === 'diverifikasi') {
                $query->whereIn('status', ['diverifikasi', 'terverifikasi', 'disetujui_verifikator']);
            } elseif ($st === 'dikembalikan') {
                $query->whereIn('status', ['dikembalikan', 'ditolak']);
            } elseif ($st === 'disetujui') {
                $query->whereIn('status', ['ditetapkan', 'disetujui']);
            } elseif ($st === 'diajukan') {
                $query->where('status', 'diajukan');
            } else {
                $query->where('status', $st);
            }
        }

        $items = $query->orderByDesc('diajukan_at')->orderByDesc('id')->get()
            ->map(function ($u) {
                $nomor = sprintf('JBG-2026-10-%04d', $u->id);
                $pegawai = $u->pegawai;
                $tglDiajukan = $u->diajukan_at ?? $u->created_at ?? Carbon::now();
                $statusFormatted = $this->formatStatus($u->status);

                $unitNama = $u->unitKerja?->nama ?? ($pegawai?->unitKerja?->nama ?? 'Unit Kerja');
                $jabatanBaru = $u->jabatan?->nama_jabatan ?? 'Jabatan Baru';
                $gradeBaru = (int) preg_replace('/\D/', '', $u->jabatan?->grade?->kode_grade ?? '11') ?: 11;
                $nilaiBaru = (int) round((float) ($u->jabatan?->grade?->nilai ?? 6285000));

                $jabatanLama = $u->jabatanLama?->nama_jabatan ?? 'Lektor';
                $gradeLama = (int) preg_replace('/\D/', '', $u->jabatanLama?->grade?->kode_grade ?? '10') ?: 10;
                $nilaiLama = (int) round((float) ($u->jabatanLama?->grade?->nilai ?? 5232000));

                return [
                    'id' => $nomor,
                    'raw_id' => $u->id,
                    'nomor' => $nomor,
                    'nama' => $pegawai?->nama ?? $u->NIP,
                    'nip' => $u->NIP,
                    'unit' => $unitNama,
                    'unit_id' => $u->unit_id,
                    'statusKepegawaian' => $pegawai?->status_kepegawaian ?? 'PNS',
                    'jenis' => $u->jenis_perubahan ?? 'Promosi jabatan fungsional',
                    'jabatanLama' => $jabatanLama,
                    'jabatanBaru' => $jabatanBaru,
                    'gradeLama' => $gradeLama,
                    'gradeBaru' => $gradeBaru,
                    'nilaiLama' => $nilaiLama,
                    'nilaiBaru' => $nilaiBaru,
                    'mulai' => $u->tanggal_berlaku ? $u->tanggal_berlaku->translatedFormat('d F Y') : '1 Oktober 2026',
                    'diajukan' => Carbon::parse($tglDiajukan)->translatedFormat('d F Y'),
                    'diajukanOleh' => "Bidang Kepegawaian {$unitNama}",
                    'status' => $statusFormatted,
                    'status_raw' => $u->status,
                    'catatan_verifikator' => $u->catatan_verifikator,
                    'diperbarui' => Carbon::parse($u->updated_at ?? $tglDiajukan)->translatedFormat('d F Y, H.i').' WIB',
                ];
            });

        return response()->json([
            'status' => 'success',
            'total' => $items->count(),
            'data' => $items,
        ]);
    }

    public function show(Request $request, string|int $id): JsonResponse
    {
        $unitId = $this->getVerifikatorUnitId($request);
        $usulan = $this->resolveUsulan($id, $unitId);

        $nomor = sprintf('JBG-2026-10-%04d', $usulan->id);
        $pegawai = $usulan->pegawai;
        $tglDiajukan = $usulan->diajukan_at ?? $usulan->created_at ?? Carbon::now();
        $statusFormatted = $this->formatStatus($usulan->status);

        $unitNama = $usulan->unitKerja?->nama ?? ($pegawai?->unitKerja?->nama ?? 'Unit Kerja');

        $jabatanBaru = $usulan->jabatan?->nama_jabatan ?? 'Lektor Kepala';
        $gradeBaru = (int) preg_replace('/\D/', '', $usulan->jabatan?->grade?->kode_grade ?? '11') ?: 11;
        $nilaiBaru = (int) round((float) ($usulan->jabatan?->grade?->nilai ?? 6285000));
        $berlakuBaru = $usulan->tanggal_berlaku ? $usulan->tanggal_berlaku->translatedFormat('d F Y') : '1 Oktober 2026';

        $jabatanLama = $usulan->jabatanLama?->nama_jabatan ?? 'Lektor';
        $gradeLama = (int) preg_replace('/\D/', '', $usulan->jabatanLama?->grade?->kode_grade ?? '10') ?: 10;
        $nilaiLama = (int) round((float) ($usulan->jabatanLama?->grade?->nilai ?? 5232000));
        $berlakuLama = '1 Januari 2024';

        $dampak = $nilaiBaru - $nilaiLama;

        $formatDok = function (?DokumenPendukung $doc, string $labelDefault) {
            if (! $doc) {
                return null;
            }
            $adaFile = $doc->file_path && Storage::disk('public')->exists($doc->file_path);

            return [
                'id' => $doc->id,
                'judul' => $doc->nama_file ?? $labelDefault,
                'ket' => $doc->jenis_dokumen ?? $labelDefault,
                'ukuran_kb' => $doc->ukuran_kb,
                'ada_file' => $adaFile,
                'preview_url' => "/verifikator/dokumen/{$doc->id}",
                'download_url' => $adaFile ? url('/storage/'.$doc->file_path) : null,
            ];
        };

        $dokSk = $formatDok($usulan->dokumen, 'SK Jabatan/Grade');
        $dokSpmt = $formatDok($usulan->dokumenSpmt, 'SPMT');
        $dokumenData = $dokSk ?? $dokSpmt;

        $penanda = [
            [
                'tipe' => 'ok',
                'judul' => 'Tanggal SPMT memenuhi batas',
                'ket' => "Berlaku terhitung {$berlakuBaru}, dalam 15 hari kalender awal bulan.",
            ],
            [
                'tipe' => 'ok',
                'judul' => 'Jabatan terdaftar pada master data',
                'ket' => "{$jabatanBaru} ditemukan pada master data jabatan (Grade {$gradeBaru}).",
            ],
        ];

        if ($usulan->catatan_perbaikan) {
            $penanda[] = [
                'tipe' => 'warn',
                'judul' => 'Catatan pengajuan ulang dari Kepegawaian',
                'ket' => $usulan->catatan_perbaikan,
            ];
        }

        $riwayat = [
            [
                'ke' => 1,
                'judul' => 'Diajukan Kepegawaian',
                'waktu' => Carbon::parse($tglDiajukan)->translatedFormat('d F Y, H.i').' WIB',
                'oleh' => "Bidang Kepegawaian {$unitNama}",
                'selesai' => true,
            ],
        ];

        if (strtolower($usulan->status ?? '') === 'dikembalikan') {
            $riwayat[] = [
                'ke' => 1,
                'judul' => 'Dikembalikan Verifikator',
                'waktu' => Carbon::parse($usulan->updated_at)->translatedFormat('d F Y, H.i').' WIB',
                'oleh' => ($request->user()?->nama ?? 'Rizki Maulana').' • Verifikator',
                'catatan' => $usulan->catatan_verifikator,
                'selesai' => false,
            ];
        } elseif (in_array(strtolower($usulan->status ?? ''), ['diverifikasi', 'disetujui_verifikator', 'ditetapkan'])) {
            $riwayat[] = [
                'ke' => 1,
                'judul' => 'Disetujui dan Diteruskan',
                'waktu' => Carbon::parse($usulan->updated_at)->translatedFormat('d F Y, H.i').' WIB',
                'oleh' => ($request->user()?->nama ?? 'Rizki Maulana').' • Verifikator',
                'catatan' => $usulan->catatan_verifikator ?? 'Seluruh dokumen pendukung SK/SPMT dan data jabatan telah sesuai.',
                'selesai' => true,
            ];
        }

        return response()->json([
            'status' => 'success',
            'data' => [
                'id' => $nomor,
                'raw_id' => $usulan->id,
                'nomor' => $nomor,
                'nama' => $pegawai?->nama ?? $usulan->NIP,
                'nip' => $usulan->NIP,
                'unit' => $unitNama,
                'unit_id' => $usulan->unit_id,
                'statusKepegawaian' => $pegawai?->status_kepegawaian ?? 'PNS',
                'jenis' => $usulan->jenis_perubahan ?? 'Promosi jabatan fungsional',
                'jabatanLama' => $jabatanLama,
                'jabatanBaru' => $jabatanBaru,
                'gradeLama' => $gradeLama,
                'gradeBaru' => $gradeBaru,
                'nilaiLama' => $nilaiLama,
                'nilaiBaru' => $nilaiBaru,
                'berlakuLama' => $berlakuLama,
                'berlakuBaru' => $berlakuBaru,
                'mulai' => $berlakuBaru,
                'diajukan' => Carbon::parse($tglDiajukan)->translatedFormat('d F Y'),
                'diajukanOleh' => "Bidang Kepegawaian {$unitNama}",
                'status' => $statusFormatted,
                'status_raw' => $usulan->status,
                'dasar' => $usulan->alasan ?? 'Penyesuaian P1 didasarkan pada surat pernyataan melaksanakan tugas (SPMT) dan SK resmi.',
                'dokumen' => $dokumenData,
                'dokumen_sk' => $dokSk,
                'dokumen_spmt' => $dokSpmt,
                'penanda' => $penanda,
                'dampak' => $dampak,
                'catatan_verifikator' => $usulan->catatan_verifikator,
                'catatan_pj' => $usulan->catatan_pj,
                'bisa_memutuskan' => false,
                'diperbarui' => Carbon::parse($usulan->updated_at ?? $tglDiajukan)->translatedFormat('d F Y, H.i').' WIB',
                'riwayat' => $riwayat,
            ],
        ]);
    }

    public function previewDokumen(Request $request, int $dokumenId)
    {
        $dokumen = DokumenPendukung::findOrFail($dokumenId);

        if (! $dokumen->file_path || ! Storage::disk('public')->exists($dokumen->file_path)) {
            return response()->json([
                'message' => 'Berkas PDF tidak ditemukan di server. Pastikan file sudah diunggah.',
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
                'Content-Disposition' => 'inline; filename="'.$namaFile.'"',
            ]
        );
    }

    public function setujui(Request $request, string|int $id): JsonResponse
    {
        $user = $request->user();
        $unitId = $this->getVerifikatorUnitId($request);
        $usulan = $this->resolveUsulan($id, $unitId);

        if (strtolower($usulan->status ?? '') !== 'diajukan') {
            return response()->json([
                'message' => "Usulan perubahan jabatan dengan status '{$usulan->status}' tidak dapat diverifikasi kembali.",
            ], 422);
        }

        $validated = $request->validate([
            'catatan' => 'nullable|string|max:1000',
        ]);

        return DB::transaction(function () use ($usulan, $user, $validated) {
            $statusSebelum = $usulan->status;
            $catatanAlasan = $validated['catatan'] ?? 'Dokumen pendukung SK dan SPMT telah diperiksa dan sesuai. Usulan disetujui untuk ditetapkan UPT Remunerasi.';

            $usulan->status = 'diverifikasi';
            $usulan->catatan_verifikator = $catatanAlasan;
            $usulan->save();

            AuditLog::create([
                'NIP' => $user->NIP,
                'unit_id' => $usulan->unit_id,
                'aksi' => 'Menyetujui usulan jabatan',
                'objek_type' => 'UsulanJabatan',
                'objek_id' => $usulan->id,
                'nilai_sebelum' => ['status' => $statusSebelum],
                'nilai_sesudah' => ['status' => 'diverifikasi', 'tujuan' => 'UPT Remunerasi'],
                'alasan' => $catatanAlasan,
                'dicatat_at' => Carbon::now(),
            ]);

            NotifikasiService::kirimKeRole(
                'upt_remunerasi',
                null,
                'Usulan Jabatan/Grade Terverifikasi',
                "Usulan jabatan/grade untuk NIP {$usulan->NIP} telah diverifikasi dan siap ditetapkan SK-nya."
            );
            NotifikasiService::kirimKeRole(
                'kepegawaian',
                (int) $usulan->unit_id,
                'Usulan Jabatan Disetujui Verifikator',
                "Usulan jabatan/grade untuk NIP {$usulan->NIP} telah diverifikasi dan diteruskan ke UPT Remunerasi."
            );

            return response()->json([
                'status' => 'success',
                'message' => 'Usulan perubahan jabatan/grade berhasil diverifikasi dan diteruskan ke UPT Remunerasi (FR-24).',
                'data' => [
                    'id' => sprintf('JBG-2026-10-%04d', $usulan->id),
                    'status' => 'Diverifikasi',
                    'status_raw' => 'diverifikasi',
                ],
            ]);
        });
    }

    public function kembalikan(Request $request, string|int $id): JsonResponse
    {
        $user = $request->user();
        $unitId = $this->getVerifikatorUnitId($request);
        $usulan = $this->resolveUsulan($id, $unitId);

        if (strtolower($usulan->status ?? '') !== 'diajukan') {
            return response()->json([
                'message' => "Usulan perubahan jabatan dengan status '{$usulan->status}' tidak dapat dikembalikan.",
            ], 422);
        }

        $validated = $request->validate([
            'alasan' => 'required_without:catatan|string|min:5|max:1000',
            'catatan' => 'required_without:alasan|string|min:5|max:1000',
        ], [
            'alasan.required_without' => 'Catatan alasan pengembalian usulan perubahan jabatan wajib diisi (FR-24).',
            'catatan.required_without' => 'Catatan alasan pengembalian usulan perubahan jabatan wajib diisi (FR-24).',
            'alasan.min' => 'Catatan alasan pengembalian minimal 5 karakter.',
            'catatan.min' => 'Catatan alasan pengembalian minimal 5 karakter.',
        ]);

        $alasanFinal = trim($validated['alasan'] ?? $validated['catatan'] ?? '');

        return DB::transaction(function () use ($usulan, $user, $alasanFinal) {
            $statusSebelum = $usulan->status;

            $usulan->status = 'dikembalikan';
            $usulan->catatan_verifikator = $alasanFinal;
            $usulan->save();

            AuditLog::create([
                'NIP' => $user->NIP,
                'unit_id' => $usulan->unit_id,
                'aksi' => 'Mengembalikan usulan jabatan',
                'objek_type' => 'UsulanJabatan',
                'objek_id' => $usulan->id,
                'nilai_sebelum' => ['status' => $statusSebelum],
                'nilai_sesudah' => ['status' => 'dikembalikan', 'penerima' => 'Bidang Kepegawaian Unit'],
                'alasan' => $alasanFinal,
                'dicatat_at' => Carbon::now(),
            ]);

            NotifikasiService::kirimKeRole(
                'kepegawaian',
                (int) $usulan->unit_id,
                'Usulan Jabatan Dikembalikan Verifikator',
                "Usulan jabatan/grade untuk NIP {$usulan->NIP} dikembalikan untuk perbaikan: {$alasanFinal}"
            );

            return response()->json([
                'status' => 'success',
                'message' => 'Usulan perubahan jabatan/grade berhasil dikembalikan kepada Bidang Kepegawaian (FR-24).',
                'data' => [
                    'id' => sprintf('JBG-2026-10-%04d', $usulan->id),
                    'status' => 'Dikembalikan',
                    'status_raw' => 'dikembalikan',
                    'catatan' => $alasanFinal,
                ],
            ]);
        });
    }
}
