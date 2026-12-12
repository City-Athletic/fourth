import { describe, expect, it } from "vitest";
import { formatLevel, formatPrice, zonedTimeToUtc } from "./time";

describe("zonedTimeToUtc", () => {
  it("converts Miami winter time (UTC-5)", () => {
    expect(zonedTimeToUtc("2026-12-17", "19:00").toISOString()).toBe("2026-12-18T00:00:00.000Z");
  });
  it("converts Miami summer time (UTC-4)", () => {
    expect(zonedTimeToUtc("2026-07-02", "07:30").toISOString()).toBe("2026-07-02T11:30:00.000Z");
  });
  it("handles the DST switch day", () => {
    expect(zonedTimeToUtc("2027-03-14", "12:00").toISOString()).toBe("2027-03-14T16:00:00.000Z");
  });
});

describe("formatting", () => {
  it("formats prices", () => {
    expect(formatPrice(3200)).toBe("$32");
    expect(formatPrice(3250)).toBe("$32.50");
    expect(formatPrice(null)).toBeNull();
  });
  it("formats level ranges", () => {
    expect(formatLevel(3.5, 4)).toBe("3.5–4.0");
    expect(formatLevel(null, null)).toBeNull();
  });
});
