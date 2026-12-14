<?php

namespace App\Services;

use App\Models\Akun;
use App\Models\AuditLog;
use App\Models\Grade;
use App\Models\HasilPerhitungan;
use App\Models\HukumanDisiplin;
use App\Models\Jabatan;
use App\Models\ParameterRemunerasi;
use App\Models\Pegawai;
use App\Models\PegawaiJabatanPengelola;
use App\Models\PengaduanGrade;
use App\Models\PresensiBulanan;
use App\Models\RoleUnit;
use Carbon\Carbon;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

class PengaduanGradeService
{
    public const STATUS_LABEL = [
        'diajukan' => 'Menunggu Verifikasi Kepegawaian',
        'ditolak_kepegawaian' => 'Ditolak Kepegawaian',
        'menunggu_bendahara' => 'Diteruskan ke Bendahara (Hitung Ulang Grade)',
        'menunggu_verifikator' => 'Menunggu Verifikasi Tim Verifikator',
        'dikembalikan_verifikator' => 'Dikembalikan Verifikator ke Bendahara',
        'terverifikasi' => 'Terverifikasi — Slip Perbaikan Terbit',
    ];

    public function daftarGradeAktif(): array
    {
        return Grade::where('aktif', true)
            ->orderBy('nilai')
            ->get(['id', 'kode_grade', 'nilai'])
            ->map(fn ($g) => [
                'id' => $g->id,
                'kode_grade' => $g->kode_grade,
                'nilai' => (float) $g->nilai,
            ])
            ->values()
            ->all();
    }

    public function jenisPegawai(Pegawai $pegawai): string
    {
        return strtolower((string) $pegawai->jenis) === 'dosen' ? 'Dosen' : 'Tendik';
    }

    public function profilJabatanPegawai(Pegawai $pegawai): array
    {
        $pegawai->loadMissing(['jabatan.grade', 'jabatanFungsional.grade', 'jabatanStruktural.grade', 'jabatanPengelola.jabatan.grade']);
        $jenis = $this->jenisPegawai($pegawai);

        $fung = JabatanP1Service::jabatanFungsional($pegawai);
        $fungInfo = $fung && $fung->grade ? [
            'id' => $fung->id,
            'nama_jabatan' => $fung->nama_jabatan,
            'grade_id' => $fung->kode_id,
            'kode_grade' => $fung->grade->kode_grade,
            'nilai' => (float) $fung->grade->nilai,
        ] : null;

        $pengelolaAktif = $pegawai->jabatanPengelola
            ->filter(fn ($p) => $p->aktif && $p->jabatan?->grade)
            ->sortByDesc(fn ($p) => (float) $p->jabatan->grade->nilai)
            ->first()?->jabatan ?? $pegawai->jabatanStruktural;

        $pengelolaInfo = $pengelolaAktif && $pengelolaAktif->grade ? [
            'id' => $pengelolaAktif->id,
            'nama_jabatan' => $pengelolaAktif->nama_jabatan,
            'grade_id' => $pengelolaAktif->kode_id,
            'kode_grade' => $pengelolaAktif->grade->kode_grade,
            'nilai' => (float) $pengelolaAktif->grade->nilai,
        ] : null;

        return [
            'jenis_pegawai' => $jenis,
            'jabatan_fungsional' => $fungInfo,
            'jabatan_pengelola' => $pengelolaInfo,
            'punya_dua_grade' => $fungInfo !== null && $pengelolaInfo !== null,
        ];
    }

