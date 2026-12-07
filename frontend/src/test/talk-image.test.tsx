import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TalkImage } from "@/components/tedwise-ui";
import { FALLBACK_TALK_IMAGE } from "@/lib/api/catalog";
import { categoryIllustrations } from "@/lib/talk-images";
import type { Talk } from "@/data/talks";

const baseTalk: Talk = {
  id: "example_talk",
  title: "An Example Talk",
  speaker: "A TED Speaker",
  description: "A sample talk for image display tests.",
  topics: ["Education"],
  duration: 12,
  year: 2024,
  image: "",
  tedUrl: "https://www.ted.com/talks/example_talk",
};

describe("TalkImage", () => {
  it("uses topic artwork when the talk has no verified image", () => {
    render(<TalkImage talk={baseTalk} className="size-full object-cover" />);

    expect(screen.getByRole("img", { name: "Illustrative education artwork" })).toHaveAttribute(
      "src",
      categoryIllustrations.education,
    );
  });

  it("falls back from a talk image to category art, then branding if assets fail", () => {
    render(<TalkImage talk={{
      ...baseTalk,
      image: "https://images.example.test/talk.jpg",
      imageCredit: {
        alt: "Verified sample talk image",
        sourceUrl: "https://images.example.test/source",
        licenseUrl: "https://images.example.test/license",
      },
    }} className="size-full object-cover" />);
    const image = screen.getByRole("img", { name: "Verified sample talk image" });

    fireEvent.error(image);
    expect(image).toHaveAttribute("src", categoryIllustrations.education);
    expect(screen.getByRole("img", { name: "Illustrative education artwork" })).toBeInTheDocument();

    fireEvent.error(screen.getByRole("img", { name: "Illustrative education artwork" }));
    expect(screen.getByRole("img", { name: "TEDWise branded fallback illustration" })).toHaveAttribute(
      "src",
      FALLBACK_TALK_IMAGE,
    );

    fireEvent.error(screen.getByRole("img", { name: "TEDWise branded fallback illustration" }));
    expect(screen.getByRole("img", { name: "TEDWise branded fallback illustration" })).toHaveTextContent("TEDWise");
  });

  it("does not use an uncredited remote image as verified talk artwork", () => {
    render(<TalkImage talk={{ ...baseTalk, image: "https://images.example.test/unverified.jpg" }} className="size-full object-cover" />);

    expect(screen.getByRole("img", { name: "Illustrative education artwork" })).toHaveAttribute(
      "src",
      categoryIllustrations.education,
    );
  });

  it("renders a backend-verified TED oEmbed thumbnail and falls back to category art when it fails", () => {
    render(<TalkImage talk={{
      ...baseTalk,
      image: "https://images.tedcdn.com/example.jpg",
      imageSource: "ted-oembed",
    }} className="size-full object-cover" />);
    const image = screen.getByRole("img", { name: `Talk image for ${baseTalk.title}` });
    expect(image).toHaveAttribute("src", "https://images.tedcdn.com/example.jpg");

    fireEvent.error(image);
    expect(screen.getByRole("img", { name: "Illustrative education artwork" })).toHaveAttribute(
      "src",
      categoryIllustrations.education,
    );
  });

  it("tries Ken Robinson's attributed Wikimedia image after the TED thumbnail fails", () => {
    render(<TalkImage talk={{
      ...baseTalk,
      image: "https://images.tedcdn.com/ken.jpg",
      imageSource: "ted-oembed",
      fallbackImage: "https://images.wikimedia.org/ken.jpg",
      fallbackImageCredit: {
        alt: "Sir Ken Robinson speaking at a conference",
        sourceUrl: "https://commons.wikimedia.org/wiki/File:Ken.jpg",
        licenseUrl: "https://creativecommons.org/licenses/by-sa/2.0/",
      },
    }} className="size-full object-cover" />);
    const tedImage = screen.getByRole("img", { name: `Talk image for ${baseTalk.title}` });
    expect(tedImage).toHaveAttribute("src", "https://images.tedcdn.com/ken.jpg");

    fireEvent.error(tedImage);
    const wikimediaImage = screen.getByRole("img", {
      name: "Sir Ken Robinson speaking at a conference",
    });
    expect(wikimediaImage).toHaveAttribute("src", "https://images.wikimedia.org/ken.jpg");
    expect(screen.getByRole("link", { name: "Photo: Sebastiaan ter Burg (cropped)" })).toHaveAttribute(
      "href",
      "https://commons.wikimedia.org/wiki/File:Ken.jpg",
    );

    fireEvent.error(wikimediaImage);
    expect(screen.getByRole("img", { name: "Illustrative education artwork" })).toHaveAttribute(
      "src",
      categoryIllustrations.education,
    );
  });

  it("uses general artwork when no talk metadata is available", () => {
    render(<TalkImage talk={null} className="size-full object-cover" />);

    expect(screen.getByRole("img", { name: "Illustrative general artwork" })).toHaveAttribute(
      "src",
      categoryIllustrations.general,
    );
  });
});
