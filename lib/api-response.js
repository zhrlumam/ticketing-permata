import { NextResponse } from "next/server";
import { ServiceError } from "@/lib/service-error";

export function handleApiError(error, fallbackMessage = "Terjadi kesalahan pada server.") {
  if (error instanceof ServiceError) {
    return NextResponse.json(
      {
        success: false,
        message: error.message,
      },
      { status: error.statusCode }
    );
  }

  console.error("API Error:", error);
  return NextResponse.json(
    {
      success: false,
      message: fallbackMessage,
    },
    { status: 500 }
  );
}

export async function parseJsonBody(request) {
  try {
    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return { data: null, error: "Payload JSON harus berupa objek." };
    }
    return { data: body, error: null };
  } catch {
    return { data: null, error: "Body request bukan JSON yang valid." };
  }
}

export function validationErrorResponse(zodError) {
  const firstIssue = zodError.issues[0]?.message || "Input tidak valid.";
  return NextResponse.json(
    {
      success: false,
      message: firstIssue,
      errors: zodError.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    },
    { status: 400 }
  );
}
