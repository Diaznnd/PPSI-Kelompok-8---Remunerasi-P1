<?php

namespace App\Http\Controllers\Pegawai;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Pegawai;
use App\Models\Pengaduan;
use App\Models\PresensiBulanan;
use App\Models\TanggapanPengaduan;
use App\Services\NotifikasiService;
use App\Services\PeriodeLockService;
use App\Services\PresensiHarianService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class PengaduanController extends Controller
{
    /**
     * FR-44: Daftar pengaduan milik pegawai yang login
     */
    public function index(Request $request): JsonResponse
    {
        $akun = $request->user();
        if (! $akun || ! $akun->NIP) {
            return response()->json([
                'message' => 'Akses ditolak: Akun Anda belum ditautkan dengan NIP pegawai.',
            ], 403);
        }

        $nip = $akun->NIP;

        $pengaduans = Pengaduan::where('NIP', $nip)
            ->with(['tanggapan'])
            ->orderByDesc('id')
            ->get();

        $data = $pengaduans->map(function ($p) {
            $langkahSelesai = $p->status === 'Selesai' ? 2 : 1;

            $nomor = sprintf('UA-FTI-2026-%04d', $p->id);
            $tglIso = ($p->diajukan_at ?: $p->created_at ?: now())->toIso8601String();
            $namaLampiran = $p->lampiran_nama ?: ($p->lampiran_path ? basename($p->lampiran_path) : null);

            return [
                'id' => $p->id,
                'nomor' => $nomor,
                'tanggal' => $p->diajukan_at ? Carbon::parse($p->diajukan_at)->translatedFormat('d F Y') : Carbon::now()->translatedFormat('d F Y'),
                'judul' => $p->judul,
                'tanggal_absensi' => $p->tanggal_absensi?->format('Y-m-d'),
                'tanggal_absensi_label' => $p->tanggal_absensi?->locale('id')->translatedFormat('l, j F Y'),
                'status_tercatat' => $p->status_tercatat,
                'status_tercatat_label' => PresensiHarianService::STATUS[$p->status_tercatat] ?? $p->status_tercatat,
                'status_diajukan' => $p->status_diajukan,
                'status_diajukan_label' => PresensiHarianService::STATUS[$p->status_diajukan] ?? $p->status_diajukan,
                'koreksi_diterapkan' => (bool) $p->koreksi_diterapkan,
                'periode' => $this->formatPeriodeLabel((string) ($p->periode ?: PeriodeLockService::periodeBerjalan())),
                'status' => $p->status,
                'langkahSelesai' => $langkahSelesai,
                'uraian' => $p->uraian,
                'lampiran' => $p->lampiran_path ? url('/storage/'.$p->lampiran_path) : null,
                // PascalCase keys (digunakan oleh PengaduanListPage.tsx & PengaduanDetailPage.tsx)
                'IDPengaduan' => $p->id,
                'NomorPengaduan' => $nomor,
                'TanggalPengaduan' => $tglIso,
                'Judul' => $p->judul,
                'Periode' => $this->formatPeriodeLabel((string) ($p->periode ?: PeriodeLockService::periodeBerjalan())),
                'StatusPengaduan' => $p->status,
                'Isi' => $p->uraian,
                'FileLampiran' => $namaLampiran,
            ];
        });

        return response()->json([
            'status' => 'success',
            'data' => $data,
        ]);
    }

    /**
     * FR-44: Buat pengaduan absensi baru oleh pegawai (hanya terbuka sebelum rekap disetujui PJ Unit)
     */
    public function store(Request $request, PresensiHarianService $harian): JsonResponse
    {
        $request->validate([
            'periode' => 'nullable|string|max:50',
            'tanggal_absensi' => 'required|date_format:Y-m-d',
            'status_diajukan' => 'required|in:'.implode(',', array_keys(PresensiHarianService::STATUS)),
            'uraian' => 'required|string|min:10',
            'berkas' => 'required_if:status_diajukan,'.implode(',', PresensiHarianService::WAJIB_LAMPIRAN).'|nullable|file|mimes:pdf,jpg,jpeg,png|max:5120',
            'jam_masuk' => 'nullable|date_format:H:i',
            'jam_pulang' => 'nullable|date_format:H:i|after:jam_masuk',
        ], [
            'jam_masuk.date_format' => 'Format jam masuk harus JJ:MM.',
            'jam_pulang.date_format' => 'Format jam pulang harus JJ:MM.',
            'jam_pulang.after' => 'Jam pulang harus setelah jam masuk.',
            'tanggal_absensi.required' => 'Pilih tanggal absensi yang tidak sesuai.',
            'status_diajukan.required' => 'Pilih status kehadiran yang seharusnya.',
            'uraian.min' => 'Keterangan pengaduan minimal 10 karakter.',
            'berkas.required_if' => 'Lampiran bukti wajib diunggah: bukti kehadiran (foto/tangkapan layar absensi) untuk Hadir/Terlambat, surat tugas untuk Dinas Luar, serta surat sakit/cuti/izin.',
            'berkas.max' => 'Ukuran berkas lampiran maksimal 5 MB (NFR-11).',
            'berkas.mimes' => 'Format berkas lampiran harus berupa PDF, JPG, JPEG, atau PNG.',
        ]);

        $akun = $request->user();
        if (! $akun || ! $akun->NIP) {
            return response()->json([
                'message' => 'Akses ditolak: Akun Anda belum ditautkan dengan NIP pegawai.',
            ], 403);
        }

        $nip = $akun->NIP;
        $pegawai = $akun->pegawai ?? Pegawai::where('NIP', $nip)->first();
        $unitId = $pegawai?->unit_id ?? $pegawai?->usulanJabatanTerakhir?->unit_id ?? 1;

        // Rekap absensi milik pegawai ini pada periode yang dipilih (atau yang terbaru)
        $periodeInput = trim((string) $request->input('periode', ''));
        $presensi = PresensiBulanan::with(['presensiReport', 'pegawai'])
            ->where('NIP', $nip)
            ->whereHas('presensiReport', fn ($q) => $periodeInput !== '' ? $q->where('periode', $this->normalizePeriode($periodeInput)) : $q)
            ->orderByDesc('presensi_report_id')
            ->first();
        $rep = $presensi?->presensiReport;

        if (! $rep) {
            return response()->json([
                'message' => 'Rekap absensi Anda untuk periode ini belum diimpor oleh Bidang Kepegawaian sehingga pengaduan absensi belum dapat diajukan.',
            ], 422);
        }

        if ($rep->status_approval === 'disetujui') {
            return response()->json([
                'message' => 'Rekap absensi periode ini sudah disetujui (ACC) oleh Penanggung Jawab Unit sehingga pengaduan absensi sudah ditutup.',
            ], 422);
        }

        $periodeReq = $rep->periode;
        $tanggal = Carbon::createFromFormat('Y-m-d', $request->input('tanggal_absensi'))->startOfDay();
        $harian->validasiTanggal($rep, $tanggal, 'tanggal_absensi');

        $statusTercatat = $harian->statusPadaTanggal($presensi, $tanggal);
        $statusDiajukan = strtoupper($request->input('status_diajukan'));
        if ($statusTercatat['kode'] === $statusDiajukan) {
            return response()->json([
                'message' => 'Status yang diajukan sama dengan status yang sudah tercatat pada tanggal tersebut.',
                'errors' => ['status_diajukan' => ['Status yang diajukan sama dengan status tercatat.']],
            ], 422);
        }

        // Tendik yang mengklaim hadir/terlambat wajib menyebutkan jam masuk & pulang sebenarnya
        $isTendik = $harian->isTendik($presensi);
        $jamMasuk = $isTendik ? $request->input('jam_masuk') : null;
        $jamPulang = $isTendik ? $request->input('jam_pulang') : null;
        if ($isTendik && in_array($statusDiajukan, PresensiHarianService::WAJIB_JAM_TENDIK, true) && (! $jamMasuk || ! $jamPulang)) {
            return response()->json([
                'message' => 'Tenaga kependidikan wajib mengisi jam masuk dan jam pulang sebenarnya untuk pengaduan status Hadir/Terlambat.',
                'errors' => ['jam_masuk' => ['Jam masuk dan jam pulang wajib diisi.']],
            ], 422);
        }
        if (! in_array($statusDiajukan, PresensiHarianService::WAJIB_JAM_TENDIK, true)) {
            $jamMasuk = $jamPulang = null;
        }

        $duplikat = Pengaduan::where('NIP', $nip)
            ->where('presensi_report_id', $rep->id)
            ->whereDate('tanggal_absensi', $tanggal)
            ->where('status', 'Diajukan')
            ->exists();
        if ($duplikat) {
            return response()->json([
                'message' => 'Anda sudah memiliki pengaduan yang masih diproses untuk tanggal tersebut.',
                'errors' => ['tanggal_absensi' => ['Pengaduan untuk tanggal ini masih diproses.']],
            ], 422);
        }

        $tanggalLabel = $tanggal->locale('id')->translatedFormat('j F Y');
        $judul = sprintf(
            'Koreksi absensi %s: %s → %s',
            $tanggalLabel,
            $statusTercatat['label'],
            PresensiHarianService::STATUS[$statusDiajukan],
        );

        $lampiranPath = null;
        $lampiranNama = null;
        if ($request->hasFile('berkas')) {
            $file = $request->file('berkas');
            $lampiranNama = $file->getClientOriginalName();
            $ext = $file->getClientOriginalExtension() ?: 'pdf';
            $base = Str::slug(pathinfo($lampiranNama, PATHINFO_FILENAME)) ?: 'lampiran-absensi';
            $cleanFileName = now()->format('YmdHis').'_'.Str::limit($base, 60, '').'.'.$ext;
            $lampiranPath = $file->storeAs('pengaduan', $cleanFileName, 'public');
        }

        $pengaduan = Pengaduan::create([
            'NIP' => $nip,
            'unit_id' => $unitId,
            'presensi_report_id' => $rep->id,
            'periode' => $periodeReq,
            'tanggal_absensi' => $tanggal,
            'status_tercatat' => $statusTercatat['kode'] ?: '-',
            'status_diajukan' => $statusDiajukan,
            'jam_masuk_diajukan' => $jamMasuk,
            'jam_pulang_diajukan' => $jamPulang,
            'judul' => $judul,
            'uraian' => $request->uraian,
            'lampiran_path' => $lampiranPath,
            'lampiran_nama' => $lampiranNama,
            'status' => 'Diajukan',
            'diajukan_at' => Carbon::now(),
        ]);

        // Catat pesan awal dalam utas pengaduan
        TanggapanPengaduan::create([
            'pengaduan_id' => $pengaduan->id,
            'NIP' => $nip,
            'tipe' => 'pertanyaan',
            'isi' => $request->uraian,
            'lampiran_path' => $lampiranPath,
            'dikirim_at' => Carbon::now(),
        ]);

        // Catat Jejak Audit (FR-26 & NFR-05)
        AuditLog::create([
            'NIP' => $nip,
            'unit_id' => $unitId,
            'aksi' => 'Mengajukan Pengaduan Pegawai',
            'objek_type' => 'Pengaduan',
            'objek_id' => $pengaduan->id,
            'nilai_sebelum' => null,
            'nilai_sesudah' => [
                'status' => 'Diajukan',
                'periode' => $pengaduan->periode,
                'tanggal_absensi' => $tanggal->format('Y-m-d'),
                'status_tercatat' => $statusTercatat['label'],
                'status_diajukan' => PresensiHarianService::STATUS[$statusDiajukan],
                'jam_diajukan' => $jamMasuk ? "{$jamMasuk}–{$jamPulang}" : null,
            ],
            'alasan' => $pengaduan->uraian,
            'dicatat_at' => Carbon::now(),
        ]);

        $nomor = sprintf('UA-FTI-2026-%04d', $pengaduan->id);

        NotifikasiService::kirimKeRole(
            'kepegawaian',
            (int) $unitId,
            'Pengaduan Absensi Baru',
            "Pengaduan absensi baru ({$nomor}) dari NIP {$nip}: {$pengaduan->judul}"
        );

        return response()->json([
            'status' => 'success',
            'message' => 'Pengaduan berhasil diajukan dengan status awal Diajukan (FR-44).',
            'data' => [
                'id' => $pengaduan->id,
                'nomor' => $nomor,
                'status' => 'Diajukan',
                'IDPengaduan' => $pengaduan->id,
                'NomorPengaduan' => $nomor,
                'StatusPengaduan' => 'Diajukan',
            ],
        ], 201);
    }

    /**
     * FR-44: Detail pengaduan beserta linimasa dan riwayat tanggapan (real-time tracking)
     * Pegawai hanya dapat melihat pengaduannya sendiri (Isolasi data / 403 jika milik orang lain)
     */
    public function show(Request $request, $id): JsonResponse
    {
        $akun = $request->user();
        if (! $akun || ! $akun->NIP) {
            return response()->json([
                'message' => 'Akses ditolak: Akun Anda belum ditautkan dengan NIP pegawai.',
            ], 403);
        }

        $nip = $akun->NIP;

        $pengaduan = Pengaduan::where('id', $id)
            ->with(['tanggapan.pegawai', 'pegawai'])
            ->first();

        if (! $pengaduan) {
            return response()->json([
                'status' => 'error',
                'message' => 'Pengaduan tidak ditemukan.',
            ], 404);
        }

        // UJI ISOLASI AKSES: Jika mencoba mengakses pengaduan milik pegawai lain -> DITOLAK (403)
        if ($pengaduan->NIP !== $nip) {
            return response()->json([
                'status' => 'error',
                'message' => 'Akses ditolak: Anda tidak memiliki akses ke pengaduan pegawai lain (FR-44 / NFR-04).',
            ], 403);
        }

        $langkahSelesai = $pengaduan->status === 'Selesai' ? 2 : 1;

        $nomor = sprintf('UA-FTI-2026-%04d', $pengaduan->id);
        $tglDiajukanIso = ($pengaduan->diajukan_at ?: $pengaduan->created_at ?: now())->toIso8601String();
        $namaLampiran = $pengaduan->lampiran_nama ?: ($pengaduan->lampiran_path ? basename($pengaduan->lampiran_path) : null);

        $riwayatStatus = [
            [
                'IDRiwayat' => 1,
                'Status' => 'Diajukan ke Bidang Kepegawaian',
                'TanggalStatus' => $tglDiajukanIso,
                'Oleh' => $pengaduan->pegawai?->nama ?? 'Pegawai',
            ],
        ];
        if ($langkahSelesai >= 2) {
            $hasil = $pengaduan->tanggal_absensi ? ($pengaduan->koreksi_diterapkan ? 'dikoreksi' : 'tanpa_koreksi') : null;
            $riwayatStatus[] = [
                'IDRiwayat' => 2,
                'Status' => match ($hasil) {
                    'dikoreksi' => 'Selesai · Absensi Dikoreksi',
                    'tanpa_koreksi' => 'Selesai · Tanpa Koreksi',
                    default => 'Ditanggapi & Selesai',
                },
                'Hasil' => $hasil,
                'Keterangan' => match ($hasil) {
                    'dikoreksi' => 'Absensi tanggal '.$pengaduan->tanggal_absensi->locale('id')->translatedFormat('j F Y')
                        .' diubah menjadi '.(PresensiHarianService::STATUS[$pengaduan->status_diajukan] ?? $pengaduan->status_diajukan).'.',
                    'tanpa_koreksi' => 'Absensi tidak diubah. Baca tanggapan Kepegawaian untuk alasannya.',
                    default => null,
                },
                'TanggalStatus' => $pengaduan->diselesaikan_at ? Carbon::parse($pengaduan->diselesaikan_at)->toIso8601String() : Carbon::parse($tglDiajukanIso)->addDay()->toIso8601String(),
                'Oleh' => 'Bidang Kepegawaian Unit',
            ];
        }

        $tanggapanList = $pengaduan->tanggapan->map(function ($t) use ($nip) {
            $isJawaban = $t->tipe === 'jawaban';
            $isOwn = ! $isJawaban && $t->NIP === $nip;
            $pengirim = $isJawaban
                ? ($t->pegawai?->nama ? "Bidang Kepegawaian ({$t->pegawai->nama})" : 'Bidang Kepegawaian Unit')
                : ($isOwn ? 'Anda' : ($t->pegawai?->nama ?? 'Pegawai'));

            return [
                'id' => $t->id,
                'tipe' => $t->tipe,
                'dari' => $pengirim,
                'waktu' => Carbon::parse($t->dikirim_at ?: $t->created_at)->translatedFormat('d F Y, H.i').' WIB',
                'teks' => $t->isi,
                'lampiran' => $t->lampiran_path ? basename($t->lampiran_path) : null,
                'lampiran_url' => $t->lampiran_path ? url('/storage/'.$t->lampiran_path) : null,
                // PascalCase keys
                'DariRole' => $pengirim,
                'TanggalTanggapan' => ($t->dikirim_at ?: $t->created_at ?: now())->toIso8601String(),
                'Isi' => $t->isi,
                'FileLampiran' => $t->lampiran_path ? basename($t->lampiran_path) : null,
            ];
        });

        return response()->json([
            'status' => 'success',
            'data' => [
                'id' => $pengaduan->id,
                'nomor' => $nomor,
                'tanggal' => Carbon::parse($pengaduan->diajukan_at ?: $pengaduan->created_at)->translatedFormat('d F Y'),
                'periode' => $pengaduan->periode,
                'judul' => $pengaduan->judul,
                'tanggal_absensi' => $pengaduan->tanggal_absensi?->format('Y-m-d'),
                'tanggal_absensi_label' => $pengaduan->tanggal_absensi?->locale('id')->translatedFormat('l, j F Y'),
                'status_tercatat' => $pengaduan->status_tercatat,
                'status_tercatat_label' => PresensiHarianService::STATUS[$pengaduan->status_tercatat] ?? $pengaduan->status_tercatat,
                'status_diajukan' => $pengaduan->status_diajukan,
                'status_diajukan_label' => PresensiHarianService::STATUS[$pengaduan->status_diajukan] ?? $pengaduan->status_diajukan,
                'koreksi_diterapkan' => (bool) $pengaduan->koreksi_diterapkan,
                'jam_masuk_diajukan' => $pengaduan->jam_masuk_diajukan ? substr((string) $pengaduan->jam_masuk_diajukan, 0, 5) : null,
                'jam_pulang_diajukan' => $pengaduan->jam_pulang_diajukan ? substr((string) $pengaduan->jam_pulang_diajukan, 0, 5) : null,
                'uraian' => $pengaduan->uraian,
                'status' => $pengaduan->status,
                'langkahSelesai' => $langkahSelesai,
                'lampiran' => $pengaduan->lampiran_path ? url('/storage/'.$pengaduan->lampiran_path) : null,
                'percacapan' => $tanggapanList,
                'tanggapan' => $tanggapanList,
                'riwayat_status' => $riwayatStatus,
                // PascalCase keys
                'IDPengaduan' => $pengaduan->id,
                'NomorPengaduan' => $nomor,
                'TanggalPengaduan' => $tglDiajukanIso,
                'Judul' => $pengaduan->judul,
                'Periode' => $this->formatPeriodeLabel((string) ($pengaduan->periode ?: PeriodeLockService::periodeBerjalan())),
                'StatusPengaduan' => $pengaduan->status,
                'Isi' => $pengaduan->uraian,
                'FileLampiran' => $namaLampiran,
            ],
        ]);
    }

    /**
     * FR-44: Kirim balasan pesan pada tiket pengaduan oleh pegawai
     */
    public function storeTanggapan(Request $request, $id): JsonResponse
    {
        $request->validate([
            'teks' => 'required_without_all:pesan,isi|nullable|string',
            'pesan' => 'required_without_all:teks,isi|nullable|string',
            'isi' => 'required_without_all:teks,pesan|nullable|string',
            'berkas' => 'nullable|file|mimes:pdf,jpg,jpeg,png|max:5120',
            'lampiran' => 'nullable|file|mimes:pdf,jpg,jpeg,png|max:5120',
        ]);

        $akun = $request->user();
        if (! $akun || ! $akun->NIP) {
            return response()->json([
                'message' => 'Akses ditolak: Akun Anda belum ditautkan dengan NIP pegawai.',
            ], 403);
        }

        $nip = $akun->NIP;

        $pengaduan = Pengaduan::where('id', $id)->first();
        if (! $pengaduan) {
            return response()->json([
                'status' => 'error',
                'message' => 'Pengaduan tidak ditemukan.',
            ], 404);
        }

        // UJI ISOLASI AKSES: Tidak dapat membalas tiket milik pegawai lain
        if ($pengaduan->NIP !== $nip) {
            return response()->json([
                'status' => 'error',
                'message' => 'Akses ditolak: Anda tidak dapat menanggapi pengaduan pegawai lain (FR-44 / NFR-04).',
            ], 403);
        }

        $lampiranPath = null;
        if ($request->hasFile('berkas')) {
            $lampiranPath = $request->file('berkas')->store('pengaduan', 'public');
        } elseif ($request->hasFile('lampiran')) {
            $lampiranPath = $request->file('lampiran')->store('pengaduan', 'public');
        }

        $isiPesan = $request->input('teks') ?: ($request->input('pesan') ?: $request->input('isi'));

        $tanggapan = TanggapanPengaduan::create([
            'pengaduan_id' => $pengaduan->id,
            'NIP' => $nip,
            'tipe' => 'pertanyaan',
            'isi' => $isiPesan,
            'lampiran_path' => $lampiranPath,
            'dikirim_at' => Carbon::now(),
        ]);

        NotifikasiService::kirimKeRole(
            'kepegawaian',
            (int) ($pengaduan->unit_id ?: $akun->pegawai?->unit_id),
            'Balasan Baru pada Pengaduan Absensi',
            "{$akun->pegawai?->nama} mengirim pesan baru pada pengaduan #{$pengaduan->id} ({$pengaduan->judul})."
        );

        return response()->json([
            'status' => 'success',
            'message' => 'Pesan balasan berhasil dikirim.',
            'data' => [
                'id' => $tanggapan->id,
                'dari' => 'Anda',
                'waktu' => Carbon::now()->translatedFormat('d F Y, H.i').' WIB',
                'teks' => $tanggapan->isi,
                'lampiran' => $lampiranPath ? basename($lampiranPath) : null,
                'DariRole' => 'Anda',
                'TanggalTanggapan' => now()->toIso8601String(),
                'Isi' => $tanggapan->isi,
                'FileLampiran' => $lampiranPath ? basename($lampiranPath) : null,
            ],
        ], 201);
    }

    /**
     * Unduh / tampilkan berkas lampiran pengaduan milik pegawai secara terautentikasi.
     */
    public function downloadLampiran(Request $request, $id)
    {
        $akun = $request->user();
        if (! $akun || ! $akun->NIP) {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }

        $pengaduan = Pengaduan::find($id);
        if (! $pengaduan) {
            return response()->json(['message' => 'Pengaduan tidak ditemukan.'], 404);
        }

        if ($pengaduan->NIP !== $akun->NIP) {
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
