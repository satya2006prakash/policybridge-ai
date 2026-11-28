import { useState, type FormEvent } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Eye,
  Loader2,
  Upload,
} from 'lucide-react'
import {
  parseAndSummarizeCsv,
  validateCsvFile,
  type ColumnStats,
  type ParsedCsvResult,
} from '../lib/csvParser'
import { supabase } from '../lib/supabase'
import type { Dataset } from '../types/database'

interface CsvDatasetSectionProps {
  userId: string
  datasets: Dataset[]
  onDatasetsChanged: () => Promise<void>
}

interface StoredColumnMetadata {
  headers?: string[]
  columns?: ColumnStats[]
  previewRows?: string[][]
  warnings?: string[]
}

export function CsvDatasetSection({
  userId,
  datasets,
  onDatasetsChanged,
}: CsvDatasetSectionProps) {
  const [title, setTitle] = useState('')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [progressStep, setProgressStep] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const [inspectedDataset, setInspectedDataset] = useState<Dataset | null>(null)

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMsg(null)
    setSuccessMsg(null)

    if (!supabase) {
      setErrorMsg('Supabase client is not configured.')
      return
    }

    if (!selectedFile) {
      setErrorMsg('Please choose a CSV file to upload.')
      return
    }

    const validationError = validateCsvFile(selectedFile)
    if (validationError) {
      setErrorMsg(validationError)
      return
    }

    const datasetTitle = title.trim() || selectedFile.name.replace(/\.csv$/i, '')
    const safeFileName = selectedFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')
    const storagePath = `${userId}/datasets/${Date.now()}_${safeFileName}`

    try {
      setProgressStep('Validating CSV headers and computing statistics...')
      const parsed: ParsedCsvResult = await parseAndSummarizeCsv(selectedFile)

      setProgressStep('Uploading CSV to private storage...')
      const { error: uploadError } = await supabase.storage
        .from('policy-files')
        .upload(storagePath, selectedFile, {
          contentType: 'text/csv',
          upsert: false,
        })

      if (uploadError) {
        throw new Error(`Storage upload failed: ${uploadError.message}`)
      }

      setProgressStep('Saving dataset metadata and statistics...')
      const { data: inserted, error: insertError } = await supabase
        .from('datasets')
        .insert({
          uploaded_by: userId,
          title: datasetTitle,
          storage_path: storagePath,
          file_type: 'text/csv',
          row_count: parsed.totalRows,
          column_metadata: {
            headers: parsed.headers,
            columns: parsed.columns,
            previewRows: parsed.previewRows,
            warnings: parsed.warnings,
          },
          status: 'ready',
        })
        .select('*')
        .single()

      if (insertError || !inserted) {
        throw new Error(
          `Database insert failed: ${insertError?.message ?? 'Unknown error'}`
        )
      }

      await supabase.from('audit_logs').insert({
        actor_id: userId,
        action: 'dataset.uploaded_and_summarized',
        entity_type: 'datasets',
        entity_id: (inserted as Dataset).id,
        metadata: {
          title: datasetTitle,
          row_count: parsed.totalRows,
          column_count: parsed.headers.length,
        },
      })

      setSuccessMsg(
        `Uploaded "${datasetTitle}" (${parsed.totalRows.toLocaleString()} rows, ${parsed.headers.length} columns).`
      )
      setTitle('')
      setSelectedFile(null)
      setInspectedDataset(inserted as Dataset)
      await onDatasetsChanged()
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unexpected CSV processing error.'
      )
    } finally {
      setProgressStep(null)
    }
  }

  const meta = (inspectedDataset?.column_metadata ?? null) as StoredColumnMetadata | null
  const numericColumns = (meta?.columns ?? []).filter((c) => c.type === 'numeric')

  return (
    <div className="space-y-6">
      {/* Upload Form */}
      <form
        onSubmit={handleUpload}
        className="rounded-xl border border-slate-200 bg-white p-6"
      >
        <h2 className="text-base font-semibold text-navy-900">
          Upload Implementation CSV Dataset
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Max size: 5 MB (up to 25,000 rows). Cell values are treated strictly as plain
          text—formulas are never executed.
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
              htmlFor="dataset-title"
              className="block text-xs font-medium text-slate-700"
            >
              Dataset Title
            </label>
            <input
              id="dataset-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. District Implementation Report 2024–25"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-navy-700 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="csv-file"
              className="block text-xs font-medium text-slate-700"
            >
              CSV File (.csv, UTF-8)
            </label>
            <input
              id="csv-file"
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
              className="mt-1 block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-navy-900 hover:file:bg-slate-200"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={Boolean(progressStep)}
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {progressStep ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              {progressStep}
            </>
          ) : (
            <>
              <Upload className="h-4 w-4" aria-hidden="true" />
              Upload, Preview &amp; Compute Stats
            </>
          )}
        </button>
      </form>

      {/* Dataset List */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-base font-semibold text-navy-900">
          Uploaded Datasets ({datasets.length})
        </h2>

        {datasets.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">
            No CSV datasets uploaded yet. Upload a genuine public dataset above to
            preview rows and inspect numeric statistics.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-200">
            {datasets.map((ds) => (
              <li
                key={ds.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3.5"
              >
                <div className="flex items-start gap-3">
                  <Database
                    className="mt-0.5 h-5 w-5 shrink-0 text-saffron-600"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-sm font-semibold text-navy-900">{ds.title}</p>
                    <p className="text-xs text-slate-500">
                      {(ds.row_count ?? 0).toLocaleString()} rows • Status:{' '}
                      <span className="font-semibold text-india-green-700">
                        {ds.status}
                      </span>
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setInspectedDataset(ds)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  Preview &amp; Stats
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Preview & Deterministic Statistics */}
      {inspectedDataset && meta && (
        <div className="space-y-6 rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-base font-semibold text-navy-900">
                Dataset Summary: {inspectedDataset.title}
              </h3>
              <p className="text-xs text-slate-500">
                {(inspectedDataset.row_count ?? 0).toLocaleString()} total rows &bull;{' '}
                {meta.headers?.length ?? 0} columns
              </p>
            </div>
            <button
              type="button"
              onClick={() => setInspectedDataset(null)}
              className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100"
            >
              Close
            </button>
          </div>

          {meta.warnings && meta.warnings.length > 0 && (
            <div className="rounded-lg border border-saffron-600/30 bg-saffron-50 p-3 text-xs text-amber-950">
              {meta.warnings.join(' ')}
            </div>
          )}

          {/* Numeric Column Statistics */}
          <div>
            <h4 className="text-sm font-semibold text-navy-900">
              Deterministic Numeric Column Statistics
            </h4>
            {numericColumns.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                No purely numeric columns were detected in this dataset.
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Column</th>
                      <th className="px-3 py-2">Count</th>
                      <th className="px-3 py-2">Missing</th>
                      <th className="px-3 py-2">Min</th>
                      <th className="px-3 py-2">Max</th>
                      <th className="px-3 py-2">Mean</th>
                      <th className="px-3 py-2">Sum</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {numericColumns.map((col) => (
                      <tr key={col.name}>
                        <td className="px-3 py-2 font-semibold text-navy-900">
                          {col.name}
                        </td>
                        <td className="px-3 py-2">{col.nonEmptyCount}</td>
                        <td className="px-3 py-2">{col.missingCount}</td>
                        <td className="px-3 py-2">{col.min}</td>
                        <td className="px-3 py-2">{col.max}</td>
                        <td className="px-3 py-2">{col.mean}</td>
                        <td className="px-3 py-2">{col.sum}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Row Preview */}
          <div>
            <h4 className="text-sm font-semibold text-navy-900">
              Row Preview (First {meta.previewRows?.length ?? 0} rows)
            </h4>
            <div className="mt-3 max-h-80 overflow-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    {(meta.headers ?? []).map((header, idx) => (
                      <th key={`${header}-${idx}`} className="px-3 py-2 font-semibold">
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {(meta.previewRows ?? []).map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-slate-50">
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="whitespace-nowrap px-3 py-2 text-slate-700">
                          {cell || '—'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
