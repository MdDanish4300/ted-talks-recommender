import { createFileRoute } from "@tanstack/react-router";
import { ArrowRight, Bookmark, Sparkles } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { AppShell, Mark, PageHeading, TalkImage, TalkPicker, TopicChips, useSavedTalks } from "@/components/tedwise-ui";
import { formatTalkDuration, talks, type Talk } from "@/data/talks";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { isStringArray, usePersistedState } from "@/hooks/use-persisted-state";
import { ApiError, getApiErrorMessage } from "@/lib/api/client";
import { toTalk } from "@/lib/api/catalog";
import { mapInterestLabels } from "@/lib/api/interests";
import { useInterestRecommendations, useSimilarTalkRecommendations, useTalks } from "@/lib/api/queries";

export const Route = createFileRoute("/recommendations")({
  head: () => ({ meta: [
    { title: "Recommendations | TEDWise" },
    { name: "description", content: "Discover TED Talks connected to a talk you love or topics you care about." },
    { property: "og:title", content: "Recommendations | TEDWise" },
    { property: "og:description", content: "Discover TED Talks connected to a talk you love or topics you care about." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: RecommendationsPage,
});

type Mode = "talk" | "interests" | "hybrid";
type Result = { talk: Talk; why: string; matched: string[]; score?: number };
const modes: { id: Mode; label: string }[] = [
  { id: "talk", label: "A talk you love" },
  { id: "interests", label: "Your interests" },
  { id: "hybrid", label: "A little of both" },
];

function RecommendationsPage() {
  const [mode, setMode] = useState<Mode>("talk");
  const [selectedTalk, setSelectedTalk] = useState("");
  const [selectedHybridTalk, setSelectedHybridTalk] = useState("");
  const [talkSearch, setTalkSearch] = useState("");
  const [requestedTalk, setRequestedTalk] = useState("");
  const [selectedTopics, setSelectedTopics] = useState<string[] | null>(null);
  const [savedInterests, , interestsReady] = usePersistedState<string[]>("tedwise-interests", [], isStringArray, true);
  const [count, setCount] = useState(5);
  const [results, setResults] = useState<Result[] | null>(null);
  const [interestRequestKey, setInterestRequestKey] = useState("");
  const [notice, setNotice] = useState("");
  const interestRecommendations = useInterestRecommendations();
  const { saved, toggle, ready: bookmarksReady } = useSavedTalks();

  const debouncedTalkSearch = useDebouncedValue(talkSearch.trim());
  const talkCatalogParams = useMemo(() => ({
    page: 1,
    page_size: 100,
    ...(debouncedTalkSearch ? { q: debouncedTalkSearch } : {}),
  }), [debouncedTalkSearch]);
  const talkCatalog = useTalks(talkCatalogParams, mode === "talk");
  const liveRecommendationsEnabled = mode === "talk" && Boolean(selectedTalk) && requestedTalk === selectedTalk;
  const similarRecommendations = useSimilarTalkRecommendations(
    liveRecommendationsEnabled ? selectedTalk : undefined,
    5,
  );
  const liveResults: Result[] = similarRecommendations.data?.items
    .filter(item => item.talk.id !== selectedTalk)
    .map(item => ({
      talk: toTalk(item.talk),
      why: item.reason,
      matched: item.matchedTopics,
    })) ?? [];

  const personalizedTopics = selectedTopics ?? savedInterests;
  const currentInterestKey = useMemo(() => JSON.stringify(mapInterestLabels(personalizedTopics).interests), [personalizedTopics]);
  const mappedInterests = useMemo(() => mapInterestLabels(personalizedTopics), [personalizedTopics]);
  const interestResults: Result[] = interestRecommendations.data?.items.map(item => ({
    talk: toTalk(item.talk),
    why: item.reason,
    matched: item.matchedTopics,
    score: item.score,
  })) ?? [];
  const clearInterestResponse = () => {
    interestRecommendations.reset();
    setInterestRequestKey("");
  };
  const toggleTopic = (topic: string) => {
    setSelectedTopics(current => {
      const selection = current ?? savedInterests;
      return selection.includes(topic) ? selection.filter(item => item !== topic) : [...selection, topic];
    });
    setResults(null);
    setNotice("");
    clearInterestResponse();
  };

  useEffect(() => {
    setResults(null);
    setNotice("");
    clearInterestResponse();
  // Saved preferences are hydrated and synchronized by the shared persisted-state hook.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentInterestKey]);

  const generate = () => {
    if (mode === "talk") {
      if (!selectedTalk) {
        setRequestedTalk("");
        setNotice("Choose a talk to get started.");
        return;
      }
      setResults(null);
      setRequestedTalk(selectedTalk);
      setNotice("");
      return;
    }
    if (mode === "interests") {
      setResults(null);
      setNotice("");
      if (mappedInterests.unsupported.length) {
        clearInterestResponse();
        setNotice(`These saved interests are not supported yet: ${mappedInterests.unsupported.join(", ")}. Choose supported topics to continue.`);
        return;
      }
      if (!mappedInterests.interests.length) {
        clearInterestResponse();
        setNotice("Choose one or more supported topics, or save interests on My Interests, to get started.");
        return;
      }
      interestRecommendations.reset();
      setInterestRequestKey(currentInterestKey);
      void interestRecommendations.mutateAsync({ interests: mappedInterests.interests, limit: count }).catch(() => {
        // The mutation state renders the shared API error message below.
      });
      return;
    }
    const source = mode === "hybrid" ? talks.find(talk => talk.id === selectedHybridTalk) : undefined;
    const interests = personalizedTopics;
    if (!interests.length) {
      setResults(null);
      setNotice("Choose one or more topics to get started.");
      return;
    }
    const ranked = talks.filter(talk => talk.id !== source?.id).map(talk => {
      const matched = talk.topics.filter(topic => interests.includes(topic));
      const rank = matched.length + (source && talk.topics.some(topic => source.topics.includes(topic)) ? 1 : 0);
      return { talk, matched, rank };
    }).filter(item => item.rank > 0).sort((a, b) => b.rank - a.rank || a.talk.title.localeCompare(b.talk.title));
    const chosen = ranked.slice(0, count);
    setResults(chosen.map(({ talk, matched }) => {
      const reasons = matched.length ? matched : source?.topics.filter(topic => talk.topics.includes(topic)) ?? [];
      const why = source
        ? `Connected to “${source.title}” through ${reasons.length ? reasons.join(" and ") : "a shared interest"}.`
        : `A match for your interest${reasons.length === 1 ? "" : "s"} in ${reasons.join(" and ")}.`;
      return { talk, why, matched: reasons };
    }));
    setNotice("");
  };

  const liveErrorMessage = similarRecommendations.error instanceof ApiError && similarRecommendations.error.status === 404
    ? "That talk was not found in the catalog. Choose another talk."
    : getApiErrorMessage(similarRecommendations.error);

  const renderResults = (items: Result[], live = false, interestBased = false) => <>
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-semibold uppercase text-primary">Made for your curiosity</p><h2 className="mt-2 text-2xl font-semibold">Your recommended TED Talks</h2></div><p className="text-sm text-muted-foreground">{items.length} {items.length === 1 ? "talk" : "talks"}</p></div>
    <div className="divide-y divide-border border-y border-border">{items.length ? items.map(({ talk, why, matched, score }) => <article key={talk.id} className="grid gap-4 py-5 sm:grid-cols-[144px_1fr_auto] sm:items-center"><div className="relative aspect-video w-full overflow-hidden bg-muted sm:w-36"><TalkImage talk={talk} className="size-full object-cover object-center" /></div><div className="min-w-0"><p className="text-[11px] font-semibold uppercase text-primary">{matched.length ? `Shares ${matched.join(" · ")}` : "A related idea"}</p><h3 className="mt-1 text-lg font-semibold">{talk.title}</h3><p className="mt-1 text-sm text-muted-foreground">{talk.speaker} <span className="px-1">·</span> {formatTalkDuration(talk.duration)} min{talk.year === null ? "" : ` · ${talk.year}`}</p>{score !== undefined && <><p className="mt-2 text-sm leading-5 text-muted-foreground">{talk.description}</p><div aria-label="Talk topics" className="mt-3 flex flex-wrap gap-1.5">{talk.topics.map(topic => <span key={topic} className="bg-muted px-2 py-1 text-[10px] font-medium text-muted-foreground">{topic}</span>)}</div></>}<p className="mt-2 text-sm leading-5 text-muted-foreground">{why}</p>{score !== undefined && <p className="mt-1 text-xs text-muted-foreground">Recommendation score: {score.toFixed(3)}</p>}<a href={talk.tedUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-primary">Watch on TED <ArrowRight className="size-4" /></a></div><Button type="button" variant="outline" size="icon" aria-label={saved.includes(talk.id) ? `Remove ${talk.title} from saved talks` : `Save ${talk.title}`} aria-pressed={saved.includes(talk.id)} disabled={!bookmarksReady} onClick={() => toggle(talk.id)}>{saved.includes(talk.id) ? <Bookmark className="fill-primary text-primary" /> : <Bookmark />}</Button></article>) : <div className="py-10 text-sm text-muted-foreground">{live ? "No similar talks were found for this selection." : interestBased ? "No TED Talks matched these interests. Try another topic." : "No related talks were found in this small sample. Try another topic."}</div>}</div>
    {!live && !interestBased && <p className="mt-4 text-xs leading-5 text-muted-foreground">These are sample, topic-based suggestions for this prototype—not live machine-learning recommendations.</p>}
  </>;

  return <AppShell><div className="mx-auto max-w-[1180px] px-5 py-12 md:px-8 md:py-16">
    <PageHeading eyebrow="A good place to follow an idea" title="Discover talks picked for your interests" description="Tell us what inspires you, and explore talks that match your curiosity." />

    <div role="tablist" aria-label="Recommendation approach" className="flex flex-wrap border-b border-border">{modes.map(item => <Button key={item.id} type="button" role="tab" aria-selected={mode === item.id} variant="ghost" onClick={() => { setMode(item.id); setRequestedTalk(""); setResults(null); setNotice(""); clearInterestResponse(); }} className={`h-11 rounded-none border-b-2 px-4 text-sm ${mode === item.id ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`}>{item.label}</Button>)}</div>

    <section className="grid gap-8 py-8 md:grid-cols-[.8fr_1.2fr] md:gap-14">
      <div><div className="flex items-center gap-3"><Mark icon={mode === "talk" ? "heart" : mode === "interests" ? "idea" : "sparkles"} /><div><p className="text-xs font-semibold uppercase text-primary">{mode === "talk" ? "Start with a favourite" : mode === "interests" ? "Follow your curiosity" : "Connect the dots"}</p><h2 className="mt-1 text-[22px] font-semibold">{mode === "talk" ? "Start with a talk you love" : mode === "interests" ? "Explore your favourite topics" : "Get smarter recommendations"}</h2></div></div>
        <p className="mt-4 text-sm leading-6 text-muted-foreground">{mode === "talk" ? "Choose a TED Talk you've enjoyed, and find other talks with related ideas." : mode === "interests" ? "Pick a few topics and discover talks connected to what matters to you." : "Combine a favourite talk with the topics you care about for a more personal starting point."}</p>
      </div>
      <div className="min-w-0 border-y border-border py-5">
        {mode === "talk" && <div className="mb-5"><TalkPicker label="Choose a TED Talk" value={selectedTalk} availableTalks={talkCatalog.data?.items.map(toTalk) ?? []} searchValue={talkSearch} onSearchChange={value => { setTalkSearch(value); setSelectedTalk(""); setRequestedTalk(""); setResults(null); setNotice(""); }} onChange={value => { setSelectedTalk(value); setRequestedTalk(""); setResults(null); setNotice(""); }} />{talkCatalog.isPending && <p role="status" className="mt-2 text-xs text-muted-foreground">Loading talks…</p>}{talkCatalog.isError && <p role="alert" className="mt-2 text-xs text-destructive">Could not load talks: {getApiErrorMessage(talkCatalog.error)}</p>}{talkCatalog.data && talkCatalog.data.total > talkCatalog.data.items.length && <p className="mt-2 text-xs text-muted-foreground">Showing {talkCatalog.data.items.length} of {talkCatalog.data.total} talks. Search to find a specific talk.</p>}{talkCatalog.isSuccess && !talkCatalog.data.items.length && <p className="mt-2 text-xs text-muted-foreground">No talks match that search.</p>}</div>}
        {mode === "hybrid" && <div className="mb-5"><TalkPicker label="A talk you've liked" value={selectedHybridTalk} onChange={value => { setSelectedHybridTalk(value); setResults(null); setNotice(""); }} /></div>}
        {mode !== "talk" && <div><div className="mb-2 flex flex-wrap items-baseline justify-between gap-2"><span className="text-sm font-medium">Choose topics</span>{selectedTopics !== null && <button type="button" onClick={() => setSelectedTopics(null)} className="text-xs font-medium text-primary">Use my saved interests</button>}</div><TopicChips selected={personalizedTopics} onToggle={toggleTopic} compact /></div>}
        {mode !== "talk" && <label className="mt-5 block max-w-[220px] text-sm font-medium">Number of talks<span className="mt-2 block"><select aria-label="Number of recommended talks" value={count} onChange={event => { setCount(Number(event.target.value)); setResults(null); clearInterestResponse(); }} className="h-10 w-full border border-input bg-background px-3 text-sm"><option value={5}>5 talks</option><option value={10}>10 talks</option><option value={15}>15 talks</option></select></span></label>}
        <div className="mt-6"><Button type="button" onClick={generate} disabled={mode === "interests" && interestRecommendations.isPending} className="h-11 rounded-sm px-5">{mode === "talk" ? "Find similar talks" : mode === "interests" ? "Find talks for me" : "Generate recommendations"} <ArrowRight /></Button>{notice && <p role="alert" className="mt-3 text-sm text-destructive">{notice}</p>}{mode === "interests" && mappedInterests.unsupported.length > 0 && !notice && <p role="status" className="mt-3 text-sm text-muted-foreground">Some saved interests are unsupported. Choose supported topics to request recommendations.</p>}</div>
      </div>
    </section>

    <section className="border-t border-border pt-8" aria-live="polite">
      {mode === "talk" && !selectedTalk && <div className="flex items-start gap-3 py-3"><Sparkles className="mt-0.5 size-5 shrink-0 text-primary" /><div><h2 className="text-lg font-semibold">A little inspiration is waiting</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Choose a TED Talk above to request live TF-IDF recommendations.</p></div></div>}
      {mode === "talk" && selectedTalk && !liveRecommendationsEnabled && <div className="flex items-start gap-3 py-3"><Sparkles className="mt-0.5 size-5 shrink-0 text-primary" /><div><h2 className="text-lg font-semibold">Your talk is ready</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Choose “Find similar talks” to see real recommendations from the TEDWise catalog.</p></div></div>}
      {mode === "talk" && liveRecommendationsEnabled && similarRecommendations.isPending && <p role="status" className="py-3 text-sm text-muted-foreground">Finding similar TED Talks with TF-IDF…</p>}
      {mode === "talk" && liveRecommendationsEnabled && similarRecommendations.isError && <p role="alert" className="py-3 text-sm text-destructive">Recommendations are unavailable. {liveErrorMessage}</p>}
      {mode === "talk" && liveRecommendationsEnabled && similarRecommendations.isSuccess && renderResults(liveResults, true)}
      {mode === "interests" && !personalizedTopics.length && interestsReady && <p role="status" className="py-3 text-sm text-muted-foreground">No interests saved yet. Choose topics above or add them on My Interests to get recommendations.</p>}
      {mode === "interests" && interestRequestKey === currentInterestKey && interestRecommendations.isPending && <p role="status" className="py-3 text-sm text-muted-foreground">Finding TED Talks for your interests with TF-IDF…</p>}
      {mode === "interests" && interestRequestKey === currentInterestKey && interestRecommendations.isError && <p role="alert" className="py-3 text-sm text-destructive">Recommendations are unavailable. {getApiErrorMessage(interestRecommendations.error)}</p>}
      {mode === "interests" && interestRequestKey === currentInterestKey && interestRecommendations.isSuccess && renderResults(interestResults, false, true)}
      {mode === "hybrid" && !results && <div className="flex items-start gap-3 py-3"><Sparkles className="mt-0.5 size-5 shrink-0 text-primary" /><div><h2 className="text-lg font-semibold">A little inspiration is waiting</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Choose a few topics above. We'll use the sample collection to surface talks that share those themes.</p></div></div>}
      {mode === "hybrid" && results !== null && renderResults(results)}
    </section>
  </div></AppShell>;
}
