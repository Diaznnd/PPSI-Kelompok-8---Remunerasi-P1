<?php

namespace App\Http\Controllers\UptRemunerasi;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Grade;
use App\Models\Jabatan;
use App\Models\ParameterRemunerasi;
use App\Models\Pegawai;
use App\Models\UnitKerja;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

class MasterDataController extends Controller
{
    protected function authorizeUpt(Request $request): void
    {
        $user = $request->user();
        if (! $user || ! $user->hasRole('upt_remunerasi')) {
            abort(403, 'Akses ditolak: Anda tidak memiliki wewenang sebagai UPT Remunerasi.');
        }
    }

    // ==========================================
    // 1. MASTER UNIT KERJA
    // ==========================================
    public function listUnits(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $units = UnitKerja::with(['roleUnits.akun.pegawai'])
            ->withCount([
                'pengajuanP1',
                'pegawai as jumlah_pegawai' => fn ($q) => $q->where('aktif', true),
            ])
            ->orderBy('id')
            ->get()
            ->map(function ($u) {
                $pjRole = $u->roleUnits->firstWhere('peran', 'penanggung_jawab');
                $bendRole = $u->roleUnits->firstWhere('peran', 'bendahara');

                return [
                    'id' => $u->id,
                    'kode' => $u->kode ?? ('UNIT-'.$u->id),
                    'nama' => $u->nama,
                    'jenis' => $u->jenis,
                    'tipe' => $u->jenis,
                    'induk' => $u->induk ?? '-',
                    'pimpinan' => $pjRole?->akun?->pegawai?->nama ?? 'Belum Ditugaskan',
                    'bendahara' => $bendRole?->akun?->pegawai?->nama ?? 'Belum Ditugaskan',
                    'jumlah_pegawai' => (int) ($u->jumlah_pegawai ?? 0),
                    'aktif' => (bool) $u->aktif,
                    'jumlah_pengajuan' => $u->pengajuan_p1_count,
                ];
            });

        return response()->json(['data' => $units]);
    }

    public function storeUnit(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $validated = $request->validate([
            'kode' => 'nullable|string|max:30',
            'nama' => 'required|string|max:150|unique:unit_kerja,nama',
            'jenis' => 'required|string|max:50',
            'induk' => 'nullable|string|max:100',
            'aktif' => 'boolean',
        ]);

        $unit = UnitKerja::create($validated);

        return response()->json(['message' => 'Unit kerja berhasil ditambahkan.', 'data' => $unit], 201);
    }

    public function updateUnit(Request $request, string $id): JsonResponse
    {
        $this->authorizeUpt($request);

        $unit = UnitKerja::findOrFail($id);
        $validated = $request->validate([
            'kode' => 'nullable|string|max:30',
            'nama' => 'required|string|max:150|unique:unit_kerja,nama,'.$unit->id,
            'jenis' => 'required|string|max:50',
            'induk' => 'nullable|string|max:100',
            'aktif' => 'boolean',
        ]);

        $unit->update($validated);

        return response()->json(['message' => 'Unit kerja berhasil diperbarui.', 'data' => $unit]);
    }

    public function toggleUnitStatus(Request $request, string $id): JsonResponse
    {
        $this->authorizeUpt($request);

        $unit = UnitKerja::findOrFail($id);
        $unit->aktif = ! $unit->aktif;
        $unit->save();

        return response()->json([
            'message' => 'Status unit kerja berhasil diubah.',
            'aktif' => $unit->aktif,
        ]);
    }

