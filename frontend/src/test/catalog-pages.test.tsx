import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/client";
import type { CatalogFacetsResponse, TalkListParams, TalkListResponse, TalkSummary } from "@/lib/api/types";
import { FALLBACK_TALK_IMAGE, toTalk } from "@/lib/api/catalog";
import { routeTree } from "@/routeTree.gen";

const { getTalksMock, getCatalogFacetsMock } = vi.hoisted(() => ({
  getTalksMock: vi.fn(),
  getCatalogFacetsMock: vi.fn(),
}));

vi.mock("@/lib/api/client", async importOriginal => ({
  ...await importOriginal<typeof import("@/lib/api/client")>(),
  getTalks: getTalksMock,
  getCatalogFacets: getCatalogFacetsMock,
}));

const talk: TalkSummary = {
  id: "real_talk_slug",
  title: "A Real Catalog Talk",
  speaker: "TEDWise Speaker",
  description: "A talk served by the catalog API.",
  topics: ["Education"],
  duration: 17,
  year: 2022,
  image: null,
  tedUrl: "https://www.ted.com/talks/real_talk_slug",
};

function listResponse(
  items: TalkSummary[] = [talk],
  page = 1,
  total = items.length,
  totalPages = 1,
): TalkListResponse {
  return { items, total, page, page_size: 24, total_pages: totalPages };
}

async function renderExplore() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/explore"] }),
    context: { queryClient },
  });
  await router.load();
  return render(<RouterProvider router={router} />);
}

async function selectSpeaker(speaker: string, searchText = speaker) {
  const input = screen.getByRole("combobox", { name: "Speaker" });
  fireEvent.focus(input);
  fireEvent.change(input, {
    target: { value: searchText },
  });
  fireEvent.click(await screen.findByRole("option", { name: speaker }));
}

beforeEach(() => {
  getTalksMock.mockReset().mockResolvedValue(listResponse());
  getCatalogFacetsMock.mockReset().mockResolvedValue({
    topics: ["Education", "Science"],
    speakers: ["TEDWise Speaker", "Another Speaker"],
  } satisfies CatalogFacetsResponse);
});

describe("catalog talk imagery", () => {
  it("maps Ken to the verified image and leaves other image selection to category artwork", () => {
    const kenTalk = toTalk({
      ...talk,
      id: "ken_robinson_says_schools_kill_creativity",
      title: "Do schools kill creativity?",
      speaker: "Ken Robinson",
      image: null,
    });
    const otherTalk = toTalk({ ...talk, image: null });

    expect(kenTalk.image).toContain("Sir_Ken_Robinson_%40_The_Creative_Company_Conference.jpg");
    expect(kenTalk.imageCredit).toMatchObject({
      licenseUrl: "https://creativecommons.org/licenses/by-sa/2.0/",
    });
    expect(otherTalk.image).toBe(FALLBACK_TALK_IMAGE);
  });
});

