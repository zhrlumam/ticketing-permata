import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-response";
import {
  listNocNetworkExamples,
  searchNocNetworkUsage,
} from "@/lib/noc-report-service";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";

export async function GET(request) {
  const { error } = await authorizeApi(PERMISSIONS.NOC_REPORT_VIEW);
  if (error) return error;

  try {
    if (request.nextUrl.searchParams.get("examples") === "1") {
      const examples = await listNocNetworkExamples();
      return NextResponse.json({ success: true, data: { examples } });
    }

    const query = request.nextUrl.searchParams.get("q") || "";
    const data = await searchNocNetworkUsage({ query });
    return NextResponse.json({ success: true, data });
  } catch (err) {
    return handleApiError(err, "Gagal mencari pemakaian IP Address / VLAN.");
  }
}