    public function daftarJabatanAktif(?string $jenisPegawai = null): array
    {
        $fungDosen = PengajuanGradeService::KATEGORI_FUNGSIONAL['Dosen'];
        $fungTendik = PengajuanGradeService::KATEGORI_FUNGSIONAL['Tendik'];
        $pengDosen = PengajuanGradeService::KATEGORI_PENGELOLA['Dosen'];
        $pengTendik = PengajuanGradeService::KATEGORI_PENGELOLA['Tendik'];

        $allowedCategories = null;
        if ($jenisPegawai === 'Dosen') {
            $allowedCategories = array_merge($fungDosen, $pengDosen);
        } elseif ($jenisPegawai === 'Tendik') {
            $allowedCategories = array_merge($fungTendik, $pengTendik);
        }

        return Jabatan::with('grade')
            ->whereHas('grade', fn ($q) => $q->where('aktif', true))
            ->when($allowedCategories !== null, fn ($q) => $q->whereIn('kategori', $allowedCategories))
            ->orderBy('kategori')
            ->orderBy('nama_jabatan')
            ->get()
            ->filter(fn (Jabatan $j) => $j->grade !== null)
            ->map(function (Jabatan $j) use ($fungDosen, $fungTendik, $pengDosen, $pengTendik) {
                $kat = (string) $j->kategori;
                $kelompok = in_array($kat, array_merge($pengDosen, $pengTendik), true) ? 'pengelola' : 'fungsional';
                $isDosen = in_array($kat, array_merge($fungDosen, $pengDosen), true);
                $isTendik = in_array($kat, array_merge($fungTendik, $pengTendik), true);

                return [
                    'id' => $j->id,
                    'nama_jabatan' => $j->nama_jabatan,
                    'jenis' => $kat !== '' ? $kat : '-',
                    'kelompok' => $kelompok,
                    'untuk_jenis' => $isDosen && $isTendik ? 'Semua' : ($isDosen ? 'Dosen' : ($isTendik ? 'Tendik' : 'Semua')),
                    'grade_id' => $j->kode_id,
                    'kode_grade' => $j->grade->kode_grade,
                    'nilai' => (float) $j->grade->nilai,
                ];
            })
            ->values()
            ->all();
    }

    public function daftarSlipPegawai(string $nip): array
    {
        $gradeMap = Grade::pluck('id', 'kode_grade');

        return HasilPerhitungan::with(['pengajuanP1'])
            ->where('NIP', $nip)
            ->whereNotNull('slip_terbit_at')
            ->orderByDesc('periode')
            ->orderByDesc('id')
            ->get()
            ->map(function (HasilPerhitungan $h) use ($gradeMap) {
                $rincian = is_array($h->rincian_potongan) ? $h->rincian_potongan : [];
                $gradeKode = $rincian['grade_kode'] ?? null;

                return [
                    'id' => $h->id,
                    'periode' => $h->periode,
                    'periode_label' => $this->formatPeriode($h->periode),
                    'nomor_slip' => sprintf('SLP-%s-%06d', str_replace('-', '', $h->periode), $h->id),
                    'grade_id' => $gradeKode ? ($gradeMap[$gradeKode] ?? null) : null,
                    'grade_kode' => $gradeKode,
                    'nilai_jabatan' => (float) $h->nilai_jabatan,
                    'p1_gross' => (float) $h->p1_gross,
                    'potongan_rp' => (float) $h->pengurangan_rp,
                    'p1_bruto' => (float) $h->p1_setelah_potongan,
                    'slip_terbit_at' => $h->slip_terbit_at?->toIso8601String(),
                ];
            })
            ->values()
            ->all();
    }

