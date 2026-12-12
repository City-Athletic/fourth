import { ImageResponse } from "next/og";
import { gameHeadline, type GamePreview } from "@/lib/game";
import { createClient } from "@/lib/supabase/server";

export const alt = "Padel game on Fourth";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// The WhatsApp link preview: day, time, club and open spots.
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.rpc("game_preview", { p_game: id });
  const g = data as GamePreview | null;
  const h = g ? gameHeadline(g) : null;
  const seats = g ? Array.from({ length: g.spots }, (_, i) => i < g.confirmed) : [];

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#1E4D3B", color: "#F6F3EC", padding: 72, fontFamily: "serif" }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 30, opacity: 0.85 }}>
          <span>{g?.group_name ?? "Fourth"}</span>
          <span>Fourth</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 92, lineHeight: 1.05 }}>{h ? h.when : "Padel game"}</div>
          <div style={{ fontSize: 40, marginTop: 12, opacity: 0.9 }}>{h?.where ?? ""}</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", gap: 18 }}>
            {seats.map((filled, i) => (
              <div key={i} style={{ width: 56, height: 56, borderRadius: 28, background: filled ? "#F6F3EC" : "transparent", border: "4px solid #F6F3EC" }} />
            ))}
          </div>
          <div style={{ fontSize: 40 }}>{h?.spotsText ?? ""}</div>
        </div>
      </div>
    ),
    size,
  );
}
