import { describe, expect, it } from "vitest";
import {
  CreateExtensionTokenSchema,
  ImportContentSourceSchema,
  UpdateContentSourceSchema,
} from "./content-source.schema";

describe("content-source.schema", () => {
  it("accepts valid import payload and rejects unsafe non-http sourceUrl", () => {
    const ok = ImportContentSourceSchema.parse({
      title: "Nghiên cứu thùng carton 5 lớp",
      sourceType: "chatgpt",
      sourceUrl: "https://chatgpt.com/c/abc",
      content: "## Quy cách\nThùng carton 5 lớp sóng BC.",
      tags: ["carton", "5-lop"],
    });
    expect(ok.contentFormat).toBe("markdown");
    expect(ok.allowDuplicate).toBe(false);

    const bad = ImportContentSourceSchema.safeParse({
      title: "Bad URL",
      content: "Hello",
      sourceUrl: "javascript:alert(1)",
    });
    expect(bad.success).toBe(false);
  });

  it("validates partial update and extension token creation bounds", () => {
    expect(UpdateContentSourceSchema.safeParse({ title: "Tên mới" }).success).toBe(true);
    expect(CreateExtensionTokenSchema.parse({ label: "Chrome Văn phòng" }).expiresInDays).toBe(30);
    expect(CreateExtensionTokenSchema.safeParse({ label: "", expiresInDays: 10 }).success).toBe(false);
    expect(CreateExtensionTokenSchema.safeParse({ label: "PC", expiresInDays: 120 }).success).toBe(false);
  });
});
