import { Suspense } from "react";
import { redirect } from "next/navigation";
import { io } from "next/cache";
import { LoginForm } from "@/components/auth/login-form";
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
    <main className="flex min-h-screen flex-1 flex-col items-center justify-center bg-background px-4 py-12">
      <Suspense
        fallback={
          <div className="surface-card w-full max-w-md p-8 text-center text-sm text-muted-foreground">
            Memuat halaman login...
          </div>
        }
      >
        <LoginGate searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
