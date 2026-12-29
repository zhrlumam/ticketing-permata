"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, Loader2, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function toUint8Array(value) {
  if (!value) return null;
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView(value)) {
    return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  }
  return null;
}

function sameApplicationServerKey(subscription, publicKey) {
  const current = toUint8Array(subscription?.options?.applicationServerKey);
  if (!current) return false;
  const expected = urlBase64ToUint8Array(publicKey);
  if (current.length !== expected.length) return false;
  for (let i = 0; i < current.length; i += 1) {
    if (current[i] !== expected[i]) return false;
  }
  return true;
}

function waitForServiceWorkerReady(timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error("Service worker belum siap. Muat ulang halaman lalu coba lagi."));
    }, timeoutMs);
    navigator.serviceWorker.ready.then(
      (registration) => {
        clearTimeout(timer);
        resolve(registration);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

async function getActiveServiceWorkerRegistration() {
  const existing = await navigator.serviceWorker.getRegistration();
  if (existing?.active) return existing;
  return waitForServiceWorkerReady();
}

function detectDeviceName() {
  if (typeof navigator === "undefined") return "Perangkat";
  const ua = navigator.userAgent || "";
  if (/iPhone/i.test(ua)) return "iPhone";
  if (/iPad/i.test(ua)) return "iPad";
  if (/Android/i.test(ua)) return "Android";
  if (/Windows/i.test(ua)) return "Windows";
  if (/Macintosh|Mac OS/i.test(ua)) return "Mac";
  if (/Linux/i.test(ua)) return "Linux";
  return "Browser";
}

export function PushNotificationCard() {
  const toast = useToast();
  const [supported, setSupported] = useState(true);
  const [permission, setPermission] = useState("default");
  const [configured, setConfigured] = useState(true);
  const [subscribed, setSubscribed] = useState(false);
  const [deviceCount, setDeviceCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;

    async function init() {
      const isSupported =
        typeof window !== "undefined" &&
        "Notification" in window &&
        "serviceWorker" in navigator &&
        "PushManager" in window;

      if (!active) return;
      setSupported(isSupported);

      if (!isSupported) {
        setLoading(false);
        return;
      }

      setPermission(Notification.permission);

      try {
        let registration = null;
        try {
          registration = await getActiveServiceWorkerRegistration();
        } catch {
          registration = null;
        }
        let currentSub = null;
        if (registration?.pushManager?.getSubscription) {
          currentSub = await registration.pushManager
            .getSubscription()
            .catch(() => null);
        }
        const endpointQuery = currentSub?.endpoint
          ? `?endpoint=${encodeURIComponent(currentSub.endpoint)}`
          : "";
        const statusRes = await fetch(`/api/push/status${endpointQuery}`, {
          cache: "no-store",
        });
        const statusJson = statusRes.ok ? await statusRes.json() : null;

        let keyMatchesCurrent = true;
        if (currentSub && statusJson?.success && statusJson.data?.configured) {
          try {
            const keyRes = await fetch("/api/push/public-key", {
              cache: "no-store",
            });
            const keyJson = await keyRes.json().catch(() => null);
            const publicKey = keyJson?.data?.publicKey;
            keyMatchesCurrent = Boolean(
              keyRes.ok &&
                keyJson?.success &&
                publicKey &&
                sameApplicationServerKey(currentSub, publicKey)
            );
          } catch {
            keyMatchesCurrent = false;
          }
        }
        if (!active) return;

        if (statusJson?.success) {
          setConfigured(Boolean(statusJson.data?.configured));
          setDeviceCount(Number(statusJson.data?.subscriptionCount || 0));
          // Status aktif hanya bila server benar-benar menyimpan endpoint perangkat ini
          // dan kunci VAPID perangkat masih sama dengan kunci server saat ini.
          setSubscribed(
            Boolean(
              currentSub &&
                statusJson.data?.configured &&
                statusJson.data?.currentDeviceRegistered &&
                keyMatchesCurrent
            )
          );
        } else {
          setSubscribed(false);
        }
      } catch {
        if (active) setSubscribed(false);
      } finally {
        if (active) setLoading(false);
      }
    }

    init();
    return () => {
      active = false;
    };
  }, []);

  async function handleEnable() {
    if (!supported || submitting) return;
    setSubmitting(true);

    try {
      const keyRes = await fetch("/api/push/public-key", { cache: "no-store" });
      const keyJson = await keyRes.json();
      if (!keyRes.ok || !keyJson.success || !keyJson.data?.publicKey) {
        setConfigured(false);
        toast.error(
          "Notifikasi push belum dikonfigurasi di server (VAPID key belum diatur)."
        );
        return;
      }

      const result = await Notification.requestPermission();
      setPermission(result);
      if (result !== "granted") {
        toast.error("Izin notifikasi belum diberikan pada browser ini.");
        return;
      }

      const registration = await getActiveServiceWorkerRegistration();
      const existing = await registration.pushManager.getSubscription();
      const keyMatchesExisting =
        existing &&
        sameApplicationServerKey(existing, keyJson.data.publicKey);
      if (existing && !keyMatchesExisting) {
        // Kunci VAPID berubah: subscription lama tidak akan bisa menerima push.
        await existing.unsubscribe().catch(() => {});
      }
      const activeExisting = keyMatchesExisting ? existing : null;
      const subscription =
        activeExisting ||
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(keyJson.data.publicKey),
        }));

      const subJson = subscription.toJSON();
      let saveRes;
      let saveJson;
      try {
        saveRes = await fetch("/api/push/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            endpoint: subJson.endpoint,
            keys: subJson.keys,
            deviceName: detectDeviceName(),
          }),
        });
        saveJson = await saveRes.json().catch(() => null);
        if (!saveRes.ok || !saveJson?.success) {
          throw new Error(
            saveJson?.message || "Gagal menyimpan pendaftaran notifikasi."
          );
        }
      } catch (saveError) {
        if (!activeExisting) {
          await subscription.unsubscribe().catch(() => {});
        }
        setSubscribed(false);
        throw saveError;
      }

      setSubscribed(true);
      setDeviceCount((prev) =>
        activeExisting ? Math.max(prev, 1) : prev + 1
      );
      toast.success(
        saveJson.message || "Notifikasi push berhasil diaktifkan."
      );
    } catch (err) {
      toast.error(err.message || "Gagal mengaktifkan notifikasi push.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDisable() {
    if (!supported || submitting) return;
    setSubmitting(true);

    try {
      const registration = await getActiveServiceWorkerRegistration();
      const existing = await registration.pushManager.getSubscription();

      if (existing) {
        const res = await fetch("/api/push/unsubscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: existing.endpoint }),
        });
        const payload = await res.json().catch(() => null);
        if (!res.ok || !payload?.success) {
          throw new Error(
            payload?.message || "Gagal menonaktifkan notifikasi di server."
          );
        }
        await existing.unsubscribe();
      }

      setSubscribed(false);
      setDeviceCount((prev) => Math.max(0, prev - (existing ? 1 : 0)));
      toast.success("Notifikasi push dinonaktifkan pada perangkat ini.");
    } catch (err) {
      toast.error(err.message || "Gagal menonaktifkan notifikasi push.");
    } finally {
      setSubmitting(false);
    }
  }

  const permissionLabel = !supported
    ? "Tidak Didukung"
    : permission === "granted"
      ? "Diizinkan"
      : permission === "denied"
        ? "Ditolak"
        : "Belum Diatur";

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <Bell className="size-4 text-primary" />
            Notifikasi Push (PWA)
          </CardTitle>
          <CardDescription>
            Terima pemberitahuan tiket langsung di layar perangkat meski aplikasi
            sedang ditutup.
          </CardDescription>
        </div>
        <Badge
          variant={
            subscribed && permission === "granted" ? "success" : "outline"
          }
          className="shrink-0"
        >
          {subscribed && permission === "granted" ? "Aktif" : "Nonaktif"}
        </Badge>
      </CardHeader>

      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/25 px-3.5 py-2.5 text-xs">
          <span className="text-muted-foreground">Status izin browser</span>
          <span className="font-semibold text-foreground">{permissionLabel}</span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/25 px-3.5 py-2.5 text-xs">
          <span className="text-muted-foreground">Perangkat terdaftar</span>
          <span className="font-semibold text-foreground">
            {deviceCount} perangkat
          </span>
        </div>

        {!supported ? (
          <div className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning-soft px-3.5 py-2.5 text-xs text-warning">
            <ShieldAlert className="mt-0.5 size-4 shrink-0" />
            <span>
              Browser ini belum mendukung Web Push Notification. Gunakan Chrome,
              Edge, atau Safari (iOS 16.4+ yang sudah dipasang ke Home Screen).
            </span>
          </div>
        ) : !configured ? (
          <div className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning-soft px-3.5 py-2.5 text-xs text-warning">
            <ShieldAlert className="mt-0.5 size-4 shrink-0" />
            <span>
              Server belum memiliki konfigurasi VAPID key (`VAPID_PUBLIC_KEY` dan
              `VAPID_PRIVATE_KEY`).
            </span>
          </div>
        ) : permission === "denied" ? (
          <div className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs text-danger">
            <ShieldAlert className="mt-0.5 size-4 shrink-0" />
            <span>
              Izin notifikasi ditolak oleh browser. Aktifkan kembali melalui
              pengaturan situs di browser Anda.
            </span>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {subscribed && permission === "granted" ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDisable}
              disabled={loading || submitting || !supported}
            >
              {submitting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <BellOff className="size-4" />
              )}
              Nonaktifkan Notifikasi
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              onClick={handleEnable}
              disabled={loading || submitting || !supported || !configured}
            >
              {submitting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Bell className="size-4" />
              )}
              Aktifkan Notifikasi
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
