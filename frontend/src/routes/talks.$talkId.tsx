import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppShell, TalkImage, useSavedTalks } from "@/components/tedwise-ui";
import { formatTalkDuration } from "@/data/talks";
import { getApiErrorMessage } from "@/lib/api/client";
import { toTalk } from "@/lib/api/catalog";
import { ApiError } from "@/lib/api/client";
import { useTalk } from "@/lib/api/queries";

export const Route = createFileRoute("/talks/$talkId")({
  head: () => ({ meta: [
    { title: "Talk Details | TEDWise" },
    { name: "description", content: "Talk details from the TEDWise catalog." },
  ] }),
  component: TalkDetailsPage,
});

function TalkDetailsPage() {
  const { talkId } = Route.useParams();
  const talkQuery = useTalk(talkId);
  const { saved, toggle, ready } = useSavedTalks();

  if (talkQuery.isPending) return <AppShell><div role="status" className="mx-auto max-w-[1180px] px-5 py-16 md:px-8">Loading talk details…</div></AppShell>;

  if (talkQuery.isError) {
    const notFound = talkQuery.error instanceof ApiError && talkQuery.error.status === 404;
    return <AppShell><div className="mx-auto max-w-[1180px] px-5 py-16 md:px-8"><p className="text-xs font-semibold uppercase text-primary">Talk details</p><h1 className="mt-3 text-3xl font-semibold">{notFound ? "Talk not found" : "Talk details are unavailable"}</h1><p role="alert" className="mt-3 text-sm leading-6 text-muted-foreground">{notFound ? "This talk is not available in the TEDWise catalog." : getApiErrorMessage(talkQuery.error)}</p><Button asChild variant="outline" className="mt-6"><Link to="/explore"><ArrowLeft /> Back to Explore</Link></Button></div></AppShell>;
  }

  const talk = toTalk(talkQuery.data);
  const isSaved = saved.includes(talk.id);

  return <AppShell><article className="mx-auto max-w-[1180px] px-5 py-10 md:px-8 md:py-14">
    <Link to="/explore" className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-primary"><ArrowLeft className="size-4" /> Back to Explore</Link>
    <div className="mt-7 grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(300px,.85fr)] md:items-start md:gap-12">
      <div className="order-2 min-w-0 md:order-1"><p className="text-xs font-semibold uppercase text-primary">TED Talk{talk.year == null ? "" : ` · ${talk.year}`}</p><h1 className="mt-3 text-3xl font-semibold leading-tight md:text-4xl">{talk.title}</h1><p className="mt-3 text-lg text-muted-foreground">{talk.speaker}</p>{Number.isFinite(talk.duration) && talk.duration > 0 && <p className="mt-3 text-sm text-muted-foreground">{formatTalkDuration(talk.duration)} min</p>}
        {talk.description?.trim() && <section className="mt-8"><h2 className="text-lg font-semibold">About this talk</h2><p className="mt-3 whitespace-pre-line text-[15px] leading-7 text-muted-foreground">{talk.description}</p></section>}
        {talk.topics.length > 0 && <section className="mt-7"><h2 className="text-sm font-semibold">Topics</h2><div className="mt-3 flex flex-wrap gap-2">{talk.topics.map(topic => <span key={topic} className="bg-muted px-3 py-1.5 text-xs font-medium text-muted-foreground">{topic}</span>)}</div></section>}
        <div className="mt-8 flex flex-wrap gap-3">{talk.tedUrl && <Button asChild className="rounded-sm"><a href={talk.tedUrl} target="_blank" rel="noreferrer">Watch on TED <ArrowUpRight /></a></Button>}<Button type="button" variant="outline" className="rounded-sm" aria-pressed={isSaved} disabled={!ready} onClick={() => toggle(talk.id)}>{isSaved ? "Remove bookmark" : "Bookmark talk"}</Button></div>
      </div>
      <div className="relative order-1 aspect-video overflow-hidden bg-muted md:order-2"><TalkImage talk={talk} className="size-full object-cover object-center" /></div>
    </div>
  </article></AppShell>;
}
