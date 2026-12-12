<?php

namespace App\Http\Controllers\Kepegawaian;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\HasilPerhitungan;
use App\Models\HukumanDisiplin;
use App\Models\Pengaduan;
use App\Models\PresensiBulanan;
use App\Models\RoleUnit;
use App\Models\TanggapanPengaduan;
use App\Models\UsulanJabatan;
use App\Services\NotifikasiService;
use App\Services\PresensiHarianService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

class PengaduanKepegawaianController extends Controller
{
    protected function getKepegawaianUnitId(Request $request): ?int
    {
        $user = $request->user();
        if (! $user) {
            return null;
        }

        $roleUnit = RoleUnit::where('role_id', $user->id)
            ->where('peran', 'kepegawaian')
            ->where('aktif', true)
            ->first();

        return $roleUnit?->unit_id ?? $user->pegawai?->unit_id;
    }

    protected function resolvePengaduan(string|int $id): Pengaduan
    {
        if (is_numeric($id)) {
            $found = Pengaduan::with(['pegawai.unitKerja', 'tanggapan.pegawai', 'presensiReport'])->find((int) $id);
            if ($found) {
                return $found;
            }
        }

        if (preg_match('/^ADU-(\d{4})-0*(\d+)$/i', (string) $id, $m)) {
            $num = (int) $m[2];
            $found = Pengaduan::with(['pegawai.unitKerja', 'tanggapan.pegawai', 'presensiReport'])->find($num);
            if ($found) {
                return $found;
            }
        }

        return Pengaduan::with(['pegawai.unitKerja', 'tanggapan.pegawai', 'presensiReport'])->findOrFail($id);
    }

    protected function formatPengaduan(Pengaduan $a): array
    {
        $tahun = $a->diajukan_at ? $a->diajukan_at->format('Y') : '2026';
        $kode = sprintf('ADU-%s-%03d', $tahun, $a->id);

        $statusRaw = strtolower($a->status ?? 'diajukan');
        $status = in_array($statusRaw, ['selesai', 'diselesaikan'], true) ? 'Selesai' : 'Diajukan';

        $penanganan = $status === 'Selesai'
            ? 'Diselesaikan Bidang Kepegawaian'
            : 'Menunggu tanggapan';

        $tanggapanTerakhir = $a->tanggapan?->where('tipe', 'jawaban')->sortByDesc('id')->first()
            ?? $a->tanggapan?->sortByDesc('id')->first();

        return [
            'id' => $kode,
            'raw_id' => $a->id,
            'NIP' => $a->NIP,
            'nip' => $a->NIP,
            'nama' => $a->pegawai?->nama ?? $a->NIP,
            'jabatan' => $a->pegawai?->jabatan?->nama_jabatan ?? '-',
            'grade' => $a->pegawai?->grade?->kode_grade ?? '-',
            'status_kepegawaian' => $a->pegawai?->status_kepegawaian ?? '-',
            'masuk' => $a->diajukan_at ? $a->diajukan_at->translatedFormat('j F Y') : now()->translatedFormat('j F Y'),
            'periode' => $a->periode ?? '-',
            'judul' => $a->judul ?? '',
            'isi' => $a->uraian ?? $a->judul ?? '',
            'status' => $status,
            'penanganan' => $penanganan,
            'tanggapan' => $tanggapanTerakhir?->isi,
            'lampiran_nama' => $a->lampiran_nama ?: ($a->lampiran_path ? basename($a->lampiran_path) : null),
            'lampiran_url' => $a->lampiran_path ? url('/storage/'.$a->lampiran_path) : null,
            'tanggal_absensi' => $a->tanggal_absensi?->format('Y-m-d'),
            'tanggal_absensi_label' => $a->tanggal_absensi?->locale('id')->translatedFormat('l, j F Y'),
            'status_tercatat' => $a->status_tercatat,
            'status_tercatat_label' => PresensiHarianService::STATUS[$a->status_tercatat] ?? $a->status_tercatat,
            'status_diajukan' => $a->status_diajukan,
            'status_diajukan_label' => PresensiHarianService::STATUS[$a->status_diajukan] ?? $a->status_diajukan,
            'koreksi_diterapkan' => (bool) $a->koreksi_diterapkan,
            'jam_masuk_diajukan' => $a->jam_masuk_diajukan ? substr((string) $a->jam_masuk_diajukan, 0, 5) : null,
            'jam_pulang_diajukan' => $a->jam_pulang_diajukan ? substr((string) $a->jam_pulang_diajukan, 0, 5) : null,
            'diselesaikan' => $a->diselesaikan_at?->locale('id')->translatedFormat('j F Y, H.i'),
            'riwayat' => ($a->tanggapan ?? collect())
                ->sortBy(fn ($t) => [$t->dikirim_at ?? $t->created_at, $t->id])
                ->values()
                ->map(fn (TanggapanPengaduan $t) => [
                    'id' => $t->id,
                    'tipe' => $t->tipe,
                    'dari' => $t->tipe === 'jawaban'
                        ? 'Bidang Kepegawaian'.($t->pegawai?->nama ? " ({$t->pegawai->nama})" : '')
                        : ($t->pegawai?->nama ?? $a->pegawai?->nama ?? 'Pegawai'),
                    'waktu' => ($t->dikirim_at ?? $t->created_at)?->locale('id')->translatedFormat('j F Y, H.i'),
                    'isi' => $t->isi,
                    'lampiran_url' => $t->lampiran_path ? url('/storage/'.$t->lampiran_path) : null,
                ])
                ->all(),
        ];
    }

