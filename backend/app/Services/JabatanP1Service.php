<?php

namespace App\Services;

use App\Models\Jabatan;
use App\Models\ParameterRemunerasi;
use App\Models\Pegawai;
use App\Models\PegawaiJabatanPengelola;
use App\Models\UsulanJabatan;
use Carbon\Carbon;
use Illuminate\Support\Collection;

class JabatanP1Service
{
    public const KATEGORI_PENGELOLA = ['pejabat_pengelola_dosen', 'pejabat_pengelola_tendik'];

    public static function isPengelola(?Jabatan $jabatan): bool
    {
        return $jabatan !== null && in_array($jabatan->kategori, self::KATEGORI_PENGELOLA, true);
    }

    public static function batasTanggal(): int
    {
        $batas = (int) (ParameterRemunerasi::where('kode', 'CUTOFF_TANGGAL_JABATAN')->value('nilai') ?? 15);

        return max(1, min(31, $batas ?: 15));
    }

    public static function bulanBerlakuMulai(Carbon $tanggal, ?int $batas = null): Carbon
    {
        $awal = $tanggal->copy()->startOfMonth();

        return $tanggal->day <= ($batas ?? self::batasTanggal()) ? $awal : $awal->addMonthNoOverflow();
    }

    public static function bulanBerlakuSelesai(Carbon $tmtSelesai, ?int $batas = null): Carbon
    {
        return self::bulanBerlakuMulai($tmtSelesai, $batas);
    }

    public static function jabatanFungsional(Pegawai $pegawai): ?Jabatan
    {
        $pegawai->loadMissing(['jabatanFungsional.grade', 'jabatan.grade']);

        foreach ([$pegawai->jabatanFungsional, $pegawai->jabatan] as $jabatan) {
            if ($jabatan !== null && ! self::isPengelola($jabatan)) {
                return $jabatan;
            }
        }

        return null;
    }

    public static function pengelolaAktif(Pegawai $pegawai, ?Carbon $pada = null): Collection
    {
        $pegawai->loadMissing('jabatanPengelola.jabatan.grade');
        $pada = ($pada ?? now())->copy()->startOfDay();

        return $pegawai->jabatanPengelola
            ->filter(fn (PegawaiJabatanPengelola $r) => $r->jabatan !== null
                && ($r->tmt_selesai === null || $r->tmt_selesai->gt($pada)))
            ->sortByDesc(fn (PegawaiJabatanPengelola $r) => (float) ($r->jabatan->grade?->nilai ?? 0))
            ->values();
    }

    public static function pengelolaBelumDiakhiri(Pegawai $pegawai): Collection
    {
        return self::pengelolaAktif($pegawai)->filter(fn (PegawaiJabatanPengelola $r) => $r->tmt_selesai === null)->values();
    }

