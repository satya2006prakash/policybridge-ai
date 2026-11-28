import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  History,
  Inbox,
  Loader2,
  RotateCcw,
  XCircle,
} from 'lucide-react'
import { DashboardLayout, type NavItem } from '../components/DashboardLayout'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import type { Analysis, ReviewDecision } from '../types/database'

const REVIEWER_NAV: NavItem[] = [
  { id: 'queue', label: 'Review Queue', icon: <ClipboardCheck className="h-4 w-4" /> },
  { id: 'history', label: 'Review History', icon: <History className="h-4 w-4" /> },
]

interface ReviewerAnalysis extends Analysis {
  policy_summary?: string | null
  documents?: { title: string; source_name: string | null } | null
  datasets?: { title: string; row_count: number | null } | null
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
    quoted_text: string | null
  }[]
  recommendations: {
    id: string
    recommendation_text: string
  }[]
}

interface ReviewRecord {
  id: string
  decision: ReviewDecision
  comments: string
  created_at: string
}

export function ReviewerDashboard() {
  const { user } = useAuth()
  const [activeTab, setActiveTab] = useState('queue')
  const [analyses, setAnalyses] = useState<ReviewerAnalysis[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  // Detail & decision state
  const [selectedAnalysis, setSelectedAnalysis] = useState<ReviewerAnalysis | null>(
    null
  )
  const [findings, setFindings] = useState<FindingDetail[]>([])
  const [pastReviews, setPastReviews] = useState<ReviewRecord[]>([])
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [decision, setDecision] = useState<ReviewDecision>('approved')
  const [comments, setComments] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const fetchReviewerAnalyses = useCallback(async () => {
    if (!supabase || !user) return
    setError(null)

    const { data, error: fetchError } = await supabase
      .from('analyses')
      .select(
        '*, documents(title, source_name), datasets(title, row_count)'
      )
      .in('status', ['submitted', 'changes_requested', 'approved', 'rejected'])
      .order('updated_at', { ascending: false })

    if (fetchError) {
      setError(fetchError.message)
    } else {
      setAnalyses((data as ReviewerAnalysis[]) ?? [])
    }
    setLoading(false)
  }, [user])

  useEffect(() => {
    void fetchReviewerAnalyses()
  }, [fetchReviewerAnalyses])

  async function openAnalysisForReview(analysis: ReviewerAnalysis) {
    if (!supabase) return
    setSelectedAnalysis(analysis)
    setLoadingDetail(true)
    setError(null)
    setSuccessMsg(null)
    setComments('')
    setDecision('approved')

    const [findingsRes, reviewsRes] = await Promise.all([
      supabase
        .from('findings')
        .select(
          'id, title, description, finding_type, confidence, limitations, evidence_items(id, page_number, quoted_text), recommendations(id, recommendation_text)'
        )
        .eq('analysis_id', analysis.id)
        .order('created_at', { ascending: true }),
      supabase
        .from('reviews')
        .select('id, decision, comments, created_at')
        .eq('analysis_id', analysis.id)
        .order('created_at', { ascending: false }),
    ])

    setFindings((findingsRes.data as FindingDetail[]) ?? [])
    setPastReviews((reviewsRes.data as ReviewRecord[]) ?? [])
    setLoadingDetail(false)
  }

  async function handleSubmitDecision(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !user || !selectedAnalysis) return

    setError(null)
    setSuccessMsg(null)

    if (selectedAnalysis.created_by === user.id) {
      setError('You cannot review or approve your own analysis.')
      return
    }

    if (
      (decision === 'rejected' || decision === 'changes_requested') &&
      !comments.trim()
    ) {
      setError('Please add review comments when rejecting or requesting changes.')
      return
    }

    setSubmitting(true)
    try {
      const { error: reviewErr } = await supabase.from('reviews').insert({
        analysis_id: selectedAnalysis.id,
        reviewer_id: user.id,
        decision,
        comments: comments.trim(),
      })

      if (reviewErr) {
        throw new Error(`Could not save review decision: ${reviewErr.message}`)
      }

      const { error: updateErr } = await supabase
        .from('analyses')
        .update({ status: decision })
        .eq('id', selectedAnalysis.id)

      if (updateErr) {
        throw new Error(`Could not update analysis status: ${updateErr.message}`)
      }

      await supabase.from('audit_logs').insert({
        actor_id: user.id,
        action: `analysis.review_${decision}`,
        entity_type: 'analyses',
        entity_id: selectedAnalysis.id,
        metadata: { decision },
      })

      setSuccessMsg(`Recorded decision: ${decision}.`)
      setSelectedAnalysis(null)
      await fetchReviewerAnalyses()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save review.')
    } finally {
      setSubmitting(false)
    }
  }

  const queueItems = analyses.filter(
    (a) => a.status === 'submitted' || a.status === 'changes_requested'
  )
  const historyItems = analyses.filter(
    (a) => a.status === 'approved' || a.status === 'rejected'
  )
  const visibleItems = activeTab === 'queue' ? queueItems : historyItems

  return (
    <DashboardLayout
      title="Expert Reviewer Workspace"
      subtitle="Verify policy citations, inspect limitations, and record formal review decisions."
      navItems={REVIEWER_NAV}
      activeTab={activeTab}
      onTabChange={setActiveTab}
    >
      {error && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="mb-6 flex items-start gap-2.5 rounded-lg border border-india-green-700/20 bg-india-green-50 p-4 text-sm text-india-green-700"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{successMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-navy-900" aria-hidden="true" />
          Loading submitted analyses...
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Pending Review</p>
              <p className="mt-2 text-2xl font-bold text-navy-900">
                {queueItems.length}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Completed Decisions</p>
              <p className="mt-2 text-2xl font-bold text-india-green-700">
                {historyItems.length}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-semibold text-navy-900">
              {activeTab === 'queue' ? 'Submitted Analyses Queue' : 'Review History'}
            </h2>

            {visibleItems.length === 0 ? (
              <div className="mt-6 flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center">
                <Inbox className="h-8 w-8 text-slate-400" aria-hidden="true" />
                <p className="mt-3 max-w-md text-sm text-slate-600">
                  {activeTab === 'queue'
                    ? 'No analyses are waiting for review right now. When an analyst submits an analysis, it will appear here.'
                    : 'No completed review decisions yet.'}
                </p>
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-slate-200">
                {visibleItems.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-sm"
                  >
                    <div>
                      <p className="font-semibold text-navy-900">
                        {item.documents?.title ?? `Analysis ${item.id.slice(0, 8)}`}
                      </p>
                      <p className="text-xs text-slate-500">
                        {item.datasets?.title
                          ? `Dataset: ${item.datasets.title} • `
                          : ''}
                        Status:{' '}
                        <span className="font-semibold text-navy-900">
                          {item.status}
                        </span>{' '}
                        &bull; {new Date(item.updated_at).toLocaleString()}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => void openAnalysisForReview(item)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      Inspect &amp; Review
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Selected Analysis Inspection & Decision Form */}
          {selectedAnalysis && (
            <div className="space-y-6 rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4">
                <div>
                  <h3 className="text-base font-semibold text-navy-900">
                    Reviewing:{' '}
                    {selectedAnalysis.documents?.title ??
                      selectedAnalysis.id.slice(0, 8)}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Status: {selectedAnalysis.status} &bull; Model:{' '}
                    {selectedAnalysis.model_name ?? 'Unknown'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedAnalysis(null)}
                  className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100"
                >
                  Close
                </button>
              </div>

              {selectedAnalysis.policy_summary && (
                <div className="rounded-lg bg-slate-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Policy Summary
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-800">
                    {selectedAnalysis.policy_summary}
                  </p>
                </div>
              )}

              {loadingDetail ? (
                <div className="flex items-center gap-2 py-6 text-sm text-slate-600">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Loading findings and citations...
                </div>
              ) : (
                <div className="space-y-4">
                  {findings.map((f) => (
                    <article
                      key={f.id}
                      className="rounded-lg border border-slate-200 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-sm font-semibold text-navy-900">
                          {f.title}
                        </h4>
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

              {pastReviews.length > 0 && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Previous Review Decisions
                  </p>
                  <ul className="mt-2 space-y-1.5 text-xs text-slate-700">
                    {pastReviews.map((rev) => (
                      <li key={rev.id}>
                        <strong className="uppercase">{rev.decision}</strong> (
                        {new Date(rev.created_at).toLocaleString()}):{' '}
                        {rev.comments || 'No comments.'}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Decision Form */}
              {(selectedAnalysis.status === 'submitted' ||
                selectedAnalysis.status === 'changes_requested') && (
                <form
                  onSubmit={handleSubmitDecision}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-5"
                >
                  <h4 className="text-sm font-semibold text-navy-900">
                    Record Expert Review Decision
                  </h4>

                  <div className="mt-3 flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => setDecision('approved')}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold ${
                        decision === 'approved'
                          ? 'border-india-green-700 bg-india-green-700 text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Approve
                    </button>

                    <button
                      type="button"
                      onClick={() => setDecision('changes_requested')}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold ${
                        decision === 'changes_requested'
                          ? 'border-saffron-600 bg-saffron-600 text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Request Changes
                    </button>

                    <button
                      type="button"
                      onClick={() => setDecision('rejected')}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold ${
                        decision === 'rejected'
                          ? 'border-red-700 bg-red-700 text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Reject
                    </button>
                  </div>

                  <div className="mt-4">
                    <label
                      htmlFor="review-comments"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Reviewer Comments{' '}
                      {decision !== 'approved' ? '(Required)' : '(Optional)'}
                    </label>
                    <textarea
                      id="review-comments"
                      rows={3}
                      value={comments}
                      onChange={(e) => setComments(e.target.value)}
                      placeholder="Add verification notes, citation feedback, or requested changes..."
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-navy-700 focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="mt-4 inline-flex items-center gap-2 rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        Saving Decision...
                      </>
                    ) : (
                      'Save Review Decision'
                    )}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      )}
    </DashboardLayout>
  )
}
