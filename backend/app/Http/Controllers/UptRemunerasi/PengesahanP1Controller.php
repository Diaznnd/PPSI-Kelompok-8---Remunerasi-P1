<?php

namespace App\Http\Controllers\UptRemunerasi;

use App\Http\Controllers\Controller;
use App\Models\Amprah;
use App\Models\AuditLog;
use App\Models\HasilPerhitungan;
use App\Models\PengajuanP1;
use App\Models\RiwayatStatus;
use App\Services\NotifikasiService;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class PengesahanP1Controller extends Controller
{
    /**
     * Status pengajuan yang boleh disahkan UPT (sudah diverifikasi Verifikator).
     *
     * @var list<string>
     */
    public const STATUS_SIAP_DISAHKAN = ['diverifikasi', 'terverifikasi'];

    protected function authorizeUpt(Request $request): void
    {
        $user = $request->user();
        if (! $user || ! $user->hasRole('upt_remunerasi')) {
            abort(403, 'Akses ditolak: Anda tidak memiliki wewenang sebagai UPT Remunerasi.');
        }
    }

    /**
     * Daftar pengajuan unit kerja untuk proses pengesahan dan penerbitan amprah
     */
    public function index(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $periodeParam = $request->query('periode');
        $isSemua = $periodeParam && strtolower(trim((string) $periodeParam)) === 'semua';
        $periode = $isSemua ? 'semua' : $this->normalizePeriode($periodeParam);

        $query = PengajuanP1::with(['unitKerja'])->where('status', '!=', 'draft');
        if (! $isSemua) {
            $query->where('periode', $periode);
        }

        $pengajuanList = $query
            ->latest('id')
            ->get()
            ->map(function ($p) {
                $hasilQuery = HasilPerhitungan::where('pengajuan_id', $p->id);
                $totalPegawai = (clone $hasilQuery)->count();
                $totalBruto = (float) $p->total_bruto;

                return [
                    'id' => (string) $p->id,
                    'nomor_pengajuan' => $p->nomor_pengajuan ?? ('P1-'.$p->id),
                    'unit_id' => $p->unit_id,
                    'unit' => $p->unitKerja?->nama ?? 'Unit',
                    'bendahara_nama' => $p->bendahara_nama ?? 'Bendahara Unit',
                    'periode' => $p->periode,
                    'status' => $p->status,
                    'total_pegawai' => $totalPegawai,
                    'total_bruto' => $totalBruto,
                    'siap_dihitung' => in_array($p->status, self::STATUS_SIAP_DISAHKAN, true),
                    'sudah_ditetapkan' => in_array($p->status, ['disahkan', 'netto_ditetapkan', 'disetujui', 'selesai', 'amprah_tersedia']),
                ];
            });

        return response()->json([
            'success' => true,
            'periode' => $periode,
            'menunggu_hitung' => $pengajuanList->where('siap_dihitung', true)->count(),
            'sudah_ditetapkan' => $pengajuanList->where('sudah_ditetapkan', true)->count(),
            'data' => $pengajuanList->values(),
        ]);
    }

    /**
     * Rincian perhitungan P1 bruto per pegawai untuk satu pengajuan unit kerja
     */
    public function detail(Request $request, string $id): JsonResponse
    {
        $this->authorizeUpt($request);

        $pengajuan = PengajuanP1::with('unitKerja')->findOrFail($id);

        $hasilList = HasilPerhitungan::with([
            'pegawai.jabatan.grade',
            'usulanJabatan.jabatan.grade',
            'presensiBulanan',
            'hukumanDisiplin',
        ])
            ->where('pengajuan_id', $pengajuan->id)
            ->get()
            ->map(function ($h) {
                $rincian = is_array($h->rincian_potongan) ? $h->rincian_potongan : [];
                $jabatanObj = $h->usulanJabatan?->jabatan ?? $h->pegawai?->jabatan;
                $gradeObj = $jabatanObj?->grade;

                $p1Gross = (float) $h->p1_gross;
                $totalPotongan = (float) $h->pengurangan_rp;
                $bruto = (float) $h->p1_setelah_potongan;
                $potKehadiran = (float) ($rincian['pengurangan_hadir_rp'] ?? 0);
                $potHukdis = (float) ($rincian['potong_disiplin_rp'] ?? 0);
                $persenKetidakhadiran = (float) ($h->persen_potongan_hadir ?? ($rincian['persen_potong_hadir'] ?? 0));
                $pengaliStatus = (float) ($h->persen_status ?? 100);

                $tlRaw = $rincian['tl'] ?? null;
                $tlTotal = is_array($tlRaw) ? (int) array_sum(array_map('intval', $tlRaw)) : (int) ($tlRaw ?? 0);
                $pswRaw = $rincian['psw'] ?? null;
                $pswTotal = is_array($pswRaw) ? (int) array_sum(array_map('intval', $pswRaw)) : (int) ($pswRaw ?? 0);

                $rincianKehadiran = [];
                if ($tlTotal > 0 || (float) ($rincian['persen_tl'] ?? 0) > 0) {
                    $persenTl = (float) ($rincian['persen_tl'] ?? 0);
                    $rincianKehadiran[] = [
                        'jenis' => 'Terlambat (TL)',
                        'jumlah' => $tlTotal.'x',
                        'persenPotongan' => $persenTl,
                        'nominal' => round(($p1Gross * $persenTl) / 100),
                    ];
                }
                if ($pswTotal > 0 || (float) ($rincian['persen_psw'] ?? 0) > 0) {
                    $persenPsw = (float) ($rincian['persen_psw'] ?? 0);
                    $rincianKehadiran[] = [
                        'jenis' => 'Pulang Sebelum Waktu (PSW)',
                        'jumlah' => $pswTotal.'x',
                        'persenPotongan' => $persenPsw,
                        'nominal' => round(($p1Gross * $persenPsw) / 100),
                    ];
                }

                $cutiMap = [
                    'sakit' => 'Cuti Sakit',
                    'bersalin12' => 'Cuti Bersalin (1-2)',
                    'bersalin3' => 'Cuti Bersalin (3)',
                    'bersalin4' => 'Cuti Bersalin (4+)',
                    'penting' => 'Cuti Alasan Penting / Izin',
                    'besar' => 'Cuti Besar',
                    'alfa' => 'Tanpa Keterangan (Alfa)',
                ];
                $cutiData = is_array($rincian['cuti'] ?? null) ? $rincian['cuti'] : [];
                $totalHariCuti = array_sum(array_map('floatval', $cutiData));
                $persenCutiTotal = (float) ($rincian['persen_cuti'] ?? 0);
                foreach ($cutiMap as $key => $labelCuti) {
                    $jml = (float) ($cutiData[$key] ?? 0);
                    if ($jml > 0) {
                        $proporsiPersen = $totalHariCuti > 0 ? round(($jml / $totalHariCuti) * $persenCutiTotal, 2) : 0;
                        $rincianKehadiran[] = [
                            'jenis' => $labelCuti,
                            'jumlah' => $jml.' hari',
                            'persenPotongan' => $proporsiPersen,
                            'nominal' => round(($p1Gross * $proporsiPersen) / 100),
                        ];
                    }
                }

                if (($rincian['cpns_rp'] ?? 0) > 0) {
                    $rincianKehadiran[] = [
                        'jenis' => 'Penyesuaian Status CPNS',
                        'jumlah' => ($rincian['cpns_persen'] ?? 20).'%',
                        'persenPotongan' => (float) ($rincian['cpns_persen'] ?? 20),
                        'nominal' => (float) $rincian['cpns_rp'],
                    ];
                }
                if (($rincian['cpt_rp'] ?? 0) > 0) {
                    $rincianKehadiran[] = [
                        'jenis' => 'Penyesuaian Status CPT-PTNBH',
                        'jumlah' => ($rincian['cpt_persen'] ?? 20).'%',
                        'persenPotongan' => (float) ($rincian['cpt_persen'] ?? 20),
                        'nominal' => (float) $rincian['cpt_rp'],
                    ];
                }
                if (($rincian['tubel_rp'] ?? 0) > 0) {
                    $rincianKehadiran[] = [
                        'jenis' => 'Penyesuaian Tugas Belajar',
                        'jumlah' => ($rincian['tubel_persen'] ?? 40).'%',
                        'persenPotongan' => (float) ($rincian['tubel_persen'] ?? 40),
                        'nominal' => (float) $rincian['tubel_rp'],
                    ];
                }

                $melebihi50 = $persenKetidakhadiran > 50 || str_contains(strtolower((string) $h->alasan_nol), '50%');
                $rincianHukdis = $h->hukumanDisiplin
                    ? trim(($h->hukumanDisiplin->tingkat ?? '').' — '.($h->hukumanDisiplin->jenis ?? 'Hukuman Disiplin'), ' —')
                    : ($potHukdis > 0 ? 'Hukuman Disiplin Aktif' : 'Tidak ada hukuman disiplin');

                return [
                    'id' => $h->id,
                    'nip' => $h->NIP,
                    'nama' => $h->pegawai?->nama ?? $h->NIP,
                    'pangkat' => $h->pegawai?->pangkat_golongan ?? '-',
                    'npwp' => $h->pegawai?->npwp ?? '-',
                    'status_kepegawaian' => $h->pegawai?->status_kepegawaian ?? 'PNS',
                    'jabatan' => $jabatanObj?->nama_jabatan ?? 'Pegawai',
                    'grade' => $gradeObj?->kode_grade ?? ($rincian['grade_kode'] ?? '-'),
                    'p1_gross' => $p1Gross,
                    'pengali_status' => $pengaliStatus,
                    'potongan_kehadiran' => $potKehadiran,
                    'rincian_kehadiran' => $rincianKehadiran,
                    'potongan_hukdis' => $potHukdis,
                    'rincian_hukdis' => $rincianHukdis,
                    'total_potongan' => $totalPotongan,
                    'persen_ketidakhadiran' => $persenKetidakhadiran,
                    'p1_setelah_potongan' => $bruto,
                    'bruto' => $bruto,
                    'melebihi_ambang_50' => $melebihi50,
                    'catatan' => $h->alasan_nol ?? $h->catatan_verifikator ?? '',
                    'flags' => [
                        'ketidakhadiran_lebih_50' => $melebihi50,
                        'hukuman_disiplin_aktif' => $potHukdis > 0 || $h->hukuman_id !== null,
                        'jabatan_berubah' => $h->usulan_jabatan_id !== null,
                        'tidak_memenuhi_syarat_bayar' => $bruto <= 0,
                        'dikoreksi_bendahara' => ! empty($h->catatan_verifikator),
                    ],
                    'slip_terbit' => $h->slip_terbit_at !== null,
                    'status_hitung' => $h->amprah_terbit_at !== null ? 'Disahkan' : 'Simulasi',
                ];
            });

        return response()->json([
            'pengajuan' => [
                'id' => $pengajuan->id,
                'nomor' => $pengajuan->nomor_pengajuan,
                'unit' => $pengajuan->unitKerja?->nama,
                'periode' => $pengajuan->periode,
                'status' => $pengajuan->status,
                'total_pegawai' => $hasilList->count(),
                'total_remunerasi' => (float) ($pengajuan->total_remunerasi ?? $hasilList->sum('p1_gross')),
                'total_pengurangan' => (float) ($pengajuan->total_pengurangan ?? $hasilList->sum('total_potongan')),
                'total_bruto' => (float) $pengajuan->total_bruto,
            ],
            'pegawai' => $hasilList,
        ]);
    }

    /**
     * Menetapkan pengesahan resmi pengajuan P1 dan menerbitkan amprah
     */
    public function sahkan(Request $request, string $id): JsonResponse
    {
        $this->authorizeUpt($request);

        $validated = $request->validate([
            'catatan' => 'nullable|string|max:500',
        ]);

        return DB::transaction(function () use ($id, $validated, $request) {
            $pengajuan = PengajuanP1::with('unitKerja')->lockForUpdate()->findOrFail($id);
            $user = $request->user();

            if (! in_array($pengajuan->status, self::STATUS_SIAP_DISAHKAN, true)) {
                return response()->json([
                    'message' => 'Pengajuan hanya dapat disahkan setelah diverifikasi oleh Verifikator. Status saat ini: '.$pengajuan->status.'.',
                ], 422);
            }

            $now = Carbon::now();
            $hasilList = HasilPerhitungan::with('pegawai')->where('pengajuan_id', $pengajuan->id)->get();

            foreach ($hasilList as $h) {
                $bruto = (float) $h->p1_setelah_potongan;
                // Sesuai alur bisnis UNAND: UPT memverifikasi hingga Bruto; PPh 21 dihitung BPP di SAKU

                $h->slip_terbit_at = $now; // Penerbitan Slip P1 Bruto otomatis saat disahkan
                $h->slip_file_path = 'slips/'.$pengajuan->periode.'_'.$h->NIP.'.pdf';
                $h->amprah_terbit_at = $now;
                $h->save();
            }

            $statusSebelum = $pengajuan->status;
            // Status amprah_tersedia: pengesahan UPT sekaligus menerbitkan slip P1 bruto & amprah resmi
            $pengajuan->status = 'amprah_tersedia';
            $pengajuan->save();

            // Otomatis susun/perbarui dokumen Amprah untuk pengajuan unit ini
            $jenisList = $hasilList
                ->map(fn ($h) => $h->pegawai?->jenis_pegawai ?? $h->pegawai?->status_kepegawaian)
                ->filter()
                ->unique()
                ->values()
                ->all();
            $kelompokAmprah = count($jenisList) > 0 ? implode(' / ', $jenisList) : 'Semua Pegawai';

            $periodeClean = preg_replace('/[^0-9]/', '', (string) $pengajuan->periode) ?: $now->format('Ym');
            $nomorAmprah = 'AMP'.$periodeClean.str_pad((string) $pengajuan->id, 6, '0', STR_PAD_LEFT);

            $amprah = Amprah::updateOrCreate(
                ['pengajuan_id' => $pengajuan->id],
                [
                    'nomor_amprah' => $nomorAmprah,
                    'kelompok' => $kelompokAmprah,
                    'status' => 'terbit',
                    'total_remunerasi' => (float) ($pengajuan->total_remunerasi ?? $hasilList->sum('p1_gross')),
                    'total_pengurangan' => (float) ($pengajuan->total_pengurangan ?? $hasilList->sum('pengurangan_rp')),
                    'total_bruto' => (float) $pengajuan->total_bruto,
                    'jumlah_pegawai' => $hasilList->count(),
                    'tanggal_terbit' => $now,
                    'psk_nama' => $user->nama ?? 'Ketua UPT Remunerasi',
                    'psk_nip' => $user->NIP,
                    'bendahara_nama' => $pengajuan->bendahara_nama ?? 'Bendahara Unit',
                ]
            );

            // Catat riwayat status
            RiwayatStatus::create([
                'pengajuan_id' => $pengajuan->id,
                'NIP' => $user->NIP,
                'dari_status' => $statusSebelum,
                'ke_status' => 'amprah_tersedia',
                'catatan_alasan' => $validated['catatan'] ?? 'Pengesahan UPT selesai. Slip P1 dan dokumen Amprah resmi otomatis diterbitkan.',
                'dicatat_at' => $now,
            ]);

            // Catat audit log
            AuditLog::create([
                'NIP' => $user->NIP,
                'unit_id' => $pengajuan->unit_id,
                'aksi' => 'Pengesahan P1, Penerbitan Slip & Amprah Otomatis',
                'objek_type' => 'PengajuanP1',
                'objek_id' => $pengajuan->id,
                'nilai_sebelum' => ['status' => $statusSebelum],
                'nilai_sesudah' => [
                    'status' => 'amprah_tersedia',
                    'nomor_amprah' => $amprah->nomor_amprah,
                ],
                'alasan' => $validated['catatan'] ?? 'Approval bertingkat UPT Remunerasi',
                'dicatat_at' => $now,
            ]);

            // Kirim notifikasi ke Bendahara, PJ Unit, dan seluruh Pegawai terkait
            $periode = $pengajuan->periode;
            $nomor = $pengajuan->nomor_pengajuan ?: "#{$pengajuan->id}";
            $unitNama = $pengajuan->unitKerja?->nama ?? 'Unit Kerja';

            NotifikasiService::kirimKeRole(
                'bendahara',
                (int) $pengajuan->unit_id,
                'Pengajuan P1 Disahkan & Amprah Tersedia',
                "Pengajuan P1 {$nomor} ({$unitNama}) periode {$periode} telah disahkan UPT Remunerasi. Dokumen Amprah {$amprah->nomor_amprah} siap diunduh."
            );
            NotifikasiService::kirimKeRole(
                'pj_unit',
                (int) $pengajuan->unit_id,
                'Pengajuan P1 Unit Telah Disahkan UPT',
                "Pengajuan P1 {$nomor} periode {$periode} telah disahkan oleh UPT Remunerasi. Amprah dan Slip P1 pegawai resmi diterbitkan."
            );
            $nips = HasilPerhitungan::where('pengajuan_id', $pengajuan->id)
                ->pluck('NIP')
                ->filter()
                ->unique()
                ->values()
                ->all();
            NotifikasiService::kirimKeBanyakPegawai(
                $nips,
                "Slip Remunerasi P1 Periode {$periode} Telah Terbit",
                "Slip Remunerasi P1 periode {$periode} telah disahkan dan diterbitkan oleh UPT Remunerasi. Anda dapat melihat dan mengunduh slip di menu Slip P1."
            );

            return response()->json([
                'success' => true,
                'message' => 'Pengajuan P1 unit '.$pengajuan->unitKerja?->nama.' berhasil disahkan. Slip P1 dan Amprah resmi otomatis diterbitkan.',
                'pengajuan' => [
                    'id' => $pengajuan->id,
                    'status' => $pengajuan->status,
                    'total_bruto' => (float) $pengajuan->total_bruto,
                ],
                'amprah' => [
                    'id' => $amprah->id,
                    'nomor' => $amprah->nomor_amprah,
                    'status' => $amprah->status,
                ],
            ]);
        });
    }

    /**
     * Susun payload Lembar Verifikasi Resmi UPT dari data database
     */
    protected function buildLembarVerifikasiPayload(Request $request, string $id): array
    {
        $pengajuan = PengajuanP1::with(['unitKerja', 'hasilPerhitungan.pegawai', 'riwayatStatus'])->findOrFail($id);
        $user = $request->user();

        $hasil = $pengajuan->hasilPerhitungan;
        $totalPenerima = $hasil->count();
        $totalGross = (float) ($pengajuan->total_remunerasi ?? $hasil->sum('p1_gross'));
        $totalPotongan = (float) ($pengajuan->total_pengurangan ?? $hasil->sum('pengurangan_rp'));
        $totalKotor = (float) ($pengajuan->total_bruto ?? $hasil->sum('p1_setelah_potongan'));

        // Tentukan kelompok pegawai secara dinamis dari data hasil perhitungan
        $jenisList = $hasil
            ->map(fn ($h) => $h->pegawai?->jenis_pegawai ?? $h->pegawai?->status_kepegawaian)
            ->filter()
            ->unique()
            ->values()
            ->all();
        $kelompok = count($jenisList) > 0 ? implode(' / ', $jenisList) : 'Pegawai Universitas Andalas';

        $namaKetua = $user->nama ?? 'Ketua UPT Remunerasi';
        $nipKetua = $user->NIP ?? '-';
        $jabatanKetua = 'Ketua UPT Remunerasi Universitas Andalas';

        $periodeStr = $this->formatPeriodeLabel((string) $pengajuan->periode);
        $tglVerif = Carbon::parse($pengajuan->disahkan_at ?? $pengajuan->updated_at ?? now())
            ->locale('id')
            ->translatedFormat('d F Y');

        $riwayatVerif = $pengajuan->riwayatStatus
            ->first(fn ($r) => in_array(strtolower((string) $r->ke_status), ['diverifikasi', 'terverifikasi']));

        return [
            'kop' => [
                'kementerian' => 'KEMENTERIAN PENDIDIKAN TINGGI, SAINS DAN TEKNOLOGI',
                'universitas' => 'UNIVERSITAS ANDALAS',
                'upt' => 'UPT REMUNERASI',
                'alamat' => 'Gedung Rektorat, Limau Manis Padang Kode Pos 25163',
                'kontak' => 'Telepon : 0751-71181,71175,71086,71087,71699 Faksimile : 0751-71085',
                'web_email' => 'Website: www.unand.ac.id  e-mail : sekretariatrektor@unand.ac.id',
            ],
            'judul' => 'LEMBAR VERIFIKASI',
            'pejabat' => [
                'nama' => $namaKetua,
                'nip' => $nipKetua,
                'jabatan' => $jabatanKetua,
            ],
            'pengajuan' => [
                'id' => $pengajuan->id,
                'nomor_pengajuan' => $pengajuan->nomor_pengajuan ?? ('P1-'.$pengajuan->id),
                'unit' => $pengajuan->unitKerja?->nama ?? 'Unit Kerja',
                'periode' => $periodeStr,
                'periode_kode' => $pengajuan->periode,
                'status' => $pengajuan->status,
                'jumlah_penerima' => $totalPenerima,
                'jumlah_kotor' => $totalKotor,
                'kelompok' => $kelompok,
            ],
            'ringkasan' => [
                'total_gross' => $totalGross,
                'total_potongan' => $totalPotongan,
                'total_bruto' => $totalKotor,
                'bendahara' => $pengajuan->bendahara_nama ?? 'Bendahara Unit',
                'verifikator' => $riwayatVerif?->NIP ?? '-',
                'tanggal_diajukan' => $pengajuan->diajukan_at
                    ? Carbon::parse($pengajuan->diajukan_at)->locale('id')->translatedFormat('d F Y, H.i').' WIB'
                    : '-',
                'tanggal_disahkan' => $pengajuan->disahkan_at
                    ? Carbon::parse($pengajuan->disahkan_at)->locale('id')->translatedFormat('d F Y, H.i').' WIB'
                    : '-',
            ],
            'titimangsa' => [
                'tempat' => 'Padang',
                'tanggal' => $tglVerif,
            ],
        ];
    }

    /**
     * Data Lembar Verifikasi Resmi UPT (Format Page 1 PDF)
     */
    public function lembarVerifikasi(Request $request, string $id): JsonResponse
    {
        $this->authorizeUpt($request);

        return response()->json([
            'status' => 'success',
            'data' => $this->buildLembarVerifikasiPayload($request, $id),
        ]);
    }

    /**
     * Export Lembar Verifikasi Resmi UPT sebagai Real PDF (hanya surat)
     */
    public function exportLembarVerifikasiPdf(Request $request, string $id): Response
    {
        $this->authorizeUpt($request);

        $payload = $this->buildLembarVerifikasiPayload($request, $id);

        $logoBase64 = null;
        $logoPng = public_path('LOGO UNAND.png');
        $logoSvg = base_path('../frontend/public/LOGO UNAND.svg');
        if (file_exists($logoPng)) {
            $logoBase64 = 'data:image/png;base64,'.base64_encode(file_get_contents($logoPng));
        } elseif (file_exists($logoSvg)) {
            $logoBase64 = 'data:image/svg+xml;base64,'.base64_encode(file_get_contents($logoSvg));
        }

        $pdf = Pdf::loadView('pdf.lembar-verifikasi', [
            'kop' => $payload['kop'],
            'pejabat' => $payload['pejabat'],
            'pengajuan' => $payload['pengajuan'],
            'titimangsa' => $payload['titimangsa'],
            'logoBase64' => $logoBase64,
        ])->setPaper('a4', 'portrait');

        $nomor = preg_replace('/[^A-Za-z0-9\-_]/', '_', (string) ($payload['pengajuan']['nomor_pengajuan'] ?? $id));

        return $pdf->download("Lembar-Verifikasi-{$nomor}.pdf");
    }
}
