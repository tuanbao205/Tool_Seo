// Converts sanitized DOM/HTML fragments from user-selected ChatGPT replies into clean Markdown.

export type ExtractedTurn = {
  role: "user" | "assistant";
  content: string;
  order: number;
  contentFormat: "markdown";
};

function collapseLines(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function tableToMarkdown(tableEl: Element): string {
  const rows = Array.from(tableEl.querySelectorAll("tr"));
  if (rows.length === 0) return "";
  const matrix = rows.map((tr) =>
    Array.from(tr.querySelectorAll("th, td")).map((cell) =>
      (cell.textContent ?? "").replace(/\s+/g, " ").replace(/\|/g, "\\|").trim(),
    ),
  );
  const colCount = Math.max(...matrix.map((r) => r.length), 1);
  const pad = (row: string[]) => Array.from({ length: colCount }, (_, i) => row[i] ?? "");
  const header = pad(matrix[0]);
  const sep = Array.from({ length: colCount }, () => "---");
  const body = matrix.slice(1).map(pad);
  const lines = [
    `| ${header.join(" | ")} |`,
    `| ${sep.join(" | ")} |`,
    ...body.map((row) => `| ${row.join(" | ")} |`),
  ];
  return `\n\n${lines.join("\n")}\n\n`;
}

/** Recursively serializes a DOM node into Markdown (Headings, Tables, Code Blocks, Links, Lists). */
export function nodeToMarkdown(node: Node): string {
  if (node.nodeType === 3) {
    return (node.textContent ?? "").replace(/\s+/g, " ");
  }
  if (node.nodeType !== 1) return "";
  const el = node as Element;
  const tag = el.tagName.toLowerCase();

  if (tag === "script" || tag === "style" || tag === "button" || tag === "svg" || tag === "noscript") {
    return "";
  }
  if (tag === "br") return "\n";
  if (tag === "hr") return "\n\n---\n\n";
  if (tag === "table") return tableToMarkdown(el);

  if (tag === "pre") {
    const codeEl = el.querySelector("code");
    const cls = codeEl?.getAttribute("class") ?? "";
    const langMatch = cls.match(/language-([a-zA-Z0-9_+-]+)/);
    const lang = langMatch ? langMatch[1] : "";
    const code = (codeEl?.textContent ?? el.textContent ?? "").replace(/\r\n?/g, "\n").trimEnd();
    return `\n\n\`\`\`${lang}\n${code}\n\`\`\`\n\n`;
  }

  if (tag === "code") {
    const txt = (el.textContent ?? "").trim();
    return txt ? `\`${txt}\`` : "";
  }

  const children = Array.from(el.childNodes).map(nodeToMarkdown).join("");

  if (/^h[1-6]$/.test(tag)) {
    const level = Number(tag[1]);
    const txt = children.trim();
    return txt ? `\n\n${"#".repeat(level)} ${txt}\n\n` : "";
  }

  if (tag === "strong" || tag === "b") {
    const txt = children.trim();
    return txt ? `**${txt}**` : "";
  }

  if (tag === "em" || tag === "i") {
    const txt = children.trim();
    return txt ? `*${txt}*` : "";
  }

  if (tag === "a") {
    const href = el.getAttribute("href")?.trim() ?? "";
    const label = children.trim();
    if (/^https?:\/\//i.test(href) && label) {
      return `[${label}](${href})`;
    }
    return label;
  }

  if (tag === "ul" || tag === "ol") {
    const items = Array.from(el.children)
      .filter((child) => child.tagName.toLowerCase() === "li")
      .map((li, idx) => {
        const prefix = tag === "ol" ? `${idx + 1}. ` : "- ";
        const text = Array.from(li.childNodes).map(nodeToMarkdown).join("").trim();
        return `${prefix}${text}`;
      })
      .filter((line) => line.trim().length > 2);
    return items.length ? `\n\n${items.join("\n")}\n\n` : "";
  }

  if (tag === "blockquote") {
    const lines = children
      .trim()
      .split("\n")
      .map((line) => `> ${line.trim()}`);
    return `\n\n${lines.join("\n")}\n\n`;
  }

  if (tag === "p" || tag === "div" || tag === "section" || tag === "article") {
    const txt = children.trim();
    return txt ? `\n\n${txt}\n\n` : "";
  }

  return children;
}

export function htmlToMarkdown(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  return collapseLines(nodeToMarkdown(doc.body));
}

export function combineTurnsToMarkdown(turns: readonly ExtractedTurn[]): string {
  return turns
    .slice()
    .sort((a, b) => a.order - b.order)
    .map((turn) => {
      const heading = turn.role === "user" ? "### Câu hỏi" : "### Trả lời";
      return `${heading}\n\n${turn.content.trim()}`;
    })
    .join("\n\n---\n\n");
}
