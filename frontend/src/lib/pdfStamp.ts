import type { jsPDF } from "jspdf"

let cachedLogoPng: string | null | undefined

async function getUnandLogoPng(): Promise<string | null> {
  if (cachedLogoPng !== undefined) return cachedLogoPng
  try {
    const img = new Image()
    img.crossOrigin = "anonymous"
    const loaded = await new Promise<boolean>((resolve) => {
      img.onload = () => resolve(true)
      img.onerror = () => resolve(false)
      img.src = "/LOGO UNAND.svg"
    })
    if (!loaded || img.naturalWidth === 0) {
      cachedLogoPng = null
      return null
    }
    const canvas = document.createElement("canvas")
    canvas.width = 128
    canvas.height = 128
    const ctx = canvas.getContext("2d")
    if (!ctx) {
      cachedLogoPng = null
      return null
    }
    ctx.drawImage(img, 0, 0, 128, 128)
    cachedLogoPng = canvas.toDataURL("image/png")
    return cachedLogoPng
  } catch {
    cachedLogoPng = null
    return null
  }
}

export async function renderApprovalStampPdf(
  doc: jsPDF,
  x: number,
  y: number,
  width: number,
  opts: {
    label?: string
    actor?: string | null
    timestamp?: string | null
  }
): Promise<number> {
  const logoPng = await getUnandLogoPng()
  const label = opts.label || "DISETUJUI & DISAHKAN"
  const boxHeight = opts.actor || opts.timestamp ? 14 : 10

  doc.setDrawColor(6, 95, 70)
  doc.setFillColor(236, 253, 245)
  doc.setLineWidth(0.4)
  doc.roundedRect(x, y, width, boxHeight, 1.2, 1.2, "FD")

  let textX = x + 3
  if (logoPng) {
    const iconSize = 8
    doc.addImage(logoPng, "PNG", x + 2.5, y + (boxHeight - iconSize) / 2, iconSize, iconSize)
    textX = x + 12.5
  }

  doc.setDrawColor(6, 95, 70)
  doc.setLineWidth(0.55)
  doc.line(textX, y + 3.6, textX + 0.9, y + 4.5)
  doc.line(textX + 0.9, y + 4.5, textX + 2.6, y + 2.6)

  doc.setFont("helvetica", "bold")
  doc.setFontSize(7.2)
  doc.setTextColor(6, 95, 70)
  doc.text(label, textX + 3.6, y + 4.5, { maxWidth: width - (textX + 3.6 - x) - 2 })

  let lineY = y + 8
  doc.setFont("helvetica", "normal")
  doc.setFontSize(6.5)
  if (opts.actor) {
    doc.text(opts.actor, textX, lineY, { maxWidth: width - (textX - x) - 2 })
    lineY += 3.2
  }
  if (opts.timestamp) {
    doc.text(opts.timestamp, textX, lineY, { maxWidth: width - (textX - x) - 2 })
  }

  doc.setTextColor(17, 24, 39)
  return y + boxHeight
}
