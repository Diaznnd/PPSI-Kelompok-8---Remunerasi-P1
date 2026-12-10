<?php

namespace App\Http\Controllers\Verifikator;

use App\Http\Controllers\Controller;
use App\Http\Controllers\Kepegawaian\HukumanDisiplinController;
use App\Models\AuditLog;
use App\Models\HasilPerhitungan;
use App\Models\HukumanDisiplin;
use App\Models\Pegawai;
use App\Models\PengajuanP1;
use App\Models\RiwayatStatus;
use App\Models\UsulanJabatan;
use App\Services\NotifikasiService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\StreamedResponse;

class VerifikasiPengajuanController extends Controller
{
    /**
     * PERBAIKAN ARSITEKTUR: Verifikator dan UPT Remunerasi adalah tim universitas
     * yang menerima dan memverifikasi SEMUA pengajuan dari seluruh unit/fakultas.
     * Method ini SELALU return null agar tidak ada filter unit.
     */
    protected function getVerifikatorUnitId(Request $request): ?int
    {
        // Verifikator bersifat university-wide, tidak terikat pada satu unit
        return null;
    }

    /**
     * Resolusi pengajuan berdasarkan id numerik atau nomor_pengajuan string
     */
    protected function resolvePengajuan(string|int $id, ?int $unitId = null): PengajuanP1
    {
        $query = PengajuanP1::with(['unitKerja', 'riwayatStatus', 'hasilPerhitungan.pegawai']);

        if ($unitId) {
            $query->where('unit_id', $unitId);
        }

        if (is_numeric($id)) {
            $found = (clone $query)->where('id', (int) $id)->first();
            if ($found) {
                return $found;
            }
        }

        $found = (clone $query)->where('nomor_pengajuan', (string) $id)->first();
        if ($found) {
            return $found;
        }

        // Coba cari dengan format nomor lain jika mengandung angka
        if (preg_match('/(\d+)$/', (string) $id, $matches)) {
            $numericId = (int) $matches[1];
            $found = (clone $query)->where('id', $numericId)->first();
            if ($found) {
                return $found;
            }
        }

        return $query->findOrFail($id);
    }

    /**
     * Format status ke bentuk TitleCase untuk frontend
     * "Ditetapkan" = status final (P1 bruto disahkan, amprah tersedia)
     */
    protected function formatStatus(?string $status): string
    {
        $st = strtolower(trim($status ?? 'diajukan'));

        return match ($st) {
            'diverifikasi', 'terverifikasi' => 'Diverifikasi',
            'dikembalikan', 'ditolak' => 'Dikembalikan',
            'disetujui', 'selesai', 'netto_ditetapkan', 'amprah_tersedia' => 'Ditetapkan',
            default => 'Diajukan',
        };
    }

