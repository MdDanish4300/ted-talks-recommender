import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatTalkDuration } from "@/data/talks";
import {
  AppShell,
  SearchField,
  SectionIntro,
  TalkCard,
  TalkImage,
  TopicChips,
  useSavedTalks,
} from "@/components/tedwise-ui";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { isStringArray, usePersistedState } from "@/hooks/use-persisted-state";
import { getApiErrorMessage } from "@/lib/api/client";
import { toTalk } from "@/lib/api/catalog";
import { mapInterestLabels } from "@/lib/api/interests";
import {
  useCatalogFacets,
  useFeaturedTalk,
  useInterestRecommendations,
  useTalks,
} from "@/lib/api/queries";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "TEDWise — Discover Ideas Worth Spreading" },
      {
        name: "description",
        content:
          "Explore inspiring TED Talks, uncover new perspectives, and find ideas that match your curiosity.",
      },
      { property: "og:title", content: "TEDWise — Discover Ideas Worth Spreading" },
      {
        property: "og:description",
        content:
          "Explore inspiring TED Talks, uncover new perspectives, and find ideas that match your curiosity.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HomePage,
});

function HomePage() {
  const [query, setQuery] = useState("");
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [savedInterests, , interestsReady] = usePersistedState<string[]>(
    "tedwise-interests",
    [],
    isStringArray,
    true,
  );
  const { saved, toggle, ready } = useSavedTalks();
  const debouncedQuery = useDebouncedValue(query.trim());
  const params = useMemo(
    () => ({
      page: 1,
      page_size: 4,
      ...(debouncedQuery ? { q: debouncedQuery } : {}),
      ...(selectedTopics.length ? { topic: selectedTopics } : {}),
    }),
    [debouncedQuery, selectedTopics],
  );
  const catalog = useTalks(params);
  const featuredCatalog = useFeaturedTalk();
  const facets = useCatalogFacets();
  const {
    data: recommendationData,
    error: recommendationError,
    isError: recommendationFailed,
    isPending: recommendationsPending,
    isSuccess: recommendationsLoaded,
    mutate: requestRecommendations,
  } = useInterestRecommendations();
  const lastRequestedKey = useRef("");
  const mappedInterests = useMemo(() => mapInterestLabels(savedInterests), [savedInterests]);
  const interestKey = JSON.stringify(mappedInterests.interests);

  useEffect(() => {
    if (
      !interestsReady ||
      !mappedInterests.interests.length ||
      mappedInterests.unsupported.length ||
      lastRequestedKey.current === interestKey
    )
      return;
    lastRequestedKey.current = interestKey;
    requestRecommendations({ interests: mappedInterests.interests, limit: 4 });
  }, [interestsReady, interestKey, mappedInterests, requestRecommendations]);

  const talks = catalog.data?.items.map(toTalk) ?? [];
  const featuredSummary = featuredCatalog.data?.items.find(
    (talk) =>
      Boolean(talk.id.trim() && talk.title.trim() && talk.speaker.trim()) &&
      Number.isFinite(talk.duration) &&
      talk.duration > 0,
  );
  const featuredTalk = featuredSummary ? toTalk(featuredSummary) : undefined;
  const featuredTalkEmpty = featuredCatalog.isSuccess && !featuredTalk;
  const recommendations = recommendationData?.items.map((item) => toTalk(item.talk)) ?? [];
  const toggleTopic = (topic: string) =>
    setSelectedTopics((current) =>
      current.includes(topic) ? current.filter((item) => item !== topic) : [...current, topic],
    );
  const hasFilters = Boolean(query.trim() || selectedTopics.length);

  return (
    <AppShell>
      <section className="border-b border-border bg-background">
        <div className="mx-auto grid max-w-[1320px] items-center gap-9 px-5 py-9 sm:gap-10 md:px-8 md:py-12 lg:grid-cols-[minmax(0,.92fr)_minmax(0,1.08fr)] lg:gap-10 xl:min-h-[636px] xl:gap-14 xl:py-14">
          <div className="max-w-xl">
            <p className="mb-5 text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
              A personal guide to TED Talks
            </p>
            <h1 className="max-w-[9ch] font-serif text-[clamp(2.7rem,5.2vw,4rem)] font-medium leading-[0.98] tracking-tight">
              <span className="block">Discover</span>
              <span className="block">ideas <span className="text-primary">worth</span></span>
              <span className="block text-primary">spreading.</span>
            </h1>
            <p className="mt-5 max-w-[500px] text-sm leading-6 text-muted-foreground">
              Explore talks, follow the subjects that interest you, and find a new perspective
              for your next moment of curiosity.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link to="/explore">
                <Button size="sm" className="h-11 rounded-sm px-5">
                  Explore TED Talks <ArrowRight />
                </Button>
              </Link>
              <Link to="/interests">
                <Button size="sm" variant="outline" className="h-11 rounded-sm px-5">
                  Get recommendations <ArrowUpRight />
                </Button>
              </Link>
            </div>
            <div className="mt-4 max-w-[560px]">
              <SearchField
                value={query}
                onChange={setQuery}
                placeholder="Search by talk, speaker or topic"
                className="[&_input]:h-11 [&_input]:bg-background [&_input]:shadow-none [&_input]:focus-visible:ring-2 [&_input]:focus-visible:ring-primary/30"
              />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
              <span>Try</span>
              {["Creativity", "Leadership", "Psychology"].map((suggestion, index) => (
                <span key={suggestion} className="inline-flex items-center gap-2">
                  {index > 0 && <span aria-hidden="true">·</span>}
                  <button
                    type="button"
                    onClick={() => setQuery(suggestion)}
                    className="rounded-sm underline-offset-2 hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {suggestion}
                  </button>
                </span>
              ))}
            </div>
          </div>

          <article className="mx-auto w-full max-w-[680px] border border-border bg-card lg:ml-auto">
            <div className="relative aspect-video overflow-hidden bg-muted">
              <TalkImage
                talk={featuredTalk ?? null}
                loading="eager"
                priority
                className="size-full object-cover object-center"
              />
            </div>
            <div className="p-4 sm:p-5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-primary">
                Featured talk
              </p>
              <div className="mt-1 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <h2 className="font-serif text-xl leading-snug">
                    {featuredTalk?.title ??
                      (featuredCatalog.isPending
                        ? "Loading a TED Talk…"
                        : featuredCatalog.isError
                          ? "Featured talk unavailable"
                          : "No TED Talks available")}
                  </h2>
                  <p
                    className="mt-1 text-xs text-muted-foreground"
                    role={featuredCatalog.isError ? "alert" : undefined}
                  >
                    {featuredTalk
                      ? `${featuredTalk.speaker} · ${formatTalkDuration(featuredTalk.duration)} min`
                      : featuredCatalog.isPending
                        ? "Loading a featured talk from the catalog…"
                        : featuredCatalog.isError
                          ? getApiErrorMessage(featuredCatalog.error)
                          : featuredTalkEmpty
                            ? "The catalog returned no valid talks."
                            : "Explore the TED Talks catalog"}
                  </p>
                </div>
                {featuredTalk && (
                  <Link
                    to="/talks/$talkId"
                    params={{ talkId: featuredTalk.id }}
                    className="inline-flex w-fit shrink-0 items-center gap-2 border border-border px-3 py-2 text-xs font-medium hover:border-primary hover:text-primary"
                  >
                    View talk <ArrowRight className="size-3.5" />
                  </Link>
                )}
              </div>
            </div>
          </article>
        </div>
      </section>

      <section className="border-b border-border bg-background">
        <div className="mx-auto max-w-[1320px] px-5 py-12 md:px-8 md:py-14">
          <SectionIntro
            eyebrow="Find your thread"
            title="Explore what interests you"
            description="Start with a topic and discover ideas worth exploring."
          />
          <div className="mt-6">
            {facets.isPending ? (
              <p role="status" className="text-sm text-muted-foreground">
                Loading topics…
              </p>
            ) : facets.isError ? (
              <p role="alert" className="text-sm text-destructive">
                {getApiErrorMessage(facets.error)}
              </p>
            ) : (
              <TopicChips
                selected={selectedTopics}
                onToggle={toggleTopic}
                compact
                availableTopics={facets.data.topics}
              />
            )}
          </div>
          <div className="mt-6">
            <Link
              to="/interests"
              className="inline-flex items-center gap-2 text-sm font-semibold text-primary"
            >
              Choose your interests <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1320px] px-5 py-12 md:px-8 md:py-16">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <SectionIntro
            eyebrow="Selected from the catalog"
            title={hasFilters ? "Talks matching your search" : "Ideas that caught your eye"}
            description={
              hasFilters
                ? "Explore talks that match your search or selected topics."
                : "A selection of inspiring ideas and perspectives."
            }
          />
          <Link
            to="/explore"
            className="inline-flex items-center gap-2 pb-1 text-sm font-semibold text-primary"
          >
            Explore all talks <ArrowRight className="size-4" />
          </Link>
        </div>
        {catalog.isPending && (
          <p role="status" className="mt-8 text-sm text-muted-foreground">
            Loading TED Talks…
          </p>
        )}
        {catalog.isError && (
          <p role="alert" className="mt-8 text-sm text-destructive">
            {getApiErrorMessage(catalog.error)}
          </p>
        )}
        <div className="mt-7 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {talks.map((talk) => (
            <TalkCard
              key={talk.id}
              talk={talk}
              saved={saved.includes(talk.id)}
              onSave={() => toggle(talk.id)}
              bookmarkDisabled={!ready}
              variant="compact"
            />
          ))}
        </div>
        {catalog.isSuccess && !talks.length && (
          <p className="mt-8 text-sm text-muted-foreground">
            No talks match those words yet. Try another search.
          </p>
        )}
      </section>

      <section className="border-y border-border bg-background">
        <div className="mx-auto grid max-w-[1320px] gap-8 px-5 py-12 md:grid-cols-[minmax(0,.85fr)_minmax(0,1.15fr)] md:items-center md:px-8 md:py-16">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-primary">
              A more personal way to explore
            </p>
            <h2 className="mt-2 max-w-md text-[26px] font-semibold leading-tight tracking-tight md:text-[32px]">
              Follow the ideas that move you.
            </h2>
            <p className="mt-3 max-w-lg text-sm leading-6 text-muted-foreground">
              A few interests are all it takes to make the next great talk easier to find.
            </p>
          </div>
          <ol className="grid gap-5 sm:grid-cols-3">
            {[
              ["01", "Choose your interests", "Tell us what you’re curious about."],
              ["02", "Find your next talk", "Explore ideas connected to what you love."],
              ["03", "Keep discovering", "Save talks and let curiosity lead."],
            ].map(([number, title, description]) => (
              <li key={number} className="border-t border-border pt-3">
                <span className="text-[10px] font-semibold text-primary">{number}</span>
                <h3 className="mt-2 text-sm font-semibold">{title}</h3>
                <p className="mt-2 text-xs leading-5 text-muted-foreground">{description}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="border-y border-border bg-muted/25">
        <div className="mx-auto max-w-[1320px] px-5 py-12 md:px-8 md:py-16">
          <div className="flex flex-wrap items-end justify-between gap-5">
            <SectionIntro
              eyebrow="Guided by your interests"
              title="Recommended for You"
              description="Talks selected by TEDWise from the topics you have saved."
            />
            <Link
              to="/recommendations"
              className="inline-flex items-center gap-2 pb-1 text-sm font-semibold text-primary"
            >
              All recommendations <ArrowRight className="size-4" />
            </Link>
          </div>
          {!interestsReady && (
            <p role="status" className="mt-7 text-sm text-muted-foreground">
              Checking your saved interests…
            </p>
          )}
          {interestsReady && !mappedInterests.interests.length && (
            <div className="mt-7 flex flex-col items-start gap-4 border border-border bg-background p-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm leading-6 text-muted-foreground">
                Choose a few interests to see personalized TED Talk recommendations here.
              </p>
              <Link to="/interests">
                <Button variant="outline" className="rounded-sm">
                  Choose interests <ArrowRight />
                </Button>
              </Link>
            </div>
          )}
          {recommendationsPending && mappedInterests.interests.length > 0 && (
            <p role="status" className="mt-7 text-sm text-muted-foreground">
              Finding talks for your interests…
            </p>
          )}
          {recommendationFailed && (
            <p role="alert" className="mt-7 text-sm text-destructive">
              Recommendations are unavailable. {getApiErrorMessage(recommendationError)}
            </p>
          )}
          {recommendationsLoaded && !recommendations.length && (
            <p className="mt-7 text-sm text-muted-foreground">
              No TED Talks matched those interests. Try another topic.
            </p>
          )}
          {recommendations.length > 0 && (
            <div className="mt-7 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {recommendations.map((talk) => (
                <TalkCard
                  key={talk.id}
                  talk={talk}
                  saved={saved.includes(talk.id)}
                  onSave={() => toggle(talk.id)}
                  bookmarkDisabled={!ready}
                  variant="compact"
                />
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="mx-auto flex max-w-[1320px] flex-col gap-6 px-5 py-12 md:flex-row md:items-center md:justify-between md:px-8 md:py-16">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">
            Keep following your curiosity
          </p>
          <h2 className="mt-3 max-w-xl font-serif text-[32px] leading-tight md:text-[40px]">
            Your next big idea is one talk away.
          </h2>
        </div>
        <Link to="/recommendations">
          <Button size="lg" className="h-12 rounded-sm px-6">
            Find my next talk <ArrowUpRight />
          </Button>
        </Link>
      </section>
    </AppShell>
  );
}
