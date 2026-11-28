import { useState, type FormEvent } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  Loader2,
  Upload,
} from 'lucide-react'
import { extractPdfPages, validatePdfFile } from '../lib/pdfExtractor'
import { supabase } from '../lib/supabase'
import type { DocumentPage, PolicyDocument } from '../types/database'

interface PolicyPdfSectionProps {
  userId: string
  documents: PolicyDocument[]
  onDocumentsChanged: () => Promise<void>
}

export function PolicyPdfSection({
  userId,
  documents,
  onDocumentsChanged,
}: PolicyPdfSectionProps) {
  const [title, setTitle] = useState('')
  const [sourceName, setSourceName] = useState('')
  const [sourceUrl, setSourceUrl] = useState('')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)

  const [progressStep, setProgressStep] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  // Page viewer state
  const [activeDoc, setActiveDoc] = useState<PolicyDocument | null>(null)
  const [pages, setPages] = useState<DocumentPage[]>([])
  const [currentPageIdx, setCurrentPageIdx] = useState(0)
  const [loadingPages, setLoadingPages] = useState(false)

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMsg(null)
    setSuccessMsg(null)

    if (!supabase) {
      setErrorMsg('Supabase client is not configured.')
      return
    }

    if (!selectedFile) {
      setErrorMsg('Please choose a PDF file to upload.')
      return
    }

    const validationError = validatePdfFile(selectedFile)
    if (validationError) {
      setErrorMsg(validationError)
      return
    }

    const docTitle = title.trim() || selectedFile.name.replace(/\.pdf$/i, '')
    const safeFileName = selectedFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')
    const storagePath = `${userId}/${Date.now()}_${safeFileName}`

    let createdDocId: string | null = null

    try {
      setProgressStep('Uploading PDF to private storage...')
      const { error: uploadError } = await supabase.storage
        .from('policy-files')
        .upload(storagePath, selectedFile, {
          contentType: 'application/pdf',
          upsert: false,
        })

      if (uploadError) {
        throw new Error(`Storage upload failed: ${uploadError.message}`)
      }

      setProgressStep('Creating document record...')
      const { data: docRow, error: insertError } = await supabase
        .from('documents')
        .insert({
          uploaded_by: userId,
          title: docTitle,
          source_name: sourceName.trim() || null,
          source_url: sourceUrl.trim() || null,
          storage_path: storagePath,
          mime_type: 'application/pdf',
          file_size: selectedFile.size,
          status: 'processing',
        })
        .select('*')
        .single()

      if (insertError || !docRow) {
        throw new Error(
          `Database insert failed: ${insertError?.message ?? 'Unknown error'}`
        )
      }

      createdDocId = (docRow as PolicyDocument).id

      setProgressStep('Extracting text page by page...')
      const extracted = await extractPdfPages(selectedFile)

      setProgressStep(
        `Saving ${extracted.numPages} page references to database...`
      )
      const pageRows = extracted.pages.map((p) => ({
        document_id: createdDocId!,
        page_number: p.pageNumber,
        page_text: p.pageText,
      }))

      const { error: pagesError } = await supabase
        .from('document_pages')
        .insert(pageRows)

      if (pagesError) {
        throw new Error(`Failed to save extracted pages: ${pagesError.message}`)
      }

      const { error: readyError } = await supabase
        .from('documents')
        .update({ status: 'ready' })
        .eq('id', createdDocId)

      if (readyError) {
        throw new Error(`Failed to mark document ready: ${readyError.message}`)
      }

      await supabase.from('audit_logs').insert({
        actor_id: userId,
        action: 'document.uploaded_and_extracted',
        entity_type: 'documents',
        entity_id: createdDocId,
        metadata: { title: docTitle, num_pages: extracted.numPages },
      })

      setSuccessMsg(
        `Uploaded "${docTitle}" and extracted ${extracted.numPages} pages with page references.`
      )
      setTitle('')
      setSourceName('')
      setSourceUrl('')
      setSelectedFile(null)
      await onDocumentsChanged()
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unexpected PDF processing error.'
      if (createdDocId && supabase) {
        await supabase
          .from('documents')
          .update({ status: 'failed' })
          .eq('id', createdDocId)
        await onDocumentsChanged()
      }
      setErrorMsg(message)
    } finally {
      setProgressStep(null)
    }
  }

  async function openPageViewer(doc: PolicyDocument) {
    if (!supabase) return
    setActiveDoc(doc)
    setLoadingPages(true)
    setCurrentPageIdx(0)

    const { data, error } = await supabase
      .from('document_pages')
      .select('*')
      .eq('document_id', doc.id)
      .order('page_number', { ascending: true })

    if (!error && data) {
      setPages(data as DocumentPage[])
    } else {
      setPages([])
    }
    setLoadingPages(false)
  }

  const currentPage = pages[currentPageIdx] ?? null

  return (
    <div className="space-y-6">
      {/* Upload Form */}
      <form
        onSubmit={handleUpload}
        className="rounded-xl border border-slate-200 bg-white p-6"
      >
        <h2 className="text-base font-semibold text-navy-900">
          Upload Public Policy PDF
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Max size: 15 MB. Files are stored privately and extracted page by page for
          traceable citations.
        </p>

        {errorMsg && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-xs text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div
            role="status"
            className="mt-4 flex items-start gap-2.5 rounded-lg border border-india-green-700/20 bg-india-green-50 p-3.5 text-xs text-india-green-700"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{successMsg}</span>
          </div>
        )}

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="policy-title"
              className="block text-xs font-medium text-slate-700"
            >
              Policy Title
            </label>
            <input
              id="policy-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. MGNREGA Operational Guidelines"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-navy-700 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="source-name"
              className="block text-xs font-medium text-slate-700"
            >
              Source Ministry / Authority
            </label>
            <input
              id="source-name"
              type="text"
              value={sourceName}
              onChange={(e) => setSourceName(e.target.value)}
              placeholder="e.g. Ministry of Rural Development"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-navy-700 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="source-url"
              className="block text-xs font-medium text-slate-700"
            >
              Official Source URL (optional)
            </label>
            <input
              id="source-url"
              type="url"
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder="https://..."
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-navy-700 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="pdf-file"
              className="block text-xs font-medium text-slate-700"
            >
              Policy PDF File (.pdf, max 15 MB)
            </label>
            <input
              id="pdf-file"
              type="file"
              accept="application/pdf,.pdf"
              onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
              className="mt-1 block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-navy-900 hover:file:bg-slate-200"
            />
          </div>
        </div>

        <div className="mt-5 flex items-center gap-3">
          <button
            type="submit"
            disabled={Boolean(progressStep)}
            className="inline-flex items-center gap-2 rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {progressStep ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                {progressStep}
              </>
            ) : (
              <>
                <Upload className="h-4 w-4" aria-hidden="true" />
                Upload &amp; Extract Pages
              </>
            )}
          </button>
        </div>
      </form>

      {/* Document Library */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-base font-semibold text-navy-900">
          Uploaded Policy Documents ({documents.length})
        </h2>

        {documents.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">
            No policy PDFs uploaded yet. Upload a genuine public policy PDF above to
            extract its pages.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-200">
            {documents.map((doc) => (
              <li
                key={doc.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3.5"
              >
                <div className="flex items-start gap-3">
                  <FileText
                    className="mt-0.5 h-5 w-5 shrink-0 text-navy-900"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-sm font-semibold text-navy-900">{doc.title}</p>
                    <p className="text-xs text-slate-500">
                      {doc.source_name ? `${doc.source_name} • ` : ''}
                      {(doc.file_size / 1024).toFixed(1)} KB • Status:{' '}
                      <span
                        className={`font-semibold ${
                          doc.status === 'ready'
                            ? 'text-india-green-700'
                            : doc.status === 'failed'
                              ? 'text-red-700'
                              : 'text-saffron-600'
                        }`}
                      >
                        {doc.status}
                      </span>
                    </p>
                  </div>
                </div>

                {doc.status === 'ready' && (
                  <button
                    type="button"
                    onClick={() => void openPageViewer(doc)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50"
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    View Extracted Pages
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Page-by-Page Text Viewer */}
      {activeDoc && (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-base font-semibold text-navy-900">
                Extracted Text: {activeDoc.title}
              </h3>
              <p className="text-xs text-slate-500">
                {pages.length > 0
                  ? `Showing Page ${currentPage?.page_number ?? 1} of ${pages.length}`
                  : 'No extracted pages found'}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPageIdx === 0 || loadingPages}
                onClick={() => setCurrentPageIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Prev
              </button>
              <button
                type="button"
                disabled={currentPageIdx >= pages.length - 1 || loadingPages}
                onClick={() =>
                  setCurrentPageIdx((i) => Math.min(pages.length - 1, i + 1))
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setActiveDoc(null)}
                className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100"
              >
                Close
              </button>
            </div>
          </div>

          {loadingPages ? (
            <div className="flex items-center gap-2 py-8 text-sm text-slate-600">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Loading extracted pages...
            </div>
          ) : currentPage ? (
            <div className="mt-4 max-h-80 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-800 whitespace-pre-wrap">
              {currentPage.page_text || '(This page contained no selectable text.)'}
            </div>
          ) : null}
        </div>
      )}
    </div>
  )
}
