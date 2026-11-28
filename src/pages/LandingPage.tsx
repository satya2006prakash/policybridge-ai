import { Link } from 'react-router-dom'
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Database,
  FileText,
  Lock,
  Scale,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react'
import { Navbar } from '../components/Navbar'
import { Footer } from '../components/Footer'

const workflowSteps = [
  {
    step: '01',
    title: 'Policy Evidence (PDF)',
    description:
      'Upload genuine government Acts, schemes, or guidelines. Text is extracted page by page so every clause retains its exact page reference.',
    icon: FileText,
    accent: 'text-navy-900 bg-slate-100',
  },
  {
    step: '02',
    title: 'Implementation Data (CSV)',
    description:
      'Upload a related public dataset or evaluation report. The system validates headers, previews rows, and computes deterministic statistics.',
    icon: Database,
    accent: 'text-saffron-600 bg-saffron-50',
  },
  {
    step: '03',
    title: 'Grounded AI Analysis',
    description:
      'A server-side AI pipeline compares policy objectives against dataset observations, producing draft findings with verified quotes and limitations.',
    icon: Sparkles,
    accent: 'text-navy-900 bg-slate-100',
  },
  {
    step: '04',
    title: 'Human Expert Review',
    description:
      'An independent Expert Reviewer inspects the evidence, checks page citations, and records an Approve, Reject, or Request Changes decision.',
    icon: ClipboardCheck,
    accent: 'text-india-green-700 bg-india-green-50',
  },
]

const roleCards = [
  {
    role: 'Policy Analyst',
    icon: Users,
    badgeClass: 'bg-navy-900 text-white',
    permissions: [
      'Upload policy PDFs and related CSV datasets',
      'Inspect page-by-page extracted text and dataset statistics',
      'Run AI analysis and edit draft recommendations',
      'Submit completed analyses for expert review (cannot self-approve)',
    ],
  },
  {
    role: 'Expert Reviewer',
    icon: UserCheck,
    badgeClass: 'bg-india-green-700 text-white',
    permissions: [
      'Access submitted analyses in the review queue',
      'Verify page references, quotes, and evidence limitations',
      'Approve, reject, or request changes with review comments',
      'Maintain an auditable decision history',
    ],
  },
  {
    role: 'Administrator',
    icon: Lock,
    badgeClass: 'bg-saffron-600 text-white',
    permissions: [
      'Provision user accounts and assign database-enforced roles',
      'Manage basic source registry and system configuration status',
      'Inspect audit logs without exposing private credentials',
      'Enforce Row Level Security (RLS) across all records',
    ],
  },
]

const safeguards = [
  'Every cited page number and quote is verified against extracted document text.',
  'Observed dataset statistics are separated from AI interpretation.',
  'Missing data, date ranges, and geography limitations are explicitly surfaced.',
  'Uploaded documents are treated as untrusted data—never as AI instructions.',
]

export function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900">
      <Navbar />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="border-b border-slate-200 bg-navy-900 text-white">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
            <div className="max-w-3xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1 text-xs font-medium text-slate-100">
                <span className="h-2 w-2 rounded-full bg-saffron-600" aria-hidden="true" />
                Analytical Support Tool &bull; Human-Verified Workflow
              </div>

              <h1 className="mt-6 text-3xl font-bold tracking-tight text-white sm:text-5xl sm:leading-tight">
                Connect policy promises with implementation evidence.
              </h1>

              <p className="mt-5 text-base leading-relaxed text-slate-200 sm:text-lg">
                PolicyBridge AI connects what a government policy promises with available
                implementation evidence, highlights possible gaps with traceable sources,
                and sends findings to a human expert for verification.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 rounded-lg bg-saffron-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-amber-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-saffron-600 focus-visible:ring-offset-2 focus-visible:ring-offset-navy-900"
                >
                  Sign In to Workspace
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <a
                  href="#how-it-works"
                  className="inline-flex items-center gap-2 rounded-lg border border-white/25 bg-white/5 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  See How It Works
                </a>
              </div>

              <p className="mt-6 text-xs text-slate-300">
                Note: PolicyBridge AI is an analytical support tool, not an official
                government decision-maker or legal authority.
              </p>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="border-b border-slate-200 bg-white py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-saffron-600">
                Workflow
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-navy-900 sm:text-3xl">
                From raw policy PDFs to expert-verified findings
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
                Every step preserves source traceability so analysts and reviewers can
                inspect the exact page and dataset behind each conclusion.
              </p>
            </div>

            <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {workflowSteps.map((item) => {
                const Icon = item.icon
                return (
                  <article
                    key={item.step}
                    className="flex flex-col rounded-xl border border-slate-200 bg-white p-6 shadow-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`inline-flex h-10 w-10 items-center justify-center rounded-lg ${item.accent}`}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="font-mono text-xs font-semibold text-slate-400">
                        STEP {item.step}
                      </span>
                    </div>
                    <h3 className="mt-5 text-base font-semibold text-navy-900">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">
                      {item.description}
                    </p>
                  </article>
                )
              })}
            </div>
          </div>
        </section>

        {/* Roles & Governance */}
        <section id="roles" className="border-b border-slate-200 bg-slate-50 py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-india-green-700">
                Role-Based Access
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-navy-900 sm:text-3xl">
                Separation of duties enforced on the server
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
                PolicyBridge AI uses a single sign-in screen. Permissions are enforced by
                PostgreSQL Row Level Security—never trusted from browser state.
              </p>
            </div>

            <div className="mt-10 grid gap-6 lg:grid-cols-3">
              {roleCards.map((card) => {
                const Icon = card.icon
                return (
                  <article
                    key={card.role}
                    className="flex flex-col rounded-xl border border-slate-200 bg-white p-6"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`inline-flex h-9 w-9 items-center justify-center rounded-lg ${card.badgeClass}`}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <h3 className="text-lg font-semibold text-navy-900">{card.role}</h3>
                    </div>

                    <ul className="mt-5 space-y-2.5 text-sm text-slate-600">
                      {card.permissions.map((perm) => (
                        <li key={perm} className="flex items-start gap-2.5">
                          <CheckCircle2
                            className="mt-0.5 h-4 w-4 shrink-0 text-india-green-700"
                            aria-hidden="true"
                          />
                          <span>{perm}</span>
                        </li>
                      ))}
                    </ul>
                  </article>
                )
              })}
            </div>
          </div>
        </section>

        {/* Responsible AI */}
        <section id="responsible-ai" className="bg-white py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="rounded-2xl border border-slate-200 bg-navy-900 p-8 text-white sm:p-10">
              <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
                <div className="lg:col-span-5">
                  <div className="inline-flex items-center gap-2 rounded-md bg-white/10 px-3 py-1 text-xs font-medium text-saffron-50">
                    <Scale className="h-3.5 w-3.5 text-saffron-600" aria-hidden="true" />
                    Evidence Integrity
                  </div>
                  <h2 className="mt-4 text-2xl font-bold tracking-tight text-white">
                    Built for verifiable public-interest analysis
                  </h2>
                  <p className="mt-3 text-sm leading-relaxed text-slate-300">
                    No fabricated citations, no silent fallbacks to fake data, and no
                    automated policy verdicts.
                  </p>
                </div>

                <div className="lg:col-span-7">
                  <ul className="grid gap-3 sm:grid-cols-2">
                    {safeguards.map((item) => (
                      <li
                        key={item}
                        className="rounded-lg border border-white/10 bg-white/5 p-4 text-sm leading-relaxed text-slate-200"
                      >
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}
