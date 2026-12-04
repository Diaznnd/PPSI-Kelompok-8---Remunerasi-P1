type Props = {
  amprah: any
  unitNamaFallback?: string
}

export function AmprahDokumenResmi({ amprah, unitNamaFallback = "Unit Kerja" }: Props) {
  if (!amprah) return null

  const unitNama = amprah.unit?.nama || amprah.unit_nama || unitNamaFallback
  const rows = Array.isArray(amprah.data) ? amprah.data : []
  const ringkasan = amprah.ringkasan || {
    pegawai: rows.length,
    remP1: 0,
    pengurangan: 0,
    bruto: 0,
    pajak: 0,
    pajakTer: 0,
    tabPajak: 0,
    netto: 0,
  }

  const totalPajakTer =
    ringkasan.pajakTer ?? rows.reduce((s: number, r: any) => s + Number(r.pajakTer ?? r.pajak_ter ?? 0), 0)
  const totalTabPajak =
    ringkasan.tabPajak ?? rows.reduce((s: number, r: any) => s + Number(r.tabPajak ?? r.tab_pajak ?? 0), 0)

  const kop = amprah.kop || {}
  const kementerian = kop.kementerian || "KEMENTERIAN PENDIDIKAN TINGGI, SAINS DAN TEKNOLOGI"
  const universitas = kop.universitas || "UNIVERSITAS ANDALAS"
  const upt = kop.upt || "UPT REMUNERASI"
  const alamat = kop.alamat || "Alamat : Gedung Rektorat, Limau Manis Padang Kode Pos 25163"
  const kontak = kop.kontak || "Telepon : 0751-71181,71175,71086,71087,71699 Faksimile : 0751-71085"
  const webEmail = kop.web_email || "Website: www.unand.ac.id   e-mail : sekretariatrektor@unand.ac.id"

  return (
    <>
      <style>{`
        @media print {
          @page {
            size: A4 landscape;
            margin: 10mm 12mm;
          }
          body * {
            visibility: hidden !important;
          }
          #amprah-dokumen-resmi,
          #amprah-dokumen-resmi * {
            visibility: visible !important;
          }
          #amprah-dokumen-resmi {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            min-width: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
            box-shadow: none !important;
            border: none !important;
            background: #ffffff !important;
          }
        }
      `}</style>

      <div
        id="amprah-dokumen-resmi"
        className="mx-auto min-w-[64rem] bg-white p-8 text-[11px] text-black shadow-sm print:min-w-0 print:p-0 print:shadow-none"
      >
        {/* KOP SURAT */}
        <div className="flex items-start gap-4 border-b-2 border-black pb-3 font-serif">
          <img
            src="/LOGO UNAND.svg"
            alt="Logo Universitas Andalas"
            className="h-20 w-20 shrink-0 object-contain"
          />
          <div className="flex-1 text-center">
            <h2 className="text-xs font-bold tracking-wide uppercase sm:text-sm">{kementerian}</h2>
            <h1 className="text-sm font-extrabold tracking-wide uppercase sm:text-base">{universitas}</h1>
            <h3 className="text-sm font-bold tracking-wide uppercase sm:text-base">{upt}</h3>
            <p className="mt-0.5 font-sans text-[10px] sm:text-[11px]">{alamat}</p>
            <p className="font-sans text-[10px] sm:text-[11px]">{kontak}</p>
            <p className="font-sans text-[10px] sm:text-[11px]">{webEmail}</p>
          </div>
        </div>
        <div className="mt-0.5 mb-6 h-0.5 bg-black" />

        {/* JUDUL SURAT */}
        <div className="mb-6 text-center font-serif">
          <h2 className="text-base font-bold tracking-wider uppercase underline underline-offset-4 sm:text-lg">
            DAFTAR AMPRAH REMUNERASI P1
          </h2>
          {amprah.nomor && (
            <p className="mt-1 font-sans text-xs text-gray-600">Nomor: {amprah.nomor}</p>
          )}
        </div>

        <dl className="mt-4 grid grid-cols-[7.5rem_1fr] gap-y-1">
          <dt>Satuan Kerja</dt>
          <dd className="font-semibold">{universitas}</dd>
          <dt>Unit/Fakultas</dt>
          <dd className="font-semibold">{unitNama}</dd>
          <dt>Nomor / Tanggal</dt>
          <dd className="font-semibold">
            {amprah.nomor} / {amprah.terbit}
          </dd>
          <dt>Judul</dt>
          <dd className="font-semibold">
            Pembayaran Remunerasi (P1) Bagi {amprah.kelompok} Bulan {amprah.periode} {unitNama} {universitas}
          </dd>
          <dt>Periode</dt>
          <dd className="font-semibold">
            {amprah.periode}
            {amprah.bulan_bayar ? ` • Dibayarkan ${amprah.bulan_bayar}` : ""}
          </dd>
        </dl>

        <p className="mt-5 mb-1 text-xs font-semibold">DETAIL PEMBAYARAN</p>
        <table className="w-full border border-black text-[10px]">
          <thead className="bg-gray-100">
            <tr>
              {[
                "No",
                "Nama / NIP",
                "Golongan / NPWP",
                "Jabatan / Unit Kerja",
                "Grade",
                "Nilai Grade",
                "Remunerasi P1",
                "Pengurangan Kehadiran",
                "Jumlah Bruto",
                "Pajak",
                "Pajak TER",
                "Tab. Pajak",
                "Jumlah Netto",
                "Tanda Tangan",
              ].map((h, idx) => (
                <th
                  key={h}
                  className={`border border-black p-1.5 ${
                    idx >= 6 && idx <= 12 ? "text-right" : idx === 0 || idx === 4 || idx === 5 || idx === 13 ? "text-center" : "text-left"
                  }`}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((item: any, i: number) => {
              const pajakTer = Number(item.pajakTer ?? item.pajak_ter ?? 0)
              const tabPajak = Number(item.tabPajak ?? item.tab_pajak ?? 0)
              return (
                <tr key={item.nip || i}>
                  <td className="border border-black p-1.5 text-center">{i + 1}</td>
                  <td className="border border-black p-1.5">
                    <b>{item.nama}</b>
                    <br />
                    <span className="font-mono text-[9px]">{item.nip}</span>
                  </td>
                  <td className="border border-black p-1.5">
                    <b>{item.pangkat}</b>
                    <br />
                    <span className="font-mono text-[9px]">{item.npwp}</span>
                  </td>
                  <td className="border border-black p-1.5">
                    <b>{item.jabatan}</b>
                    <br />
                    {unitNama}
                  </td>
                  <td className="border border-black p-1.5 text-center font-mono">G{item.grade}</td>
                  <td className="border border-black p-1.5 text-right font-mono">
                    {(item.remGrade || 0).toLocaleString("id-ID")}
                  </td>
                  <td className="border border-black p-1.5 text-right">
                    {(item.remP1 || 0).toLocaleString("id-ID")}
                  </td>
                  <td className="border border-black p-1.5 text-right text-rose-700">
                    {(item.pengurangan || 0).toLocaleString("id-ID")}
                  </td>
                  <td className="border border-black p-1.5 text-right font-medium">
                    {(item.bruto || 0).toLocaleString("id-ID")}
                  </td>
                  <td className="border border-black p-1.5 text-right">
                    {(item.pajak || 0).toLocaleString("id-ID")}
                  </td>
                  <td className="border border-black p-1.5 text-right">
                    {pajakTer.toLocaleString("id-ID")}
                  </td>
                  <td className="border border-black p-1.5 text-right">
                    {tabPajak.toLocaleString("id-ID")}
                  </td>
                  <td className="border border-black p-1.5 text-right font-bold text-emerald-800">
                    {(item.netto || 0).toLocaleString("id-ID")}
                  </td>
                  <td className="border border-black p-1.5 text-center text-gray-500 italic">
                    {i + 1}. ............
                  </td>
                </tr>
              )
            })}
            <tr className="bg-gray-100 font-bold">
              <td className="border border-black p-1.5 text-right uppercase" colSpan={6}>
                TOTAL ({ringkasan.pegawai} pegawai)
              </td>
              <td className="border border-black p-1.5 text-right">
                {(ringkasan.remP1 || 0).toLocaleString("id-ID")}
              </td>
              <td className="border border-black p-1.5 text-right text-rose-700">
                {(ringkasan.pengurangan || 0).toLocaleString("id-ID")}
              </td>
              <td className="border border-black p-1.5 text-right">
                {(ringkasan.bruto || 0).toLocaleString("id-ID")}
              </td>
              <td className="border border-black p-1.5 text-right">
                {(ringkasan.pajak || 0).toLocaleString("id-ID")}
              </td>
              <td className="border border-black p-1.5 text-right">
                {totalPajakTer.toLocaleString("id-ID")}
              </td>
              <td className="border border-black p-1.5 text-right">
                {totalTabPajak.toLocaleString("id-ID")}
              </td>
              <td className="border border-black p-1.5 text-right text-emerald-800">
                {(ringkasan.netto || 0).toLocaleString("id-ID")}
              </td>
              <td className="border border-black p-1.5" />
            </tr>
          </tbody>
        </table>
        {amprah.terbilang && (
          <p className="mt-2 italic">
            <b>Terbilang:</b> {amprah.terbilang}.
          </p>
        )}

        <div className="mt-8 text-center">
          <p>Mengetahui/Setuju Bayar,</p>
          <p className="font-bold">Pejabat Pembuat Komitmen (PPK)</p>
          <p>Belanja Operasional Rutin, Remunerasi</p>
          <p className="mt-14 font-bold underline">{amprah.ppk_nama || "Pejabat Pembuat Komitmen (PPK)"}</p>
          <p>NIP {amprah.ppk_nip || "-"}</p>
          <p className="mt-1 text-[9px] text-gray-500">Pejabat penandatangan diatur oleh UPT Remunerasi.</p>
        </div>
        <p className="mt-6 border-t pt-2 text-[9px] text-gray-500">
          Amprah menjadi dasar pencairan. Sistem tidak mentransfer dana.
        </p>
      </div>
    </>
  )
}