    public function ajukan(Pegawai $pegawai, array $data, ?UploadedFile $berkas, Akun $akun): PengaduanGrade
    {
        return DB::transaction(function () use ($pegawai, $data, $berkas, $akun) {
            $hasil = HasilPerhitungan::with(['pengajuanP1', 'presensiBulanan', 'hukumanDisiplin'])
                ->where('id', $data['hasil_perhitungan_id'])
                ->where('NIP', $pegawai->NIP)
                ->firstOrFail();

            $jabatanUsulan = ! empty($data['jabatan_usulan_id'])
                ? Jabatan::with('grade')->findOrFail($data['jabatan_usulan_id'])
                : null;
            $gradeUsulan = $jabatanUsulan?->grade
                ?? Grade::findOrFail($data['grade_usulan_id']);

            $rincianLama = is_array($hasil->rincian_potongan) ? $hasil->rincian_potongan : [];
            $gradeLamaKode = $rincianLama['grade_kode'] ?? $pegawai->jabatan?->grade?->kode_grade;
            $gradeLama = $gradeLamaKode
                ? Grade::where('kode_grade', $gradeLamaKode)->first()
                : $pegawai->jabatan?->grade;

            $lampiranPath = null;
            $lampiranNama = null;
            if ($berkas) {
                $lampiranNama = $berkas->getClientOriginalName();
                $lampiranPath = $berkas->store('pengaduan-grade', 'public');
            }

            $jenisPerubahan = $data['jenis_perubahan'] ?? 'koreksi_grade';
            $targetGrade = match ($jenisPerubahan) {
                'kenaikan_jabatan_fungsional' => 'fungsional',
                'pengangkatan_pengelola' => 'pengelola',
                default => $data['target_grade'] ?? 'fungsional',
            };

            $profil = $this->profilJabatanPegawai($pegawai);
            $recordedGradeId = $targetGrade === 'pengelola'
                ? ($profil['jabatan_pengelola']['grade_id'] ?? null)
                : ($profil['jabatan_fungsional']['grade_id'] ?? $gradeLama?->id);

            if ($recordedGradeId && (int) $recordedGradeId === (int) $gradeUsulan->id) {
                throw ValidationException::withMessages([
                    'grade_usulan_id' => ["Grade {$gradeUsulan->kode_grade} sudah sama dengan grade yang tercatat di sistem saat ini."],
                ]);
            }

            if ($gradeLama && (int) $gradeLama->id === (int) $gradeUsulan->id && ! $profil['punya_dua_grade']) {
                throw ValidationException::withMessages([
                    'grade_usulan_id' => ["Grade {$gradeUsulan->kode_grade} sudah tercatat pada Slip P1 periode ini."],
                ]);
            }

            $duplikat = PengaduanGrade::where('NIP', $pegawai->NIP)
                ->where('hasil_perhitungan_id', $hasil->id)
                ->where('status', '!=', 'ditolak_kepegawaian')
                ->where(function ($q) use ($gradeUsulan) {
                    $q->where('grade_usulan_id', $gradeUsulan->id)
                        ->orWhere('grade_baru_id', $gradeUsulan->id);
                })
                ->exists();

            if ($duplikat) {
                throw ValidationException::withMessages([
                    'grade_usulan_id' => ["Pengaduan untuk periode ini dengan grade {$gradeUsulan->kode_grade} sudah pernah diajukan atau sedang diproses."],
                ]);
            }

            $pg = PengaduanGrade::create([
                'nomor_pengaduan' => 'PGD-TMP-'.uniqid(),
                'NIP' => $pegawai->NIP,
                'unit_id' => $pegawai->unit_id ?? $hasil->pengajuanP1?->unit_id ?? 1,
                'hasil_perhitungan_id' => $hasil->id,
                'periode' => $hasil->periode,
                'jenis_perubahan' => $jenisPerubahan,
                'target_grade' => $targetGrade,
                'grade_lama_id' => $gradeLama?->id,
                'grade_lama_kode' => $gradeLamaKode,
                'nilai_jabatan_lama' => (float) $hasil->nilai_jabatan,
                'jabatan_lama_nama' => $pegawai->jabatan?->nama_jabatan,
                'p1_gross_lama' => (float) $hasil->p1_gross,
                'potongan_lama' => (float) $hasil->pengurangan_rp,
                'p1_bruto_lama' => (float) $hasil->p1_setelah_potongan,
                'grade_usulan_id' => $gradeUsulan->id,
                'grade_usulan_kode' => $gradeUsulan->kode_grade,
                'jabatan_usulan_id' => $jabatanUsulan?->id,
                'uraian' => $data['uraian'],
                'nomor_sk' => $data['nomor_sk'] ?? null,
                'tanggal_berlaku' => $data['tanggal_berlaku'] ?? null,
                'nomor_pak' => $data['nomor_pak'] ?? null,
                'lampiran_path' => $lampiranPath,
                'lampiran_nama' => $lampiranNama,
                'status' => 'diajukan',
            ]);

            $pg->nomor_pengaduan = sprintf('PGD-%s-%04d', now()->format('Y'), $pg->id);
            $pg->save();

            $this->catatAudit(
                $akun,
                'pengaduan_grade_diajukan',
                $pg,
                null,
                ['nomor' => $pg->nomor_pengaduan, 'periode' => $pg->periode, 'grade_usulan' => $gradeUsulan->kode_grade]
            );

            $this->kirimNotifikasiPeranUnit(
                (int) $pg->unit_id,
                'kepegawaian',
                'Pengaduan Kesalahan Grade Baru',
                "{$pegawai->nama} ({$pegawai->NIP}) mengajukan pengaduan kesalahan grade untuk periode {$this->formatPeriode($pg->periode)} (usulan {$gradeUsulan->kode_grade})."
            );

            return $pg->fresh(['pegawai', 'unitKerja', 'hasilPerhitungan', 'gradeLama', 'gradeUsulan', 'gradeBaru']);
        });
    }

