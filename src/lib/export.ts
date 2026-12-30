import ExcelJS from "exceljs"
import PDFDocument from "pdfkit"

export interface ReportColumn {
  key: string
  label: string
}

function cellValue(row: Record<string, unknown>, key: string) {
  const value = row[key]
  if (value === null || value === undefined) return ""
  return value
}

function escapeCsvValue(value: unknown) {
  const str = String(value)
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

// FR-026: CSV export needs no external dependency — plain string building is
// sufficient and avoids adding risk for the simplest format.
export function toCSV(columns: ReportColumn[], rows: Record<string, unknown>[]) {
  const header = columns.map((c) => escapeCsvValue(c.label)).join(",")
  const lines = rows.map((row) => columns.map((c) => escapeCsvValue(cellValue(row, c.key))).join(","))
  return [header, ...lines].join("\n")
}

export async function toExcelBuffer(sheetName: string, columns: ReportColumn[], rows: Record<string, unknown>[]) {
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet(sheetName)
  sheet.columns = columns.map((c) => ({ header: c.label, key: c.key, width: 20 }))
  sheet.addRows(rows)
  sheet.getRow(1).font = { bold: true }
  const buffer = await workbook.xlsx.writeBuffer()
  return Buffer.from(buffer)
}

export function toPDFBuffer(title: string, columns: ReportColumn[], rows: Record<string, unknown>[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: "A4", layout: "landscape" })
    const chunks: Buffer[] = []
    doc.on("data", (chunk) => chunks.push(chunk))
    doc.on("end", () => resolve(Buffer.concat(chunks)))
    doc.on("error", reject)

    doc.fontSize(16).text(title, { align: "left" })
    doc.moveDown()

    const colWidth = (doc.page.width - doc.page.margins.left - doc.page.margins.right) / columns.length
    doc.fontSize(9).font("Helvetica-Bold")
    let y = doc.y
    columns.forEach((col, i) => {
      doc.text(col.label, doc.page.margins.left + i * colWidth, y, { width: colWidth })
    })
    doc.font("Helvetica")
    doc.moveDown()

    rows.forEach((row) => {
      y = doc.y
      if (y > doc.page.height - doc.page.margins.bottom - 20) {
        doc.addPage()
        y = doc.y
      }
      columns.forEach((col, i) => {
        doc.text(String(cellValue(row, col.key)), doc.page.margins.left + i * colWidth, y, { width: colWidth })
      })
      doc.moveDown(0.5)
    })

    doc.end()
  })
}
