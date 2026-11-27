import { useRef, useState } from "react";
import { FileText, Upload, X, Play, Loader2, Check, AlertCircle, Braces } from "lucide-react";
import type { HealthResponse, JobStatusResponse } from "../types";

interface RunPanelProps {
  health: HealthResponse | null;
  activeJob: JobStatusResponse | null;
  isSubmitting: boolean;
  submitError: string | null;
  onSubmit: (formData: FormData) => void;
  onLoadSampleJobs: () => Promise<string>;
}

const SHORT_EXP_LABELS: Record<string, string> = {
  Fresher: "Fresher",
  "Junior (1-3 yrs)": "Junior",
  "Mid (3-6 yrs)": "Mid",
  "Senior (6+ yrs)": "Senior",
};

export function RunPanel({
  health,
  activeJob,
  isSubmitting,
  submitError,
  onSubmit,
  onLoadSampleJobs,
}: RunPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [inputMode, setInputMode] = useState<"pdf" | "text">("pdf");
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [resumeText, setResumeText] = useState("");
  const [isDragging, setIsDragging] = useState(false);

  const [jobRole, setJobRole] = useState("Full Stack Developer");
  const [location, setLocation] = useState("Mumbai");
  const [experienceLevel, setExperienceLevel] = useState("Fresher");
  const [workArrangement, setWorkArrangement] = useState("Any");

  const [useCustomJobs, setUseCustomJobs] = useState(false);
  const [jobsJson, setJobsJson] = useState("");
  const [loadingSample, setLoadingSample] = useState(false);

  const experienceOptions = health?.experience_levels ?? [
    "Fresher",
    "Junior (1-3 yrs)",
    "Mid (3-6 yrs)",
    "Senior (6+ yrs)",
  ];
  const arrangementOptions = health?.work_arrangements ?? [
    "Remote",
    "Hybrid",
    "On-site",
    "Any",
  ];

  const isRunning =
    isSubmitting ||
    activeJob?.status === "queued" ||
    activeJob?.status === "running";

  const handleFilePick = (file: File | null) => {
    if (!file) return;
    setResumeFile(file);
  };

  const handleLoadSample = async () => {
    setLoadingSample(true);
    try {
      const sample = await onLoadSampleJobs();
      setJobsJson(sample);
      setUseCustomJobs(true);
    } finally {
      setLoadingSample(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const form = new FormData();
    form.append("job_role", jobRole);
    form.append("location", location);
    form.append("experience_level", experienceLevel);
    form.append("work_arrangement", workArrangement);
    if (inputMode === "pdf" && resumeFile) {
      form.append("resume_file", resumeFile);
    } else if (inputMode === "text") {
      form.append("resume_text", resumeText);
    }
    if (useCustomJobs && jobsJson.trim()) {
      form.append("jobs_json", jobsJson);
    }
    onSubmit(form);
  };

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    return `${(bytes / 1024).toFixed(0)} KB`;
  };

  return (
    <aside className="flex flex-col gap-5">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {/* Resume input */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <label className="text-xs font-medium tracking-wide text-[var(--text-muted)] uppercase">
              Resume
            </label>
            <div className="inline-flex rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setInputMode("pdf")}
                className={`rounded px-2 py-0.5 font-medium transition ${
                  inputMode === "pdf"
                    ? "bg-[var(--surface)] text-[var(--text)] shadow-2xs"
                    : "text-[var(--text-muted)] hover:text-[var(--text)]"
                }`}
              >
                PDF
              </button>
              <button
                type="button"
                onClick={() => setInputMode("text")}
                className={`rounded px-2 py-0.5 font-medium transition ${
                  inputMode === "text"
                    ? "bg-[var(--surface)] text-[var(--text)] shadow-2xs"
                    : "text-[var(--text-muted)] hover:text-[var(--text)]"
                }`}
              >
                Paste text
              </button>
            </div>
          </div>

          {inputMode === "pdf" ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) handleFilePick(dropped);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`group cursor-pointer rounded-lg border border-dashed px-3.5 py-4 transition ${
                isDragging
                  ? "border-[var(--text)] bg-[var(--surface-subtle)]"
                  : "border-[var(--border-strong)] bg-[var(--surface)] hover:border-[var(--text-muted)]"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf"
                className="hidden"
                onChange={(e) => handleFilePick(e.target.files?.[0] ?? null)}
              />
              {resumeFile ? (
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface-subtle)]">
                      <FileText className="h-4 w-4 text-[var(--text)]" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-[var(--text)]">
                        {resumeFile.name}
                      </p>
                      <p className="font-mono text-[11px] text-[var(--text-faint)]">
                        {formatBytes(resumeFile.size)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setResumeFile(null);
                      if (fileInputRef.current) fileInputRef.current.value = "";
                    }}
                    className="rounded p-1 text-[var(--text-faint)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
                    title="Remove file"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-1.5 text-center">
                  <Upload className="h-4 w-4 text-[var(--text-faint)] transition group-hover:text-[var(--text)]" />
                  <p className="text-xs text-[var(--text-muted)]">
                    Drop resume PDF or <span className="font-medium text-[var(--text)] underline underline-offset-2">browse</span>
                  </p>
                  <p className="font-mono text-[10px] text-[var(--text-faint)]">
                    Text-based PDF · max 12k chars
                  </p>
                </div>
              )}
            </div>
          ) : (
            <textarea
              value={resumeText}
              onChange={(e) => setResumeText(e.target.value)}
              rows={5}
              placeholder="Paste plain resume text here..."
              className="w-full resize-y rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs leading-relaxed text-[var(--text)] placeholder:text-[var(--text-faint)] focus:border-[var(--text-muted)] focus:outline-none"
            />
          )}
        </div>

        {/* Role + Location */}
        <div className="grid grid-cols-1 gap-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]">
              Target role
            </label>
            <input
              type="text"
              value={jobRole}
              onChange={(e) => setJobRole(e.target.value)}
              placeholder="e.g. Embedded Systems Engineer"
              required
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text)] placeholder:text-[var(--text-faint)] focus:border-[var(--text-muted)] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]">
              Location
            </label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Pune, India"
              required
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text)] placeholder:text-[var(--text-faint)] focus:border-[var(--text-muted)] focus:outline-none"
            />
          </div>
        </div>

        {/* Experience Level */}
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]">
            Experience level
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            {experienceOptions.map((lvl) => {
              const active = experienceLevel === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setExperienceLevel(lvl)}
                  className={`rounded-md border px-2.5 py-1.5 text-left text-xs font-medium transition ${
                    active
                      ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                      : "border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text)]"
                  }`}
                >
                  {SHORT_EXP_LABELS[lvl] ?? lvl}
                  {lvl.includes("(") && (
                    <span className="ml-1 font-mono text-[10px] opacity-70">
                      {lvl.slice(lvl.indexOf("("))}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Work Arrangement */}
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]">
            Work arrangement
          </label>
          <div className="grid grid-cols-4 gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-1">
            {arrangementOptions.map((arr) => {
              const active = workArrangement === arr;
              return (
                <button
                  key={arr}
                  type="button"
                  onClick={() => setWorkArrangement(arr)}
                  className={`rounded-md py-1 text-xs font-medium transition ${
                    active
                      ? "bg-[var(--surface)] text-[var(--text)] shadow-2xs"
                      : "text-[var(--text-muted)] hover:text-[var(--text)]"
                  }`}
                >
                  {arr}
                </button>
              );
            })}
          </div>
        </div>

        {/* Job Source */}
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Braces className="h-3.5 w-3.5 text-[var(--text-faint)]" />
              <span className="text-xs font-medium text-[var(--text)]">
                Job listings JSON
              </span>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[var(--text-muted)]">
              <input
                type="checkbox"
                checked={useCustomJobs}
                onChange={(e) => setUseCustomJobs(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              Custom
            </label>
          </div>
          {!useCustomJobs ? (
            <div className="mt-2 flex items-center justify-between gap-2">
              <p className="text-[11px] text-[var(--text-faint)]">
                Generates 5 representative profiles
              </p>
              <button
                type="button"
                onClick={handleLoadSample}
                disabled={loadingSample}
                className="shrink-0 font-mono text-[11px] text-[var(--text-muted)] underline underline-offset-2 hover:text-[var(--text)]"
              >
                {loadingSample ? "Loading..." : "Load Jobs.json"}
              </button>
            </div>
          ) : (
            <div className="mt-2.5 flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] text-[var(--text-faint)]">
                  JSON array of job objects
                </span>
                <button
                  type="button"
                  onClick={handleLoadSample}
                  className="font-mono text-[10px] text-[var(--text-muted)] hover:text-[var(--text)]"
                >
                  Reset to Jobs.json
                </button>
              </div>
              <textarea
                value={jobsJson}
                onChange={(e) => setJobsJson(e.target.value)}
                rows={5}
                placeholder='[{"title": "...", "required_skills": [...]}]'
                className="w-full resize-y rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] p-2 font-mono text-[11px] leading-relaxed text-[var(--text)] focus:border-[var(--text-muted)] focus:outline-none"
              />
            </div>
          )}
        </div>

        {/* Error */}
        {(submitError || activeJob?.status === "failed") && (
          <div className="flex items-start gap-2 rounded-lg border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-3 py-2.5 text-xs text-[var(--danger)]">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{submitError || activeJob?.error}</span>
          </div>
        )}

        {/* Submit */}
        <button
          type="submit"
          disabled={isRunning || !health?.has_api_key}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-fg)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
        >
          {isRunning ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Running pipeline...
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5 fill-current" />
              Run analysis
            </>
          )}
        </button>

        {health && !health.has_api_key && (
          <p className="text-[11px] text-[var(--warn)]">
            No API key found in <code>.env</code>. Add <code>GEMINI_API_KEY</code> or{" "}
            <code>GROQ_API_KEY</code> and restart the backend.
          </p>
        )}
      </form>

      {/* Pipeline Status */}
      {activeJob && (activeJob.status === "queued" || activeJob.status === "running") && (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3.5">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-[11px] font-medium tracking-wide text-[var(--text-muted)] uppercase">
              Pipeline progress
            </span>
            <span className="font-mono text-[11px] text-[var(--text-faint)] tabular-nums">
              {activeJob.elapsed_seconds.toFixed(0)}s
            </span>
          </div>
          <div className="flex flex-col gap-2">
            {activeJob.stages.map((stage, idx) => {
              const done = idx < activeJob.completed_stages;
              const current = idx === activeJob.current_stage && !done;
              return (
                <div key={stage.key} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className={`flex h-4 w-4 items-center justify-center rounded-full border font-mono text-[10px] ${
                        done
                          ? "border-[var(--signal)] bg-[var(--signal)] text-white"
                          : current
                            ? "border-[var(--text)] text-[var(--text)]"
                            : "border-[var(--border)] text-[var(--text-faint)]"
                      }`}
                    >
                      {done ? <Check className="h-2.5 w-2.5" /> : idx + 1}
                    </span>
                    <span
                      className={
                        done || current
                          ? "font-medium text-[var(--text)]"
                          : "text-[var(--text-faint)]"
                      }
                    >
                      {stage.label}
                    </span>
                  </div>
                  {current && (
                    <span className="font-mono text-[10px] text-[var(--text-faint)]">
                      running
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          {activeJob.active_provider && (
            <p className="mt-2.5 border-t border-[var(--border)] pt-2 font-mono text-[10px] text-[var(--text-faint)]">
              model: {activeJob.active_provider}
            </p>
          )}
        </div>
      )}
    </aside>
  );
}
