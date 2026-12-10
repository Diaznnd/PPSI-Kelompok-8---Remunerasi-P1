<?php

namespace App\Http\Controllers\UptRemunerasi;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\KonfigurasiSistem;
use App\Models\ParameterRemunerasi;
use App\Services\PeriodeLockService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

class KonfigurasiController extends Controller
{
    protected function authorizeUpt(Request $request): void
    {
        $user = $request->user();
        if (! $user || ! $user->hasRole('upt_remunerasi')) {
            abort(403, 'Akses ditolak: Anda tidak memiliki wewenang sebagai UPT Remunerasi.');
        }
    }

    /**
     * Ambil konfigurasi sistem
     */
    public function index(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $config = [
            'periode_aktif' => $this->getPeriodeAktif(),
            'batas_pengajuan' => $this->getBatasPengajuan(),
            'mode_sistem' => $this->getModeSistem(),
            'fitur' => [
                'notifikasi_otomatis' => $this->getFiturStatus('notifikasi_otomatis'),
                'validasi_ketat' => $this->getFiturStatus('validasi_ketat'),
            ],
            'parameter_remunerasi' => $this->getParameterRemunerasi(),
        ];

        return response()->json($config);
    }

    /**
     * Update konfigurasi periode aktif
     */
    public function updatePeriodeAktif(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $validated = $request->validate([
            'periode' => 'required|string|regex:/^\d{4}-\d{2}$/',
        ]);

        $periodeSebelum = $this->getPeriodeAktif();

        KonfigurasiSistem::simpan('periode_aktif', $validated['periode'], $request->user()->NIP);

        // Audit log
        AuditLog::create([
            'NIP' => $request->user()->NIP,
            'aksi' => 'Update Periode Aktif',
            'objek_type' => 'Konfigurasi',
            'objek_id' => null,
            'nilai_sebelum' => ['periode' => $periodeSebelum],
            'nilai_sesudah' => ['periode' => $validated['periode']],
            'alasan' => 'Perubahan periode remunerasi aktif',
            'dicatat_at' => Carbon::now(),
        ]);

        return response()->json([
            'message' => 'Periode aktif berhasil diperbarui.',
            'periode' => $validated['periode'],
        ]);
    }

    /**
     * Update batas tanggal pengajuan
     */
    public function updateBatasPengajuan(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $validated = $request->validate([
            'tanggal' => 'required|integer|min:1|max:28',
        ]);

        $batasSebelum = $this->getBatasPengajuan();

        KonfigurasiSistem::simpan('batas_pengajuan', (int) $validated['tanggal'], $request->user()->NIP);

        // Audit log
        AuditLog::create([
            'NIP' => $request->user()->NIP,
            'aksi' => 'Update Batas Pengajuan',
            'objek_type' => 'Konfigurasi',
            'objek_id' => null,
            'nilai_sebelum' => ['tanggal' => $batasSebelum],
            'nilai_sesudah' => ['tanggal' => $validated['tanggal']],
            'alasan' => 'Perubahan batas waktu pengajuan remunerasi',
            'dicatat_at' => Carbon::now(),
        ]);

        return response()->json([
            'message' => 'Batas pengajuan berhasil diperbarui.',
            'tanggal' => $validated['tanggal'],
        ]);
    }

    /**
     * Toggle mode sistem (normal/maintenance)
     */
    public function toggleModeSistem(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $validated = $request->validate([
            'mode' => 'required|string|in:normal,maintenance,read_only',
            'alasan' => 'nullable|string|max:500',
        ]);

        $modeSebelum = $this->getModeSistem();

        KonfigurasiSistem::simpan('mode_sistem', $validated['mode'], $request->user()->NIP);

        // Audit log
        AuditLog::create([
            'NIP' => $request->user()->NIP,
            'aksi' => 'Ubah Mode Sistem',
            'objek_type' => 'Konfigurasi',
            'objek_id' => null,
            'nilai_sebelum' => ['mode' => $modeSebelum],
            'nilai_sesudah' => ['mode' => $validated['mode']],
            'alasan' => $validated['alasan'] ?? 'Perubahan mode sistem',
            'dicatat_at' => Carbon::now(),
        ]);

        return response()->json([
            'message' => 'Mode sistem berhasil diubah.',
            'mode' => $validated['mode'],
        ]);
    }

