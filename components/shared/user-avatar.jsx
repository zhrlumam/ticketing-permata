import { cn } from "@/lib/utils";

/**
 * Foto profil pengguna. Bila pengguna belum memiliki foto profil,
 * logo resmi Permata Data dipakai sebagai foto bawaan.
 */
export function UserAvatar({ name, avatarUrl, className }) {
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white ring-1 ring-border",
        className
      )}
      aria-label={name ? `Foto profil ${name}` : "Foto profil"}
    >
      {avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={avatarUrl}
          alt={name ? `Foto profil ${name}` : "Foto profil"}
          className="h-full w-full object-cover"
        />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src="/permatadata.png"
          alt="Logo Permata Data"
          className="h-full w-full object-contain p-[16%]"
        />
      )}
    </div>
  );
}
