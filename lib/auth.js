import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { encode as encodeJwt } from "next-auth/jwt";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import {
  authConfig,
  SESSION_MAX_AGE_SECONDS,
  REMEMBER_ME_SESSION_MAX_AGE_SECONDS,
} from "@/lib/auth-config";
import { loginSchema } from "@/lib/validations/auth";

export class InactiveAccountError extends CredentialsSignin {
  code = "account_inactive";
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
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
      async authorize(credentials) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) {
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
          return null;
        }

        const isPasswordValid = await bcrypt.compare(password, user.password);
        if (!isPasswordValid) {
          return null;
        }

        if (!user.isActive) {
          throw new InactiveAccountError();
        }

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
