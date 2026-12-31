import type { NextRequest } from "next/server";
import {
  authenticateExtensionRequest,
  extensionJson,
  extensionPreflight,
  forwardExtensionToBe,
} from "@/lib/auth/extension-bff";

const MAX_BYTES = 512 * 1024;

export async function OPTIONS(request: NextRequest) {
  return extensionPreflight(request);
}

export async function POST(request: NextRequest) {
  const auth = await authenticateExtensionRequest(request, "content_sources:write");
  if ("error" in auth) return auth.error;

  const rawBody = await request.arrayBuffer();
  if (rawBody.byteLength > MAX_BYTES) {
    return extensionJson(
      request,
      { code: "PAYLOAD_TOO_LARGE", message: "Nội dung vượt quá giới hạn 512 KB." },
      413,
    );
  }

  return forwardExtensionToBe(request, auth.actor, ["content-sources", "import"], rawBody);
}
