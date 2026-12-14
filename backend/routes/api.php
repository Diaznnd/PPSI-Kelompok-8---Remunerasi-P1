<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\Bendahara\AmprahController as BendaharaAmprahController;
use App\Http\Controllers\Bendahara\DashboardController as BendaharaDashboardController;
use App\Http\Controllers\Bendahara\PerhitunganController as BendaharaPerhitunganController;
use App\Http\Controllers\Bendahara\RekapitulasiController as BendaharaRekapitulasiController;
use App\Http\Controllers\Bendahara\StatusPengajuanController as BendaharaStatusPengajuanController;
use App\Http\Controllers\Kepegawaian\HukumanDisiplinController as KepegawaianHukumanDisiplinController;
use App\Http\Controllers\Kepegawaian\HukumanDisiplinUjiController;
use App\Http\Controllers\Kepegawaian\ImporPresensiController as KepegawaianImporPresensiController;
use App\Http\Controllers\Kepegawaian\PengaduanKepegawaianController as KepegawaianPengaduanController;
use App\Http\Controllers\Kepegawaian\PengajuanGradePegawaiController as KepegawaianPengajuanGradeController;
use App\Http\Controllers\Kepegawaian\PresensiController as KepegawaianPresensiController;
use App\Http\Controllers\Kepegawaian\StatusPegawaiController as KepegawaianStatusPegawaiController;
use App\Http\Controllers\Kepegawaian\UsulanJabatanController as KepegawaianUsulanJabatanController;
use App\Http\Controllers\NotifikasiController;
use App\Http\Controllers\PengaduanGradeController;
use App\Http\Controllers\Pegawai\PengaduanController as PegawaiPengaduanController;
use App\Http\Controllers\Pegawai\PengajuanGradeController as PegawaiPengajuanGradeController;
use App\Http\Controllers\Pegawai\ProfilController as PegawaiProfilController;
use App\Http\Controllers\Pegawai\SlipController as PegawaiSlipController;
use App\Http\Controllers\PenanggungJawab\ApprovalPresensiController;
use App\Http\Controllers\PeraturanController;
use App\Http\Controllers\PjUnit\HukumanDisiplinController as PjHukumanDisiplinController;
use App\Http\Controllers\PjUnit\PjUnitController;
use App\Http\Controllers\PjUnit\PresensiApprovalController as PjPresensiApprovalController;
use App\Http\Controllers\PjUnit\UsulanJabatanController;
use App\Http\Controllers\PushController;
use App\Http\Controllers\UptRemunerasi\AmprahUniversitasController as UptAmprahUniversitasController;
use App\Http\Controllers\UptRemunerasi\AuditLogController as UptAuditLogController;
use App\Http\Controllers\UptRemunerasi\DashboardController as UptDashboardController;
use App\Http\Controllers\UptRemunerasi\EksporController as UptEksporController;
use App\Http\Controllers\UptRemunerasi\KonfigurasiController as UptKonfigurasiController;
use App\Http\Controllers\UptRemunerasi\LaporanController as UptLaporanController;
use App\Http\Controllers\UptRemunerasi\ManajemenAkunController as UptManajemenAkunController;
use App\Http\Controllers\UptRemunerasi\MasterDataController as UptMasterDataController;
use App\Http\Controllers\UptRemunerasi\MonitoringController as UptMonitoringController;
use App\Http\Controllers\UptRemunerasi\NotifikasiController as UptNotifikasiController;
use App\Http\Controllers\UptRemunerasi\PenerbitanSlipController as UptPenerbitanSlipController;
use App\Http\Controllers\UptRemunerasi\PengesahanP1Controller as UptPengesahanP1Controller;
use App\Http\Controllers\Verifikator\AmprahVerifikatorController as VerifikatorAmprahController;
use App\Http\Controllers\Verifikator\AuditLogVerifikatorController as VerifikatorAuditLogController;
use App\Http\Controllers\Verifikator\DashboardController as VerifikatorDashboardController;
use App\Http\Controllers\Verifikator\PantauStatusController as VerifikatorPantauStatusController;
use App\Http\Controllers\Verifikator\VerifikasiJabatanController as VerifikatorJabatanController;
use App\Http\Controllers\Verifikator\VerifikasiPengajuanController as VerifikatorPengajuanController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:login');
Route::get('/ping', fn () => ['status' => 'ok']);

