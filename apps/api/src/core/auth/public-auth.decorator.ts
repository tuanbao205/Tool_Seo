import { SetMetadata } from '@nestjs/common';

export const PUBLIC_AUTH_KEY = 'isPublicAuth';

/**
 * Marks internal BFF auth endpoints (register/login/refresh/logout) that still require x-api-key
 * via ApiKeyGuard, but do not require an active user Bearer JWT.
 */
export const PublicAuth = () => SetMetadata(PUBLIC_AUTH_KEY, true);
