"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function PwaInstallButton({ className }) {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [installed, setInstalled] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isAppleMobile, setIsAppleMobile] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const detectClient = window.setTimeout(() => {
      const standalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        window.navigator.standalone === true;
      setIsStandalone(standalone);

      const userAgent = navigator.userAgent || "";
      const appleMobile =
        /iPad|iPhone|iPod/.test(userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      const mobile =
        appleMobile || /Android|Mobile|IEMobile|Opera Mini/i.test(userAgent);
      setIsAppleMobile(appleMobile);
      setIsMobile(mobile);
    }, 0);

    const handleBeforeInstallPrompt = (event) => {
      event.preventDefault();
      setDeferredPrompt(event);
    };

    const handleInstalled = () => {
      setDeferredPrompt(null);
      setInstalled(true);
      setMessage("");
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleInstalled);

    return () => {
      window.clearTimeout(detectClient);
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  async function handleInstall() {
    setMessage("");

    if (deferredPrompt) {
      const promptEvent = deferredPrompt;
      setDeferredPrompt(null);

      try {
        promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice?.outcome === "accepted") {
          setInstalled(true);
          setMessage("Aplikasi PermataOps berhasil dipasang.");
        } else if (choice?.outcome === "dismissed") {
          setMessage(
            "Instalasi dibatalkan. Ketuk tombol ini lagi kapan saja untuk memasang aplikasi."
          );
        }
      } catch {
        setMessage(
          "Dialog instalasi tidak dapat dibuka. Gunakan menu browser untuk memasang aplikasi."
        );
      }
      return;
    }

    if (installed || isStandalone) return;

    if (isAppleMobile) {
      setMessage(
        "Di iPhone/iPad: ketuk tombol Bagikan (Share), lalu pilih “Tambah ke Layar Utama”."
      );
      return;
    }

    if (isMobile) {
      setMessage(
        "Buka menu browser (⋮), lalu pilih “Install aplikasi” atau “Tambah ke layar utama”."
      );
      return;
    }

    setMessage(
      "Buka halaman ini di browser mobile untuk memasang aplikasi, atau gunakan menu Install aplikasi pada browser desktop."
    );
  }

  const isInstalled = installed || isStandalone;

  return (
    <div className={cn("w-full sm:w-auto", className)}>
      <Button
        type="button"
        size="lg"
        onClick={handleInstall}
        disabled={isInstalled}
        className="w-full justify-center gap-2 px-5 sm:w-auto disabled:opacity-100"
      >
        {isInstalled ? (
          <CheckCircle2 className="size-4" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src="/logo-pwa.png"
            alt=""
            aria-hidden="true"
            className="size-6 shrink-0 rounded-md object-cover"
          />
        )}
        {isInstalled ? "Aplikasi Terpasang" : "Install Aplikasi"}
        {!isInstalled ? <Download className="size-4" /> : null}
      </Button>

      {message ? (
        <p
          role="status"
          className="mt-2 max-w-xs text-xs leading-relaxed text-muted-foreground sm:ml-auto sm:text-right"
        >
          {message}
        </p>
      ) : null}
    </div>
  );
}