    /**
     * Toggle status fitur
     */
    public function toggleFitur(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $validated = $request->validate([
            'fitur' => 'required|string|in:notifikasi_otomatis,validasi_ketat',
            'aktif' => 'required|boolean',
        ]);

        $statusSebelum = $this->getFiturStatus($validated['fitur']);

        KonfigurasiSistem::simpan("fitur_{$validated['fitur']}", (bool) $validated['aktif'], $request->user()->NIP);

        // Audit log
        AuditLog::create([
            'NIP' => $request->user()->NIP,
            'aksi' => 'Toggle Fitur',
            'objek_type' => 'Konfigurasi',
            'objek_id' => null,
            'nilai_sebelum' => ['fitur' => $validated['fitur'], 'aktif' => $statusSebelum],
            'nilai_sesudah' => ['fitur' => $validated['fitur'], 'aktif' => $validated['aktif']],
            'alasan' => 'Perubahan status fitur sistem',
            'dicatat_at' => Carbon::now(),
        ]);

        return response()->json([
            'message' => 'Status fitur berhasil diubah.',
            'fitur' => $validated['fitur'],
            'aktif' => $validated['aktif'],
        ]);
    }

    /**
     * Update parameter remunerasi batch
     */
    public function updateParameterBatch(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $validated = $request->validate([
            'parameters' => 'required|array',
            'parameters.*.id' => 'required|integer|exists:parameter_remunerasi,id',
            'parameters.*.nilai' => 'required|numeric',
        ]);

        $updated = [];

        foreach ($validated['parameters'] as $param) {
            $parameter = ParameterRemunerasi::findOrFail($param['id']);
            $nilaiLama = $parameter->nilai;
            $parameter->nilai = $param['nilai'];
            $parameter->save();

            $updated[] = [
                'id' => $parameter->id,
                'kode' => $parameter->kode,
                'nilai_lama' => (float) $nilaiLama,
                'nilai_baru' => (float) $parameter->nilai,
            ];

            // Audit log
            AuditLog::create([
                'NIP' => $request->user()->NIP,
                'aksi' => 'Update Parameter Batch',
                'objek_type' => 'ParameterRemunerasi',
                'objek_id' => $parameter->id,
                'nilai_sebelum' => ['kode' => $parameter->kode, 'nilai' => $nilaiLama],
                'nilai_sesudah' => ['kode' => $parameter->kode, 'nilai' => $parameter->nilai],
                'alasan' => 'Pembaruan batch parameter remunerasi',
                'dicatat_at' => Carbon::now(),
            ]);
        }

        return response()->json([
            'message' => count($updated).' parameter berhasil diperbarui.',
            'updated' => $updated,
        ]);
    }

    /**
     * Backup konfigurasi
     */
    public function backup(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $backup = [
            'timestamp' => now()->toIso8601String(),
            'periode_aktif' => $this->getPeriodeAktif(),
            'batas_pengajuan' => $this->getBatasPengajuan(),
            'mode_sistem' => $this->getModeSistem(),
            'fitur' => [
                'notifikasi_otomatis' => $this->getFiturStatus('notifikasi_otomatis'),
                'validasi_ketat' => $this->getFiturStatus('validasi_ketat'),
            ],
            'parameter_remunerasi' => ParameterRemunerasi::all()->map(fn ($p) => [
                'id' => $p->id,
                'kode' => $p->kode,
                'kategori' => $p->kategori,
                'nilai' => (float) $p->nilai,
            ]),
        ];

        // Simpan backup permanen ke tabel konfigurasi_sistem
        $backupKey = 'backup_config_'.now()->timestamp;
        KonfigurasiSistem::simpan($backupKey, $backup, $request->user()->NIP);

        return response()->json([
            'message' => 'Backup konfigurasi berhasil dibuat.',
            'backup_key' => $backupKey,
            'backup' => $backup,
        ]);
    }

    /**
     * Kunci atau buka kunci periode pembayaran P1 oleh UPT Remunerasi
     */
    public function kunciPeriode(Request $request, PeriodeLockService $periodeLock): JsonResponse
    {
        $this->authorizeUpt($request);

        $validated = $request->validate([
            'periode' => 'required|string|regex:/^\d{4}-\d{2}$/',
            'aksi' => 'required|string|in:kunci,buka',
        ]);

        $statusBaru = $periodeLock->setOverride($validated['periode'], $validated['aksi']);

        AuditLog::create([
            'NIP' => $request->user()->NIP,
            'aksi' => $validated['aksi'] === 'buka' ? 'Buka Kunci Periode P1' : 'Kunci Periode P1',
            'objek_type' => 'Periode',
            'objek_id' => null,
            'nilai_sesudah' => $statusBaru,
            'alasan' => $validated['aksi'] === 'buka'
                ? "UPT Remunerasi membuka kembali kunci periode {$validated['periode']}"
                : "UPT Remunerasi mengunci periode {$validated['periode']}",
            'dicatat_at' => Carbon::now(),
        ]);

        return response()->json([
            'message' => $validated['aksi'] === 'buka'
                ? "Kunci periode {$statusBaru['label']} berhasil dibuka kembali."
                : "Periode {$statusBaru['label']} berhasil dikunci.",
            'data' => $statusBaru,
        ]);
    }

