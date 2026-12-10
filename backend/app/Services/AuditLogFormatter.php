<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\Grade;
use App\Models\Jabatan;
use App\Models\Pegawai;
use App\Models\PengajuanP1;
use App\Models\PresensiReport;
use App\Models\UnitKerja;
use App\Models\UsulanJabatan;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;

/**
 * Menyusun detail jejak audit dari data asli (nilai_sebelum/nilai_sesudah, peran pelaku sebenarnya,
 * nama objek) untuk ditampilkan di Verifikator maupun UPT Remunerasi.
 */
class AuditLogFormatter
{
    /**
     * Peran pelaku per aksi, sesuai controller (role-gated) yang menulis log tersebut.
     * Pencocokan bersifat case-sensitive karena PJ Unit dan Verifikator memakai
     * teks aksi yang hanya berbeda kapitalisasi.
     *
     * @var array<string, string>
     */
    private const PERAN_PER_AKSI = [
        // Bendahara
        'Ajukan Pengajuan P1' => 'bendahara',
        // Verifikator
        'Verifikasi Pengajuan P1 (Bruto)' => 'verifikator',
        'Mengembalikan pengajuan' => 'verifikator',
        'Menyetujui usulan jabatan' => 'verifikator',
        'Mengembalikan usulan jabatan' => 'verifikator',
        // Penanggung Jawab Unit
        'Menyetujui Usulan Jabatan' => 'penanggung_jawab',
        'Menolak Usulan Jabatan' => 'penanggung_jawab',
        'Menyetujui Usulan Mutasi (Teruskan ke Unit Tujuan)' => 'penanggung_jawab',
        'Menyetujui Rekap Absensi' => 'penanggung_jawab',
        'Menolak Rekap Absensi' => 'penanggung_jawab',
        // Bidang Kepegawaian
        'Ajukan Perubahan Jabatan/Grade' => 'kepegawaian',
        'Ajukan Ulang Usulan Jabatan' => 'kepegawaian',
        'Impor Presensi & Cuti/Izin' => 'kepegawaian',
        'Ajukan Approval Rekap Presensi ke PJ Unit' => 'kepegawaian',
        'Batalkan Pengajuan Rekap Presensi' => 'kepegawaian',
        'Koreksi Presensi Pegawai' => 'kepegawaian',
        'Koreksi Baris Presensi Gagal' => 'kepegawaian',
        'Koreksi Absensi Harian' => 'kepegawaian',
        'Koreksi Absensi Harian (Tindak Lanjut Pengaduan)' => 'kepegawaian',
        'Catat Hukuman Disiplin' => 'kepegawaian',
        'Ubah Hukuman Disiplin' => 'kepegawaian',
        'Batalkan Hukuman Disiplin' => 'kepegawaian',
        'Tinjau Jabatan Pasca Hukuman Disiplin' => 'kepegawaian',
        'Setujui Hukuman Disiplin' => 'penanggung_jawab',
        'Tolak Hukuman Disiplin' => 'penanggung_jawab',
        'Tambah Data Pegawai' => 'kepegawaian',
        'Ubah Data Pegawai' => 'kepegawaian',
        'Aktifkan Pegawai' => 'kepegawaian',
        'Nonaktifkan Pegawai' => 'kepegawaian',
        'Ubah Status Tugas Belajar' => 'kepegawaian',
        'Selesaikan Pengaduan Absensi Pegawai' => 'kepegawaian',
        // Pegawai
        'Mengajukan Pengaduan Pegawai' => 'pegawai',
        // UPT Remunerasi
        'Pengesahan P1, Penerbitan Slip & Amprah Otomatis' => 'upt_remunerasi',
        'Penerbitan Slip P1' => 'upt_remunerasi',
        'Penyusunan Amprah Universitas' => 'upt_remunerasi',
        'Penetapan Jabatan/Grade' => 'upt_remunerasi',
        'Generate Laporan Rekapitulasi' => 'upt_remunerasi',
        'Perubahan Nilai Grade' => 'upt_remunerasi',
        'Perubahan Status Grade' => 'upt_remunerasi',
        'Update Pengaturan Dokumen' => 'upt_remunerasi',
        'Perubahan Parameter Remunerasi' => 'upt_remunerasi',
        'Update Parameter Batch' => 'upt_remunerasi',
        'Update Periode Aktif' => 'upt_remunerasi',
        'Update Batas Pengajuan' => 'upt_remunerasi',
        'Ubah Mode Sistem' => 'upt_remunerasi',
        'Toggle Fitur' => 'upt_remunerasi',
        'Kunci Periode P1' => 'upt_remunerasi',
        'Buka Kunci Periode P1' => 'upt_remunerasi',
        'Pembuatan Akun Pengguna' => 'upt_remunerasi',
        'Penugasan Pejabat Unit' => 'upt_remunerasi',
        'Penugasan Peran Universitas' => 'upt_remunerasi',
        'Pencabutan Peran Universitas' => 'upt_remunerasi',
        'Perubahan Hak Akses / Multi-Role Akun' => 'upt_remunerasi',
        // Dicatat otomatis oleh sistem (kolom NIP berisi pegawai yang terdampak, bukan pelaku)
        'Penetapan Otomatis Usulan Jabatan' => 'sistem',
        'Update Master Data Pegawai' => 'sistem',
    ];