    /**
     * FR-23: Daftar Pengajuan P1 untuk diverifikasi
     * Logic diperbaiki: menampilkan pengajuan yang belum ada riwayat verifikasi (status apapun)
     * atau pengajuan yang statusnya memang diajukan
     */
    public function index(Request $request): JsonResponse
    {
        $unitId = $this->getVerifikatorUnitId($request);

        $query = PengajuanP1::with(['unitKerja', 'riwayatStatus', 'hasilPerhitungan', 'amprah']);

        if ($unitId) {
            $query->where('unit_id', $unitId);
        }

        // Filter unit (berdasarkan ID atau nama unit)
        if ($request->filled('unit') && $request->query('unit') !== 'semua') {
            $unitParam = $request->query('unit');
            if (is_numeric($unitParam)) {
                $query->where('unit_id', (int) $unitParam);
            } else {
                $query->whereHas('unitKerja', fn ($u) => $u->where('nama', 'like', "%{$unitParam}%"));
            }
        }

        // Filter periode
        if ($request->filled('periode') && $request->query('periode') !== 'semua') {
            $query->where('periode', $request->query('periode'));
        }

        // Filter status - dengan logic yang diperbaiki
        if ($request->filled('status') && $request->query('status') !== 'semua') {
            $st = strtolower($request->query('status'));
            if ($st === 'diverifikasi') {
                // Sudah diverifikasi: ada riwayat verifikasi atau status diverifikasi
                $query->where(function ($q) {
                    $q->whereIn('status', ['diverifikasi', 'terverifikasi'])
                        ->orWhereHas('riwayatStatus', fn ($r) => $r->where('ke_status', 'diverifikasi'));
                });
            } elseif ($st === 'dikembalikan') {
                $query->whereIn('status', ['dikembalikan', 'ditolak']);
            } elseif ($st === 'disetujui') {
                $query->whereIn('status', ['disetujui', 'selesai', 'netto_ditetapkan']);
            } elseif ($st === 'diajukan') {
                // Menunggu verifikasi: status diajukan atau belum ada riwayat verifikasi
                $query->where(function ($q) {
                    $q->where('status', 'diajukan')
                        ->orWhere(function ($sq) {
                            $sq->whereIn('status', ['draft', 'amprah_tersedia', 'disetujui', 'selesai'])
                                ->whereDoesntHave('riwayatStatus', fn ($r) => $r->where('ke_status', 'diverifikasi'));
                        });
                });
            } else {
                $query->where('status', $st);
            }
        } else {
            // Default: tampilkan SEMUA pengajuan (termasuk yang sudah diverifikasi)
            // agar verifikator bisa melihat histori dan data real
            // Jika ingin hanya yang belum diverifikasi, uncomment baris di bawah:
            // $query->where(function ($q) {
            //     $q->where('status', 'diajukan')
            //       ->orWhere('status', 'dikembalikan')
            //       ->orWhere(function ($sq) {
            //           $sq->whereDoesntHave('riwayatStatus', fn($r) => $r->where('ke_status', 'diverifikasi'));
            //       });
            // });
        }

        $items = $query->orderByDesc('diajukan_at')->orderByDesc('id')->get()
            ->map(function ($p) {
                $tglDiajukan = $p->diajukan_at ?? $p->created_at ?? Carbon::now();
                $nomor = $p->nomor_pengajuan ?: sprintf('P1-2026-09-%03d', $p->id);
                $statusFormatted = $this->formatStatus($p->status);

                // Cek apakah pengajuan sudah diverifikasi berdasarkan riwayat status
                $sudahDiverifikasi = $p->riwayatStatus->contains(function ($r) {
                    return in_array(strtolower($r->ke_status ?? ''), ['diverifikasi', 'terverifikasi'], true);
                });
                $sudahDisetujui = $p->riwayatStatus->contains(function ($r) {
                    return in_array(strtolower($r->ke_status ?? ''), ['disetujui', 'selesai', 'disahkan'], true);
                });
                $dikembalikan = strtolower($p->status) === 'dikembalikan';

                // Hitung hari tertahan hanya untuk pengajuan yang belum selesai
                // (Diajukan atau Dikembalikan). Jika sudah Diverifikasi/Disetujui, tidak tertahan lagi
                $hariTertahan = null;
                if (! $sudahDiverifikasi && ! $sudahDisetujui && ! $dikembalikan) {
                    // Hanya hitung untuk yang masih "Diajukan" (menunggu verifikasi)
                    $hari = max(0, (int) Carbon::parse($tglDiajukan)->diffInDays(Carbon::now()));
                    if ($hari > 0) {
                        $hariTertahan = $hari;
                    }
                } elseif ($dikembalikan) {
                    // Dikembalikan juga bisa tertahan (menunggu perbaikan dari bendahara)
                    $hari = max(0, (int) Carbon::parse($p->updated_at ?? $tglDiajukan)->diffInDays(Carbon::now()));
                    if ($hari > 0) {
                        $hariTertahan = $hari;
                    }
                }

                // Hitung riwayat kejadian
                $riwayatList = $p->riwayatStatus->map(function ($r) use ($p) {
                    $judul = match (strtolower($r->ke_status ?? '')) {
                        'diverifikasi' => 'Disetujui dan Diteruskan',
                        'dikembalikan' => 'Dikembalikan Verifikator',
                        'disetujui', 'selesai' => 'Disetujui UPT Remunerasi',
                        default => 'Diajukan Bendahara',
                    };

                    return [
                        'ke' => (int) ($p->pengajuan_ke ?: 1),
                        'judul' => $judul,
                        'waktu' => Carbon::parse($r->dicatat_at ?? $r->created_at)->translatedFormat('d F Y, H.i').' WIB',
                        'oleh' => ($r->pegawai?->nama ?? 'Sistem').' • '.(str_contains(strtolower($judul), 'bendahara') ? 'Bendahara' : 'Verifikator'),
                        'catatan' => $r->catatan_alasan,
                        'selesai' => in_array(strtolower($r->ke_status ?? ''), ['diverifikasi', 'disetujui', 'selesai'], true),
                    ];
                });

                if ($riwayatList->isEmpty()) {
                    $riwayatList = collect([
                        [
                            'ke' => (int) ($p->pengajuan_ke ?: 1),
                            'judul' => 'Diajukan Bendahara',
                            'waktu' => Carbon::parse($tglDiajukan)->translatedFormat('d F Y, H.i').' WIB',
                            'oleh' => ($p->bendahara_nama ?? 'Bendahara').' • Bendahara',
                            'catatan' => null,
                            'selesai' => true,
                        ],
                    ]);
                }

                $jumlahPegawai = $p->hasilPerhitungan->count();
                if ($jumlahPegawai === 0) {
                    $jumlahPegawai = (int) ($p->total_pegawai ?? 0);
                }

                $totalGross = (float) ($p->total_remunerasi ?? $p->hasilPerhitungan->sum('p1_gross'));
                $totalPotongan = (float) ($p->total_pengurangan ?? $p->hasilPerhitungan->sum('potongan_total'));
                $totalSetelah = (float) ($p->total_bruto ?? max(0, $totalGross - $totalPotongan));

                return [
                    'id' => $nomor,
                    'raw_id' => $p->id,
                    'nomor_pengajuan' => $nomor,
                    'unit' => $p->unitKerja?->nama ?? 'Unit Kerja',
                    'unit_id' => $p->unit_id,
                    'periode' => $p->periode ?? 'Oktober 2026',
                    'jumlahPegawai' => $jumlahPegawai,
                    'jumlah_pegawai' => $jumlahPegawai,
                    'totalGross' => $totalGross,
                    'total_gross' => $totalGross,
                    'totalPotongan' => $totalPotongan,
                    'total_potongan' => $totalPotongan,
                    'totalSetelah' => $totalSetelah,
                    'total_setelah' => $totalSetelah,
                    'tanggalDiajukan' => Carbon::parse($tglDiajukan)->translatedFormat('d F Y'),
                    'tanggal_diajukan' => Carbon::parse($tglDiajukan)->format('Y-m-d'),
                    'waktuDiajukan' => Carbon::parse($tglDiajukan)->translatedFormat('d F Y, H.i').' WIB',
                    'bendahara' => $p->bendahara_nama ?? 'Bendahara Unit',
                    'status' => $statusFormatted,
                    'status_raw' => $p->status,
                    'ke' => (int) ($p->pengajuan_ke ?: 1),
                    'pengajuan_ke' => (int) ($p->pengajuan_ke ?: 1),
                    'tertahanHari' => $hariTertahan,
                    'tertahan_hari' => $hariTertahan,
                    'diperbarui' => Carbon::parse($p->updated_at ?? $tglDiajukan)->translatedFormat('d F Y, H.i').' WIB',
                    'riwayat' => $riwayatList->values()->all(),
                    'amprah_id' => $p->amprah->sortByDesc('id')->first()?->id,
                    'sudah_diverifikasi' => $sudahDiverifikasi,
                ];
            });

        return response()->json([
            'status' => 'success',
            'total' => $items->count(),
            'data' => $items,
        ]);
    }

