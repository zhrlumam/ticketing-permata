import { revalidatePath } from "next/cache";

/**
 * Menyegarkan halaman laporan setelah mutasi tiket atau material,
 * agar pemakaian material yang baru dicatat langsung tampil.
 */
export function revalidateReportPages() {
  revalidatePath("/dashboard/reports/material-usage");
  revalidatePath("/dashboard/reports/operational");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/tickets");
}