describe("Explore catalog integration", () => {
  it("Home and Explore render backend talk IDs, details, and fallback images", async () => {
    const homeRouter = createRouter({
      routeTree,
      history: createMemoryHistory({ initialEntries: ["/"] }),
      context: { queryClient: new QueryClient({ defaultOptions: { queries: { retry: false } } }) },
    });
    await homeRouter.load();
    const home = render(<RouterProvider router={homeRouter} />);
    expect((await screen.findAllByText(talk.title)).length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: /watch on ted/i })).toHaveAttribute("href", talk.tedUrl);
    expect(getTalksMock).toHaveBeenCalledWith(expect.objectContaining({ page: 1, page_size: 4 }), expect.any(AbortSignal));
    home.unmount();

    await renderExplore();
    expect((await screen.findAllByText(talk.title)).length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: /watch on ted/i })).toHaveAttribute("href", talk.tedUrl);
    expect(getTalksMock).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, page_size: 24 }), expect.any(AbortSignal));
  }, 10_000);

  it("debounces title, speaker, and description searches before querying the backend", async () => {
    await renderExplore();
    const search = screen.getByPlaceholderText("Search titles, speakers, or descriptions…");
    await screen.findAllByText(talk.title);

    for (const value of ["title words", "speaker words", "description words"]) {
      const callCount = getTalksMock.mock.calls.length;
      fireEvent.change(search, { target: { value } });
      await new Promise(resolve => window.setTimeout(resolve, 100));
      expect(getTalksMock).toHaveBeenCalledTimes(callCount);
      await waitFor(() => expect(getTalksMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ q: value, page: 1 }),
        expect.any(AbortSignal),
      ));
    }
  });

  it("sends multiple selected topics, speaker, and sort values using the catalog contract", async () => {
    await renderExplore();
    await screen.findAllByText(talk.title);
    const topicPicker = screen.getByRole("combobox", { name: "Add topic filter" });
    fireEvent.change(topicPicker, { target: { value: "Education" } });
    await waitFor(() => expect(getTalksMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ topic: ["Education"] }), expect.any(AbortSignal),
    ));

    fireEvent.change(topicPicker, { target: { value: "Science" } });
    await waitFor(() => expect(getTalksMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ topic: ["Education", "Science"] }), expect.any(AbortSignal),
    ));

    await selectSpeaker("TEDWise Speaker");
    fireEvent.change(screen.getByRole("combobox", { name: "Sort by" }), { target: { value: "shortest" } });
    await waitFor(() => expect(getTalksMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ topic: ["Education", "Science"], speaker: "TEDWise Speaker", sort: "shortest", page: 1 }),
      expect.any(AbortSignal),
    ));

    fireEvent.click(screen.getByRole("button", { name: "Remove Education topic filter" }));
    await waitFor(() => expect(getTalksMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ topic: ["Science"], page: 1 }), expect.any(AbortSignal),
    ));
  });

  it("preserves the backend's returned sort order in the talk cards", async () => {
    const alphaTalk = { ...talk, id: "alpha_talk", title: "Alpha talk" };
    const zuluTalk = { ...talk, id: "zulu_talk", title: "Zulu talk" };
    getTalksMock.mockImplementation((params: TalkListParams) => Promise.resolve(
      listResponse(params.sort === "alphabetical" ? [alphaTalk, zuluTalk] : [zuluTalk, alphaTalk], 1, 2),
    ));
    await renderExplore();
    await screen.findByText("Zulu talk");
    const sortSelect = screen.getByRole("combobox", { name: "Sort by" });
    fireEvent.change(sortSelect, { target: { value: "alphabetical" } });
    await waitFor(() => expect(getTalksMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ sort: "alphabetical", page: 1 }), expect.any(AbortSignal),
    ));
    await waitFor(() => {
      const cardTitles = screen.getAllByRole("heading", { level: 3 }).map(heading => heading.textContent);
      expect(cardTitles).toEqual(["Alpha talk", "Zulu talk"]);
    });

    for (const sort of ["newest", "oldest"] as const) {
      fireEvent.change(sortSelect, { target: { value: sort } });
      await waitFor(() => expect(getTalksMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ sort, page: 1 }), expect.any(AbortSignal),
      ));
    }
  });

  it("searches and selects speakers with the keyboard, then clears the selection", async () => {
    await renderExplore();
    await screen.findByRole("heading", { name: talk.title });

    const searchbox = screen.getByRole("combobox", { name: "Speaker" });
    fireEvent.focus(searchbox);
    fireEvent.change(searchbox, { target: { value: "another speaker" } });
    await screen.findByRole("option", { name: "Another Speaker" });
    fireEvent.keyDown(searchbox, { key: "ArrowDown" });
    fireEvent.keyDown(searchbox, { key: "Enter" });

    await waitFor(() => expect(getTalksMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ speaker: "Another Speaker", page: 1 }), expect.any(AbortSignal),
    ));
    expect(screen.getByRole("button", { name: "Remove speaker filter" })).toHaveTextContent("Another Speaker");

    fireEvent.click(screen.getByRole("button", { name: "Remove speaker filter" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Remove speaker filter" })).not.toBeInTheDocument());
    expect(screen.getByRole("combobox", { name: "Speaker" })).toHaveValue("");
  });

  it("shows and individually removes active search, speaker, and topic filters", async () => {
    await renderExplore();
    await screen.findByRole("heading", { name: talk.title });

    await selectSpeaker("TEDWise Speaker");
    fireEvent.change(screen.getByRole("combobox", { name: "Add topic filter" }), { target: { value: "Education" } });
    const search = screen.getByPlaceholderText("Search titles, speakers, or descriptions…");
    fireEvent.change(search, { target: { value: "catalog" } });
    await waitFor(() => expect(getTalksMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ q: "catalog", speaker: "TEDWise Speaker", topic: ["Education"] }),
      expect.any(AbortSignal),
    ));

    expect(screen.getByRole("button", { name: "Remove search filter" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove speaker filter" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove Education topic filter" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Remove search filter" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Remove search filter" })).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Remove speaker filter" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Remove speaker filter" })).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Remove Education topic filter" })).toBeInTheDocument();
  });

  it("shows active filters in the empty state and offers to clear them", async () => {
    getTalksMock.mockResolvedValue(listResponse([], 1, 0, 0));
    await renderExplore();
    await screen.findByText("No talks found");

    await selectSpeaker("Another Speaker");
    fireEvent.change(screen.getByRole("combobox", { name: "Add topic filter" }), { target: { value: "Science" } });
    fireEvent.change(screen.getByPlaceholderText("Search titles, speakers, or descriptions…"), {
      target: { value: "missing" },
    });
    await screen.findByRole("heading", { name: "No talks match your filters" });
    expect(screen.getByText(/Search “missing”/)).toBeInTheDocument();
    expect(screen.getByText(/Speaker “Another Speaker”/)).toBeInTheDocument();
    expect(screen.getByText(/Topic “Science”/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Clear filters from empty results" }));
    expect(screen.getByPlaceholderText("Search titles, speakers, or descriptions…")).toHaveValue("");
    expect(screen.getByRole("combobox", { name: "Speaker" })).toHaveValue("");
    expect(screen.getByRole("combobox", { name: "Sort by" })).toHaveValue("relevant");
  });

  it("paginates without mixing old-page results and resets pagination after filters change", async () => {
    let releasePageTwo: ((response: TalkListResponse) => void) | undefined;
    let holdFirstPageTwo = true;
    const pageTalk = (id: string, title: string): TalkSummary => ({ ...talk, id, title });
    getTalksMock.mockImplementation((params: TalkListParams) => {
      if (params.page === 2 && holdFirstPageTwo) {
        holdFirstPageTwo = false;
        return new Promise<TalkListResponse>(resolve => { releasePageTwo = resolve; });
      }
      const page = params.page ?? 1;
      return Promise.resolve(listResponse([pageTalk(`page_${page}`, `Page ${page} talk`)], page, 60, 3));
    });
    await renderExplore();
    expect(await screen.findByText("Page 1 talk")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(getTalksMock).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }), expect.any(AbortSignal)));
    expect(screen.getByRole("status")).toHaveTextContent("Loading TED Talks");
    expect(screen.queryByText("Page 1 talk")).not.toBeInTheDocument();
    releasePageTwo?.(listResponse([pageTalk("page_2", "Page 2 talk")], 2, 60, 3));
    expect(await screen.findByText("Page 2 talk")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Page 3 talk")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();

    fireEvent.change(screen.getByRole("combobox", { name: "Add topic filter" }), { target: { value: "Education" } });
    await waitFor(() => expect(getTalksMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ topic: ["Education"], page: 1 }), expect.any(AbortSignal),
    ));
  });

  it("shows empty and request-error states from the list endpoint", async () => {
    getTalksMock.mockResolvedValueOnce(listResponse([], 1, 0, 0));
    const emptyPage = await renderExplore();
    expect(await screen.findByText("No talks found")).toBeInTheDocument();
    emptyPage.unmount();

    getTalksMock.mockReset().mockRejectedValue(new ApiError("Catalog request failed", "http", 503));
    await renderExplore();
    expect(await screen.findByRole("alert")).toHaveTextContent("Catalog request failed");
    expect(screen.getByText("Catalog unavailable")).toBeInTheDocument();
  });

  it("shows a selected topic even when it appears after the first three tags", async () => {
    const scienceTalk = {
      ...talk,
      topics: ["Alternative energy", "Cars", "Climate change", "Science", "Technology"],
    };
    getTalksMock.mockResolvedValue(listResponse([scienceTalk]));

    await renderExplore();
    await screen.findByRole("heading", { name: talk.title });
    fireEvent.change(screen.getByRole("combobox", { name: "Add topic filter" }), {
      target: { value: "Science" },
    });
    await waitFor(() => expect(getTalksMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ topic: ["Science"] }), expect.any(AbortSignal),
    ));
    await screen.findByRole("heading", { name: talk.title });

    const card = screen.getByRole("heading", { name: talk.title }).closest("article");
    expect(card).not.toBeNull();
    expect(within(card as HTMLElement).getByText("Science")).toBeInTheDocument();
    expect(within(card as HTMLElement).getByText("Alternative energy")).toBeInTheDocument();
    expect(within(card as HTMLElement).getByText("Cars")).toBeInTheDocument();
    expect(within(card as HTMLElement).getByText("Climate change")).toBeInTheDocument();
  });

  it("does not duplicate a selected topic already in the first three tags", async () => {
    const scienceTalk = { ...talk, topics: ["Education", "Science", "Health", "Technology"] };
    getTalksMock.mockResolvedValue(listResponse([scienceTalk]));

    await renderExplore();
    await screen.findByRole("heading", { name: talk.title });
    fireEvent.change(screen.getByRole("combobox", { name: "Add topic filter" }), {
      target: { value: "Science" },
    });
    await waitFor(() => expect(getTalksMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ topic: ["Science"] }), expect.any(AbortSignal),
    ));
    await screen.findByRole("heading", { name: talk.title });

    const card = screen.getByRole("heading", { name: talk.title }).closest("article");
    expect(card).not.toBeNull();
    expect(within(card as HTMLElement).getAllByText("Science")).toHaveLength(1);
  });

  it("does not add unselected topics beyond the first three", async () => {
    const scienceTalk = { ...talk, topics: ["Education", "Science", "Health", "Technology"] };
    getTalksMock.mockResolvedValue(listResponse([scienceTalk]));

    await renderExplore();
    await screen.findByRole("heading", { name: talk.title });
    fireEvent.change(screen.getByRole("combobox", { name: "Add topic filter" }), {
      target: { value: "Science" },
    });
    await waitFor(() => expect(getTalksMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ topic: ["Science"] }), expect.any(AbortSignal),
    ));
    await screen.findByRole("heading", { name: talk.title });

    const card = screen.getByRole("heading", { name: talk.title }).closest("article");
    expect(card).not.toBeNull();
    expect(within(card as HTMLElement).queryByText("Technology")).not.toBeInTheDocument();
  });

  it("preserves the first-three topic display when no topic filter is selected", async () => {
    const scienceTalk = { ...talk, topics: ["Education", "Science", "Health", "Technology"] };
    getTalksMock.mockResolvedValue(listResponse([scienceTalk]));

    await renderExplore();
    await screen.findByRole("heading", { name: talk.title });

    const card = screen.getByRole("heading", { name: talk.title }).closest("article");
    expect(card).not.toBeNull();
    expect(within(card as HTMLElement).getByText("Education")).toBeInTheDocument();
    expect(within(card as HTMLElement).getByText("Science")).toBeInTheDocument();
    expect(within(card as HTMLElement).getByText("Health")).toBeInTheDocument();
    expect(within(card as HTMLElement).queryByText("Technology")).not.toBeInTheDocument();
  });
});
