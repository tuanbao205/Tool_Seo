import type { CanActivate, ExecutionContext } from "@nestjs/common";
import { Injectable, UnauthorizedException } from "@nestjs/common";
import type { Request } from "express";
import { env } from "../../config/env";
import { DEMO_USER, type AuthenticatedUser } from "./authenticated-user";

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
  requestId?: string;
}

@Injectable()
export class DemoAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    if (!env.demoMode) {
      throw new UnauthorizedException({
        errorCode: "AUTH_PROVIDER_NOT_CONFIGURED",
        message: "Identity provider chưa được cấu hình cho môi trường này",
      });
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    request.user = DEMO_USER;
    return true;
  }
}

