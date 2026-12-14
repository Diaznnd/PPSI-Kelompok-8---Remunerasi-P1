<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <title>Rekapitulasi Presensi &amp; Cuti Pegawai — {{ $periode }}</title>
  <style>
    @page { size: a4 landscape; margin: 14mm 15mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
      font-size: 9pt;
      color: #111827;
      margin: 0;
      padding: 0;
      line-height: 1.4;
    }
    .kop-table { width: 100%; border-collapse: collapse; }
    .kop-logo { width: 74px; vertical-align: middle; text-align: center; padding-right: 12px; }
    .kop-logo img { width: 64px; height: auto; }
    .kop-text { text-align: center; vertical-align: middle; }
    .kop-1 { font-size: 9.5pt; font-weight: bold; text-transform: uppercase; color: #1f2937; }
    .kop-2 { font-size: 13.5pt; font-weight: bold; color: #065f46; letter-spacing: 0.6px; }
    .kop-3 { font-size: 10pt; font-weight: bold; text-transform: uppercase; color: #111827; }
    .kop-4 { font-size: 8pt; color: #4b5563; }
    .garis-kop { border-bottom: 2.5px solid #065f46; margin: 8px 0 12px 0; }
    .judul-wrap { text-align: center; margin-bottom: 12px; }
    .judul { font-size: 11.5pt; font-weight: bold; text-transform: uppercase; color: #065f46; margin: 0; }
    .subjudul { font-size: 8.5pt; color: #4b5563; margin-top: 2px; }
    table.meta { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
    table.meta td { padding: 3px 6px; font-size: 8.5pt; vertical-align: top; }
    table.meta td.lbl { width: 14%; font-weight: bold; color: #374151; }
    table.meta td.sep { width: 2%; }
    table.meta td.val { width: 34%; color: #111827; }
    table.grid { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
    table.grid th {
      background: #065f46;
      color: #ffffff;
      border: 1px solid #044e3b;
      padding: 6px 5px;
      font-size: 8pt;
      text-align: center;
      font-weight: bold;
    }
    table.grid td {
      border: 1px solid #d1d5db;
      padding: 5px;
      font-size: 8pt;
      vertical-align: middle;
    }
    table.grid tbody tr:nth-child(even) { background: #f9fafb; }
    .tc { text-align: center; }
    .tl { text-align: left; }
    .badge-valid { background: #ecfdf5; color: #065f46; padding: 2px 6px; border-radius: 3px; font-weight: bold; font-size: 7.5pt; }
    .badge-warn { background: #fffbeb; color: #92400e; padding: 2px 6px; border-radius: 3px; font-weight: bold; font-size: 7.5pt; }
    .badge-bad { background: #fef2f2; color: #991b1b; padding: 2px 6px; border-radius: 3px; font-weight: bold; font-size: 7.5pt; }
    .summary-box {
      background: #ecfdf5;
      border: 1px solid #a7f3d0;
      padding: 6px 10px;
      font-size: 8.5pt;
      font-weight: bold;
      color: #065f46;
      margin-bottom: 16px;
    }
    .ttd-wrap { width: 100%; border-collapse: collapse; margin-top: 8px; }
    .ttd-spacer { width: 65%; }
    .ttd-box { width: 35%; text-align: center; font-size: 8.5pt; }
    .ttd-space { height: 54px; }
    .ttd-nama { font-weight: bold; text-decoration: underline; }
  </style>
</head>
<body>
  <table class="kop-table">
    <tr>
      <td class="kop-logo">
        @if(!empty($logoBase64))
          <img src="{{ $logoBase64 }}" alt="Logo Universitas Andalas">
        @endif
      </td>
      <td class="kop-text">
        <div class="kop-1">KEMENTERIAN PENDIDIKAN TINGGI, SAINS DAN TEKNOLOGI</div>
        <div class="kop-2">UNIVERSITAS ANDALAS</div>
        <div class="kop-3">SISTEM REMUNERASI P1 (SIREMUN-P1) &mdash; KEPEGAWAIAN {{ strtoupper($unitKerja) }}</div>
        <div class="kop-4">Gedung Rektorat, Limau Manis Padang Kode Pos 25163 &bull; Telepon: 0751-71181, 71175, 71086</div>
        <div class="kop-4">Website: www.unand.ac.id &bull; e-mail: sekretariatrektor@unand.ac.id</div>
      </td>
    </tr>
  </table>
  <div class="garis-kop"></div>

  <div class="judul-wrap">
    <div class="judul">LAPORAN REKAPITULASI PRESENSI &amp; CUTI/IZIN PEGAWAI</div>
    <div class="subjudul">Dasar Perhitungan Remunerasi P1 Periode {{ $periode }}</div>
  </div>

  <table class="meta">
    <tr>
      <td class="lbl">Unit Kerja</td><td class="sep">:</td><td class="val">{{ $unitKerja }}</td>
      <td class="lbl">Tanggal Cetak</td><td class="sep">:</td><td class="val">{{ $tanggalCetak }}</td>
    </tr>
    <tr>
      <td class="lbl">Periode Absensi</td><td class="sep">:</td><td class="val">{{ $periodeAbsensi ?? $periode }}</td>
      <td class="lbl">Jadwal Pencairan</td><td class="sep">:</td><td class="val">{{ $jadwalInput }}</td>
    </tr>
    <tr>
      <td class="lbl">Status Approval</td><td class="sep">:</td><td class="val">{{ $statusApprovalLabel }}</td>
      <td class="lbl">Dicetak Oleh</td><td class="sep">:</td><td class="val">{{ $namaPencetak }} (NIP. {{ $nipPencetak }})</td>
    </tr>
  </table>

  <table class="grid">
    <thead>
      <tr>
        <th style="width: 4%;">No</th>
        <th style="width: 15%;">NIP</th>
        <th style="width: 22%;">Nama Pegawai</th>
        <th style="width: 6%;">HK</th>
        <th style="width: 6%;">Hadir</th>
        <th style="width: 8%;">Tidak Hadir</th>
        <th style="width: 8%;">Cuti/Izin</th>
        <th style="width: 9%;">TL (S1-S6)</th>
        <th style="width: 9%;">PSW (PW1-6)</th>
        <th style="width: 7%;">Pot. (%)</th>
        <th style="width: 12%;">Status Validasi</th>
      </tr>
    </thead>
    <tbody>
      @forelse($rows as $idx => $r)
        @php
          $tlTotal = array_sum($r['tl'] ?? []);
          $pswTotal = array_sum($r['psw'] ?? []);
          $st = $r['status'] ?? 'Valid';
          $badgeClass = $st === 'Valid' ? 'badge-valid' : ($st === 'Hukuman Aktif' ? 'badge-warn' : 'badge-bad');
        @endphp
        <tr>
          <td class="tc">{{ $idx + 1 }}</td>
          <td class="tc">{{ $r['nip'] }}</td>
          <td class="tl"><strong>{{ $r['nama'] }}</strong></td>
          <td class="tc">{{ $r['hariKerja'] }}</td>
          <td class="tc">{{ $r['hadir'] }}</td>
          <td class="tc">{{ $r['tidakHadir'] }}</td>
          <td class="tc">{{ $r['cuti'] }}</td>
          <td class="tc">{{ $tlTotal > 0 ? $tlTotal . 'x' : '-' }}</td>
          <td class="tc">{{ $pswTotal > 0 ? $pswTotal . 'x' : '-' }}</td>
          <td class="tc">{{ number_format((float) ($r['pot'] ?? 0), 2, ',', '.') }}%</td>
          <td class="tc"><span class="{{ $badgeClass }}">{{ $st }}</span></td>
        </tr>
      @empty
        <tr>
          <td colspan="11" class="tc" style="padding: 14px; color: #6b7280;">Tidak ada data presensi pada periode ini.</td>
        </tr>
      @endforelse
    </tbody>
  </table>

  <div class="summary-box">
    Ringkasan: Total {{ count($rows) }} Pegawai &nbsp;|&nbsp;
    Valid: {{ $ringkasan['valid'] }} &nbsp;|&nbsp;
    Hukuman Aktif: {{ $ringkasan['hukuman'] }} &nbsp;|&nbsp;
    Tidak Layak Bayar: {{ $ringkasan['tidak_layak'] }}
  </div>

  <table class="ttd-wrap">
    <tr>
      <td class="ttd-spacer"></td>
      <td class="ttd-box">
        <div>{{ $kotaTandaTangan ?? 'Padang' }}, {{ $tanggalSurat }}</div>
        <div>Pengelola Kepegawaian {{ $unitKerja }}</div>
        @include('pdf.partials.stamp', [
          'approved' => ($statusApp ?? 'draft') === 'disetujui',
          'label' => ($statusApp ?? 'draft') === 'disetujui' ? 'DISETUJUI PJ UNIT' : strtoupper($statusApprovalLabel ?? 'DRAFT'),
          'actor' => !empty($approvedByNama) ? ('Disetujui: ' . $approvedByNama . (!empty($approvedByNip) ? ' (' . $approvedByNip . ')' : '')) : null,
          'timestamp' => !empty($approvedAt) ? ($approvedAt . ' WIB') : null,
        ])
        <div class="ttd-nama">{{ $namaPencetak }}</div>
        <div>NIP. {{ $nipPencetak }}</div>
      </td>
    </tr>
  </table>
</body>
</html>
