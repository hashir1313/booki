import { describe, expect, test } from "bun:test";
import {
  normalizePhone,
  isValidPhone,
  formatCurrency,
  formatMinutesOfDay,
  calculatePrice,
  generateBookingCode,
} from "../format";

describe("format utilities", () => {
  test("normalizePhone strips formatting characters to digits", () => {
    expect(normalizePhone("+92 300-123 4567")).toBe("923001234567");
    expect(normalizePhone("0300-1234567")).toBe("03001234567");
    expect(normalizePhone(" (0321) 555.0199 ")).toBe("03215550199");
  });

  test("isValidPhone validates normalized digit length between 7 and 15", () => {
    expect(isValidPhone("03001234567")).toBe(true);
    expect(isValidPhone("+92 300 1234567")).toBe(true);
    expect(isValidPhone("123456")).toBe(false);
    expect(isValidPhone("1234567890123456")).toBe(false);
    expect(isValidPhone("abc-def")).toBe(false);
  });

  test("formatCurrency handles text currencies and symbol currencies", () => {
    expect(formatCurrency(1200, "Rs.")).toBe("Rs. 1,200");
    expect(formatCurrency(800, "PKR")).toBe("PKR 800");
    expect(formatCurrency(25, "$")).toBe("$25");
    expect(formatCurrency(0, "Rs.")).toBe("Rs. 0");
  });

  test("formatMinutesOfDay handles normal hours and post-midnight minutes", () => {
    expect(formatMinutesOfDay(0)).toBe("12:00 AM");
    expect(formatMinutesOfDay(720)).toBe("12:00 PM");
    expect(formatMinutesOfDay(1140)).toBe("7:00 PM");
    expect(formatMinutesOfDay(1440)).toBe("12:00 AM");
    expect(formatMinutesOfDay(1560)).toBe("2:00 AM");
    expect(formatMinutesOfDay(1530)).toBe("1:30 AM");
  });

  test("calculatePrice computes whole-unit price from hourly rate and minutes", () => {
    expect(calculatePrice(800, 60)).toBe(800);
    expect(calculatePrice(1000, 120)).toBe(2000);
    expect(calculatePrice(1200, 90)).toBe(1800);
    expect(calculatePrice(800, 30)).toBe(400);
  });

  test("generateBookingCode matches BK-XXXX format", () => {
    const code = generateBookingCode();
    expect(code).toMatch(/^BK-\d{4}$/);
  });
});
