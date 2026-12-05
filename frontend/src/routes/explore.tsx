import { createFileRoute } from "@tanstack/react-router";
import { X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { AppShell, PageHeading, SearchField, TalkGrid } from "@/components/tedwise-ui";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { getApiErrorMessage } from "@/lib/api/client";
import { toTalk } from "@/lib/api/catalog";
import { useCatalogFacets, useTalks } from "@/lib/api/queries";
import type { TalkListParams } from "@/lib/api/types";

function SpeakerCombobox({
  speakers,
  value,
  onChange,
}: {
  speakers: string[];
  value: string;
  onChange: (speaker: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const normalize = (speaker: string) =>
    speaker.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase();
  const normalizedSearch = normalize(search);
  const matchingSpeakers = speakers.filter((speaker) => normalize(speaker).includes(normalizedSearch));
  // Limit the initial list for a responsive popover; typing searches all facet values.
  const visibleSpeakers = (normalizedSearch ? matchingSpeakers : speakers).slice(0, 50);

  const close = () => {
    setOpen(false);
    setSearch("");
    setActiveIndex(0);
  };
  const chooseSpeaker = (speaker: string) => {
    onChange(speaker);
    close();
  };
  const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => Math.min(index + 1, visibleSpeakers.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter" && visibleSpeakers[activeIndex]) {
      event.preventDefault();
      chooseSpeaker(visibleSpeakers[activeIndex]);
    } else if (event.key === "Escape") {
      event.preventDefault();
      close();
    }
  };

  return (
    <div className="text-xs font-medium text-muted-foreground">
      <label htmlFor="speaker-filter">Speaker</label>
      <div className="relative mt-1.5">
        <input
          ref={searchInputRef}
          id="speaker-filter"
          type="text"
          role="combobox"
          aria-label="Speaker"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? "speaker-options" : undefined}
          aria-activedescendant={open && visibleSpeakers[activeIndex] ? `speaker-option-${activeIndex}` : undefined}
          placeholder="Search speakers…"
          value={open ? search : value}
          onFocus={() => {
            setSearch(value);
            setOpen(true);
            setActiveIndex(0);
          }}
          onChange={(event) => {
            setSearch(event.target.value);
            setOpen(true);
            setActiveIndex(0);
            if (value) onChange("");
          }}
          onBlur={() => close()}
          onKeyDown={handleSearchKeyDown}
          className="h-10 w-full rounded-none border border-input bg-background px-3 pr-10 text-sm text-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring"
        />
        {value && (
          <button
            type="button"
            aria-label="Clear selected speaker"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => chooseSpeaker("")}
            className="absolute right-1 top-1 inline-flex size-8 items-center justify-center text-muted-foreground hover:text-foreground"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
        {open && (
          <div className="absolute z-50 mt-1 w-full border border-border bg-popover text-popover-foreground shadow-md">
            {value && !search && (
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => chooseSpeaker("")}
                className="w-full border-b border-border px-3 py-2 text-left text-sm text-primary hover:bg-accent"
              >
                Clear speaker filter
              </button>
            )}
            <div id="speaker-options" role="listbox" aria-label="Speaker suggestions" className="max-h-[300px] overflow-y-auto p-1">
              {visibleSpeakers.map((speaker, index) => (
                <div
                  key={speaker}
                  id={`speaker-option-${index}`}
                  role="option"
                  aria-selected={speaker === value}
                  data-active={index === activeIndex}
                  onMouseEnter={() => setActiveIndex(index)}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => chooseSpeaker(speaker)}
                  className="cursor-pointer rounded-sm px-3 py-2 text-sm text-foreground outline-none hover:bg-accent data-[active=true]:bg-accent"
                >
                  {speaker}
                </div>
              ))}
            </div>
            {!visibleSpeakers.length && (
              <p role="status" className="px-3 py-4 text-center text-sm text-muted-foreground">
                No speakers found.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export const Route = createFileRoute("/explore")({
  head: () => ({ meta: [
    { title: "Explore TED Talks | TEDWise" },
    { name: "description", content: "Search and browse TED Talks by topic, speaker, or keyword." },
    { property: "og:title", content: "Explore TED Talks | TEDWise" },
    { property: "og:description", content: "Search and browse TED Talks by topic, speaker, or keyword." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: ExplorePage,
});

function ExplorePage() {
  const [query, setQuery] = useState("");
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [speaker, setSpeaker] = useState("");
  const [sort, setSort] = useState<NonNullable<TalkListParams["sort"]>>("relevant");
  const [page, setPage] = useState(1);
  const debouncedQuery = useDebouncedValue(query.trim());
  const params = useMemo(() => ({
    page,
    page_size: 24,
    sort,
    ...(debouncedQuery ? { q: debouncedQuery } : {}),
    ...(selectedTopics.length ? { topic: selectedTopics } : {}),
    ...(speaker ? { speaker } : {}),
  }), [page, sort, debouncedQuery, selectedTopics, speaker]);
  const catalog = useTalks(params);
  const facets = useCatalogFacets();
  const talks = catalog.data?.items.map(toTalk) ?? [];
  const activeFilterDescriptions = [
    ...(query.trim() ? [`Search “${query.trim()}”`] : []),
    ...(speaker ? [`Speaker “${speaker}”`] : []),
    ...selectedTopics.map((topic) => `Topic “${topic}”`),
  ];
  const emptyDescription = activeFilterDescriptions.length
    ? `No talks match ${activeFilterDescriptions.join(", ")}. Remove a filter or clear all filters to see more talks.`
    : "There are no talks to show right now.";
  const updateQuery = (value: string) => { setQuery(value); setPage(1); };
  const reset = () => { setQuery(""); setSelectedTopics([]); setSpeaker(""); setSort("relevant"); setPage(1); };

  useEffect(() => { setPage(1); }, [debouncedQuery, selectedTopics, speaker, sort]);

  return <AppShell><div className="mx-auto max-w-[1320px] px-5 py-12 md:px-8 md:py-16">
    <PageHeading eyebrow="The TEDWise collection" title="Explore TED Talks" description="Find inspiring ideas from people with different perspectives." />
    <div className="border-y border-border py-6"><SearchField value={query} onChange={updateQuery} placeholder="Search titles, speakers, or descriptions…" className="max-w-2xl" /><div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto]">
      <label className="text-xs font-medium text-muted-foreground">Topic<span className="mt-1.5 block"><select aria-label="Add topic filter" value="" onChange={event => { const value = event.target.value; if (value && !selectedTopics.includes(value)) { setSelectedTopics(current => [...current, value]); setPage(1); } }} className="h-10 w-full border border-input bg-background px-3 text-sm text-foreground"><option value="">Add another topic…</option>{(facets.data?.topics ?? []).filter(item => !selectedTopics.includes(item)).map(item => <option key={item} value={item}>{item}</option>)}</select></span></label>
      <SpeakerCombobox speakers={facets.data?.speakers ?? []} value={speaker} onChange={value => { setSpeaker(value); setPage(1); }} />
      <label className="text-xs font-medium text-muted-foreground">Sort by<span className="mt-1.5 block"><select aria-label="Sort by" value={sort} onChange={event => { setSort(event.target.value as NonNullable<TalkListParams["sort"]>); setPage(1); }} className="h-10 w-full border border-input bg-background px-3 text-sm text-foreground"><option value="relevant">Most relevant</option><option value="alphabetical">Alphabetical</option><option value="shortest">Shortest duration</option><option value="longest">Longest duration</option><option value="newest">Newest First</option><option value="oldest">Oldest First</option></select></span></label>
      <div className="flex items-end"><Button type="button" variant="ghost" onClick={reset} className="h-10 px-3">Clear filters</Button></div>
    </div>{activeFilterDescriptions.length > 0 && <div aria-label="Active filters" className="mt-3 flex flex-wrap gap-2">{query.trim() && <button type="button" aria-label="Remove search filter" onClick={() => updateQuery("")} className="bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">Search: “{query.trim()}” <span aria-hidden="true">×</span></button>}{speaker && <button type="button" aria-label="Remove speaker filter" onClick={() => { setSpeaker(""); setPage(1); }} className="bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">Speaker: {speaker} <span aria-hidden="true">×</span></button>}{selectedTopics.map(item => <button key={item} type="button" aria-label={`Remove ${item} topic filter`} onClick={() => { setSelectedTopics(current => current.filter(topicName => topicName !== item)); setPage(1); }} className="bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">{item} <span aria-hidden="true">×</span></button>)}</div>}</div>
    {facets.isError && <p role="alert" className="mt-4 text-sm text-destructive">Could not load catalog filters: {getApiErrorMessage(facets.error)}</p>}
    <div className="flex items-center justify-between py-6"><p className="text-sm text-muted-foreground"><span className="font-semibold text-foreground">{catalog.data?.total ?? 0}</span> {(catalog.data?.total ?? 0) === 1 ? "talk" : "talks"}</p>{selectedTopics.length > 0 && <span className="bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">{selectedTopics.length} topic{selectedTopics.length === 1 ? "" : "s"}</span>}</div>
    {catalog.isPending && <p role="status" className="mb-5 text-sm text-muted-foreground">Loading TED Talks…</p>}
    {catalog.isError && <p role="alert" className="mb-5 text-sm text-destructive">{getApiErrorMessage(catalog.error)}</p>}
    {(catalog.isSuccess || catalog.isError) && <TalkGrid items={talks} selectedTopics={selectedTopics} emptyTitle={catalog.isError ? "Catalog unavailable" : activeFilterDescriptions.length ? "No talks match your filters" : "No talks found"} emptyDescription={catalog.isError ? getApiErrorMessage(catalog.error) : emptyDescription} emptyAction={catalog.isSuccess && catalog.data?.total === 0 && activeFilterDescriptions.length > 0 ? <Button type="button" variant="outline" aria-label="Clear filters from empty results" onClick={reset}>Clear filters</Button> : undefined} />}
    {catalog.data && catalog.data.total_pages > 1 && <nav aria-label="Catalog pages" className="mt-8 flex items-center justify-center gap-4"><Button type="button" variant="outline" onClick={() => setPage(current => Math.max(1, current - 1))} disabled={page <= 1}>Previous</Button><span className="text-sm text-muted-foreground">Page {catalog.data.page} of {catalog.data.total_pages}</span><Button type="button" variant="outline" onClick={() => setPage(current => Math.min(catalog.data!.total_pages, current + 1))} disabled={page >= catalog.data.total_pages}>Next</Button></nav>}
  </div></AppShell>;
}
