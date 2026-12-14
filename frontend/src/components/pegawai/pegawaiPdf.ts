import { jsPDF } from "jspdf"
import autoTable from "jspdf-autotable"
import { renderApprovalStampPdf } from "@/lib/pdfStamp"

function formatAngka(val: number | string | undefined | null): string {
  const num = Number(val || 0)
  return new Intl.NumberFormat("id-ID").format(Math.round(num))
}

function formatRupiahPdf(val: number | string | undefined | null): string {
  return `Rp ${formatAngka(val)}`
}

function angkaKeTerbilang(angka: number): string {
  const n = Math.floor(Math.abs(angka))
  if (n === 0) return "Nol"
  const satuan = ["", "Satu", "Dua", "Tiga", "Empat", "Lima", "Enam", "Tujuh", "Delapan", "Sembilan", "Sepuluh", "Sebelas"]
  const rec = (x: number): string => {
    if (x < 12) return satuan[x]
    if (x < 20) return `${rec(x - 10)} Belas`
    if (x < 100) return `${rec(Math.floor(x / 10))} Puluh ${rec(x % 10)}`.trim()
    if (x < 200) return `Seratus ${rec(x - 100)}`.trim()
    if (x < 1000) return `${rec(Math.floor(x / 100))} Ratus ${rec(x % 100)}`.trim()
    if (x < 2000) return `Seribu ${rec(x - 1000)}`.trim()
    if (x < 1_000_000) return `${rec(Math.floor(x / 1000))} Ribu ${rec(x % 1000)}`.trim()
    if (x < 1_000_000_000) return `${rec(Math.floor(x / 1_000_000))} Juta ${rec(x % 1_000_000)}`.trim()
    return `${rec(Math.floor(x / 1_000_000_000))} Miliar ${rec(x % 1_000_000_000)}`.trim()
  }
  return rec(n)
}

function buatKodeVerifikasi(seed: string): string {
  let hash = 0
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0
  }
  return `UA-SLIP-${hash.toString(16).toUpperCase().padStart(8, "0")}`
}

async function loadLogoDataUrl(): Promise<string | null> {
  try {
    const img = new Image()
    img.crossOrigin = "anonymous"
    const loaded = await new Promise<boolean>((resolve) => {
      img.onload = () => resolve(true)
      img.onerror = () => resolve(false)
      img.src = "/LOGO UNAND.svg"
    })
    if (!loaded || !img.naturalWidth) return null

    const canvas = document.createElement("canvas")
    canvas.width = 160
    canvas.height = 160
    const ctx = canvas.getContext("2d")
    if (!ctx) return null
    ctx.drawImage(img, 0, 0, 160, 160)
    return canvas.toDataURL("image/png")
  } catch {
    return null
  }
}

async function renderKopSurat(doc: jsPDF, unitKerja: string): Promise<number> {
  const pageWidth = doc.internal.pageSize.getWidth()
  const logoDataUrl = await loadLogoDataUrl()
  if (logoDataUrl) {
    doc.addImage(logoDataUrl, "PNG", 14, 10, 18, 18)
  }

  const centerX = logoDataUrl ? pageWidth / 2 + 5 : pageWidth / 2
  doc.setFont("helvetica", "bold")
  doc.setFontSize(9.5)
  doc.setTextColor(17, 24, 39)
  doc.text("KEMENTERIAN PENDIDIKAN TINGGI, SAINS, DAN TEKNOLOGI", centerX, 13, { align: "center" })

  doc.setFontSize(13)
  doc.setTextColor(17, 24, 39)
  doc.text("UNIVERSITAS ANDALAS", centerX, 18.5, { align: "center" })

  doc.setFontSize(9.5)
  doc.setTextColor(31, 41, 55)
  doc.text(unitKerja.toUpperCase(), centerX, 23, { align: "center" })

  doc.setFont("helvetica", "normal")
  doc.setFontSize(7.5)
  doc.setTextColor(75, 85, 99)
  doc.text("Kampus Limau Manis, Padang, Sumatera Barat 25163 | Laman: unand.ac.id", centerX, 27, { align: "center" })

  doc.setDrawColor(17, 24, 39)
  doc.setLineWidth(0.7)
  doc.line(14, 30.5, pageWidth - 14, 30.5)
  doc.setLineWidth(0.25)
  doc.line(14, 31.7, pageWidth - 14, 31.7)

  return 37
}