    public static function untukPeriode(Pegawai $pegawai, ?string $periode = null): ?Jabatan
    {
        $pegawai->loadMissing([
            'jabatan.grade', 'jabatanFungsional.grade', 'jabatanStruktural.grade',
            'jabatanPengelola.jabatan.grade', 'usulanJabatanTerakhir.jabatan.grade',
        ]);

        $awalPeriode = $periode !== null && preg_match('/^\d{4}-\d{2}$/', $periode) === 1
            ? Carbon::createFromFormat('!Y-m', $periode)->startOfMonth()
            : null;
        $batas = $awalPeriode ? self::batasTanggal() : null;
        $kandidat = collect();

        $fungsional = self::jabatanFungsional($pegawai);
        if ($awalPeriode !== null) {
            $pegawai->loadMissing(['usulanJabatanDitetapkan.jabatan', 'usulanJabatanDitetapkan.jabatanLama.grade']);
            $belumBerlaku = $pegawai->usulanJabatanDitetapkan
                ->filter(fn (UsulanJabatan $u) => $u->tanggal_berlaku !== null
                    && $u->jabatan !== null && ! self::isPengelola($u->jabatan)
                    && $u->jabatanLama !== null && ! self::isPengelola($u->jabatanLama)
                    && self::bulanBerlakuMulai($u->tanggal_berlaku, $batas)->gt($awalPeriode))
                ->sortBy(fn (UsulanJabatan $u) => [$u->tanggal_berlaku->format('Y-m-d'), $u->id])
                ->first();
            if ($belumBerlaku !== null) {
                $fungsional = $belumBerlaku->jabatanLama;
            }
        }
        $kandidat->push($fungsional);

        foreach ($pegawai->jabatanPengelola as $r) {
            if ($awalPeriode === null) {
                $berlaku = $r->tmt_selesai === null || $r->tmt_selesai->gt(now()->startOfDay());
            } else {
                $mulaiOk = $r->tmt_mulai === null || self::bulanBerlakuMulai($r->tmt_mulai, $batas)->lte($awalPeriode);
                $belumSelesai = $r->tmt_selesai === null || self::bulanBerlakuSelesai($r->tmt_selesai, $batas)->gt($awalPeriode);
                $berlaku = $mulaiOk && $belumSelesai;
            }
            if ($berlaku) {
                $kandidat->push($r->jabatan);
            }
        }

        if ($pegawai->jabatanPengelola->isEmpty()) {
            foreach ([$pegawai->jabatanStruktural, $pegawai->jabatan] as $jabatan) {
                if (self::isPengelola($jabatan)) {
                    $kandidat->push($jabatan);
                }
            }
        }

        $kandidat = $kandidat->filter();
        if ($kandidat->isEmpty()) {
            return $pegawai->jabatan ?? $pegawai->usulanJabatanTerakhir?->jabatan;
        }

        return $kandidat->sortByDesc(fn (Jabatan $j) => (float) ($j->grade?->nilai ?? 0))->first();
    }

    public static function sinkronkanMaster(Pegawai $pegawai): void
    {
        $pegawai->unsetRelation('jabatanPengelola');

        if ($pegawai->jabatan_fungsional_id === null && $pegawai->jabatan_id !== null) {
            $pegawai->loadMissing('jabatan');
            if (! self::isPengelola($pegawai->jabatan)) {
                $pegawai->jabatan_fungsional_id = $pegawai->jabatan_id;
                $pegawai->unsetRelation('jabatanFungsional');
            }
        }

        $pegawai->jabatan_struktural_id = self::pengelolaAktif($pegawai)->first()?->jabatan_id;
        $pegawai->unsetRelation('jabatanStruktural');

        $dasar = self::untukPeriode($pegawai);
        if ($dasar !== null) {
            $pegawai->jabatan_id = $dasar->id;
            $pegawai->grade_id = $dasar->kode_id ?? $pegawai->grade_id;
        }

        $pegawai->save();
        $pegawai->unsetRelation('jabatan');
    }

    public static function normalisasiDariMaster(): void
    {
        Pegawai::with(['jabatan', 'jabatanFungsional', 'jabatanStruktural', 'jabatanPengelola'])
            ->chunkById(200, function ($daftar) {
                foreach ($daftar as $pegawai) {
                    $sudahAda = $pegawai->jabatanPengelola->whereNull('tmt_selesai')->pluck('jabatan_id')->all();
                    $pengelola = collect([$pegawai->jabatanStruktural, $pegawai->jabatanFungsional, $pegawai->jabatan])
                        ->filter(fn (?Jabatan $j) => self::isPengelola($j))
                        ->unique('id');

                    foreach ($pengelola as $jabatan) {
                        if (! in_array($jabatan->id, $sudahAda, true)) {
                            PegawaiJabatanPengelola::create([
                                'NIP' => $pegawai->NIP,
                                'jabatan_id' => $jabatan->id,
                                'tmt_mulai' => $pegawai->tmt,
                            ]);
                        }
                    }

                    if (self::isPengelola($pegawai->jabatanFungsional)) {
                        $pegawai->jabatan_fungsional_id = null;
                    }

                    if ($pengelola->isNotEmpty() || $pegawai->isDirty()) {
                        self::sinkronkanMaster($pegawai);
                    }
                }
            }, 'NIP');
    }
}
