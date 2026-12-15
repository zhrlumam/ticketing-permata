// Mencatat error server yang tidak tertangani (bug) ke audit log
// agar dapat dilihat di halaman Audit Log. Kegagalan pencatatan
// sengaja ditelan agar tidak menimbulkan error berantai.
export async function onRequestError(error, request, context) {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  try {
    const [{ prisma }, { recordAuditLog }] = await Promise.all([
      import("@/lib/prisma"),
      import("@/lib/audit"),
    ]);

    const headers = request?.headers || {};
    const headerValue = (name) => {
      const value = headers[name];
      if (Array.isArray(value)) return value[0] || null;
      return value || null;
    };
    const forwardedFor = headerValue("x-forwarded-for");
    const ipAddress = forwardedFor
      ? forwardedFor.split(",")[0]?.trim().slice(0, 100)
      : headerValue("x-real-ip")?.slice(0, 100) || null;
    const userAgent = headerValue("user-agent")?.slice(0, 500) || null;

    await recordAuditLog(prisma, {
      action: context?.routeType === "route" ? "API_ERROR" : "APP_ERROR",
      entity: context?.routePath || "App",
      entityId: request?.path ? String(request.path).slice(0, 254) : null,
      newData: {
        method: request?.method || null,
        routeType: context?.routeType || null,
        routerKind: context?.routerKind || null,
        digest:
          error && typeof error === "object" && "digest" in error
            ? String(error.digest)
            : null,
        errorName: error instanceof Error ? error.name : null,
        message: String(error instanceof Error ? error.message : error).slice(0, 500),
      },
      ipAddress,
      userAgent,
    });
  } catch {
    // Abaikan: pencatatan error tidak boleh menjadi sumber error baru.
  }
}