    /** @var array<string, string> */
    private const LABEL_PERAN = [
        'verifikator' => 'Verifikator',
        'penanggung_jawab' => 'Penanggung Jawab Unit',
        'kepegawaian' => 'Bidang Kepegawaian',
        'bendahara' => 'Bendahara Unit',
        'upt_remunerasi' => 'UPT Remunerasi',
        'pegawai' => 'Pegawai',
        'sistem' => 'Sistem (Otomatis)',
    ];

    /** @var array<string, string> */
    private const LABEL_STATUS = [
        'draft' => 'Draf',
        'diajukan' => 'Diajukan',
        'menunggu_pj' => 'Menunggu PJ Unit',
        'menunggu_kepegawaian_tujuan' => 'Menunggu Kepegawaian Unit Tujuan',
        'menunggu_verifikator' => 'Menunggu Verifikator',
        'menunggu_approval' => 'Menunggu Persetujuan PJ Unit',
        'diverifikasi' => 'Diverifikasi',
        'disetujui' => 'Disetujui',
        'dikembalikan' => 'Dikembalikan',
        'ditolak' => 'Ditolak',
        'ditetapkan' => 'Ditetapkan',
        'netto_ditetapkan' => 'Disahkan (Bruto)',
        'disahkan' => 'Disahkan',
        'selesai' => 'Selesai',
    ];

    /** @var array<string, string> */
    private const LABEL_FIELD = [
        'NIP' => 'NIP',
        'nip' => 'NIP',
        'nama' => 'Nama',
        'status' => 'Status',
        'status_approval' => 'Status Persetujuan',
        'unit_id' => 'Unit Kerja',
        'unit_baru_id' => 'Unit Tujuan',
        'unit_lama_id' => 'Unit Asal',
        'effective_unit_id' => 'Unit Pembebanan P1',
        'jabatan_id' => 'Jabatan',
        'jabatan_lama_id' => 'Jabatan Lama',
        'jabatan_baru_id' => 'Jabatan Baru',
        'grade_id' => 'Grade',
        'grade' => 'Grade',
        'grade_baru' => 'Grade Baru',
        'jabatan' => 'Jabatan',
        'jabatan_baru' => 'Jabatan Baru',
        'minggu_mutasi' => 'Minggu Mutasi',
        'tanggal_berlaku' => 'Tanggal Berlaku',
        'pengajuan_ke' => 'Pengajuan Ke',
        'nomor' => 'Nomor',
        'nomor_sk' => 'Nomor SK',
        'kelompok' => 'Kelompok',
        'bruto' => 'Jumlah Bruto',
        'total_bruto' => 'Total Bruto',
        'penerima' => 'Penerima',
        'tujuan' => 'Diteruskan Ke',
        'periode' => 'Periode',
        'jumlah_pegawai' => 'Jumlah Pegawai',
        'jumlah_valid' => 'Baris Valid',
        'jumlah_gagal' => 'Baris Gagal',
        'nama_file' => 'Nama Berkas',
        'jenis_pegawai' => 'Jenis Pegawai',
        'slip_terbit' => 'Slip Terbit',
        'aktif' => 'Aktif',
        'alasan_nonaktif' => 'Alasan Nonaktif',
        'status_tugas_belajar' => 'Status Tugas Belajar',
        'peran' => 'Peran',
        'peran_dicabut' => 'Peran Dicabut',
        'kode' => 'Kode',
        'nilai' => 'Nilai',
        'tmt' => 'TMT',
        'pangkat_golongan' => 'Pangkat/Golongan',
        'status_kepegawaian' => 'Status Kepegawaian',
        'jenis' => 'Jenis Pegawai',
        'email' => 'Email',
        'tanggal' => 'Tanggal',
        'tanggal_absensi' => 'Tanggal Absensi',
        'status_harian' => 'Status Harian',
        'status_tercatat' => 'Status Tercatat',
        'status_diajukan' => 'Status Diajukan',
        'hadir' => 'Hadir',
        'tidak_hadir' => 'Tidak Hadir (Alpa)',
        'cuti_izin' => 'Cuti/Izin',
        'tugas_kedinasan' => 'Tugas Dinas',
        'tl' => 'Terlambat (TL)',
        'psw' => 'Pulang Cepat (PSW)',
        'hari_kerja' => 'Hari Kerja',
        'dikoreksi' => 'Dikoreksi',
    ];

