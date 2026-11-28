export const MAX_CSV_SIZE_BYTES = 5 * 1024 * 1024 // 5 MB
export const MAX_CSV_ROWS = 25000
export const PREVIEW_ROW_LIMIT = 20

export interface ColumnStats {
  name: string
  type: 'numeric' | 'text'
  nonEmptyCount: number
  missingCount: number
  min?: number
  max?: number
  mean?: number
  sum?: number
}

export interface ParsedCsvResult {
  headers: string[]
  totalRows: number
  previewRows: string[][]
  columns: ColumnStats[]
  warnings: string[]
}

export function validateCsvFile(file: File): string | null {
  const isCsv =
    file.type === 'text/csv' ||
    file.type === 'application/vnd.ms-excel' ||
    file.name.toLowerCase().endsWith('.csv')

  if (!isCsv) {
    return 'Please select a valid CSV file (.csv).'
  }
  if (file.size === 0) {
    return 'The selected CSV file is empty (0 bytes).'
  }
  if (file.size > MAX_CSV_SIZE_BYTES) {
    return 'CSV exceeds the 5 MB size limit.'
  }
  return null
}

/**
 * RFC-4180 style CSV parser supporting quoted fields, escaped quotes (""),
 * and CRLF/LF line endings. Treats all values strictly as plain text.
 */
function parseCsvRows(text: string): string[][] {
  const rows: string[][] = []
  let currentRow: string[] = []
  let currentCell = ''
  let inQuotes = false

  // Strip UTF-8 BOM if present
  const input = text.startsWith('\uFEFF') ? text.slice(1) : text

  for (let i = 0; i < input.length; i++) {
    const ch = input[i]

    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          currentCell += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        currentCell += ch
      }
      continue
    }

    if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      currentRow.push(currentCell.trim())
      currentCell = ''
    } else if (ch === '\r') {
      if (input[i + 1] === '\n') i++
      currentRow.push(currentCell.trim())
      if (currentRow.some((cell) => cell !== '')) {
        rows.push(currentRow)
      }
      currentRow = []
      currentCell = ''
    } else if (ch === '\n') {
      currentRow.push(currentCell.trim())
      if (currentRow.some((cell) => cell !== '')) {
        rows.push(currentRow)
      }
      currentRow = []
      currentCell = ''
    } else {
      currentCell += ch
    }
  }

  if (inQuotes) {
    throw new Error('Malformed CSV: unclosed quotation mark detected.')
  }

  currentRow.push(currentCell.trim())
  if (currentRow.some((cell) => cell !== '')) {
    rows.push(currentRow)
  }

  return rows
}

function parseStrictNumber(value: string): number | null {
  if (!value) return null
  const cleaned = value.replace(/,/g, '')
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return null
  const num = Number(cleaned)
  return Number.isFinite(num) ? num : null
}

export async function parseAndSummarizeCsv(
  file: File
): Promise<ParsedCsvResult> {
  const rawText = await file.text()

  if (rawText.includes('\u0000')) {
    throw new Error(
      'Invalid CSV encoding: binary or null bytes detected. Please upload a UTF-8 CSV file.'
    )
  }

  const allRows = parseCsvRows(rawText)
  if (allRows.length < 2) {
    throw new Error(
      'CSV must include a header row and at least one data row.'
    )
  }

  const headers = allRows[0]
  if (headers.length === 0 || headers.every((h) => h === '')) {
    throw new Error('CSV header row is empty.')
  }

  const dataRows = allRows.slice(1)
  if (dataRows.length > MAX_CSV_ROWS) {
    throw new Error(
      `CSV has ${dataRows.length.toLocaleString()} rows, exceeding the ${MAX_CSV_ROWS.toLocaleString()}-row MVP limit.`
    )
  }

  const warnings: string[] = []
  let malformedRowCount = 0
  const normalizedRows: string[][] = []

  for (const row of dataRows) {
    if (row.length !== headers.length) {
      malformedRowCount++
      if (malformedRowCount > Math.max(5, Math.floor(dataRows.length * 0.1))) {
        throw new Error(
          `Malformed CSV: too many rows have ${row.length} columns instead of ${headers.length}.`
        )
      }
      const padded = headers.map((_, idx) => row[idx] ?? '')
      normalizedRows.push(padded)
    } else {
      normalizedRows.push(row)
    }
  }

  if (malformedRowCount > 0) {
    warnings.push(
      `${malformedRowCount} row(s) had a different column count and were normalized.`
    )
  }

  const columns: ColumnStats[] = headers.map((header, colIdx) => {
    let nonEmptyCount = 0
    let missingCount = 0
    const numericValues: number[] = []
    let allNonEmptyAreNumeric = true

    for (const row of normalizedRows) {
      const cell = row[colIdx] ?? ''
      if (cell === '' || cell.toLowerCase() === 'na' || cell.toLowerCase() === 'null') {
        missingCount++
        continue
      }
      nonEmptyCount++
      const parsed = parseStrictNumber(cell)
      if (parsed === null) {
        allNonEmptyAreNumeric = false
      } else {
        numericValues.push(parsed)
      }
    }

    const isNumericColumn =
      nonEmptyCount > 0 && allNonEmptyAreNumeric && numericValues.length === nonEmptyCount

    if (!isNumericColumn) {
      return {
        name: header || `Column ${colIdx + 1}`,
        type: 'text',
        nonEmptyCount,
        missingCount,
      }
    }

    let min = numericValues[0]
    let max = numericValues[0]
    let sum = 0
    for (const v of numericValues) {
      if (v < min) min = v
      if (v > max) max = v
      sum += v
    }

    return {
      name: header || `Column ${colIdx + 1}`,
      type: 'numeric',
      nonEmptyCount,
      missingCount,
      min: Number(min.toFixed(4)),
      max: Number(max.toFixed(4)),
      sum: Number(sum.toFixed(4)),
      mean: Number((sum / numericValues.length).toFixed(4)),
    }
  })

  return {
    headers: headers.map((h, i) => h || `Column ${i + 1}`),
    totalRows: normalizedRows.length,
    previewRows: normalizedRows.slice(0, PREVIEW_ROW_LIMIT),
    columns,
    warnings,
  }
}
