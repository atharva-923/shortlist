export interface ParsedTable {
  headers: string[];
  rows: string[][];
}

export interface SubSection {
  title: string;
  body: string;
  table: ParsedTable | null;
  bullets: string[];
}

/**
 * Split markdown text by `## Heading` into a map keyed by lowercase heading title.
 */
export function splitH2Sections(markdown: string): Array<{ title: string; body: string }> {
  if (!markdown.trim()) return [];
  const chunks = markdown.split(/(?=^##\s+)/m);
  const out: Array<{ title: string; body: string }> = [];

  for (const raw of chunks) {
    const trimmed = raw.trim();
    if (!trimmed.startsWith("## ")) continue;
    const nl = trimmed.indexOf("\n");
    const title = (nl === -1 ? trimmed.slice(3) : trimmed.slice(3, nl)).trim();
    let body = nl === -1 ? "" : trimmed.slice(nl + 1).trim();
    body = body.replace(/(?:\n---\s*)+\Z/, "").trim();
    out.push({ title, body });
  }
  return out;
}

/**
 * Split a section body by `### Heading` into structured subsections.
 */
export function splitH3Subsections(body: string): {
  preamble: string;
  subsections: SubSection[];
} {
  if (!body.trim()) return { preamble: "", subsections: [] };
  const chunks = body.split(/(?=^###\s+)/m);
  let preamble = "";
  const subsections: SubSection[] = [];

  for (const chunk of chunks) {
    const trimmed = chunk.trim();
    if (!trimmed) continue;
    if (!trimmed.startsWith("### ")) {
      preamble = preamble ? `${preamble}\n\n${trimmed}` : trimmed;
      continue;
    }
    const nl = trimmed.indexOf("\n");
    const title = (nl === -1 ? trimmed.slice(4) : trimmed.slice(4, nl)).trim();
    const subBody = nl === -1 ? "" : trimmed.slice(nl + 1).trim();
    subsections.push({
      title,
      body: subBody,
      table: parseFirstMarkdownTable(subBody),
      bullets: extractBullets(subBody),
    });
  }

  return { preamble, subsections };
}

/**
 * Parse the first GFM markdown table inside a block of text.
 */
export function parseFirstMarkdownTable(text: string): ParsedTable | null {
  const lines = text.split("\n").map((l) => l.trim());
  const tableLines: string[] = [];
  let inTable = false;

  for (const line of lines) {
    if (line.startsWith("|") && line.includes("|", 1)) {
      inTable = true;
      tableLines.push(line);
    } else if (inTable) {
      break;
    }
  }

  if (tableLines.length < 2) return null;
  const splitRow = (row: string) =>
    row
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split("|")
      .map((cell) => cell.trim());

  const headers = splitRow(tableLines[0]);
  const separator = tableLines[1];
  if (!/^[\s|:-]+$/.test(separator)) return null;

  const rows = tableLines.slice(2).map(splitRow).filter((r) => r.some(Boolean));
  return { headers, rows };
}

/**
 * Extract bullet or numbered list lines as plain strings (preserving inline markdown).
 */
export function extractBullets(text: string): string[] {
  const lines = text.split("\n");
  const bullets: string[] = [];
  for (const line of lines) {
    const match = line.match(/^\s*(?:[-*]|\d+\.)\s+(.+)$/);
    if (match) {
      bullets.push(match[1].trim());
    }
  }
  return bullets;
}

/**
 * Strip basic markdown bold/italic/backticks for clean badge/chip rendering.
 */
export function stripMdInline(value: string): string {
  return value
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .trim();
}

/**
 * Parse a cell containing `<br>` tags into discrete lines.
 */
export function splitCellBreaks(cell: string): string[] {
  return cell
    .split(/<br\s*\/?>/gi)
    .map((part) => part.trim())
    .filter(Boolean);
}

/**
 * Extract numeric score from strings like "82.5/100", "85%", or "85".
 */
export function parseNumericScore(raw: string): number | null {
  const clean = stripMdInline(raw);
  const match = clean.match(/(\d+(?:\.\d+)?)/);
  if (!match) return null;
  const val = parseFloat(match[1]);
  if (Number.isNaN(val)) return null;
  return Math.max(0, Math.min(100, val));
}