    private const KEY_UNIT = ['unit_id', 'unit_baru_id', 'unit_lama_id', 'effective_unit_id'];

    private const KEY_JABATAN = ['jabatan_id', 'jabatan_lama_id', 'jabatan_baru_id'];

    private const KEY_GRADE = ['grade_id', 'grade_lama_id', 'grade_baru_id'];

    private const KEY_RUPIAH = ['bruto', 'total_bruto', 'total_remunerasi', 'total_pengurangan', 'nominal'];

    /**
     * @param  Collection<int, AuditLog>  $logs
     * @return Collection<int, array<string, mixed>>
     */
    public function format(Collection $logs): Collection
    {
        $logs->loadMissing(['pegawai.unitKerja', 'pegawai.akun', 'unitKerja']);
        $referensi = $this->muatReferensi($logs);

        return $logs->map(fn (AuditLog $log) => $this->formatLog($log, $referensi))->values();
    }

    /**
     * @param  array{unit: Collection<int, string>, jabatan: Collection<int, string>, grade: Collection<int, string>, pengajuan: Collection<int, string>, usulan: Collection<int, UsulanJabatan>, presensi: Collection<int, PresensiReport>, pegawai: Collection<string, string>}  $ref
     * @return array<string, mixed>
     */
    private function formatLog(AuditLog $log, array $ref): array
    {
        $tgl = Carbon::parse($log->dicatat_at ?? $log->created_at ?? now());
        $sebelum = $this->normalisasiNilai($log->nilai_sebelum);
        $sesudah = $this->normalisasiNilai($log->nilai_sesudah);

        $peranKode = $this->tentukanPeran($log);
        $otomatis = $peranKode === 'sistem';
        $pelaku = $otomatis ? 'Sistem SIREMUN' : ($log->pegawai?->nama ?? $log->NIP ?? 'Sistem SIREMUN');

        $perubahan = $this->susunPerubahan($sebelum, $sesudah, $ref);
        $berubah = array_values(array_filter($perubahan, fn (array $p) => $p['berubah']));
        $ringkas = $berubah[0] ?? ($perubahan[0] ?? null);

        $unitNama = $log->unitKerja?->nama ?? ($log->pegawai?->unitKerja?->nama ?? 'Universitas / Lintas Unit');
        $olehUpt = $peranKode === 'upt_remunerasi';

        return [
            'id' => (string) $log->id,
            'tanggal' => $tgl->format('Y-m-d'),
            'waktu' => $tgl->translatedFormat('d F Y, H.i'),
            'unit_id' => $log->unit_id,
            'unit' => $unitNama,
            'pelaku' => $pelaku,
            'nip_pelaku' => $otomatis ? null : $log->NIP,
            'peran' => self::LABEL_PERAN[$peranKode] ?? Str::headline($peranKode),
            'peran_kode' => $peranKode,
            'aksi' => $log->aksi,
            'judul' => $log->aksi,
            'objek' => $this->labelObjek($log, $sebelum, $sesudah, $ref),
            'objek_type' => $log->objek_type,
            'objek_id' => $log->objek_id,
            'perlu_persetujuan_upt' => $olehUpt,
            'status_persetujuan_upt' => $olehUpt ? 'Wewenang UPT' : 'Akses Standar',
            'sebelum' => $ringkas ? ['judul' => $ringkas['label'].': '.$ringkas['sebelum'], 'ket' => count($perubahan).' data tercatat'] : null,
            'sesudah' => $ringkas ? ['judul' => $ringkas['label'].': '.$ringkas['sesudah'], 'ket' => count($berubah).' data berubah'] : null,
            'perubahan' => $perubahan,
            'alasan' => $log->alasan ?: '-',
        ];
    }