    // ==========================================
    // 2. MASTER GRADE & JABATAN
    // ==========================================
    public function listGrades(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $pir = (float) (ParameterRemunerasi::where('kode', 'PIR')->value('nilai') ?? 3000);
        $persenP1 = (float) (ParameterRemunerasi::where('kode', 'PERSEN_P1')->value('nilai') ?? 40);

        // Rentang poin resmi Peraturan Rektor UNAND No. 2 Tahun 2026 (Tabel 3.1 - 3.5)
        $rentangPoin = [
            17 => ['min' => 6264, 'max' => 7517, 'mean' => 6891],
            16 => ['min' => 5219, 'max' => 6263, 'mean' => 5741],
            15 => ['min' => 4348, 'max' => 5218, 'mean' => 4783],
            14 => ['min' => 3623, 'max' => 4347, 'mean' => 3985],
            13 => ['min' => 3018, 'max' => 3622, 'mean' => 3320],
            12 => ['min' => 2514, 'max' => 3017, 'mean' => 2766],
            11 => ['min' => 2094, 'max' => 2513, 'mean' => 2304],
            10 => ['min' => 1744, 'max' => 2094, 'mean' => 1919],
            9 => ['min' => 1453, 'max' => 1743, 'mean' => 1598],
            8 => ['min' => 1312, 'max' => 1452, 'mean' => 1382],
            7 => ['min' => 1190, 'max' => 1311, 'mean' => 1251],
            6 => ['min' => 997,  'max' => 1189, 'mean' => 1093],
            5 => ['min' => 903,  'max' => 996,  'mean' => 950],
            4 => ['min' => 856,  'max' => 902,  'mean' => 879],
            3 => ['min' => 810,  'max' => 855,  'mean' => 833],
            2 => ['min' => 498,  'max' => 809,  'mean' => 654],
            1 => ['min' => 432,  'max' => 497,  'mean' => 465],
        ];

        $grades = Grade::with('jabatan')
            ->get()
            ->map(function ($g) use ($pir, $persenP1, $rentangPoin) {
                preg_match('/\d+/', (string) $g->kode_grade, $m);
                $gradeNum = isset($m[0]) ? (int) $m[0] : 1;
                $rawNilai = (float) $g->nilai;
                $nilaiRupiah = $rawNilai >= 50000 ? $rawNilai : round($rawNilai * $pir);
                $nilaiPoin = $pir > 0 ? round($nilaiRupiah / $pir) : 0;
                $p1Gross = round(($nilaiRupiah * $persenP1) / 100);
                $range = $rentangPoin[$gradeNum] ?? ['min' => $nilaiPoin, 'max' => $nilaiPoin, 'mean' => $nilaiPoin];

                return [
                    'id' => $g->id,
                    'grade' => $gradeNum,
                    'kode_grade' => $g->kode_grade,
                    'min_poin' => $range['min'],
                    'max_poin' => $range['max'],
                    'mean_poin' => $range['mean'],
                    'nilai_poin' => $nilaiPoin,
                    'nilai' => $nilaiRupiah,
                    'nilai_rupiah' => $nilaiRupiah,
                    'p1_gross' => $p1Gross,
                    'berlaku_sejak' => '2026-01-01',
                    'dasar_hukum' => 'Peraturan Rektor No. 2/2026',
                    'aktif' => (bool) ($g->aktif ?? true),
                    'daftar_jabatan' => $g->jabatan->pluck('nama_jabatan'),
                ];
            })
            ->sortByDesc('grade')
            ->values();

        $kategoriLabelMap = [
            'pejabat_pengelola_dosen' => 'Pejabat Pengelola Dosen',
            'pejabat_pengelola_tendik' => 'Pejabat Pengelola Tendik',
            'dosen_fungsional' => 'Dosen Fungsional',
            'dokter' => 'Dokter',
            'tendik_fungsional_pelaksana' => 'Tendik Fungsional & Pelaksana',
        ];

        $jabatanList = Jabatan::with('grade')
            ->orderByDesc('kode_id')
            ->orderBy('nama_jabatan')
            ->get()
            ->map(function ($j) use ($pir, $persenP1, $kategoriLabelMap) {
                $kodeGrade = $j->grade?->kode_grade ?? '-';
                preg_match('/\d+/', (string) $kodeGrade, $m);
                $gradeNum = isset($m[0]) ? (int) $m[0] : 0;
                $rawNilai = (float) ($j->grade?->nilai ?? 0);
                $nilaiRupiah = $rawNilai >= 50000 ? $rawNilai : round($rawNilai * $pir);
                $p1Gross = round(($nilaiRupiah * $persenP1) / 100);

                return [
                    'id' => $j->id,
                    'nama' => $j->nama_jabatan,
                    'kategori_kode' => $j->kategori ?? 'tendik_fungsional_pelaksana',
                    'kategori' => $kategoriLabelMap[$j->kategori ?? ''] ?? 'Tendik Fungsional & Pelaksana',
                    'grade' => $gradeNum,
                    'kode_grade' => $kodeGrade,
                    'nilai_rupiah' => $nilaiRupiah,
                    'p1_gross' => $p1Gross,
                    'status' => 'aktif',
                ];
            })
            ->values();

        return response()->json([
            'pir' => $pir,
            'persen_p1' => $persenP1,
            'data' => $grades,
            'jabatan_list' => $jabatanList,
        ]);
    }