    public function verifikasiKepegawaian(PengaduanGrade $pg, Akun $akun, array $data): PengaduanGrade
    {
        $jabatanBaru = ! empty($data['jabatan_baru_id'])
            ? Jabatan::with('grade')->findOrFail($data['jabatan_baru_id'])
            : null;
        $gradeBaru = $jabatanBaru?->grade
            ?? Grade::findOrFail($data['grade_baru_id']);
        $statusLama = $pg->status;

        $pg->update([
            'grade_baru_id' => $gradeBaru->id,
            'grade_baru_kode' => $gradeBaru->kode_grade,
            'jabatan_baru_id' => $jabatanBaru?->id ?? $pg->jabatan_usulan_id,
            'nilai_jabatan_baru' => (float) $gradeBaru->nilai,
            'jabatan_baru_nama' => $jabatanBaru?->nama_jabatan ?? $data['jabatan_baru_nama'] ?? $pg->jabatan_lama_nama,
            'catatan_kepegawaian' => $data['catatan'] ?? null,
            'diverifikasi_kepegawaian_oleh' => $akun->id,
            'diverifikasi_kepegawaian_at' => now(),
            'status' => 'menunggu_bendahara',
        ]);

        $this->catatAudit(
            $akun,
            'pengaduan_grade_verifikasi_kepegawaian',
            $pg,
            ['status' => $statusLama],
            ['status' => 'menunggu_bendahara', 'grade_baru' => $gradeBaru->kode_grade]
        );

        $this->kirimNotifikasiPeranUnit(
            (int) $pg->unit_id,
            'bendahara',
            'Pengaduan Grade Diteruskan ke Bendahara',
            "Pengaduan {$pg->nomor_pengaduan} ({$pg->pegawai?->nama}) telah diverifikasi Kepegawaian dengan grade baru {$gradeBaru->kode_grade}. Silakan hitung ulang di halaman Pengaduan Grade."
        );

        return $pg->fresh(['pegawai', 'unitKerja', 'hasilPerhitungan', 'gradeLama', 'gradeUsulan', 'gradeBaru']);
    }

    public function tolakKepegawaian(PengaduanGrade $pg, Akun $akun, string $catatan): PengaduanGrade
    {
        $statusLama = $pg->status;

        $pg->update([
            'catatan_kepegawaian' => $catatan,
            'diverifikasi_kepegawaian_oleh' => $akun->id,
            'diverifikasi_kepegawaian_at' => now(),
            'status' => 'ditolak_kepegawaian',
        ]);

        $this->catatAudit(
            $akun,
            'pengaduan_grade_ditolak_kepegawaian',
            $pg,
            ['status' => $statusLama],
            ['status' => 'ditolak_kepegawaian', 'catatan' => $catatan],
            $catatan
        );

        NotifikasiService::kirimKePegawai(
            $pg->NIP,
            'Pengaduan Grade Ditolak Kepegawaian',
            "Pengaduan {$pg->nomor_pengaduan} ditolak oleh Kepegawaian Unit. Alasan: {$catatan}"
        );

        return $pg->fresh(['pegawai', 'unitKerja', 'hasilPerhitungan', 'gradeLama', 'gradeUsulan', 'gradeBaru']);
    }

