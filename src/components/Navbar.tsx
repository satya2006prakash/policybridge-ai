import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Menu, ShieldCheck, X } from 'lucide-react'

export function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const location = useLocation()
  const isLoginPage = location.pathname === '/login'

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
        <Link
          to="/"
          className="flex items-center gap-2.5 text-navy-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-navy-700 rounded-md"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-navy-900 text-white">
            <ShieldCheck className="h-5 w-5 text-saffron-600" aria-hidden="true" />
          </span>
          <div className="leading-tight">
            <span className="block text-base font-bold tracking-tight text-navy-900">
              PolicyBridge AI
            </span>
            <span className="block text-[11px] font-medium text-slate-500">
              Evidence-Grounded Policy Intelligence
            </span>
          </div>
        </Link>

        <nav className="hidden items-center gap-7 md:flex" aria-label="Primary">
          <a
            href="/#how-it-works"
            className="text-sm font-medium text-slate-600 transition-colors hover:text-navy-900"
          >
            How It Works
          </a>
          <a
            href="/#roles"
            className="text-sm font-medium text-slate-600 transition-colors hover:text-navy-900"
          >
            Roles &amp; Governance
          </a>
          <a
            href="/#responsible-ai"
            className="text-sm font-medium text-slate-600 transition-colors hover:text-navy-900"
          >
            Responsible AI
          </a>
          {!isLoginPage && (
            <Link
              to="/login"
              className="rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-navy-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-navy-700 focus-visible:ring-offset-2"
            >
              Sign In
            </Link>
          )}
        </nav>

        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50 md:hidden"
          aria-expanded={mobileMenuOpen}
          aria-label="Toggle navigation menu"
        >
          {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileMenuOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
          <div className="flex flex-col gap-3">
            <a
              href="/#how-it-works"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-md px-2 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              How It Works
            </a>
            <a
              href="/#roles"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-md px-2 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Roles &amp; Governance
            </a>
            <a
              href="/#responsible-ai"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-md px-2 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Responsible AI
            </a>
            {!isLoginPage && (
              <Link
                to="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="mt-1 rounded-lg bg-navy-900 px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-navy-800"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  )
}
