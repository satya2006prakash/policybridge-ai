import { useState, type FormEvent } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Loader2,
  Send,
  Sparkles,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { Analysis, Dataset, PolicyDocument } from '../types/database'

interface AnalysisSectionProps {
  userId: string
  documents: PolicyDocument[]
  datasets: Dataset[]
  analyses: Analysis[]
  onAnalysesChanged: () => Promise<void>
}

interface FindingDetail {
  id: string
  title: string
  description: string
  finding_type: string
  confidence: 'low' | 'medium' | 'high'
  limitations: string
  evidence_items: {
    id: string
    page_number: number | null
    evidence_description: string
    quoted_text: string | null
  }[]
  recommendations: {
    id: string
    recommendation_text: string
  }[]
}

interface ReviewItem {
  id: string
  decision: string
  comments: string
  created_at: string
}

interface ExtendedAnalysis extends Analysis {
  policy_summary?: string | null
}

export function AnalysisSection({
  userId,
  documents,
  datasets,
  analyses,
  onAnalysesChanged,
}: AnalysisSectionProps) {
  const readyDocs = documents.filter((d) => d.status === 'ready')
  const readyDatasets = datasets.filter((ds) => ds.status === 'ready')

  const [selectedDocId, setSelectedDocId] = useState('')
  const [selectedDatasetId, setSelectedDatasetId] = useState('')
  const [provider, setProvider] = useState<'openai' | 'gemini'>('openai')
  const [running, setRunning] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const [activeAnalysis, setActiveAnalysis] = useState<ExtendedAnalysis | null>(
    null
  )
  const [findings, setFindings] = useState<FindingDetail[]>([])
  const [reviews, setReviews] = useState<ReviewItem[]>([])
  const [loadingDetails, setLoadingDetails] = useState(false)
  const [submittingReview, setSubmittingReview] = useState(false)

  async function loadAnalysisDetails(analysis: ExtendedAnalysis) {
    if (!supabase) return
    setActiveAnalysis(analysis)
    setLoadingDetails(true)

    const [findingsRes, reviewsRes] = await Promise.all([
      supabase
        .from('findings')
        .select(
          'id, title, description, finding_type, confidence, limitations, evidence_items(id, page_number, evidence_description, quoted_text), recommendations(id, recommendation_text)'
        )
        .eq('analysis_id', analysis.id)
        .order('created_at', { ascending: true }),
      supabase
        .from('reviews')
        .select('id, decision, comments, created_at')
        .eq('analysis_id', analysis.id)
        .order('created_at', { ascending: false }),
    ])

    if (!findingsRes.error && findingsRes.data) {
      setFindings(findingsRes.data as FindingDetail[])
    } else {
      setFindings([])
    }

    if (!reviewsRes.error && reviewsRes.data) {
      setReviews(reviewsRes.data as ReviewItem[])
    } else {
      setReviews([])
    }

    setLoadingDetails(false)
  }

  async function handleRunAnalysis(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMsg(null)
    setSuccessMsg(null)

    if (!supabase) {
      setErrorMsg('Supabase is not configured.')
      return
    }
    if (!selectedDocId) {
      setErrorMsg('Please select a ready Policy PDF document.')
      return
    }

    setRunning(true)
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession()

      if (!session?.access_token) {
        throw new Error('Your session expired. Please sign in again.')
      }

      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          documentId: selectedDocId,
          datasetId: selectedDatasetId || null,
          provider,
        }),
      })

      const payload = (await res.json()) as {
        error?: string
        analysisId?: string
        modelName?: string
        verifiedCitations?: number
        discardedCitations?: number
      }

      if (!res.ok) {
        throw new Error(payload.error || `Analysis failed (${res.status}).`)
      }

      setSuccessMsg(
        `Analysis completed with ${payload.modelName}. Verified citations: ${payload.verifiedCitations ?? 0}, discarded unverified citations: ${payload.discardedCitations ?? 0}.`
      )
      await onAnalysesChanged()

      if (payload.analysisId) {
        const { data: freshAnalysis } = await supabase
          .from('analyses')
          .select('*')
          .eq('id', payload.analysisId)
          .single()
        if (freshAnalysis) {
          await loadAnalysisDetails(freshAnalysis as ExtendedAnalysis)
        }
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to complete AI analysis.'
      )
    } finally {
      setRunning(false)
    }
  }

  async function handleSubmitForReview(analysis: ExtendedAnalysis) {
    if (!supabase) return
    setSubmittingReview(true)
    setErrorMsg(null)

    const { error } = await supabase
      .from('analyses')
      .update({ status: 'submitted' })
      .eq('id', analysis.id)

    if (error) {
      setErrorMsg(`Could not submit for review: ${error.message}`)
      setSubmittingReview(false)
      return
    }

    await supabase.from('audit_logs').insert({
      actor_id: userId,
      action: 'analysis.submitted_for_review',
      entity_type: 'analyses',
      entity_id: analysis.id,
      metadata: {},
    })

    setSuccessMsg('Analysis submitted to Expert Reviewer queue.')
    setActiveAnalysis({ ...analysis, status: 'submitted' })
    setSubmittingReview(false)
    await onAnalysesChanged()
  }

  return (
    <div className="space-y-6">
      {/* Run AI Analysis Form */}
      <form
        onSubmit={handleRunAnalysis}
        className="rounded-xl border border-slate-200 bg-white p-6"
      >
        <h2 className="text-base font-semibold text-navy-900">
          Run Grounded AI Policy Analysis
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Runs securely on the server. Every cited quote is verified against extracted
          PDF pages before saving.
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

        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor="analysis-doc"
              className="block text-xs font-medium text-slate-700"
            >
              Policy PDF (Required)
            </label>
            <select
              id="analysis-doc"
              value={selectedDocId}
              onChange={(e) => setSelectedDocId(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-navy-700 focus:outline-none"
            >
              <option value="">Select a ready PDF...</option>
              {readyDocs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="analysis-dataset"
              className="block text-xs font-medium text-slate-700"
            >
              Implementation CSV (Optional)
            </label>
            <select
              id="analysis-dataset"
              value={selectedDatasetId}
              onChange={(e) => setSelectedDatasetId(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-navy-700 focus:outline-none"
            >
              <option value="">None (Policy PDF only)</option>
              {readyDatasets.map((ds) => (
                <option key={ds.id} value={ds.id}>
                  {ds.title} ({ds.row_count ?? 0} rows)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="analysis-provider"
              className="block text-xs font-medium text-slate-700"
            >
              AI Provider (Server-Side)
            </label>
            <select
              id="analysis-provider"
              value={provider}
              onChange={(e) =>
                setProvider(e.target.value === 'gemini' ? 'gemini' : 'openai')
              }
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-navy-700 focus:outline-none"
            >
              <option value="openai">OpenAI (gpt-4o-mini)</option>
              <option value="gemini">Google Gemini (gemini-2.0-flash)</option>
            </select>
          </div>
        </div>

        <button
          type="submit"
          disabled={running || readyDocs.length === 0}
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {running ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Running AI Analysis &amp; Verifying Citations...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4 text-saffron-600" aria-hidden="true" />
              Run AI Analysis
            </>
          )}
        </button>
      </form>

      {/* Saved Analyses List */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-base font-semibold text-navy-900">
          Saved Analyses ({analyses.length})
        </h2>

        {analyses.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">
            No analyses run yet. Select a ready Policy PDF above to generate candidate
            findings.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-200">
            {(analyses as ExtendedAnalysis[]).map((a) => (
              <li
                key={a.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3.5"
              >
                <div>
                  <p className="text-sm font-semibold text-navy-900">
                    Analysis {a.id.slice(0, 8)} &bull;{' '}
                    <span className="font-normal text-slate-500">
                      {a.model_name ?? 'AI'}
                    </span>
                  </p>
                  <p className="text-xs text-slate-500">
                    Status:{' '}
                    <span className="font-semibold text-navy-900">{a.status}</span>{' '}
                    &bull; {new Date(a.created_at).toLocaleString()}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void loadAnalysisDetails(a)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  Inspect Findings
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Analysis Detail View */}
      {activeAnalysis && (
        <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-base font-semibold text-navy-900">
                Analysis {activeAnalysis.id.slice(0, 8)} ({activeAnalysis.status})
              </h3>
              <p className="text-xs text-slate-500">
                Model: {activeAnalysis.model_name ?? 'Unknown'}
              </p>
            </div>

            <div className="flex items-center gap-2">
              {(activeAnalysis.status === 'ready' ||
                activeAnalysis.status === 'changes_requested') && (
                <button
                  type="button"
                  disabled={submittingReview}
                  onClick={() => void handleSubmitForReview(activeAnalysis)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-india-green-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-green-800 disabled:opacity-60"
                >
                  {submittingReview ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Submit for Expert Review
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveAnalysis(null)}
                className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100"
              >
                Close
              </button>
            </div>
          </div>

          {activeAnalysis.policy_summary && (
            <div className="rounded-lg bg-slate-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Policy Summary
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-800">
                {activeAnalysis.policy_summary}
              </p>
            </div>
          )}

          {reviews.length > 0 && (
            <div className="rounded-lg border border-saffron-600/30 bg-saffron-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-saffron-600">
                Reviewer Feedback
              </p>
              <ul className="mt-2 space-y-2 text-xs text-slate-800">
                {reviews.map((rev) => (
                  <li key={rev.id}>
                    <strong className="uppercase">{rev.decision}:</strong>{' '}
                    {rev.comments || 'No comments provided.'}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {loadingDetails ? (
            <div className="flex items-center gap-2 py-6 text-sm text-slate-600">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Loading findings and verified citations...
            </div>
          ) : (
            <div className="space-y-4">
              {findings.map((f) => (
                <article
                  key={f.id}
                  className="rounded-lg border border-slate-200 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-navy-900">{f.title}</h4>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                      Confidence: {f.confidence} &bull; {f.finding_type}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-slate-700">{f.description}</p>

                  {f.evidence_items.length > 0 && (
                    <div className="mt-3 space-y-1.5">
                      <p className="text-xs font-semibold text-india-green-700">
                        Verified Source Evidence:
                      </p>
                      {f.evidence_items.map((ev) => (
                        <blockquote
                          key={ev.id}
                          className="border-l-2 border-india-green-700 bg-india-green-50/50 py-1.5 pr-3 pl-3 text-xs text-slate-700"
                        >
                          <span className="font-semibold text-navy-900">
                            Page {ev.page_number ?? '?'}:
                          </span>{' '}
                          &ldquo;{ev.quoted_text}&rdquo;
                        </blockquote>
                      ))}
                    </div>
                  )}

                  {f.limitations && (
                    <p className="mt-3 text-xs text-slate-500">
                      <strong>Limitations:</strong> {f.limitations}
                    </p>
                  )}

                  {f.recommendations.length > 0 && (
                    <div className="mt-3 rounded-md bg-slate-50 p-3 text-xs text-slate-800">
                      <strong className="text-navy-900">Recommendation:</strong>{' '}
                      {f.recommendations[0].recommendation_text}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
