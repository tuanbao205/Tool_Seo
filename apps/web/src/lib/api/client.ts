import { env } from "@/config/env";

interface ApiEnvelope<T> {
  readonly success: true;
  readonly data: T;
  readonly requestId: string;
}

interface ErrorEnvelope {
  readonly success: false;
  readonly message: string;
  readonly errorCode: string;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function apiRequest<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(`${env.apiUrl}${path}`, {
    ...init,
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const error = payload as Partial<ErrorEnvelope>;
    throw new ApiError(
      error.message ?? "Không thể kết nối API",
      error.errorCode ?? "REQUEST_FAILED",
      response.status,
    );
  }
  const envelope = payload as ApiEnvelope<T>;
  if (envelope.success !== true)
    throw new ApiError(
      "API response không hợp lệ",
      "INVALID_RESPONSE",
      response.status,
    );
  return envelope.data;
}
