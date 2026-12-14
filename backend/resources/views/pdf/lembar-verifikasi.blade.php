<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <title>Lembar Verifikasi - {{ $pengajuan['nomor_pengajuan'] ?? 'UPT Remunerasi' }}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 20mm 22mm;
    }
    body {
      font-family: "Times New Roman", Times, serif;
      font-size: 11.5pt;
      line-height: 1.5;
      color: #000000;
      margin: 0;
      padding: 0;
    }
    .kop-table {
      width: 100%;
      border-collapse: collapse;
      border-bottom: 2.5px solid #000000;
      padding-bottom: 8px;
      margin-bottom: 2px;
    }
    .kop-line-thin {
      border-top: 1px solid #000000;
      margin-bottom: 22px;
    }
    .kop-logo {
      width: 72px;
      vertical-align: top;
      padding-right: 10px;
    }
    .kop-text {
      text-align: center;
      vertical-align: middle;
    }
    .kop-kementerian {
      font-size: 10.5pt;
      font-weight: bold;
      text-transform: uppercase;
      margin: 0;
    }
    .kop-universitas {
      font-size: 12.5pt;
      font-weight: bold;
      text-transform: uppercase;
      margin: 1px 0;
    }
    .kop-upt {
      font-size: 12pt;
      font-weight: bold;
      text-transform: uppercase;
      margin: 0 0 3px 0;
    }
    .kop-alamat {
      font-family: Arial, Helvetica, sans-serif;
      font-size: 8.5pt;
      line-height: 1.3;
      margin: 0;
    }
    .judul-wrap {
      text-align: center;
      margin-bottom: 22px;
    }
    .judul-surat {
      font-size: 13pt;
      font-weight: bold;
      text-transform: uppercase;
      text-decoration: underline;
      margin: 0;
    }
    .nomor-surat {
      font-family: Arial, Helvetica, sans-serif;
      font-size: 9.5pt;
      color: #444444;
      margin-top: 4px;
    }
    .identitas-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 18px;
    }
    .identitas-table td {
      padding: 2px 0;
      vertical-align: top;
    }
    .label-col {
      width: 100px;
    }
    .colon-col {
      width: 16px;
    }
    .paragraf {
      text-align: justify;
      margin: 0 0 14px 0;
    }
    .rincian-table {
      width: 100%;
      border-collapse: collapse;
      margin: 14px 0 20px 24px;
    }
    .rincian-table td {
      padding: 3px 0;
      vertical-align: top;
    }
    .rincian-label {
      width: 190px;
    }
    .ttd-wrap {
      width: 100%;
      margin-top: 36px;
    }
    .ttd-box {
      width: 240px;
      margin-left: auto;
      text-align: left;
    }
    .ttd-space {
      height: 64px;
    }
  </style>
</head>
<body>
  <table class="kop-table">
    <tr>
      @if(!empty($logoBase64))
      <td class="kop-logo">
        <img src="{{ $logoBase64 }}" alt="Logo Universitas Andalas" style="width: 68px; height: auto;">
      </td>
      @endif
      <td class="kop-text">
        <p class="kop-kementerian">{{ $kop['kementerian'] }}</p>
        <p class="kop-universitas">{{ $kop['universitas'] }}</p>
        <p class="kop-upt">{{ $kop['upt'] }}</p>
        <p class="kop-alamat">Alamat : {{ $kop['alamat'] }}</p>
        <p class="kop-alamat">{{ $kop['kontak'] }}</p>
        <p class="kop-alamat">{{ $kop['web_email'] }}</p>
      </td>
    </tr>
  </table>
  <div class="kop-line-thin"></div>

  <div class="judul-wrap">
    <p class="judul-surat">LEMBAR VERIFIKASI</p>
    @if(!empty($pengajuan['nomor_pengajuan']))
      <p class="nomor-surat">Nomor: {{ $pengajuan['nomor_pengajuan'] }}</p>
    @endif
  </div>

  <table class="identitas-table">
    <tr>
      <td class="label-col">Nama</td>
      <td class="colon-col">:</td>
      <td><strong>{{ $pejabat['nama'] }}</strong></td>
    </tr>
    <tr>
      <td class="label-col">NIP</td>
      <td class="colon-col">:</td>
      <td>{{ $pejabat['nip'] }}</td>
    </tr>
    <tr>
      <td class="label-col">Jabatan</td>
      <td class="colon-col">:</td>
      <td>{{ $pejabat['jabatan'] }}</td>
    </tr>
  </table>

  <p class="paragraf">
    Telah memverifikasi kebenaran Amprah P1 Remunerasi {{ $pengajuan['kelompok'] }}
    Periode {{ $pengajuan['periode'] }}, Unit Kerja
    <strong>{{ $pengajuan['unit'] }}</strong> Universitas Andalas, dengan rincian sebagai berikut:
  </p>

  <table class="rincian-table">
    <tr>
      <td class="rincian-label">1. Jumlah Penerima</td>
      <td class="colon-col">:</td>
      <td><strong>{{ number_format($pengajuan['jumlah_penerima'], 0, ',', '.') }} orang</strong></td>
    </tr>
    <tr>
      <td class="rincian-label">2. Jumlah Kotor (Bruto)</td>
      <td class="colon-col">:</td>
      <td><strong>Rp. {{ number_format($pengajuan['jumlah_kotor'], 0, ',', '.') }}</strong></td>
    </tr>
  </table>

  <p class="paragraf">
    Demikian verifikasi ini dilakukan, untuk dapat dipergunakan sebagaimana mestinya.
  </p>

  <div class="ttd-wrap">
    <div class="ttd-box">
      <p style="margin: 0;">{{ $titimangsa['tempat'] }}, {{ $titimangsa['tanggal'] }}</p>
      <p style="margin: 2px 0 0 0;">{{ $pejabat['jabatan'] }}</p>
      @include('pdf.partials.stamp', [
        'approved' => !empty($approval) && (!empty($approval['sudah_disetujui']) || !empty($approval['sudah_diverifikasi'])),
        'label' => $approval['label'] ?? 'MENUNGGU PENGESAHAN',
        'actor' => ($pejabat['nama'] ?? '') . (!empty($pejabat['nip']) && $pejabat['nip'] !== '-' ? ' (' . $pejabat['nip'] . ')' : ''),
        'timestamp' => !empty($approval['pengesah_at']) ? ('Disahkan: ' . $approval['pengesah_at'] . ' WIB') : ($titimangsa['tanggal'] ?? null),
      ])
      <p style="margin: 0; font-weight: bold; text-decoration: underline;">{{ $pejabat['nama'] }}</p>
      <p style="margin: 2px 0 0 0;">NIP. {{ $pejabat['nip'] }}</p>
    </div>
  </div>
</body>
</html>