    /**
     * Peran pelaku diambil dari jenis aksi (setiap aksi hanya bisa dilakukan satu peran);
     * bila aksi belum terpetakan, pakai peran utama akun pelaku.
     */
    private function tentukanPeran(AuditLog $log): string
    {
        if (isset(self::PERAN_PER_AKSI[$log->aksi])) {
            return self::PERAN_PER_AKSI[$log->aksi];
        }
        if (str_starts_with($log->aksi, 'Unggah Dokumen')) {
            return 'kepegawaian';
        }
        if (! $log->NIP) {
            return 'sistem';
        }

        $peran = $log->pegawai?->akun?->peran;

        return $peran ? (is_object($peran) ? $peran->value : (string) $peran) : 'pegawai';
    }

    /**
     * @param  array<string, mixed>  $sebelum
     * @param  array<string, mixed>  $sesudah
     * @return list<array{field: string, label: string, sebelum: string, sesudah: string, berubah: bool}>
     */
    private function susunPerubahan(array $sebelum, array $sesudah, array $ref): array
    {
        // Pasangkan "grade" (sebelum) dengan "grade_baru" (sesudah) dalam satu baris
        foreach (array_keys($sesudah) as $key) {
            $dasar = Str::beforeLast($key, '_baru');
            if ($dasar !== $key && array_key_exists($dasar, $sebelum) && ! array_key_exists($dasar, $sesudah)) {
                $sesudah[$dasar] = $sesudah[$key];
                unset($sesudah[$key]);
            }
        }

        $keys = array_values(array_unique(array_merge(array_keys($sebelum), array_keys($sesudah))));

        return array_map(function (string $key) use ($sebelum, $sesudah, $ref) {
            $lama = array_key_exists($key, $sebelum) ? $this->formatNilai($key, $sebelum[$key], $ref) : '-';
            $baru = array_key_exists($key, $sesudah) ? $this->formatNilai($key, $sesudah[$key], $ref) : '-';

            return [
                'field' => $key,
                'label' => self::LABEL_FIELD[$key] ?? Str::headline($key),
                'sebelum' => $lama,
                'sesudah' => $baru,
                'berubah' => $lama !== $baru,
            ];
        }, $keys);
    }

    private function formatNilai(string $key, mixed $nilai, array $ref): string
    {
        if ($nilai === null || $nilai === '') {
            return '-';
        }
        if (is_bool($nilai)) {
            return $nilai ? 'Ya' : 'Tidak';
        }
        if (is_array($nilai)) {
            return array_is_list($nilai)
                ? implode(', ', array_map(fn ($v) => is_scalar($v) ? (string) $v : json_encode($v, JSON_UNESCAPED_UNICODE), $nilai))
                : collect($nilai)->map(fn ($v, $k) => Str::headline((string) $k).': '.(is_scalar($v) ? $v : json_encode($v, JSON_UNESCAPED_UNICODE)))->implode('; ');
        }
        if (in_array($key, self::KEY_UNIT, true)) {
            return $ref['unit'][(int) $nilai] ?? "Unit #{$nilai}";
        }
        if (in_array($key, self::KEY_JABATAN, true)) {
            return $ref['jabatan'][(int) $nilai] ?? "Jabatan #{$nilai}";
        }
        if (in_array($key, self::KEY_GRADE, true)) {
            return $ref['grade'][(int) $nilai] ?? "Grade #{$nilai}";
        }
        if (in_array($key, self::KEY_RUPIAH, true) && is_numeric($nilai)) {
            return 'Rp '.number_format((float) $nilai, 0, ',', '.');
        }
        if ($key === 'minggu_mutasi' && is_numeric($nilai)) {
            return "Minggu ke-{$nilai}";
        }
        if (in_array($key, ['status', 'status_approval', 'peran', 'peran_dicabut', 'tujuan', 'penerima'], true) && is_string($nilai)) {
            return self::LABEL_STATUS[$nilai] ?? self::LABEL_PERAN[$nilai] ?? Str::headline($nilai);
        }
        if (in_array($key, ['aktif', 'slip_terbit'], true) && in_array($nilai, [0, 1, '0', '1'], true)) {
            return (int) $nilai === 1 ? 'Ya' : 'Tidak';
        }

        return (string) $nilai;
    }

    /**
     * @param  array<string, mixed>  $sebelum
     * @param  array<string, mixed>  $sesudah
     */
    private function labelObjek(AuditLog $log, array $sebelum, array $sesudah, array $ref): string
    {
        $id = $log->objek_id;

        return match ($log->objek_type) {
            'PengajuanP1' => $id && isset($ref['pengajuan'][(int) $id]) ? 'Pengajuan '.$ref['pengajuan'][(int) $id] : "Pengajuan P1 #{$id}",
            'UsulanJabatan' => $this->labelUsulan($id ? $ref['usulan'][(int) $id] ?? null : null, $id, $ref),
            'PresensiReport' => $this->labelPresensi($id ? $ref['presensi'][(int) $id] ?? null : null, $id, $sesudah),
            'Pegawai' => $this->labelPegawai($sesudah['NIP'] ?? $sesudah['nip'] ?? $sebelum['NIP'] ?? $sebelum['nip'] ?? $log->NIP, $ref),
            default => $id ? Str::headline((string) $log->objek_type)." #{$id}" : Str::headline((string) $log->objek_type),
        };
    }