    /**
     * FR-08: Daftar pengaduan pegawai pada unit kerja Kepegawaian
     */
    public function index(Request $request): JsonResponse
    {
        $unitId = $this->getKepegawaianUnitId($request);

        $query = Pengaduan::with(['pegawai.unitKerja', 'tanggapan.pegawai', 'presensiReport']);
        if ($unitId) {
            $query->where('unit_id', $unitId);
        }

        $items = $query->orderByDesc('diajukan_at')->orderByDesc('id')->get()
            ->map(fn ($a) => $this->formatPengaduan($a));

        if ($request->filled('status') && $request->query('status') !== 'semua') {
            $st = strtolower($request->query('status'));
            $items = $items->filter(fn ($i) => strtolower($i['status']) === $st)->values();
        }

        if ($request->filled('kategori') && $request->query('kategori') !== 'semua') {
            $kat = strtolower($request->query('kategori'));
            $items = $items->filter(fn ($i) => str_contains(strtolower($i['kategori']), $kat))->values();
        }

        if ($request->filled('q')) {
            $q = strtolower($request->query('q'));
            $items = $items->filter(fn ($i) => str_contains(strtolower($i['id'].$i['nama'].$i['isi']), $q))->values();
        }

        return response()->json([
            'total' => $items->count(),
            'data' => $items,
        ]);
    }

