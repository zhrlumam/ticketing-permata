const SENSITIVE_KEYS = new Set([
  "password",
  "passwordhash",
  "confirmpassword",
  "currentpassword",
  "newpassword",
  "token",
  "secret",
  "access_token",
  "refresh_token",
]);

export function sanitizeAuditData(value) {
  if (value === null || value === undefined) {
    return null;
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeAuditData(item));
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (typeof value === "object") {
    const cleaned = {};
    for (const [key, val] of Object.entries(value)) {
      if (SENSITIVE_KEYS.has(key.toLowerCase())) {
        continue;
      }
      cleaned[key] = sanitizeAuditData(val);
    }
    return cleaned;
  }

  return value;
}

export function getRequestMeta(request) {
  if (!request?.headers) {
    return { ipAddress: null, userAgent: null };
  }

  const forwardedFor = request.headers.get("x-forwarded-for");
  const realIp = request.headers.get("x-real-ip");
  const rawIp = forwardedFor
    ? forwardedFor.split(",")[0]?.trim()
    : realIp?.trim();

  const userAgent = request.headers.get("user-agent")?.slice(0, 500) || null;

  return {
    ipAddress: rawIp ? rawIp.slice(0, 100) : null,
    userAgent,
  };
}

export async function recordAuditLog(
  db,
  {
    userId = null,
    action,
    entity,
    entityId = null,
    oldData = null,
    newData = null,
    ipAddress = null,
    userAgent = null,
  }
) {
  return db.auditLog.create({
    data: {
      userId,
      action,
      entity,
      entityId,
      oldData: sanitizeAuditData(oldData),
      newData: sanitizeAuditData(newData),
      ipAddress,
      userAgent,
    },
  });
}
