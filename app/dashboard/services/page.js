import { redirect } from "next/navigation";

export default function DeprecatedServicesPage() {
  redirect("/dashboard/customers");
}
