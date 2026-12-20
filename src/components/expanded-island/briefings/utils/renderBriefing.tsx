import type { ReactNode } from "react";

export function renderBriefing(summary: string): ReactNode[] {
  const lines = summary
    .replace(/^Automated synthesis of \d+ dispatches compiled locally\.?\s*/i, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  return lines.map((line, index) => {
    const heading = line.match(/^#{1,6}\s+(.+)$/);
    const bullet = line.match(/^(?:[-*•]|\d+[.)])\s+(.+)$/);
    if (heading) {
      return (
        <h3 key={index} className="pt-2 text-sm font-semibold text-white">
          {heading[1]}
        </h3>
      );
    }
    if (bullet) {
      return (
        <p key={index} className="pl-3 before:mr-2 before:text-amber-300 before:content-['•']">
          {bullet[1]}
        </p>
      );
    }
    return <p key={index}>{line.replace(/^Executive Briefing\s*\([^)]*\):?\s*/i, "")}</p>;
  });
}

