"use client";

import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, LoaderCircle, MessageSquareText, Send } from "lucide-react";
import type { ContentItem } from "@hupuna/contracts";
import { seoApi } from "@/lib/api/seo-api";

function Panel({ title, icon, children }: Readonly<{ title: string; icon: ReactNode; children: ReactNode }>) {
  return <section className="grid gap-3 border-t border-slate-200 pt-4"><h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">{icon}{title}</h3>{children}</section>;
}

export function BriefPanel({ item }: Readonly<{ item: ContentItem }>) {
  const client = useQueryClient();
  const queryKey = ["brief", item.id] as const;
  const latest = useQuery({ queryKey, queryFn: () => seoApi.getLatestBrief(item.id) });
  const generate = useMutation({ mutationFn: () => seoApi.generateBrief(item.id, { scenarioCount: 3, tone: "chuyên nghiệp, evidence-first" }), onSuccess: (data) => client.setQueryData(queryKey, data) });
  const brief = generate.data ?? latest.data ?? null;
  return <Panel title="AI Brief & kịch bản" icon={<Bot size={16} />}>
    <button className="flex h-9 items-center justify-center gap-2 rounded-lg bg-primary px-3 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-50" type="button" disabled={generate.isPending} onClick={() => generate.mutate()}>{generate.isPending ? <LoaderCircle className="animate-spin" size={14} /> : <Bot size={14} />} Tạo 3 kịch bản</button>
    {generate.error instanceof Error ? <p className="text-xs text-red-600">{generate.error.message}</p> : null}
    {brief ? <div className="grid gap-2"><p className="rounded-md bg-blue-50 p-2 text-xs text-blue-700">{brief.generationMode === "llm" ? "LLM" : "Template có nhãn"} · {brief.connector.detail}</p>{brief.scenarios.map((scenario) => <details key={scenario.name} className="rounded-lg border border-slate-200 bg-white p-2"><summary className="cursor-pointer text-xs font-semibold text-slate-800">{scenario.name}: {scenario.title}</summary><p className="mt-2 text-xs text-slate-500">{scenario.angle}</p><ol className="mt-2 grid gap-1 text-xs text-slate-600">{scenario.outline.map((section) => <li key={section.heading}><b>{section.heading}</b> — {section.guidance}</li>)}</ol></details>)}</div> : <p className="text-xs text-slate-500">Chưa có brief. Khi thiếu LLM credential, hệ thống dùng template và không giả là AI.</p>}
  </Panel>;
}

export function FeedbackPanel({ item }: Readonly<{ item: ContentItem }>) {
  const [rating, setRating] = useState(4);
  const [comment, setComment] = useState("Bổ sung bằng chứng và làm rõ intent tìm kiếm.");
  const feedback = useMutation({ mutationFn: () => seoApi.addFeedback(item.id, { rating, categories: ["seo", "intent"], comment }) });
  return <Panel title="Reviewer feedback" icon={<MessageSquareText size={16} />}>
    <label className="grid gap-1 text-xs font-medium text-slate-600">Điểm đánh giá<select className="h-9 rounded-lg border border-slate-200 bg-white px-2" value={rating} onChange={(event) => setRating(Number(event.target.value))}>{[5,4,3,2,1].map((value) => <option key={value} value={value}>{value}/5</option>)}</select></label>
    <label className="grid gap-1 text-xs font-medium text-slate-600">Góp ý<textarea className="min-h-20 rounded-lg border border-slate-200 p-2" value={comment} onChange={(event) => setComment(event.target.value)} /></label>
    <button className="flex h-9 items-center justify-center gap-2 rounded-lg bg-primary px-3 text-xs font-semibold text-white disabled:opacity-50" type="button" disabled={feedback.isPending || comment.trim().length < 3} onClick={() => feedback.mutate()}>{feedback.isPending ? <LoaderCircle className="animate-spin" size={14} /> : <Send size={14} />} Lưu đánh giá</button>
    {feedback.data ? <p className="rounded-md bg-emerald-50 p-2 text-xs text-emerald-700">Đã lưu MongoDB.{feedback.data.ruleCandidate ? " Rule candidate đã được tạo để lần brief sau sử dụng." : " Không tạo rule từ đánh giá tích cực."}</p> : null}
    {feedback.error instanceof Error ? <p className="text-xs text-red-600">{feedback.error.message}</p> : null}
  </Panel>;
}

export function WordPressPanel({ item }: Readonly<{ item: ContentItem }>) {
  const [title, setTitle] = useState(item.title);
  const [content, setContent] = useState(`<h1>${item.title}</h1><p>Nội dung cho từ khóa ${item.primaryKeyword}. Vui lòng hoàn thiện và kiểm chứng trước khi publish.</p>`);
  const [mode, setMode] = useState<"draft" | "publish">("draft");
  const publish = useMutation({ mutationFn: () => seoApi.publishWordPress(item.id, { title, content, excerpt: "", mode }) });
  return <Panel title="WordPress connector" icon={<Send size={16} />}>
    <label className="grid gap-1 text-xs font-medium text-slate-600">Tiêu đề<input className="h-9 rounded-lg border border-slate-200 px-2" value={title} onChange={(event) => setTitle(event.target.value)} /></label>
    <label className="grid gap-1 text-xs font-medium text-slate-600">HTML<textarea className="min-h-24 rounded-lg border border-slate-200 p-2 font-mono text-xs" value={content} onChange={(event) => setContent(event.target.value)} /></label>
    <label className="grid gap-1 text-xs font-medium text-slate-600">Chế độ<select className="h-9 rounded-lg border border-slate-200 px-2" value={mode} onChange={(event) => setMode(event.target.value as "draft" | "publish")}><option value="draft">Tạo draft</option><option value="publish">Publish trực tiếp</option></select></label>
    <button className="flex h-9 items-center justify-center gap-2 rounded-lg bg-primary px-3 text-xs font-semibold text-white disabled:opacity-50" type="button" disabled={publish.isPending || content.trim().length < 20} onClick={() => publish.mutate()}>{publish.isPending ? <LoaderCircle className="animate-spin" size={14} /> : <Send size={14} />} Gửi WordPress</button>
    {publish.data ? <p className="rounded-md bg-blue-50 p-2 text-xs text-blue-700">{publish.data.connector.detail}{publish.data.remoteUrl ? ` · ${publish.data.remoteUrl}` : ""}</p> : null}
    {publish.error instanceof Error ? <p className="text-xs text-red-600">{publish.error.message}</p> : null}
  </Panel>;
}
