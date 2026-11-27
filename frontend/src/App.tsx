import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  Download,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
} from "lucide-react";
import type { HealthResponse, JobStatusResponse, ReportData } from "./types";
import { RunPanel } from "./components/RunPanel";
import { OverviewView } from "./components/OverviewView";
import { MatchesView } from "./components/MatchesView";
import { ImproveView } from "./components/ImproveView";
import { InterviewView } from "./components/InterviewView";

type TabId = "overview" | "matches" | "improve" | "interview" | "raw";

const TABS: Array<{ id: TabId; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "matches", label: "Matches & Gaps" },
  { id: "improve", label: "Resume Polish" },
  { id: "interview", label: "Interview Prep" },
  { id: "raw", label: "Markdown" },
];

export default function App() {
  const [dark, setDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem("jobseeker:theme") === "dark";
    } catch {
      return false;
    }
  });

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [report, setReport] = useState<ReportData | null>(null);
  const [loadingInitial, setLoadingInitial] = useState(true);

  const [activeJob, setActiveJob] = useState<JobStatusResponse | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [copiedMd, setCopiedMd] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (dark) root.classList.add("dark");
    else root.classList.remove("dark");
    try {
      localStorage.setItem("jobseeker:theme", dark ? "dark" : "light");
    } catch {
      // ignore
    }
  }, [dark]);

  useEffect(() => {
    let cancelled = false;
    async function loadInitial() {
      try {
        const healthRes = await fetch("/api/health");
        if (!cancelled && healthRes.ok) {
          setHealth(await healthRes.json());
        }
      } catch {
        // Backend may still be starting
      } finally {
        if (!cancelled) setLoadingInitial(false);
      }
    }
    loadInitial();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLoadSavedReport = async () => {
    try {
      const res = await fetch("/api/report/latest");
      if (!res.ok) return;
      const payload = await res.json();
      if (payload.exists && payload.report) {
        setReport(payload.report);
        setActiveTab("overview");
      }
    } catch {
      // ignore
    }
  };

  // Poll active background CrewAI job
  useEffect(() => {
    if (!activeJob) return;
    if (activeJob.status === "completed" || activeJob.status === "failed") return;

    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/jobs/${activeJob.job_id}`);
        if (!res.ok) return;
        const data: JobStatusResponse = await res.json();
        setActiveJob(data);
        if (data.status === "completed" && data.result) {
          setReport(data.result);
          setActiveTab("overview");
        }
      } catch {
        // transient network retry on next tick
      }
    }, 1500);

    return () => clearInterval(timer);
  }, [activeJob?.job_id, activeJob?.status]);

  const handleLoadSampleJobs = async (): Promise<string> => {
    const res = await fetch("/api/jobs/sample");
    if (!res.ok) return "[]";
    const data = await res.json();
    return JSON.stringify(data.jobs ?? [], null, 2);
  };

  const handleSubmit = async (formData: FormData) => {
    setSubmitError(null);
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.detail || "Failed to start analysis.");
        return;
      }
      const statusRes = await fetch(`/api/jobs/${data.job_id}`);
      if (statusRes.ok) {
        setActiveJob(await statusRes.json());
      }
    } catch {
      setSubmitError("Could not reach the backend API. Is server.py running?");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyMarkdown = async () => {
    if (!report?.markdown) return;
    try {
      await navigator.clipboard.writeText(report.markdown);
      setCopiedMd(true);
      setTimeout(() => setCopiedMd(false), 1500);
    } catch {
      // ignore
    }
  };

  const handleDownloadMarkdown = () => {
    if (!report?.markdown) return;
    const blob = new Blob([report.markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "job_search_report.md";
    a.click();
    URL.revokeObjectURL(url);
  };

  const reportKey = useMemo(() => {
    if (!report) return "empty";
    return `${report.meta.generated_at}-${report.meta.job_role}-${report.meta.location}`;
  }, [report]);

  const primaryProvider = health?.providers?.[0];

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-xs">
        <div className="mx-auto flex h-13 max-w-[1440px] items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border)] text-[var(--text-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--text)]"
              title={sidebarOpen ? "Hide sidebar" : "Show sidebar"}
            >
              {sidebarOpen ? (
                <PanelLeftClose className="h-3.5 w-3.5" />
              ) : (
                <PanelLeftOpen className="h-3.5 w-3.5" />
              )}
            </button>
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm font-semibold tracking-tight text-[var(--text)]">
                shortlist
              </span>
              {report?.meta.job_role && (
                <>
                  <span className="text-[var(--text-faint)]">/</span>
                  <span className="hidden text-xs font-medium text-[var(--text-muted)] sm:inline">
                    {report.meta.job_role}
                    {report.meta.location ? ` · ${report.meta.location}` : ""}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {primaryProvider && (
              <div
                className="hidden items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 font-mono text-[11px] text-[var(--text-muted)] md:inline-flex"
                title="Configured primary model"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--signal)]" />
                {primaryProvider.provider} · {primaryProvider.model}
              </div>
            )}

            {report && (
              <button
                type="button"
                onClick={handleDownloadMarkdown}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--text)] transition hover:border-[var(--border-strong)]"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Export .md</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border)] text-[var(--text-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--text)]"
              title="Toggle theme"
            >
              {dark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
        <div
          className={`grid grid-cols-1 gap-6 ${
            sidebarOpen ? "lg:grid-cols-[330px_minmax(0,1fr)]" : ""
          }`}
        >
          {sidebarOpen && (
            <div className="lg:sticky lg:top-[76px] lg:self-start">
              <RunPanel
                health={health}
                activeJob={activeJob}
                isSubmitting={isSubmitting}
                submitError={submitError}
                onSubmit={handleSubmit}
                onLoadSampleJobs={handleLoadSampleJobs}
              />
            </div>
          )}

          <main className="min-w-0">
            {loadingInitial ? (
              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-10 text-center text-xs text-[var(--text-faint)]">
                Loading workspace...
              </div>
            ) : !report ? (
              <div className="flex flex-col gap-5">
                <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8">
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border)] pb-5">
                    <div>
                      <h1 className="text-base font-semibold tracking-tight text-[var(--text)]">
                        Resume evaluation &amp; role matching
                      </h1>
                      <p className="mt-1 max-w-xl text-xs leading-relaxed text-[var(--text-muted)]">
                        Upload any resume PDF or paste plain text on the left, enter your target role and location, and run the 4-stage pipeline.
                      </p>
                    </div>
                    {health?.has_saved_report && (
                      <button
                        type="button"
                        onClick={handleLoadSavedReport}
                        className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1.5 font-mono text-[11px] font-medium text-[var(--text)] transition hover:border-[var(--border-strong)]"
                      >
                        Load saved report
                      </button>
                    )}
                  </div>

                  <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {[
                      {
                        step: "01",
                        title: "Resume Analysis",
                        desc: "Extracts verified skills, projects, education, and flags missing links or dates.",
                      },
                      {
                        step: "02",
                        title: "Weighted Job Match",
                        desc: "Scores roles deterministically: 50% required skills, 15% preferred, 15% exp, 10% edu, 10% location.",
                      },
                      {
                        step: "03",
                        title: "Honest Resume Polish",
                        desc: "Rewrites project bullets with placeholders and lists truthful ATS keywords.",
                      },
                      {
                        step: "04",
                        title: "Interview Prep",
                        desc: "Builds project-tied technical & HR questions plus a trackable 7-day plan.",
                      },
                    ].map((item) => (
                      <div
                        key={item.step}
                        className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] p-4"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] text-[var(--text-faint)]">
                            {item.step}
                          </span>
                          <span className="text-xs font-semibold text-[var(--text)]">
                            {item.title}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
                          {item.desc}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-5">
                {/* Report Meta Strip */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                    <div>
                      <span className="text-[var(--text-faint)]">Role: </span>
                      <span className="font-medium text-[var(--text)]">
                        {report.meta.job_role || "—"}
                      </span>
                    </div>
                    <div>
                      <span className="text-[var(--text-faint)]">Level: </span>
                      <span className="font-medium text-[var(--text)]">
                        {report.meta.experience_level || "—"}
                      </span>
                    </div>
                    <div>
                      <span className="text-[var(--text-faint)]">Mode: </span>
                      <span className="font-medium text-[var(--text)]">
                        {report.meta.work_arrangement || "—"}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-[11px] text-[var(--text-faint)]">
                    {report.meta.llm_used && <span>{report.meta.llm_used}</span>}
                    {report.meta.generated_at && <span>{report.meta.generated_at}</span>}
                  </div>
                </div>

                {/* Navigation Tabs */}
                <div className="flex items-center justify-between border-b border-[var(--border)]">
                  <nav className="-mb-px flex gap-5 overflow-x-auto">
                    {TABS.map((tab) => {
                      const active = activeTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setActiveTab(tab.id)}
                          className={`shrink-0 border-b-2 pb-2.5 text-xs font-medium transition ${
                            active
                              ? "border-[var(--text)] text-[var(--text)]"
                              : "border-transparent text-[var(--text-muted)] hover:text-[var(--text)]"
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </nav>

                  {activeTab === "raw" && (
                    <button
                      type="button"
                      onClick={handleCopyMarkdown}
                      className="mb-2 inline-flex items-center gap-1.5 rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1 font-mono text-[11px] text-[var(--text-muted)] hover:text-[var(--text)]"
                    >
                      {copiedMd ? (
                        <>
                          <Check className="h-3 w-3 text-[var(--signal)]" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Copy
                        </>
                      )}
                    </button>
                  )}
                </div>

                {/* Tab Content */}
                {activeTab === "overview" && (
                  <OverviewView markdown={report.sections.analyze} reportKey={reportKey} />
                )}
                {activeTab === "matches" && (
                  <MatchesView
                    markdown={report.sections.match}
                    jobsFromFile={report.meta.jobs_from_file}
                  />
                )}
                {activeTab === "improve" && (
                  <ImproveView markdown={report.sections.improve} reportKey={reportKey} />
                )}
                {activeTab === "interview" && (
                  <InterviewView markdown={report.sections.interview} reportKey={reportKey} />
                )}
                {activeTab === "raw" && (
                  <pre className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 font-mono text-xs leading-relaxed whitespace-pre-wrap text-[var(--text-muted)]">
                    {report.markdown}
                  </pre>
                )}
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
