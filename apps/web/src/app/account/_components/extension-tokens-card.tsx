"use client"; // Card on /account for issuing and revoking scoped Chrome Extension tokens.

import {
  CreateExtensionTokenResponseSchema,
  ExtensionTokenInfoSchema,
  type ExtensionTokenInfo,
} from "@seo/shared";
import { useEffect, useState } from "react";
import { z } from "zod";
import { callBe, errorMessage } from "@/lib/api/be-client";
import { button, Card, field, primary, Problem, Spinner } from "../../_components/ui";

const TokenListSchema = z.array(ExtensionTokenInfoSchema);
const AnySchema = z.unknown();

function formatDate(iso: string | null): string {
  if (!iso) return "Chưa sử dụng";
  try {
    return new Date(iso).toLocaleString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function ExtensionTokensCard() {
  const [tokens, setTokens] = useState<ExtensionTokenInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [label, setLabel] = useState("");
  const [days, setDays] = useState(30);
  const [creating, setCreating] = useState(false);
  const [issuedToken, setIssuedToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  async function loadTokens() {
    setLoading(true);
    try {
      const list = await callBe(TokenListSchema, "auth/extension-tokens");
      setTokens(list);
      setError(null);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadTokens();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!label.trim()) return;
    setCreating(true);
    setError(null);
    setIssuedToken(null);
    try {
      const res = await callBe(CreateExtensionTokenResponseSchema, "auth/extension-tokens", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ label: label.trim(), expiresInDays: days }),
      });
      setIssuedToken(res.token);
      setLabel("");
      await loadTokens();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setCreating(false);
    }
  }

  async function handleRevoke(id: string, tokenLabel: string) {
    if (!window.confirm(`Thu hồi Extension Token "${tokenLabel}"? Chrome Extension đang dùng token này sẽ bị ngắt kết nối ngay.`)) {
      return;
    }
    setRevokingId(id);
    setError(null);
    try {
      await callBe(AnySchema, `auth/extension-tokens/${encodeURIComponent(id)}`, { method: "DELETE" });
      setTokens((prev) => prev.filter((item) => item.id !== id));
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setRevokingId(null);
    }
  }

  async function handleCopy() {
    if (!issuedToken) return;
    try {
      await navigator.clipboard.writeText(issuedToken);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  }

  return (
    <Card title="Kết nối Chrome Extension (ChatGPT Import)">
      <p className="text-xs text-muted">
        Tạo token riêng để kết nối Chrome Extension với tài khoản Tool SEO của bạn. Token chỉ giới hạn quyền đọc/nhập Nguồn ChatGPT, không dùng chung Cookie đăng nhập và có thể thu hồi bất kỳ lúc nào.
      </p>

      <form onSubmit={(e) => void handleCreate(e)} className="flex flex-wrap items-end gap-2.5 pt-2">
        <label className="flex min-w-[200px] flex-1 flex-col gap-1 text-xs">
          <span className="font-medium text-text">Tên thiết bị / Trình duyệt</span>
          <input
            type="text"
            className={field}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="VD: Chrome Laptop Công ty"
            required
          />
        </label>

        <label className="flex flex-col gap-1 text-xs">
          <span className="font-medium text-text">Thời hạn</span>
          <select
            className={`${field} field-auto`}
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
          >
            <option value={7}>7 ngày</option>
            <option value={30}>30 ngày</option>
            <option value={60}>60 ngày</option>
            <option value={90}>90 ngày</option>
          </select>
        </label>

        <button type="submit" className={primary} disabled={creating || !label.trim()}>
          {creating ? "Đang tạo…" : "Tạo Token"}
        </button>
      </form>

      {issuedToken && (
        <div className="flex flex-col gap-2 rounded-xl border border-ok/30 bg-ok/10 p-3 text-xs">
          <span className="font-semibold text-ok">
            Token mới đã được tạo (chỉ hiển thị duy nhất 1 lần — hãy sao chép dán vào Chrome Extension):
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <code className="flex-1 break-all rounded bg-surface px-2.5 py-1.5 font-mono text-xs text-text">
              {issuedToken}
            </code>
            <button type="button" className={`${button} btn-sm`} onClick={() => void handleCopy()}>
              {copied ? "Đã sao chép ✓" : "Sao chép"}
            </button>
          </div>
        </div>
      )}

      {error && <Problem message={error} />}

      {loading ? (
        <div className="flex items-center gap-2 py-3 text-xs text-muted">
          <Spinner /> Đang tải danh sách token…
        </div>
      ) : tokens.length === 0 ? (
        <p className="pt-1 text-xs text-muted">Chưa có Chrome Extension nào được kết nối với tài khoản này.</p>
      ) : (
        <div className="divide-y divide-line border-t border-line pt-2">
          {tokens.map((tok) => (
            <div key={tok.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
              <div className="flex flex-col gap-0.5">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-text">{tok.label}</span>
                  <code className="rounded bg-raised px-1.5 py-0.5 font-mono text-muted">{tok.tokenPrefix}…</code>
                </div>
                <span className="text-muted">
                  Dùng gần nhất: {formatDate(tok.lastUsedAt)} · Hết hạn: {formatDate(tok.expiresAt)}
                </span>
              </div>
              <button
                type="button"
                className={`${button} btn-sm text-danger`}
                disabled={revokingId === tok.id}
                onClick={() => void handleRevoke(tok.id, tok.label)}
              >
                {revokingId === tok.id ? "Đang thu hồi…" : "Thu hồi"}
              </button>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
