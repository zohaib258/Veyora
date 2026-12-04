import { StaffInvitationsController } from './controllers/staff-invitations.controller';
import { StaffController } from './controllers/staff.controller';
/**
 * Veyora IAM Module (Phase 3)
 * Authentication, RBAC authorization, sessions, MFA, email delivery and
 * auditing. Guards are registered globally from AppModule (APP_GUARD).
 */

import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { DatabaseModule } from '../database/database.module';
import { RedisModule } from '../redis/redis.module';
import { AuthController } from './controllers/auth.controller';
import { InitialAdminController } from './controllers/initial-admin.controller';
import { SessionsController } from './controllers/sessions.controller';
import { RequestContextService } from './context/request-context.service';
import { JwtAuthGuard, PermissionsGuard, RateLimitGuard } from './guards/auth.guards';
import { AuditService } from './services/audit.service';
import { AuthService } from './services/auth.service';
import { IamCryptoService } from './services/crypto.service';
import { InitialAdminService } from './services/initial-admin.service';
import { MailerService } from './services/email/mailer.service';
import { MfaService } from './services/mfa.service';
import { PasswordService } from './services/password.service';
import { SessionService } from './services/session.service';
import { TokenService } from './services/token.service';

@Module({
  imports: [
    DatabaseModule,
    RedisModule,
    // JwtService for access/MFA-challenge tokens (HS256). Secrets are read
    // from the environment at signing/verification time (TokenService).
    JwtModule.register({}),
  ],
  controllers: [
    AuthController,
    SessionsController,
    StaffInvitationsController,
    StaffController,
    InitialAdminController,
  ],
  providers: [
    RequestContextService,
    IamCryptoService,
    PasswordService,
    TokenService,
    SessionService,
    AuthService,
    InitialAdminService,
    MfaService,
    AuditService,
    MailerService,
    // Registered as providers (and exported) so AppModule can bind them with
    // APP_GUARD useExisting and tests can resolve the same instances.
    JwtAuthGuard,
    PermissionsGuard,
    RateLimitGuard,
  ],
  exports: [
    // Guards registered globally in AppModule (APP_GUARD) are instantiated
    // outside this module and need these providers for injection.
    TokenService,
    RequestContextService,
    AuditService,
    SessionService,
    MailerService,
    IamCryptoService,
    JwtAuthGuard,
    PermissionsGuard,
    RateLimitGuard,
  ],
})
export class IamModule {}
