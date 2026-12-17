import { randomUUID } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import type { AuthenticatedRequest } from "../auth/demo-auth.guard";

export function requestIdMiddleware(
  request: Request,
  response: Response,
  next: NextFunction,
): void {
  const requestId = request.header("x-request-id") ?? randomUUID();
  (request as AuthenticatedRequest).requestId = requestId;
  response.setHeader("x-request-id", requestId);
  next();
}