function renderSectionHeader(doc: jsPDF, y: number, title: string): number {
  const pageWidth = doc.internal.pageSize.getWidth()
  const width = pageWidth - 28

  doc.setFillColor(241, 245, 249)
  doc.setDrawColor(203, 213, 225)
  doc.setLineWidth(0.2)
  doc.rect(14, y, width, 6, "FD")

  doc.setFillColor(51, 65, 85)
  doc.rect(14, y, 1.3, 6, "F")

  doc.setFont("helvetica", "bold")
  doc.setFontSize(8.5)
  doc.setTextColor(15, 23, 42)
  doc.text(title.toUpperCase(), 17.5, y + 4.1)

  return y + 7.5
}

export async function downloadSlipP1Pdf(slip: any) {
  const pegawai = slip?.pegawai || {}
  const absensi = slip?.absensi || {}
  const komponen = Array.isArray(slip?.komponen) ? slip.komponen : []
  const rincianTambahan = Array.isArray(slip?.rincianTambahan) ? slip.rincianTambahan : []

  const nomorSlip = String(slip?.NomorSlip || slip?.nomor || `SLP-P1/${slip?.IDSlip || "-"}`)
  const periode = String(slip?.Periode || "-")
  const unitKerja = String(pegawai.NamaUnit || "Universitas Andalas")
  const nama = String(pegawai.Nama || "-")
  const nip = String(pegawai.NIP || "-")
  const npwp = String(pegawai.NPWP || "-")
  const pangkat = String(pegawai.Pangkat || "-")
  const statusPegawai = String(pegawai.StatusPegawai || "-")
  const jabatan = String(pegawai.NamaJabatan || "-")
  const grade = String(pegawai.KodeGrade || "-")

  const remGrade = Number(slip?.RemunerasiGrade || 0)
  const persenP1 = Number(slip?.PersenP1 || 40)
  const pengaliStatus = Number(slip?.PengaliStatus || 100)
  const remP1Awal = Number(slip?.RemunerasiP1 || 0)
  const hariKerja = Number(absensi?.hari_kerja ?? 22)
  const hadir = Number(absensi?.hadir ?? hariKerja)
  const totalPersenPot = Number(slip?.TotalPersenPengurangan || 0)
  const pengurangan = Number(slip?.PenguranganKehadiran || 0)
  const bruto = Number(slip?.JumlahBruto || 0)

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" })
  const pageWidth = doc.internal.pageSize.getWidth()

  let y = await renderKopSurat(doc, unitKerja)

  doc.setFont("helvetica", "bold")
  doc.setFontSize(11.5)
  doc.setTextColor(17, 24, 39)
  doc.text("SLIP BUKTI PEMBAYARAN REMUNERASI P1", pageWidth / 2, y, { align: "center" })
  y += 4.5
  doc.setFont("helvetica", "normal")
  doc.setFontSize(8.5)
  doc.setTextColor(75, 85, 99)
  doc.text(`Nomor: ${nomorSlip}  •  Periode: ${periode}`, pageWidth / 2, y, { align: "center" })
  y += 5

  y = renderSectionHeader(doc, y, "1. IDENTITAS PEGAWAI & PERIODE PEMBAYARAN")
  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14 },
    theme: "grid",
    styles: {
      fontSize: 7.8,
      cellPadding: 1.8,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    body: [
      ["Nama Lengkap", `: ${nama}`, "Nomor Slip", `: ${nomorSlip}`],
      ["NIP", `: ${nip}`, "Periode", `: ${periode}`],
      ["NPWP", `: ${npwp}`, "Jabatan", `: ${jabatan}`],
      ["Pangkat / Gol", `: ${pangkat}`, "Grade Jabatan", `: ${grade}`],
      ["Status Kepegawaian", `: ${statusPegawai}`, "Unit Kerja", `: ${unitKerja}`],
    ],
    columnStyles: {
      0: { cellWidth: 32, textColor: [71, 85, 105] },
      1: { cellWidth: 60, fontStyle: "bold" },
      2: { cellWidth: 28, textColor: [71, 85, 105] },
      3: { cellWidth: 62, fontStyle: "bold" },
    },
  })

  y = (doc as any).lastAutoTable.finalY + 4

  y = renderSectionHeader(doc, y, "2. DASAR PERHITUNGAN REMUNERASI P1")
  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14 },
    theme: "grid",
    styles: {
      fontSize: 7.8,
      cellPadding: 1.9,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [248, 250, 252],
      textColor: [51, 65, 85],
      fontStyle: "bold",
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    head: [["Komponen Dasar", "Faktor / Porsi", "Nilai Nominal"]],
    body: [
      [`Remunerasi per Grade Jabatan (${grade})`, "-", formatRupiahPdf(remGrade)],
      ["Porsi Alokasi Remunerasi P1", `${persenP1}%`, formatRupiahPdf((remGrade * persenP1) / 100)],
      [`Pengali Status Kepegawaian (${statusPegawai})`, `${pengaliStatus}%`, `Pengali ${pengaliStatus}%`],
      [
        { content: "Total Remunerasi P1 Bruto Awal", colSpan: 2, styles: { fontStyle: "bold", fillColor: [248, 250, 252] } },
        { content: formatRupiahPdf(remP1Awal), styles: { fontStyle: "bold", fillColor: [248, 250, 252], textColor: [15, 23, 42] } },
      ],
    ],
    columnStyles: {
      0: { cellWidth: 82 },
      1: { cellWidth: 42, halign: "center" },
      2: { cellWidth: 58, halign: "right" },
    },
  })

  y = (doc as any).lastAutoTable.finalY + 3
  doc.setFont("helvetica", "normal")
  doc.setFontSize(7.2)
  doc.setTextColor(100, 116, 139)
  doc.text(
    `* Rumus Ketentuan: Remunerasi P1 = Remunerasi per Grade Jabatan × ${persenP1}% × Pengali Status Kepegawaian.`,
    14,
    y
  )
  y += 3.5

  y = renderSectionHeader(doc, y, "3. REKAPITULASI PENGURANGAN KEHADIRAN & DISIPLIN")

  const komponenRows: any[] = [
    [{ content: "Hari Kerja Efektif", styles: { fontStyle: "bold" } }, `${hariKerja} Hari`, "-", "-"],
    [{ content: "Kehadiran Tercatat", styles: { fontStyle: "bold" } }, `${hadir} Hari`, "-", "-"],
  ]

  komponen.forEach((k: any) => {
    const jml = Number(k?.JumlahHari ?? k?.hari ?? 0)
    const pct = Number(k?.PersenPengurangan ?? 0)
    if (jml > 0 || pct > 0) {
      komponenRows.push([
        String(k?.Nama || k?.nama || "-"),
        `${jml} hari`,
        String(k?.TarifPerHari || k?.tarif || "-"),
        `${pct}%`,
      ])
    }
  })

  const statusHukdis = rincianTambahan.length > 0
    ? rincianTambahan.map((r: any) => `${r.label} (${r.persen}%)`).join(", ")
    : "Tidak Ada Hukuman Disiplin"
  const persenHukdis = rincianTambahan.reduce((acc: number, r: any) => acc + Number(r.persen || 0), 0)

  komponenRows.push([
    "Hukuman Disiplin Pegawai",
    statusHukdis,
    "-",
    `${persenHukdis}%`,
  ])

  komponenRows.push([
    { content: "Total Pengurangan Kehadiran", colSpan: 3, styles: { fontStyle: "bold", fillColor: [248, 250, 252] } },
    {
      content: `${totalPersenPot}% (${formatRupiahPdf(pengurangan)})`,
      styles: { fontStyle: "bold", fillColor: [248, 250, 252], textColor: [185, 28, 28] },
    },
  ])

  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14 },
    theme: "grid",
    styles: {
      fontSize: 7.8,
      cellPadding: 1.8,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [248, 250, 252],
      textColor: [51, 65, 85],
      fontStyle: "bold",
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    head: [["Komponen Kehadiran", "Jumlah Hari", "Tarif per Hari", "Pengurangan (%)"]],
    body: komponenRows,
    columnStyles: {
      0: { cellWidth: 74 },
      1: { cellWidth: 36, halign: "center" },
      2: { cellWidth: 32, halign: "center" },
      3: { cellWidth: 40, halign: "center" },
    },
  })

  y = (doc as any).lastAutoTable.finalY + 4

  y = renderSectionHeader(doc, y, "4. RINCIAN PEMBAYARAN (BRUTO)")

  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14 },
    theme: "grid",
    styles: {
      font: "helvetica",
      fontSize: 7.8,
      cellPadding: 2,
      overflow: "linebreak",
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [248, 250, 252],
      textColor: [51, 65, 85],
      fontStyle: "bold",
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    head: [["Uraian Perhitungan", "Jumlah (Rupiah)"]],
    body: [
      [
        "Jumlah Penghasilan Bruto P1 (Remunerasi P1 Bruto - Pengurangan Kehadiran)",
        { content: formatRupiahPdf(bruto), styles: { fontStyle: "bold" } },
      ],
    ],
    columnStyles: {
      0: { cellWidth: 122 },
      1: { cellWidth: 60, halign: "right" },
    },
  })

  y = (doc as any).lastAutoTable.finalY + 4

  doc.setFillColor(248, 250, 252)
  doc.setDrawColor(51, 65, 85)
  doc.setLineWidth(0.45)
  doc.roundedRect(14, y, pageWidth - 28, 15, 1.5, 1.5, "FD")

  doc.setFont("helvetica", "bold")
  doc.setFontSize(9)
  doc.setTextColor(15, 23, 42)
  doc.text("TOTAL P1 BRUTO DITERIMA", 18, y + 6)

  doc.setFontSize(13)
  doc.text(formatRupiahPdf(bruto), pageWidth - 18, y + 7.5, { align: "right" })

  doc.setFont("helvetica", "italic")
  doc.setFontSize(7.5)
  doc.setTextColor(51, 65, 85)
  doc.text(`Terbilang: # ${angkaKeTerbilang(Math.round(bruto))} Rupiah #`, 18, y + 11.5)

  y += 19

  const waktuCetak = new Date().toLocaleString("id-ID")
  const tanggalSurat = new Date().toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" })
  const kodeVerifikasi = buatKodeVerifikasi(`${nomorSlip}-${nip}`)

  const leftMaxWidth = 100
  let leftY = y
  doc.setFont("helvetica", "bold")
  doc.setFontSize(7.5)
  doc.setTextColor(51, 65, 85)
  doc.text("Catatan Resmi:", 14, leftY)
  leftY += 4

  doc.setFont("helvetica", "normal")
  doc.setFontSize(7.2)
  doc.setTextColor(71, 85, 105)
  const note1Lines = doc.splitTextToSize(
    `1. Dokumen ini diterbitkan resmi melalui sistem SIREMUN-P1 ${unitKerja}.`,
    leftMaxWidth
  )
  doc.text(note1Lines, 14, leftY)
  leftY += note1Lines.length * 3.5 + 1

  const note2Lines = doc.splitTextToSize(
    "2. Apabila terdapat absensi yang tercatat tidak sesuai, pegawai dapat mengajukan pengaduan absensi melalui Portal Pegawai SIREMUN-P1 sebelum rekap disahkan PJ Unit.",
    leftMaxWidth
  )
  doc.text(note2Lines, 14, leftY)
  leftY += note2Lines.length * 3.5

  const ttdCenterX = pageWidth - 52
  const ttdMaxWidth = 74
  let rightY = y

  const kotaTtd = slip?.kota_tanda_tangan || "Padang"
  const namaPenandatangan = slip?.kepala_upt?.nama || slip?.penandatangan?.nama || slip?.psk_nama || "Ketua UPT Remunerasi"
  const nipPenandatangan = slip?.kepala_upt?.nip || slip?.penandatangan?.nip || slip?.psk_nip || ""
  const jabatanPenandatangan = slip?.kepala_upt?.jabatan || "Ketua UPT Remunerasi"

  doc.setFont("helvetica", "normal")
  doc.setFontSize(8)
  doc.setTextColor(17, 24, 39)
  doc.text(`${kotaTtd}, ${tanggalSurat}`, ttdCenterX, rightY, { align: "center" })
  rightY += 4.2

  doc.setFont("helvetica", "bold")
  const jabLines = doc.splitTextToSize(jabatanPenandatangan, ttdMaxWidth)
  doc.text(jabLines, ttdCenterX, rightY, { align: "center" })
  rightY += jabLines.length * 3.8 + 2

  rightY = await renderApprovalStampPdf(doc, ttdCenterX - 34, rightY, 68, {
    label: "DISAHKAN UPT REMUNERASI",
    actor: namaPenandatangan,
    timestamp: `${tanggalSurat}`,
  })
  rightY += 5

  doc.setFont("helvetica", "bold")
  doc.setFontSize(8)
  doc.setTextColor(17, 24, 39)
  doc.text(namaPenandatangan, ttdCenterX, rightY, { align: "center" })
  const underlineW = doc.getTextWidth(namaPenandatangan)
  doc.setDrawColor(17, 24, 39)
  doc.setLineWidth(0.25)
  doc.line(ttdCenterX - underlineW / 2, rightY + 0.8, ttdCenterX + underlineW / 2, rightY + 0.8)
  rightY += 4.2
  if (nipPenandatangan) {
    doc.setFont("helvetica", "normal")
    doc.setFontSize(7.2)
    doc.text(`NIP. ${nipPenandatangan}`, ttdCenterX, rightY, { align: "center" })
    rightY += 3.8
  }

  doc.setFont("helvetica", "normal")
  doc.setFontSize(7)
  doc.setTextColor(100, 116, 139)
  doc.text("Disahkan secara elektronik (SIREMUN-P1)", ttdCenterX, rightY, { align: "center" })

  const footerBaselineY = Math.max(leftY + 4, rightY)
  doc.setFont("helvetica", "normal")
  doc.setFontSize(7)
  doc.setTextColor(100, 116, 139)
  doc.text(`Dicetak: ${waktuCetak} WIB  •  Kode: ${kodeVerifikasi}`, 14, footerBaselineY)

  const nomorBersih = nomorSlip.replace(/[^a-zA-Z0-9_-]/g, "_")
  doc.save(`Slip-P1-Resmi-${nomorBersih}.pdf`)
}

