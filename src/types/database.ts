export type UserRole = 'admin' | 'analyst' | 'reviewer'

export type DocumentStatus = 'uploaded' | 'processing' | 'ready' | 'failed'

export type AnalysisStatus =
  | 'draft'
  | 'processing'
  | 'ready'
  | 'submitted'
  | 'changes_requested'
  | 'approved'
  | 'rejected'
  | 'failed'

export type ConfidenceLevel = 'low' | 'medium' | 'high'

export type ReviewDecision = 'approved' | 'rejected' | 'changes_requested'

export interface Profile {
  id: string
  full_name: string
  role: UserRole
  department: string | null
  created_at: string
  updated_at: string
}

export interface PolicyDocument {
  id: string
  uploaded_by: string
  title: string
  source_name: string | null
  source_url: string | null
  storage_path: string
  mime_type: string
  file_size: number
  status: DocumentStatus
  created_at: string
}

export interface DocumentPage {
  id: string
  document_id: string
  page_number: number
  page_text: string
}

export interface Dataset {
  id: string
  uploaded_by: string
  title: string
  storage_path: string
  file_type: string
  row_count: number | null
  column_metadata: Record<string, unknown> | null
  status: DocumentStatus
  created_at: string
}

export interface Analysis {
  id: string
  created_by: string
  document_id: string
  dataset_id: string | null
  status: AnalysisStatus
  model_name: string | null
  created_at: string
  updated_at: string
}
