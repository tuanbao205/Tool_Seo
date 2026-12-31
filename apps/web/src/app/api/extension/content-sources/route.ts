import type { NextRequest } from "next/server";
import {
  authenticateExtensionRequest,
  extensionPreflight,
  forwardExtensionToBe,
} from "@/lib/auth/extension-bff";

export async function OPTIONS(request: NextRequest) {
  return extensionPreflight(request);
}

export async function GET(request: NextRequest) {
  const auth = await authenticateExtensionRequest(request, "content_sources:read");
  if ("error" in auth) return auth.error;
  return forwardExtensionToBe(request, auth.actor, ["content-sources"]);
}
