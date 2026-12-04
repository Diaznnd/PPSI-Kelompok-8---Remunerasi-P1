import { jsPDF } from "jspdf"
import autoTable from "jspdf-autotable"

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

export async function downloadAmprahPdf(amprah: any, unitNamaFallback = "Unit Kerja") {
  const unitNama = amprah?.unit?.nama || amprah?.unit_nama || unitNamaFallback
  const rows = Array.isArray(amprah?.data) ? amprah.data : []
  const ringkasan = amprah?.ringkasan || {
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

  const kop = amprah?.kop || {}
  const kementerian = kop.kementerian || "KEMENTERIAN PENDIDIKAN TINGGI, SAINS DAN TEKNOLOGI"
  const universitas = kop.universitas || "UNIVERSITAS ANDALAS"
  const upt = kop.upt || "UPT REMUNERASI"
  const alamat = kop.alamat || "Alamat : Gedung Rektorat, Limau Manis Padang Kode Pos 25163"
  const kontak = kop.kontak || "Telepon : 0751-71181,71175,71086,71087,71699 Faksimile : 0751-71085"
  const webEmail = kop.web_email || "Website: www.unand.ac.id   e-mail : sekretariatrektor@unand.ac.id"

  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" })
  const pageWidth = doc.internal.pageSize.getWidth()

  const logoDataUrl = await loadLogoDataUrl()
  if (logoDataUrl) {
    doc.addImage(logoDataUrl, "PNG", 14, 11, 22, 22)
  }

  // Kop Surat Tengah
  const centerX = logoDataUrl ? pageWidth / 2 + 6 : pageWidth / 2
  doc.setFont("times", "bold")
  doc.setFontSize(10)
  doc.text(kementerian, centerX, 14, { align: "center" })
  doc.setFontSize(12)
  doc.text(universitas, centerX, 19, { align: "center" })
  doc.setFontSize(11)
  doc.text(upt, centerX, 24, { align: "center" })

  doc.setFont("helvetica", "normal")
  doc.setFontSize(8)
  doc.text(alamat, centerX, 29, { align: "center" })
  doc.text(kontak, centerX, 33, { align: "center" })
  doc.text(webEmail, centerX, 37, { align: "center" })

  // Garis Ganda Kop Surat
  doc.setLineWidth(0.75)
  doc.line(12, 40, pageWidth - 12, 40)
  doc.setLineWidth(0.25)
  doc.line(12, 41.3, pageWidth - 12, 41.3)

  // Judul Surat
  doc.setFont("times", "bold")
  doc.setFontSize(12)
  doc.text("DAFTAR AMPRAH REMUNERASI P1", pageWidth / 2, 48.5, { align: "center" })
  const titleWidth = doc.getTextWidth("DAFTAR AMPRAH REMUNERASI P1")
  doc.setLineWidth(0.3)
  doc.line(pageWidth / 2 - titleWidth / 2, 49.5, pageWidth / 2 + titleWidth / 2, 49.5)

  if (amprah?.nomor) {
    doc.setFont("helvetica", "normal")
    doc.setFontSize(9)
    doc.text(`Nomor: ${amprah.nomor}`, pageWidth / 2, 54.5, { align: "center" })
  }

  // Metadata Dokumen
  doc.setFont("helvetica", "normal")
  doc.setFontSize(8.5)
  const metaY = 61
  doc.text(`Satuan Kerja      : ${universitas}`, 12, metaY)
  doc.text(`Unit / Fakultas   : ${unitNama}`, 12, metaY + 4.5)
  doc.text(`Nomor / Tanggal   : ${amprah?.nomor || "-"} / ${amprah?.terbit || "-"}`, 12, metaY + 9)
  doc.text(
    `Periode           : ${amprah?.periode || "-"}${amprah?.bulan_bayar ? ` (Dibayarkan ${amprah.bulan_bayar})` : ""}`,
    12,
    metaY + 13.5
  )

  // Tabel Detail Pembayaran Lengkap (14 Kolom seperti UPT Remunerasi)
  autoTable(doc, {
    startY: metaY + 18,
    margin: { left: 12, right: 12 },
    head: [
      [
        "No",
        "Nama / NIP",
        "Gol. / NPWP",
        "Jabatan / Unit Kerja",
        "Grade",
        "Nilai Grade",
        "Remunerasi P1",
        "Pengurangan",
        "Jumlah Bruto",
        "Pajak",
        "Pajak TER",
        "Tab. Pajak",
        "Jumlah Netto",
        "Tanda Tangan",
      ],
    ],
    body: [
      ...rows.map((item: any, i: number) => {
        const pajakTer = Number(item.pajakTer ?? item.pajak_ter ?? 0)
        const tabPajak = Number(item.tabPajak ?? item.tab_pajak ?? 0)
        return [
          String(i + 1),
          `${item.nama || "-"}\n${item.nip || "-"}`,
          `${item.pangkat || "-"}\n${item.npwp || "-"}`,
          `${item.jabatan || "-"}\n${unitNama}`,
          `G${item.grade || "-"}`,
          (item.remGrade || 0).toLocaleString("id-ID"),
          (item.remP1 || 0).toLocaleString("id-ID"),
          (item.pengurangan || 0).toLocaleString("id-ID"),
          (item.bruto || 0).toLocaleString("id-ID"),
          (item.pajak || 0).toLocaleString("id-ID"),
          pajakTer.toLocaleString("id-ID"),
          tabPajak.toLocaleString("id-ID"),
          (item.netto || 0).toLocaleString("id-ID"),
          `${i + 1}. ........`,
        ]
      }),
      [
        {
          content: `TOTAL (${ringkasan.pegawai} pegawai)`,
          colSpan: 6,
          styles: { halign: "right", fontStyle: "bold" },
        },
        { content: (ringkasan.remP1 || 0).toLocaleString("id-ID"), styles: { halign: "right", fontStyle: "bold" } },
        { content: (ringkasan.pengurangan || 0).toLocaleString("id-ID"), styles: { halign: "right", fontStyle: "bold" } },
        { content: (ringkasan.bruto || 0).toLocaleString("id-ID"), styles: { halign: "right", fontStyle: "bold" } },
        { content: (ringkasan.pajak || 0).toLocaleString("id-ID"), styles: { halign: "right", fontStyle: "bold" } },
        { content: totalPajakTer.toLocaleString("id-ID"), styles: { halign: "right", fontStyle: "bold" } },
        { content: totalTabPajak.toLocaleString("id-ID"), styles: { halign: "right", fontStyle: "bold" } },
        { content: (ringkasan.netto || 0).toLocaleString("id-ID"), styles: { halign: "right", fontStyle: "bold" } },
        { content: "", styles: { fontStyle: "bold" } },
      ],
    ],
    theme: "grid",
    styles: { fontSize: 6.5, cellPadding: 1.5, lineColor: [0, 0, 0], lineWidth: 0.15, textColor: [0, 0, 0] },
    headStyles: { fillColor: [243, 244, 246], textColor: [0, 0, 0], fontStyle: "bold", halign: "center" },
    columnStyles: {
      0: { halign: "center", cellWidth: 7 },
      4: { halign: "center", cellWidth: 11 },
      5: { halign: "right" },
      6: { halign: "right" },
      7: { halign: "right" },
      8: { halign: "right" },
      9: { halign: "right" },
      10: { halign: "right" },
      11: { halign: "right" },
      12: { halign: "right", fontStyle: "bold" },
      13: { halign: "center", cellWidth: 16 },
    },
  })

  const finalY = ((doc as any).lastAutoTable?.finalY || 140) + 8
  const pageHeight = doc.internal.pageSize.getHeight()
  let sigY = finalY
  if (sigY + 34 > pageHeight) {
    doc.addPage()
    sigY = 20
  }

  doc.setFontSize(8.5)
  doc.setFont("helvetica", "normal")
  doc.text("Mengetahui / Setuju Bayar,", pageWidth - 72, sigY)
  doc.setFont("helvetica", "bold")
  doc.text("Pejabat Pembuat Komitmen (PPK)", pageWidth - 72, sigY + 4.5)
  doc.setFont("helvetica", "normal")
  doc.text(amprah?.ppk_nama || "Pejabat Pembuat Komitmen (PPK)", pageWidth - 72, sigY + 22)
  doc.text(`NIP ${amprah?.ppk_nip || "-"}`, pageWidth - 72, sigY + 26.5)

  const safeNomor = String(amprah?.nomor || amprah?.id || "dokumen").replace(/[^a-zA-Z0-9_-]/g, "_")
  doc.save(`Amprah_${safeNomor}.pdf`)
}
