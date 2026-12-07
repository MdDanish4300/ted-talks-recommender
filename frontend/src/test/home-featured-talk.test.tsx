import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/client";
import type { TalkListParams, TalkListResponse, TalkSummary } from "@/lib/api/types";
import { routeTree } from "@/routeTree.gen";

const { getTalksMock, getCatalogFacetsMock } = vi.hoisted(() => ({
  getTalksMock: vi.fn(),
  getCatalogFacetsMock: vi.fn(),
}));

vi.mock("@/lib/api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/client")>()),
  getTalks: getTalksMock,
  getCatalogFacets: getCatalogFacetsMock,
}));

const featuredTalk: TalkSummary = {
  id: "featured_education_talk",
  title: "A Talk From the Live Catalog",
  speaker: "Catalog Speaker",
  description: "A real catalog record shown in the homepage feature.",
  topics: ["Education"],
  duration: 14,
  year: 2022,
  image: null,
  tedUrl: "https://www.ted.com/talks/featured_education_talk",
};

function listResponse(items: TalkSummary[]): TalkListResponse {
  return { items, total: items.length, page: 1, page_size: 1, total_pages: items.length ? 1 : 0 };
}

async function renderHomepage() {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/"] }),
    context: { queryClient: new QueryClient({ defaultOptions: { queries: { retry: false } } }) },
  });
  await router.load();
  return render(<RouterProvider router={router} />);
}

describe("homepage featured talk", () => {
  beforeEach(() => {
    getTalksMock
      .mockReset()
      .mockImplementation((params: TalkListParams) =>
        Promise.resolve(listResponse(params.page_size === 1 ? [featuredTalk] : [featuredTalk])),
      );
    getCatalogFacetsMock
      .mockReset()
      .mockResolvedValue({ topics: ["Education"], speakers: [featuredTalk.speaker] });
    window.localStorage.clear();
  });

  it("renders the live talk details and its category image fallback", async () => {
    await renderHomepage();

    expect(
      await screen.findByRole("heading", { level: 2, name: featuredTalk.title }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        `${featuredTalk.speaker} · ${featuredTalk.duration.toFixed(1)} min`,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View talk" })).toHaveAttribute(
      "href",
      `/talks/${featuredTalk.id}`,
    );
    const featuredCard = screen
      .getByRole("heading", {
        level: 2,
        name: featuredTalk.title,
      })
      .closest("article");
    const featuredImage = featuredCard?.querySelector("img");
    expect(featuredImage).toHaveAttribute("alt", "Illustrative education artwork");
    expect(featuredImage?.getAttribute("src")).toMatch(/^data:image\/svg\+xml|talk-education\.svg/);
    expect(getTalksMock).toHaveBeenCalledWith({ page: 1, page_size: 1 }, expect.any(AbortSignal));
  });

  it("keeps the featured card in the hero while its catalog request is pending", async () => {
    getTalksMock.mockImplementation((params: TalkListParams) =>
      params.page_size === 1 ? new Promise(() => {}) : Promise.resolve(listResponse([])),
    );
    const { container } = await renderHomepage();

    expect(screen.getByText("Featured talk")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Discover ideas worth spreading." })).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Loading a TED Talk…" }),
    ).toBeInTheDocument();
    const heroGrid = screen.getByRole("heading", { level: 1 }).parentElement?.parentElement;
    expect(heroGrid).toHaveClass("lg:grid-cols-[minmax(0,.92fr)_minmax(0,1.08fr)]");
    expect(container.querySelector("section article")).toBeInTheDocument();
  });

  it("shows the catalog error instead of leaving the featured state loading", async () => {
    getTalksMock.mockRejectedValue(new ApiError("Could not reach the TEDWise backend", "network"));
    await renderHomepage();

    expect(
      await screen.findByRole("heading", { level: 2, name: "Featured talk unavailable" }),
    ).toBeInTheDocument();
    const featureError = screen
      .getByRole("heading", {
        level: 2,
        name: "Featured talk unavailable",
      })
      .closest("article")
      ?.querySelector('[role="alert"]');
    expect(featureError).toHaveTextContent("Could not reach the TEDWise backend");
  });

  it("shows an empty-catalog message when the API succeeds without talks", async () => {
    getTalksMock.mockResolvedValue(listResponse([]));
    await renderHomepage();

    expect(
      await screen.findByRole("heading", { level: 2, name: "No TED Talks available" }),
    ).toBeInTheDocument();
    expect(screen.getByText("The catalog returned no valid talks.")).toBeInTheDocument();
  });
});