    /**
     * FR-08: Detail pengaduan beserta data diagnosis sumber (riwayat jabatan/grade, presensi, hukuman disiplin, rincian P1)
     */
    public function show(Request $request, string $id): JsonResponse
    {
        $unitId = $this->getKepegawaianUnitId($request);
        $pengaduan = $this->resolvePengaduan($id);

        if ($unitId && $pengaduan->unit_id && $pengaduan->unit_id !== $unitId) {
            return response()->json([
                'message' => 'Akses ditolak: Pengaduan ini bukan berasal dari unit kerja Anda.',
            ], 403);
        }

        $formatted = $this->formatPengaduan($pengaduan);
        $nip = $pengaduan->NIP;

        $riwayatJabatan = UsulanJabatan::with('jabatan.grade')
            ->where('NIP', $nip)
            ->whereIn('status', ['ditetapkan', 'diverifikasi', 'disetujui_verifikator'])
            ->orderByDesc('tanggal_berlaku')
            ->get()
            ->map(fn ($u) => [
                'jabatan' => $u->jabatan?->nama_jabatan ?? '-',
                'grade' => $u->jabatan?->grade?->kode_grade ?? '-',
                'mulai_berlaku' => $u->tanggal_berlaku?->translatedFormat('j F Y') ?? '-',
                'status' => $u->status,
            ]);

        $presensi = $pengaduan->presensi_report_id
            ? PresensiBulanan::with('presensiReport')->where('NIP', $nip)->where('presensi_report_id', $pengaduan->presensi_report_id)->first()
            : PresensiBulanan::with('presensiReport')->where('NIP', $nip)->latest('id')->first();

        $tlTotal = $presensi
            ? (int) (($presensi->s1 ?? 0) + ($presensi->s2 ?? 0) + ($presensi->s3 ?? 0) + ($presensi->s4 ?? 0) + ($presensi->s5 ?? 0) + ($presensi->s6 ?? 0))
            : 0;
        $pswTotal = $presensi
            ? (int) (($presensi->pw1 ?? 0) + ($presensi->pw2 ?? 0) + ($presensi->pw3 ?? 0) + ($presensi->pw4 ?? 0) + ($presensi->pw5 ?? 0) + ($presensi->pw6 ?? 0))
            : 0;

        $hukuman = HukumanDisiplin::where('NIP', $nip)->orderByDesc('tanggal_mulai')->get();
        $hasilP1 = HasilPerhitungan::where('NIP', $nip)->latest('id')->first();

        $formatted['diagnosis'] = [
            'riwayat_jabatan' => $riwayatJabatan,
            'presensi' => $presensi ? [
                'id' => $presensi->id,
                'bulan_absensi' => $presensi->presensiReport ? app(PresensiHarianService::class)->bulanAbsensi($presensi->presensiReport)->format('Y-m') : null,
                'status_harian_saat_ini' => $pengaduan->tanggal_absensi
                    ? app(PresensiHarianService::class)->statusPadaTanggal($presensi, $pengaduan->tanggal_absensi)
                    : null,
                'hari_kerja' => (int) round((float) $presensi->hari_kerja),
                'hadir' => (int) round((float) $presensi->hadir),
                'tidak_hadir' => (int) round((float) ($presensi->tidak_hadir ?: $presensi->alfa)),
                'cuti_izin' => (int) round((float) ($presensi->cuti_izin ?: ($presensi->cuti_sakit + $presensi->cuti_tahunan + $presensi->izin))),
                'tugas_kedinasan' => (int) round((float) ($presensi->tugas_kedinasan ?? 0)),
                'tl_total' => $tlTotal,
                'psw_total' => $pswTotal,
                'jenis' => $pengaduan->pegawai?->jenis ?? 'Dosen',
                'daily_cells' => $presensi->daily_cells ?? null,
                'dikoreksi' => (bool) ($presensi->dikoreksi ?? false),
                'alasan_koreksi' => $presensi->alasan_koreksi,
                'status_approval' => $presensi->presensiReport?->status_approval ?? 'draft',
                'periode' => $presensi->presensiReport?->periode,
            ] : null,
            'hukuman_disiplin' => $hukuman->map(fn ($h) => [
                'tingkat' => ucfirst(strtolower($h->tingkat ?? 'Ringan')),
                'jenis' => $h->jenis ?? '-',
                'nomor_sk' => $h->nomor_sk ?? '-',
                'mulai' => $h->tanggal_mulai?->format('Y-m-d'),
                'berakhir' => $h->tanggal_berakhir?->format('Y-m-d'),
            ]),
            'rincian_p1' => $hasilP1 ? [
                'p1_gross' => (float) $hasilP1->p1_gross,
                'p1_pertimbang' => (float) $hasilP1->p1_pertimbang,
                'pengurangan_rp' => (float) $hasilP1->pengurangan_rp,
                'persen_hukdis' => (float) $hasilP1->persen_hukdis,
                'p1_setelah_potongan' => (float) $hasilP1->p1_setelah_potongan,
            ] : null,
        ];

        return response()->json([
            'data' => $formatted,
        ]);
    }

