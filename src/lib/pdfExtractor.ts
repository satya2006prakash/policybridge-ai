import * as pdfjsLib from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl

export const MAX_PDF_SIZE_BYTES = 15 * 1024 * 1024 // 15 MB

export interface ExtractedPdfPage {
  pageNumber: number
  pageText: string
}

export interface PdfExtractionResult {
  numPages: number
  pages: ExtractedPdfPage[]
}

export function validatePdfFile(file: File): string | null {
  const isPdfType =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')

  if (!isPdfType) {
    return 'Please select a valid PDF file (.pdf).'
  }

  if (file.size === 0) {
    return 'The selected PDF file is empty (0 bytes).'
  }

  if (file.size > MAX_PDF_SIZE_BYTES) {
    return 'PDF exceeds the 15 MB size limit. Please upload a smaller policy document.'
  }

  return null
}

/**
 * Extracts text page by page using pdfjs-dist while preserving exact page numbers.
 * Throws an honest error if the PDF appears to be scanned/image-only (no selectable text).
 */
export async function extractPdfPages(file: File): Promise<PdfExtractionResult> {
  const arrayBuffer = await file.arrayBuffer()
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer })
  const pdf = await loadingTask.promise

  const pages: ExtractedPdfPage[] = []
  let totalNonWhitespaceChars = 0

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
    const page = await pdf.getPage(pageNumber)
    const textContent = await page.getTextContent()

    const pageText = textContent.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()

    totalNonWhitespaceChars += pageText.replace(/\s+/g, '').length
    pages.push({ pageNumber, pageText })
  }

  if (totalNonWhitespaceChars < 30) {
    throw new Error(
      'No selectable text was found in this PDF. It appears to be a scanned/image-only document and requires OCR before it can be analyzed.'
    )
  }

  return { numPages: pdf.numPages, pages }
}
