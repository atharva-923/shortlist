import { useMemo, useState } from "react";
import {
  parseFirstMarkdownTable,
  parseNumericScore,
  splitH2Sections,
  stripMdInline,
} from "../utils/reportParser";
import { MarkdownBlock } from "./MarkdownBlock";

interface MatchesViewProps {
  markdown: string;
  jobsFromFile: boolean;
}

export function MatchesView({ markdown, jobsFromFile }: MatchesViewProps) {
  const [gapFilter, setGapFilter] = useState<"ALL" | "HIGH" | "MEDIUM" | "LOW">("ALL");

  const h2Sections = useMemo(() => splitH2Sections(markdown), [markdown]);

  const gapsSec = h2Sections.find((s) => s.title.toLowerCase().includes("skill gap"));
  const matchesSec = h2Sections.find(
    (s) => s.title.toLowerCase().includes("job match") && !s.title.toLowerCase().includes("score")
  );
  const scoresSec = h2Sections.find((s) => s.title.toLowerCase().includes("score"));

  const gapsTable = useMemo(
    () => (gapsSec ? parseFirstMarkdownTable(gapsSec.body) : null),
    [gapsSec]
  );
  const matchesTable = useMemo(
    () => (matchesSec ? parseFirstMarkdownTable(matchesSec.body) : null),
    [matchesSec]
  );
  const scoresTable = useMemo(
    () => (scoresSec ? parseFirstMarkdownTable(scoresSec.body) : null),
    [scoresSec]
  );

  if (!markdown.trim()) {
    return (
      <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--text-muted)]">
        No job matching results available yet.
      </div>
    );
  }

  const getPriorityTone = (raw: string) => {
    const upper = stripMdInline(raw).toUpperCase();
    if (upper.includes("HIGH")) {
      return "bg-[var(--danger-soft)] text-[var(--danger)]";
    }
    if (upper.includes("MEDIUM") || upper.includes("MED")) {
      return "bg-[var(--warn-soft)] text-[var(--warn)]";
    }
    return "bg-[var(--surface-subtle)] text-[var(--text-muted)]";
  };

  const filteredGapRows = useMemo(() => {
    if (!gapsTable) return [];
    if (gapFilter === "ALL") return gapsTable.rows;
    return gapsTable.rows.filter((row) =>
      stripMdInline(row[0] ?? "")
        .toUpperCase()
        .includes(gapFilter)
    );
  }, [gapsTable, gapFilter]);

  // Match scores table helper: extract header indices cleanly
  const scoreRows = useMemo(() => {
    if (!scoresTable) return [];
    return scoresTable.rows.map((row) => {
      const rank = stripMdInline(row[0] ?? "");
      const job = stripMdInline(row[1] ?? "");
      const finalRaw = row[row.length - 2] ?? "";
      const fitLabel = stripMdInline(row[row.length - 1] ?? "");
      const finalScore = parseNumericScore(finalRaw);
      const components = scoresTable.headers.slice(2, -2).map((label, idx) => ({
        label,
        score: parseNumericScore(row[idx + 2] ?? ""),
        raw: stripMdInline(row[idx + 2] ?? ""),
      }));
      return { rank, job, finalScore, finalRaw: stripMdInline(finalRaw), fitLabel, components };
    });
  }, [scoresTable]);

  return (
    <div className="flex flex-col gap-5">
      {!jobsFromFile && (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-2.5 text-xs text-[var(--text-muted)]">
          Matched against <span className="font-medium text-[var(--text)]">representative role profiles</span>. Load or paste a custom <code className="font-mono">Jobs.json</code> in the sidebar to score real openings.
        </div>
      )}

      {/* Score Breakdown Cards (when Job Match Scores table is present) */}
      {scoreRows.length > 0 && (
        <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="mb-4 flex items-center justify-between border-b border-[var(--border)] pb-3">
            <h2 className="text-sm font-semibold tracking-tight text-[var(--text)]">
              Weighted Match Scores
            </h2>
            <span className="font-mono text-[11px] text-[var(--text-faint)]">
              50% req · 15% pref · 15% exp · 10% edu · 10% loc
            </span>
          </div>

          <div className="flex flex-col gap-3">
            {scoreRows.map((item, idx) => (
              <div
                key={`${item.rank}-${idx}`}
                className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-6 w-6 items-center justify-center rounded border border-[var(--border)] bg-[var(--surface-subtle)] font-mono text-xs font-medium text-[var(--text)] tabular-nums">
                      #{item.rank || idx + 1}
                    </span>
                    <span className="text-sm font-semibold text-[var(--text)]">
                      {item.job}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {item.fitLabel && (
                      <span className="rounded-md bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                        {item.fitLabel}
                      </span>
                    )}
                    <span className="rounded-md bg-[var(--signal-soft)] px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--signal)] tabular-nums">
                      {item.finalScore !== null ? `${item.finalScore}/100` : item.finalRaw}
                    </span>
                  </div>
                </div>

                {item.components.length > 0 && (
                  <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                    {item.components.map((comp) => (
                      <div key={comp.label} className="flex flex-col gap-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="truncate text-[var(--text-faint)]" title={comp.label}>
                            {comp.label}
                          </span>
                          <span className="font-mono text-[var(--text-muted)] tabular-nums">
                            {comp.score !== null ? comp.score : comp.raw}
                          </span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                          <div
                            className="h-full rounded-full bg-[var(--text)] transition-all"
                            style={{ width: `${comp.score ?? 0}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Ranked Job Matches */}
      {matchesSec && (
        <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="mb-4 flex items-center justify-between border-b border-[var(--border)] pb-3">
            <h2 className="text-sm font-semibold tracking-tight text-[var(--text)]">
              {matchesSec.title}
            </h2>
            {matchesTable && (
              <span className="font-mono text-[11px] text-[var(--text-faint)] tabular-nums">
                {matchesTable.rows.length} roles
              </span>
            )}
          </div>

          {matchesTable ? (
            <div className="flex flex-col gap-3">
              {matchesTable.rows.map((row, idx) => {
                const rank = stripMdInline(row[0] ?? String(idx + 1));
                const title = stripMdInline(row[1] ?? "");
                const company = stripMdInline(row[2] ?? "");
                const reqs = stripMdInline(row[3] ?? "");
                const why = stripMdInline(row[4] ?? "");
                return (
                  <article
                    key={`${rank}-${idx}`}
                    className="rounded-md border border-[var(--border)] p-4 transition hover:border-[var(--border-strong)]"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="flex items-baseline gap-2.5">
                        <span className="font-mono text-xs text-[var(--text-faint)] tabular-nums">
                          0{rank}
                        </span>
                        <h3 className="text-sm font-semibold text-[var(--text)]">
                          {title}
                        </h3>
                      </div>
                      {company && (
                        <span className="rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] text-[var(--text-muted)]">
                          {company}
                        </span>
                      )}
                    </div>
                    {why && (
                      <p className="mt-2 text-xs leading-relaxed text-[var(--text)]">
                        {why}
                      </p>
                    )}
                    {reqs && (
                      <p className="mt-2 border-t border-[var(--border)] pt-2 font-mono text-[11px] leading-relaxed text-[var(--text-muted)]">
                        {reqs}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          ) : (
            <MarkdownBlock content={matchesSec.body} />
          )}
        </section>
      )}

      {/* Skill Gaps */}
      {gapsSec && (
        <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
            <h2 className="text-sm font-semibold tracking-tight text-[var(--text)]">
              {gapsSec.title}
            </h2>
            {gapsTable && (
              <div className="inline-flex rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5 text-[11px]">
                {(["ALL", "HIGH", "MEDIUM", "LOW"] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setGapFilter(lvl)}
                    className={`rounded px-2 py-0.5 font-medium transition ${
                      gapFilter === lvl
                        ? "bg-[var(--surface)] text-[var(--text)] shadow-2xs"
                        : "text-[var(--text-muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    {lvl === "ALL" ? "All" : lvl[0] + lvl.slice(1).toLowerCase()}
                  </button>
                ))}
              </div>
            )}
          </div>

          {gapsTable ? (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[11px] font-medium text-[var(--text-faint)] uppercase">
                    <th className="py-2 pr-3">Priority</th>
                    <th className="py-2 pr-3">Skill / Area</th>
                    <th className="py-2">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {filteredGapRows.map((row, idx) => (
                    <tr key={idx}>
                      <td className="py-2.5 pr-3 align-top">
                        <span
                          className={`inline-block rounded px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${getPriorityTone(
                            row[0] ?? ""
                          )}`}
                        >
                          {stripMdInline(row[0] ?? "")}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 align-top font-medium text-[var(--text)]">
                        {stripMdInline(row[1] ?? "")}
                      </td>
                      <td className="py-2.5 align-top leading-relaxed text-[var(--text-muted)]">
                        {stripMdInline(row[2] ?? "")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <MarkdownBlock content={gapsSec.body} />
          )}
        </section>
      )}
    </div>
  );
}
