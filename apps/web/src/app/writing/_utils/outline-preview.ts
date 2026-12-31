// Lightweight live preview parser mirroring apps/writer/writer/custom_outline.py
// Automatically separates SEO brief meta-sections (e.g. "IV. Chiến lược Internal Link", "Tỷ trọng nội dung")
// so they guide the AI as notes instead of turning into fake H2 headings in the article.

export type PreviewSection = {
  level: 2 | 3;
  heading: string;
  targetWords: number;
  mustCover: string[];
};

export type OutlinePreviewData = {
  title: string;
  h1: string;
  meta: string;
  sections: PreviewSection[];
  faq: string[];
  briefNoteTitles: string[];
  estimatedWords: number;
};

const MD_HEADING = /^\s*(#{1,6})\s+(.+?)\s*#*\s*$/;
const TAG_HEADING = /^\s*(?:\*{1,2}|_{1,2})?H([1-4])(?:\*{1,2}|_{1,2})?\s*[:\-–—.]\s*(.+?)\s*$/i;
const SUB_NUMBERED = /^\s*(?:\*{1,2})?\d+\.\d+(?:\.\d+)?[.)]?\s+(.+?)\s*$/;
const ROMAN_HEADING = /^\s*(?:\*{1,2})?[IVXLCDM]+[.)]\s+(.+?)\s*$/;
const TOP_NUMBERED = /^\s*(?:\*{1,2})?\d+[.)]\s+(.+?)\s*$/;
const BULLET = /^\s*[-*•+–—]\s+(.+?)\s*$/;
const META_LINE = /^\s*(?:\*{1,2}|_{1,2})?(title(?:\s*seo)?|meta(?:\s*description)?|mô tả|slug|đường dẫn|sapo|mở bài)(?:\*{1,2}|_{1,2})?\s*[:\-]\s*(.+?)\s*$/i;
const WORD_RANGE_PAREN = /[\(\[]\s*(?:~|khoảng\s*)?(\d{2,4})\s*(?:[-–—]\s*(\d{2,4}))?\s*(?:từ|words?)\b[^\)\]]*[\)\]]/i;
const WORD_RANGE = /[\(\[]?\s*(?:~|khoảng\s*)?(\d{2,4})\s*(?:[-–—]\s*(\d{2,4}))?\s*(?:từ|words?)\s*[\)\]]?/i;
const FAQ_TITLE = /^(?:faq|câu hỏi thường gặp|hỏi đáp|giải đáp thắc mắc)\b/i;
const BRIEF_META_SECTION =
  /(?:chiến lược\s+internal\s+link|internal\s+link|liên kết nội bộ|keyword\s+mapping|phân bổ từ khóa|bộ từ khóa|tỷ trọng nội dung|phân bổ nội dung|định hướng triển khai|đánh giá từng heading|những điểm cần tối ưu|những vấn đề cần điều chỉnh|lưu ý biên tập|yêu cầu seo|tiêu chí seo|hướng dẫn viết bài|ghi chú biên tập|ghi chú cho người viết|outline seo|cấu trúc bài viết|kế hoạch nội dung|mục tiêu bài viết)/i;
const PURE_PERCENT = /^\d{1,3}(?:[.,]\d+)?\s*%$/;

function cleanBold(text: string): string {
  return text
    .trim()
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/^[*_]+\s*|\s*[*_]+$/g, "")
    .trim();
}

function stripWordHint(raw: string): { text: string; words: number | null } {
  const mParen = raw.match(WORD_RANGE_PAREN);
  const m = mParen ?? raw.match(WORD_RANGE);
  if (!m) return { text: cleanBold(raw), words: null };
  const low = Number(m[1]);
  const high = m[2] ? Number(m[2]) : low;
  const avg = Math.round(((low + high) / 2) / 10) * 10;
  const cleaned = cleanBold(
    raw.replace(mParen ? WORD_RANGE_PAREN : WORD_RANGE, "").replace(/^[\s\-–—:;,.]+|[\s\-–—:;,.]+$/g, ""),
  );
  return { text: cleaned, words: Math.max(40, Math.min(avg, 1200)) };
}