    /**
     * FR-23: Detail Pemeriksaan Pengajuan P1 beserta rincian per-pegawai dan ringkasan validasi
     */
    public function show(Request $request, string|int $id): JsonResponse
    {
        $unitId = $this->getVerifikatorUnitId($request);
        $pengajuan = $this->resolvePengajuan($id, $unitId);

        $tglDiajukan = $pengajuan->diajukan_at ?? $pengajuan->created_at ?? Carbon::now();
        $nomor = $pengajuan->nomor_pengajuan ?: sprintf('P1-2026-09-%03d', $pengajuan->id);
        $statusFormatted = $this->formatStatus($pengajuan->status);

        // Ambil data hasil perhitungan rincian per pegawai
        $hasilList = HasilPerhitungan::with(['pegawai.unitKerja', 'pegawai.jabatan.grade', 'usulanJabatan.jabatan.grade', 'presensiBulanan', 'hukumanDisiplin'])
            ->where('pengajuan_id', $pengajuan->id)
            ->get();

        // Jika belum ada hasil perhitungan terkait, ambil data pegawai di unit ini untuk pemeriksaan
        if ($hasilList->isEmpty()) {
            $hasilList = HasilPerhitungan::with(['pegawai.unitKerja', 'pegawai.jabatan.grade', 'usulanJabatan.jabatan.grade', 'presensiBulanan', 'hukumanDisiplin'])
                ->whereHas('pegawai', fn ($p) => $p->where('unit_id', $pengajuan->unit_id))
                ->latest('id')
                ->take(10)
                ->get();
        }

        // Hitung rincian per pegawai dan deteksi kategori validasi
        $kategoriCount = [
            'kehadiran' => 0,
            'hukdis' => 0,
            'jabatan' => 0,
            'syarat' => 0,
            'tidakWajar' => 0,
        ];

        $nips = $hasilList->pluck('NIP')->filter()->unique()->values()->all();

        $hukdisNips = empty($nips)
            ? collect()
            : HukumanDisiplin::whereIn('NIP', $nips)
                ->berlakuUntukPeriode((string) $pengajuan->periode)
                ->pluck('NIP')
                ->flip();

        $usulanBaruNips = empty($nips)
            ? collect()
            : UsulanJabatan::whereIn('NIP', $nips)
                ->where(function ($q) {
                    $q->whereNull('jenis_perubahan')
                        ->orWhere('jenis_perubahan', '!=', 'Penetapan Awal');
                })
                ->whereIn('status', ['diverifikasi', 'ditetapkan', 'diajukan', 'menunggu_pj'])
                ->pluck('NIP')
                ->flip();

        $pegawaiRows = $hasilList->map(function ($h) use (&$kategoriCount, $pengajuan, $hukdisNips, $usulanBaruNips) {
            $pegawai = $h->pegawai;
            $nip = $h->NIP;
            $nama = $pegawai?->nama ?? $nip;
            $rincian = is_array($h->rincian_potongan) ? $h->rincian_potongan : [];
            $jabatanObj = $h->usulanJabatan?->jabatan ?? $pegawai?->jabatan;
            $gradeObj = $jabatanObj?->grade;
            $jabatanNama = $jabatanObj?->nama_jabatan ?? ($pegawai?->jenis === 'Tendik' ? 'Tenaga Kependidikan' : 'Dosen');
            $gradeNum = (int) preg_replace('/\D/', '', (string) ($gradeObj?->kode_grade ?? ($rincian['grade_kode'] ?? '10'))) ?: 10;

            $statusKepegawaian = $pegawai?->status_kepegawaian ?? 'PNS';
            $presensi = $h->presensiBulanan;
            $hariKerja = (int) round((float) ($presensi?->hari_kerja ?? $h->hari_kerja ?? 22));
            $hadir = (int) round((float) ($presensi?->hadir ?? $h->hari_hadir ?? 0));
            $tidakHadir = (int) round((float) ($presensi?->tidak_hadir ?? max(0, $hariKerja - $hadir)));

            $gross = (float) ($h->p1_gross ?? $h->p1_pertimbang ?? 0);
            $setelah = (float) ($h->p1_setelah_potongan ?? 0);

            // Deteksi kategori validasi
            $kategori = [];

            // 1. Kehadiran < 50%
            if ($hariKerja > 0 && ($hadir / $hariKerja) < 0.5) {
                $kategori[] = 'kehadiran';
                $kategori[] = 'syarat';
                $kategoriCount['kehadiran']++;
                $kategoriCount['syarat']++;
            }

            // 2. Hukuman disiplin aktif (batch lookup)
            $adaHukdis = $hukdisNips->has($nip);
            if ($adaHukdis || (float) $h->persen_hukdis > 0) {
                $kategori[] = 'hukdis';
                $kategoriCount['hukdis']++;
            }

            // 3. Perubahan jabatan dalam periode ini (abaikan Penetapan Awal dari seeder, batch lookup)
            $adaUsulanBaru = $usulanBaruNips->has($nip);
            if ($adaUsulanBaru) {
                $kategori[] = 'jabatan';
                $kategoriCount['jabatan']++;
            }

            $tlRaw = $rincian['tl'] ?? null;
            $tlArray = is_array($tlRaw)
                ? array_map('floatval', array_pad(array_slice($tlRaw, 0, 6), 6, 0))
                : [
                    (float) ($presensi?->s1 ?? 0),
                    (float) ($presensi?->s2 ?? 0),
                    (float) ($presensi?->s3 ?? 0),
                    (float) ($presensi?->s4 ?? 0),
                    (float) ($presensi?->s5 ?? 0),
                    (float) ($presensi?->s6 ?? 0),
                ];
            $tlTotal = is_array($tlRaw) || $tlRaw === null
                ? (int) array_sum($tlArray)
                : (int) $tlRaw;

            $pswRaw = $rincian['psw'] ?? null;
            $pswArray = is_array($pswRaw)
                ? array_map('floatval', array_pad(array_slice($pswRaw, 0, 6), 6, 0))
                : [
                    (float) ($presensi?->pw1 ?? 0),
                    (float) ($presensi?->pw2 ?? 0),
                    (float) ($presensi?->pw3 ?? 0),
                    (float) ($presensi?->pw4 ?? 0),
                    (float) ($presensi?->pw5 ?? 0),
                    (float) ($presensi?->pw6 ?? 0),
                ];
            $pswTotal = is_array($pswRaw) || $pswRaw === null
                ? (int) array_sum($pswArray)
                : (int) $pswRaw;

            $potonganRincian = [];
            if ($tlTotal > 0 || (float) ($rincian['persen_tl'] ?? 0) > 0) {
                $persenTl = (float) ($rincian['persen_tl'] ?? 0);
                $potonganRincian[] = [
                    'label' => "Terlambat (TL: {$tlTotal}x, {$persenTl}%)",
                    'nominal' => (float) round(($gross * $persenTl) / 100),
                ];
            }
            if ($pswTotal > 0 || (float) ($rincian['persen_psw'] ?? 0) > 0) {
                $persenPsw = (float) ($rincian['persen_psw'] ?? 0);
                $potonganRincian[] = [
                    'label' => "Pulang Sebelum Waktu (PSW: {$pswTotal}x, {$persenPsw}%)",
                    'nominal' => (float) round(($gross * $persenPsw) / 100),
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
            foreach ($cutiMap as $cKey => $cLabel) {
                $jml = (float) ($cutiData[$cKey] ?? 0);
                if ($jml > 0) {
                    $proporsi = $totalHariCuti > 0 ? round(($jml / $totalHariCuti) * $persenCutiTotal, 2) : 0;
                    $potonganRincian[] = [
                        'label' => "{$cLabel} ({$jml} hari, {$proporsi}%)",
                        'nominal' => (float) round(($gross * $proporsi) / 100),
                    ];
                }
            }

            if (($rincian['cpns_rp'] ?? 0) > 0) {
                $potonganRincian[] = [
                    'label' => 'Penyesuaian Status CPNS ('.($rincian['cpns_persen'] ?? 20).'%)',
                    'nominal' => (float) $rincian['cpns_rp'],
                ];
            }
            if (($rincian['cpt_rp'] ?? 0) > 0) {
                $potonganRincian[] = [
                    'label' => 'Penyesuaian Status CPT-PTNBH ('.($rincian['cpt_persen'] ?? 20).'%)',
                    'nominal' => (float) $rincian['cpt_rp'],
                ];
            }
            if (($rincian['tubel_rp'] ?? 0) > 0) {
                $potonganRincian[] = [
                    'label' => 'Penyesuaian Tugas Belajar ('.($rincian['tubel_persen'] ?? 40).'%)',
                    'nominal' => (float) $rincian['tubel_rp'],
                ];
            }
            if (($rincian['skp_pengurangan_rp'] ?? 0) > 0) {
                $potonganRincian[] = [
                    'label' => 'Pengurangan Capaian SKP ('.($rincian['skp_pengurangan_persen'] ?? 0).'%)',
                    'nominal' => (float) $rincian['skp_pengurangan_rp'],
                ];
            }
            if (($rincian['potong_disiplin_rp'] ?? 0) > 0 || (float) $h->persen_hukdis > 0) {
                $potHukdisRp = (float) ($rincian['potong_disiplin_rp'] ?? round(($gross * (float) $h->persen_hukdis) / 100));
                $potonganRincian[] = [
                    'label' => 'Potongan hukuman disiplin ('.(float) $h->persen_hukdis.'%)',
                    'nominal' => $potHukdisRp,
                ];
            }
            if (empty($potonganRincian) && (float) $h->pengurangan_rp > 0) {
                $potonganRincian[] = [
                    'label' => 'Potongan kehadiran',
                    'nominal' => (float) $h->pengurangan_rp,
                ];
            }

            $hukdisRow = $h->hukumanDisiplin;
            $hukdisInfo = $hukdisRow ? [
                'id' => $hukdisRow->id,
                'tingkat' => ucfirst(strtolower((string) $hukdisRow->tingkat)),
                'jenis' => $hukdisRow->jenis,
                'nomor_sk' => $hukdisRow->nomor_sk,
                'mulai' => $hukdisRow->tanggal_mulai?->format('Y-m-d'),
                'berakhir' => $hukdisRow->tanggal_berakhir?->format('Y-m-d'),
                'ada_sk' => (bool) $hukdisRow->sk_path,
                'keterangan' => $rincian['hukdis_keterangan'] ?? null,
            ] : null;

            return [
                'hukdis_info' => $hukdisInfo,
                'nip' => $nip,
                'nama' => $nama,
                'gol' => $pegawai?->pangkat_golongan ?? '-',
                'pangkat' => $pegawai?->pangkat_golongan ?? '-',
                'jabatan' => $jabatanNama,
                'grade' => $gradeNum,
                'gradeKode' => $rincian['grade_kode'] ?? ($gradeObj?->kode_grade ?? "Grade {$gradeNum}"),
                'isKasubbag' => (bool) ($rincian['is_kasubbag'] ?? false),
                'status' => $statusKepegawaian,
                'hariKerja' => $hariKerja,
                'hadir' => $hadir,
                'tidakHadir' => $tidakHadir,
                'potKehadiran' => ((float) ($h->persen_potongan_hadir ?? 0)).'%',
                'persenPotongHadir' => (float) ($h->persen_potongan_hadir ?? 0),
                'penguranganHadirRp' => (float) ($rincian['pengurangan_hadir_rp'] ?? $h->pengurangan_rp ?? 0),
                'potHukdis' => ((float) ($h->persen_hukdis ?? 0)).'%',
                'remGrade' => (float) ($h->nilai_jabatan ?? 0),
                'p1' => $gross,
                'gross' => $gross,
                'cpnsRp' => (float) ($rincian['cpns_rp'] ?? 0),
                'cptRp' => (float) ($rincian['cpt_rp'] ?? 0),
                'tubelRp' => (float) ($rincian['tubel_rp'] ?? 0),
                'skpCapaian' => (float) ($rincian['skp_capaian'] ?? 100),
                'skpPenguranganRp' => (float) ($rincian['skp_pengurangan_rp'] ?? 0),
                'totalPotonganRp' => (float) $h->pengurangan_rp,
                'setelahPotongan' => $setelah,
                'presensi' => [
                    'hariKerja' => $hariKerja,
                    'tl' => $tlArray,
                    'psw' => $pswArray,
                    'sakit' => (float) ($presensi?->cuti_sakit ?? ($cutiData['sakit'] ?? 0)),
                    'bersalin12' => (float) ($presensi?->cuti_bersalin_1_2 ?? ($cutiData['bersalin12'] ?? 0)),
                    'bersalin3' => (float) ($presensi?->cuti_bersalin_3 ?? ($cutiData['bersalin3'] ?? 0)),
                    'bersalin4' => (float) ($presensi?->cuti_bersalin_4_plus ?? ($cutiData['bersalin4'] ?? 0)),
                    'penting' => (float) ($presensi?->cuti_alasan_penting ?? ($cutiData['penting'] ?? 0)),
                    'besar' => (float) ($presensi?->cuti_besar ?? ($cutiData['besar'] ?? 0)),
                    'alfa' => (float) ($presensi?->alfa ?? ($cutiData['alfa'] ?? 0)),
                ],
                'kategori' => array_values(array_unique($kategori)),
                // Rincian kalkulasi
                'nilaiJabatan' => (int) round((float) ($h->nilai_jabatan ?? 0)),
                'pir' => (int) round((float) ($h->pir ?? 0)),
                'porsi' => (int) round((float) ($h->persen_p1 ?? 40)),
                'pengali' => (int) round((float) ($h->persen_status ?? 100)),
                'potongan' => $potonganRincian,
                'presensiDetail' => [
                    'hari_kerja' => $hariKerja,
                    'hadir' => $hadir,
                    'tidak_hadir' => $tidakHadir,
                    'cuti_izin' => (float) ($presensi?->cuti_izin ?? 0),
                    'cuti_sakit' => (float) ($presensi?->cuti_sakit ?? ($cutiData['sakit'] ?? 0)),
                    'cuti_tahunan' => (float) ($presensi?->cuti_tahunan ?? 0),
                    'izin' => (float) ($presensi?->izin ?? ($cutiData['penting'] ?? 0)),
                    'alfa' => (float) ($presensi?->alfa ?? ($cutiData['alfa'] ?? 0)),
                    'tugas_kedinasan' => (float) ($presensi?->tugas_kedinasan ?? 0),
                    'tl' => $tlTotal,
                    'psw' => $pswTotal,
                    'alasan_koreksi' => $presensi?->alasan_koreksi,
                ],
                'riwayatJabatan' => [
                    'judul' => "{$jabatanNama} • Grade {$gradeNum}",
                    'ket' => "SK/SPMT periode berlaku pada unit {$pengajuan->unitKerja?->nama}",
                ],
                'catatanBendahara' => $h->alasan_nol ?? null,
            ];
        });

        // Riwayat status dari DB
        $riwayatList = $pengajuan->riwayatStatus->map(function ($r) use ($pengajuan) {
            $judul = match (strtolower($r->ke_status ?? '')) {
                'diverifikasi' => 'Disetujui dan Diteruskan',
                'dikembalikan' => 'Dikembalikan Verifikator',
                'disetujui', 'selesai' => 'Disetujui UPT Remunerasi',
                default => 'Diajukan Bendahara',
            };

            return [
                'ke' => (int) ($pengajuan->pengajuan_ke ?: 1),
                'judul' => $judul,
                'waktu' => Carbon::parse($r->dicatat_at ?? $r->created_at)->translatedFormat('d F Y, H.i').' WIB',
                'oleh' => ($r->pegawai?->nama ?? 'Sistem').' • '.(str_contains(strtolower($judul), 'bendahara') ? 'Bendahara' : 'Verifikator'),
                'catatan' => $r->catatan_alasan,
                'selesai' => in_array(strtolower($r->ke_status ?? ''), ['diverifikasi', 'disetujui', 'selesai'], true),
            ];
        });

        if ($riwayatList->isEmpty()) {
            $riwayatList = collect([
                [
                    'ke' => (int) ($pengajuan->pengajuan_ke ?: 1),
                    'judul' => 'Diajukan Bendahara',
                    'waktu' => Carbon::parse($tglDiajukan)->translatedFormat('d F Y, H.i').' WIB',
                    'oleh' => ($pengajuan->bendahara_nama ?? 'Bendahara').' • Bendahara',
                    'catatan' => null,
                    'selesai' => true,
                ],
            ]);
        }

        $daftarPeriksa = [
            ['id' => 'presensi', 'label' => 'Presensi lengkap', 'awal' => true],
            ['id' => 'jabatan', 'label' => 'Jabatan dan grade sesuai riwayat resmi', 'awal' => true],
            ['id' => 'status', 'label' => 'Status dan pengali sesuai', 'awal' => true],
            ['id' => 'potongan', 'label' => 'Potongan sesuai tabel pedoman', 'awal' => false],
            ['id' => 'nol', 'label' => 'Pegawai tidak layak bayar bernilai Rp 0', 'awal' => true],
        ];

        $jumlahPegawai = $pegawaiRows->count();
        $totalGross = (float) ($pengajuan->total_remunerasi ?? $pegawaiRows->sum('gross'));
        $totalPotongan = (float) ($pengajuan->total_pengurangan ?? $hasilList->sum('potongan_total'));
        $totalSetelah = (float) ($pengajuan->total_bruto ?? max(0, $totalGross - $totalPotongan));

        // Cek apakah sudah diverifikasi berdasarkan riwayat
        $sudahDiverifikasi = $pengajuan->riwayatStatus->contains(function ($r) {
            return in_array(strtolower($r->ke_status ?? ''), ['diverifikasi', 'terverifikasi'], true);
        });

        $ringkasanValidasi = [
            ['key' => 'kehadiran', 'label' => 'Kehadiran < 50%', 'jumlah' => $kategoriCount['kehadiran']],
            ['key' => 'hukdis', 'label' => 'Hukuman disiplin aktif', 'jumlah' => $kategoriCount['hukdis']],
            ['key' => 'jabatan', 'label' => 'Jabatan/grade berubah', 'jumlah' => $kategoriCount['jabatan']],
            ['key' => 'syarat', 'label' => 'Tidak memenuhi syarat', 'jumlah' => $kategoriCount['syarat']],
            ['key' => 'tidakWajar', 'label' => 'Baris tidak wajar', 'jumlah' => $kategoriCount['tidakWajar']],
        ];

        return response()->json([
            'status' => 'success',
            'data' => [
                'id' => $nomor,
                'raw_id' => $pengajuan->id,
                'nomor_pengajuan' => $nomor,
                'unit' => $pengajuan->unitKerja?->nama ?? 'Unit Kerja',
                'unit_id' => $pengajuan->unit_id,
                'periode' => $pengajuan->periode ?? 'Oktober 2026',
                'bendahara' => $pengajuan->bendahara_nama ?? 'Bendahara Unit',
                'waktuDiajukan' => Carbon::parse($tglDiajukan)->translatedFormat('d F Y, H.i').' WIB',
                'tanggalDiajukan' => Carbon::parse($tglDiajukan)->translatedFormat('d F Y'),
                'jumlahPegawai' => $jumlahPegawai,
                'totalGross' => $totalGross,
                'totalPotongan' => $totalPotongan,
                'totalSetelah' => $totalSetelah,
                'status' => $statusFormatted,
                'status_raw' => $pengajuan->status,
                'ke' => (int) ($pengajuan->pengajuan_ke ?: 1),
                // Bisa diputuskan jika: status diajukan ATAU belum pernah diverifikasi
                'bisa_memutuskan' => strtolower($pengajuan->status ?? '') === 'diajukan'
                    || ! $sudahDiverifikasi,
                'sudah_diverifikasi' => $sudahDiverifikasi,
                'ringkasan_validasi' => $ringkasanValidasi,
                'daftar_periksa' => $daftarPeriksa,
                'pegawai' => $pegawaiRows->values()->all(),
                'riwayat' => $riwayatList->values()->all(),
            ],
        ]);
    }

    /**
     * FR-23: Menyetujui Pengajuan P1 dan meneruskannya ke UPT Remunerasi
     * Logic diperbaiki: bisa memverifikasi pengajuan dengan status apapun selama belum pernah diverifikasi
     */
    public function setujui(Request $request, string|int $id): JsonResponse
    {
        $user = $request->user();
        $unitId = $this->getVerifikatorUnitId($request);
        $pengajuan = $this->resolvePengajuan($id, $unitId);

        // Cek apakah sudah pernah diverifikasi
        $sudahDiverifikasi = $pengajuan->riwayatStatus()
            ->where('ke_status', 'diverifikasi')
            ->exists();

        if ($sudahDiverifikasi) {
            return response()->json([
                'message' => 'Pengajuan ini sudah pernah diverifikasi sebelumnya. Tidak dapat diverifikasi ulang.',
            ], 422);
        }

        $validated = $request->validate([
            'catatan' => 'nullable|string|max:1000',
        ]);

        return DB::transaction(function () use ($pengajuan, $user, $validated) {
            $now = Carbon::now();
            $statusSebelum = $pengajuan->status;
            $catatanAlasan = $validated['catatan'] ?? 'Seluruh validasi otomatis telah diperiksa dan sesuai. Pengajuan diverifikasi hingga nilai Bruto dan siap diterbitkan Lembar Verifikasi untuk proses pencairan BPP di SAKU.';

            $pengajuan->status = 'diverifikasi';
            $pengajuan->save();

            // ✅ Verifikator hanya memverifikasi, TIDAK menerbitkan slip/amprah
            // Slip & Amprah akan diterbitkan oleh UPT Remunerasi saat pengesahan

            // Catat Riwayat Status
            RiwayatStatus::create([
                'pengajuan_id' => $pengajuan->id,
                'NIP' => $user->NIP,
                'dari_status' => $statusSebelum,
                'ke_status' => 'diverifikasi',
                'catatan_alasan' => $catatanAlasan,
                'dicatat_at' => $now,
            ]);

            // Catat Jejak Audit (FR-26 & NFR-05)
            AuditLog::create([
                'NIP' => $user->NIP,
                'unit_id' => $pengajuan->unit_id,
                'aksi' => 'Verifikasi Pengajuan P1 (Bruto)',
                'objek_type' => 'PengajuanP1',
                'objek_id' => $pengajuan->id,
                'nilai_sebelum' => ['status' => $statusSebelum],
                'nilai_sesudah' => ['status' => 'diverifikasi'],
                'alasan' => $catatanAlasan,
                'dicatat_at' => $now,
            ]);

            NotifikasiService::kirimKeRole(
                'upt_remunerasi',
                null,
                'Pengajuan P1 Terverifikasi',
                "Pengajuan P1 {$pengajuan->nomor_pengajuan} telah diverifikasi dan siap disahkan UPT Remunerasi."
            );
            NotifikasiService::kirimKeRole(
                'bendahara',
                (int) $pengajuan->unit_id,
                'Pengajuan P1 Disetujui Verifikator',
                "Pengajuan P1 {$pengajuan->nomor_pengajuan} telah lolos verifikasi dan diteruskan ke UPT Remunerasi."
            );
            NotifikasiService::kirimKeRole(
                'pj_unit',
                (int) $pengajuan->unit_id,
                'Pengajuan P1 Disetujui Verifikator',
                "Pengajuan P1 {$pengajuan->nomor_pengajuan} telah diverifikasi oleh Verifikator Universitas."
            );

            return response()->json([
                'status' => 'success',
                'message' => 'Pengajuan P1 berhasil diverifikasi dan diteruskan ke UPT Remunerasi untuk pengesahan.',
                'data' => [
                    'id' => $pengajuan->nomor_pengajuan ?: $pengajuan->id,
                    'status' => 'Diverifikasi',
                    'status_raw' => 'diverifikasi',
                ],
            ]);
        });
    }

    /**
     * FR-23: Mengembalikan Pengajuan P1 kepada Bendahara Unit disertai catatan alasan wajib
     * Logic diperbaiki: bisa mengembalikan pengajuan dengan status apapun selama belum pernah diverifikasi
     */
    public function kembalikan(Request $request, string|int $id): JsonResponse
    {
        $user = $request->user();
        $unitId = $this->getVerifikatorUnitId($request);
        $pengajuan = $this->resolvePengajuan($id, $unitId);

        // Cek apakah sudah pernah diverifikasi
        $sudahDiverifikasi = $pengajuan->riwayatStatus()
            ->where('ke_status', 'diverifikasi')
            ->exists();

        if ($sudahDiverifikasi) {
            return response()->json([
                'message' => 'Pengajuan ini sudah pernah diverifikasi sebelumnya. Tidak dapat dikembalikan.',
            ], 422);
        }

        // ATURAN KETAT FR-23: Catatan alasan pengembalian WAJIB diisi! Pengembalian tanpa catatan alasan ditolak (422).
        $validated = $request->validate([
            'alasan' => 'required_without:catatan|string|min:5|max:1000',
            'catatan' => 'required_without:alasan|string|min:5|max:1000',
        ], [
            'alasan.required_without' => 'Catatan alasan pengembalian pengajuan P1 wajib diisi (FR-23).',
            'catatan.required_without' => 'Catatan alasan pengembalian pengajuan P1 wajib diisi (FR-23).',
            'alasan.min' => 'Catatan alasan pengembalian minimal 5 karakter.',
            'catatan.min' => 'Catatan alasan pengembalian minimal 5 karakter.',
        ]);

        $alasanFinal = trim($validated['alasan'] ?? $validated['catatan'] ?? '');

        return DB::transaction(function () use ($pengajuan, $user, $alasanFinal) {
            $statusSebelum = $pengajuan->status;

            $pengajuan->status = 'dikembalikan';
            $pengajuan->save();

            // Catat Riwayat Status
            RiwayatStatus::create([
                'pengajuan_id' => $pengajuan->id,
                'NIP' => $user->NIP,
                'dari_status' => $statusSebelum,
                'ke_status' => 'dikembalikan',
                'catatan_alasan' => $alasanFinal,
                'dicatat_at' => Carbon::now(),
            ]);

            // Catat Jejak Audit (FR-26 & NFR-05)
            AuditLog::create([
                'NIP' => $user->NIP,
                'unit_id' => $pengajuan->unit_id,
                'aksi' => 'Mengembalikan pengajuan',
                'objek_type' => 'PengajuanP1',
                'objek_id' => $pengajuan->id,
                'nilai_sebelum' => ['status' => $statusSebelum],
                'nilai_sesudah' => ['status' => 'dikembalikan', 'penerima' => 'Bendahara Unit'],
                'alasan' => $alasanFinal,
                'dicatat_at' => Carbon::now(),
            ]);

            NotifikasiService::kirimKeRole(
                'bendahara',
                (int) $pengajuan->unit_id,
                'Pengajuan P1 Dikembalikan Verifikator',
                "Pengajuan P1 {$pengajuan->nomor_pengajuan} dikembalikan untuk perbaikan: {$alasanFinal}"
            );
            NotifikasiService::kirimKeRole(
                'pj_unit',
                (int) $pengajuan->unit_id,
                'Pengajuan P1 Unit Dikembalikan Verifikator',
                "Pengajuan P1 {$pengajuan->nomor_pengajuan} dikembalikan ke Bendahara: {$alasanFinal}"
            );

            return response()->json([
                'status' => 'success',
                'message' => 'Pengajuan P1 berhasil dikembalikan kepada Bendahara Unit untuk perbaikan (FR-23).',
                'data' => [
                    'id' => $pengajuan->nomor_pengajuan ?: $pengajuan->id,
                    'status' => 'Dikembalikan',
                    'status_raw' => 'dikembalikan',
                    'catatan' => $alasanFinal,
                ],
            ]);
        });
    }

    /**
     * Unduh SK hukuman disiplin yang dipakai dalam perhitungan P1 (bukti untuk verifikasi).
     */
    public function skHukumanDisiplin(string $id): StreamedResponse|JsonResponse
    {
        return HukumanDisiplinController::unduhSk(HukumanDisiplin::findOrFail((int) $id));
    }
}