    /**
     * FR-08: Tanggapi dan selesaikan pengaduan di unit atau teruskan (eskalasi) ke UPT Remunerasi (FR-40)
     */
    public function tanggapi(Request $request, string $id): JsonResponse
    {
        $user = $request->user();
        $unitId = $this->getKepegawaianUnitId($request);
        $pengaduan = $this->resolvePengaduan($id);

        if ($unitId && $pengaduan->unit_id && $pengaduan->unit_id !== $unitId) {
            return response()->json([
                'message' => 'Akses ditolak: Pengaduan ini bukan berasal dari unit kerja Anda.',
            ], 403);
        }

        if (strtolower($pengaduan->status ?? '') === 'selesai') {
            return response()->json([
                'message' => 'Pengaduan ini sudah selesai ditangani.',
            ], 422);
        }

        $validated = $request->validate([
            'tindakan' => ['nullable', 'in:selesai'],
            'tanggapan' => ['required', 'string', 'min:10', 'max:2000'],
            'terapkan_koreksi' => ['nullable', 'boolean'],
            'status_koreksi' => ['nullable', 'string', 'in:'.implode(',', array_keys(PresensiHarianService::STATUS))],
            'jam_masuk' => ['nullable', 'date_format:H:i'],
            'jam_pulang' => ['nullable', 'date_format:H:i'],
        ], [
            'tanggapan.required' => 'Isi tanggapan wajib diisi.',
            'tanggapan.min' => 'Tanggapan minimal 10 karakter.',
        ]);

        /** @var JsonResponse $response */
        $response = DB::transaction(function () use ($pengaduan, $validated, $user, $unitId): JsonResponse {
            $statusSebelum = $pengaduan->status;

            // Tindak lanjut: terapkan koreksi ke absensi harian (ringkasan rekap ikut dihitung ulang)
            if (! empty($validated['terapkan_koreksi'])) {
                if (! $pengaduan->tanggal_absensi) {
                    throw ValidationException::withMessages([
                        'terapkan_koreksi' => ['Pengaduan ini tidak menyebutkan tanggal absensi. Koreksi manual melalui menu Presensi & Cuti/Izin.'],
                    ]);
                }
                $presensi = PresensiBulanan::with(['presensiReport', 'pegawai'])
                    ->where('NIP', $pengaduan->NIP)
                    ->where('presensi_report_id', $pengaduan->presensi_report_id)
                    ->first();
                if (! $presensi) {
                    throw ValidationException::withMessages(['terapkan_koreksi' => ['Data rekap absensi pegawai untuk pengaduan ini tidak ditemukan.']]);
                }

                app(PresensiHarianService::class)->ubahSel(
                    $presensi,
                    $pengaduan->tanggal_absensi->copy(),
                    $validated['status_koreksi'] ?? $pengaduan->status_diajukan,
                    $validated['jam_masuk'] ?? null,
                    $validated['jam_pulang'] ?? null,
                    'Tindak lanjut pengaduan: '.trim($validated['tanggapan']),
                    $user?->NIP,
                    $pengaduan,
                );
                $pengaduan->koreksi_diterapkan = true;
            }

            $pengaduan->status = 'Selesai';
            $pengaduan->diselesaikan_at = now();
            $pengaduan->save();

            TanggapanPengaduan::create([
                'pengaduan_id' => $pengaduan->id,
                'NIP' => $user?->NIP,
                'isi' => trim($validated['tanggapan']),
                'tipe' => 'jawaban',
                'dikirim_at' => now(),
            ]);

            AuditLog::create([
                'NIP' => $user?->NIP,
                'unit_id' => $pengaduan->unit_id ?? $unitId,
                'aksi' => 'Selesaikan Pengaduan Absensi Pegawai',
                'objek_type' => 'Pengaduan',
                'objek_id' => $pengaduan->id,
                'nilai_sebelum' => ['status' => $statusSebelum],
                'nilai_sesudah' => ['status' => $pengaduan->status, 'koreksi_diterapkan' => (bool) $pengaduan->koreksi_diterapkan],
                'alasan' => trim($validated['tanggapan']),
                'dicatat_at' => now(),
            ]);

            $pengaduan->load(['pegawai.unitKerja', 'tanggapan.pegawai', 'presensiReport']);

            NotifikasiService::kirimKePegawai(
                $pengaduan->NIP,
                $pengaduan->koreksi_diterapkan
                    ? 'Pengaduan Absensi Selesai: Absensi Dikoreksi'
                    : 'Pengaduan Absensi Selesai: Tanpa Koreksi',
                "Pengaduan #{$pengaduan->id} ({$pengaduan->judul}) telah ditanggapi dan diselesaikan oleh Bidang Kepegawaian."
                    .($pengaduan->koreksi_diterapkan
                        ? ' Absensi harian Anda telah dikoreksi.'
                        : ' Absensi harian tidak diubah; baca tanggapan untuk alasannya.')
            );

            return response()->json([
                'message' => 'Pengaduan absensi berhasil ditanggapi dan diselesaikan.',
                'data' => $this->formatPengaduan($pengaduan),
            ]);
        });

        return $response;
    }

