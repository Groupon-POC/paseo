// Added for Groupon Desk (fork of Paseo, Apache-2.0): every fetch query in the app declares a finite stale time.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * `useFetchQuery` throws at render time on a missing or non-finite `staleTimeMs` (unless the query
 * sets `immutableWhen`), which takes the whole screen down ("Fetch queries must declare a finite
 * staleTimeMs", seen on Your phone and on New workspace, 2026-10-20, and on the whole window at start,
 * 2026-11-30). Tests render few of these hooks, so this reads the source of all of `src` instead.
 */
describe("Fetch queries", () => {
  const root = join(__dirname, "..");

  function sourceFiles(folder: string): string[] {
    return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) return sourceFiles(path);
      return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
    });
  }

  it("declare a finite staleTimeMs on every useFetchQuery", () => {
    const problems: string[] = [];
    for (const path of sourceFiles(root)) {
      const name = relative(root, path);
      const text = readFileSync(path, "utf8");
      // `useFetchQuery({`, `useFetchQuery<T>({` and the call split over lines.
      const call = /useFetchQuery(?:<[^>]*>)?\(\s*\{/g;
      for (let found = call.exec(text); found; found = call.exec(text)) {
        const at = found.index;
        let depth = 1;
        let end = at + found[0].length;
        while (depth > 0 && end < text.length) {
          if (text[end] === "{") depth += 1;
          else if (text[end] === "}") depth -= 1;
          end += 1;
        }
        const block = text.slice(at, end);
        const line = text.slice(0, at).split("\n").length;
        const stale = /staleTimeMs:\s*([^,\n]+)/.exec(block)?.[1]?.trim();
        if (block.includes("immutableWhen")) {
          // An immutable query may stay fresh forever.
        } else if (!stale) problems.push(`${name}:${line} has no staleTimeMs`);
        // Case-blind: `Number.POSITIVE_INFINITY` slipped past a case-sensitive check (2026-11-30).
        else if (/infinity|\bNaN\b/i.test(stale))
          problems.push(`${name}:${line} uses a non-finite staleTimeMs (${stale})`);
        call.lastIndex = end;
      }
    }
    expect(problems).toEqual([]);
  });
});
