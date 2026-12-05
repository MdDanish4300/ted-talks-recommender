import { createFileRoute } from "@tanstack/react-router";
import { Check, RotateCcw, Save } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { AppShell, PageHeading, TopicChips } from "@/components/tedwise-ui";
import { topics } from "@/data/talks";
import { isStringArray, usePersistedState } from "@/hooks/use-persisted-state";

export const Route = createFileRoute("/interests")({
  head: () => ({ meta: [
    { title: "My Interests | TEDWise" },
    { name: "description", content: "Choose the topics you enjoy exploring and shape your TEDWise discovery experience." },
    { property: "og:title", content: "My Interests | TEDWise" },
    { property: "og:description", content: "Choose the topics you enjoy exploring and shape your TEDWise discovery experience." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: InterestsPage,
});

function InterestsPage() {
  const [preferences, setPreferences, preferencesReady] = usePersistedState<string[]>("tedwise-interests", [], isStringArray, true);
  const [draft, setDraft] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  const [savedMessage, setSavedMessage] = useState(false);
  useEffect(() => { setDraft(preferences); setReady(true); }, [preferences]);
  const toggle = (topic: string) => { setDraft(current => current.includes(topic) ? current.filter(item => item !== topic) : [...current, topic]); setSavedMessage(false); };
  const save = () => { setPreferences(draft); setSavedMessage(true); };
  const clear = () => { setDraft([]); setSavedMessage(false); };
  return <AppShell><div className="mx-auto max-w-[1120px] px-5 py-12 md:px-8 md:py-16">
    <PageHeading eyebrow="Your curiosity, your way" title="What are you curious about?" description="Choose the topics you enjoy exploring. Your selections will help shape your discovery experience." />
    <section className="border-y border-border py-7"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold">Your topics</h2><p className="mt-1 text-sm text-muted-foreground">Select as many as you like.</p></div><span className="text-sm"><strong>{draft.length}</strong> selected</span></div>{topics.length ? <div className="mt-6"><TopicChips selected={draft} onToggle={toggle} /></div> : <p className="mt-6 text-sm text-muted-foreground">Topics are not available right now.</p>}{preferencesReady && preferences.length === 0 && <p className="mt-4 text-sm text-muted-foreground">No interests saved yet. Choose a few topics and save them to personalize recommendations.</p>}<div className="mt-8 flex flex-wrap items-center gap-3 border-t border-border pt-5"><Button type="button" onClick={save} disabled={!ready} className="rounded-sm"><Save /> Save preferences</Button><Button type="button" variant="ghost" onClick={clear} className="rounded-sm"><RotateCcw /> Clear all</Button>{savedMessage && <p role="status" className="flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-400"><Check className="size-4" /> Preferences saved</p>}</div></section>
    <div className="mt-8 grid gap-8 md:grid-cols-[1fr_auto] md:items-start"><p className="max-w-2xl text-sm leading-6 text-muted-foreground">Your choices stay on this device. You can update or clear them whenever your interests change.</p><span className="text-xs text-muted-foreground">{topics.length} topics to explore</span></div>
  </div></AppShell>;
}
