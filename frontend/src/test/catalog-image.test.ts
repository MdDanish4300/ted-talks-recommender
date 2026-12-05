import { describe, expect, it } from "vitest";
import { FALLBACK_TALK_IMAGE, toTalk } from "@/lib/api/catalog";
import type { TalkSummary } from "@/lib/api/types";

const summary: TalkSummary = {
  id: "example_talk",
  title: "Example Talk",
  speaker: "Example Speaker",
  description: "A catalog talk.",
  topics: ["Education"],
  duration: 10,
  year: 2020,
  image: "https://images.tedcdn.com/example.jpg",
  tedUrl: "https://www.ted.com/talks/example_talk",
};

describe("catalog talk image mapping", () => {
  it("passes the API thumbnail to TalkImage for an unmapped talk", () => {
    expect(toTalk(summary)).toMatchObject({
      image: summary.image,
      imageSource: "ted-oembed",
    });
  });

  it("prefers the API thumbnail over Ken Robinson's attributed Wikimedia image", () => {
    const ken = toTalk({
      ...summary,
      id: "ken_robinson_says_schools_kill_creativity",
      tedUrl: "https://www.ted.com/talks/ken_robinson_says_schools_kill_creativity",
    });
    expect(ken.image).toBe(summary.image);
    expect(ken.imageSource).toBe("ted-oembed");
    expect(ken.imageCredit).toBeUndefined();
    expect(ken.fallbackImage).toContain("wikipedia/commons");
    expect(ken.fallbackImageCredit?.licenseUrl).toContain("creativecommons.org");
  });

  it("keeps Ken Robinson's attributed Wikimedia image when the API thumbnail is missing", () => {
    const ken = toTalk({
      ...summary,
      id: "ken_robinson_says_schools_kill_creativity",
      image: null,
      tedUrl: "https://www.ted.com/talks/ken_robinson_says_schools_kill_creativity",
    });
    expect(ken.image).toContain("wikipedia/commons");
    expect(ken.imageCredit?.licenseUrl).toContain("creativecommons.org");
    expect(ken.imageSource).toBeUndefined();
  });

  it("keeps the existing missing-image fallback", () => {
    expect(toTalk({ ...summary, image: null }).image).toBe(FALLBACK_TALK_IMAGE);
  });
});
