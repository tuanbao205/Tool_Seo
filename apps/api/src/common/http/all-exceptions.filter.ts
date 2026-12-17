import type { ArgumentsHost, ExceptionFilter } from "@nestjs/common";
import { Catch, HttpException, HttpStatus } from "@nestjs/common";
import type { Request, Response } from "express";
import type { AuthenticatedRequest } from "../auth/demo-auth.guard";

interface KnownExceptionBody {
  readonly errorCode?: string;
  readonly message?: string | readonly string[];
  readonly details?: readonly unknown[];
}

function exceptionBody(exception: HttpException): KnownExceptionBody {
  const response = exception.getResponse();
  if (typeof response === "string") return { message: response };
  return response as KnownExceptionBody;
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>() as AuthenticatedRequest;
    const response = http.getResponse<Response>();
    const isHttpException = exception instanceof HttpException;
    const statusCode = isHttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;
    const body = isHttpException ? exceptionBody(exception) : {};
    const message = Array.isArray(body.message)
      ? body.message.join("; ")
      : (body.message ?? "Đã xảy ra lỗi hệ thống");

    response.status(statusCode).json({
      success: false,
      statusCode,
      errorCode: body.errorCode ?? (isHttpException ? "REQUEST_FAILED" : "INTERNAL_ERROR"),
      message,
      ...(body.details ? { details: body.details } : {}),
      timestamp: new Date().toISOString(),
      path: request.originalUrl,
      requestId: request.requestId,
    });
  }
}

