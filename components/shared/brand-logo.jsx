import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Logo resmi perusahaan untuk slot identitas UI (navbar, login, sidebar).
 */
export function BrandLogo({ size = 36, className }) {
  return (
    <Image
      src="/permatadata.png"
      alt="Logo Permata Data"
      width={size}
      height={size}
      loading="eager"
      className={cn("shrink-0 object-contain", className)}
    />
  );
}
