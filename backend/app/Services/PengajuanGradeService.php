<?php

namespace App\Services;

use App\Models\DokumenPendukung;
use App\Models\Jabatan;
use App\Models\Pegawai;
use App\Models\PegawaiJabatanPengelola;
use App\Models\UsulanJabatan;
use Carbon\Carbon;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Collection;

class PengajuanGradeService
{
    public const JENIS_FUNGSIONAL = 'kenaikan_jabatan_fungsional';

    public const JENIS_PENGANGKATAN = 'pengangkatan_pengelola';

    public const JENIS_BERAKHIR = 'berakhir_pengelola';

    public const LABEL_JENIS = [
        self::JENIS_FUNGSIONAL => 'Kenaikan Jabatan Fungsional',
        self::JENIS_PENGANGKATAN => 'Pengangkatan Jabatan Pengelola (Struktural/Tugas Tambahan)',
        self::JENIS_BERAKHIR => 'Berakhirnya Jabatan Pengelola (Struktural/Tugas Tambahan)',
    ];

    public const KATEGORI_FUNGSIONAL = [
        'Dosen' => ['dosen_fungsional', 'dokter'],
        'Tendik' => ['tendik_fungsional_pelaksana', 'dokter'],
    ];

    public const KATEGORI_PENGELOLA = [
        'Dosen' => ['pejabat_pengelola_dosen'],
        'Tendik' => ['pejabat_pengelola_tendik'],
    ];

    public const LABEL_STATUS = [
        'diajukan_pegawai' => 'Menunggu Kepegawaian Unit',
        'ditolak_kepegawaian' => 'Ditolak Kepegawaian Unit',
        'menunggu_pj' => 'Diteruskan Kepegawaian · Menunggu PJ Unit',
        'disetujui_pj' => 'Disetujui PJ Unit',
        'ditolak_pj' => 'Ditolak PJ Unit',
        'ditetapkan' => 'Disetujui PJ Unit & Ditetapkan',
        'dibatalkan' => 'Dibatalkan Pegawai',
    ];

    public function jenisPegawai(Pegawai $pegawai): string
    {
        return strtolower((string) $pegawai->jenis) === 'dosen' ? 'Dosen' : 'Tendik';
    }

    public function sumberResmi(Pegawai $pegawai): string
    {
        if ($this->jenisPegawai($pegawai) === 'Dosen') {
            return 'SISTER';
        }

        return in_array(StatusKepegawaianService::kode($pegawai->status_kepegawaian), ['PT', 'CPT'], true) ? 'SK Rektor' : 'SIASN';
    }

    public function aturanStatus(Pegawai $pegawai): array
    {
        $kode = StatusKepegawaianService::kode($pegawai->status_kepegawaian);
        $aturan = array_fill_keys(array_keys(self::LABEL_JENIS), null);

        if ($kode === 'PTT') {
            return array_fill_keys(array_keys(self::LABEL_JENIS),
                'Pegawai Tidak Tetap (PTT) bukan penerima P1, sehingga perubahan jabatan tidak diajukan melalui fitur ini.');
        }

        if (in_array($kode, ['CPNS', 'CPT'], true)) {
            $alasan = ($kode === 'CPNS' ? 'CPNS' : 'CPT-PTNBH').' belum dapat diangkat ke jabatan fungsional/pengelola. '
                .'Ajukan setelah status Anda ditetapkan menjadi '.($kode === 'CPNS' ? 'PNS' : 'Pegawai Tetap').' oleh Kepegawaian Unit.';
            $aturan[self::JENIS_FUNGSIONAL] = $alasan;
            $aturan[self::JENIS_PENGANGKATAN] = $alasan;
        }

        return $aturan;
    }

    public function jabatanSaatIni(Pegawai $pegawai): ?Jabatan
    {
        return $pegawai->jabatanP1Tertinggi();
    }

    public function opsiFungsional(Pegawai $pegawai): Collection
    {
        $jenis = $this->jenisPegawai($pegawai);
        $saatIni = JabatanP1Service::jabatanFungsional($pegawai);
        $nilaiSaatIni = (float) ($saatIni?->grade?->nilai ?? 0);

        $lebihTinggi = Jabatan::with('grade')
            ->whereIn('kategori', self::KATEGORI_FUNGSIONAL[$jenis])
            ->get()
            ->filter(fn (Jabatan $j) => (float) ($j->grade?->nilai ?? 0) > $nilaiSaatIni);

        if ($jenis === 'Dosen') {
            $jenjangBerikut = $lebihTinggi->where('kategori', 'dosen_fungsional')
                ->min(fn (Jabatan $j) => (float) ($j->grade?->nilai ?? 0));
            $lebihTinggi = $lebihTinggi->filter(fn (Jabatan $j) => $j->kategori !== 'dosen_fungsional'
                || (float) ($j->grade?->nilai ?? 0) === (float) $jenjangBerikut);
        }

        return $this->urutkan($lebihTinggi);
    }

    public function opsiPengelola(Pegawai $pegawai): Collection
    {
        $dijabat = JabatanP1Service::pengelolaAktif($pegawai)->pluck('jabatan_id')->all();

        return $this->urutkan(Jabatan::with('grade')
            ->whereIn('kategori', self::KATEGORI_PENGELOLA[$this->jenisPegawai($pegawai)])
            ->whereNotIn('id', $dijabat)
            ->get());
    }

