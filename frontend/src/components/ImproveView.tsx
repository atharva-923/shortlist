import { useEffect, useMemo, useState } from "react";
import { Check, CheckSquare, Copy, Square, ArrowRight } from "lucide-react";
import {
  extractBullets,
  splitCellBreaks,
  splitH2Sections,
  splitH3Subsections,
  stripMdInline,
} from "../utils/reportParser";
import { MarkdownBlock } from "./MarkdownBlock";

interface ImproveViewProps {
  markdown: string;
  reportKey: string;
}

export function ImproveView({ markdown, reportKey }: ImproveViewProps) {
  const h2Sections = useMemo(() => splitH2Sections(markdown), [markdown]);
  const mainSec = h2Sections[0];
  const { preamble, subsections } = useMemo(
    () => (mainSec ? splitH3Subsections(mainSec.body) : { preamble: "", subsections: [] }),
    [mainSec]
  );

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const storageKey = `jobseeker:honesty:${reportKey}`;
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({});

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      setCheckedItems(saved ? JSON.parse(saved) : {});
    } catch {
      setCheckedItems({});
    }
  }, [storageKey]);

  const toggleItem = (idx: number) => {
    setCheckedItems((prev) => {
      const next = { ...prev, [idx]: !prev[idx] };
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const copyText = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(id);
      setTimeout(() => setCopiedKey(null), 1400);
    } catch {
      // ignore
    }
  };

  if (!markdown.trim()) {
    return (
      <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--text-muted)]">
        No resume improvement suggestions available yet.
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
      {preamble && (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
          <MarkdownBlock content={preamble} />
        </div>
      )}

      {subsections.map((sub) => {
        const lower = sub.title.toLowerCase();

        // Recommended Keywords -> Copyable chips
        if (lower.includes("keyword") && sub.bullets.length > 0) {
          const keywords = sub.bullets.map(stripMdInline);
          return (
            <section
              key={sub.title}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5"
            >
              <div className="mb-3 flex items-center justify-between border-b border-[var(--border)] pb-2.5">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--text)]">{sub.title}</h3>
                  <p className="text-[11px] text-[var(--text-faint)]">
                    Click any keyword to copy
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copyText(keywords.join(", "), "all-keywords")}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text)] hover:border-[var(--border-strong)]"
                >
                  {copiedKey === "all-keywords" ? (
                    <>
                      <Check className="h-3 w-3 text-[var(--signal)]" />
                      Copied all
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      Copy all ({keywords.length})
                    </>
                  )}
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {keywords.map((kw, idx) => {
                  const id = `kw-${idx}`;
                  const isCopied = copiedKey === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => copyText(kw, id)}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-xs transition ${
                        isCopied
                          ? "border-[var(--signal)] bg-[var(--signal-soft)] text-[var(--signal)]"
                          : "border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text)] hover:border-[var(--border-strong)]"
                      }`}
                    >
                      {kw}
                      {isCopied && <Check className="h-3 w-3" />}
                    </button>
                  );
                })}
              </div>
            </section>
          );
        }

        // Before / After table -> Clean side-by-side comparison cards
        if (lower.includes("presenting") && sub.table) {
          return (
            <section
              key={sub.title}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5"
            >
              <div className="mb-4 border-b border-[var(--border)] pb-2.5">
                <h3 className="text-sm font-semibold text-[var(--text)]">{sub.title}</h3>
                <p className="text-[11px] text-[var(--text-faint)]">
                  Replace bracketed placeholders with verified metrics before submitting
                </p>
              </div>
              <div className="flex flex-col gap-4">
                {sub.table.rows.map((row, idx) => {
                  const beforeLines = splitCellBreaks(row[0] ?? "");
                  const afterLines = splitCellBreaks(row[1] ?? "");
                  return (
                    <div
                      key={idx}
                      className="grid grid-cols-1 overflow-hidden rounded-md border border-[var(--border)] lg:grid-cols-2"
                    >
                      <div className="border-b border-[var(--border)] bg-[var(--surface-subtle)] p-4 lg:border-r lg:border-b-0">
                        <div className="mb-2 font-mono text-[10px] font-semibold tracking-wider text-[var(--text-faint)] uppercase">
                          Before
                        </div>
                        <div className="flex flex-col gap-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
                          {beforeLines.map((line, lIdx) => (
                            <MarkdownBlock key={lIdx} content={line} />
                          ))}
                        </div>
                      </div>
                      <div className="bg-[var(--surface)] p-4">
                        <div className="mb-2 flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-wider text-[var(--signal)] uppercase">
                          <ArrowRight className="h-3 w-3" />
                          After (suggested)
                        </div>
                        <div className="flex flex-col gap-1.5 text-xs leading-relaxed text-[var(--text)]">
                          {afterLines.map((line, lIdx) => (
                            <MarkdownBlock key={lIdx} content={line} />
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        }

        // Honesty Checklist -> Interactive checklist
        if (lower.includes("honesty")) {
          const items = sub.bullets.length ? sub.bullets : extractBullets(sub.body);
          if (items.length > 0) {
            return (
              <section
                key={sub.title}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5"
              >
                <div className="mb-3 flex items-center justify-between border-b border-[var(--border)] pb-2.5">
                  <h3 className="text-sm font-semibold text-[var(--text)]">{sub.title}</h3>
                  <span className="font-mono text-[11px] text-[var(--text-faint)] tabular-nums">
                    {items.filter((_, i) => checkedItems[i]).length}/{items.length} verified
                  </span>
                </div>
                <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {items.map((item, idx) => {
                    const checked = !!checkedItems[idx];
                    return (
                      <li key={idx}>
                        <button
                          type="button"
                          onClick={() => toggleItem(idx)}
                          className={`flex w-full items-start gap-2.5 rounded-md border px-3 py-2 text-left text-xs transition ${
                            checked
                              ? "border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-faint)]"
                              : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--border-strong)]"
                          }`}
                        >
                          {checked ? (
                            <CheckSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--signal)]" />
                          ) : (
                            <Square className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-faint)]" />
                          )}
                          <span className={checked ? "line-through" : ""}>
                            {stripMdInline(item)}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          }
        }

        // Default subsection rendering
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
