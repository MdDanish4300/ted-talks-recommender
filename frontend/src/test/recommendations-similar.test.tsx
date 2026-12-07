import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/client";
import type { RecommendationResponse, TalkListResponse, TalkSummary } from "@/lib/api/types";
import { routeTree } from "@/routeTree.gen";
import { categoryIllustrations } from "@/lib/talk-images";

const { getTalksMock, getCatalogFacetsMock, similarTalksMock, interestRecommendationsMock } = vi.hoisted(() => ({
  getTalksMock: vi.fn(),
  getCatalogFacetsMock: vi.fn(),
  similarTalksMock: vi.fn(),
  interestRecommendationsMock: vi.fn(),
}));

vi.mock("@/lib/api/client", async importOriginal => ({
  ...await importOriginal<typeof import("@/lib/api/client")>(),
  getTalks: getTalksMock,
  getCatalogFacets: getCatalogFacetsMock,
  getSimilarTalkRecommendations: similarTalksMock,
  getInterestRecommendations: interestRecommendationsMock,
}));

const sourceOne: TalkSummary = {
  id: "source_talk_one",
  title: "Source Talk One",
  speaker: "Speaker One",
  description: "The first source talk.",
  topics: ["Technology"],
  duration: 18,
  year: 2021,
  image: null,
  tedUrl: "https://www.ted.com/talks/source_talk_one",
};

const sourceTwo: TalkSummary = { ...sourceOne, id: "source_talk_two", title: "Source Talk Two" };
const recommendationOne: TalkSummary = {
  ...sourceOne,
  id: "recommendation_one",
  title: "First Ranked Recommendation",
  tedUrl: "https://www.ted.com/talks/recommendation_one",
};
const recommendationTwo: TalkSummary = {
  ...sourceOne,
  id: "recommendation_two",
  title: "Second Ranked Recommendation",
  tedUrl: "https://www.ted.com/talks/recommendation_two",
};
const interestRecommendation: TalkSummary = {
  ...recommendationOne,
  id: "interest_recommendation",
  title: "AI can help teachers",
  description: "A description returned by the TEDWise backend.",
  topics: ["AI", "Education"],
  tedUrl: "https://www.ted.com/talks/interest_recommendation",
};

function catalogResponse(items: TalkSummary[] = [sourceOne, sourceTwo]): TalkListResponse {
  return { items, total: items.length, page: 1, page_size: 100, total_pages: 1 };
}

function recommendationResponse(talks: TalkSummary[] = [recommendationOne, recommendationTwo]): RecommendationResponse {
  return {
    strategy: "tfidf",
    total: talks.length,
    items: talks.map((talk, index) => ({
      talk,
      score: index === 0 ? 0.93 : 0.82,
      reason: `TF-IDF match for ${talk.title}`,
      matchedTopics: ["Technology"],
    })),
  };
}

async function renderRecommendations(path = "/recommendations") {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    context: { queryClient },
  });
  await router.load();
  return render(<RouterProvider router={router} />);
}

async function selectSourceTalk(talk: TalkSummary) {
  const picker = await screen.findByRole("combobox", { name: "Choose a TED Talk" });
  fireEvent.change(picker, { target: { value: talk.id } });
  fireEvent.click(screen.getByRole("button", { name: "Find similar talks" }));
}

beforeEach(() => {
  getTalksMock.mockReset().mockResolvedValue(catalogResponse());
  getCatalogFacetsMock.mockReset().mockResolvedValue({ topics: [], speakers: [] });
  similarTalksMock.mockReset().mockResolvedValue(recommendationResponse());
  interestRecommendationsMock.mockReset().mockResolvedValue(recommendationResponse([interestRecommendation]));
  window.localStorage.clear();
});