    private function labelUsulan(?UsulanJabatan $usulan, mixed $id, array $ref): string
    {
        if (! $usulan) {
            return "Usulan Jabatan #{$id}";
        }
        $nomor = sprintf('JBG-%s-%04d', ($usulan->diajukan_at ?? $usulan->created_at ?? now())->format('Y-m'), $usulan->id);
        $nama = $ref['pegawai'][$usulan->NIP] ?? $usulan->NIP;

        return "Usulan {$nomor} ({$nama})";
    }

    /**
     * @param  array<string, mixed>  $sesudah
     */
    private function labelPresensi(?PresensiReport $report, mixed $id, array $sesudah): string
    {
        $periode = $report?->periode ?? ($sesudah['periode'] ?? null);
        $jenis = $report?->jenis_pegawai ?? ($sesudah['jenis_pegawai'] ?? null);

        return trim('Rekap Presensi '.($jenis ? "{$jenis} " : '').($periode ?? "#{$id}"));
    }

    private function labelPegawai(?string $nip, array $ref): string
    {
        if (! $nip) {
            return 'Data Pegawai';
        }

        return 'Pegawai '.($ref['pegawai'][$nip] ?? $nip)." ({$nip})";
    }

    /**
     * @return array<string, mixed>
     */
    private function normalisasiNilai(mixed $nilai): array
    {
        if (is_string($nilai)) {
            $nilai = json_decode($nilai, true);
        }

        return is_array($nilai) ? $nilai : [];
    }

    /**
     * Memuat nama unit/jabatan/grade/objek sekaligus agar tidak N+1.
     *
     * @param  Collection<int, AuditLog>  $logs
     * @return array{unit: Collection<int, string>, jabatan: Collection<int, string>, grade: Collection<int, string>, pengajuan: Collection<int, string>, usulan: Collection<int, UsulanJabatan>, presensi: Collection<int, PresensiReport>, pegawai: Collection<string, string>}
     */
    private function muatReferensi(Collection $logs): array
    {
        $ids = ['unit' => [], 'jabatan' => [], 'grade' => [], 'nip' => []];
        foreach ($logs as $log) {
            foreach ([$this->normalisasiNilai($log->nilai_sebelum), $this->normalisasiNilai($log->nilai_sesudah)] as $nilai) {
                foreach ($nilai as $key => $v) {
                    if (! is_scalar($v) || $v === '') {
                        continue;
                    }
                    match (true) {
                        in_array($key, self::KEY_UNIT, true) => $ids['unit'][] = (int) $v,
                        in_array($key, self::KEY_JABATAN, true) => $ids['jabatan'][] = (int) $v,
                        in_array($key, self::KEY_GRADE, true) => $ids['grade'][] = (int) $v,
                        in_array($key, ['NIP', 'nip'], true) => $ids['nip'][] = (string) $v,
                        default => null,
                    };
                }
            }
        }

        $objekIds = fn (string $type) => $logs->where('objek_type', $type)->pluck('objek_id')->filter()->map(fn ($v) => (int) $v)->unique()->values();

        $usulan = UsulanJabatan::whereIn('id', $objekIds('UsulanJabatan'))->get()->keyBy('id');
        $nips = array_unique(array_merge($ids['nip'], $usulan->pluck('NIP')->all()));

        return [
            'unit' => UnitKerja::whereIn('id', array_unique($ids['unit']))->pluck('nama', 'id'),
            'jabatan' => Jabatan::whereIn('id', array_unique($ids['jabatan']))->pluck('nama_jabatan', 'id'),
            'grade' => Grade::whereIn('id', array_unique($ids['grade']))->pluck('kode_grade', 'id'),
            'pengajuan' => PengajuanP1::whereIn('id', $objekIds('PengajuanP1'))->pluck('nomor_pengajuan', 'id'),
            'usulan' => $usulan,
            'presensi' => PresensiReport::whereIn('id', $objekIds('PresensiReport'))->get()->keyBy('id'),
            'pegawai' => Pegawai::whereIn('NIP', $nips)->pluck('nama', 'NIP'),
        ];
    }
}
