import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { ExtensionTokenController } from './extension-token.controller';
import { ExtensionTokenRepository } from './extension-token.repository';
import { ExtensionTokenService } from './extension-token.service';
import { PasswordService } from './password.service';
import { RateLimitService } from './rate-limit.service';
import { SessionRepository } from './session.repository';
import { TokenService } from './token.service';
import { UserRepository } from './user.repository';

@Module({
  controllers: [AuthController, ExtensionTokenController],
  providers: [
    PasswordService,
    TokenService,
    UserRepository,
    SessionRepository,
    RateLimitService,
    AuthService,
    ExtensionTokenRepository,
    ExtensionTokenService,
  ],
  exports: [
    AuthService,
    SessionRepository,
    UserRepository,
    TokenService,
    RateLimitService,
    ExtensionTokenService,
  ],
})
export class AuthModule {}
