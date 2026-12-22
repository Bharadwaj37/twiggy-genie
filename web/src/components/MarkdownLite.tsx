import React from "react";

function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="font-semibold text-[#141413]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*")) {
      return (
        <em key={i} className="italic text-[#57534E]">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={i}
          className="rounded bg-[#F0ECE6] px-1.5 py-0.5 font-mono text-[12px] text-[#C23B00]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

export function MarkdownLite({
  content,
  streaming,
}: {
  content: string;
  streaming?: boolean;
}) {
  const lines = content.split("\n");
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (keyBase: number) => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul key={`ul-${keyBase}`} className="my-1.5 ml-4 list-disc space-y-1 text-[14.5px] leading-relaxed text-[#292524]">
        {listItems.map((item, idx) => (
          <li key={idx}>{renderInline(item)}</li>
        ))}
      </ul>
    );
    listItems = [];
  };

  lines.forEach((raw, idx) => {
    const line = raw.trim();
    if (!line) {
      flushList(idx);
      return;
    }
    if (line.startsWith("- ")) {
      listItems.push(line.slice(2));
      return;
    }
    flushList(idx);
    if (line.startsWith("> ")) {
      blocks.push(
        <div
          key={`bq-${idx}`}
          className="my-2 rounded-xl border border-amber-300/70 bg-amber-50 px-3.5 py-2.5 text-[13.5px] leading-relaxed text-amber-950"
        >
          {renderInline(line.slice(2))}
        </div>
      );
      return;
    }
    blocks.push(
      <p key={`p-${idx}`} className="text-[14.5px] leading-relaxed text-[#292524] [&+p]:mt-2">
        {renderInline(line)}
        {streaming && idx === lines.length - 1 ? <span className="stream-cursor" /> : null}
      </p>
    );
  });
  flushList(lines.length);

  if (blocks.length === 0 && streaming) {
    return <span className="stream-cursor" />;
  }

  return <div>{blocks}</div>;
}
