import { describe, expect, it } from "vitest";
import { dueReminders, gameIcs, newlyConfirmed } from "./reminders";

const now = new Date("2026-12-14T12:00:00Z");
const at = (hours: number) => new Date(now.getTime() + hours * 3600 * 1000);

describe("dueReminders", () => {
  it("sends nothing a few days out", () => {
    expect(dueReminders(at(72), now, { booked: false, status: "open" })).toEqual([]);
  });
  it("asks about the court 36h out", () => {
    expect(dueReminders(at(30), now, { booked: false, status: "open" })).toEqual(["book_check"]);
    expect(dueReminders(at(30), now, { booked: true, status: "open" })).toEqual([]);
  });
  it("sends the day-before reminder within 24h", () => {
    expect(dueReminders(at(20), now, { booked: true, status: "open" })).toEqual(["day_before"]);
  });
  it("sends the 2-hour reminder, not the day-before one, close to the game", () => {
    expect(dueReminders(at(1.5), now, { booked: true, status: "open" })).toEqual(["two_hours"]);
  });
  it("sends nothing for cancelled or started games", () => {
    expect(dueReminders(at(5), now, { booked: true, status: "cancelled" })).toEqual([]);
    expect(dueReminders(at(-1), now, { booked: true, status: "open" })).toEqual([]);
  });
});

describe("newlyConfirmed", () => {
  it("finds who moved up from the bench, not the person who acted", () => {
    expect(newlyConfirmed(["a", "b", "c", "d"], ["a", "c", "d", "e"], "b")).toEqual(["e"]);
    expect(newlyConfirmed(["a"], ["a", "x"], "x")).toEqual([]);
  });
});

describe("gameIcs", () => {
  it("builds a calendar event with escaped text and a 2h alarm", () => {
    const ics = gameIcs({ id: "g1", title: "Padel, Thursday Crew", location: "Ultra Padel; Miami", startsAt: new Date("2026-12-17T00:00:00Z"), durationMin: 90, url: "https://x.test/games/g1", now });
    expect(ics).toContain("DTSTART:20261217T000000Z");
    expect(ics).toContain("DTEND:20261217T013000Z");
    expect(ics).toContain("SUMMARY:Padel\\, Thursday Crew");
    expect(ics).toContain("LOCATION:Ultra Padel\\; Miami");
    expect(ics).toContain("TRIGGER:-PT2H");
  });
});
