"use client";

import { useState } from "react";
import { Button } from "@/components/ui";

/** Shares a link: native share sheet on phones, WhatsApp, or copy. */
export function ShareLink({ path, text, label = "Share in WhatsApp" }: { path: string; text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const url = () => `${window.location.origin}${path}`;

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        type="button"
        onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(`${text}\n${url()}`)}`, "_blank", "noopener")}
      >
        {label}
      </Button>
      <Button
        type="button"
        variant="secondary"
        onClick={async () => {
          if (navigator.share) {
            try {
              await navigator.share({ text, url: url() });
              return;
            } catch {
              /* user cancelled: fall through to copy */
            }
          }
          await navigator.clipboard.writeText(url());
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
      >
        {copied ? "Link copied" : "Copy link"}
      </Button>
    </div>
  );
}
