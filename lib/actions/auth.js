"use server";

import { AuthError } from "next-auth";
import { signIn, signOut, InactiveAccountError } from "@/lib/auth";
import { loginSchema, getSafeCallbackUrl } from "@/lib/validations/auth";

export async function loginAction(_prevState, formData) {
  const rawEmail = formData.get("email");
  const rawPassword = formData.get("password");
  const rememberMe = formData.get("rememberMe") === "on";
  const callbackUrl = getSafeCallbackUrl(
    formData.get("callbackUrl"),
    "/dashboard"
  );

  const parsed = loginSchema.safeParse({
    email: typeof rawEmail === "string" ? rawEmail : "",
    password: typeof rawPassword === "string" ? rawPassword : "",
  });

  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message || "Input tidak valid.";
    return { error: firstIssue };
  }

  try {
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      rememberMe: rememberMe ? "true" : "false",
      redirectTo: callbackUrl,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      if (
        error instanceof InactiveAccountError ||
        error.code === "account_inactive"
      ) {
        return {
          error: "Akun Anda berstatus nonaktif. Silakan hubungi Super Admin.",
        };
      }
      if (error.type === "CredentialsSignin") {
        return { error: "Email atau password tidak sesuai." };
      }
      return { error: "Gagal melakukan autentikasi. Silakan coba lagi." };
    }
    throw error;
  }

  return { error: null };
}

export async function logoutAction() {
  await signOut({ redirectTo: "/login" });
}
