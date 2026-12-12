import { describe, expect, it } from "vitest";
import { gameHeadline, type GamePreview } from "./game";

const base: GamePreview = {
  id: "g1",
  group_name: "Thursday Crew",
  club: "Ultra Padel Club",
  timezone: "America/New_York",
  starts_at: "2026-12-18T00:00:00.000Z",
  duration_min: 90,
  spots: 4,
  level_min: 3.5,
  level_max: 4,
  price_cents: 3200,
  status: "open",
  booking_status: "none",
  confirmed: 3,
  names: ["Olivia", "Ana", "Luis"],
};

describe("gameHeadline", () => {
  it("summarises a game for sharing", () => {
    const h = gameHeadline(base);
    expect(h.when).toBe("Thu 7:00 PM");
    expect(h.spotsText).toBe("1 spot left");
    expect(h.extras).toBe("Level 3.5–4.0 · $32 pp");
  });
  it("says when a game is full", () => {
    expect(gameHeadline({ ...base, confirmed: 4 }).spotsText).toBe("Full, bench open");
  });
});
