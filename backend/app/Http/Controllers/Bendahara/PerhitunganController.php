<?php

namespace App\Http\Controllers\Bendahara;

use App\Exports\RekapitulasiPenguranganExport;
use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Grade;
use App\Models\HasilPerhitungan;
use App\Models\HukumanDisiplin;
use App\Models\ParameterRemunerasi;
use App\Models\Pegawai;
use App\Models\PengajuanP1;
use App\Models\PresensiBulanan;
use App\Models\PresensiReport;
use App\Models\RiwayatStatus;
use App\Models\RoleUnit;
use App\Models\UnitKerja;
use App\Models\UsulanJabatan;
use App\Services\JabatanP1Service;
use App\Services\KalkulatorP1;
use App\Services\NotifikasiService;
use App\Services\PeriodeLockService;
use App\Services\RincianHasilPerhitungan;
use App\Services\StatusKepegawaianService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Symfony\Component\HttpFoundation\StreamedResponse;

class PerhitunganController extends Controller
{
    /**
     * Dapatkan unit kerja aktif milik bendahara (Isolasi Unit Kerja Ketat)
     */
    protected function getBendaharaUnit($user): ?UnitKerja
    {
        $roleUnit = RoleUnit::where('role_id', $user->id)
            ->where('peran', 'bendahara')
            ->where('aktif', true)
            ->first();

        if (! $roleUnit || ! $roleUnit->unit_id) {
            return null;
        }

        return UnitKerja::find($roleUnit->unit_id);
    }

