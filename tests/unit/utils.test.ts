import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Utils } from "../../src/utils";

describe("dates", () => {
  it.each([
    ["the same day", "2027-03-10", "2027-03-10", 0],
    ["the next day", "2027-03-10", "2027-03-11", 1],
    ["an earlier day", "2027-03-10", "2027-03-08", -2],
    ["across the end of a year", "2026-12-30", "2027-01-02", 3],
    ["across the end of a leap February", "2028-02-28", "2028-03-01", 2],
    ["across the start of daylight saving time", "2027-03-27", "2027-03-30", 3],
    ["across the end of daylight saving time", "2027-10-30", "2027-11-02", 3],
  ])("counts the days to %s", (_, from, to, days) => {
    expect(Utils.daysBetweenDates(from, to)).toBe(days);
  });

  it("counts a started day as a whole one", () => {
    expect(Utils.daysBetweenDates("2027-03-10T00:00:00Z", "2027-03-11T01:00:00Z")).toBe(2);
  });

  it("writes a date as year-month-day", () => {
    expect(Utils.dateToString(new Date(2027, 0, 5))).toBe("2027-01-05");
  });

  it("uses the local day, not the UTC one", () => {
    expect(Utils.dateToString(new Date("2027-03-09T23:30:00Z"))).toBe("2027-03-10");
  });

  it.each([
    ["forward", "2027-03-10", 5, "2027-03-15"],
    ["backward", "2027-03-10", -10, "2027-02-28"],
    ["by nothing", "2027-03-10", 0, "2027-03-10"],
    ["into the next year", "2026-12-30", 3, "2027-01-02"],
    ["into the previous year", "2027-01-01", -1, "2026-12-31"],
    ["over the start of daylight saving time", "2027-03-27", 2, "2027-03-29"],
    ["over the end of daylight saving time", "2027-10-30", 2, "2027-11-01"],
  ])("moves a date %s", (_, date, shift, expected) => {
    expect(Utils.getDateShift(date, shift)).toBe(expected);
  });

  it("moves a Date without changing it", () => {
    const date = new Date(2027, 2, 10);
    expect(Utils.getDateShift(date, 1)).toBe("2027-03-11");
    expect(date).toEqual(new Date(2027, 2, 10));
  });
});

describe("HTML entities", () => {
  it.each([
    ["no entity", "Mario Rossi", "Mario Rossi"],
    ["nothing", "", ""],
    ["one entity", "Luca D&#39;Angelo", "Luca D'Angelo"],
    ["an entity at the start", "&#201;ric", "Éric"],
    ["an entity at the end", "Nicol&#242;", "Nicolò"],
    ["more entities", "Nicol&#242; D&#39;Angelo", "Nicolò D'Angelo"],
  ])("decodes a text with %s", (_, source, expected) => {
    expect(Utils.evaluateEntitiesInString(source)).toBe(expected);
  });
});

describe("sizes", () => {
  beforeEach(() => {
    document.documentElement.style.fontSize = "20px";
  });

  afterEach(() => {
    document.documentElement.removeAttribute("style");
    document.body.removeAttribute("style");
  });

  it("converts between rem and pixels with the font size of the page", () => {
    expect(Utils.remToPx(2)).toBe(40);
    expect(Utils.pxToRem(50)).toBe(2.5);
  });

  it("describes the font of an element", () => {
    const element = document.createElement("span");
    element.style.cssText = "font-weight: 500; font-size: 14px; font-family: Roboto; letter-spacing: 0.5px";
    document.body.append(element);

    expect(Utils.getCanvasFontSize(element)).toBe("500 14px Roboto");
    expect(Utils.getCanvasLetterSpacing(element)).toBe("0.5px");
    element.remove();
  });

  it("describes the font of the page when no element is given", () => {
    document.body.style.cssText = "font-weight: 700; font-size: 11px; font-family: Arial; letter-spacing: 2px";

    expect(Utils.getCanvasFontSize()).toBe("700 11px Arial");
    expect(Utils.getCanvasLetterSpacing()).toBe("2px");
  });

  it("falls back to the browser's defaults when the font is not known", () => {
    vi.spyOn(window, "getComputedStyle").mockReturnValue({ getPropertyValue: () => "" } as unknown as CSSStyleDeclaration);

    expect(Utils.getCanvasFontSize()).toBe("normal 16px Times New Roman");
    expect(Utils.getCanvasLetterSpacing()).toBe("inherit");
  });

  it("measures a text with its font and the space between letters", () => {
    const context = { font: "", measureText: vi.fn(() => ({ width: 30 })) };
    const canvas = { getContext: vi.fn(() => context) } as unknown as HTMLCanvasElement;

    expect(Utils.getTextWidth(canvas, "abcd", "500 14px Roboto", "0.5px")).toBe(32);
    expect(canvas.getContext).toHaveBeenCalledWith("2d");
    expect(context.font).toBe("500 14px Roboto");
    expect(context.measureText).toHaveBeenCalledWith("abcd");
  });

  it.each([
    ["Anna Verdi", ["Anna", "Verdi"]],
    ["  Anna   Verdi ", ["Anna", "Verdi"]],
    ["Anna", ["Anna"]],
    [" ", []],
    ["", []],
  ])("finds the words of '%s'", (text, words) => {
    expect(Utils.getWords(text)).toEqual(words);
  });

  it("measures nothing without a canvas to draw on", () => {
    const canvas = { getContext: () => null } as unknown as HTMLCanvasElement;
    expect(Utils.getTextWidth(canvas, "abcd", "500 14px Roboto", "0.5px")).toBe(0);
  });
});
