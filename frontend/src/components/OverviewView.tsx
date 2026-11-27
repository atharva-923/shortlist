import { useEffect, useMemo, useState } from "react";
import { CheckSquare, Square, AlertTriangle } from "lucide-react";
import { splitH2Sections, splitH3Subsections, extractBullets, stripMdInline } from "../utils/reportParser";
import { MarkdownBlock } from "./MarkdownBlock";

interface OverviewViewProps {
  markdown: string;
  reportKey: string;
}

export function OverviewView({ markdown, reportKey }: OverviewViewProps) {
  const h2Sections = useMemo(() => splitH2Sections(markdown), [markdown]);

  const profileSec = h2Sections.find((s) => s.title.toLowerCase().includes("candidate profile"));
  const analysisSec = h2Sections.find((s) => s.title.toLowerCase().includes("resume analysis"));

  const analysisSubs = useMemo(
    () => (analysisSec ? splitH3Subsections(analysisSec.body) : { preamble: "", subsections: [] }),
    [analysisSec]
  );

  const storageKey = `jobseeker:missing:${reportKey}`;
  const [checkedMissing, setCheckedMissing] = useState<Record<number, boolean>>({});

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      setCheckedMissing(saved ? JSON.parse(saved) : {});
    } catch {
      setCheckedMissing({});
    }
  }, [storageKey]);

  const toggleMissing = (idx: number) => {
    setCheckedMissing((prev) => {
      const next = { ...prev, [idx]: !prev[idx] };
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  if (!markdown.trim()) {
    return (
      <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--text-muted)]">
        No candidate analysis available yet.
      </div>
    );
  }

  // Fallback if LLM didn't emit expected ## sections
  if (!profileSec && !analysisSec) {
    return (
      <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6">
        <MarkdownBlock content={markdown} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Candidate Profile */}
      {profileSec && (
        <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between border-b border-[var(--border)] pb-3">
            <h2 className="text-sm font-semibold tracking-tight text-[var(--text)]">
              {profileSec.title}
            </h2>
            <span className="font-mono text-[11px] text-[var(--text-faint)]">
              Extracted from resume
            </span>
          </div>
          <MarkdownBlock content={profileSec.body} />
        </section>
      )}

      {/* Resume Analysis */}
      {analysisSec && (
        <section className="flex flex-col gap-4">
          {analysisSubs.subsections.length === 0 ? (
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
              <h2 className="mb-3 text-sm font-semibold text-[var(--text)]">
                {analysisSec.title}
              </h2>
              <MarkdownBlock content={analysisSec.body} />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {analysisSubs.subsections.map((sub) => {
                const isMissing = sub.title.toLowerCase().includes("missing");
                const bullets = sub.bullets.length ? sub.bullets : extractBullets(sub.body);

                if (isMissing && bullets.length > 0) {
                  const doneCount = bullets.filter((_, i) => checkedMissing[i]).length;
                  return (
                    <div
                      key={sub.title}
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 lg:col-span-2"
                    >
                      <div className="mb-3 flex items-center justify-between gap-2 border-b border-[var(--border)] pb-2.5">
                        <div className="flex items-center gap-2">
                          <AlertTriangle className="h-3.5 w-3.5 text-[var(--warn)]" />
                          <h3 className="text-xs font-semibold tracking-wide text-[var(--text)] uppercase">
                            {sub.title}
                          </h3>
                        </div>
                        <span className="font-mono text-[11px] text-[var(--text-faint)] tabular-nums">
                          {doneCount}/{bullets.length} resolved
                        </span>
                      </div>
                      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {bullets.map((item, idx) => {
                          const checked = !!checkedMissing[idx];
                          return (
                            <li key={idx}>
                              <button
                                type="button"
                                onClick={() => toggleMissing(idx)}
                                className={`flex w-full items-start gap-2.5 rounded-md border px-3 py-2 text-left text-xs transition ${
                                  checked
                                    ? "border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-faint)] line-through"
                                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--border-strong)]"
                                }`}
                              >
                                {checked ? (
                                  <CheckSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--signal)]" />
                                ) : (
                                  <Square className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-faint)]" />
                                )}
                                <span>{stripMdInline(item)}</span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  );
                }

                return (
                  <div
                    key={sub.title}
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5"
                  >
                    <h3 className="mb-3 border-b border-[var(--border)] pb-2 text-xs font-semibold tracking-wide text-[var(--text)] uppercase">
                      {sub.title}
                    </h3>
                    <MarkdownBlock content={sub.body} />
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