export async function downloadAbsensiPegawaiPdf(slip: any) {
  const pegawai = slip?.pegawai || {}
  const absensi = slip?.absensi || {}
  const komponen = Array.isArray(slip?.komponen) ? slip.komponen : []
  const periode = String(slip?.Periode || "-")
  const unitNama = String(pegawai.NamaUnit || "Universitas Andalas")

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" })
  const pageWidth = doc.internal.pageSize.getWidth()

  let y = await renderKopSurat(doc, unitNama)

  doc.setTextColor(17, 24, 39)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(11.5)
  doc.text("LAPORAN REKAPITULASI KEHADIRAN PEGAWAI", pageWidth / 2, y, { align: "center" })
  y += 4.8
  doc.setFont("helvetica", "normal")
  doc.setFontSize(8.8)
  doc.setTextColor(75, 85, 99)
  doc.text(
    `Periode: ${periode}   |   Status Validasi: ${String(absensi.status_validasi || "VALID").toUpperCase()}`,
    pageWidth / 2,
    y,
    { align: "center" }
  )
  y += 6

  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14 },
    theme: "grid",
    styles: {
      fontSize: 8.5,
      cellPadding: 2.5,
      textColor: [17, 24, 39],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [248, 250, 252],
      textColor: [30, 41, 59],
      fontStyle: "bold",
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    head: [["IDENTITAS PEGAWAI", "", "", ""]],
    body: [
      ["Nama Lengkap", String(pegawai.Nama || "-"), "NIP", String(pegawai.NIP || "-")],
      ["Unit Kerja", unitNama, "Jabatan", String(pegawai.NamaJabatan || "-")],
      ["Grade", String(pegawai.KodeGrade || "-"), "Status Pegawai", String(pegawai.StatusPegawai || "-")],
    ],
    columnStyles: {
      0: { fontStyle: "bold", cellWidth: 32, fillColor: [250, 250, 250], textColor: [71, 85, 105] },
      1: { cellWidth: 64 },
      2: { fontStyle: "bold", cellWidth: 30, fillColor: [250, 250, 250], textColor: [71, 85, 105] },
      3: { cellWidth: 56 },
    },
    didParseCell: (data) => {
      if (data.section === "head" && data.column.index === 0) {
        data.cell.colSpan = 4
      }
    },
  })

  y = (doc as any).lastAutoTable.finalY + 6

  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14 },
    theme: "grid",
    styles: {
      fontSize: 8.5,
      cellPadding: 2.8,
      textColor: [17, 24, 39],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [248, 250, 252],
      textColor: [30, 41, 59],
      fontStyle: "bold",
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    head: [["REKAPITULASI KEHADIRAN BULANAN", "JUMLAH", "SATUAN"]],
    body: [
      ["Hari Kerja Efektif", String(absensi.hari_kerja ?? 22), "Hari"],
      ["Total Hadir", String(absensi.hadir ?? 0), "Hari"],
      ["Cuti / Izin", String(absensi.cuti_izin ?? 0), "Hari"],
      ["Tanpa Keterangan (Alfa)", String(absensi.tidak_hadir ?? 0), "Hari"],
      ["Terlambat Masuk (TL)", String(absensi.tl_total ?? 0), "Kali"],
      ["Pulang Sebelum Waktu (PSW)", String(absensi.psw_total ?? 0), "Kali"],
      ["Tingkat Kehadiran", `${absensi.persen_kehadiran ?? 100}%`, "Persentase"],
    ],
    columnStyles: {
      0: { cellWidth: 112 },
      1: { cellWidth: 35, halign: "right", fontStyle: "bold" },
      2: { cellWidth: 35, halign: "center", textColor: [71, 85, 105] },
    },
  })

  y = (doc as any).lastAutoTable.finalY + 6

  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14 },
    theme: "grid",
    styles: {
      fontSize: 8.5,
      cellPadding: 2.6,
      textColor: [17, 24, 39],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [248, 250, 252],
      textColor: [30, 41, 59],
      fontStyle: "bold",
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    head: [["KOMPONEN PENGURANGAN KEHADIRAN", "JUMLAH", "TARIF", "PENGURANGAN"]],
    body:
      komponen.length > 0
        ? komponen.map((k: any) => [
            String(k.Nama || "-"),
            `${k.JumlahHari ?? 0} hari`,
            String(k.TarifPerHari || "-"),
            `${k.PersenPengurangan ?? 0}%`,
          ])
        : [["Tidak ada komponen pengurangan kehadiran", "-", "-", "0%"]],
    columnStyles: {
      0: { cellWidth: 88 },
      1: { cellWidth: 30, halign: "center" },
      2: { cellWidth: 32, halign: "center" },
      3: { cellWidth: 32, halign: "right", fontStyle: "bold" },
    },
  })

  y = (doc as any).lastAutoTable.finalY + 10

  const waktuCetak = new Date().toLocaleString("id-ID")
  doc.setFont("helvetica", "normal")
  doc.setFontSize(8)
  doc.setTextColor(100, 116, 139)
  doc.text(`Dicetak pada ${waktuCetak} • Sumber data: Rekapitulasi Kehadiran Tervalidasi SIREMUN P1`, 14, y)

  const nipClean = String(pegawai.NIP || slip?.IDSlip || "pegawai").replace(/[^a-zA-Z0-9_-]/g, "_")
  const periodeClean = periode.replace(/\s+/g, "-")
  doc.save(`Laporan-Absensi-${nipClean}-${periodeClean}.pdf`)
}

