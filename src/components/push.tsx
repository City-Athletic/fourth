"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui";

type State = "loading" | "unsupported" | "ios-install" | "off" | "on" | "denied";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function isIos() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent);
}

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** "Turn on reminders" for this device (web push). */
export function PushToggle({ compact = false }: { compact?: boolean }) {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        setState(isIos() && !isStandalone() ? "ios-install" : "unsupported");
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = await reg.pushManager.getSubscription();
      setState(Notification.permission === "denied" ? "denied" : sub ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, []);

  async function turnOn() {
    setBusy(true);
    setError(undefined);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        return;
      }
      const { publicKey } = (await (await fetch("/api/push")).json()) as { publicKey?: string };
      if (!publicKey) throw new Error("Reminders aren't available yet.");
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) });
      const res = await fetch("/api/push", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(sub) });
      if (!res.ok) throw new Error("Couldn't save this device. Try again.");
      setState("on");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      await fetch("/api/push", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
      await sub.unsubscribe();
    }
    setState("off");
    setBusy(false);
  }

  if (state === "loading" || state === "unsupported") return null;
  if (state === "ios-install")
    return (
      <p className="text-[15px] text-muted">
        For reminders on iPhone: tap Share, then <strong className="text-ink">Add to Home Screen</strong>, and open Fourth from there.
      </p>
    );
  if (state === "denied")
    return <p className="text-[15px] text-muted">Notifications are blocked for this site. Allow them in your browser settings to get reminders.</p>;
  if (state === "on")
    return compact ? (
      <p className="text-[15px] text-muted">Reminders are on for this device.</p>
    ) : (
      <div className="flex items-center justify-between gap-3">
        <p className="text-[15px] text-muted">Reminders are on for this device.</p>
        <Button variant="secondary" disabled={busy} onClick={turnOff}>
          Turn off
        </Button>
      </div>
    );
  return (
    <div className="space-y-2">
      <Button variant="secondary" className="w-full" disabled={busy} onClick={turnOn}>
        {busy ? "One moment…" : "Remind me the day before"}
      </Button>
      {error && <p className="text-[15px] text-signal">{error}</p>}
    </div>
  );
}
