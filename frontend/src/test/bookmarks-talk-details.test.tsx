import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/client";
import type { TalkListResponse, TalkSummary } from "@/lib/api/types";
import { routeTree } from "@/routeTree.gen";
import { categoryIllustrations } from "@/lib/talk-images";

const { getTalkMock, getTalksMock } = vi.hoisted(() => ({ getTalkMock: vi.fn(), getTalksMock: vi.fn() }));

vi.mock("@/lib/api/client", async importOriginal => ({
  ...await importOriginal<typeof import("@/lib/api/client")>(),
  getTalk: getTalkMock,
  getTalks: getTalksMock,
}));

const talk: TalkSummary = {
  id: "real_talk_slug",
  title: "A Real Catalog Talk",
  speaker: "TEDWise Speaker",
  description: "A talk served by the catalog API.",
  topics: ["Education", "Science"],
  duration: 17,
  year: 2022,
  image: null,
  tedUrl: "https://www.ted.com/talks/real_talk_slug",
};

function listResponse(): TalkListResponse {
  return { items: [talk], total: 1, page: 1, page_size: 24, total_pages: 1 };
}

async function mountAt(path: string) {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    context: { queryClient: new QueryClient({ defaultOptions: { queries: { retry: false } } }) },
  });
  await router.load();
  const result = render(<RouterProvider router={router} />);
  return { ...result, router };
}

beforeEach(() => {
  window.localStorage.clear();
  getTalkMock.mockReset().mockResolvedValue(talk);
  getTalksMock.mockReset().mockResolvedValue(listResponse());
});

afterEach(() => window.localStorage.clear());

describe("bookmarks and talk details integration", () => {
  it("saves a catalog talk, opens its details, and retains the bookmark after remount", async () => {
    const firstPage = await mountAt("/explore");
    const save = await screen.findByRole("button", { name: "Save A Real Catalog Talk" });
    await waitFor(() => expect(save).toBeEnabled());
    fireEvent.click(save);
    await waitFor(() => expect(window.localStorage.getItem("tedwise-saved-talks")).toBe('["real_talk_slug"]'));
    expect(screen.getByRole("button", { name: "Remove A Real Catalog Talk from saved talks" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("link", { name: talk.title }));
    await waitFor(() => expect(firstPage.router.state.location.pathname).toBe(`/talks/${talk.id}`));
    expect(await screen.findByRole("heading", { name: talk.title })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: /watch on ted/i })).toHaveAttribute("href", talk.tedUrl);
    expect(screen.getByRole("button", { name: "Remove bookmark" })).toBeInTheDocument();
    expect(getTalkMock).toHaveBeenCalledWith(talk.id, expect.any(AbortSignal));
    firstPage.unmount();

    await mountAt("/bookmarks");
    expect(await screen.findByRole("heading", { name: talk.title })).toBeInTheDocument();
    expect(getTalkMock).toHaveBeenLastCalledWith(talk.id, expect.any(AbortSignal));
  });

  it("removes a bookmark from the bookmarks page and renders the empty state", async () => {
    window.localStorage.setItem("tedwise-saved-talks", JSON.stringify([talk.id]));
    await mountAt("/bookmarks");
    expect(await screen.findByText(talk.speaker)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: `Remove ${talk.title} from saved talks` }));
    expect(await screen.findByText("No bookmarked talks yet")).toBeInTheDocument();
    await waitFor(() => expect(window.localStorage.getItem("tedwise-saved-talks")).toBe("[]"));
  });

  it("handles a missing catalog talk without discarding its bookmark", async () => {
    window.localStorage.setItem("tedwise-saved-talks", JSON.stringify(["deleted_talk"]));
    getTalkMock.mockRejectedValue(new ApiError("Talk not found", "http", 404));
    await mountAt("/bookmarks");
    expect(await screen.findByText("This talk is unavailable")).toBeInTheDocument();
    expect(screen.getByText("Talk not found")).toBeInTheDocument();
    expect(window.localStorage.getItem("tedwise-saved-talks")).toBe('["deleted_talk"]');
    fireEvent.click(screen.getByRole("button", { name: "Remove bookmark" }));
    expect(await screen.findByText("No bookmarked talks yet")).toBeInTheDocument();
  });

  it("renders actual catalog detail fields, fallback artwork, identifier, and optional-field omissions", async () => {
    const sparseTalk = { ...talk, image: null, description: "", topics: [], year: null };
    getTalkMock.mockResolvedValueOnce(sparseTalk);
    await mountAt(`/talks/${talk.id}`);
    expect(await screen.findByRole("heading", { name: talk.title })).toBeInTheDocument();
    expect(screen.getByText(talk.speaker)).toBeInTheDocument();
    expect(screen.getByText("17.0 min")).toBeInTheDocument();
    expect(screen.queryByText("About this talk")).not.toBeInTheDocument();
    expect(screen.queryByText("Topics")).not.toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Illustrative general artwork" })).toHaveAttribute(
      "src",
      categoryIllustrations.general,
    );
    expect(getTalkMock).toHaveBeenCalledWith(talk.id, expect.any(AbortSignal));
  });

  it("shows distinct not-found and API-error states for detail requests", async () => {
    getTalkMock.mockRejectedValueOnce(new ApiError("Talk not found", "http", 404));
    const missingTalkPage = await mountAt("/talks/missing-slug");
    expect(await screen.findByRole("heading", { name: "Talk not found" })).toBeInTheDocument();
    missingTalkPage.unmount();

    getTalkMock.mockRejectedValueOnce(new ApiError("Catalog request failed", "http", 503));
    await mountAt("/talks/unavailable-slug");
    expect(await screen.findByRole("heading", { name: "Talk details are unavailable" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Catalog request failed");
  });
});
