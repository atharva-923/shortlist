import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, CheckSquare, Square } from "lucide-react";
import {
  splitH2Sections,
  splitH3Subsections,
  stripMdInline,
} from "../utils/reportParser";
import { MarkdownBlock } from "./MarkdownBlock";

interface InterviewViewProps {
  markdown: string;
  reportKey: string;
}

export function InterviewView({ markdown, reportKey }: InterviewViewProps) {
  const h2Sections = useMemo(() => splitH2Sections(markdown), [markdown]);
  const mainSec = h2Sections[0];
  const { subsections } = useMemo(
    () => (mainSec ? splitH3Subsections(mainSec.body) : { subsections: [] }),
    [mainSec]
  );

  const [openHints, setOpenHints] = useState<Record<string, boolean>>({});
  const [expandAll, setExpandAll] = useState(false);

  const storageKey = `jobseeker:prep7day:${reportKey}`;
  const [doneDays, setDoneDays] = useState<Record<number, boolean>>({});

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      setDoneDays(saved ? JSON.parse(saved) : {});
    } catch {
      setDoneDays({});
    }
  }, [storageKey]);

  const toggleDay = (idx: number) => {
    setDoneDays((prev) => {
      const next = { ...prev, [idx]: !prev[idx] };
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  if (!markdown.trim()) {
    return (
      <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--text-muted)]">
        No interview preparation plan available yet.
      </div>
    );
  }

  if (!mainSec || subsections.length === 0) {
    return (
      <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6">
        <MarkdownBlock content={markdown} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {subsections.map((sub) => {
        const lower = sub.title.toLowerCase();

        // Technical / HR Questions tables -> Interactive reveal cards
        if (
          (lower.includes("technical question") || lower.includes("behavioral") || lower.includes("hr")) &&
          sub.table
        ) {
          const sectionId = sub.title;
          const rows = sub.table.rows;
          return (
            <section
              key={sub.title}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5"
            >
              <div className="mb-4 flex items-center justify-between border-b border-[var(--border)] pb-2.5">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--text)]">{sub.title}</h3>
                  <p className="text-[11px] text-[var(--text-faint)]">
                    Click a question to reveal answer guidance
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const nextVal = !expandAll;
                    setExpandAll(nextVal);
                    const nextMap: Record<string, boolean> = { ...openHints };
                    rows.forEach((_, idx) => {
                      nextMap[`${sectionId}-${idx}`] = nextVal;
                    });
                    setOpenHints(nextMap);
                  }}
                  className="font-mono text-[11px] text-[var(--text-muted)] hover:text-[var(--text)]"
                >
                  {expandAll ? "Hide hints" : "Reveal all"}
                </button>
              </div>

              <div className="flex flex-col divide-y divide-[var(--border)]">
                {rows.map((row, idx) => {
                  const key = `${sectionId}-${idx}`;
                  const isOpen = !!openHints[key];
                  const num = stripMdInline(row[0] ?? String(idx + 1));
                  const question = stripMdInline(row[1] ?? "");
                  const hint = row[2] ?? "";

                  return (
                    <div key={key} className="py-3 first:pt-0 last:pb-0">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenHints((prev) => ({ ...prev, [key]: !prev[key] }))
                        }
                        className="flex w-full items-start justify-between gap-3 text-left"
                      >
                        <div className="flex items-start gap-2.5">
                          <span className="mt-0.5 font-mono text-xs text-[var(--text-faint)] tabular-nums">
                            {num.padStart(2, "0")}
                          </span>
                          <span className="text-xs leading-relaxed font-medium text-[var(--text)] sm:text-[13px]">
                            {question}
                          </span>
                        </div>
                        {isOpen ? (
                          <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-faint)]" />
                        ) : (
                          <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-faint)]" />
                        )}
                      </button>
                      {isOpen && hint && (
                        <div className="mt-2 ml-6 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs leading-relaxed text-[var(--text-muted)]">
                          <MarkdownBlock content={hint} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        }

        // 7-Day Prep Plan table -> Interactive daily checklist
        if (lower.includes("7") && lower.includes("plan") && sub.table) {
          const rows = sub.table.rows;
          const completedCount = rows.filter((_, i) => doneDays[i]).length;
          return (
            <section
              key={sub.title}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5"
            >
              <div className="mb-4 flex items-center justify-between border-b border-[var(--border)] pb-2.5">
                <h3 className="text-sm font-semibold text-[var(--text)]">{sub.title}</h3>
                <span className="font-mono text-[11px] text-[var(--text-faint)] tabular-nums">
                  {completedCount}/{rows.length} days done
                </span>
              </div>

              <div className="flex flex-col gap-2">
                {rows.map((row, idx) => {
                  const done = !!doneDays[idx];
                  const day = stripMdInline(row[0] ?? String(idx + 1));
                  const focus = stripMdInline(row[1] ?? "");
                  const activities = stripMdInline(row[2] ?? "");

                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => toggleDay(idx)}
                      className={`flex items-start gap-3 rounded-md border px-3.5 py-2.5 text-left transition ${
                        done
                          ? "border-[var(--border)] bg-[var(--surface-subtle)] opacity-75"
                          : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)]"
                      }`}
                    >
                      {done ? (
                        <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-[var(--signal)]" />
                      ) : (
                        <Square className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-faint)]" />
                      )}
                      <div className="flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] font-semibold text-[var(--text-faint)] uppercase">
                            Day {day.replace(/^day\s*/i, "")}
                          </span>
                          <span
                            className={`text-xs font-semibold text-[var(--text)] ${
                              done ? "line-through" : ""
                            }`}
                          >
                            {focus}
                          </span>
                        </div>
                        {activities && (
                          <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                            {activities}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        }

        // Default subsection rendering (e.g. Preparation Topics)
        return (
          <section
            key={sub.title}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5"
          >
            <h3 className="mb-3 border-b border-[var(--border)] pb-2 text-sm font-semibold text-[var(--text)]">
              {sub.title}
            </h3>
            <MarkdownBlock content={sub.body} />
          </section>
        );
      })}
    </div>
  );
}
