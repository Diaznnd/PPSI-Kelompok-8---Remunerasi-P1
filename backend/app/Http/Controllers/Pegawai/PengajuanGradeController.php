<?php

namespace App\Http\Controllers\Pegawai;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\DokumenPendukung;
use App\Models\Jabatan;
use App\Models\Pegawai;
use App\Models\PegawaiJabatanPengelola;
use App\Models\UsulanJabatan;
use App\Services\JabatanP1Service;
use App\Services\NotifikasiService;
use App\Services\PengajuanGradeService;
use App\Services\StatusKepegawaianService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Pengajuan perubahan jabatan (fungsional / pengelola) oleh pegawai sendiri, dikirim ke Kepegawaian Unit.
 */
class PengajuanGradeController extends Controller
{
    public function __construct(private PengajuanGradeService $layanan) {}

    private function pegawai(Request $request): Pegawai
    {
        return Pegawai::where('NIP', $request->user()?->NIP)->firstOrFail();
    }

    public function index(Request $request): JsonResponse
    {
        $pegawai = $this->pegawai($request);
        $info = fn (?Jabatan $j) => $j ? [
            'id' => $j->id,
            'nama' => $j->nama_jabatan,
            'grade' => $j->grade?->kode_grade,
            'nilai' => (float) ($j->grade?->nilai ?? 0),
        ] : null;

        $pengajuan = UsulanJabatan::where('NIP', $pegawai->NIP)
            ->where('sumber', 'pegawai')
            ->latest('id')
            ->get()
            ->map(fn (UsulanJabatan $u) => $this->layanan->format($u))
            ->values();

        $pengelola = JabatanP1Service::pengelolaAktif($pegawai)->map(fn (PegawaiJabatanPengelola $r) => [
            'id' => $r->id,
            'nama' => $r->jabatan->nama_jabatan,
            'grade' => $r->jabatan->grade?->kode_grade,
            'nilai' => (float) ($r->jabatan->grade?->nilai ?? 0),
            'nomor_sk' => $r->nomor_sk,
            'tmt_mulai' => $r->tmt_mulai?->format('Y-m-d'),
            'tmt_selesai' => $r->tmt_selesai?->format('Y-m-d'),
        ])->values();

        return response()->json([
            'jenis_pegawai' => $this->layanan->jenisPegawai($pegawai),
            'status_kepegawaian' => [
                'kode' => StatusKepegawaianService::kode($pegawai->status_kepegawaian),
                'label' => StatusKepegawaianService::label($pegawai),
                'persen_p1' => StatusKepegawaianService::persenP1($pegawai),
            ],
            'aturan_status' => $this->layanan->aturanStatus($pegawai),
            'sumber_resmi' => $this->layanan->sumberResmi($pegawai),
            'batas_tanggal' => JabatanP1Service::batasTanggal(),
            'jabatan_fungsional' => $info(JabatanP1Service::jabatanFungsional($pegawai)),
            'jabatan_pengelola' => $pengelola,
            'jabatan_p1' => $info($this->layanan->jabatanSaatIni($pegawai)),
            'opsi' => [
                PengajuanGradeService::JENIS_FUNGSIONAL => $this->layanan->opsiFungsional($pegawai)->map($info)->values(),
                PengajuanGradeService::JENIS_PENGANGKATAN => $this->layanan->opsiPengelola($pegawai)->map($info)->values(),
            ],
            'ada_proses' => $pengajuan->contains(fn ($p) => in_array($p['status'], ['diajukan_pegawai', 'menunggu_pj', 'disetujui_pj'], true)),
            'data' => $pengajuan,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $pegawai = $this->pegawai($request);
        $jenis = (string) $request->input('jenis');
        $berakhir = $jenis === PengajuanGradeService::JENIS_BERAKHIR;
        $fungsional = $jenis === PengajuanGradeService::JENIS_FUNGSIONAL;

        $opsiId = match ($jenis) {
            PengajuanGradeService::JENIS_FUNGSIONAL => $this->layanan->opsiFungsional($pegawai)->pluck('id')->all(),
            PengajuanGradeService::JENIS_PENGANGKATAN => $this->layanan->opsiPengelola($pegawai)->pluck('id')->all(),
            default => [],
        };
        $pengelolaId = JabatanP1Service::pengelolaBelumDiakhiri($pegawai)->pluck('id')->all();

        $ditolakStatus = $this->layanan->aturanStatus($pegawai)[$jenis] ?? null;
        if ($ditolakStatus !== null) {
            return response()->json(['message' => $ditolakStatus, 'errors' => ['jenis' => [$ditolakStatus]]], 422);
        }
        $labelTanggal = $berakhir ? 'TMT berakhirnya jabatan' : 'Tanggal SPMT';

        $data = $request->validate([
            'jenis' => ['required', Rule::in(array_keys(PengajuanGradeService::LABEL_JENIS))],
            'jabatan_id' => [Rule::requiredIf(! $berakhir), 'nullable', 'integer', Rule::in($opsiId)],
            'pengelola_id' => [Rule::requiredIf($berakhir), 'nullable', 'integer', Rule::in($pengelolaId)],
            'nomor_sk' => ['required', 'string', 'max:100'],
            'nomor_pak' => ['nullable', 'string', 'max:100'],
            'tanggal_berlaku' => ['required', 'date'],
            'alasan' => ['nullable', 'string', 'max:2000'],
            'dokumen_sk' => ['required', 'file', 'mimes:pdf', 'max:5120'],
            'dokumen_spmt' => [Rule::requiredIf(! $berakhir), 'nullable', 'file', 'mimes:pdf', 'max:5120'],
            'dokumen_pak' => ['nullable', 'file', 'mimes:pdf', 'max:5120'],
        ], [
            'jenis.required' => 'Jenis pengajuan wajib dipilih.',
            'jenis.in' => 'Jenis pengajuan tidak dikenal.',
            'jabatan_id.required' => 'Jabatan tujuan wajib dipilih.',
            'jabatan_id.in' => $fungsional
                ? 'Jabatan fungsional tujuan harus sesuai jenis pegawai Anda dan satu jenjang/grade di atas jabatan fungsional saat ini.'
                : 'Jabatan pengelola harus sesuai jenis pegawai Anda dan belum sedang Anda jabat.',
            'pengelola_id.required' => 'Pilih jabatan pengelola yang berakhir.',
            'pengelola_id.in' => 'Jabatan pengelola yang dipilih tidak sedang Anda jabat atau sudah diajukan berakhir.',
            'nomor_sk.required' => 'Nomor SK wajib diisi.',
            'tanggal_berlaku.required' => "{$labelTanggal} wajib diisi.",
            'dokumen_sk.required' => 'Berkas SK wajib diunggah.',
            'dokumen_sk.mimes' => 'Berkas SK harus berformat PDF.',
            'dokumen_sk.max' => 'Ukuran berkas SK maksimal 5 MB.',
            'dokumen_spmt.required' => 'Surat Pernyataan Melaksanakan Tugas (SPMT) wajib diunggah (Pasal 16 ayat 4).',
            'dokumen_spmt.mimes' => 'Berkas SPMT harus berformat PDF.',
            'dokumen_spmt.max' => 'Ukuran berkas SPMT maksimal 5 MB.',
            'dokumen_pak.mimes' => 'Berkas PAK harus berformat PDF.',
            'dokumen_pak.max' => 'Ukuran berkas PAK maksimal 5 MB.',
        ]);

        $masihProses = UsulanJabatan::where('NIP', $pegawai->NIP)
            ->whereIn('status', ['diajukan', 'diajukan_pegawai', 'menunggu_pj', 'disetujui_pj', 'menunggu_kepegawaian_tujuan'])
            ->exists();
        if ($masihProses) {
            return response()->json([
                'message' => 'Masih ada pengajuan/usulan jabatan Anda yang sedang diproses.',
                'errors' => ['jenis' => ['Tunggu hingga pengajuan sebelumnya selesai diproses.']],
            ], 422);
        }

        $barisBerakhir = $berakhir ? PegawaiJabatanPengelola::with('jabatan.grade')->findOrFail($data['pengelola_id']) : null;
        if ($barisBerakhir?->tmt_mulai && Carbon::parse($data['tanggal_berlaku'])->lt($barisBerakhir->tmt_mulai)) {
            return response()->json([
                'message' => 'TMT berakhir tidak boleh sebelum TMT mulai menjabat.',
                'errors' => ['tanggal_berlaku' => ['TMT berakhir tidak boleh sebelum '.$barisBerakhir->tmt_mulai->translatedFormat('d F Y').'.']],
            ], 422);
        }

        [$jabatanLamaId, $jabatanBaruId] = match ($jenis) {
            PengajuanGradeService::JENIS_FUNGSIONAL => [JabatanP1Service::jabatanFungsional($pegawai)?->id, (int) $data['jabatan_id']],
            PengajuanGradeService::JENIS_PENGANGKATAN => [$this->layanan->jabatanSaatIni($pegawai)?->id, (int) $data['jabatan_id']],
            default => [$barisBerakhir->jabatan_id, $this->layanan->jabatanSetelahBerakhir($pegawai, $barisBerakhir)?->id],
        };

        $akun = $request->user();
        $usulan = DB::transaction(function () use ($data, $jenis, $pegawai, $akun, $request, $jabatanLamaId, $jabatanBaruId, $barisBerakhir) {
            $sk = $this->layanan->simpanDokumen($request->file('dokumen_sk'), $akun->id, 'SK');
            $spmt = $request->hasFile('dokumen_spmt') ? $this->layanan->simpanDokumen($request->file('dokumen_spmt'), $akun->id, 'SPMT') : null;
            $pak = $jenis === PengajuanGradeService::JENIS_FUNGSIONAL && $request->hasFile('dokumen_pak')
                ? $this->layanan->simpanDokumen($request->file('dokumen_pak'), $akun->id, 'PAK')
                : null;

            $usulan = new UsulanJabatan([
                'dokumen_id' => $sk->id,
                'dokumen_spmt_id' => $spmt?->id,
                'dokumen_pak_id' => $pak?->id,
                'akun_id' => $akun->id,
                'NIP' => $pegawai->NIP,
                'unit_id' => $pegawai->unit_id,
                'effective_unit_id' => $pegawai->unit_id,
                'jabatan_lama_id' => $jabatanLamaId,
                'jabatan_id' => $jabatanBaruId,
                'pengelola_berakhir_id' => $barisBerakhir?->id,
                'nomor_urutan' => (int) UsulanJabatan::whereYear('created_at', now()->year)->max('nomor_urutan') + 1,
                'tanggal_berlaku' => $data['tanggal_berlaku'],
                'alasan' => $data['alasan'] ?? PengajuanGradeService::LABEL_JENIS[$jenis].'.',
                'status' => 'diajukan_pegawai',
                'jenis_perubahan' => $jenis,
                'sumber' => 'pegawai',
                'nomor_sk' => $data['nomor_sk'],
                'nomor_pak' => $jenis === PengajuanGradeService::JENIS_FUNGSIONAL ? ($data['nomor_pak'] ?? null) : null,
                'diajukan_at' => now(),
            ]);
            $this->layanan->catatJejak($usulan, 'Diajukan Pegawai', "{$pegawai->nama} (Pegawai)");
            $usulan->save();

            AuditLog::create([
                'NIP' => $pegawai->NIP,
                'unit_id' => $pegawai->unit_id,
                'aksi' => 'Ajukan Perubahan Jabatan (Pegawai)',
                'objek_type' => 'UsulanJabatan',
                'objek_id' => $usulan->id,
                'nilai_sesudah' => [
                    'jenis' => $jenis,
                    'jabatan_id' => $usulan->jabatan_id,
                    'pengelola_berakhir_id' => $usulan->pengelola_berakhir_id,
                    'nomor_sk' => $usulan->nomor_sk,
                    'status' => $usulan->status,
                ],
                'dicatat_at' => now(),
            ]);

            return $usulan;
        });

        $label = PengajuanGradeService::LABEL_JENIS[$jenis];
        NotifikasiService::kirimKeRole(
            'kepegawaian',
            (int) $pegawai->unit_id,
            'Pengajuan Pegawai: '.$label,
            "{$pegawai->nama} ({$pegawai->NIP}) mengajukan {$label} (SK {$usulan->nomor_sk}). Cocokkan ke {$this->layanan->sumberResmi($pegawai)} lalu teruskan ke PJ Unit."
        );

        return response()->json([
            'message' => 'Pengajuan terkirim ke Kepegawaian Unit.',
            'data' => $this->layanan->format($usulan->fresh()),
        ], 201);
    }

    /**
     * Pegawai membatalkan pengajuan yang belum diteruskan Kepegawaian.
     */
    public function batal(Request $request, int $id): JsonResponse
    {
        $pegawai = $this->pegawai($request);
        $usulan = UsulanJabatan::where('NIP', $pegawai->NIP)->where('sumber', 'pegawai')->findOrFail($id);

        if ($usulan->status !== 'diajukan_pegawai') {
            return response()->json(['message' => 'Pengajuan yang sudah diproses Kepegawaian tidak dapat dibatalkan.'], 422);
        }

        $usulan->status = 'dibatalkan';
        $this->layanan->catatJejak($usulan, 'Dibatalkan Pegawai', "{$pegawai->nama} (Pegawai)");
        $usulan->save();

        NotifikasiService::kirimKeRole(
            'kepegawaian',
            (int) $pegawai->unit_id,
            'Pengajuan Pegawai Dibatalkan',
            "{$pegawai->nama} ({$pegawai->NIP}) membatalkan pengajuan jabatan/grade (SK {$usulan->nomor_sk})."
        );

        return response()->json(['message' => 'Pengajuan dibatalkan.', 'data' => $this->layanan->format($usulan)]);
    }

    public function dokumen(Request $request, int $id, int $dokumenId): BinaryFileResponse|JsonResponse
    {
        $pegawai = $this->pegawai($request);
        $usulan = UsulanJabatan::where('NIP', $pegawai->NIP)->findOrFail($id);

        if (! in_array($dokumenId, [(int) $usulan->dokumen_id, (int) $usulan->dokumen_spmt_id, (int) $usulan->dokumen_pak_id], true)) {
            return response()->json(['message' => 'Dokumen tidak ditemukan.'], 404);
        }

        $dok = DokumenPendukung::findOrFail($dokumenId);
        if (! Storage::disk('public')->exists($dok->file_path)) {
            return response()->json(['message' => 'Berkas tidak ditemukan.'], 404);
        }

        return response()->file(Storage::disk('public')->path($dok->file_path), [
            'Content-Disposition' => 'inline; filename="'.str_replace('"', '', (string) $dok->nama_file).'"',
        ]);
    }
}