    /**
     * Cek kesiapan data dan parameter perhitungan P1
     */
    public function kesiapan(Request $request, PeriodeLockService $periodeLock): JsonResponse
    {
        $user = $request->user();
        $unit = $this->getBendaharaUnit($user);

        if (! $unit) {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }

        $periode = $request->query('periode', PeriodeLockService::periodeBerjalan());

        $totalPegawai = Pegawai::where('unit_id', $unit->id)->where('aktif', true)->count();
        $presensiReport = PresensiReport::where('unit_id', $unit->id)->where('periode', $periode)->first();

        $pengajuan = PengajuanP1::where('unit_id', $unit->id)
            ->where('periode', $periode)
            ->latest('id')
            ->first();

        $lockedStatuses = [
            'diajukan', 'diverifikasi', 'terverifikasi',
            'disahkan', 'netto_ditetapkan', 'amprah_tersedia',
            'disetujui', 'selesai',
        ];
        $statusPengajuan = $pengajuan?->status ?? 'belum_mulai';
        $isTerkunci = in_array($statusPengajuan, $lockedStatuses, true);
        $catatanPengembalian = null;
        if ($statusPengajuan === 'dikembalikan' && $pengajuan) {
            $riwayatKembali = RiwayatStatus::where('pengajuan_id', $pengajuan->id)
                ->where('ke_status', 'dikembalikan')
                ->latest('id')
                ->first();
            $catatanPengembalian = $riwayatKembali?->catatan_alasan;
        }

        $hasilRekap = null;
        if ($pengajuan) {
            $hasilRows = HasilPerhitungan::with(['pegawai.jabatan.grade', 'usulanJabatan.jabatan.grade'])
                ->where('pengajuan_id', $pengajuan->id)
                ->orderBy('NIP')
                ->get();

            if ($hasilRows->isNotEmpty()) {
                $rekapPegawai = $hasilRows->map(function ($h) {
                    $rincian = is_array($h->rincian_potongan) ? $h->rincian_potongan : [];
                    $jabatan = $h->usulanJabatan?->jabatan ?? $h->pegawai?->jabatan;
                    $kodeGrade = $jabatan?->grade?->kode_grade ?? ($rincian['grade_kode'] ?? '-');

                    return [
                        'id' => $h->id,
                        'nip' => $h->NIP,
                        'nama' => $h->pegawai?->nama ?? $h->NIP,
                        'golongan' => $h->pegawai?->pangkat_golongan ?? '-',
                        'status_kepegawaian' => $h->pegawai?->status_kepegawaian ?? 'PNS',
                        'jabatan' => $jabatan?->nama_jabatan ?? 'Pegawai',
                        'grade' => $kodeGrade,
                        'nilai_jabatan' => (float) ($h->nilai_jabatan ?? 0),
                        'persen_p1' => (float) ($h->persen_p1 ?? 40),
                        'persen_status' => (float) ($h->persen_status ?? 100),
                        'p1_gross' => (float) $h->p1_gross,
                        'hari_kerja' => (int) ($h->hari_kerja ?? 22),
                        'hari_hadir' => (int) ($h->hari_hadir ?? 0),
                        'hari_tidak_hadir' => (int) max(0, ($h->hari_kerja ?? 22) - ($h->hari_hadir ?? 0)),
                        'persen_potongan_hadir' => (float) ($h->persen_potongan_hadir ?? 0),
                        'potongan_hadir' => (float) ($rincian['pengurangan_hadir_rp'] ?? 0),
                        'persen_hukdis' => (float) ($h->persen_hukdis ?? 0),
                        'potongan_hukdis' => (float) ($rincian['potong_disiplin_rp'] ?? 0),
                        'total_potongan' => (float) $h->pengurangan_rp,
                        'p1_setelah_potongan' => (float) $h->p1_setelah_potongan,
                    ];
                })->values();

                $hasilRekap = [
                    'ringkasan' => [
                        'pegawai' => $rekapPegawai->count(),
                        'gross' => (float) $rekapPegawai->sum('p1_gross'),
                        'potongan' => (float) $rekapPegawai->sum('total_potongan'),
                        'bruto' => (float) $rekapPegawai->sum('p1_setelah_potongan'),
                    ],
                    'pegawai' => $rekapPegawai,
                ];
            }
        }

        // Parameter Pokok dari DB
        $pir = (float) (ParameterRemunerasi::where('kode', 'PIR')->value('nilai') ?? 3000);
        $persenP1 = (float) (ParameterRemunerasi::where('kode', 'PERSEN_P1')->value('nilai') ?? 40);

        // Grade parameter
        $grades = Grade::orderBy('kode_grade')->get()->map(fn ($g) => [
            'grade' => $g->kode_grade,
            'nilai' => (float) ($g->nilai >= 50000 ? $g->nilai : $g->nilai * $pir),
        ]);

        if ($grades->isEmpty()) {
            $grades = collect([
                ['grade' => 'Grade 17', 'nilai' => 21540000.00],
                ['grade' => 'Grade 16 WR1', 'nilai' => 16134000.00],
                ['grade' => 'Grade 16 WR2', 'nilai' => 16254000.00],
                ['grade' => 'Grade 16 WR3, WR4', 'nilai' => 16065000.00],
                ['grade' => 'Grade 15', 'nilai' => 13455000.00],
                ['grade' => 'Grade 14', 'nilai' => 10869000.00],
                ['grade' => 'Grade 13', 'nilai' => 9054000.00],
                ['grade' => 'Grade 12 CG', 'nilai' => 7542000.00],
                ['grade' => 'Grade 12', 'nilai' => 7245000.00],
                ['grade' => 'Grade 11 Dosen', 'nilai' => 6285000.00],
                ['grade' => 'Grade 11', 'nilai' => 6282000.00],
                ['grade' => 'Grade 10', 'nilai' => 5232000.00],
                ['grade' => 'Grade 9 CG', 'nilai' => 4575000.00],
                ['grade' => 'Grade 9', 'nilai' => 4359000.00],
                ['grade' => 'Grade 8 / 8-S (Kasubbag)', 'nilai' => 3936000.00],
                ['grade' => 'Grade 7', 'nilai' => 3570000.00],
                ['grade' => 'Grade 6', 'nilai' => 2991000.00],
                ['grade' => 'Grade 5', 'nilai' => 2709000.00],
                ['grade' => 'Grade 3', 'nilai' => 2430000.00],
            ]);
        } elseif (! $grades->contains(fn ($g) => str_contains($g['grade'], '8-S'))) {
            $grades->push([
                'grade' => 'Grade 8-S (Kasubbag)',
                'nilai' => 3936000.00,
            ]);
        }

        $presensiList = collect();
        if ($presensiReport) {
            $presensiList = PresensiBulanan::with('pegawai')
                ->where('presensi_report_id', $presensiReport->id)
                ->orderBy('NIP')
                ->get()
                ->map(function ($pb) {
                    $totalTl = (int) $pb->s1 + (int) $pb->s2 + (int) $pb->s3 + (int) $pb->s4 + (int) $pb->s5 + (int) $pb->s6;
                    $totalPsw = (int) $pb->pw1 + (int) $pb->pw2 + (int) $pb->pw3 + (int) $pb->pw4 + (int) $pb->pw5 + (int) $pb->pw6;
                    $totalCuti = (float) $pb->cuti_sakit + (float) $pb->cuti_bersalin_1_2 + (float) $pb->cuti_bersalin_3 + (float) $pb->cuti_bersalin_4_plus + (float) $pb->cuti_alasan_penting + (float) $pb->cuti_besar + (float) $pb->cuti_tahunan;
                    $alfa = (float) ($pb->alfa > 0 ? $pb->alfa : $pb->tidak_hadir);
                    $hariKerja = (float) ($pb->hari_kerja > 0 ? $pb->hari_kerja : 22);
                    $hadir = (float) ($pb->hadir ?? max(0, $hariKerja - $alfa - $totalCuti));

                    return [
                        'id' => $pb->id,
                        'nip' => $pb->NIP,
                        'nama' => $pb->pegawai?->nama ?? '-',
                        'hari_kerja' => $hariKerja,
                        'hadir' => $hadir,
                        'tidak_hadir' => $alfa,
                        'cuti_izin' => (float) ($pb->cuti_izin ?? $totalCuti),
                        'tl' => $totalTl,
                        'psw' => $totalPsw,
                        'tl_detail' => [(int) $pb->s1, (int) $pb->s2, (int) $pb->s3, (int) $pb->s4, (int) $pb->s5, (int) $pb->s6],
                        'psw_detail' => [(int) $pb->pw1, (int) $pb->pw2, (int) $pb->pw3, (int) $pb->pw4, (int) $pb->pw5, (int) $pb->pw6],
                        'status_validasi' => $pb->status_validasi ?? 'valid',
                    ];
                });
        }

        $bulanIndo = [
            '01' => 'Januari', '02' => 'Februari', '03' => 'Maret', '04' => 'April',
            '05' => 'Mei', '06' => 'Juni', '07' => 'Juli', '08' => 'Agustus',
            '09' => 'September', '10' => 'Oktober', '11' => 'November', '12' => 'Desember',
        ];
        $parts = explode('-', (string) $periode);
        $periodeLabel = (count($parts) === 2 && isset($bulanIndo[$parts[1]]))
            ? "{$bulanIndo[$parts[1]]} {$parts[0]}"
            : $periode;

        return response()->json([
            'unit' => [
                'id' => $unit->id,
                'nama' => $unit->nama,
            ],
            'periode' => $periode,
            'periode_label' => $periodeLabel,
            'daftar_periode' => $periodeLock->getDaftarPeriodeStatus(6),
            'pengajuan' => [
                'id' => $pengajuan?->id,
                'nomor_pengajuan' => $pengajuan?->nomor_pengajuan,
                'status' => $statusPengajuan,
                'sudah_dihitung' => $pengajuan !== null,
                'dikembalikan' => $statusPengajuan === 'dikembalikan',
                'catatan_pengembalian' => $catatanPengembalian,
                'terkunci' => $isTerkunci,
                'alasan_terkunci' => $isTerkunci
                    ? 'Perhitungan periode ini telah dikunci ('.str_replace('_', ' ', $statusPengajuan).') demi menjaga keutuhan hasil perhitungan.'
                    : null,
            ],
            'hasil_rekap' => $hasilRekap,
            'kesiapan' => [
                ['label' => 'Presensi lengkap terimpor', 'siap' => $presensiReport !== null && $presensiReport->status === 'valid'],
                ['label' => 'Persetujuan Rekap Absensi oleh PJ Unit', 'siap' => (bool) ($presensiReport?->siap_perhitungan ?? false)],
                ['label' => 'Pegawai aktif terdaftar', 'siap' => $totalPegawai > 0],
                ['label' => 'Parameter remunerasi berlaku', 'siap' => true],
                ['label' => 'Jabatan dan grade sesuai riwayat resmi', 'siap' => true],
            ],
            'presensi_status' => [
                'terimpor' => $presensiReport !== null,
                'status' => $presensiReport?->status,
                'status_approval' => $presensiReport?->status_approval ?? 'belum_ada',
                'siap_perhitungan' => (bool) ($presensiReport?->siap_perhitungan ?? false),
                'file_nama' => $presensiReport?->file_nama,
                'jumlah_baris' => $presensiList->count(),
            ],
            'presensi_list' => $presensiList,
            'parameter' => [
                'pir' => $pir,
                'persen_p1' => $persenP1,
                'grades' => $grades,
                'grade' => $grades,
                'tl_tier' => [
                    ['kode' => 'TL.1', 'rentang' => '0–60', 'tarif' => '0,25%', 'persen' => 0.25],
                    ['kode' => 'TL.2', 'rentang' => '61–75', 'tarif' => '0,5%', 'persen' => 0.5],
                    ['kode' => 'TL.3', 'rentang' => '76–90', 'tarif' => '1%', 'persen' => 1.0],
                    ['kode' => 'TL.4', 'rentang' => '91–105', 'tarif' => '1,5%', 'persen' => 1.5],
                    ['kode' => 'TL.5', 'rentang' => '106–120', 'tarif' => '2%', 'persen' => 2.0],
                    ['kode' => 'TL.6', 'rentang' => '121–240', 'tarif' => '2,5%', 'persen' => 2.5],
                ],
                'cuti_tarif' => [
                    ['jenis' => 'Cuti Sakit', 'tarif' => '1% per hari'],
                    ['jenis' => 'Cuti Bersalin anak ke-1 dan ke-2', 'tarif' => '1% per hari'],
                    ['jenis' => 'Cuti Bersalin anak ke-3', 'tarif' => '2% per hari'],
                    ['jenis' => 'Cuti Bersalin anak ke-4 dan seterusnya', 'tarif' => '3% per hari'],
                    ['jenis' => 'Cuti Karena Alasan Penting', 'tarif' => '3% per hari'],
                    ['jenis' => 'Cuti Besar', 'tarif' => '1,5% per hari'],
                    ['jenis' => 'Tidak Hadir Tanpa Keterangan (Alfa)', 'tarif' => '5% per hari'],
                    ['jenis' => 'Cuti Tahunan', 'tarif' => '0% per hari'],
                ],
            ],
        ]);
    }