Route::middleware('auth:sanctum')->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/me', [AuthController::class, 'me']);
    Route::get('/check-ability/{ability}', [AuthController::class, 'checkAbility']);
    Route::put('/update-password', [AuthController::class, 'updatePassword']);
    Route::get('/profil-saya', [PegawaiProfilController::class, 'dataBank']);
    Route::put('/profil-saya', [PegawaiProfilController::class, 'updateDataBank']);

    Route::get('/notifikasi', [NotifikasiController::class, 'index']);
    Route::get('/notifikasi/ringkas', [NotifikasiController::class, 'ringkas']);
    Route::patch('/notifikasi/baca-semua', [NotifikasiController::class, 'markAllAsRead']);
    Route::patch('/notifikasi/{id}/baca', [NotifikasiController::class, 'markAsRead']);
    Route::delete('/notifikasi/{id}', [NotifikasiController::class, 'destroy']);

    Route::get('/push/kunci', [PushController::class, 'kunci']);
    Route::post('/push/langganan', [PushController::class, 'simpan']);
    Route::delete('/push/langganan', [PushController::class, 'hapus']);
    Route::post('/push/uji', [PushController::class, 'uji'])->middleware('throttle:5,1');

    Route::get('/peraturan', [PeraturanController::class, 'index']);

    Route::prefix('pegawai')->middleware('peran:pegawai')->group(function () {
        Route::get('/profil', [PegawaiProfilController::class, 'show']);
        Route::put('/profil', [PegawaiProfilController::class, 'updateDataBank']);
        Route::get('/beranda', [PegawaiProfilController::class, 'beranda']);
        Route::get('/presensi', [PegawaiProfilController::class, 'presensi']);

        Route::get('/slip', [PegawaiSlipController::class, 'index']);
        Route::get('/slip/{id}', [PegawaiSlipController::class, 'show']);
        Route::get('/slip/{id}/pdf', [PegawaiSlipController::class, 'downloadPdf']);
        Route::get('/slip/{id}/absensi-pdf', [PegawaiSlipController::class, 'downloadAbsensiPdf']);

        Route::get('/pengaduan', [PegawaiPengaduanController::class, 'index']);
        Route::post('/pengaduan', [PegawaiPengaduanController::class, 'store']);
        Route::get('/pengaduan/{id}', [PegawaiPengaduanController::class, 'show']);
        Route::get('/pengaduan/{id}/lampiran', [PegawaiPengaduanController::class, 'downloadLampiran']);
        Route::post('/pengaduan/{id}/tanggapan', [PegawaiPengaduanController::class, 'storeTanggapan']);
        Route::post('/pengaduan/{id}/pesan', [PegawaiPengaduanController::class, 'storeTanggapan']);

        Route::get('/kenaikan-grade', [PegawaiPengajuanGradeController::class, 'index']);
        Route::post('/kenaikan-grade', [PegawaiPengajuanGradeController::class, 'store']);
        Route::post('/kenaikan-grade/{id}/batal', [PegawaiPengajuanGradeController::class, 'batal'])->whereNumber('id');
        Route::get('/kenaikan-grade/{id}/dokumen/{dokumenId}', [PegawaiPengajuanGradeController::class, 'dokumen'])->whereNumber(['id', 'dokumenId']);

        Route::get('/pengaduan-grade', [PengaduanGradeController::class, 'index']);
        Route::post('/pengaduan-grade', [PengaduanGradeController::class, 'storePegawai']);
        Route::get('/pengaduan-grade/{id}', [PengaduanGradeController::class, 'show'])->whereNumber('id');
        Route::get('/pengaduan-grade/{id}/lampiran', [PengaduanGradeController::class, 'lampiran'])->whereNumber('id');
    });

    Route::prefix('kepegawaian')->middleware('peran:kepegawaian')->group(function () {
        Route::get('/dashboard', [KepegawaianUsulanJabatanController::class, 'dashboard']);
        Route::get('/acuan-uji-p1', [KepegawaianPengaduanController::class, 'acuanUjiP1']);

        Route::get('/pegawai', [KepegawaianStatusPegawaiController::class, 'index']);
        Route::get('/pegawai/export', [KepegawaianStatusPegawaiController::class, 'exportExcel']);
        Route::post('/pegawai', [KepegawaianStatusPegawaiController::class, 'store']);
        Route::get('/pegawai/{nip}', [KepegawaianStatusPegawaiController::class, 'show']);
        Route::put('/pegawai/{nip}', [KepegawaianStatusPegawaiController::class, 'update']);
        Route::patch('/pegawai/{nip}/nonaktifkan', [KepegawaianStatusPegawaiController::class, 'nonaktifkan']);
        Route::delete('/pegawai/{nip}', [KepegawaianStatusPegawaiController::class, 'nonaktifkan']);
        Route::patch('/pegawai/{nip}/aktifkan', [KepegawaianStatusPegawaiController::class, 'aktifkan']);
        Route::put('/pegawai/{nip}/tugas-belajar', [KepegawaianStatusPegawaiController::class, 'updateStatusTugasBelajar']);

        Route::get('/hukuman', [KepegawaianHukumanDisiplinController::class, 'index']);
        Route::post('/hukuman', [KepegawaianHukumanDisiplinController::class, 'store']);
        Route::put('/hukuman/{id}', [KepegawaianHukumanDisiplinController::class, 'update']);
        Route::post('/hukuman/{id}/batalkan', [KepegawaianHukumanDisiplinController::class, 'batalkan']);
        Route::post('/hukuman/{id}/tinjau-pemulihan', [KepegawaianHukumanDisiplinController::class, 'tinjauPemulihan']);
        if (app()->environment(['local', 'testing'])) {
            Route::post('/hukuman-uji/generate', [HukumanDisiplinUjiController::class, 'generate']);
            Route::delete('/hukuman-uji', [HukumanDisiplinUjiController::class, 'hapus']);
        }
        Route::get('/hukuman/{id}/sk', [KepegawaianHukumanDisiplinController::class, 'sk']);

        Route::get('/presensi', [KepegawaianPresensiController::class, 'index']);
        Route::get('/presensi/arsip', [KepegawaianPresensiController::class, 'arsip']);
        Route::post('/presensi/preview', [KepegawaianPresensiController::class, 'previewImport']);
        Route::post('/presensi/import', [KepegawaianPresensiController::class, 'import']);
        Route::post('/presensi/ajukan-approval', [KepegawaianPresensiController::class, 'ajukanApproval']);
        Route::post('/presensi/batalkan-pengajuan', [KepegawaianPresensiController::class, 'batalkanPengajuan']);
        Route::get('/presensi/template-excel', [KepegawaianPresensiController::class, 'downloadTemplateExcel']);
        Route::put('/presensi/baris-gagal/{reportId}/{barisIndex}', [KepegawaianPresensiController::class, 'koreksiBarisGagal']);
        Route::put('/presensi-bulanan/{id}/harian', [KepegawaianPresensiController::class, 'koreksiHarian']);
        Route::put('/presensi/{nip}', [KepegawaianPresensiController::class, 'koreksiPresensi']);
        Route::get('/presensi/export', [KepegawaianPresensiController::class, 'exportCsv']);
        Route::get('/presensi/export-excel', [KepegawaianPresensiController::class, 'exportExcel']);
        Route::get('/presensi/cetak-pdf', [KepegawaianPresensiController::class, 'cetakPdf']);

        Route::post('/presensi/impor-dosen', [KepegawaianImporPresensiController::class, 'imporDosen']);
        Route::post('/presensi/impor-tendik', [KepegawaianImporPresensiController::class, 'imporTendik']);
        Route::get('/presensi/rekap', [KepegawaianImporPresensiController::class, 'index']);
        Route::get('/presensi/rekap/{report_id}', [KepegawaianImporPresensiController::class, 'show']);
        Route::put('/presensi-bulanan/{id}', [KepegawaianImporPresensiController::class, 'editPresensiBulanan'])->middleware('presensi.lock');
        Route::post('/presensi/{report_id}/ajukan', [KepegawaianImporPresensiController::class, 'ajukanKePJ']);
        Route::post('/presensi/{report_id}/batalkan-pengajuan', [KepegawaianImporPresensiController::class, 'batalkanPengajuan']);
        Route::delete('/presensi/{report_id}', [KepegawaianImporPresensiController::class, 'hapusRekap'])->middleware('presensi.lock');

        Route::get('/pengajuan-grade', [KepegawaianPengajuanGradeController::class, 'index']);
        Route::get('/pengajuan-grade/{id}', [KepegawaianPengajuanGradeController::class, 'show'])->whereNumber('id');
        Route::post('/pengajuan-grade/{id}/teruskan', [KepegawaianPengajuanGradeController::class, 'teruskan'])->whereNumber('id');
        Route::post('/pengajuan-grade/{id}/tolak', [KepegawaianPengajuanGradeController::class, 'tolak'])->whereNumber('id');
        Route::get('/pengajuan-grade/{id}/dokumen/{dokumenId}', [KepegawaianPengajuanGradeController::class, 'dokumen'])->whereNumber(['id', 'dokumenId']);

        Route::get('/usulan', [KepegawaianUsulanJabatanController::class, 'index']);
        Route::post('/usulan', [KepegawaianUsulanJabatanController::class, 'store']);
        Route::get('/usulan/{id}', [KepegawaianUsulanJabatanController::class, 'show']);
        Route::put('/usulan/{id}', [KepegawaianUsulanJabatanController::class, 'update']);
        Route::post('/usulan/{id}', [KepegawaianUsulanJabatanController::class, 'update']);
        Route::post('/usulan/{id}/ajukan-ulang', [KepegawaianUsulanJabatanController::class, 'update']);
        Route::post('/usulan/{id}/terima-mutasi', [KepegawaianUsulanJabatanController::class, 'terimaMutasi']);
        Route::post('/usulan/{id}/tolak-mutasi', [KepegawaianUsulanJabatanController::class, 'tolakMutasi']);
        Route::delete('/usulan/{id}', [KepegawaianUsulanJabatanController::class, 'destroy']);
        Route::post('/usulan/{id}/dokumen', [KepegawaianUsulanJabatanController::class, 'uploadDokumen']);
        Route::get('/dokumen/{dokumenId}', [KepegawaianUsulanJabatanController::class, 'downloadDokumen']);
        Route::get('/dokumen/{dokumenId}/download', [KepegawaianUsulanJabatanController::class, 'downloadDokumen']);
        Route::get('/jabatan/list', [KepegawaianUsulanJabatanController::class, 'listJabatan']);

        Route::get('/pengaduan', [KepegawaianPengaduanController::class, 'index']);
        Route::get('/pengaduan/{id}', [KepegawaianPengaduanController::class, 'show']);
        Route::get('/pengaduan/{id}/lampiran', [KepegawaianPengaduanController::class, 'downloadLampiran']);
        Route::post('/pengaduan/{id}/tanggapi', [KepegawaianPengaduanController::class, 'tanggapi']);
        Route::post('/pengaduan/{id}/tanggapan', [KepegawaianPengaduanController::class, 'tanggapi']);

        Route::get('/pengaduan-grade', [PengaduanGradeController::class, 'index']);
        Route::get('/pengaduan-grade/{id}', [PengaduanGradeController::class, 'show'])->whereNumber('id');
        Route::get('/pengaduan-grade/{id}/lampiran', [PengaduanGradeController::class, 'lampiran'])->whereNumber('id');
        Route::post('/pengaduan-grade/{id}/verifikasi', [PengaduanGradeController::class, 'verifikasiKepegawaian'])->whereNumber('id');
        Route::post('/pengaduan-grade/{id}/tolak', [PengaduanGradeController::class, 'tolakKepegawaian'])->whereNumber('id');
    });

    Route::prefix('pj-unit')->middleware('peran:penanggung_jawab')->group(function () {
        Route::get('/dashboard', [PjUnitController::class, 'dashboard']);
        Route::get('/pegawai', [PjUnitController::class, 'pegawai']);
        Route::get('/status', [PjUnitController::class, 'statusPengajuan']);
        Route::get('/amprah', [PjUnitController::class, 'amprahIndex']);
        Route::get('/amprah/{id}', [PjUnitController::class, 'amprahShow']);
        Route::get('/amprah/{id}/excel', [PjUnitController::class, 'amprahExcel']);
        Route::get('/ekspor-excel', [PjUnitController::class, 'eksporExcel']);
        Route::get('/lembar-verifikasi/{id}', [PjUnitController::class, 'lembarVerifikasi']);
        Route::get('/lembar-verifikasi/{id}/pdf', [PjUnitController::class, 'exportLembarVerifikasiPdf']);
        Route::get('/rekapitulasi', [PjUnitController::class, 'rekapitulasi']);
        Route::get('/rekapitulasi/export', [PjUnitController::class, 'exportRekapitulasi']);

        Route::get('/approval-presensi', [ApprovalPresensiController::class, 'index']);
        Route::get('/approval-presensi/{id}', [ApprovalPresensiController::class, 'show']);
        Route::post('/approval-presensi/{id}/approve', [ApprovalPresensiController::class, 'approve']);
        Route::post('/approval-presensi/{id}/reject', [ApprovalPresensiController::class, 'reject']);

        Route::get('/presensi', [PjPresensiApprovalController::class, 'index']);
        Route::get('/presensi/{report_id}', [PjPresensiApprovalController::class, 'show']);
        Route::post('/presensi/{report_id}/setujui', [PjPresensiApprovalController::class, 'setujui']);
        Route::post('/presensi/{report_id}/kembalikan', [PjPresensiApprovalController::class, 'kembalikan']);

        Route::get('/usulan-jabatan', [UsulanJabatanController::class, 'index']);
        Route::get('/usulan-jabatan/{id}', [UsulanJabatanController::class, 'show']);
        Route::get('/usulan-jabatan/{id}/dokumen/{dokumenId}', [UsulanJabatanController::class, 'dokumen']);
        Route::post('/usulan-jabatan/{id}/setujui', [UsulanJabatanController::class, 'setujui']);
        Route::post('/usulan-jabatan/{id}/tolak', [UsulanJabatanController::class, 'tolak']);

        Route::get('/hukuman-disiplin', [PjHukumanDisiplinController::class, 'index']);
        Route::get('/hukuman-disiplin/{id}', [PjHukumanDisiplinController::class, 'show']);
        Route::get('/hukuman-disiplin/{id}/sk', [PjHukumanDisiplinController::class, 'sk']);
        Route::post('/hukuman-disiplin/{id}/setujui', [PjHukumanDisiplinController::class, 'setujui']);
        Route::post('/hukuman-disiplin/{id}/tolak', [PjHukumanDisiplinController::class, 'tolak']);

        Route::get('/pengaduan-grade', [PengaduanGradeController::class, 'index']);
        Route::get('/pengaduan-grade/{id}', [PengaduanGradeController::class, 'show'])->whereNumber('id');
        Route::get('/pengaduan-grade/{id}/lampiran', [PengaduanGradeController::class, 'lampiran'])->whereNumber('id');

        Route::match(['post', 'put', 'patch', 'delete'], '/pegawai/{any?}', [PjUnitController::class, 'rejectWriteAction'])->where('any', '.*');
        Route::match(['post', 'put', 'patch', 'delete'], '/status/{any?}', [PjUnitController::class, 'rejectWriteAction'])->where('any', '.*');
        Route::match(['post', 'put', 'patch', 'delete'], '/rekapitulasi/{any?}', [PjUnitController::class, 'rejectWriteAction'])->where('any', '.*');
        Route::match(['post', 'put', 'patch', 'delete'], '/{any?}', [PjUnitController::class, 'rejectWriteAction'])->where('any', '.*');
    });

    Route::prefix('bendahara')->middleware('peran:bendahara')->group(function () {
        Route::get('/dashboard', [BendaharaDashboardController::class, 'index']);
        Route::get('/kesiapan', [BendaharaPerhitunganController::class, 'kesiapan']);
        Route::post('/hitung', [BendaharaPerhitunganController::class, 'hitung']);
        Route::get('/pratinjau', [BendaharaPerhitunganController::class, 'pratinjau']);
        Route::get('/ekspor-excel', [BendaharaPerhitunganController::class, 'eksporExcel']);
        Route::post('/ajukan', [BendaharaPerhitunganController::class, 'ajukan']);
        Route::get('/status', [BendaharaStatusPengajuanController::class, 'index']);
        Route::get('/lembar-verifikasi/{id}', [BendaharaStatusPengajuanController::class, 'lembarVerifikasi']);
        Route::get('/lembar-verifikasi/{id}/pdf', [BendaharaStatusPengajuanController::class, 'exportLembarVerifikasiPdf']);
        Route::get('/amprah', [BendaharaAmprahController::class, 'index']);
        Route::get('/amprah/{id}', [BendaharaAmprahController::class, 'show']);
        Route::get('/amprah/{id}/excel', [BendaharaAmprahController::class, 'excel']);
        Route::get('/rekapitulasi', [BendaharaRekapitulasiController::class, 'index']);

        Route::get('/pengaduan-grade', [PengaduanGradeController::class, 'index']);
        Route::get('/pengaduan-grade/{id}', [PengaduanGradeController::class, 'show'])->whereNumber('id');
        Route::get('/pengaduan-grade/{id}/lampiran', [PengaduanGradeController::class, 'lampiran'])->whereNumber('id');
        Route::get('/pengaduan-grade/{id}/simulasi', [PengaduanGradeController::class, 'simulasiBendahara'])->whereNumber('id');
        Route::post('/pengaduan-grade/{id}/hitung', [PengaduanGradeController::class, 'hitungDanTeruskanBendahara'])->whereNumber('id');
    });

    Route::prefix('verifikator')->middleware('peran:verifikator')->group(function () {
        Route::get('/dashboard', [VerifikatorDashboardController::class, 'index']);
        Route::get('/beranda', [VerifikatorDashboardController::class, 'index']);

        Route::get('/pengajuan', [VerifikatorPengajuanController::class, 'index']);
        Route::get('/hukuman-disiplin/{id}/sk', [VerifikatorPengajuanController::class, 'skHukumanDisiplin']);
        Route::get('/pengajuan/{id}', [VerifikatorPengajuanController::class, 'show']);
        Route::post('/pengajuan/{id}/setujui', [VerifikatorPengajuanController::class, 'setujui']);
        Route::post('/pengajuan/{id}/verifikasi', [VerifikatorPengajuanController::class, 'setujui']);
        Route::post('/pengajuan/{id}/kembalikan', [VerifikatorPengajuanController::class, 'kembalikan']);

        Route::get('/jabatan', [VerifikatorJabatanController::class, 'index']);
        Route::get('/usulan', [VerifikatorJabatanController::class, 'index']);
        Route::get('/jabatan/{id}', [VerifikatorJabatanController::class, 'show']);
        Route::get('/usulan/{id}', [VerifikatorJabatanController::class, 'show']);
        Route::get('/dokumen/{dokumenId}', [VerifikatorJabatanController::class, 'previewDokumen']);

        Route::get('/status', [VerifikatorPantauStatusController::class, 'index']);

        Route::get('/amprah/{id}', [VerifikatorAmprahController::class, 'show']);
        Route::get('/amprah/{id}/excel', [VerifikatorAmprahController::class, 'excel']);

        Route::get('/audit', [VerifikatorAuditLogController::class, 'index']);
        Route::get('/audit-log', [VerifikatorAuditLogController::class, 'index']);

        Route::get('/pengaduan-grade', [PengaduanGradeController::class, 'index']);
        Route::get('/pengaduan-grade/{id}', [PengaduanGradeController::class, 'show'])->whereNumber('id');
        Route::get('/pengaduan-grade/{id}/lampiran', [PengaduanGradeController::class, 'lampiran'])->whereNumber('id');
        Route::post('/pengaduan-grade/{id}/verifikasi', [PengaduanGradeController::class, 'verifikasiVerifikator'])->whereNumber('id');
        Route::post('/pengaduan-grade/{id}/kembalikan', [PengaduanGradeController::class, 'kembalikanVerifikator'])->whereNumber('id');
    });

    Route::prefix('upt-remunerasi')->middleware('peran:upt_remunerasi')->group(function () {
        Route::get('/dashboard', [UptDashboardController::class, 'index']);

Route::get('/pengesahan', [UptPengesahanP1Controller::class, 'index']);
        Route::get('/pengesahan/{id}', [UptPengesahanP1Controller::class, 'detail']);
        Route::post('/pengesahan/{id}/sahkan', [UptPengesahanP1Controller::class, 'sahkan']);
        Route::get('/pengesahan/{id}/lembar-verifikasi', [UptPengesahanP1Controller::class, 'lembarVerifikasi']);
        Route::get('/pengesahan/{id}/lembar-verifikasi/pdf', [UptPengesahanP1Controller::class, 'exportLembarVerifikasiPdf']);

        Route::get('/penerbitan-slip', [UptPenerbitanSlipController::class, 'index']);
        Route::post('/penerbitan-slip/{pengajuanId}/terbitkan', [UptPenerbitanSlipController::class, 'terbitkan']);

        Route::get('/amprah', [UptAmprahUniversitasController::class, 'index']);
        Route::get('/amprah/{id}', [UptAmprahUniversitasController::class, 'show']);
        Route::get('/amprah/{id}/excel', [UptAmprahUniversitasController::class, 'downloadExcel']);

        Route::get('/master/unit', [UptMasterDataController::class, 'listUnits']);
        Route::post('/master/unit', [UptMasterDataController::class, 'storeUnit']);
        Route::put('/master/unit/{id}', [UptMasterDataController::class, 'updateUnit']);
        Route::patch('/master/unit/{id}/status', [UptMasterDataController::class, 'toggleUnitStatus']);

        Route::get('/master/grade', [UptMasterDataController::class, 'listGrades']);
        Route::put('/master/grade/{id}', [UptMasterDataController::class, 'updateGrade']);
        Route::patch('/master/grade/{id}/toggle', [UptMasterDataController::class, 'toggleGradeStatus']);

        Route::get('/master/parameter', [UptMasterDataController::class, 'listParameters']);
        Route::put('/master/parameter/{id}', [UptMasterDataController::class, 'updateParameter']);

        Route::get('/master/pegawai', [UptMasterDataController::class, 'listPegawai']);

        Route::get('/akun', [UptManajemenAkunController::class, 'index']);
        Route::post('/akun', [UptManajemenAkunController::class, 'store']);
        Route::post('/akun/penugasan-unit', [UptManajemenAkunController::class, 'assignUnitRole']);
        Route::post('/akun/penugasan-sistem', [UptManajemenAkunController::class, 'manageSystemRole']);
        Route::put('/akun/{id}', [UptManajemenAkunController::class, 'update']);
        Route::patch('/akun/{id}/status', [UptManajemenAkunController::class, 'toggleStatus']);
        Route::post('/akun/{id}/reset-password', [UptManajemenAkunController::class, 'resetPassword']);

        Route::get('/audit-log', [UptAuditLogController::class, 'index']);

        Route::get('/monitoring/status', [UptMonitoringController::class, 'statusPengajuan']);
        Route::get('/monitoring/usulan-jabatan', [UptMonitoringController::class, 'usulanJabatan']);
        Route::get('/monitoring/timeline/{pengajuanId}', [UptMonitoringController::class, 'timelinePengajuan']);
        Route::get('/monitoring/kinerja-bendahara', [UptMonitoringController::class, 'kinerjaBendahara']);
        Route::get('/monitoring/alerts', [UptMonitoringController::class, 'alerts']);

        Route::get('/laporan/rekapitulasi', [UptLaporanController::class, 'rekapitulasiUniversitas']);
        Route::get('/laporan/rekapitulasi/excel', [UptLaporanController::class, 'eksporRekapitulasiExcel']);
        Route::get('/laporan/distribusi-grade', [UptLaporanController::class, 'distribusiGrade']);
        Route::get('/laporan/tren', [UptLaporanController::class, 'trenRemunerasi']);
        Route::get('/laporan/keterlambatan', [UptLaporanController::class, 'laporanKeterlambatan']);

        Route::get('/notifikasi', [UptNotifikasiController::class, 'index']);
        Route::patch('/notifikasi/{id}/baca', [UptNotifikasiController::class, 'markAsRead']);
        Route::patch('/notifikasi/baca-semua', [UptNotifikasiController::class, 'markAllAsRead']);
        Route::delete('/notifikasi/{id}', [UptNotifikasiController::class, 'destroy']);
        Route::post('/notifikasi/broadcast', [UptNotifikasiController::class, 'broadcast']);

        Route::get('/ekspor/rekapitulasi-csv', [UptEksporController::class, 'eksporRekapitulasiCSV']);
        Route::get('/ekspor/detail-pegawai-csv', [UptEksporController::class, 'eksporDetailPegawaiCSV']);
        Route::get('/ekspor/data-excel', [UptEksporController::class, 'dataEksporExcel']);

        Route::get('/konfigurasi', [UptKonfigurasiController::class, 'index']);
        Route::get('/konfigurasi/periode', [UptKonfigurasiController::class, 'daftarPeriode']);
        Route::post('/konfigurasi/periode', [UptKonfigurasiController::class, 'bukaPeriodeBaru']);
        Route::put('/konfigurasi/periode/{kode}/jadwal', [UptKonfigurasiController::class, 'updateJadwalPeriode']);
        Route::put('/konfigurasi/periode-aktif', [UptKonfigurasiController::class, 'updatePeriodeAktif']);
        Route::post('/konfigurasi/kunci-periode', [UptKonfigurasiController::class, 'kunciPeriode']);
        Route::put('/konfigurasi/batas-pengajuan', [UptKonfigurasiController::class, 'updateBatasPengajuan']);
        Route::put('/konfigurasi/mode-sistem', [UptKonfigurasiController::class, 'toggleModeSistem']);
        Route::put('/konfigurasi/fitur', [UptKonfigurasiController::class, 'toggleFitur']);
        Route::put('/konfigurasi/parameter-batch', [UptKonfigurasiController::class, 'updateParameterBatch']);
        Route::post('/konfigurasi/backup', [UptKonfigurasiController::class, 'backup']);
        Route::get('/konfigurasi/dokumen', [UptKonfigurasiController::class, 'dokumen']);
        Route::put('/konfigurasi/dokumen', [UptKonfigurasiController::class, 'updateDokumen']);
        Route::get('/konfigurasi/dokumen/template/{kode}', [UptKonfigurasiController::class, 'unduhTemplate']);

        Route::get('/pengaduan-grade', [PengaduanGradeController::class, 'index']);
        Route::get('/pengaduan-grade/{id}', [PengaduanGradeController::class, 'show'])->whereNumber('id');
        Route::get('/pengaduan-grade/{id}/lampiran', [PengaduanGradeController::class, 'lampiran'])->whereNumber('id');
    });

    Route::prefix('pengajuan')->group(function () {
        Route::post('/', function (Request $request) {
            return ['message' => 'Pengajuan created'];
        })->middleware('ability:pengajuan:create');

        Route::get('/', function (Request $request) {
            return ['message' => 'List all pengajuan'];
        })->middleware('ability:pengajuan:read-all,pengajuan:read-unit');

        Route::get('/own', function (Request $request) {
            return ['message' => 'List own pengajuan'];
        })->middleware('ability:pengajuan:read-own');

        Route::post('/{id}/verify', function (Request $request, $id) {
            return ['message' => "Pengajuan {$id} verified"];
        })->middleware('ability:pengajuan:verify');

        Route::post('/{id}/approve', function (Request $request, $id) {
            return ['message' => "Pengajuan {$id} approved"];
        })->middleware('ability:pengajuan:approve,pengajuan:approve-unit,pengajuan:approve-final');

        Route::post('/{id}/reject', function (Request $request, $id) {
            return ['message' => "Pengajuan {$id} rejected"];
        })->middleware('ability:pengajuan:reject,pengajuan:reject-unit');
    });

    Route::prefix('manajemen-pegawai')->group(function () {
        Route::get('/', fn () => ['message' => 'List pegawai'])->middleware('ability:pegawai:read-all,pegawai:read-unit');
        Route::post('/', fn () => ['message' => 'Create pegawai'])->middleware('ability:pegawai:create');
        Route::put('/{id}', fn ($id) => ['message' => "Update pegawai {$id}"])->middleware('ability:pegawai:update');
    });

    Route::prefix('laporan')->group(function () {
        Route::get('/', fn () => ['message' => 'List laporan'])->middleware('ability:laporan:read-all,laporan:read-unit');
        Route::post('/generate', fn () => ['message' => 'Generate laporan'])->middleware('ability:laporan:generate');
    });

    Route::prefix('pengaturan')->group(function () {
        Route::get('/', fn () => ['message' => 'Get pengaturan'])->middleware('ability:pengaturan:manage');
        Route::put('/', fn () => ['message' => 'Update pengaturan'])->middleware('ability:pengaturan:manage');
    });
});
