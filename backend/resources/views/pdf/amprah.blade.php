<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Daftar Amprah Pembayaran Remunerasi P1 - {{ $amprah['nomor'] }}</title>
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
    table.grid thead { display: table-header-group; }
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
    table.grid tfoot td {
      background: #ecfdf5;
      border: 1px solid #a7f3d0;
      font-weight: bold;
      color: #065f46;
      font-size: 8pt;
      padding: 6px 5px;
    }
    .tc { text-align: center; }
    .tl { text-align: left; }
    .tr { text-align: right; }
    .muted { color: #6b7280; font-size: 7.5pt; }
    .summary-box {
      background: #ecfdf5;
      border: 1px solid #a7f3d0;
      padding: 6px 10px;
      font-size: 8.5pt;
      font-weight: bold;
      color: #065f46;
      margin-bottom: 16px;
    }
    .ttd-wrap { width: 100%; border-collapse: collapse; margin-top: 10px; }
    .ttd-box { width: 50%; font-size: 8.5pt; vertical-align: top; }
    .ttd-space { height: 52px; }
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
        <div class="kop-3">SISTEM REMUNERASI P1 (SIREMUN-P1) &mdash; UNIT PELAKSANA TEKNIS (UPT) REMUNERASI</div>
        <div class="kop-4">Gedung Rektorat, Limau Manis Padang Kode Pos 25163 &bull; Telepon: 0751-71181, 71175, 71086</div>
        <div class="kop-4">Website: www.unand.ac.id &bull; e-mail: sekretariatrektor@unand.ac.id</div>
      </td>
    </tr>
  </table>
  <div class="garis-kop"></div>

  <div class="judul-wrap">
    <div class="judul">DAFTAR AMPRAH PEMBAYARAN REMUNERASI P1</div>
    <div class="subjudul">Periode {{ $amprah['periode'] }} &bull; {{ $amprah['kelompok'] }}</div>
  </div>

  <table class="meta">
    <tr>
      <td class="lbl">Unit Kerja</td><td class="sep">:</td><td class="val">{{ $amprah['unit_nama'] }}</td>
      <td class="lbl">Nomor Amprah</td><td class="sep">:</td><td class="val"><strong>{{ $amprah['nomor'] }}</strong></td>
    </tr>
    <tr>
      <td class="lbl">Periode</td><td class="sep">:</td><td class="val">{{ $amprah['periode'] }}</td>
      <td class="lbl">Tanggal Cetak</td><td class="sep">:</td><td class="val">{{ $tanggalCetak ?? $amprah['tanggal_terbit'] }}</td>
    </tr>
    <tr>
      <td class="lbl">Jenis Amprah</td><td class="sep">:</td><td class="val">{{ $amprah['kelompok'] }}</td>
      <td class="lbl">Dicetak Oleh</td><td class="sep">:</td><td class="val">{{ $namaPencetak ?? 'Admin UPT Remunerasi' }} (NIP. {{ $nipPencetak ?? '-' }})</td>
    </tr>
  </table>

  <table class="grid">
    <thead>
      <tr>
        <th style="width: 24px;">No</th>
        <th class="tl">Nama / NIP</th>
        <th class="tl">Gol. / NPWP</th>
        <th class="tl">Jabatan / Unit</th>
        <th style="width: 36px;">Grade</th>
        <th class="tr">Remunerasi P1</th>
        <th class="tr">Pot. Kehadiran</th>
        <th class="tr">Jumlah Bruto</th>
        <th class="tr">Pajak PPh 21</th>
        <th class="tr">Jumlah Netto</th>
        <th style="width: 62px;">Tanda Tangan</th>
      </tr>
    </thead>
    <tbody>
      @foreach ($amprah['pegawai'] as $idx => $p)
        <tr>
          <td class="tc">{{ $idx + 1 }}</td>
          <td>
            <div style="font-weight: bold;">{{ $p['nama'] }}</div>
            <div class="muted">{{ $p['nip'] }}</div>
          </td>
          <td>
            <div>{{ $p['pangkat_golongan'] }}</div>
            <div class="muted">{{ $p['npwp'] }}</div>
          </td>
          <td>
            <div>{{ $p['nama_jabatan'] }}</div>
            <div class="muted">{{ $p['unit'] }}</div>
          </td>
          <td class="tc">G{{ $p['grade'] }}</td>
          <td class="tr">Rp {{ number_format($p['p1_gross'], 0, ',', '.') }}</td>
          <td class="tr">Rp {{ number_format($p['total_potongan'], 0, ',', '.') }}</td>
          <td class="tr" style="font-weight: bold;">Rp {{ number_format($p['bruto'], 0, ',', '.') }}</td>
          <td class="tr">Rp {{ number_format($p['pajak'], 0, ',', '.') }}</td>
          <td class="tr" style="font-weight: bold; color: #065f46;">Rp {{ number_format($p['netto'], 0, ',', '.') }}</td>
          <td class="tc muted">{{ $idx + 1 }}. .......</td>
        </tr>
      @endforeach
    </tbody>
    <tfoot>
      <tr>
        <td colspan="5" class="tr">TOTAL PEMBAYARAN ({{ count($amprah['pegawai']) }} Pegawai)</td>
        <td class="tr">Rp {{ number_format($totals['gross'], 0, ',', '.') }}</td>
        <td class="tr">Rp {{ number_format($totals['potongan'], 0, ',', '.') }}</td>
        <td class="tr">Rp {{ number_format($totals['bruto'], 0, ',', '.') }}</td>
        <td class="tr">Rp {{ number_format($totals['pajak'], 0, ',', '.') }}</td>
        <td class="tr">Rp {{ number_format($totals['netto'], 0, ',', '.') }}</td>
        <td></td>
      </tr>
    </tfoot>
  </table>

  <div class="summary-box">
    Total Netto Dibayarkan: Rp {{ number_format($totals['netto'], 0, ',', '.') }} ({{ count($amprah['pegawai']) }} Pegawai)
  </div>

  <table class="ttd-wrap">
    <tr>
      <td class="ttd-box">
        <div>Mengetahui / Menyetujui,</div>
        <div style="font-weight: bold;">{{ $amprah['penanggung_jawab']['jabatan'] }}</div>
        <div class="ttd-space"></div>
        <div class="ttd-nama">{{ $amprah['penanggung_jawab']['nama'] }}</div>
        <div class="muted">NIP. {{ $amprah['penanggung_jawab']['nip'] }}</div>
      </td>
      <td class="ttd-box">
        <div>Padang, {{ $amprah['tanggal_terbit'] }}</div>
        <div style="font-weight: bold;">{{ $amprah['kepala_upt']['jabatan'] }}</div>
        <div class="ttd-space"></div>
        <div class="ttd-nama">{{ $amprah['kepala_upt']['nama'] }}</div>
        <div class="muted">NIP. {{ $amprah['kepala_upt']['nip'] }}</div>
      </td>
    </tr>
  </table>
</body>
</html>