    /**
     * Jalankan perhitungan P1 untuk seluruh pegawai di unit kerja bendahara
     */
    public function hitung(Request $request): JsonResponse
    {
        $user = $request->user();
        $unit = $this->getBendaharaUnit($user);

        if (! $unit) {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }

        $periode = $request->input('periode', PeriodeLockService::periodeBerjalan());

        // VALIDASI: Cegah hitung ulang jika pengajuan periode ini sudah diajukan/diverifikasi/disahkan
        $existingPengajuan = PengajuanP1::where('unit_id', $unit->id)
            ->where('periode', $periode)
            ->latest('id')
            ->first();

        if ($existingPengajuan && in_array($existingPengajuan->status, [
            'diajukan', 'diverifikasi', 'terverifikasi',
            'disahkan', 'netto_ditetapkan', 'amprah_tersedia',
            'disetujui', 'selesai',
        ], true)) {
            return response()->json([
                'message' => 'Perhitungan P1 periode ini sudah dikunci ('.str_replace('_', ' ', $existingPengajuan->status).') demi menjaga keutuhan hasil perhitungan.',
                'blocked' => true,
                'reason' => 'locked_submission',
            ], 409);
        }

        // VALIDASI: Cek apakah presensi sudah di-approve
        $presensiReport = PresensiReport::where('unit_id', $unit->id)
            ->where('periode', $periode)
            ->first();

        if (! $presensiReport) {
            return response()->json([
                'message' => 'Rekap absensi periode ini belum diunggah oleh Kepegawaian.',
                'blocked' => true,
                'reason' => 'no_presensi',
            ], 400);
        }

        if ($presensiReport->status !== 'valid') {
            return response()->json([
                'message' => 'Rekap absensi masih memiliki data yang perlu dikoreksi. Status: '.$presensiReport->status,
                'blocked' => true,
                'reason' => 'invalid_presensi',
            ], 400);
        }

        if ($presensiReport->status_approval !== 'disetujui') {
            $statusMsg = [
                'draft' => 'masih dalam draft',
                'menunggu_approval' => 'menunggu persetujuan Penanggung Jawab Unit',
                'ditolak' => 'ditolak oleh Penanggung Jawab Unit',
            ];

            return response()->json([
                'message' => 'Rekap absensi '.($statusMsg[$presensiReport->status_approval] ?? 'belum disetujui').'. Perhitungan tidak dapat dilanjutkan.',
                'blocked' => true,
                'reason' => 'not_approved',
                'status_approval' => $presensiReport->status_approval,
            ], 400);
        }

        if (! $presensiReport->siap_perhitungan) {
            return response()->json([
                'message' => 'Rekap absensi belum siap untuk perhitungan.',
                'blocked' => true,
                'reason' => 'not_ready',
            ], 400);
        }

        /** @var JsonResponse $response */
        $response = DB::transaction(function () use ($unit, $periode, $user): JsonResponse {
            // Engine kalkulasi P1 dengan seluruh parameter resmi dari database (tanpa hardcode)
            $kalkulator = KalkulatorP1::dariDatabase();
            $potHukdis = [
                'ringan' => $kalkulator->param('POTONGAN_HUKDIS_RINGAN', 0),
                'sedang' => $kalkulator->param('POTONGAN_HUKDIS_SEDANG', 25),
                'berat' => $kalkulator->param('POTONGAN_HUKDIS_BERAT', 100),
            ];

            // Generate nomor pengajuan unik dengan nama unit penuh (tanpa spasi)
            $unitNama = str_replace(' ', '', $unit->nama); // Contoh: "FakultasTeknologiInformasi"
            $baseNomor = "P1-{$unitNama}-{$periode}";

            // Cari pengajuan terakhir dengan prefix yang sama untuk dapat counter
            $lastPengajuan = PengajuanP1::where('unit_id', $unit->id)
                ->where('periode', $periode)
                ->where('nomor_pengajuan', 'like', "{$baseNomor}%")
                ->orderByDesc('id')
                ->first();

            // Tentukan counter berikutnya
            if ($lastPengajuan && preg_match('/-(\d+)$/', $lastPengajuan->nomor_pengajuan, $matches)) {
                $counter = (int) $matches[1] + 1;
            } else {
                // Hitung berapa kali unit ini sudah buat pengajuan periode ini
                $counter = PengajuanP1::where('unit_id', $unit->id)
                    ->where('periode', $periode)
                    ->count() + 1;
            }

            $nomorPengajuan = sprintf('%s-%03d', $baseNomor, $counter);

            // Pakai ulang pengajuan periode ini yang masih draft atau dikembalikan Verifikator untuk diperbaiki
            // (hasil perhitungan unik per NIP & periode, jadi tidak boleh membuat pengajuan baru).
            $pengajuan = PengajuanP1::where('unit_id', $unit->id)
                ->where('periode', $periode)
                ->whereIn('status', ['draft', 'dikembalikan'])
                ->latest('id')
                ->first();

            // Jika tidak ada draft, buat baru
            if (! $pengajuan) {
                $pengajuan = PengajuanP1::create([
                    'unit_id' => $unit->id,
                    'periode' => $periode,
                    'nomor_pengajuan' => $nomorPengajuan,
                    'pengajuan_ke' => $counter,
                    'status' => 'draft',
                    'bendahara_nama' => $user->nama ?? $user->username,
                    'bendahara_nip' => $user->NIP,
                ]);
            }

            // Jika status sudah diajukan atau selesai, kembalikan data pratinjau yang ada
            if ($pengajuan->status !== 'draft' && $pengajuan->status !== 'dikembalikan') {
                return response()->json([
                    'message' => 'Pengajuan periode ini sudah dalam status '.$pengajuan->status.' dan terkunci.',
                    'pengajuan_id' => $pengajuan->id,
                ]);
            }

            // Ambil pegawai aktif unit + sesuaikan mutasi cut-off Pasal 16 ayat (4) pada periode berjalan
            $mutasiPeriode = UsulanJabatan::where('status', 'ditetapkan')
                ->whereNotNull('unit_baru_id')
                ->whereRaw("DATE_FORMAT(tanggal_berlaku, '%Y-%m') = ?", [$periode])
                ->orderByDesc('id')
                ->get()
                ->unique('NIP');

            $nipMutasiMasukUnitIni = $mutasiPeriode
                ->filter(fn ($u) => (int) $u->effective_unit_id === (int) $unit->id)
                ->pluck('NIP')
                ->all();

            $nipMutasiKeluarPeriodeIni = $mutasiPeriode
                ->filter(fn ($u) => (int) $u->unit_baru_id === (int) $unit->id && (int) $u->effective_unit_id !== (int) $unit->id)
                ->pluck('NIP')
                ->all();

            $daftarPegawai = Pegawai::where('aktif', true)
                ->where(function ($q) use ($unit, $nipMutasiMasukUnitIni) {
                    $q->where('unit_id', $unit->id);
                    if (! empty($nipMutasiMasukUnitIni)) {
                        $q->orWhereIn('NIP', $nipMutasiMasukUnitIni);
                    }
                })
                ->when(! empty($nipMutasiKeluarPeriodeIni), fn ($q) => $q->whereNotIn('NIP', $nipMutasiKeluarPeriodeIni))
                ->with([
                    'jabatan.grade',
                    'jabatanFungsional.grade',
                    'jabatanStruktural.grade',
                    'grade',
                    'usulanJabatanTerakhir.jabatan.grade',
                    'jabatanPengelola.jabatan.grade',
                    'usulanJabatanDitetapkan.jabatan',
                    'usulanJabatanDitetapkan.jabatanLama.grade',
                    'riwayatStatusKepegawaian',
                ])
                ->get();

            $totalRemP1 = 0;
            $totalPengurangan = 0;
            $totalBruto = 0;

            foreach ($daftarPegawai as $p) {
                // Jabatan dasar P1: grade tertinggi dari jabatan fungsional & jabatan pengelola (rangkap) yang
                // berlaku pada periode ini (SPMT batas tanggal Pasal 16 ayat 4; jabatan berakhir sesuai TMT).
                $jabatanTerpilih = JabatanP1Service::untukPeriode($p, $periode);

                // Hukuman disiplin terberat yang disetujui & berlaku pada periode ini.
                // Penurunan/pembebasan jabatan: selama masa hukuman P1 memakai jabatan hasil hukuman.
                $hukdis = HukumanDisiplin::terberatUntukPeriode($p->NIP, $periode)?->loadMissing('jabatanTujuan.grade');
                if ($hukdis?->isPerubahanJabatan() && $hukdis->jabatanTujuan) {
                    $jabatanTerpilih = $hukdis->jabatanTujuan;
                }

                $usulan = $p->usulanJabatanTerakhir;
                $jabatanNilai = $kalkulator->nilaiJabatan(
                    $jabatanTerpilih?->nama_jabatan ?? 'Pegawai',
                    $jabatanTerpilih?->grade?->kode_grade ?? $p->grade?->kode_grade,
                    ($jabatanTerpilih?->grade?->nilai ?? $p->grade?->nilai) !== null
                        ? (float) ($jabatanTerpilih?->grade?->nilai ?? $p->grade?->nilai)
                        : null,
                );

                // Ambil data presensi bulanan sesuai periode (atau terbaru)
                $presensi = PresensiBulanan::where('NIP', $p->NIP)
                    ->whereHas('presensiReport', fn ($q) => $q->where('periode', $periode))
                    ->latest('id')
                    ->first() ?? PresensiBulanan::where('NIP', $p->NIP)->latest('id')->first();

                $hasil = $kalkulator->hitung([
                    'nilai_jabatan' => $jabatanNilai['nilai_jabatan'],
                    'grade_kode' => $jabatanNilai['grade_kode'],
                    'is_kasubbag' => $jabatanNilai['is_kasubbag'],
                    // Status yang berlaku pada periode (perubahan status mengikuti TMT & batas tanggal Pasal 16 ayat 4).
                    'status' => StatusKepegawaianService::statusUntukPeriode($p, $periode),
                    'tugas_belajar' => $p->status_tugas_belajar === 'tugas_belajar',
                    'skp' => $p->status_skp,
                    'presensi' => $presensi ? [
                        'hari_kerja' => (float) $presensi->hari_kerja,
                        'cuti_sakit' => (float) $presensi->cuti_sakit,
                        'cuti_bersalin_1_2' => (float) $presensi->cuti_bersalin_1_2,
                        'cuti_bersalin_3' => (float) $presensi->cuti_bersalin_3,
                        'cuti_bersalin_4_plus' => (float) $presensi->cuti_bersalin_4_plus,
                        'cuti_alasan_penting' => (float) $presensi->cuti_alasan_penting,
                        'cuti_besar' => (float) $presensi->cuti_besar,
                        'izin' => (float) ($presensi->izin ?? 0),
                        'alfa' => (float) ($presensi->alfa > 0 ? $presensi->alfa : $presensi->tidak_hadir),
                        'tl' => [$presensi->s1, $presensi->s2, $presensi->s3, $presensi->s4, $presensi->s5, $presensi->s6],
                        'psw' => [$presensi->pw1, $presensi->pw2, $presensi->pw3, $presensi->pw4, $presensi->pw5, $presensi->pw6],
                    ] : [],
                    'hukdis' => $hukdis ? [
                        'persen' => $hukdis->persenPotongan($potHukdis),
                        'perubahan_jabatan' => $hukdis->isPerubahanJabatan(),
                        'jenis' => $hukdis->jenis,
                        'nomor_sk' => $hukdis->nomor_sk,
                        'jabatan_tujuan' => $hukdis->jabatanTujuan?->nama_jabatan,
                    ] : null,
                ]);

                $p1Gross = $hasil['p1_gross'];
                $totalPenguranganRp = $hasil['total_pengurangan_rp'];
                $p1Bruto = $hasil['p1_bruto'];

                // Buat / Update rekaman HasilPerhitungan
                HasilPerhitungan::updateOrCreate(
                    [
                        'pengajuan_id' => $pengajuan->id,
                        'NIP' => $p->NIP,
                        'periode' => $periode,
                    ],
                    [
                        'usulan_jabatan_id' => $usulan?->id,
                        'presensi_bulanan_id' => $presensi?->id,
                        'hukuman_id' => $hukdis?->id,
                        'kelompok_amprah' => $p->jenis === 'Dosen' ? 'Dosen' : 'Tenaga Kependidikan',
                        'nilai_jabatan' => $hasil['nilai_jabatan'],
                        'pir' => $hasil['pir'],
                        'persen_p1' => $hasil['persen_p1'],
                        'p1_gross' => $p1Gross,
                        'persen_status' => $hasil['persen_status'],
                        'p1_pertimbang' => $p1Gross,
                        'pengurangan_rp' => $totalPenguranganRp,
                        'pengali_status' => $hasil['pengali_status'],
                        'persen_potongan_hadir' => $hasil['persen_potong_hadir'],
                        'persen_hukdis' => $hasil['persen_hukdis'],
                        'total_persen_potongan' => $hasil['total_persen_potongan'],
                        'rincian_potongan' => $hasil['rincian'],
                        'alasan_nol' => $hasil['alasan_nol'],
                        'p1_setelah_potongan' => $p1Bruto,
                    ]
                );

                $totalRemP1 += $p1Gross;
                $totalPengurangan += $totalPenguranganRp;
                $totalBruto += $p1Bruto;
            }

            // Update total di pengajuan
            $pengajuan->update([
                'total_remunerasi' => $totalRemP1,
                'total_pengurangan' => $totalPengurangan,
                'total_bruto' => $totalBruto,
            ]);

            return response()->json([
                'message' => 'Perhitungan P1 untuk unit '.$unit->nama.' berhasil dijalankan.',
                'pengajuan_id' => $pengajuan->id,
                'periode' => $periode,
                'ringkasan' => [
                    'total_pegawai' => $daftarPegawai->count(),
                    'total_rem_p1' => $totalRemP1,
                    'total_pengurangan' => $totalPengurangan,
                    'total_bruto' => $totalBruto,
                ],
            ]);
        });

        return $response;
    }

