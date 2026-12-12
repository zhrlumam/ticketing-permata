import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/api-response";
import {
  deleteCustomerWithAudit,
  getCustomerDetailById,
  updateCustomerWithAudit,
} from "@/lib/customer-service";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { updateCustomerSchema } from "@/lib/validations/customer";
import { uuidParamSchema } from "@/lib/validations/user";

export async function GET(_request, context) {
  const { error } = await authorizeApi(PERMISSIONS.CUSTOMERS_VIEW);
  if (error) {
    return error;
  }

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error);
  }

  try {
    const customer = await getCustomerDetailById(parsedId.data);
    if (!customer) {
      return NextResponse.json(
        { success: false, message: "Pelanggan tidak ditemukan." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: customer,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat detail pelanggan.");
  }
}

export async function PATCH(request, context) {
  const { user: actor, error } = await authorizeApi(PERMISSIONS.CUSTOMERS_MANAGE);
  if (error) {
    return error;
  }

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error);
  }

  const { data: body, error: jsonError } = await parseJsonBody(request);
  if (jsonError) {
    return NextResponse.json(
      { success: false, message: jsonError },
      { status: 400 }
    );
  }

  const parsed = updateCustomerSchema.safeParse(body);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error);
  }

  try {
    const updated = await updateCustomerWithAudit({
      actor,
      customerId: parsedId.data,
      data: parsed.data,
      meta: getRequestMeta(request),
    });

    return NextResponse.json({
      success: true,
      message: "Data pelanggan berhasil diperbarui.",
      data: updated,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memperbarui data pelanggan.");
  }
}

export async function DELETE(request, context) {
  const { user: actor, error } = await authorizeApi(PERMISSIONS.CUSTOMERS_MANAGE);
  if (error) {
    return error;
  }

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error);
  }

  try {
    const deleted = await deleteCustomerWithAudit({
      actor,
      customerId: parsedId.data,
      meta: getRequestMeta(request),
    });

    return NextResponse.json({
      success: true,
      message: `Pelanggan "${deleted.name}" berhasil dihapus.`,
      data: deleted,
    });
  } catch (err) {
    return handleApiError(err, "Gagal menghapus data pelanggan.");
  }
}
