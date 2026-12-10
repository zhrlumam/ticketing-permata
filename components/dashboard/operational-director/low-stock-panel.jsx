import Link from "next/link";
import { PackageSearch } from "lucide-react";
import { EmptyState } from "@/components/shared/states";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function LowStockPanel({ items }) {
  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <div className="min-w-0">
          <CardTitle>Stok Kritis</CardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Stok berada di atau di bawah safety stock.
          </p>
        </div>
        <Badge variant={items.length > 0 ? "destructive" : "muted"}>
          {items.length} material
        </Badge>
      </CardHeader>

      <CardContent className="p-0 sm:p-0">
        {items.length === 0 ? (
          <EmptyState
            icon={PackageSearch}
            title="Tidak ada stok kritis"
            description="Semua material berada di atas batas safety stock."
            className="py-10"
          />
        ) : (
          <>
            <ul className="divide-y divide-border">
              {items.map((item) => (
                <li
                  key={`${item.itemId}:${item.locationId}`}
                  className="flex min-w-0 flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">
                      <span className="font-stat mr-1.5 text-primary">
                        {item.itemCode || "-"}
                      </span>
                      {item.itemName}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {item.locationName} · Safety stock {item.safetyStock}{" "}
                      {item.itemUnit}
                    </p>
                  </div>

                  <Badge variant="destructive" className="shrink-0">
                    {item.quantity} {item.itemUnit}
                  </Badge>
                </li>
              ))}
            </ul>
            <div className="border-t border-border px-4 py-2.5 text-center sm:px-5">
              <Link
                href="/dashboard/inventory"
                className="text-xs font-semibold text-primary hover:underline"
              >
                Lihat Material &amp; Stok
              </Link>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
