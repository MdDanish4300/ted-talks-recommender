import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, BookmarkX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppShell, PageHeading, TalkCard, useSavedTalks } from "@/components/tedwise-ui";
import { toTalk } from "@/lib/api/catalog";
import { useTalk } from "@/lib/api/queries";

export const Route = createFileRoute("/bookmarks")({
  head: () => ({ meta: [
    { title: "Your Bookmarks | TEDWise" },
    { name: "description", content: "Return to the TED Talks you have bookmarked." },
  ] }),
  component: BookmarksPage,
});

function BookmarkedTalk({ id, onRemove }: { id: string; onRemove: () => void }) {
  const talkQuery = useTalk(id);

  if (talkQuery.isPending) {
    return <div role="status" className="border border-border p-5 text-sm text-muted-foreground">Loading bookmarked talk…</div>;
  }

  if (talkQuery.isError) {
    const unavailableMessage = talkQuery.error instanceof Error ? talkQuery.error.message : "The catalog could not load this talk.";
    return <article className="flex flex-col justify-between gap-4 border border-border p-5 sm:flex-row sm:items-center">
      <div><h2 className="font-semibold">This talk is unavailable</h2><p className="mt-1 text-sm text-muted-foreground">{unavailableMessage}</p></div>
      <Button type="button" variant="outline" onClick={onRemove}><BookmarkX className="size-4" /> Remove bookmark</Button>
    </article>;
  }

  return <TalkCard talk={toTalk(talkQuery.data)} saved onSave={onRemove} />;
}

function BookmarksPage() {
  const { saved, toggle, ready } = useSavedTalks();

  return <AppShell><div className="mx-auto max-w-[1320px] px-5 py-12 md:px-8 md:py-16">
    <PageHeading eyebrow="Your collection" title="Bookmarked talks" description="The TED Talks you saved for another time." />
    {!ready ? <p role="status" className="text-sm text-muted-foreground">Loading bookmarks…</p> : saved.length ? <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">{saved.map(id => <BookmarkedTalk key={id} id={id} onRemove={() => toggle(id)} />)}</div> : <div className="border border-dashed border-border py-16 text-center"><BookmarkX className="mx-auto size-8 text-muted-foreground" /><h2 className="mt-4 text-lg font-semibold">No bookmarked talks yet</h2><p className="mt-2 text-sm text-muted-foreground">Save a talk from Home or Explore and it will appear here.</p><Button asChild className="mt-5 rounded-sm"><Link to="/explore">Explore TED Talks <ArrowRight /></Link></Button></div>}
  </div></AppShell>;
}
