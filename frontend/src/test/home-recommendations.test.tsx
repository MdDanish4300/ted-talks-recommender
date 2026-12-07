import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { RecommendationResponse } from "@/lib/api/types";
import { routeTree } from "@/routeTree.gen";

const { getTalksMock, getCatalogFacetsMock, getInterestRecommendationsMock } = vi.hoisted(() => ({
  getTalksMock: vi.fn(),
  getCatalogFacetsMock: vi.fn(),
  getInterestRecommendationsMock: vi.fn(),
}));

vi.mock("@/lib/api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/client")>()),
  getTalks: getTalksMock,
  getCatalogFacets: getCatalogFacetsMock,
  getInterestRecommendations: getInterestRecommendationsMock,
}));

const recommendedTalk = {
  id: "recommended_education_talk",
  title: "A Matched Interest Talk",
  speaker: "TEDWise Speaker",
  description: "A recommendation returned by the interest API.",
  topics: ["Education"],
  duration: 17,
  year: 2022,
  image: null,
  tedUrl: "https://www.ted.com/talks/recommended_education_talk",
};

describe("home page recommendations", () => {
  beforeEach(() => {
    getTalksMock
      .mockReset()
      .mockResolvedValue({ items: [], total: 1, page: 1, page_size: 1, total_pages: 1 });
    getCatalogFacetsMock.mockReset().mockResolvedValue({ topics: ["Education"], speakers: [] });
    getInterestRecommendationsMock.mockReset().mockResolvedValue({
      strategy: "tfidf",
      items: [
        {
          talk: recommendedTalk,
          score: 0.82,
          reason: "Matches Education",
          matchedTopics: ["Education"],
        },
      ],
      total: 1,
    } satisfies RecommendationResponse);
    window.localStorage.clear();
  });

  it("renders recommendations returned for the saved interests", async () => {
    window.localStorage.setItem("tedwise-interests", JSON.stringify(["Education"]));
    const router = createRouter({
      routeTree,
      history: createMemoryHistory({ initialEntries: ["/"] }),
      context: { queryClient: new QueryClient({ defaultOptions: { queries: { retry: false } } }) },
    });
    await router.load();
    render(<RouterProvider router={router} />);

    expect(await screen.findByRole("heading", { name: recommendedTalk.title })).toBeInTheDocument();
    expect(getInterestRecommendationsMock).toHaveBeenCalledWith({
      interests: ["Education"],
      limit: 4,
    });
  });
});
