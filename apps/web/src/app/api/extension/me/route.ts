import type { NextRequest } from "next/server";
import {
  authenticateExtensionRequest,
  extensionJson,
  extensionPreflight,
} from "@/lib/auth/extension-bff";

export async function OPTIONS(request: NextRequest) {
  return extensionPreflight(request);
}

export async function GET(request: NextRequest) {
  const auth = await authenticateExtensionRequest(request, "content_sources:read");
  if ("error" in auth) return auth.error;
  return extensionJson(request, {
    connected: true,
    userId: auth.actor.userId,
    userEmail: auth.actor.userEmail,
    label: auth.actor.label,
    scopes: auth.actor.scopes,
  });
}
