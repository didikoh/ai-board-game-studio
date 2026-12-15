import { Fragment, type ReactNode } from "react";

/**
 * Minimal Markdown renderer for the subset the rulebook uses (#/##/###, blockquote,
 * unordered + ordered lists, **bold**, paragraphs). Renders to React elements — no
 * dangerouslySetInnerHTML, so there is no HTML-injection surface.
 */
export function MarkdownView({ markdown }: { markdown: string }) {
  return <div className="space-y-2">{renderBlocks(markdown)}</div>;
}

function renderBlocks(markdown: string): ReactNode[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let key = 0;

  const flushList = () => {
    if (!list) return;
    const items = list.items;
    if (list.ordered) {
      blocks.push(
        <ol key={key++} className="ml-5 list-decimal space-y-1 text-sm text-stone-700">
          {items.map((it, i) => (
            <li key={i}>{renderInline(it)}</li>
          ))}
        </ol>,
      );
    } else {
      blocks.push(
        <ul key={key++} className="ml-5 list-disc space-y-1 text-sm text-stone-700">
          {items.map((it, i) => (
            <li key={i}>{renderInline(it)}</li>
          ))}
        </ul>,
      );
    }
    list = null;
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (line.trim() === "") {
      flushList();
      continue;
    }

    const ordered = /^\d+\.\s+/.exec(line);
    const unordered = /^[-*]\s+/.exec(line);
    if (ordered) {
      if (!list || !list.ordered) {
        flushList();
        list = { ordered: true, items: [] };
      }
      list.items.push(line.replace(/^\d+\.\s+/, ""));
      continue;
    }
    if (unordered) {
      if (!list || list.ordered) {
        flushList();
        list = { ordered: false, items: [] };
      }
      list.items.push(line.replace(/^[-*]\s+/, ""));
      continue;
    }

    flushList();

    if (line.startsWith("### ")) {
      blocks.push(
        <h3 key={key++} className="pt-1 text-sm font-semibold text-stone-800">
          {renderInline(line.slice(4))}
        </h3>,
      );
    } else if (line.startsWith("## ")) {
      blocks.push(
        <h2 key={key++} className="border-b border-stone-100 pb-1 pt-2 text-base font-bold text-stone-900">
          {renderInline(line.slice(3))}
        </h2>,
      );
    } else if (line.startsWith("# ")) {
      blocks.push(
        <h1 key={key++} className="text-xl font-bold text-stone-900">
          {renderInline(line.slice(2))}
        </h1>,
      );
    } else if (line.startsWith("> ")) {
      blocks.push(
        <blockquote
          key={key++}
          className="border-l-4 border-amber-200 pl-3 text-sm italic text-stone-500"
        >
          {renderInline(line.slice(2))}
        </blockquote>,
      );
    } else {
      blocks.push(
        <p key={key++} className="text-sm leading-relaxed text-stone-700">
          {renderInline(line)}
        </p>,
      );
    }
  }
  flushList();
  return blocks;
}

/** Renders **bold** spans; everything else is plain text. */
function renderInline(text: string): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="font-semibold text-stone-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <Fragment key={i}>{part}</Fragment>;
  });
}
