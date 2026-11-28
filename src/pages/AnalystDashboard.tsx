import { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  Database,
  FileText,
  LayoutDashboard,
  Loader2,
  Sparkles,
} from 'lucide-react'
import { DashboardLayout, type NavItem } from '../components/DashboardLayout'
import { AnalysisSection } from '../components/AnalysisSection'
import { CsvDatasetSection } from '../components/CsvDatasetSection'
import { PolicyPdfSection } from '../components/PolicyPdfSection'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import type { Analysis, Dataset, PolicyDocument } from '../types/database'

const ANALYST_NAV: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
  { id: 'documents', label: 'Policy PDFs', icon: <FileText className="h-4 w-4" /> },
  { id: 'datasets', label: 'CSV Datasets', icon: <Database className="h-4 w-4" /> },
  { id: 'analyses', label: 'Analyses', icon: <Sparkles className="h-4 w-4" /> },
]

export function AnalystDashboard() {
  const { user } = useAuth()
  const [activeTab, setActiveTab] = useState('overview')
  const [documents, setDocuments] = useState<PolicyDocument[]>([])
  const [datasets, setDatasets] = useState<Dataset[]>([])
  const [analyses, setAnalyses] = useState<Analysis[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchAnalystData = useCallback(async () => {
    if (!supabase || !user) return
    setError(null)

    const [docsRes, datasetsRes, analysesRes] = await Promise.all([
      supabase
        .from('documents')
        .select('*')
        .order('created_at', { ascending: false }),
      supabase
        .from('datasets')
        .select('*')
        .order('created_at', { ascending: false }),
      supabase
        .from('analyses')
        .select('*')
        .order('created_at', { ascending: false }),
    ])

    const firstError = docsRes.error || datasetsRes.error || analysesRes.error
    if (firstError) {
      setError(firstError.message)
    } else {
      setDocuments((docsRes.data as PolicyDocument[]) ?? [])
      setDatasets((datasetsRes.data as Dataset[]) ?? [])
      setAnalyses((analysesRes.data as Analysis[]) ?? [])
    }
    setLoading(false)
  }, [user])

  useEffect(() => {
    void fetchAnalystData()
  }, [fetchAnalystData])

  return (
    <DashboardLayout
      title="Policy Analyst Workspace"
      subtitle="Upload policy PDFs, inspect implementation datasets, and submit evidence-grounded analyses."
      navItems={ANALYST_NAV}
      activeTab={activeTab}
      onTabChange={setActiveTab}
    >
      {error && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Failed to load workspace data: {error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-navy-900" aria-hidden="true" />
          Loading your workspace from Supabase...
        </div>
      ) : (
        <>
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-medium text-slate-500">Policy PDFs</p>
                  <p className="mt-2 text-2xl font-bold text-navy-900">
                    {documents.length}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Stored in private Supabase bucket
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-medium text-slate-500">CSV Datasets</p>
                  <p className="mt-2 text-2xl font-bold text-navy-900">
                    {datasets.length}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Implementation &amp; evaluation data
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-medium text-slate-500">Analyses</p>
                  <p className="mt-2 text-2xl font-bold text-navy-900">
                    {analyses.length}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Drafts, submitted &amp; reviewed
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <h2 className="text-base font-semibold text-navy-900">
                  Analyst MVP Workflow
                </h2>
                <ol className="mt-4 space-y-2.5 text-sm text-slate-600">
                  <li>
                    <strong className="text-navy-900">1. Upload Policy PDF:</strong>{' '}
                    Private upload + page-by-page text extraction (Phase 4).
                  </li>
                  <li>
                    <strong className="text-navy-900">2. Upload CSV Dataset:</strong>{' '}
                    Validation, row preview, and deterministic statistics (Phase 5).
                  </li>
                  <li>
                    <strong className="text-navy-900">3. Run AI Analysis:</strong>{' '}
                    Server-side structured findings with verified page citations (Phase 6).
                  </li>
                  <li>
                    <strong className="text-navy-900">4. Submit for Review:</strong>{' '}
                    Send findings to an independent Expert Reviewer (Phase 7).
                  </li>
                </ol>
              </div>
            </div>
          )}

          {activeTab === 'documents' && user && (
            <PolicyPdfSection
              userId={user.id}
              documents={documents}
              onDocumentsChanged={fetchAnalystData}
            />
          )}

          {activeTab === 'datasets' && user && (
            <CsvDatasetSection
              userId={user.id}
              datasets={datasets}
              onDatasetsChanged={fetchAnalystData}
            />
          )}

          {activeTab === 'analyses' && user && (
            <AnalysisSection
              userId={user.id}
              documents={documents}
              datasets={datasets}
              analyses={analyses}
              onAnalysesChanged={fetchAnalystData}
            />
          )}
        </>
      )}
    </DashboardLayout>
  )
}