    public function updateGrade(Request $request, string $id): JsonResponse
    {
        $this->authorizeUpt($request);

        $grade = Grade::findOrFail($id);
        $validated = $request->validate([
            'nilai' => 'required|numeric|min:0',
        ]);

        $pir = (float) (ParameterRemunerasi::where('kode', 'PIR')->value('nilai') ?? 3000);
        $nilaiBaru = (float) $validated['nilai'];
        if ($nilaiBaru > 0 && $nilaiBaru < 50000) {
            $nilaiBaru = round($nilaiBaru * $pir);
        }

        $nilaiLama = $grade->nilai;
        $grade->nilai = $nilaiBaru;
        $grade->save();

        // Audit log
        AuditLog::create([
            'NIP' => $request->user()->NIP,
            'aksi' => 'Perubahan Nilai Grade',
            'objek_type' => 'Grade',
            'objek_id' => $grade->id,
            'nilai_sebelum' => ['nilai' => $nilaiLama],
            'nilai_sesudah' => ['nilai' => $grade->nilai],
            'alasan' => 'Penyesuaian nilai remunerasi grade oleh UPT',
            'dicatat_at' => Carbon::now(),
        ]);

        return response()->json(['message' => 'Nilai grade berhasil diperbarui.', 'data' => $grade]);
    }

    /**
     * Aktifkan / nonaktifkan grade. Penonaktifan ditolak bila grade masih dipakai
     * pegawai aktif atau masih menjadi grade dari jabatan.
     * PATCH /api/upt-remunerasi/master/grade/{id}/toggle
     */
    public function toggleGradeStatus(Request $request, string $id): JsonResponse
    {
        $this->authorizeUpt($request);

        $grade = Grade::findOrFail($id);

        if ($grade->aktif) {
            $jabatanIds = Jabatan::where('kode_id', $grade->id)->pluck('id');
            $jumlahJabatan = $jabatanIds->count();
            $jumlahPegawai = Pegawai::where('aktif', true)
                ->where(function ($q) use ($grade, $jabatanIds) {
                    $q->where('grade_id', $grade->id)->orWhereIn('jabatan_id', $jabatanIds);
                })
                ->count();

            if ($jumlahPegawai > 0 || $jumlahJabatan > 0) {
                return response()->json([
                    'message' => "Grade {$grade->kode_grade} tidak dapat dinonaktifkan karena masih dipakai oleh {$jumlahPegawai} pegawai aktif dan {$jumlahJabatan} jabatan.",
                ], 422);
            }
        }

        $statusLama = (bool) $grade->aktif;
        $grade->aktif = ! $statusLama;
        $grade->save();

        AuditLog::create([
            'NIP' => $request->user()->NIP,
            'aksi' => 'Perubahan Status Grade',
            'objek_type' => 'Grade',
            'objek_id' => $grade->id,
            'nilai_sebelum' => ['aktif' => $statusLama],
            'nilai_sesudah' => ['aktif' => $grade->aktif],
            'alasan' => $grade->aktif ? 'Grade diaktifkan kembali oleh UPT' : 'Grade dinonaktifkan oleh UPT',
            'dicatat_at' => Carbon::now(),
        ]);

        return response()->json([
            'message' => "Grade {$grade->kode_grade} berhasil ".($grade->aktif ? 'diaktifkan' : 'dinonaktifkan').'.',
            'aktif' => $grade->aktif,
        ]);
    }

