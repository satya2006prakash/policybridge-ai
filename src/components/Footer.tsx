import { isSupabaseConfigured } from '../lib/supabase'

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-slate-50">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-sm font-semibold text-navy-900">PolicyBridge AI</p>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-600">
            Analytical support tool for policy research and evidence verification. Not an
            official government decision-maker or legal authority. All findings require
            human expert review.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start md:self-center">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
              isSupabaseConfigured
                ? 'border-india-green-700/20 bg-india-green-50 text-india-green-700'
                : 'border-saffron-600/30 bg-saffron-50 text-saffron-600'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                isSupabaseConfigured ? 'bg-india-green-700' : 'bg-saffron-600'
              }`}
              aria-hidden="true"
            />
            {isSupabaseConfigured ? 'Supabase Configured' : 'Supabase Not Connected'}
          </span>
        </div>
      </div>
    </footer>
  )
}
