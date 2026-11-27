import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface MarkdownBlockProps {
  content: string;
  className?: string;
}

export function MarkdownBlock({ content, className = "" }: MarkdownBlockProps) {
  if (!content.trim()) return null;
  return (
    <div className={`prose-clean ${className}`}>
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
    </div>
  );
}
