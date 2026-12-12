<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\Pengaduan;
use App\Models\PresensiBulanan;
use App\Models\PresensiReport;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Koreksi absensi harian (per tanggal) yang terintegrasi dengan ringkasan rekap.
 * Setiap perubahan sel harian menghitung ulang ringkasan dengan rumus yang sama
 * seperti saat impor (DailyAttendanceParser::calculateSummary).
 */
class PresensiHarianService
{
    /**
     * Status harian yang dapat dipilih (kode sel => label).
     *
     * @var array<string, string>
     */
    public const STATUS = [
        'H' => 'Hadir',
        'DL' => 'Dinas Luar / Tugas Dinas',
        'TD' => 'Alpa (Tanpa Keterangan)', // kode lama mesin presensi, bermakna sama dengan A
        'TL' => 'Terlambat',
        'C' => 'Cuti',
        'I' => 'Izin',
        'S' => 'Sakit',
        'A' => 'Alpa (Tanpa Keterangan)',
        'OFF' => 'Libur',
    ];

    /**
     * Status yang wajib disertai lampiran bukti saat diajukan pegawai (surat tugas, surat sakit, surat cuti/izin).
     *
     * @var list<string>
     */
    public const WAJIB_LAMPIRAN = ['H', 'TL', 'DL', 'S', 'C', 'I'];

    /**
     * Status yang klaim jam masuk/pulangnya wajib diisi oleh tenaga kependidikan.
     *
     * @var list<string>
     */
    public const WAJIB_JAM_TENDIK = ['H', 'TL'];

    private const BULAN = [
        1 => 'jan', 2 => 'feb', 3 => 'mar', 4 => 'apr', 5 => 'mei', 6 => 'jun',
        7 => 'jul', 8 => 'agu', 9 => 'sep', 10 => 'okt', 11 => 'nov', 12 => 'des',
    ];

    public function __construct(private PeriodeLockService $periodeLock) {}

    /**
     * Penanda per tanggal untuk kalender absensi: pengaduan pegawai dan koreksi oleh Kepegawaian.
     *
     * @param  iterable<PresensiBulanan>  $presensiList
     * @return array<int, array<string, array{pengaduan?: string, pengaduan_id?: int, dikoreksi?: bool, tanpa_jam_pulang?: bool}>>
     */
    public function penandaHarian(iterable $presensiList): array
    {
        $baris = collect($presensiList);
        if ($baris->isEmpty()) {
            return [];
        }

        $penanda = [];
        $idPerKunci = [];
        $periodeReport = PresensiReport::whereIn('id', $baris->pluck('presensi_report_id')->filter()->unique())->pluck('periode', 'id');
        foreach ($baris as $presensi) {
            $penanda[$presensi->id] = [];
            $idPerKunci[$presensi->presensi_report_id.'|'.$presensi->NIP] = $presensi->id;

            // Tidak absen pulang (jam OUT kosong) → perlu tindakan Kepegawaian
            $periode = (string) ($periodeReport[$presensi->presensi_report_id] ?? '');
            if (preg_match('/^\d{4}-\d{2}$/', $periode)) {
                foreach ((array) ($presensi->daily_cells ?? []) as $kunci => $sel) {
                    if (preg_match('/^(\d{2})\s/', (string) $kunci, $m) && DailyAttendanceParser::tanpaJamPulang((string) $sel)) {
                        $penanda[$presensi->id][$periode.'-'.$m[1]]['tanpa_jam_pulang'] = true;
                    }
                }
            }
        }

        Pengaduan::query()
            ->whereIn('presensi_report_id', $baris->pluck('presensi_report_id')->filter()->unique())
            ->whereIn('NIP', $baris->pluck('NIP')->unique())
            ->whereNotNull('tanggal_absensi')
            ->orderBy('id')
            ->get(['id', 'NIP', 'presensi_report_id', 'tanggal_absensi', 'status'])
            ->each(function (Pengaduan $aduan) use (&$penanda, $idPerKunci) {
                $presensiId = $idPerKunci[$aduan->presensi_report_id.'|'.$aduan->NIP] ?? null;
                if ($presensiId === null) {
                    return;
                }
                $tanggal = $aduan->tanggal_absensi->format('Y-m-d');
                $penanda[$presensiId][$tanggal]['pengaduan'] = $aduan->status;
                $penanda[$presensiId][$tanggal]['pengaduan_id'] = $aduan->id;
            });

        AuditLog::query()
            ->where('objek_type', 'PresensiBulanan')
            ->whereIn('objek_id', array_keys($penanda))
            ->where('aksi', 'like', 'Koreksi Absensi Harian%')
            ->get(['objek_id', 'nilai_sesudah'])
            ->each(function (AuditLog $log) use (&$penanda) {
                $tanggal = is_array($log->nilai_sesudah) ? ($log->nilai_sesudah['tanggal'] ?? null) : null;
                if ($tanggal) {
                    $penanda[(int) $log->objek_id][$tanggal]['dikoreksi'] = true;
                }
            });

        return $penanda;
    }

