import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { encode as encodeJwt } from "next-auth/jwt";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { getRequestMeta, recordAuditLog } from "@/lib/audit";
import {
  markUserLogin,
  markUserOffline,
} from "@/lib/online-presence-service";
import {
  authConfig,
  SESSION_MAX_AGE_SECONDS,
  REMEMBER_ME_SESSION_MAX_AGE_SECONDS,
} from "@/lib/auth-config";
import { loginSchema } from "@/lib/validations/auth";

export class InactiveAccountError extends CredentialsSignin {
  code = "account_inactive";
}

const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const LOGIN_SUSPICIOUS_EVERY = 5;

function normalizeEmailAttempt(value) {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase().slice(0, 254);
  return email || null;
}

// Pencatatan login tidak boleh menggagalkan login yang valid:
// kegagalan menulis audit hanya dicatat ke console server.
async function recordLoginAudit({ action, userId, email, reason, request }) {
  try {
    const meta = getRequestMeta(request);
    await recordAuditLog(prisma, {
      userId: userId || null,
      action,
      entity: "AuthLogin",
      entityId: email,
      newData: { email, reason: reason || null },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
  } catch (error) {
    console.error("Gagal mencatat audit login:", error);
  }
}

async function recordSuspiciousLoginIfNeeded({ email, request }) {
  if (!email) return;
  try {
    const since = new Date(Date.now() - LOGIN_WINDOW_MS);
    const failures = await prisma.auditLog.count({
      where: {
        action: "LOGIN_FAILED",
        entity: "AuthLogin",
        entityId: email,
        createdAt: { gte: since },
      },
    });
    if (failures === 0 || failures % LOGIN_SUSPICIOUS_EVERY !== 0) return;
    const meta = getRequestMeta(request);
    await recordAuditLog(prisma, {
      userId: null,
      action: "LOGIN_SUSPICIOUS_ATTEMPT",
      entity: "AuthLogin",
      entityId: email,
      newData: {
        email,
        failuresInWindow: failures,
        windowMinutes: LOGIN_WINDOW_MS / 60000,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
  } catch (error) {
    console.error("Gagal memeriksa pola login mencurigakan:", error);
  }
}

async function recordFailedLogin({ userId, email, reason, request }) {
  await recordLoginAudit({ action: "LOGIN_FAILED", userId, email, reason, request });
  await recordSuspiciousLoginIfNeeded({ email, request });
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  events: {
    async signOut({ token }) {
      try {
        if (token?.id) {
          await markUserOffline({ userId: token.id }).catch((err) => {
            console.error("Gagal memperbarui status offline saat logout:", err);
          });
          await recordAuditLog(prisma, {
            userId: token.id,
            action: "LOGOUT_SUCCEEDED",
            entity: "AuthLogin",
            entityId: token.email || null,
            newData: { email: token.email || null },
          });
        }
      } catch (error) {
        console.error("Gagal mencatat audit logout:", error);
      }
    },
  },
  jwt: {
    // Umur token mengikuti pilihan Remember Me pada saat login.
    async encode({ token, secret, salt }) {
      const maxAge = token?.rememberMe
        ? REMEMBER_ME_SESSION_MAX_AGE_SECONDS
        : SESSION_MAX_AGE_SECONDS;
      return encodeJwt({ token: token ?? {}, secret, maxAge, salt });
    },
  },
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, request) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) {
          await recordFailedLogin({
            userId: null,
            email: normalizeEmailAttempt(credentials?.email),
            reason: "format_tidak_valid",
            request,
          });
          return null;
        }

        const { email, password, rememberMe } = parsed.data;

        const user = await prisma.user.findUnique({
          where: { email },
          select: {
            id: true,
            name: true,
            email: true,
            password: true,
            isActive: true,
            roleId: true,
            role: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        });

        if (!user) {
          await recordFailedLogin({
            userId: null,
            email,
            reason: "pengguna_tidak_ditemukan",
            request,
          });
          return null;
        }

        const isPasswordValid = await bcrypt.compare(password, user.password);
        if (!isPasswordValid) {
          await recordFailedLogin({
            userId: user.id,
            email,
            reason: "password_salah",
            request,
          });
          return null;
        }

        if (!user.isActive) {
          await recordFailedLogin({
            userId: user.id,
            email,
            reason: "akun_nonaktif",
            request,
          });
          throw new InactiveAccountError();
        }

        await markUserLogin({ userId: user.id }).catch((err) => {
          console.error("Gagal memperbarui status login pengguna:", err);
        });

        await recordLoginAudit({
          action: "LOGIN_SUCCEEDED",
          userId: user.id,
          email,
          reason: null,
          request,
        });

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          roleId: user.roleId,
          roleName: user.role.name,
          rememberMe: rememberMe ?? false,
        };
      },
    }),
  ],
});