    public function hitungSimulasi(PengaduanGrade $pg, ?int $gradeId = null): array
    {
        $pegawai = $pg->pegawai()->with(['jabatan.grade', 'riwayatStatusKepegawaian'])->first();
        $hasil = $pg->hasilPerhitungan()->with(['presensiBulanan', 'hukumanDisiplin'])->first();

        $grade = $gradeId
            ? Grade::findOrFail($gradeId)
            : ($pg->gradeBaru ?: $pg->gradeUsulan ?: Grade::findOrFail($pg->grade_baru_id ?? $pg->grade_usulan_id));

        $kalkulator = KalkulatorP1::dariDatabase();
        $namaJabatan = $pg->jabatan_baru_nama ?: $pg->jabatan_lama_nama ?: ($pegawai?->jabatan?->nama_jabatan ?? 'Jabatan Pegawai');
        $nilaiJabatanInfo = $kalkulator->nilaiJabatan($namaJabatan, $grade->kode_grade, (float) $grade->nilai);

        $presensi = $hasil?->presensiBulanan
            ?? PresensiBulanan::where('NIP', $pg->NIP)
                ->whereHas('presensiReport', fn ($q) => $q->where('periode', $pg->periode))
                ->latest('id')
                ->first();

        $potHukdis = (float) (ParameterRemunerasi::where('kode', 'POTONGAN_HUKDIS_BERAT')->value('nilai') ?? 25);
        $hukdis = $hasil?->hukumanDisiplin
            ?? HukumanDisiplin::terberatUntukPeriode($pg->NIP, $pg->periode);

        $hukdisInput = null;
        if ($hukdis && ! $hukdis->isPerubahanJabatan()) {
            $persenHukdis = (float) ($hasil?->persen_hukdis ?? $hukdis->persenPotongan($potHukdis));
            if ($persenHukdis > 0) {
                $hukdisInput = [
                    'persen' => $persenHukdis,
                    'jenis' => $hukdis->jenis ?? 'Hukuman Disiplin',
                    'nomor_sk' => $hukdis->nomor_sk ?? null,
                    'perubahan_jabatan' => false,
                ];
            }
        }

        $statusPegawai = $pegawai
            ? StatusKepegawaianService::statusUntukPeriode($pegawai, $pg->periode)
            : 'PNS';

        $calc = $kalkulator->hitung([
            'nilai_jabatan' => $nilaiJabatanInfo['nilai_jabatan'],
            'grade_kode' => $nilaiJabatanInfo['grade_kode'],
            'is_kasubbag' => $nilaiJabatanInfo['is_kasubbag'],
            'status' => $statusPegawai,
            'tugas_belajar' => $pegawai?->status_tugas_belajar === 'tugas_belajar',
            'skp' => $pegawai?->status_skp ?? 100,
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
            'hukdis' => $hukdisInput,
        ]);

        $brutoLama = (float) $pg->p1_bruto_lama;
        $brutoBaru = (float) $calc['p1_bruto'];
        $selisih = $brutoBaru - $brutoLama;
        $jenisSelisih = $selisih > 0 ? 'kurang_bayar' : ($selisih < 0 ? 'lebih_bayar' : 'nihil');

        return [
            'grade_baru_id' => $grade->id,
            'grade_baru_kode' => $grade->kode_grade,
            'nilai_jabatan_baru' => (float) $calc['nilai_jabatan'],
            'p1_gross_baru' => (float) $calc['p1_gross'],
            'potongan_baru' => (float) $calc['total_pengurangan_rp'],
            'p1_bruto_baru' => $brutoBaru,
            'p1_gross_lama' => (float) $pg->p1_gross_lama,
            'potongan_lama' => (float) $pg->potongan_lama,
            'p1_bruto_lama' => $brutoLama,
            'selisih_p1' => $selisih,
            'jenis_selisih' => $jenisSelisih,
            'rincian' => $calc['rincian'],
            'kalkulasi' => $calc,
        ];
    }

    public function simpanDanTeruskanBendahara(PengaduanGrade $pg, Akun $akun, array $data): PengaduanGrade
    {
        $simulasi = $this->hitungSimulasi($pg, $pg->grade_baru_id);
        $statusLama = $pg->status;

        $pg->update([
            'nilai_jabatan_baru' => $simulasi['nilai_jabatan_baru'],
            'p1_gross_baru' => $simulasi['p1_gross_baru'],
            'potongan_baru' => $simulasi['potongan_baru'],
            'p1_bruto_baru' => $simulasi['p1_bruto_baru'],
            'selisih_p1' => $simulasi['selisih_p1'],
            'jenis_selisih' => $simulasi['jenis_selisih'],
            'rincian_perhitungan_baru' => $simulasi['rincian'],
            'catatan_bendahara' => $data['catatan'] ?? null,
            'dihitung_bendahara_oleh' => $akun->id,
            'dihitung_bendahara_at' => now(),
            'status' => 'menunggu_verifikator',
        ]);

        $this->catatAudit(
            $akun,
            'pengaduan_grade_hitung_bendahara',
            $pg,
            ['status' => $statusLama],
            [
                'status' => 'menunggu_verifikator',
                'p1_bruto_baru' => $simulasi['p1_bruto_baru'],
                'selisih_p1' => $simulasi['selisih_p1'],
            ]
        );

        $this->kirimNotifikasiPeranGlobal(
            'verifikator',
            'Verifikasi Slip Perbaikan Pengaduan Grade',
            "Bendahara telah menghitung ulang pengaduan {$pg->nomor_pengaduan} ({$pg->pegawai?->nama}) dengan selisih Rp ".number_format(abs($simulasi['selisih_p1']), 0, ',', '.').'. Silakan lakukan verifikasi.'
        );

        return $pg->fresh(['pegawai', 'unitKerja', 'hasilPerhitungan', 'gradeLama', 'gradeUsulan', 'gradeBaru']);
    }