export async function downloadSlipPerbaikanPdf(item: any) {
  const doc = new jsPDF({ unit: "mm", format: "a4" })
  const pageWidth = doc.internal.pageSize.getWidth()
  const unitKerja = String(item?.unit_nama || "Universitas Andalas")
  const nomorSlipPerbaikan = String(item?.nomor_slip_perbaikan || item?.nomor_pengaduan || "-")
  const tanggalSurat = item?.diverifikasi_verifikator_at
    ? new Date(item.diverifikasi_verifikator_at).toLocaleDateString("id-ID", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      })
    : new Date().toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" })

  let y = await renderKopSurat(doc, unitKerja)

  doc.setFont("helvetica", "bold")
  doc.setFontSize(11)
  doc.setTextColor(15, 23, 42)
  doc.text("SLIP PERBAIKAN REMUNERASI P1 (KOREKSI GRADE)", pageWidth / 2, y, { align: "center" })
  y += 4.8

  doc.setFont("helvetica", "normal")
  doc.setFontSize(8.5)
  doc.setTextColor(71, 85, 105)
  doc.text(`Nomor: ${nomorSlipPerbaikan}  •  Periode: ${item?.periode_label || item?.periode || "-"}`, pageWidth / 2, y, {
    align: "center",
  })
  y += 6

  y = renderSectionHeader(doc, y, "1. IDENTITAS PEGAWAI & DATA PENGADUAN")

  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14 },
    theme: "grid",
    styles: {
      fontSize: 7.8,
      cellPadding: 2,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    columnStyles: {
      0: { cellWidth: 42, fontStyle: "bold", fillColor: [248, 250, 252] },
      1: { cellWidth: 49 },
      2: { cellWidth: 42, fontStyle: "bold", fillColor: [248, 250, 252] },
      3: { cellWidth: 49 },
    },
    body: [
      ["Nama Pegawai", String(item?.nama_pegawai || "-"), "Nomor Pengaduan", String(item?.nomor_pengaduan || "-")],
      ["NIP", String(item?.NIP || "-"), "Slip P1 Awal", String(item?.nomor_slip_awal || "-")],
      ["Unit Kerja", unitKerja, "Nomor SK / TMT", `${item?.nomor_sk || "-"} / ${item?.tanggal_berlaku || "-"}`],
      [
        "Jabatan & Grade Awal",
        `${item?.jabatan_lama_nama || "-"} (${item?.grade_lama_kode || "-"})`,
        "Jabatan & Grade Baru",
        `${item?.jabatan_baru_nama || "-"} (${item?.grade_baru_kode || "-"})`,
      ],
    ],
  })

  y = (doc as any).lastAutoTable.finalY + 5
  y = renderSectionHeader(doc, y, "2. PERBANDINGAN PERHITUNGAN P1 (TERBIT VS PERBAIKAN)")

  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14 },
    theme: "grid",
    styles: {
      fontSize: 8,
      cellPadding: 2.2,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [248, 250, 252],
      textColor: [51, 65, 85],
      fontStyle: "bold",
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    head: [
      [
        "Komponen Perhitungan",
        `Perhitungan Terbit (${item?.grade_lama_kode || "Lama"})`,
        `Perhitungan Baru (${item?.grade_baru_kode || "Baru"})`,
      ],
    ],
    body: [
      ["Nilai Jabatan", formatRupiahPdf(item?.nilai_jabatan_lama), formatRupiahPdf(item?.nilai_jabatan_baru)],
      ["P1 Awal (Gross)", formatRupiahPdf(item?.p1_gross_lama), formatRupiahPdf(item?.p1_gross_baru)],
      [
        "Total Potongan (Kehadiran/Status/Hukdis)",
        `- ${formatRupiahPdf(item?.potongan_lama)}`,
        `- ${formatRupiahPdf(item?.potongan_baru)}`,
      ],
      [
        { content: "P1 Bruto", styles: { fontStyle: "bold", fillColor: [248, 250, 252] } },
        { content: formatRupiahPdf(item?.p1_bruto_lama), styles: { fontStyle: "bold", fillColor: [248, 250, 252] } },
        { content: formatRupiahPdf(item?.p1_bruto_baru), styles: { fontStyle: "bold", fillColor: [248, 250, 252] } },
      ],
    ],
    columnStyles: {
      0: { cellWidth: 74 },
      1: { cellWidth: 54, halign: "right" },
      2: { cellWidth: 54, halign: "right" },
    },
  })

  y = (doc as any).lastAutoTable.finalY + 5

  const selisih = Number(item?.selisih_p1 ?? 0)
  const labelSelisih =
    selisih > 0
      ? "SELISIH KURANG BAYAR (TAMBAHAN P1)"
      : selisih < 0
      ? "SELISIH LEBIH BAYAR (PENGURANGAN P1)"
      : "SELISIH PERHITUNGAN (NIHIL)"
  const nilaiSelisihStr = `${selisih > 0 ? "+ " : selisih < 0 ? "- " : ""}${formatRupiahPdf(Math.abs(selisih))}`

  doc.setFillColor(248, 250, 252)
  doc.setDrawColor(51, 65, 85)
  doc.setLineWidth(0.45)
  doc.roundedRect(14, y, pageWidth - 28, 16, 1.5, 1.5, "FD")

  doc.setFont("helvetica", "bold")
  doc.setFontSize(8.8)
  doc.setTextColor(15, 23, 42)
  doc.text(labelSelisih, 18, y + 6)
  doc.setFontSize(12.5)
  doc.text(nilaiSelisihStr, pageWidth - 18, y + 7.5, { align: "right" })

  doc.setFont("helvetica", "italic")
  doc.setFontSize(7.5)
  doc.setTextColor(51, 65, 85)
  doc.text(`Terbilang: # ${angkaKeTerbilang(Math.round(Math.abs(selisih)))} Rupiah #`, 18, y + 12)

  y += 21

  const leftMaxWidth = 98
  let leftY = y
  doc.setFont("helvetica", "bold")
  doc.setFontSize(7.5)
  doc.setTextColor(51, 65, 85)
  doc.text("Catatan Resmi:", 14, leftY)
  leftY += 4

  doc.setFont("helvetica", "normal")
  doc.setFontSize(7.2)
  doc.setTextColor(71, 85, 105)
  const noteLines = doc.splitTextToSize(
    `1. Slip Perbaikan ini diterbitkan resmi melalui sistem SIREMUN-P1 ${unitKerja} sebagai dasar penyesuaian selisih P1.\n2. Data jabatan dan grade pegawai telah diperbarui sesuai hasil verifikasi akhir Tim Verifikator.`,
    leftMaxWidth
  )
  doc.text(noteLines, 14, leftY)

  const ttdCenterX = pageWidth - 52
  let rightY = y
  const namaVerifikator = String(item?.diverifikasi_verifikator_oleh_nama || "Tim Verifikator UPT Remunerasi")
  const nipVerifikator = String(item?.verifikator_nip || "")

  doc.setFont("helvetica", "normal")
  doc.setFontSize(8)
  doc.setTextColor(17, 24, 39)
  doc.text(`Padang, ${tanggalSurat}`, ttdCenterX, rightY, { align: "center" })
  rightY += 4.2

  doc.setFont("helvetica", "bold")
  doc.text("Tim Verifikator UPT Remunerasi", ttdCenterX, rightY, { align: "center" })
  rightY += 5.5

  rightY = await renderApprovalStampPdf(doc, ttdCenterX - 34, rightY, 68, {
    label: "DISETUJUI VERIFIKATOR",
    actor: namaVerifikator,
    timestamp: tanggalSurat,
  })
  rightY += 5

  doc.setFont("helvetica", "bold")
  doc.setFontSize(8)
  doc.setTextColor(17, 24, 39)
  doc.text(namaVerifikator, ttdCenterX, rightY, { align: "center" })
  const uw = doc.getTextWidth(namaVerifikator)
  doc.setDrawColor(17, 24, 39)
  doc.setLineWidth(0.25)
  doc.line(ttdCenterX - uw / 2, rightY + 0.8, ttdCenterX + uw / 2, rightY + 0.8)
  rightY += 4.2
  if (nipVerifikator) {
    doc.setFont("helvetica", "normal")
    doc.setFontSize(7.5)
    doc.text(`NIP. ${nipVerifikator}`, ttdCenterX, rightY, { align: "center" })
  }

  const pageHeight = doc.internal.pageSize.getHeight()
  doc.setDrawColor(226, 232, 240)
  doc.line(14, pageHeight - 14, pageWidth - 14, pageHeight - 14)
  doc.setFont("helvetica", "normal")
  doc.setFontSize(7)
  doc.setTextColor(100, 116, 139)
  doc.text(`SIREMUN-P1 Universitas Andalas • Kode Verifikasi: ${buatKodeVerifikasi(`${nomorSlipPerbaikan}-${item?.NIP || ""}`)}`, 14, pageHeight - 9.5)

  doc.save(`Slip-Perbaikan-P1-${String(item?.NIP || "pegawai")}-${String(item?.periode || "")}.pdf`)
}
