<?php

namespace App\Http\Controllers\Pegawai;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Pegawai;
use App\Models\Pengaduan;
use App\Models\TanggapanPengaduan;
use App\Services\NotifikasiService;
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
        if (!$akun || !$akun->NIP) {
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
                'periode' => $this->formatPeriodeLabel((string) ($p->periode ?: now()->format('Y-m'))),
                'status' => $p->status,
                'langkahSelesai' => $langkahSelesai,
                'uraian' => $p->uraian,
                'lampiran' => $p->lampiran_path ? url('/storage/' . $p->lampiran_path) : null,
                // PascalCase keys (digunakan oleh PengaduanListPage.tsx & PengaduanDetailPage.tsx)
                'IDPengaduan' => $p->id,
                'NomorPengaduan' => $nomor,
                'TanggalPengaduan' => $tglIso,
                'Judul' => $p->judul,
                'Periode' => $this->formatPeriodeLabel((string) ($p->periode ?: now()->format('Y-m'))),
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
    public function store(Request $request): JsonResponse
    {
        $request->validate([
            'periode' => 'nullable|string|max:50',
            'judul' => 'required|string|max:255',
            'uraian' => 'required|string|min:10',
            'berkas' => 'nullable|file|mimes:pdf,jpg,jpeg,png|max:5120',
        ], [
            'judul.required' => 'Judul pengaduan wajib diisi.',
            'uraian.min' => 'Uraian pengaduan minimal 10 karakter.',
            'berkas.max' => 'Ukuran berkas lampiran maksimal 5 MB (NFR-11).',
            'berkas.mimes' => 'Format berkas lampiran harus berupa PDF, JPG, JPEG, atau PNG.',
        ]);

        $akun = $request->user();
        if (!$akun || !$akun->NIP) {
            return response()->json([
                'message' => 'Akses ditolak: Akun Anda belum ditautkan dengan NIP pegawai.',
            ], 403);
        }

        $nip = $akun->NIP;
        $pegawai = $akun->pegawai ?? Pegawai::where('NIP', $nip)->first();
        $unitId = $pegawai?->unit_id ?? $pegawai?->usulanJabatanTerakhir?->unit_id ?? 1;

        $periodeInput = trim((string) $request->input('periode', ''));
        $periodeReq = $periodeInput !== ''
            ? $this->normalizePeriode($periodeInput)
            : (\App\Models\PresensiReport::where('unit_id', $unitId)->orderByDesc('periode')->value('periode') ?? now()->format('Y-m'));

        $rep = \App\Models\PresensiReport::where('unit_id', $unitId)
            ->where('periode', $periodeReq)
            ->first();

        if (! $rep) {
            return response()->json([
                'message' => 'Rekap absensi periode berjalan belum diimpor oleh Bidang Kepegawaian sehingga pengaduan absensi belum dapat diajukan.',
            ], 422);
        }

        if ($rep->status_approval === 'disetujui') {
            return response()->json([
                'message' => 'Rekap absensi periode ini sudah disetujui (ACC) oleh Penanggung Jawab Unit sehingga pengaduan absensi sudah ditutup.',
            ], 422);
        }

        $lampiranPath = null;
        $lampiranNama = null;
        if ($request->hasFile('berkas')) {
            $file = $request->file('berkas');
            $lampiranNama = $file->getClientOriginalName();
            $ext = $file->getClientOriginalExtension() ?: 'pdf';
            $base = Str::slug(pathinfo($lampiranNama, PATHINFO_FILENAME)) ?: 'lampiran-absensi';
            $cleanFileName = now()->format('YmdHis') . '_' . Str::limit($base, 60, '') . '.' . $ext;
            $lampiranPath = $file->storeAs('pengaduan', $cleanFileName, 'public');
        }

        $pengaduan = Pengaduan::create([
            'NIP' => $nip,
            'unit_id' => $unitId,
            'presensi_report_id' => $rep->id,
            'periode' => $periodeReq,
            'judul' => $request->judul,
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
        if (!$akun || !$akun->NIP) {
            return response()->json([
                'message' => 'Akses ditolak: Akun Anda belum ditautkan dengan NIP pegawai.',
            ], 403);
        }

        $nip = $akun->NIP;

        $pengaduan = Pengaduan::where('id', $id)
            ->with(['tanggapan.pegawai', 'pegawai'])
            ->first();

        if (!$pengaduan) {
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
            $riwayatStatus[] = [
                'IDRiwayat' => 2,
                'Status' => 'Ditanggapi & Selesai',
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
                'waktu' => Carbon::parse($t->dikirim_at ?: $t->created_at)->translatedFormat('d F Y, H.i') . ' WIB',
                'teks' => $t->isi,
                'lampiran' => $t->lampiran_path ? basename($t->lampiran_path) : null,
                'lampiran_url' => $t->lampiran_path ? url('/storage/' . $t->lampiran_path) : null,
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
                'uraian' => $pengaduan->uraian,
                'status' => $pengaduan->status,
                'langkahSelesai' => $langkahSelesai,
                'lampiran' => $pengaduan->lampiran_path ? url('/storage/' . $pengaduan->lampiran_path) : null,
                'percacapan' => $tanggapanList,
                'tanggapan' => $tanggapanList,
                'riwayat_status' => $riwayatStatus,
                // PascalCase keys
                'IDPengaduan' => $pengaduan->id,
                'NomorPengaduan' => $nomor,
                'TanggalPengaduan' => $tglDiajukanIso,
                'Judul' => $pengaduan->judul,
                'Periode' => $this->formatPeriodeLabel((string) ($pengaduan->periode ?: now()->format('Y-m'))),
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
        if (!$akun || !$akun->NIP) {
            return response()->json([
                'message' => 'Akses ditolak: Akun Anda belum ditautkan dengan NIP pegawai.',
            ], 403);
        }

        $nip = $akun->NIP;

        $pengaduan = Pengaduan::where('id', $id)->first();
        if (!$pengaduan) {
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

        return response()->json([
            'status' => 'success',
            'message' => 'Pesan balasan berhasil dikirim.',
            'data' => [
                'id' => $tanggapan->id,
                'dari' => 'Anda',
                'waktu' => Carbon::now()->translatedFormat('d F Y, H.i') . ' WIB',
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
            'Content-Disposition' => 'inline; filename="' . str_replace('"', '', $fileName) . '"',
        ]);
    }
}