    public function verifikasiAkhir(PengaduanGrade $pg, Akun $akun, ?string $catatan = null): PengaduanGrade
    {
        $statusLama = $pg->status;
        $nomorSlipPerbaikan = $pg->nomor_slip_perbaikan ?: sprintf(
            'SLP-PRB-%s-%04d',
            str_replace('-', '', $pg->periode),
            $pg->id
        );

        $pg->update([
            'catatan_verifikator' => $catatan,
            'diverifikasi_verifikator_oleh' => $akun->id,
            'diverifikasi_verifikator_at' => now(),
            'nomor_slip_perbaikan' => $nomorSlipPerbaikan,
            'slip_perbaikan_terbit_at' => now(),
            'status' => 'terverifikasi',
        ]);

        if ($pg->pegawai) {
            $pegawai = $pg->pegawai;
            $target = $pg->target_grade ?: ($pg->jenis_perubahan === 'pengangkatan_pengelola' ? 'pengelola' : 'fungsional');
            $pegawaiUpdate = array_filter([
                'tmt' => $pg->tanggal_berlaku?->format('Y-m-d'),
            ], fn ($v) => $v !== null);

            if ($pg->jabatan_baru_id) {
                if ($target === 'pengelola') {
                    $pegawaiUpdate['jabatan_struktural_id'] = $pg->jabatan_baru_id;
                    PegawaiJabatanPengelola::updateOrCreate(
                        [
                            'NIP' => $pegawai->NIP,
                            'jabatan_id' => $pg->jabatan_baru_id,
                        ],
                        [
                            'nomor_sk' => $pg->nomor_sk,
                            'tmt_mulai' => $pg->tanggal_berlaku?->format('Y-m-d'),
                            'tmt_selesai' => null,
                        ]
                    );
                } else {
                    $pegawaiUpdate['jabatan_fungsional_id'] = $pg->jabatan_baru_id;
                }
            }

            $fungNilai = (float) ($pegawai->jabatanFungsional?->grade?->nilai ?? 0);
            $pengNilai = (float) ($pegawai->jabatanStruktural?->grade?->nilai ?? 0);
            $baruNilai = (float) ($pg->nilai_jabatan_baru ?? 0);

            if ($target === 'pengelola') {
                if ($baruNilai >= $fungNilai) {
                    $pegawaiUpdate['grade_id'] = $pg->grade_baru_id;
                    if ($pg->jabatan_baru_id) {
                        $pegawaiUpdate['jabatan_id'] = $pg->jabatan_baru_id;
                    }
                }
            } else {
                if ($baruNilai >= $pengNilai) {
                    $pegawaiUpdate['grade_id'] = $pg->grade_baru_id;
                    if ($pg->jabatan_baru_id) {
                        $pegawaiUpdate['jabatan_id'] = $pg->jabatan_baru_id;
                    }
                }
            }

            if ($pegawaiUpdate !== []) {
                $pegawai->update($pegawaiUpdate);
            }
        }

        $this->catatAudit(
            $akun,
            'pengaduan_grade_terverifikasi',
            $pg,
            ['status' => $statusLama],
            ['status' => 'terverifikasi', 'nomor_slip_perbaikan' => $nomorSlipPerbaikan]
        );

        NotifikasiService::kirimKePegawai(
            $pg->NIP,
            'Slip Perbaikan P1 Terbit',
            "Pengaduan grade {$pg->nomor_pengaduan} telah terverifikasi. Slip Perbaikan {$nomorSlipPerbaikan} telah diterbitkan."
        );

        $this->kirimNotifikasiPeranUnit(
            (int) $pg->unit_id,
            'bendahara',
            'Slip Perbaikan P1 Terverifikasi',
            "Pengaduan grade {$pg->nomor_pengaduan} ({$pg->pegawai?->nama}) telah disetujui Verifikator dengan Slip Perbaikan {$nomorSlipPerbaikan}."
        );

        return $pg->fresh(['pegawai', 'unitKerja', 'hasilPerhitungan', 'gradeLama', 'gradeUsulan', 'gradeBaru']);
    }