    /**
     * L0: Hitung manual 10 pegawai sampel acuan uji engine P1
     * Berdasarkan Peraturan Rektor Universitas Andalas Nomor 2 Tahun 2026 (Bagian 2.4.2 butir 4 Dokumen A2)
     */
    public function acuanUjiP1(): JsonResponse
    {
        $sampelAcuan = [
            [
                'no' => 1,
                'NIP' => '198803122015042001',
                'nama' => 'Dr. Rina Maharani, M.T.',
                'skenario_uji' => 'PNS Dosen Grade 11 dengan potongan Cuti Sakit 1 hari (1%)',
                'status_kepegawaian' => 'PNS',
                'jabatan' => 'Lektor Kepala',
                'grade' => 'Grade 11',
                'poin_jabatan' => 2095,
                'pir' => 3000,
                'nilai_jabatan_100' => 6285000,
                'p1_gross_40' => 2514000,
                'pengali_status_persen' => 100,
                'p1_pertimbang' => 2514000,
                'hari_kerja' => 22,
                'hadir' => 21,
                'rincian_ketidakhadiran' => '1 hari Cuti Sakit (1%)',
                'potongan_hadir_persen' => 1.0,
                'potongan_hadir_rp' => 25140,
                'hukdis_tingkat' => 'Tidak ada',
                'potongan_hukdis_persen' => 0.0,
                'potongan_hukdis_rp' => 0,
                'p1_bruto' => 2488860,
                'layak_bayar' => true,
            ],
            [
                'no' => 2,
                'NIP' => '198710082016041002',
                'nama' => 'Andi Pratama, S.Kom.',
                'skenario_uji' => 'PNS Tendik Grade 8 tanpa potongan (Hadir penuh 22 hari, Hukdis Ringan 0%)',
                'status_kepegawaian' => 'PNS',
                'jabatan' => 'Pranata Komputer',
                'grade' => 'Grade 8',
                'poin_jabatan' => 1312,
                'pir' => 3000,
                'nilai_jabatan_100' => 3936000,
                'p1_gross_40' => 1574400,
                'pengali_status_persen' => 100,
                'p1_pertimbang' => 1574400,
                'hari_kerja' => 22,
                'hadir' => 22,
                'rincian_ketidakhadiran' => 'Hadir penuh 22 hari',
                'potongan_hadir_persen' => 0.0,
                'potongan_hadir_rp' => 0,
                'hukdis_tingkat' => 'Ringan (Sudah berakhir / potongan 0%)',
                'potongan_hukdis_persen' => 0.0,
                'potongan_hukdis_rp' => 0,
                'p1_bruto' => 1574400,
                'layak_bayar' => true,
            ],
            [
                'no' => 3,
                'NIP' => '198603131803022004',
                'nama' => 'Siti Rahmah, M.Kom.',
                'skenario_uji' => 'Ketidakhadiran fisik > 50% (Tidak hadir 13 dari 22 hari kerja = 59,09% -> Tidak Layak Bayar / P1 = Rp 0)',
                'status_kepegawaian' => 'PNS',
                'jabatan' => 'Lektor',
                'grade' => 'Grade 10',
                'poin_jabatan' => 1744,
                'pir' => 3000,
                'nilai_jabatan_100' => 5232000,
                'p1_gross_40' => 2092800,
                'pengali_status_persen' => 100,
                'p1_pertimbang' => 2092800,
                'hari_kerja' => 22,
                'hadir' => 9,
                'rincian_ketidakhadiran' => '13 hari Alfa (59,09% > batas 50%)',
                'potongan_hadir_persen' => 100.0,
                'potongan_hadir_rp' => 2092800,
                'hukdis_tingkat' => 'Tidak ada',
                'potongan_hukdis_persen' => 0.0,
                'potongan_hukdis_rp' => 0,
                'p1_bruto' => 0,
                'layak_bayar' => false,
            ],
            [
                'no' => 4,
                'NIP' => '198506202010121001',
                'nama' => 'Budi Santoso, M.T.',
                'skenario_uji' => 'PNS Dosen Grade 11 dengan Hukuman Disiplin Sedang Aktif (potongan 25%) + 2 hari Alfa (10%) + 2 hari Cuti Tahunan (0%)',
                'status_kepegawaian' => 'PNS',
                'jabatan' => 'Lektor Kepala',
                'grade' => 'Grade 11',
                'poin_jabatan' => 2095,
                'pir' => 3000,
                'nilai_jabatan_100' => 6285000,
                'p1_gross_40' => 2514000,
                'pengali_status_persen' => 100,
                'p1_pertimbang' => 2514000,
                'hari_kerja' => 22,
                'hadir' => 18,
                'rincian_ketidakhadiran' => '2 hari Alfa (2 x 5% = 10%), 2 hari Cuti Tahunan (0%)',
                'potongan_hadir_persen' => 10.0,
                'potongan_hadir_rp' => 251400,
                'hukdis_tingkat' => 'Sedang (Potongan 25%)',
                'potongan_hukdis_persen' => 25.0,
                'potongan_hukdis_rp' => 628500,
                'p1_bruto' => 1634100,
                'layak_bayar' => true,
            ],
            [
                'no' => 5,
                'NIP' => '198907122015042001',
                'nama' => 'Sri Madona, S.Kom',
                'skenario_uji' => 'CPT-PTNBH (pengali 80%) Grade 6 tanpa potongan (Sesuai Lampiran Contoh Amprah A2 halaman 32)',
                'status_kepegawaian' => 'CPT-PTNBH',
                'jabatan' => 'Pengelola Data dan Informasi',
                'grade' => 'Grade 6',
                'poin_jabatan' => 997,
                'pir' => 3000,
                'nilai_jabatan_100' => 2991000,
                'p1_gross_40' => 1196400,
                'pengali_status_persen' => 80,
                'p1_pertimbang' => 957120,
                'hari_kerja' => 22,
                'hadir' => 22,
                'rincian_ketidakhadiran' => 'Hadir penuh 22 hari',
                'potongan_hadir_persen' => 0.0,
                'potongan_hadir_rp' => 0,
                'hukdis_tingkat' => 'Tidak ada',
                'potongan_hukdis_persen' => 0.0,
                'potongan_hukdis_rp' => 0,
                'p1_bruto' => 957120,
                'layak_bayar' => true,
            ],
            [
                'no' => 6,
                'NIP' => '198904062019071012',
                'nama' => 'Fikri Ananda, M.Kom.',
                'skenario_uji' => 'PNS Dosen Grade 9 tanpa potongan (Hadir penuh 22 hari)',
                'status_kepegawaian' => 'PNS',
                'jabatan' => 'Asisten Ahli',
                'grade' => 'Grade 9',
                'poin_jabatan' => 1453,
                'pir' => 3000,
                'nilai_jabatan_100' => 4359000,
                'p1_gross_40' => 1743600,
                'pengali_status_persen' => 100,
                'p1_pertimbang' => 1743600,
                'hari_kerja' => 22,
                'hadir' => 22,
                'rincian_ketidakhadiran' => 'Hadir penuh 22 hari',
                'potongan_hadir_persen' => 0.0,
                'potongan_hadir_rp' => 0,
                'hukdis_tingkat' => 'Tidak ada',
                'potongan_hukdis_persen' => 0.0,
                'potongan_hukdis_rp' => 0,
                'p1_bruto' => 1743600,
                'layak_bayar' => true,
            ],
            [
                'no' => 7,
                'NIP' => '199507212022032008',
                'nama' => 'Nadia Putri, S.Kom.',
                'skenario_uji' => 'CPNS Tendik (pengali 80%) Grade 8 dengan 2 hari Cuti Tahunan (potongan 0%)',
                'status_kepegawaian' => 'CPNS',
                'jabatan' => 'Pranata Komputer',
                'grade' => 'Grade 8',
                'poin_jabatan' => 1312,
                'pir' => 3000,
                'nilai_jabatan_100' => 3936000,
                'p1_gross_40' => 1574400,
                'pengali_status_persen' => 80,
                'p1_pertimbang' => 1259520,
                'hari_kerja' => 22,
                'hadir' => 20,
                'rincian_ketidakhadiran' => '2 hari Cuti Tahunan (tarif potongan 0%)',
                'potongan_hadir_persen' => 0.0,
                'potongan_hadir_rp' => 0,
                'hukdis_tingkat' => 'Tidak ada',
                'potongan_hukdis_persen' => 0.0,
                'potongan_hukdis_rp' => 0,
                'p1_bruto' => 1259520,
                'layak_bayar' => true,
            ],
            [
                'no' => 8,
                'NIP' => '198209102010011003',
                'nama' => 'Ricky Akbar, M.Kom.',
                'skenario_uji' => 'CPT-PTNBH Dosen (pengali 80%) Grade 10 tanpa potongan',
                'status_kepegawaian' => 'CPT-PTNBH',
                'jabatan' => 'Lektor',
                'grade' => 'Grade 10',
                'poin_jabatan' => 1744,
                'pir' => 3000,
                'nilai_jabatan_100' => 5232000,
                'p1_gross_40' => 2092800,
                'pengali_status_persen' => 80,
                'p1_pertimbang' => 1674240,
                'hari_kerja' => 22,
                'hadir' => 22,
                'rincian_ketidakhadiran' => 'Hadir penuh 22 hari',
                'potongan_hadir_persen' => 0.0,
                'potongan_hadir_rp' => 0,
                'hukdis_tingkat' => 'Tidak ada',
                'potongan_hukdis_persen' => 0.0,
                'potongan_hukdis_rp' => 0,
                'p1_bruto' => 1674240,
                'layak_bayar' => true,
            ],
            [
                'no' => 9,
                'NIP' => '199001152018022005',
                'nama' => 'Dewi Anggraini, S.Sos.',
                'skenario_uji' => 'PNS Tendik Grade 8 dengan potongan Cuti Karena Alasan Penting 1 hari (3%)',
                'status_kepegawaian' => 'PNS',
                'jabatan' => 'Analis Kepegawaian Ahli Muda',
                'grade' => 'Grade 8',
                'poin_jabatan' => 1312,
                'pir' => 3000,
                'nilai_jabatan_100' => 3936000,
                'p1_gross_40' => 1574400,
                'pengali_status_persen' => 100,
                'p1_pertimbang' => 1574400,
                'hari_kerja' => 22,
                'hadir' => 21,
                'rincian_ketidakhadiran' => '1 hari Cuti Alasan Penting (3%)',
                'potongan_hadir_persen' => 3.0,
                'potongan_hadir_rp' => 47232,
                'hukdis_tingkat' => 'Tidak ada',
                'potongan_hukdis_persen' => 0.0,
                'potongan_hukdis_rp' => 0,
                'p1_bruto' => 1527168,
                'layak_bayar' => true,
            ],
            [
                'no' => 10,
                'NIP' => '199202152019031002',
                'nama' => 'Dr. Ir. Rudi Hartono, M.Sc.',
                'skenario_uji' => 'PNS Dosen Tugas Belajar (pengali 60%) Grade 9 tanpa potongan kehadiran',
                'status_kepegawaian' => 'PNS (Tugas Belajar)',
                'jabatan' => 'Lektor',
                'grade' => 'Grade 9',
                'poin_jabatan' => 1453,
                'pir' => 3000,
                'nilai_jabatan_100' => 4359000,
                'p1_gross_40' => 1743600,
                'pengali_status_persen' => 60,
                'p1_pertimbang' => 1046160,
                'hari_kerja' => 22,
                'hadir' => 22,
                'rincian_ketidakhadiran' => 'Tugas Belajar Aktif (SK-TUBEL/2026/041)',
                'potongan_hadir_persen' => 0.0,
                'potongan_hadir_rp' => 0,
                'hukdis_tingkat' => 'Tidak ada',
                'potongan_hukdis_persen' => 0.0,
                'potongan_hukdis_rp' => 0,
                'p1_bruto' => 1046160,
                'layak_bayar' => true,
            ],
        ];

        return response()->json([
            'kode_tugas' => 'L0',
            'judul' => 'Acuan Hitung Manual 10 Pegawai Sampel Uji Engine P1 (Peraturan Rektor UNAND No. 2 Tahun 2026)',
            'parameter_acuan' => [
                'PIR' => 3000,
                'PERSEN_P1' => 40,
                'PENGALI_PNS_TETAP' => 100,
                'PENGALI_CPNS_CPT_PTNBH' => 80,
                'PENGALI_TUGAS_BELAJAR' => 60,
                'BATAS_KETIDAKHADIRAN_FISIK_MAX' => 50,
            ],
            'total_sampel' => count($sampelAcuan),
            'ringkasan_manual' => [
                'total_p1_pertimbang' => array_sum(array_column($sampelAcuan, 'p1_pertimbang')),
                'total_potongan_hadir_rp' => array_sum(array_column($sampelAcuan, 'potongan_hadir_rp')),
                'total_potongan_hukdis_rp' => array_sum(array_column($sampelAcuan, 'potongan_hukdis_rp')),
                'total_p1_bruto' => array_sum(array_column($sampelAcuan, 'p1_bruto')),
            ],
            'data' => $sampelAcuan,
        ]);
    }

    /**
     * Unduh / tampilkan berkas lampiran pengaduan untuk petugas Kepegawaian Unit.
     */
    public function downloadLampiran(Request $request, string $id)
    {
        $unitId = $this->getKepegawaianUnitId($request);
        $pengaduan = $this->resolvePengaduan($id);

        if ($unitId && $pengaduan->unit_id && $pengaduan->unit_id !== $unitId) {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }

        if (! $pengaduan->lampiran_path || ! Storage::disk('public')->exists($pengaduan->lampiran_path)) {
            return response()->json(['message' => 'Berkas lampiran tidak ditemukan.'], 404);
        }

        $fullPath = Storage::disk('public')->path($pengaduan->lampiran_path);
        $fileName = $pengaduan->lampiran_nama ?: basename($pengaduan->lampiran_path);

        return response()->file($fullPath, [
            'Content-Disposition' => 'inline; filename="'.str_replace('"', '', $fileName).'"',
        ]);
    }
}
