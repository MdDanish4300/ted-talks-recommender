import talkImageFallback from "@/assets/talk-image-fallback.svg";
import type { Talk } from "@/data/talks";
import type { TalkSummary } from "@/lib/api/types";

export const FALLBACK_TALK_IMAGE = talkImageFallback;

// Wikimedia Commons identifies the subject, original event, creator, and CC BY-SA 2.0 terms.
const verifiedTalkImages: Record<string, { image: string; imageCredit: NonNullable<Talk["imageCredit"]> }> = {
  ken_robinson_says_schools_kill_creativity: {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8c/Sir_Ken_Robinson_%40_The_Creative_Company_Conference.jpg/1280px-Sir_Ken_Robinson_%40_The_Creative_Company_Conference.jpg",
    imageCredit: {
      alt: "Sir Ken Robinson speaking at the Creative Company Conference in Amsterdam in 2009",
      sourceUrl: "https://commons.wikimedia.org/wiki/File:Sir_Ken_Robinson_%40_The_Creative_Company_Conference.jpg",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/2.0/",
    },
  },
};

/** Adapts the actual catalog response to the existing card interface without inventing talk fields. */
export function toTalk(summary: TalkSummary): Talk {
  const verifiedImage = verifiedTalkImages[summary.id];
  const apiImage = summary.image?.trim() || undefined;
  const image = apiImage || verifiedImage?.image || FALLBACK_TALK_IMAGE;
  return {
    ...summary,
    year: summary.year,
    // Prefer the backend-verified TED thumbnail. Keep the attributed Wikimedia
    // image as Ken Robinson's fallback when the API has no thumbnail.
    image,
    ...(apiImage ? { imageSource: "ted-oembed" as const } : {}),
    ...(apiImage && verifiedImage
      ? { fallbackImage: verifiedImage.image, fallbackImageCredit: verifiedImage.imageCredit }
      : {}),
    ...(!apiImage && verifiedImage ? { imageCredit: verifiedImage.imageCredit } : {}),
  };
}
