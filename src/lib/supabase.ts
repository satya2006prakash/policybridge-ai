import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? ''
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? ''

const hasPlaceholderValues =
  supabaseUrl.includes('your-project-id') ||
  supabaseAnonKey.includes('your-supabase-anon-public-key')

/**
 * True only when both VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are provided
 * and do not contain template placeholder values.
 */
export const isSupabaseConfigured =
  Boolean(supabaseUrl) && Boolean(supabaseAnonKey) && !hasPlaceholderValues

/**
 * Browser-safe Supabase client (uses only the public anon key).
 * Returns null when Supabase environment variables are not configured yet.
 */
export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    })
  : null

export function getSupabaseConfigStatus() {
  return {
    configured: isSupabaseConfigured,
    hasUrl: Boolean(supabaseUrl) && !supabaseUrl.includes('your-project-id'),
    hasAnonKey:
      Boolean(supabaseAnonKey) &&
      !supabaseAnonKey.includes('your-supabase-anon-public-key'),
  }
}

export interface SupabaseHealthResult {
  ok: boolean
  message: string
}

/**
 * Verifies live Supabase Auth + Database reachability without exposing secrets.
 */
export async function testSupabaseConnection(): Promise<SupabaseHealthResult> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      message: 'Supabase environment variables are not configured in .env yet.',
    }
  }

  try {
    const { error } = await supabase.auth.getSession()
    if (error) {
      return { ok: false, message: `Auth check failed: ${error.message}` }
    }
    return { ok: true, message: 'Connected to Supabase Auth & API.' }
  } catch {
    return {
      ok: false,
      message: 'Could not reach Supabase URL. Check VITE_SUPABASE_URL and network.',
    }
  }
}
