<?php

namespace App\Http\Controllers\UptRemunerasi;

use App\Http\Controllers\Controller;
use App\Models\Amprah;
use App\Models\AuditLog;
use App\Models\HasilPerhitungan;
use App\Models\KonfigurasiSistem;
use App\Models\ParameterRemunerasi;
use App\Models\PengajuanP1;
use App\Models\PresensiReport;
use App\Models\UnitKerja;
use App\Services\PengaturanDokumenService;
use App\Services\PeriodeLockService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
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

    public function updatePeriodeAktif(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $validated = $request->validate([
            'periode' => 'required|string|regex:/^\d{4}-\d{2}$/',
        ]);

        $periodeSebelum = $this->getPeriodeAktif();

        KonfigurasiSistem::simpan('periode_aktif', $validated['periode'], $request->user()->NIP);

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

    public function updateBatasPengajuan(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $validated = $request->validate([
            'tanggal' => 'required|integer|min:1|max:28',
        ]);

        $batasSebelum = $this->getBatasPengajuan();

        KonfigurasiSistem::simpan('batas_pengajuan', (int) $validated['tanggal'], $request->user()->NIP);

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

    public function toggleModeSistem(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $validated = $request->validate([
            'mode' => 'required|string|in:normal,maintenance,read_only',
            'alasan' => 'nullable|string|max:500',
        ]);

        $modeSebelum = $this->getModeSistem();

        KonfigurasiSistem::simpan('mode_sistem', $validated['mode'], $request->user()->NIP);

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

    public function toggleFitur(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $validated = $request->validate([
            'fitur' => 'required|string|in:notifikasi_otomatis,validasi_ketat',
            'aktif' => 'required|boolean',
        ]);

        $statusSebelum = $this->getFiturStatus($validated['fitur']);

        KonfigurasiSistem::simpan("fitur_{$validated['fitur']}", (bool) $validated['aktif'], $request->user()->NIP);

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

        $backupKey = 'backup_config_'.now()->timestamp;
        KonfigurasiSistem::simpan($backupKey, $backup, $request->user()->NIP);

        return response()->json([
            'message' => 'Backup konfigurasi berhasil dibuat.',
            'backup_key' => $backupKey,
            'backup' => $backup,
        ]);
    }

    public function kunciPeriode(Request $request, PeriodeLockService $periodeLock): JsonResponse
    {
        $this->authorizeUpt($request);

        $validated = $request->validate([
            'periode' => 'required|string|regex:/^\d{4}-\d{2}$/',
            'aksi' => 'required|string|in:kunci,buka',
        ]);

        $statusBaru = $periodeLock->setOverride($validated['periode'], $validated['aksi'], $request->user()->NIP);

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

    public function daftarPeriode(Request $request, PeriodeLockService $periodeLock): JsonResponse
    {
        $this->authorizeUpt($request);

        $codes = [];
        $sekarang = Carbon::createFromFormat('Y-m-d', PeriodeLockService::periodeBerjalan().'-01')->startOfMonth();
        for ($i = 0; $i < 12; $i++) {
            $codes[] = (clone $sekarang)->subMonths($i)->format('Y-m');
        }

        $codes = array_merge(
            $codes,
            [$this->getPeriodeAktif()],
            $periodeLock->getRegisteredPeriodes(),
            PengajuanP1::distinct()->pluck('periode')->all(),
            PresensiReport::distinct()->pluck('periode')->all()
        );

        $codes = array_values(array_unique(array_filter(
            $codes,
            fn ($c) => is_string($c) && preg_match('/^\d{4}-\d{2}$/', $c)
        )));
        rsort($codes);

        $units = UnitKerja::where('aktif', true)->orderBy('nama')->get();
        if ($units->isEmpty()) {
            $units = UnitKerja::orderBy('nama')->get();
        }

        $pengajuanAll = PengajuanP1::whereIn('periode', $codes)->orderByDesc('id')->get();
        $pengajuanIds = $pengajuanAll->pluck('id')->all();

        $amprahTerbitMap = $pengajuanIds === []
            ? []
            : array_flip(
                Amprah::whereIn('pengajuan_id', $pengajuanIds)
                    ->whereIn('status', ['terbit', 'selesai'])
                    ->pluck('pengajuan_id')
                    ->all()
            );

        $pegawaiCountMap = $pengajuanIds === []
            ? []
            : HasilPerhitungan::whereIn('pengajuan_id', $pengajuanIds)
                ->selectRaw('pengajuan_id, COUNT(*) as cnt')
                ->groupBy('pengajuan_id')
                ->pluck('cnt', 'pengajuan_id')
                ->all();

        $jadwalTersimpan = KonfigurasiSistem::ambil(PeriodeLockService::CONFIG_KEY_JADWAL, []);
        if (! is_array($jadwalTersimpan)) {
            $jadwalTersimpan = [];
        }

        $data = array_map(
            fn (string $kode) => $this->buildPeriodeDetailItem(
                $kode,
                $periodeLock,
                $units,
                $pengajuanAll->where('periode', $kode),
                $amprahTerbitMap,
                $pegawaiCountMap,
                is_array($jadwalTersimpan[$kode] ?? null) ? $jadwalTersimpan[$kode] : null
            ),
            $codes
        );

        return response()->json([
            'periode_aktif' => $this->getPeriodeAktif(),
            'jadwal_default' => PeriodeLockService::jadwalDefaultDariParameter(),
            'data' => $data,
        ]);
    }

    public function bukaPeriodeBaru(Request $request, PeriodeLockService $periodeLock): JsonResponse
    {
        $this->authorizeUpt($request);

        $validated = $request->validate([
            'bulan' => 'required|integer|min:1|max:12',
            'tahun' => 'required|integer|min:2020|max:2100',
        ]);

        $kode = sprintf('%04d-%02d', (int) $validated['tahun'], (int) $validated['bulan']);
        $statusSekarang = $periodeLock->getStatusPeriode($kode);
        $sudahTerdaftar = in_array($kode, $periodeLock->getRegisteredPeriodes(), true);

        if ($sudahTerdaftar && empty($statusSekarang['terkunci'])) {
            return response()->json([
                'message' => "Periode {$statusSekarang['label']} sudah terbuka dalam sistem.",
            ], 422);
        }

        $nip = $request->user()->NIP;
        $periodeLock->registerPeriode($kode, $nip);
        $statusBaru = $periodeLock->setOverride($kode, 'buka', $nip);

        AuditLog::create([
            'NIP' => $nip,
            'aksi' => 'Buka Periode Baru',
            'objek_type' => 'Periode',
            'objek_id' => null,
            'nilai_sebelum' => $statusSekarang,
            'nilai_sesudah' => $statusBaru,
            'alasan' => "UPT Remunerasi membuka periode {$statusBaru['label']}",
            'dicatat_at' => Carbon::now(),
        ]);

        $units = UnitKerja::where('aktif', true)->orderBy('nama')->get();
        if ($units->isEmpty()) {
            $units = UnitKerja::orderBy('nama')->get();
        }
        $pengajuanPeriode = PengajuanP1::where('periode', $kode)->orderByDesc('id')->get();
        $pengajuanIds = $pengajuanPeriode->pluck('id')->all();
        $amprahTerbitMap = $pengajuanIds === []
            ? []
            : array_flip(
                Amprah::whereIn('pengajuan_id', $pengajuanIds)
                    ->whereIn('status', ['terbit', 'selesai'])
                    ->pluck('pengajuan_id')
                    ->all()
            );
        $pegawaiCountMap = $pengajuanIds === []
            ? []
            : HasilPerhitungan::whereIn('pengajuan_id', $pengajuanIds)
                ->selectRaw('pengajuan_id, COUNT(*) as cnt')
                ->groupBy('pengajuan_id')
                ->pluck('cnt', 'pengajuan_id')
                ->all();
        $jadwalTersimpan = KonfigurasiSistem::ambil(PeriodeLockService::CONFIG_KEY_JADWAL, []);

        return response()->json([
            'message' => "Periode {$statusBaru['label']} berhasil dibuka.",
            'data' => $this->buildPeriodeDetailItem(
                $kode,
                $periodeLock,
                $units,
                $pengajuanPeriode,
                $amprahTerbitMap,
                $pegawaiCountMap,
                is_array($jadwalTersimpan[$kode] ?? null) ? $jadwalTersimpan[$kode] : null
            ),
        ], 201);
    }

    public function updateJadwalPeriode(Request $request, string $kode): JsonResponse
    {
        $this->authorizeUpt($request);

        if (! preg_match('/^\d{4}-\d{2}$/', $kode)) {
            return response()->json(['message' => 'Format kode periode tidak valid (harus YYYY-MM).'], 422);
        }

        $validated = $request->validate([
            'tahapan' => 'required|array|min:1|max:10',
            'tahapan.*.nama' => 'required|string|max:200',
            'tahapan.*.jadwalDefault' => 'nullable|string|max:200',
            'tahapan.*.tanggalMulai' => 'required|date',
            'tahapan.*.tanggalSelesai' => 'required|date|after_or_equal:tahapan.*.tanggalMulai',
            'tahapan.*.status' => 'nullable|string|max:50',
            'tahapan.*.penanggungJawab' => 'nullable|string|max:200',
        ], [
            'tahapan.*.tanggalSelesai.after_or_equal' => 'Tanggal selesai tahapan tidak boleh lebih awal dari tanggal mulai.',
        ]);

        $jadwalSemua = KonfigurasiSistem::ambil(PeriodeLockService::CONFIG_KEY_JADWAL, []);
        if (! is_array($jadwalSemua)) {
            $jadwalSemua = [];
        }

        $sebelum = $jadwalSemua[$kode] ?? null;
        $jadwalSemua[$kode] = $validated['tahapan'];

        KonfigurasiSistem::simpan(PeriodeLockService::CONFIG_KEY_JADWAL, $jadwalSemua, $request->user()->NIP);

        AuditLog::create([
            'NIP' => $request->user()->NIP,
            'aksi' => 'Update Jadwal Tahapan Periode',
            'objek_type' => 'Periode',
            'objek_id' => null,
            'nilai_sebelum' => ['periode' => $kode, 'tahapan' => $sebelum],
            'nilai_sesudah' => ['periode' => $kode, 'tahapan' => $validated['tahapan']],
            'alasan' => "Pembaruan jadwal tahapan siklus periode {$kode}",
            'dicatat_at' => Carbon::now(),
        ]);

        return response()->json([
            'message' => 'Jadwal tahapan berhasil disimpan.',
            'data' => $validated['tahapan'],
        ]);
    }

    protected function buildPeriodeDetailItem(
        string $kode,
        PeriodeLockService $periodeLock,
        $units,
        $pengajuanCollection,
        array $amprahTerbitMap,
        array $pegawaiCountMap,
        ?array $jadwalOverride
    ): array {
        $statusInfo = $periodeLock->getStatusPeriode($kode);
        $tahun = (int) substr($kode, 0, 4);
        $bulan = (int) substr($kode, 5, 2);

        $carbonPeriode = Carbon::createFromDate($tahun, $bulan, 1);
        $hariKalender = $carbonPeriode->daysInMonth;
        $hariKerja = 0;
        for ($d = 1; $d <= $hariKalender; $d++) {
            if (! $carbonPeriode->copy()->day($d)->isWeekend()) {
                $hariKerja++;
            }
        }

        $unitStatusList = [];
        $unitSelesai = 0;
        $totalPengajuan = 0;
        $totalPegawai = 0;
        $totalNominal = 0.0;

        foreach ($units as $unit) {
            $p = $pengajuanCollection->firstWhere('unit_id', $unit->id);
            $statusPengajuan = $p?->status ?? 'belum_ajukan';
            $amprahTersedia = $p !== null && (
                isset($amprahTerbitMap[$p->id])
                || in_array($p->status, ['disahkan', 'netto_ditetapkan', 'amprah_tersedia', 'disetujui', 'selesai'], true)
            );
            $nominalBruto = (float) ($p?->total_bruto ?? 0);

            if ($p && $p->status !== 'draft') {
                $totalPengajuan++;
            }
            if ($p) {
                $totalPegawai += (int) ($pegawaiCountMap[$p->id] ?? 0);
            }
            if ($amprahTersedia) {
                $unitSelesai++;
            }
            $totalNominal += $nominalBruto;

            $unitStatusList[] = [
                'unit' => $unit->nama,
                'statusPengajuan' => $statusPengajuan,
                'amprahTersedia' => $amprahTersedia,
                'nominalBruto' => $nominalBruto,
            ];
        }

        $terkunci = ! empty($statusInfo['terkunci']);
        $pencairan = $carbonPeriode->copy()->addMonthNoOverflow();
        $pencairanBulanSingkat = mb_substr($statusInfo['bulan_pencairan'] ?? $pencairan->format('M Y'), 0, 3).' '.$pencairan->format('Y');
        $pencairanYm = $pencairan->format('Y-m');
        $jp = PeriodeLockService::jadwalDefaultDariParameter();
        $fmtTgl = fn (int $d) => $pencairanYm.'-'.str_pad((string) min($d, $pencairan->daysInMonth), 2, '0', STR_PAD_LEFT);

        $defaultTahapan = [
            [
                'nama' => 'Tahap 1: Rekap Absensi & Pengajuan Unit',
                'jadwalDefault' => "{$jp['absensi_mulai']} - {$jp['absensi_selesai']} {$pencairanBulanSingkat}",
                'tanggalMulai' => $fmtTgl($jp['absensi_mulai']),
                'tanggalSelesai' => $fmtTgl($jp['absensi_selesai']),
                'status' => $terkunci ? 'selesai' : ($totalPengajuan > 0 ? 'selesai' : 'berjalan'),
                'penanggungJawab' => 'Kepegawaian, PJ Unit, & Bendahara Unit',
            ],
            [
                'nama' => 'Tahap 2: Verifikasi Pengajuan P1 Bruto',
                'jadwalDefault' => "{$jp['perhitungan_mulai']} - {$jp['perhitungan_selesai']} {$pencairanBulanSingkat}",
                'tanggalMulai' => $fmtTgl($jp['perhitungan_mulai']),
                'tanggalSelesai' => $fmtTgl($jp['perhitungan_selesai']),
                'status' => $terkunci ? 'selesai' : ($totalPengajuan > 0 ? 'berjalan' : 'menunggu'),
                'penanggungJawab' => 'Tim Verifikator Universitas',
            ],
            [
                'nama' => 'Tahap 3: Pengesahan Bruto & Penerbitan Amprah',
                'jadwalDefault' => "{$jp['pengesahan_mulai']} - {$jp['pengesahan_selesai']} {$pencairanBulanSingkat}",
                'tanggalMulai' => $fmtTgl($jp['pengesahan_mulai']),
                'tanggalSelesai' => $fmtTgl($jp['pengesahan_selesai']),
                'status' => $terkunci ? 'selesai' : ($unitSelesai > 0 ? 'berjalan' : 'menunggu'),
                'penanggungJawab' => 'UPT Remunerasi & Bendahara (SAKU)',
            ],
        ];

        return [
            'id' => $kode,
            'kode' => $kode,
            'nama' => $statusInfo['label'],
            'bulan' => $bulan,
            'tahun' => $tahun,
            'status' => $terkunci ? 'terkunci' : 'terbuka',
            'terkunciOtomatis' => (bool) ($statusInfo['terkunci_otomatis'] ?? false),
            'dibukaUpt' => (bool) ($statusInfo['dibuka_upt'] ?? false),
            'alasanKunci' => $statusInfo['alasan_kunci'] ?? null,
            'totalPengajuan' => $totalPengajuan,
            'totalPegawai' => $totalPegawai,
            'totalNominal' => $totalNominal,
            'hariKalender' => $hariKalender,
            'hariKerja' => $hariKerja,
            'unitSelesai' => $unitSelesai,
            'unitTotal' => count($unitStatusList),
            'tahapan' => $jadwalOverride ?? $defaultTahapan,
            'unitStatusList' => $unitStatusList,
        ];
    }

    public function dokumen(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        return response()->json([
            'data' => $this->getPengaturanDokumen(),
            'templates' => PengaturanDokumenService::daftarTemplate(),
        ]);
    }

    public function unduhTemplate(Request $request, string $kode): Response|JsonResponse
    {
        $this->authorizeUpt($request);

        $file = PengaturanDokumenService::buatFileTemplate($kode);
        if (! $file) {
            return response()->json(['message' => 'Template dokumen tidak ditemukan.'], 404);
        }

        return response($file['content'], 200, [
            'Content-Type' => $file['mime'],
            'Content-Disposition' => 'attachment; filename="'.$file['filename'].'"',
        ]);
    }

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

    protected function getPengaturanDokumen(): array
    {
        return PengaturanDokumenService::ambil();
    }
}