    // ==========================================
    // 3. PARAMETER REMUNERASI
    // ==========================================
    public function listParameters(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $parameters = ParameterRemunerasi::orderBy('id')->get();

        $riwayatPerParameter = AuditLog::where('objek_type', 'ParameterRemunerasi')
            ->whereIn('objek_id', $parameters->pluck('id'))
            ->orderByDesc('dicatat_at')
            ->orderByDesc('id')
            ->get()
            ->groupBy('objek_id');

        $params = $parameters->map(function (ParameterRemunerasi $p) use ($riwayatPerParameter) {
            $berlakuMulai = $p->berlaku_mulai?->format('Y-m-d') ?? '2026-01-01';
            $dasarHukum = $p->dasar_hukum ?? 'Peraturan Rektor UNAND No. 2 Tahun 2026';
            $logs = $riwayatPerParameter->get($p->id, collect())->values();
            $jumlahRevisi = $logs->count();

            $riwayat = $logs->map(function (AuditLog $log, int $idx) use ($jumlahRevisi, $p) {
                $sesudah = (array) ($log->nilai_sesudah ?? []);
                $sebelum = (array) ($log->nilai_sebelum ?? []);

                return [
                    'versi' => 'Versi '.($jumlahRevisi - $idx + 1),
                    'tanggal' => $sesudah['berlaku_mulai'] ?? $log->dicatat_at?->format('Y-m-d'),
                    'dicatat_at' => $log->dicatat_at?->format('Y-m-d H:i'),
                    'nilai' => (string) (float) ($sesudah['nilai'] ?? $p->nilai),
                    'nilai_sebelum' => isset($sebelum['nilai']) ? (string) (float) $sebelum['nilai'] : null,
                    'dasarHukum' => $sesudah['dasar_hukum'] ?? '-',
                    'alasan' => $log->alasan ?? '',
                    'pelaku' => $log->NIP,
                ];
            });

            // Versi awal: nilai sebelum revisi pertama (atau nilai berlaku bila belum pernah diubah)
            $revisiPertama = $logs->last();
            $nilaiAwal = $revisiPertama ? (($revisiPertama->nilai_sebelum['nilai'] ?? null) ?? $p->nilai) : $p->nilai;
            $riwayat->push([
                'versi' => 'Versi 1 (awal)',
                'tanggal' => $revisiPertama ? '2026-01-01' : $berlakuMulai,
                'dicatat_at' => null,
                'nilai' => (string) (float) $nilaiAwal,
                'nilai_sebelum' => null,
                'dasarHukum' => $revisiPertama ? 'Peraturan Rektor UNAND No. 2 Tahun 2026' : $dasarHukum,
                'alasan' => 'Nilai awal sesuai ketentuan yang berlaku.',
                'pelaku' => null,
            ]);

            return [
                'id' => $p->id,
                'kode' => $p->kode,
                'nama' => $p->nama ?? $p->kode,
                'kelompok' => $p->kategori ?? 'Umum',
                'kategori' => $p->kategori ?? 'Umum',
                'nilai' => (float) $p->nilai,
                'satuan' => $p->satuan ?? '%',
                'keterangan' => $p->keterangan ?? '',
                'dihitung_ambang' => (bool) $p->dihitung_ambang,
                'berlaku_mulai' => $berlakuMulai,
                'berlaku_sejak' => $berlakuMulai,
                'dasar_hukum' => $dasarHukum,
                'status' => 'Berlaku',
                'riwayat' => $riwayat->values(),
            ];
        });

        return response()->json(['data' => $params]);
    }