    /**
     * Bulan absensi yang direkap = periode rekap itu sendiri.
     */
    public function bulanAbsensi(PresensiReport $report): Carbon
    {
        return Carbon::createFromFormat('Y-m-d', $report->periode.'-01')->startOfMonth();
    }

    public function isTendik(PresensiBulanan $presensi): bool
    {
        $jenis = $presensi->pegawai?->jenis ?? $presensi->presensiReport?->jenis_pegawai;

        return strtolower((string) $jenis) !== 'dosen';
    }

    /**
     * Status sel pada tanggal tertentu, mis. ['kode' => 'A', 'label' => 'Alpa (Tanpa Keterangan)', 'sel' => 'A'].
     *
     * @return array{kode: string, label: string, sel: string}
     */
    public function statusPadaTanggal(PresensiBulanan $presensi, Carbon $tanggal): array
    {
        $sel = (string) (($presensi->daily_cells ?? [])[$this->kunciTanggal($presensi, $tanggal)] ?? '');
        $kode = DailyAttendanceParser::parseAttendanceStatus($sel);

        return [
            'kode' => $kode,
            'label' => self::STATUS[$kode] ?? ($kode === '' ? 'Tidak tercatat' : $kode),
            'sel' => $sel,
        ];
    }

    /**
     * Pastikan tanggal berada di bulan absensi rekap dan merupakan hari kerja (Senin–Jumat).
     */
    public function validasiTanggal(PresensiReport $report, Carbon $tanggal, string $field = 'tanggal'): void
    {
        $bulan = $this->bulanAbsensi($report);

        if (! $tanggal->isSameMonth($bulan)) {
            throw ValidationException::withMessages([
                $field => ['Tanggal harus berada pada bulan absensi '.$bulan->locale('id')->translatedFormat('F Y').'.'],
            ]);
        }
        if ($tanggal->isWeekend()) {
            throw ValidationException::withMessages([
                $field => ['Tanggal yang dipilih adalah hari Sabtu/Minggu, tidak dihitung sebagai hari kerja.'],
            ]);
        }
    }

    /**
     * Rekap yang sudah diajukan ke / disetujui PJ Unit, atau periodenya terkunci, tidak boleh diubah.
     */
    public function pastikanDapatDiubah(PresensiReport $report): void
    {
        if (in_array($report->status_approval, ['menunggu_approval', 'diajukan'], true)) {
            throw ValidationException::withMessages([
                'rekap' => ['Rekap absensi sedang menunggu persetujuan PJ Unit. Batalkan pengajuan rekap terlebih dahulu untuk mengoreksi absensi harian.'],
            ]);
        }
        if ($report->isLocked()) {
            throw ValidationException::withMessages([
                'rekap' => ['Rekap absensi sudah disetujui PJ Unit dan terkunci permanen.'],
            ]);
        }
        if ($pesan = $this->periodeLock->guardMutation((string) $report->periode, 'mengoreksi absensi harian')) {
            throw ValidationException::withMessages(['rekap' => [$pesan]]);
        }
    }

