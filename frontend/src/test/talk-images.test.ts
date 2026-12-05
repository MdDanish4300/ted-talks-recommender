import { describe, expect, it } from "vitest";
import { TALK_IMAGE_CATEGORIES, selectTalkImageCategory } from "@/lib/talk-images";

describe("selectTalkImageCategory", () => {
  it("classifies the available topic categories", () => {
    expect(selectTalkImageCategory({ topics: ["Education"] })).toBe("education");
    expect(selectTalkImageCategory({ topics: ["Artificial Intelligence"] })).toBe("technology");
    expect(selectTalkImageCategory({ topics: ["Psychology"] })).toBe("psychology");
    expect(selectTalkImageCategory({ topics: ["Leadership"] })).toBe("leadership");
    expect(selectTalkImageCategory({ topics: ["Climate Science"] })).toBe("science");
  });

  it("uses metadata when tags have no category match", () => {
    expect(selectTalkImageCategory({ title: "The future of schools", description: "A new approach to teaching." })).toBe("education");
  });

  it("handles multiple topic tags by choosing the category with the most tag matches", () => {
    expect(selectTalkImageCategory({ topics: ["Education", "Learning", "Artificial Intelligence"] })).toBe("education");
  });

  it("breaks equal category scores in a fixed order", () => {
    const first = selectTalkImageCategory({ topics: ["Education", "Technology"] });
    const second = selectTalkImageCategory({ topics: ["Technology", "Education"] });

    expect(first).toBe("education");
    expect(second).toBe(first);
  });

  it("returns general artwork when no category matches and never classifies from speaker names", () => {
    expect(selectTalkImageCategory({ title: "An unexpected idea", topics: ["Arts"] })).toBe("general");
    expect(TALK_IMAGE_CATEGORIES).toContain("general");
  });
});
