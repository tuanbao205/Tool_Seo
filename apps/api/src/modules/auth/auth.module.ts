import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PasswordService } from './password.service';
import { RateLimitService } from './rate-limit.service';
import { SessionRepository } from './session.repository';
import { TokenService } from './token.service';
import { UserRepository } from './user.repository';

@Module({
  controllers: [AuthController],
  providers: [
    PasswordService,
    TokenService,
    UserRepository,
    SessionRepository,
    RateLimitService,
    AuthService,
  ],
  exports: [AuthService, SessionRepository, UserRepository, TokenService],
})
export class AuthModule {}