describe("interest-based recommendations", () => {
  async function chooseInterests(...labels: string[]) {
    fireEvent.click(screen.getByRole("tab", { name: "Your interests" }));
    for (const label of labels) fireEvent.click(screen.getByRole("button", { name: label }));
  }

  it("posts selected backend labels and limit, then renders ranked backend fields", async () => {
    await renderRecommendations();
    await chooseInterests("Artificial Intelligence", "Education");
    fireEvent.change(screen.getByRole("combobox", { name: "Number of recommended talks" }), { target: { value: "10" } });
    fireEvent.click(screen.getByRole("button", { name: "Find talks for me" }));

    expect(await screen.findByRole("heading", { name: "AI can help teachers" })).toBeInTheDocument();
    expect(interestRecommendationsMock).toHaveBeenCalledWith({
      interests: ["Artificial Intelligence", "Education"],
      limit: 10,
    });
    expect(screen.getByText("A description returned by the TEDWise backend.")).toBeInTheDocument();
    expect(screen.getByLabelText("Talk topics")).toHaveTextContent("AIEducation");
    expect(screen.getByText(/TF-IDF match for AI can help teachers/)).toBeInTheDocument();
    expect(screen.getByText("Recommendation score: 0.930")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /watch on ted/i })).toHaveAttribute("href", interestRecommendation.tedUrl);
  });

  it("uses saved interests as the initial selection and recommendation request", async () => {
    window.localStorage.setItem("tedwise-interests", JSON.stringify(["Education", "Artificial Intelligence"]));
    await renderRecommendations();
    fireEvent.click(screen.getByRole("tab", { name: "Your interests" }));
    expect(screen.getByRole("button", { name: "Education" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Artificial Intelligence" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Find talks for me" }));
    await screen.findByRole("heading", { name: "AI can help teachers" });
    expect(interestRecommendationsMock).toHaveBeenCalledWith({
      interests: ["Education", "Artificial Intelligence"],
      limit: 5,
    });
  });

  it("loads saved preferences from Interests and uses them after navigating to Recommendations", async () => {
    await renderRecommendations("/interests");
    await waitFor(() => expect(screen.getByRole("button", { name: "Save preferences" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Education" }));
    fireEvent.click(screen.getByRole("button", { name: "Save preferences" }));
    await waitFor(() => expect(JSON.parse(window.localStorage.getItem("tedwise-interests") ?? "[]")).toEqual(["Education"]));

    fireEvent.click(screen.getAllByRole("link", { name: "Recommendations" })[0]!);
    fireEvent.click(await screen.findByRole("tab", { name: "Your interests" }));
    expect(screen.getByRole("button", { name: "Education" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Find talks for me" }));
    await screen.findByRole("heading", { name: "AI can help teachers" });
    expect(interestRecommendationsMock).toHaveBeenCalledWith({ interests: ["Education"], limit: 5 });
  });

  it("reflects saved preference changes without refresh and clears outdated recommendations", async () => {
    window.localStorage.setItem("tedwise-interests", JSON.stringify(["Education"]));
    await renderRecommendations();
    fireEvent.click(screen.getByRole("tab", { name: "Your interests" }));
    fireEvent.click(screen.getByRole("button", { name: "Find talks for me" }));
    expect(await screen.findByText("AI can help teachers")).toBeInTheDocument();

    window.localStorage.setItem("tedwise-interests", JSON.stringify(["Science"]));
    window.dispatchEvent(new StorageEvent("storage", { key: "tedwise-interests", newValue: JSON.stringify(["Science"]) }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Science" })).toHaveAttribute("aria-pressed", "true"));
    expect(screen.queryByText("AI can help teachers")).not.toBeInTheDocument();
  });

  it("recovers safely from malformed or outdated preference data and shows the empty state", async () => {
    window.localStorage.setItem("tedwise-interests", JSON.stringify({ interests: ["Education"] }));
    await renderRecommendations();
    fireEvent.click(screen.getByRole("tab", { name: "Your interests" }));
    expect(await screen.findByText(/No interests saved yet/)).toBeInTheDocument();
    await waitFor(() => expect(window.localStorage.getItem("tedwise-interests")).toBe("[]"));
    fireEvent.click(screen.getByRole("button", { name: "Find talks for me" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Choose one or more supported topics");
    expect(interestRecommendationsMock).not.toHaveBeenCalled();
  });

  it("preserves the backend result order", async () => {
    interestRecommendationsMock.mockResolvedValueOnce(recommendationResponse([recommendationTwo, recommendationOne]));
    await renderRecommendations();
    await chooseInterests("Technology");
    fireEvent.click(screen.getByRole("button", { name: "Find talks for me" }));

    expect(await screen.findByText("Second Ranked Recommendation")).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 3 }).map(element => element.textContent)).toEqual([
      "Second Ranked Recommendation",
      "First Ranked Recommendation",
    ]);
  });

  it("shows loading and empty result states", async () => {
    let release: ((response: RecommendationResponse) => void) | undefined;
    interestRecommendationsMock.mockImplementationOnce(() => new Promise<RecommendationResponse>(resolve => { release = resolve; }));
    await renderRecommendations();
    await chooseInterests("Education");
    fireEvent.click(screen.getByRole("button", { name: "Find talks for me" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Finding TED Talks for your interests");

    release?.(recommendationResponse([]));
    expect(await screen.findByText("No TED Talks matched these interests. Try another topic.")).toBeInTheDocument();
  });

  it("shows API errors and rejects unsupported saved interests without a request", async () => {
    interestRecommendationsMock.mockRejectedValueOnce(new ApiError("Recommendation service is temporarily unavailable", "http", 503));
    await renderRecommendations();
    await chooseInterests("Education");
    fireEvent.click(screen.getByRole("button", { name: "Find talks for me" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Recommendation service is temporarily unavailable");

    cleanup();
    window.localStorage.setItem("tedwise-interests", JSON.stringify(["Astrology"]));
    await renderRecommendations();
    fireEvent.click(screen.getByRole("tab", { name: "Your interests" }));
    fireEvent.click(screen.getByRole("button", { name: "Find talks for me" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Astrology");
    expect(interestRecommendationsMock).toHaveBeenCalledTimes(1);
  });

  it("clears previous recommendations when selected interests change and ignores an in-flight response", async () => {
    let releaseOld: ((response: RecommendationResponse) => void) | undefined;
    interestRecommendationsMock.mockImplementationOnce(() => new Promise<RecommendationResponse>(resolve => { releaseOld = resolve; }));
    await renderRecommendations();
    await chooseInterests("Technology");
    fireEvent.click(screen.getByRole("button", { name: "Find talks for me" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Finding TED Talks for your interests");

    fireEvent.click(screen.getByRole("button", { name: "Education" }));
    expect(screen.queryByText("First Ranked Recommendation")).not.toBeInTheDocument();
    releaseOld?.(recommendationResponse());
    await waitFor(() => expect(screen.queryByText("First Ranked Recommendation")).not.toBeInTheDocument());
    expect(interestRecommendationsMock).toHaveBeenCalledTimes(1);
  });
});

describe("similar-talk recommendations page", () => {
  it("requests the selected real slug and renders backend ranking order and TED links", async () => {
    similarTalksMock.mockResolvedValueOnce(recommendationResponse([recommendationOne, sourceOne, recommendationTwo]));
    await renderRecommendations();
    await selectSourceTalk(sourceOne);

    expect(await screen.findByText("First Ranked Recommendation")).toBeInTheDocument();
    expect(similarTalksMock).toHaveBeenCalledWith(sourceOne.id, 5, expect.any(AbortSignal));
    expect(screen.getAllByRole("heading", { level: 3 }).map(element => element.textContent)).not.toContain(sourceOne.title);
    const titles = screen.getAllByRole("heading", { level: 3 }).map(element => element.textContent);
    expect(titles).toEqual(["First Ranked Recommendation", "Second Ranked Recommendation"]);
    expect(screen.getAllByRole("link", { name: /watch on ted/i })[0]).toHaveAttribute("href", recommendationOne.tedUrl);
    expect(screen.getAllByAltText("Illustrative technology artwork")[0]).toHaveAttribute(
      "src",
      categoryIllustrations.technology,
    );
    expect(screen.getByText(/TF-IDF match for First Ranked Recommendation/)).toBeInTheDocument();
    expect(screen.getAllByText(/Technology/).length).toBeGreaterThan(0);
  });

  it("shows a loading state and clears the old recommendation set when the source changes", async () => {
    let releaseSecondRequest: ((response: RecommendationResponse) => void) | undefined;
    similarTalksMock.mockImplementation((talkId: string) => talkId === sourceOne.id
      ? Promise.resolve(recommendationResponse())
      : new Promise<RecommendationResponse>(resolve => { releaseSecondRequest = resolve; }));
    await renderRecommendations();
    await selectSourceTalk(sourceOne);
    expect(await screen.findByText("First Ranked Recommendation")).toBeInTheDocument();

    fireEvent.change(screen.getByRole("combobox", { name: "Choose a TED Talk" }), { target: { value: sourceTwo.id } });
    expect(screen.queryByText("First Ranked Recommendation")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Find similar talks" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Finding similar TED Talks");
    expect(screen.queryByText("First Ranked Recommendation")).not.toBeInTheDocument();
    expect(similarTalksMock).toHaveBeenLastCalledWith(sourceTwo.id, 5, expect.any(AbortSignal));

    releaseSecondRequest?.(recommendationResponse([recommendationTwo]));
    expect(await screen.findByText("Second Ranked Recommendation")).toBeInTheDocument();
  });

  it("handles no selection, empty results, and an unknown talk response", async () => {
    await renderRecommendations();
    expect(screen.getByText(/Choose a TED Talk above/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Find similar talks" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Choose a talk to get started");
    expect(similarTalksMock).not.toHaveBeenCalled();

    similarTalksMock.mockResolvedValueOnce(recommendationResponse([]));
    await selectSourceTalk(sourceOne);
    expect(await screen.findByText("No similar talks were found for this selection.")).toBeInTheDocument();

    similarTalksMock.mockRejectedValueOnce(new ApiError("Talk not found", "http", 404));
    fireEvent.change(screen.getByRole("combobox", { name: "Choose a TED Talk" }), { target: { value: sourceTwo.id } });
    fireEvent.click(screen.getByRole("button", { name: "Find similar talks" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("That talk was not found in the catalog");
  });
});
