import { describe, expect, it } from "vitest";
import { isTheme } from "../../theme/theme";

describe("theme helpers", () => {
  it("aceita apenas light e dark", () => {
    expect(isTheme("light")).toBe(true);
    expect(isTheme("dark")).toBe(true);
    expect(isTheme(null)).toBe(false);
    expect(isTheme("system")).toBe(false);
  });
});