    public function jabatanSetelahBerakhir(Pegawai $pegawai, PegawaiJabatanPengelola $berakhir): ?Jabatan
    {
        return collect([JabatanP1Service::jabatanFungsional($pegawai)])
            ->merge(JabatanP1Service::pengelolaAktif($pegawai)
                ->reject(fn (PegawaiJabatanPengelola $r) => $r->id === $berakhir->id)
                ->map(fn (PegawaiJabatanPengelola $r) => $r->jabatan))
            ->filter()
            ->sortByDesc(fn (Jabatan $j) => (float) ($j->grade?->nilai ?? 0))
            ->first();
    }

    public function keteranganBerlaku(string $jenis, ?Carbon $tanggal): ?string
    {
        if ($tanggal === null) {
            return null;
        }

        if ($jenis === self::JENIS_BERAKHIR) {
            return 'Tidak dihitung lagi mulai P1 '.JabatanP1Service::bulanBerlakuSelesai($tanggal)->translatedFormat('F Y');
        }

        return 'Dihitung mulai P1 '.JabatanP1Service::bulanBerlakuMulai($tanggal)->translatedFormat('F Y');
    }

    private function urutkan(Collection $jabatan): Collection
    {
        return $jabatan->sortBy(fn (Jabatan $j) => [(float) ($j->grade?->nilai ?? 0), $j->nama_jabatan])->values();
    }

    public function simpanDokumen(UploadedFile $file, ?int $akunId, string $jenis): DokumenPendukung
    {
        return DokumenPendukung::create([
            'akun_id' => $akunId,
            'nama_file' => $file->getClientOriginalName(),
            'file_path' => $file->store('dokumen_usulan', 'public'),
            'jenis' => $jenis,
            'jenis_dokumen' => match ($jenis) {
                'SK' => 'SK Jabatan',
                'PAK' => 'Penetapan Angka Kredit',
                default => 'SPMT',
            },
            'ukuran_kb' => (int) ceil($file->getSize() / 1024),
            'diunggah_at' => now(),
        ]);
    }

    public function catatJejak(UsulanJabatan $usulan, string $label, string $oleh): void
    {
        $jejak = is_array($usulan->jejak) ? $usulan->jejak : [];
        $jejak[] = ['label' => $label, 'waktu' => now()->translatedFormat('d F Y \p\u\k\u\l H.i'), 'oleh' => $oleh];
        $usulan->jejak = $jejak;
    }

    public function format(UsulanJabatan $u): array
    {
        $u->loadMissing([
            'pegawai', 'jabatan.grade', 'jabatanLama.grade', 'dokumen', 'dokumenSpmt', 'dokumenPak',
            'diteruskanKepegawaian.pegawai', 'ditolakKepegawaian.pegawai', 'approvedByPj.pegawai', 'rejectedByPj.pegawai',
        ]);

        $dokumen = fn (?DokumenPendukung $d) => $d ? ['id' => $d->id, 'nama_file' => $d->nama_file, 'ukuran_kb' => $d->ukuran_kb] : null;

        $pelaku = match ($u->status) {
            'ditolak_kepegawaian' => [$u->ditolakKepegawaian?->pegawai?->nama, $u->ditolak_kepegawaian_at],
            'menunggu_pj' => [$u->diteruskanKepegawaian?->pegawai?->nama, $u->diteruskan_kepegawaian_at],
            'disetujui_pj', 'ditetapkan' => [$u->approvedByPj?->pegawai?->nama, $u->approved_by_pj_at],
            'ditolak_pj' => [$u->rejectedByPj?->pegawai?->nama, $u->rejected_by_pj_at],
            default => [null, null],
        };

        return [
            'id' => $u->id,
            'nip' => $u->NIP,
            'nama' => $u->pegawai?->nama ?? $u->NIP,
            'jenis_pegawai' => $u->pegawai ? $this->jenisPegawai($u->pegawai) : null,
            'jabatan_lama' => $u->jabatanLama?->nama_jabatan,
            'grade_lama' => $u->jabatanLama?->grade?->kode_grade,
            'jabatan_baru' => $u->jabatan?->nama_jabatan,
            'grade_baru' => $u->jabatan?->grade?->kode_grade,
            'nilai_lama' => (float) ($u->jabatanLama?->grade?->nilai ?? 0),
            'nilai_baru' => (float) ($u->jabatan?->grade?->nilai ?? 0),
            'jenis' => $u->jenis_perubahan,
            'jenis_label' => self::LABEL_JENIS[$u->jenis_perubahan] ?? 'Kenaikan Grade',
            'berlaku_p1' => $this->keteranganBerlaku((string) $u->jenis_perubahan, $u->tanggal_berlaku),
            'nomor_sk' => $u->nomor_sk,
            'nomor_pak' => $u->nomor_pak,
            'dicocokkan_sumber' => $u->dicocokkan_sumber,
            'sumber_resmi' => $u->pegawai ? $this->sumberResmi($u->pegawai) : null,
            'tanggal_berlaku' => $u->tanggal_berlaku?->format('Y-m-d'),
            'alasan' => $u->alasan,
            'status' => $u->status,
            'status_label' => self::LABEL_STATUS[$u->status] ?? $u->status,
            'catatan_kepegawaian' => $u->catatan_kepegawaian,
            'catatan_pj' => $u->catatan_pj,
            'pelaku' => $pelaku[0],
            'pelaku_at' => $pelaku[1]?->format('Y-m-d H:i:s'),
            'diajukan_at' => $u->diajukan_at?->format('Y-m-d H:i:s'),
            'dokumen_sk' => $dokumen($u->dokumen),
            'dokumen_spmt' => $dokumen($u->dokumenSpmt),
            'dokumen_pak' => $dokumen($u->dokumenPak),
            'jejak' => is_array($u->jejak) ? $u->jejak : [],
        ];
    }
}