    /**
     * Dapatkan daftar hasil pratinjau perhitungan P1 unit
     */
    public function pratinjau(Request $request): JsonResponse
    {
        $user = $request->user();
        $unit = $this->getBendaharaUnit($user);

        if (! $unit) {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }

        $periode = $request->query('periode', PeriodeLockService::periodeBerjalan());

        $pengajuan = PengajuanP1::where('unit_id', $unit->id)
            ->where('periode', $periode)
            ->latest('id')
            ->first();

        $query = HasilPerhitungan::with(['pegawai.unitKerja', 'usulanJabatan.jabatan.grade', 'presensiBulanan'])
            ->whereHas('pegawai', fn ($q) => $q->where('unit_id', $unit->id))
            ->where('periode', $periode);

        if ($pengajuan) {
            $query->where('pengajuan_id', $pengajuan->id);
        }

        $hasilList = $query->get()->map(fn (HasilPerhitungan $h) => RincianHasilPerhitungan::baris($h));

        // Ringkasan
        $totalPegawai = $hasilList->count();
        $totalRemP1 = $hasilList->sum('remP1');
        $totalPengurangan = $hasilList->sum('pengurangan');
        $totalBruto = $hasilList->sum('bruto');
        $nolCount = $hasilList->where('remNol', true)->count();
        $disiplinCount = $hasilList->where('hukdis', '>', 0)->count();

        $bulanIndo = [
            '01' => 'Januari', '02' => 'Februari', '03' => 'Maret', '04' => 'April',
            '05' => 'Mei', '06' => 'Juni', '07' => 'Juli', '08' => 'Agustus',
            '09' => 'September', '10' => 'Oktober', '11' => 'November', '12' => 'Desember',
        ];
        $parts = explode('-', (string) $periode);
        $periodeLabel = (count($parts) === 2 && isset($bulanIndo[$parts[1]]))
            ? "{$bulanIndo[$parts[1]]} {$parts[0]}"
            : $periode;

        return response()->json([
            'unit' => [
                'id' => $unit->id,
                'nama' => $unit->nama,
            ],
            'periode' => $periode,
            'periode_label' => $periodeLabel,
            'pengajuan' => $pengajuan ? [
                'id' => $pengajuan->id,
                'nomor' => $pengajuan->nomor_pengajuan,
                'status' => $pengajuan->status,
                'pengajuan_ke' => $pengajuan->pengajuan_ke,
            ] : null,
            'ringkasan' => [
                'pegawai' => $totalPegawai,
                'remP1' => $totalRemP1,
                'pengurangan' => $totalPengurangan,
                'bruto' => $totalBruto,
                'nolCount' => $nolCount,
                'disiplinCount' => $disiplinCount,
                'fisik50' => $nolCount,
            ],
            'data' => $hasilList,
        ]);
    }

