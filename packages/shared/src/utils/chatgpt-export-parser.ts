// Pure parsers for ChatGPT official export files (conversations.json) and plain/Markdown text.
import type { ContentSourceMessage } from "../schemas/content-source.schema";

export type ParsedChatGptConversation = {
  id: string;
  title: string;
  updatedAt: string | null;
  messages: ContentSourceMessage[];
  markdown: string;
  wordCount: number;
};

type RawMappingNode = {
  id?: string;
  parent?: string | null;
  children?: string[];
  message?: {
    author?: { role?: string };
    content?: { content_type?: string; parts?: unknown[] };
    create_time?: number | null;
  } | null;
};

type RawConversation = {
  id?: string;
  conversation_id?: string;
  title?: string;
  update_time?: number | null;
  create_time?: number | null;
  current_node?: string | null;
  mapping?: Record<string, RawMappingNode>;
};

/** Counts words cleanly across Vietnamese and Latin text. */
export function countSourceWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

/** Formats structured Q&A messages into clean Markdown preserving question/answer order. */
export function formatMessagesAsMarkdown(messages: readonly ContentSourceMessage[]): string {
  return messages
    .slice()
    .sort((a, b) => a.order - b.order)
    .map((msg) => {
      const heading = msg.role === "user" ? "### Câu hỏi" : msg.role === "assistant" ? "### Trả lời" : "### Hệ thống";
      return `${heading}\n\n${msg.content.trim()}`;
    })
    .join("\n\n---\n\n");
}

function extractNodeText(node: RawMappingNode): string {
  const parts = node.message?.content?.parts;
  if (!Array.isArray(parts)) return "";
  return parts
    .filter((part): part is string => typeof part === "string")
    .map((part) => part.trim())
    .filter(Boolean)
    .join("\n\n");
}

function walkConversationThread(raw: RawConversation): ContentSourceMessage[] {
  const mapping = raw.mapping;
  if (!mapping || typeof mapping !== "object") return [];

  // Walk backwards from current_node to root so we follow the active branch in exact chronological order.
  const chain: RawMappingNode[] = [];
  const visited = new Set<string>();
  let cursor = raw.current_node ?? null;
  while (cursor && !visited.has(cursor) && mapping[cursor]) {
    visited.add(cursor);
    chain.push(mapping[cursor]);
    cursor = mapping[cursor].parent ?? null;
  }
  chain.reverse();

  // Fallback when current_node is missing: iterate mapping nodes sorted by create_time.
  const orderedNodes =
    chain.length > 0
      ? chain
      : Object.values(mapping).sort(
          (a, b) => (a.message?.create_time ?? 0) - (b.message?.create_time ?? 0),
        );

  const messages: ContentSourceMessage[] = [];
  for (const node of orderedNodes) {
    const role = node.message?.author?.role;
    if (role !== "user" && role !== "assistant") continue;
    const text = extractNodeText(node);
    if (!text) continue;
    const ts = node.message?.create_time;
    messages.push({
      role,
      content: text,
      order: messages.length,
      contentFormat: "markdown",
      createdAt: typeof ts === "number" && Number.isFinite(ts) ? new Date(ts * 1000).toISOString() : undefined,
    });
  }
  return messages;
}

/**
 * Parses ChatGPT's official `conversations.json` export (array or single object) into selectable conversations.
 * Runs safely client-side so large export archives never need to be uploaded whole.
 */
export function parseChatGptExportJson(rawJson: string): ParsedChatGptConversation[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error("File JSON không hợp lệ. Hãy chọn đúng file conversations.json xuất từ ChatGPT.");
  }

  const list = Array.isArray(parsed) ? parsed : [parsed];
  const results: ParsedChatGptConversation[] = [];

  for (let i = 0; i < list.length; i += 1) {
    const entry = list[i];
    if (!entry || typeof entry !== "object") continue;
    const conv = entry as RawConversation;
    const messages = walkConversationThread(conv);
    if (messages.length === 0) continue;

    const markdown = formatMessagesAsMarkdown(messages);
    const ts = conv.update_time ?? conv.create_time;
    results.push({
      id: String(conv.id || conv.conversation_id || `conv-${i + 1}`),
      title: (conv.title || "").trim() || `Hội thoại ChatGPT #${i + 1}`,
      updatedAt: typeof ts === "number" && Number.isFinite(ts) ? new Date(ts * 1000).toISOString() : null,
      messages,
      markdown,
      wordCount: countSourceWords(markdown),
    });
  }

  return results;
}

/** Suggests a clean title from raw Markdown/plain text when user has not entered one yet. */
export function suggestSourceTitle(content: string, fallback = "Nguồn nghiên cứu ChatGPT"): string {
  for (const line of content.split(/\r?\n/)) {
    const clean = line.replace(/\*\*/g, "").replace(/^#{1,6}\s*/, "").replace(/^[-*•]\s+/, "").trim();
    if (clean.length >= 6) {
      return clean.slice(0, 120);
    }
  }
  return fallback;
}