export function previewOutlineText(raw: string, focusKeyword: string, targetWords = 1500): OutlinePreviewData {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const hasExplicitHeadings = lines.some((l) => {
    const s = l.trim();
    return s && (TAG_HEADING.test(s) || MD_HEADING.test(s));
  });

  let title = "";
  let h1 = "";
  let meta = "";
  const sections: PreviewSection[] = [];
  const faq: string[] = [];
  const briefNoteTitles: string[] = [];
  let inFaq = false;
  let inBriefMeta = false;
  const plainCandidates: string[] = [];

  const enterBriefMeta = (headingText: string) => {
    inFaq = false;
    inBriefMeta = true;
    const clean = cleanBold(headingText);
    if (clean && !briefNoteTitles.includes(clean)) briefNoteTitles.push(clean);
  };

  const addSection = (lvl: number, rawHeading: string) => {
    const { text: heading, words } = stripWordHint(cleanBold(rawHeading));
    if (!heading) return;
    if (BRIEF_META_SECTION.test(heading)) {
      enterBriefMeta(heading);
      return;
    }
    if (lvl === 2 && FAQ_TITLE.test(heading)) {
      inFaq = true;
      inBriefMeta = false;
      return;
    }
    if (inFaq && lvl >= 3) {
      faq.push(heading);
      return;
    }
    inFaq = false;
    inBriefMeta = false;
    sections.push({
      level: lvl >= 3 && sections.length > 0 ? 3 : 2,
      heading,
      targetWords: words ?? 0,
      mustCover: [],
    });
  };

  for (const line of lines) {
    const stripped = line.trim();
    if (!stripped) continue;

    const mMeta = stripped.match(META_LINE);
    if (mMeta) {
      const key = mMeta[1].toLowerCase();
      const val = cleanBold(mMeta[2]);
      if (key.startsWith("title")) title = val;
      else if (key.startsWith("meta") || key.startsWith("mô tả")) meta = val;
      continue;
    }

    const mTag = stripped.match(TAG_HEADING);
    if (mTag) {
      const lvl = Number(mTag[1]);
      const text = cleanBold(mTag[2]);
      if (lvl === 1) {
        h1 = stripWordHint(text).text;
        inFaq = false;
        inBriefMeta = false;
      } else {
        addSection(lvl, text);
      }
      continue;
    }

    const mMd = stripped.match(MD_HEADING);
    if (mMd) {
      let lvl = mMd[1].length;
      let text = cleanBold(mMd[2]);
      const innerMeta = text.match(META_LINE);
      if (innerMeta) {
        const key = innerMeta[1].toLowerCase();
        const val = cleanBold(innerMeta[2]);
        if (key.startsWith("title")) title = val;
        else if (key.startsWith("meta") || key.startsWith("mô tả")) meta = val;
        continue;
      }
      const innerTag = text.match(TAG_HEADING);
      if (innerTag) {
        lvl = Number(innerTag[1]);
        text = cleanBold(innerTag[2]);
      }
      if (BRIEF_META_SECTION.test(text)) {
        enterBriefMeta(text);
        continue;
      }
      if (lvl === 1) {
        h1 = stripWordHint(text).text;
        inFaq = false;
        inBriefMeta = false;
      } else {
        addSection(lvl, text);
      }
      continue;
    }

    const mRoman = stripped.match(ROMAN_HEADING);
    if (mRoman) {
      const text = cleanBold(mRoman[1]);
      if (BRIEF_META_SECTION.test(text) || hasExplicitHeadings) {
        if (BRIEF_META_SECTION.test(text)) enterBriefMeta(text);
        else inBriefMeta = false;
        continue;
      }
      addSection(2, text);
      continue;
    }

    const mSub = stripped.match(SUB_NUMBERED);
    if (mSub) {
      if (!inBriefMeta) addSection(3, mSub[1]);
      continue;
    }

    const mTop = stripped.match(TOP_NUMBERED);
    if (mTop) {
      const text = cleanBold(mTop[1]);
      if (BRIEF_META_SECTION.test(text)) {
        enterBriefMeta(text);
        continue;
      }
      if (inBriefMeta) continue;
      if (inFaq) {
        const q = stripWordHint(text).text;
        if (q) faq.push(q);
      } else if (hasExplicitHeadings) {
        if (sections.length > 0 && sections[sections.length - 1].mustCover.length < 8) {
          sections[sections.length - 1].mustCover.push(text);
        }
      } else {
        addSection(2, text);
      }
      continue;
    }

    if (BRIEF_META_SECTION.test(stripped) && stripped.length <= 90 && !BULLET.test(stripped)) {
      enterBriefMeta(stripped);
      continue;
    }

    if (inBriefMeta) continue;

    const mBul = stripped.match(BULLET);
    if (mBul) {
      const { text: item, words } = stripWordHint(cleanBold(mBul[1]));
      if (!item || PURE_PERCENT.test(item)) {
        if (words && sections.length > 0 && sections[sections.length - 1].targetWords === 0) {
          sections[sections.length - 1].targetWords = words;
        }
        continue;
      }
      if (inFaq) faq.push(item);
      else if (sections.length > 0) {
        const last = sections[sections.length - 1];
        if (words && last.targetWords === 0) last.targetWords = words;
        if (last.mustCover.length < 8) last.mustCover.push(item);
      } else {
        plainCandidates.push(item);
      }
      continue;
    }

    const { text: cleaned, words } = stripWordHint(stripped);
    if (!cleaned && words && sections.length > 0 && sections[sections.length - 1].targetWords === 0) {
      sections[sections.length - 1].targetWords = words;
      continue;
    }

    if (PURE_PERCENT.test(stripped)) continue;

    if (inFaq) {
      if (cleaned) faq.push(cleaned);
    } else if (sections.length > 0) {
      const last = sections[sections.length - 1];
      if (words && last.targetWords === 0) last.targetWords = words;
      if (cleaned && last.mustCover.length < 8) last.mustCover.push(cleaned);
    } else {
      plainCandidates.push(stripped);
    }
  }

  if (sections.length === 0 && plainCandidates.length > 0) {
    for (const line of plainCandidates) addSection(2, line);
  }

  const explicit = sections.reduce((sum, s) => sum + s.targetWords, 0);
  const missing = sections.filter((s) => s.targetWords === 0);
  if (missing.length > 0) {
    const room = Math.max(missing.length * 100, targetWords - explicit);
    const weights = sections
      .map((s, i) => ({
        s,
        w: s.level === 2 && sections[i + 1]?.level === 3 ? 0.4 : s.level === 3 ? 0.75 : 1,
      }))
      .filter(({ s }) => s.targetWords === 0);
    const totalW = weights.reduce((sum, item) => sum + item.w, 0) || 1;
    for (const { s, w } of weights) {
      s.targetWords = Math.max(60, Math.round(((room * w) / totalW) / 10) * 10);
    }
  }

  const focus = focusKeyword.trim();
  const resolvedH1 = h1 || title || (focus ? focus[0].toUpperCase() + focus.slice(1) : sections[0]?.heading ?? "");
  return {
    title: title || resolvedH1,
    h1: resolvedH1,
    meta,
    sections,
    faq: Array.from(new Set(faq.filter((q) => q.trim()))),
    briefNoteTitles,
    estimatedWords: sections.reduce((sum, s) => sum + s.targetWords, 0),
  };
}
