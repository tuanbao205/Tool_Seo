import { describe, expect, it } from "vitest";
import { parseRankMathScore } from "./wp-sites";

describe("parseRankMathScore", () => {
  it("parses valid numeric and string scores between 1 and 100", () => {
    expect(parseRankMathScore({ rank_math_seo_score: 86 })).toBe(86);
    expect(parseRankMathScore({ rank_math_seo_score: "74" })).toBe(74);
    expect(parseRankMathScore({ rank_math_seo_score: 91.6 })).toBe(92);
  });

  it("returns null when unset, zero, or out of range", () => {
    expect(parseRankMathScore(undefined)).toBeNull();
    expect(parseRankMathScore({})).toBeNull();
    expect(parseRankMathScore({ rank_math_seo_score: 0 })).toBeNull();
    expect(parseRankMathScore({ rank_math_seo_score: "" })).toBeNull();
    expect(parseRankMathScore({ rank_math_seo_score: "150" })).toBeNull();
    expect(parseRankMathScore({ rank_math_seo_score: "abc" })).toBeNull();
  });
});