    public function kembalikanKeBendahara(PengaduanGrade $pg, Akun $akun, string $catatan): PengaduanGrade
    {
        $statusLama = $pg->status;

        $pg->update([
            'catatan_verifikator' => $catatan,
            'diverifikasi_verifikator_oleh' => $akun->id,
            'diverifikasi_verifikator_at' => now(),
            'status' => 'dikembalikan_verifikator',
        ]);

        $this->catatAudit(
            $akun,
            'pengaduan_grade_dikembalikan_verifikator',
            $pg,
            ['status' => $statusLama],
            ['status' => 'dikembalikan_verifikator', 'catatan' => $catatan],
            $catatan
        );

        $this->kirimNotifikasiPeranUnit(
            (int) $pg->unit_id,
            'bendahara',
            'Pengaduan Grade Dikembalikan Verifikator',
            "Pengaduan grade {$pg->nomor_pengaduan} ({$pg->pegawai?->nama}) dikembalikan oleh Verifikator. Catatan: {$catatan}"
        );

        return $pg->fresh(['pegawai', 'unitKerja', 'hasilPerhitungan', 'gradeLama', 'gradeUsulan', 'gradeBaru']);
    }

    public function formatItem(PengaduanGrade $pg): array
    {
        return [
            'id' => $pg->id,
            'nomor_pengaduan' => $pg->nomor_pengaduan,
            'NIP' => $pg->NIP,
            'nama_pegawai' => $pg->pegawai?->nama ?? '-',
            'jenis_pegawai' => $pg->pegawai ? $this->jenisPegawai($pg->pegawai) : 'Dosen',
            'unit_id' => $pg->unit_id,
            'unit_nama' => $pg->unitKerja?->nama ?? $pg->unitKerja?->nama_unit ?? '-',
            'hasil_perhitungan_id' => $pg->hasil_perhitungan_id,
            'periode' => $pg->periode,
            'periode_label' => $this->formatPeriode($pg->periode),
            'jenis_perubahan' => $pg->jenis_perubahan ?? 'koreksi_grade',
            'target_grade' => $pg->target_grade ?? 'fungsional',
            'nomor_slip_awal' => $pg->hasil_perhitungan_id
                ? sprintf('SLP-%s-%06d', str_replace('-', '', $pg->periode), $pg->hasil_perhitungan_id)
                : null,
            'grade_lama_id' => $pg->grade_lama_id,
            'grade_lama_kode' => $pg->grade_lama_kode,
            'nilai_jabatan_lama' => (float) $pg->nilai_jabatan_lama,
            'jabatan_lama_nama' => $pg->jabatan_lama_nama,
            'p1_gross_lama' => (float) $pg->p1_gross_lama,
            'potongan_lama' => (float) $pg->potongan_lama,
            'p1_bruto_lama' => (float) $pg->p1_bruto_lama,
            'grade_usulan_id' => $pg->grade_usulan_id,
            'grade_usulan_kode' => $pg->grade_usulan_kode,
            'jabatan_usulan_id' => $pg->jabatan_usulan_id,
            'jabatan_usulan_nama' => $pg->jabatanUsulan?->nama_jabatan,
            'uraian' => $pg->uraian,
            'nomor_sk' => $pg->nomor_sk,
            'tanggal_berlaku' => $pg->tanggal_berlaku?->format('Y-m-d'),
            'nomor_pak' => $pg->nomor_pak,
            'lampiran_nama' => $pg->lampiran_nama,
            'ada_lampiran' => (bool) ($pg->lampiran_path && Storage::disk('public')->exists($pg->lampiran_path)),
            'status' => $pg->status,
            'status_label' => self::STATUS_LABEL[$pg->status] ?? $pg->status,
            'grade_baru_id' => $pg->grade_baru_id,
            'grade_baru_kode' => $pg->grade_baru_kode,
            'jabatan_baru_id' => $pg->jabatan_baru_id,
            'nilai_jabatan_baru' => $pg->nilai_jabatan_baru !== null ? (float) $pg->nilai_jabatan_baru : null,
            'jabatan_baru_nama' => $pg->jabatan_baru_nama,
            'catatan_kepegawaian' => $pg->catatan_kepegawaian,
            'diverifikasi_kepegawaian_oleh_nama' => $pg->verifikatorKepegawaian?->pegawai?->nama ?? $pg->verifikatorKepegawaian?->username,
            'diverifikasi_kepegawaian_at' => $pg->diverifikasi_kepegawaian_at?->toIso8601String(),
            'p1_gross_baru' => $pg->p1_gross_baru !== null ? (float) $pg->p1_gross_baru : null,
            'potongan_baru' => $pg->potongan_baru !== null ? (float) $pg->potongan_baru : null,
            'p1_bruto_baru' => $pg->p1_bruto_baru !== null ? (float) $pg->p1_bruto_baru : null,
            'selisih_p1' => $pg->selisih_p1 !== null ? (float) $pg->selisih_p1 : null,
            'jenis_selisih' => $pg->jenis_selisih,
            'rincian_perhitungan_baru' => $pg->rincian_perhitungan_baru,
            'catatan_bendahara' => $pg->catatan_bendahara,
            'dihitung_bendahara_oleh_nama' => $pg->penghitungBendahara?->pegawai?->nama ?? $pg->penghitungBendahara?->username,
            'dihitung_bendahara_at' => $pg->dihitung_bendahara_at?->toIso8601String(),
            'catatan_verifikator' => $pg->catatan_verifikator,
            'diverifikasi_verifikator_oleh_nama' => $pg->pemeriksaVerifikator?->pegawai?->nama ?? $pg->pemeriksaVerifikator?->username,
            'verifikator_nip' => $pg->pemeriksaVerifikator?->NIP,
            'diverifikasi_verifikator_at' => $pg->diverifikasi_verifikator_at?->toIso8601String(),
            'nomor_slip_perbaikan' => $pg->nomor_slip_perbaikan,
            'slip_perbaikan_terbit_at' => $pg->slip_perbaikan_terbit_at?->toIso8601String(),
            'created_at' => $pg->created_at?->toIso8601String(),
        ];
    }

