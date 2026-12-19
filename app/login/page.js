import { Suspense } from "react";
import { redirect } from "next/navigation";
import { io } from "next/cache";
import { LoginForm } from "@/components/auth/login-form";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { getAuthenticatedUser } from "@/lib/permissions";
import { getSafeCallbackUrl } from "@/lib/validations/auth";

export const metadata = {
  title: "Masuk",
};

async function LoginGate({ searchParams }) {
  await io();
  const user = await getAuthenticatedUser();
  if (user) {
    redirect("/dashboard");
  }

  const resolvedSearchParams = await searchParams;
  const callbackUrl = getSafeCallbackUrl(
    resolvedSearchParams?.callbackUrl,
    "/dashboard"
  );

  return <LoginForm callbackUrl={callbackUrl} />;
}

export default function LoginPage({ searchParams }) {
  return (
    <main className="relative flex min-h-screen flex-1 items-center justify-center overflow-hidden bg-background px-4 py-12">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[url('/bg-permata.webp')] bg-cover bg-center bg-no-repeat opacity-45 dark:opacity-15"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-background/55 via-background/30 to-background/70 dark:from-background/75 dark:via-background/60 dark:to-background/90"
      />

      <div className="absolute top-4 right-4 z-20 sm:top-6 sm:right-6">
        <ThemeToggle />
      </div>

      <div className="relative z-10 flex w-full flex-col items-center">
        <Suspense
          fallback={
            <div className="surface-card w-full max-w-md p-8 text-center text-sm text-muted-foreground">
              Memuat halaman login...
            </div>
          }
        >
          <LoginGate searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
