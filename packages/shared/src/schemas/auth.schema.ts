import { z } from "zod";

export const AccountStatusSchema = z.enum(["active", "pending", "disabled"]);
export type AccountStatus = z.infer<typeof AccountStatusSchema>;

export const AuthRegistrationModeSchema = z.enum([
  "pending_approval",
  "invite_code",
  "closed",
  "open",
]);
export type AuthRegistrationMode = z.infer<typeof AuthRegistrationModeSchema>;

export const AuthUserSchema = z.object({
  id: z.string().min(1),
  fullName: z.string().min(1).max(120),
  email: z.string().email(),
  status: AccountStatusSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
  lastLoginAt: z.string().nullable().default(null),
});
export type AuthUser = z.infer<typeof AuthUserSchema>;

export const RegisterRequestSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Họ tên cần ít nhất 2 ký tự")
    .max(120, "Họ tên tối đa 120 ký tự"),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Địa chỉ email không hợp lệ")
    .max(160),
  password: z
    .string()
    .min(8, "Mật khẩu cần ít nhất 8 ký tự")
    .max(128, "Mật khẩu tối đa 128 ký tự"),
  inviteCode: z.string().trim().max(120).optional(),
});
export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

export const LoginRequestSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Hãy nhập tài khoản hoặc email")
    .max(160),
  password: z.string().min(1, "Hãy nhập mật khẩu").max(128),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const AuthTokenPairSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  accessTtlSeconds: z.number().int().positive(),
  refreshTtlSeconds: z.number().int().positive(),
});
export type AuthTokenPair = z.infer<typeof AuthTokenPairSchema>;

export const InternalAuthResultSchema = z.object({
  user: AuthUserSchema,
  pendingApproval: z.boolean().default(false),
  message: z.string().optional(),
  tokens: AuthTokenPairSchema.nullable().default(null),
});
export type InternalAuthResult = z.infer<typeof InternalAuthResultSchema>;

export const AuthMeResponseSchema = z.object({
  authEnabled: z.boolean(),
  registrationMode: AuthRegistrationModeSchema.optional(),
  user: AuthUserSchema.nullable(),
});
export type AuthMeResponse = z.infer<typeof AuthMeResponseSchema>;

export const AuthPublicResponseSchema = z.object({
  user: AuthUserSchema,
  pendingApproval: z.boolean().default(false),
  message: z.string().optional(),
});
export type AuthPublicResponse = z.infer<typeof AuthPublicResponseSchema>;
