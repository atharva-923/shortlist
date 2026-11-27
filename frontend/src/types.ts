export interface ProviderInfo {
  provider: string;
  model: string;
}

export interface StageInfo {
  key: string;
  label: string;
  agent: string;
}

export interface HealthResponse {
  ok: boolean;
  providers: ProviderInfo[];
  has_api_key: boolean;
  has_saved_report?: boolean;
  experience_levels: string[];
  work_arrangements: string[];
  stages: StageInfo[];
}

export interface ReportMeta {
  job_role: string;
  location: string;
  experience_level: string;
  work_arrangement: string;
  llm_used: string;
  generated_at: string;
  jobs_from_file: boolean;
}

export interface ReportSections {
  analyze: string;
  match: string;
  improve: string;
  interview: string;
}

export interface ReportData {
  meta: ReportMeta;
  sections: ReportSections;
  markdown: string;
}

export interface JobStatusResponse {
  job_id: string;
  status: "queued" | "running" | "completed" | "failed";
  current_stage: number;
  completed_stages: number;
  stages: StageInfo[];
  elapsed_seconds: number;
  active_provider: string;
  error: string | null;
  result: ReportData | null;
}

export interface SampleJob {
  title: string;
  company?: string;
  location?: string;
  work_arrangement?: string;
  experience?: string;
  education?: string;
  required_skills?: string[];
  preferred_skills?: string[];
}