    /**
     * Pengaturan penandatangan & pola penomoran dokumen (Dokumen Template).
     * GET /api/upt-remunerasi/konfigurasi/dokumen
     */
    public function dokumen(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        return response()->json(['data' => $this->getPengaturanDokumen()]);
    }

    /**
     * Simpan pengaturan penandatangan & pola penomoran dokumen secara permanen.
     * PUT /api/upt-remunerasi/konfigurasi/dokumen
     */
    public function updateDokumen(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $aturanPenandatangan = fn (string $p): array => [
            "{$p}" => 'required|array',
            "{$p}.nama" => 'required|string|max:150',
            "{$p}.nip" => 'required|string|max:30',
            "{$p}.jabatan" => 'required|string|max:150',
            "{$p}.pangkatGolongan" => 'nullable|string|max:100',
            "{$p}.nomorSk" => 'nullable|string|max:100',
            "{$p}.berlakuMulai" => 'nullable|date',
        ];

        $validated = $request->validate(array_merge(
            $aturanPenandatangan('kepalaUpt'),
            $aturanPenandatangan('penanggungJawab'),
            [
                'formatNomorAmprah' => 'required|string|max:100',
                'formatNomorRekap' => 'required|string|max:100',
                'kotaTandaTangan' => 'required|string|max:60',
            ]
        ), [
            '*.nama.required' => 'Nama penandatangan wajib diisi.',
            '*.nip.required' => 'NIP penandatangan wajib diisi.',
            '*.jabatan.required' => 'Jabatan naskah dinas wajib diisi.',
        ]);

        $sebelum = $this->getPengaturanDokumen();
        KonfigurasiSistem::simpan('pengaturan_dokumen', $validated, $request->user()->NIP);

        AuditLog::create([
            'NIP' => $request->user()->NIP,
            'aksi' => 'Update Pengaturan Dokumen',
            'objek_type' => 'Konfigurasi',
            'objek_id' => null,
            'nilai_sebelum' => $sebelum,
            'nilai_sesudah' => $validated,
            'alasan' => 'Perubahan penandatangan & pola penomoran dokumen resmi',
            'dicatat_at' => Carbon::now(),
        ]);

        return response()->json([
            'message' => 'Pengaturan penandatangan & format nomor dokumen berhasil disimpan.',
            'data' => $validated,
        ]);
    }

    // ==========================================
    // HELPER METHODS
    // ==========================================

    protected function getPeriodeAktif(): string
    {
        return (string) KonfigurasiSistem::ambil('periode_aktif', PeriodeLockService::periodeBerjalan());
    }

    protected function getBatasPengajuan(): int
    {
        return (int) KonfigurasiSistem::ambil('batas_pengajuan', 5);
    }

    protected function getModeSistem(): string
    {
        return (string) KonfigurasiSistem::ambil('mode_sistem', 'normal');
    }

    protected function getFiturStatus(string $fitur): bool
    {
        return (bool) KonfigurasiSistem::ambil("fitur_{$fitur}", true);
    }

    protected function getParameterRemunerasi(): array
    {
        return ParameterRemunerasi::all()->map(fn ($p) => [
            'id' => $p->id,
            'kode' => $p->kode,
            'kategori' => $p->kategori,
            'nilai' => (float) $p->nilai,
            'berlaku_mulai' => $p->berlaku_mulai?->format('Y-m-d'),
        ])->toArray();
    }

    /**
     * @return array<string, mixed>
     */
    protected function getPengaturanDokumen(): array
    {
        $bawaan = [
            'kepalaUpt' => [
                'nama' => '',
                'nip' => '',
                'jabatan' => 'Kepala UPT Remunerasi',
                'pangkatGolongan' => '',
                'nomorSk' => '',
                'berlakuMulai' => null,
            ],
            'penanggungJawab' => [
                'nama' => '',
                'nip' => '',
                'jabatan' => 'Wakil Rektor II (Bidang Keuangan & Umum)',
                'pangkatGolongan' => '',
                'nomorSk' => '',
                'berlakuMulai' => null,
            ],
            'formatNomorAmprah' => 'AMP/P1/{TAHUN}/{BULAN}/{UNIT}/{URUT}',
            'formatNomorRekap' => 'REKAP/P1/{TAHUN}/{BULAN}/{URUT}',
            'kotaTandaTangan' => 'Padang',
        ];

        return array_replace_recursive($bawaan, (array) KonfigurasiSistem::ambil('pengaturan_dokumen', []));
    }
}
