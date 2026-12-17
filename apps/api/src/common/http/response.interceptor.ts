import type { CallHandler, ExecutionContext, NestInterceptor } from "@nestjs/common";
import { Injectable } from "@nestjs/common";
import type { Request, Response } from "express";
import type { Observable } from "rxjs";
import { map } from "rxjs/operators";
import type { AuthenticatedRequest } from "../auth/demo-auth.guard";

interface PayloadWithMeta {
  readonly data: unknown;
  readonly meta: Record<string, unknown>;
}

function hasMeta(value: unknown): value is PayloadWithMeta {
  if (typeof value !== "object" || value === null) return false;
  return "data" in value && "meta" in value;
}

@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<Request>() as AuthenticatedRequest;
    const response = http.getResponse<Response>();

    return next.handle().pipe(
      map((payload: unknown) => ({
        success: true,
        statusCode: response.statusCode,
        data: hasMeta(payload) ? payload.data : payload,
        ...(hasMeta(payload) ? { meta: payload.meta } : {}),
        timestamp: new Date().toISOString(),
        path: request.originalUrl,
        requestId: request.requestId,
      })),
    );
  }
}