    private function catatAudit(
        Akun $akun,
        string $aksi,
        PengaduanGrade $pg,
        ?array $sebelum = null,
        ?array $sesudah = null,
        ?string $alasan = null
    ): void {
        AuditLog::create([
            'NIP' => $akun->NIP ?? $pg->NIP,
            'unit_id' => $pg->unit_id,
            'aksi' => $aksi,
            'objek_type' => 'PengaduanGrade',
            'objek_id' => $pg->id,
            'nilai_sebelum' => $sebelum,
            'nilai_sesudah' => $sesudah,
            'alasan' => $alasan,
            'dicatat_at' => now(),
        ]);
    }

    private function formatPeriode(string $periode): string
    {
        if (preg_match('/^\d{4}-\d{2}$/', $periode)) {
            return ucfirst(Carbon::createFromFormat('Y-m-d', $periode.'-01')->locale('id')->translatedFormat('F Y'));
        }

        return $periode;
    }

    private function kirimNotifikasiPeranUnit(int $unitId, string $peran, string $judul, string $pesan): void
    {
        $akunIds = RoleUnit::where('unit_id', $unitId)
            ->where('peran', $peran)
            ->where('aktif', true)
            ->pluck('role_id')
            ->unique()
            ->values();

        foreach ($akunIds as $id) {
            NotifikasiService::kirimKeAkun((int) $id, $judul, $pesan, $peran);
        }
    }

    private function kirimNotifikasiPeranGlobal(string $peran, string $judul, string $pesan): void
    {
        $akunIds = Akun::where('peran', $peran)->where('aktif', true)->pluck('id');
        foreach ($akunIds as $id) {
            NotifikasiService::kirimKeAkun((int) $id, $judul, $pesan, $peran);
        }
    }
}