    public function updateParameter(Request $request, string $id): JsonResponse
    {
        $this->authorizeUpt($request);

        $param = ParameterRemunerasi::findOrFail($id);
        $aturanNilai = $param->kode === 'CUTOFF_TANGGAL_JABATAN'
            ? ['required', 'integer', 'between:1,31']
            : ['required', 'numeric', 'min:0'];

        $validated = $request->validate([
            'nilai' => $aturanNilai,
            'berlaku_mulai' => 'nullable|date',
            'dasar_hukum' => 'nullable|string|max:150',
            'alasan' => 'nullable|string|max:500',
            'dihitung_ambang' => 'nullable|boolean',
        ], [
            'nilai.between' => 'Tanggal batas cut-off harus berupa tanggal 1 sampai 31.',
            'nilai.integer' => 'Tanggal batas cut-off harus berupa bilangan bulat.',
        ]);

        $sebelum = [
            'kode' => $param->kode,
            'nilai' => (float) $param->nilai,
            'berlaku_mulai' => $param->berlaku_mulai?->format('Y-m-d'),
            'dasar_hukum' => $param->dasar_hukum,
            'dihitung_ambang' => (bool) $param->dihitung_ambang,
        ];

        $param->nilai = $validated['nilai'];
        if (! empty($validated['berlaku_mulai'])) {
            $param->berlaku_mulai = $validated['berlaku_mulai'];
        }
        if (! empty($validated['dasar_hukum'])) {
            $param->dasar_hukum = $validated['dasar_hukum'];
        }
        if (array_key_exists('dihitung_ambang', $validated) && $validated['dihitung_ambang'] !== null && $param->kategori === 'Ketidakhadiran') {
            $param->dihitung_ambang = (bool) $validated['dihitung_ambang'];
        }
        $param->save();

        AuditLog::create([
            'NIP' => $request->user()->NIP,
            'aksi' => 'Perubahan Parameter Remunerasi',
            'objek_type' => 'ParameterRemunerasi',
            'objek_id' => $param->id,
            'nilai_sebelum' => $sebelum,
            'nilai_sesudah' => [
                'kode' => $param->kode,
                'nilai' => (float) $param->nilai,
                'berlaku_mulai' => $param->berlaku_mulai?->format('Y-m-d'),
                'dasar_hukum' => $param->dasar_hukum,
                'dihitung_ambang' => (bool) $param->dihitung_ambang,
            ],
            'alasan' => $validated['alasan'] ?? 'Pembaruan konstanta remunerasi resmi universitas',
            'dicatat_at' => Carbon::now(),
        ]);

        return response()->json(['message' => 'Parameter remunerasi berhasil diperbarui.', 'data' => $param]);
    }

    // ==========================================
    // 5. DIREKTORI PEGAWAI (READ-ONLY LINTAS UNIT)
    // ==========================================
    public function listPegawai(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $pegawai = Pegawai::with(['unitKerja', 'usulanJabatanTerakhir.jabatan.grade'])
            ->orderBy('nama')
            ->get()
            ->map(function ($p) {
                $jabatanModel = $p->usulanJabatanTerakhir?->jabatan;
                $kodeGrade = $jabatanModel?->grade?->kode_grade ?? '-';
                $gradeNum = (int) preg_replace('/[^0-9]/', '', (string) $kodeGrade);

                return [
                    'id' => (string) $p->NIP,
                    'nip' => $p->NIP,
                    'nama' => $p->nama,
                    'unit' => $p->unitKerja?->nama ?? '-',
                    'unit_id' => $p->unit_id,
                    'statusPegawai' => $p->status_kepegawaian ?? $p->jenis ?? 'PNS',
                    'jabatan' => $jabatanModel?->nama_jabatan ?? '-',
                    'grade' => $gradeNum ?: $kodeGrade,
                    'kodeGrade' => $kodeGrade,
                    'pangkat' => $p->pangkat_golongan ?? '-',
                    'npwp' => $p->npwp ?? '-',
                    'noRekening' => $p->no_rekening ?? '-',
                    'statusAktif' => $p->aktif ? 'aktif' : 'nonaktif',
                    'berlakuSejak' => $p->tmt?->translatedFormat('d M Y') ?? $p->created_at?->translatedFormat('d M Y') ?? '-',
                ];
            });

        return response()->json([
            'success' => true,
            'total' => $pegawai->count(),
            'data' => $pegawai,
        ]);
    }
}
