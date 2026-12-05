import { NextResponse } from "next/server";
import { z } from "zod";
import {
  handleApiError,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/rbac-constants";

const markReadSchema = z.object({
  id: z.string().uuid().optional(),
  markAll: z.boolean().optional(),
});

export async function GET() {
  const { user, error } = await authorizeApi(PERMISSIONS.NOTIFICATIONS_VIEW);
  if (error) {
    return error;
  }

  try {
    const [items, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
        take: 10,
        select: {
          id: true,
          ticketId: true,
          title: true,
          message: true,
          isRead: true,
          readAt: true,
          createdAt: true,
        },
      }),
      prisma.notification.count({
        where: { userId: user.id, isRead: false },
      }),
    ]);

    return NextResponse.json({
      success: true,
      data: items.map((n) => ({
        ...n,
        readAt: n.readAt ? n.readAt.toISOString() : null,
        createdAt: n.createdAt.toISOString(),
      })),
      unreadCount,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat notifikasi.");
  }
}

export async function PATCH(request) {
  const { user, error } = await authorizeApi(PERMISSIONS.NOTIFICATIONS_VIEW);
  if (error) {
    return error;
  }

  const { data: body, error: jsonError } = await parseJsonBody(request);
  if (jsonError) {
    return NextResponse.json(
      { success: false, message: jsonError },
      { status: 400 }
    );
  }

  const parsed = markReadSchema.safeParse(body);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error);
  }

  const now = new Date();

  try {
    if (parsed.data.markAll) {
      await prisma.notification.updateMany({
        where: { userId: user.id, isRead: false },
        data: { isRead: true, readAt: now },
      });
    } else if (parsed.data.id) {
      const updated = await prisma.notification.updateMany({
        where: { id: parsed.data.id, userId: user.id },
        data: { isRead: true, readAt: now },
      });
      if (updated.count === 0) {
        return NextResponse.json(
          { success: false, message: "Notifikasi tidak ditemukan." },
          { status: 404 }
        );
      }
    } else {
      return NextResponse.json(
        { success: false, message: "Parameter id atau markAll wajib diisi." },
        { status: 400 }
      );
    }

    const unreadCount = await prisma.notification.count({
      where: { userId: user.id, isRead: false },
    });

    return NextResponse.json({
      success: true,
      unreadCount,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memperbarui status notifikasi.");
  }
}