    /**
     * Ekspor Rekapitulasi Pengurangan Remunerasi P1 dalam Format Excel (.xlsx) Resmi sesuai FORM.xlsx
     */
    public function eksporExcel(Request $request): StreamedResponse|JsonResponse
    {
        $user = $request->user();
        $unit = $this->getBendaharaUnit($user);

        if (! $unit) {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }

        $periode = $request->query('periode', PeriodeLockService::periodeBerjalan());

        $data = HasilPerhitungan::with(['pegawai.unitKerja', 'usulanJabatan.jabatan.grade', 'presensiBulanan'])
            ->whereHas('pegawai', fn ($q) => $q->where('unit_id', $unit->id))
            ->where('periode', $periode)
            ->get();

        $export = new RekapitulasiPenguranganExport($data, $unit->nama, $periode);
        $spreadsheet = $export->buildSpreadsheet();
        $writer = new Xlsx($spreadsheet);

        $filename = 'Rekapitulasi_Pengurangan_Remunerasi_P1_'.str_replace(' ', '_', $unit->nama).'_'.$periode.'.xlsx';

        return response()->streamDownload(function () use ($writer) {
            $writer->save('php://output');
        }, $filename, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Cache-Control' => 'max-age=0',
        ]);
    }

    /**
     * Koreksi data presensi adalah wewenang Kepegawaian (ditolak untuk Bendahara)
     */
    public function koreksiPresensi(Request $request, string $nip): JsonResponse
    {
        return response()->json([
            'message' => 'Akses ditolak: Koreksi data presensi merupakan wewenang bagian Kepegawaian.',
        ], 403);
    }

    /**
     * Koreksi data presensi pegawai oleh bendahara sebelum diajukan (nonaktif)
     */
    protected function koreksiPresensiLegacy(Request $request, string $nip): JsonResponse
    {
        $user = $request->user();
        $unit = $this->getBendaharaUnit($user);

        if (! $unit) {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }

        $pegawai = Pegawai::where('NIP', $nip)->where('unit_id', $unit->id)->firstOrFail();

        $validated = $request->validate([
            'periode' => 'required|string',
            'sakit' => 'nullable|numeric|min:0',
            'bersalin12' => 'nullable|numeric|min:0',
            'bersalin3' => 'nullable|numeric|min:0',
            'bersalin4' => 'nullable|numeric|min:0',
            'penting' => 'nullable|numeric|min:0',
            'besar' => 'nullable|numeric|min:0',
            'alfa' => 'nullable|numeric|min:0',
            'tl' => 'nullable|array|size:6',
            'tl.*' => 'numeric|min:0',
            'psw' => 'nullable|array|size:6',
            'psw.*' => 'numeric|min:0',
        ]);

        $periode = $validated['periode'];

        // Cari atau buat report
        $report = PresensiReport::firstOrCreate(
            ['unit_id' => $unit->id, 'periode' => $periode],
            ['masa_file' => $periode, 'status' => 'valid', 'dimpor_at' => now()]
        );

        $presensi = PresensiBulanan::updateOrCreate(
            ['NIP' => $pegawai->NIP, 'presensi_report_id' => $report->id],
            [
                'hari_kerja' => 22,
                'cuti_sakit' => $validated['sakit'] ?? 0,
                'cuti_bersalin_1_2' => $validated['bersalin12'] ?? 0,
                'cuti_bersalin_3' => $validated['bersalin3'] ?? 0,
                'cuti_bersalin_4_plus' => $validated['bersalin4'] ?? 0,
                'cuti_alasan_penting' => $validated['penting'] ?? 0,
                'cuti_besar' => $validated['besar'] ?? 0,
                'alfa' => $validated['alfa'] ?? 0,
                's1' => $validated['tl'][0] ?? 0,
                's2' => $validated['tl'][1] ?? 0,
                's3' => $validated['tl'][2] ?? 0,
                's4' => $validated['tl'][3] ?? 0,
                's5' => $validated['tl'][4] ?? 0,
                's6' => $validated['tl'][5] ?? 0,
                'pw1' => $validated['psw'][0] ?? 0,
                'pw2' => $validated['psw'][1] ?? 0,
                'pw3' => $validated['psw'][2] ?? 0,
                'pw4' => $validated['psw'][3] ?? 0,
                'pw5' => $validated['psw'][4] ?? 0,
                'pw6' => $validated['psw'][5] ?? 0,
                'dikoreksi' => true,
            ]
        );

        return response()->json([
            'message' => 'Presensi pegawai '.$pegawai->nama.' berhasil dikoreksi.',
            'presensi' => $presensi,
        ]);
    }

    /**
     * Konfirmasi dan ajukan perhitungan P1 ke Verifikator
     */
    public function ajukan(Request $request): JsonResponse
    {
        $user = $request->user();
        $unit = $this->getBendaharaUnit($user);

        if (! $unit) {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }

        $validated = $request->validate([
            'periode' => 'required|string',
            'psk_nama' => 'nullable|string|max:150',
            'psk_nip' => 'nullable|string|max:30',
            'catatan' => 'nullable|string|max:500',
        ]);

        $periode = $validated['periode'];

        $pengajuan = PengajuanP1::where('unit_id', $unit->id)
            ->where('periode', $periode)
            ->latest('id')
            ->firstOrFail();

        $keStatus = 'diajukan';
        $dariStatus = $pengajuan->status;

        $pengajuan->update([
            'status' => $keStatus,
            'diajukan_at' => Carbon::now(),
            'bendahara_nama' => $user->nama ?? $user->username,
            'bendahara_nip' => $user->NIP,
            'psk_nama' => $validated['psk_nama'] ?? $pengajuan->psk_nama ?? 'Dekan / Pimpinan Unit',
            'psk_nip' => $validated['psk_nip'] ?? $pengajuan->psk_nip,
        ]);

        // Catat riwayat status
        RiwayatStatus::create([
            'pengajuan_id' => $pengajuan->id,
            'NIP' => $user->NIP,
            'dari_status' => $dariStatus,
            'ke_status' => $keStatus,
            'catatan_alasan' => $validated['catatan'] ?? 'Pengajuan P1 diajukan oleh Bendahara Unit.',
            'dicatat_at' => Carbon::now(),
        ]);

        // Catat jejak audit pengajuan P1 oleh Bendahara
        AuditLog::create([
            'NIP' => $user->NIP,
            'unit_id' => $unit->id,
            'aksi' => 'Ajukan Pengajuan P1',
            'objek_type' => 'PengajuanP1',
            'objek_id' => $pengajuan->id,
            'nilai_sebelum' => [
                'status' => $dariStatus,
                'pengajuan_ke' => $pengajuan->pengajuan_ke,
            ],
            'nilai_sesudah' => [
                'status' => $keStatus,
                'pengajuan_ke' => $pengajuan->pengajuan_ke,
                'nomor_pengajuan' => $pengajuan->nomor_pengajuan,
                'periode' => $periode,
                'total_bruto' => (float) ($pengajuan->total_bruto ?? 0),
            ],
            'alasan' => $validated['catatan'] ?? 'Pengajuan P1 diajukan oleh Bendahara Unit ke Verifikator.',
            'dicatat_at' => Carbon::now(),
        ]);

        NotifikasiService::kirimKeRole(
            'verifikator',
            null,
            'Pengajuan P1 Baru Menunggu Verifikasi',
            "Pengajuan P1 {$pengajuan->nomor_pengajuan} ({$unit->nama}) periode {$periode} telah diajukan untuk diverifikasi."
        );
        NotifikasiService::kirimKeRole(
            'pj_unit',
            (int) $unit->id,
            'Pengajuan P1 Unit Dikirim ke Verifikator',
            "Bendahara telah mengajukan P1 {$pengajuan->nomor_pengajuan} periode {$periode} ke Verifikator Universitas."
        );

        return response()->json([
            'message' => 'Pengajuan P1 unit berhasil diajukan ke Verifikator.',
            'pengajuan' => [
                'id' => $pengajuan->id,
                'nomor_pengajuan' => $pengajuan->nomor_pengajuan,
                'pengajuan_ke' => $pengajuan->pengajuan_ke,
                'status' => $pengajuan->status,
                'diajukan_at' => $pengajuan->diajukan_at?->format('d F Y, H.i'),
            ],
        ]);
    }
}