    /**
     * Ubah status satu tanggal lalu hitung ulang ringkasan rekap pegawai tersebut.
     *
     * @return array{sebelum: array<string, mixed>, sesudah: array<string, mixed>}
     */
    public function ubahSel(
        PresensiBulanan $presensi,
        Carbon $tanggal,
        string $status,
        ?string $jamMasuk,
        ?string $jamPulang,
        string $alasan,
        ?string $nipOperator,
        ?Pengaduan $pengaduan = null,
    ): array {
        $presensi->loadMissing(['presensiReport', 'pegawai']);
        $report = $presensi->presensiReport;
        $status = strtoupper($status);

        if (! array_key_exists($status, self::STATUS)) {
            throw ValidationException::withMessages(['status' => ['Status absensi tidak dikenal.']]);
        }

        $this->pastikanDapatDiubah($report);
        $this->validasiTanggal($report, $tanggal);

        $isTendik = $this->isTendik($presensi);
        $kunci = $this->kunciTanggal($presensi, $tanggal);
        $statusLama = $this->statusPadaTanggal($presensi, $tanggal);
        $selBaru = $this->susunSel($status, $isTendik ? $jamMasuk : null, $isTendik ? $jamPulang : null);

        $sebelum = ['tanggal' => $tanggal->format('Y-m-d'), 'status_harian' => $statusLama['sel'] ?: '-'] + $this->ringkasan($presensi);

        DB::transaction(function () use ($presensi, $report, $kunci, $selBaru, $isTendik, $tanggal, $statusLama, $status, $alasan) {
            $cells = $presensi->daily_cells ?? [];
            // Rekap Presensi V2 (sel berisi jam masuk saja, mis. "06:43") memakai kolom lembur dari berkas;
            // berkas matriks IN/OUT menghitung ulang lembur dari jam OUT.
            $lemburDariJamOut = ! collect($cells)->contains(fn ($sel) => preg_match('/^\s*\d{1,2}:\d{2}\s*$/', (string) $sel) === 1);
            $cells[$kunci] = $selBaru;

            $bulan = $this->bulanAbsensi($report);
            $summary = DailyAttendanceParser::calculateSummary(
                $cells,
                ['year' => $bulan->year, 'month' => $bulan->month],
                $isTendik,
            );

            // Sama seperti impor: hari kerja yang tidak tercatat dianggap hadir
            if (! $summary['is_complete']) {
                $sisa = $summary['hari_kerja'] - ($summary['hadir'] + $summary['tidak_hadir'] + $summary['cuti'] + $summary['izin'] + $summary['sakit'] + $summary['off']);
                if ($sisa > 0) {
                    $summary['hadir'] += $sisa;
                }
            }

            $catatan = sprintf(
                'Tgl %s: %s → %s. %s',
                $tanggal->locale('id')->translatedFormat('j M'),
                $statusLama['kode'] ?: '-',
                $status,
                trim($alasan),
            );

            $presensi->fill([
                'daily_cells' => $summary['daily_cells'],
                'hari_kerja' => $summary['hari_kerja'],
                'hadir' => $summary['hadir'],
                'tidak_hadir' => $summary['tidak_hadir'],
                'alfa' => $summary['alfa'],
                'cuti_izin' => $summary['cuti'] + $summary['izin'] + $summary['sakit'],
                'cuti_tahunan' => $summary['cuti'],
                'izin' => $summary['izin'],
                'cuti_sakit' => $summary['sakit'],
                'tugas_kedinasan' => $summary['tugas_kedinasan'],
                'menit_terlambat' => $isTendik ? $summary['menit_terlambat'] : 0,
                'menit_pulang_cepat' => $isTendik ? $summary['menit_pulang_cepat'] : 0,
                ...($lemburDariJamOut ? [
                    'menit_lembur_normal' => $summary['menit_lembur_normal'],
                    'menit_lembur_libur' => $summary['menit_lembur_libur'],
                ] : []),
                'dikoreksi' => true,
                'alasan_koreksi' => mb_substr(trim(($presensi->alasan_koreksi ? $presensi->alasan_koreksi.' | ' : '').$catatan), 0, 1000),
            ]);
            foreach (range(1, 6) as $i) {
                $presensi->{"s{$i}"} = $isTendik ? $summary['tl'][$i - 1] : 0;
                $presensi->{"pw{$i}"} = $isTendik ? $summary['psw'][$i - 1] : 0;
            }
            $presensi->save();
        });

        $sesudah = ['tanggal' => $tanggal->format('Y-m-d'), 'status_harian' => str_replace("\n", ' ', $selBaru)] + $this->ringkasan($presensi->refresh());

        AuditLog::create([
            'NIP' => $nipOperator,
            'unit_id' => $presensi->pegawai?->unit_id ?? $report->unit_id,
            'aksi' => $pengaduan ? 'Koreksi Absensi Harian (Tindak Lanjut Pengaduan)' : 'Koreksi Absensi Harian',
            'objek_type' => 'PresensiBulanan',
            'objek_id' => $presensi->id,
            'nilai_sebelum' => ['NIP' => $presensi->NIP] + $sebelum,
            'nilai_sesudah' => ['NIP' => $presensi->NIP] + $sesudah,
            'alasan' => trim($alasan).($pengaduan ? " (Pengaduan #{$pengaduan->id})" : ''),
            'dicatat_at' => now(),
        ]);

        return ['sebelum' => $sebelum, 'sesudah' => $sesudah];
    }

    /**
     * Kunci sel tanggal di daily_cells ("08 nov"); memakai kunci yang sudah ada bila tersedia.
     */
    public function kunciTanggal(PresensiBulanan $presensi, Carbon $tanggal): string
    {
        $hari = $tanggal->format('d');
        foreach (array_keys($presensi->daily_cells ?? []) as $kunci) {
            if (str_starts_with((string) $kunci, $hari.' ')) {
                return (string) $kunci;
            }
        }

        return $hari.' '.self::BULAN[$tanggal->month];
    }

    private function susunSel(string $status, ?string $jamMasuk, ?string $jamPulang): string
    {
        $jam = array_filter([
            $jamMasuk ? 'IN '.substr($jamMasuk, 0, 5) : null,
            $jamPulang ? 'OUT '.substr($jamPulang, 0, 5) : null,
        ]);

        if ($jam && in_array($status, ['H', 'TL'], true)) {
            return $status."\n".implode("\n", $jam);
        }

        return $status;
    }

    /**
     * @return array<string, float|int>
     */
    private function ringkasan(PresensiBulanan $p): array
    {
        return [
            'hadir' => (float) $p->hadir,
            'tidak_hadir' => (float) $p->tidak_hadir,
            'cuti_izin' => (float) $p->cuti_izin,
            'tugas_kedinasan' => (float) $p->tugas_kedinasan,
            'tl' => (int) ($p->s1 + $p->s2 + $p->s3 + $p->s4 + $p->s5 + $p->s6),
            'psw' => (int) ($p->pw1 + $p->pw2 + $p->pw3 + $p->pw4 + $p->pw5 + $p->pw6),
        ];
    }
}
