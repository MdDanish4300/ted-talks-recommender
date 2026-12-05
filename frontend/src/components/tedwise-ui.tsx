import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Bookmark,
  Check,
  ChevronDown,
  Compass,
  Heart,
  Lightbulb,
  Menu,
  Moon,
  Search,
  Sparkles,
  Sun,
  X,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatTalkDuration, talks, topics, type Talk } from "@/data/talks";
import { usePersistedState } from "@/hooks/use-persisted-state";
import { FALLBACK_TALK_IMAGE } from "@/lib/api/catalog";
import { categoryIllustrations, selectTalkImageCategory } from "@/lib/talk-images";

const navItems = [
  ["Explore", "/explore"],
  ["Recommendations", "/recommendations"],
  ["Interests", "/interests"],
  ["Bookmarks", "/bookmarks"],
  ["About", "/about"],
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const [theme, setTheme] = usePersistedState("tedwise-theme", "light");
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.style.colorScheme = theme;
  }, [theme]);
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur-sm">
        <div className="mx-auto flex h-[68px] max-w-[1320px] items-center justify-between px-5 md:px-8">
          <Link to="/" aria-label="TEDWise home" className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center bg-primary text-[11px] font-black text-primary-foreground">
              TW
            </span>
            <span className="text-[20px] font-semibold tracking-[0]">
              TED<span className="text-primary">Wise</span>
            </span>
          </Link>
          <nav aria-label="Main navigation" className="hidden items-center gap-1 lg:flex">
            {navItems.map(([label, to]) => (
              <Link
                key={to}
                to={to}
                activeProps={{ className: "bg-muted text-foreground" }}
                className="rounded-sm px-3 py-2 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
              >
                {label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              {theme === "dark" ? <Sun /> : <Moon />}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              aria-label={menuOpen ? "Close navigation" : "Open navigation"}
              onClick={() => setMenuOpen(!menuOpen)}
            >
              {menuOpen ? <X /> : <Menu />}
            </Button>
          </div>
        </div>
        {menuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="border-t border-border px-5 py-3 lg:hidden"
          >
            {navItems.map(([label, to]) => (
              <Link
                key={to}
                to={to}
                onClick={() => setMenuOpen(false)}
                activeProps={{ className: "text-primary" }}
                className="block py-3 text-sm font-medium text-muted-foreground"
              >
                {label}
              </Link>
            ))}
          </nav>
        )}
      </header>
      <main>{children}</main>
      <Footer />
    </div>
  );
}

export function Footer() {
  return (
    <footer className="border-t border-border bg-muted/35">
      <div className="mx-auto grid max-w-[1320px] gap-10 px-5 py-12 md:grid-cols-[1.5fr_1fr_1fr] md:px-8">
        <div>
          <Link to="/" className="flex w-fit items-center gap-2.5">
            <span className="flex size-8 items-center justify-center bg-primary text-[11px] font-black text-primary-foreground">
              TW
            </span>
            <span className="text-lg font-semibold">
              TED<span className="text-primary">Wise</span>
            </span>
          </Link>
          <p className="mt-4 max-w-sm text-sm leading-6 text-muted-foreground">
            Discover ideas worth spreading, one talk at a time.
          </p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase text-muted-foreground">Discover</p>
          <div className="mt-4 flex flex-col items-start gap-3">
            {navItems.slice(0, 4).map(([label, to]) => (
              <Link key={to} to={to} className="text-sm text-foreground/80 hover:text-primary">
                {label}
              </Link>
            ))}
          </div>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase text-muted-foreground">About the project</p>
          <Link
            to="/about"
            className="mt-4 inline-block text-sm text-foreground/80 hover:text-primary"
          >
            Infosys Springboard Internship 7.0
          </Link>
          <p className="mt-6 text-xs text-muted-foreground">
            An independent discovery prototype. TED talk titles and speakers belong to their
            respective owners.
          </p>
        </div>
      </div>
      <div className="border-t border-border">
        <div className="mx-auto max-w-[1320px] px-5 py-4 text-xs text-muted-foreground md:px-8">
          © 2026 TEDWise · Built for curious minds
        </div>
      </div>
    </footer>
  );
}

export function SectionIntro({
  eyebrow,
  title,
  description,
  className = "",
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  className?: string;
}) {
  return (
    <div className={className}>
      {eyebrow && <p className="mb-3 text-xs font-semibold uppercase text-primary">{eyebrow}</p>}
      <h2 className="text-[26px] font-semibold leading-tight tracking-[0] md:text-[32px]">
        {title}
      </h2>
      {description && (
        <p className="mt-3 max-w-2xl text-[15px] leading-7 text-muted-foreground">{description}</p>
      )}
    </div>
  );
}

export function PageHeading({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <div className="mb-10 max-w-3xl">
      <p className="mb-3 text-xs font-semibold uppercase text-primary">{eyebrow}</p>
      <h1 className="text-[36px] font-semibold leading-[1.12] tracking-[0] md:text-[46px]">
        {title}
      </h1>
      <p className="mt-4 text-[15px] leading-7 text-muted-foreground">{description}</p>
    </div>
  );
}

export function TalkImage({
  talk,
  className,
  alt,
  loading = "lazy",
  priority = false,
}: {
  talk?: Talk | null;
  className: string;
  alt?: string;
  loading?: "eager" | "lazy";
  priority?: boolean;
}) {
  const [failedSources, setFailedSources] = useState<string[]>([]);
  const [loadedSource, setLoadedSource] = useState<string | null>(null);
  const [fallbackFailed, setFallbackFailed] = useState(false);
  const configuredSource = talk?.image?.trim() ?? "";
  const attributedFallbackSource = talk?.fallbackImage?.trim() ?? "";
  const category = selectTalkImageCategory(talk ?? {});
  const categorySource = categoryIllustrations[category];
  const hasVerifiedTalkImage = Boolean(
    configuredSource &&
      configuredSource !== FALLBACK_TALK_IMAGE &&
      (talk?.imageCredit || talk?.imageSource === "ted-oembed"),
  );
  const useTalkImage = hasVerifiedTalkImage && !failedSources.includes(configuredSource);
  const useAttributedFallback =
    !useTalkImage &&
    Boolean(attributedFallbackSource) &&
    !failedSources.includes(attributedFallbackSource);
  const useCategoryImage =
    !useTalkImage && !useAttributedFallback && !failedSources.includes(categorySource);
  const src = useTalkImage
    ? configuredSource
    : useAttributedFallback
      ? attributedFallbackSource
      : useCategoryImage
        ? categorySource
        : FALLBACK_TALK_IMAGE;
  const sourceType =
    useTalkImage || useAttributedFallback ? "talk" : useCategoryImage ? "category" : "brand";
  useEffect(() => {
    setFailedSources([]);
    setLoadedSource(null);
    setFallbackFailed(false);
  }, [talk?.id, configuredSource, attributedFallbackSource, categorySource]);
  const isLoading = loadedSource !== src;
  const credit = useAttributedFallback ? talk?.fallbackImageCredit : talk?.imageCredit;
  const imageAlt =
    alt ??
    (sourceType === "talk"
      ? (credit?.alt ?? (talk ? `Talk image for ${talk.title}` : "TED Talk image"))
      : sourceType === "category"
        ? `Illustrative ${category} artwork`
        : "TEDWise branded fallback illustration");

  return (
    <>
      <span className="relative block size-full overflow-hidden bg-muted" aria-busy={isLoading}>
        {fallbackFailed ? (
          <span
            role="img"
            aria-label="TEDWise branded fallback illustration"
            className="flex size-full items-center justify-center bg-muted text-muted-foreground"
          >
            <span aria-hidden="true" className="flex items-center gap-2">
              <span className="flex size-9 items-center justify-center bg-primary text-xs font-black text-primary-foreground">
                TW
              </span>
              <span className="text-sm font-semibold tracking-tight">TEDWise</span>
            </span>
          </span>
        ) : (
          <>
            {isLoading && (
              <span aria-hidden="true" className="absolute inset-0 z-0 animate-pulse bg-muted" />
            )}
            <img
              src={src}
              onLoad={() => setLoadedSource(src)}
              onError={() => {
                if (src === FALLBACK_TALK_IMAGE) setFallbackFailed(true);
                else
                  setFailedSources((current) =>
                    current.includes(src) ? current : [...current, src],
                  );
              }}
              alt={imageAlt}
              width={1200}
              height={675}
              loading={loading}
              decoding="async"
              fetchPriority={priority ? "high" : "auto"}
              className={`${className} relative z-10 transition-opacity duration-300 ${isLoading ? "opacity-0" : "opacity-100"}`}
            />
          </>
        )}
        {credit && sourceType === "talk" && !fallbackFailed && (
          <span className="absolute bottom-2 right-2 z-20 inline-flex max-w-[calc(100%-1rem)] items-center gap-1.5 bg-black/75 px-2 py-1 text-[10px] leading-tight text-white">
            <a
              href={credit.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="truncate underline underline-offset-2"
            >
              Photo: Sebastiaan ter Burg (cropped)
            </a>
            <span aria-hidden="true">·</span>
            <a
              href={credit.licenseUrl}
              target="_blank"
              rel="noreferrer"
              className="shrink-0 underline underline-offset-2"
            >
              CC BY-SA 2.0
            </a>
          </span>
        )}
      </span>
    </>
  );
}

export function TopicChips({
  selected,
  onToggle,
  compact = false,
  availableTopics = topics,
}: {
  selected: string[];
  onToggle: (topic: string) => void;
  compact?: boolean;
  availableTopics?: string[];
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {availableTopics.map((topic, index) => {
        if (compact && index > 6) return null;
        const active = selected.includes(topic);
        return (
          <Button
            key={topic}
            type="button"
            size="sm"
            variant={active ? "default" : "outline"}
            aria-pressed={active}
            onClick={() => onToggle(topic)}
            className="h-9 rounded-sm px-3 text-[13px]"
          >
            {active && <Check />} {topic}
          </Button>
        );
      })}
    </div>
  );
}

export function TalkCard({
  talk,
  saved,
  onSave,
  selectedTopics = [],
  variant = "default",
  bookmarkDisabled = false,
}: {
  talk: Talk;
  saved: boolean;
  onSave: () => void;
  selectedTopics?: string[];
  variant?: "default" | "compact";
  bookmarkDisabled?: boolean;
}) {
  const visibleTopics = [...new Set([
    ...talk.topics.slice(0, 3),
    ...selectedTopics.filter((topic) => talk.topics.includes(topic)),
  ])];

  return (
    <article className="group flex h-full min-w-0 flex-col overflow-hidden border border-border bg-card transition-colors hover:border-primary/35">
      <div className="relative aspect-video overflow-hidden bg-muted">
        <TalkImage
          talk={talk}
          className="size-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.015]"
        />
        <span className="absolute bottom-3 left-3 z-20 bg-background/95 px-2 py-1 text-[11px] font-medium">
          {formatTalkDuration(talk.duration)} min
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={saved ? `Remove ${talk.title} from saved talks` : `Save ${talk.title}`}
          aria-pressed={saved}
          disabled={bookmarkDisabled}
          onClick={onSave}
          className="absolute right-2 top-2 z-20 bg-background/90 hover:bg-background"
        >
          {saved ? <Bookmark className="fill-primary text-primary" /> : <Bookmark />}
        </Button>
      </div>
      <div className="flex flex-1 flex-col p-4 md:p-5">
        <div className="mb-2 flex items-center gap-2 text-[11px] font-medium text-muted-foreground">
          <span className="text-primary">TED TALK</span>
          <span>·</span>
          <span>{talk.year ?? "Year unavailable"}</span>
        </div>
        <h3 className="text-[18px] font-semibold leading-snug">
          <Link
            to="/talks/$talkId"
            params={{ talkId: talk.id }}
            className="transition-colors hover:text-primary"
          >
            {talk.title}
          </Link>
        </h3>
        <p className="mt-1.5 text-[13px] text-muted-foreground">{talk.speaker}</p>
        {variant !== "compact" && (
          <p className="mt-3 line-clamp-2 text-[13px] leading-5 text-muted-foreground">
            {talk.description}
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-1.5">
          {visibleTopics.map((topic) => (
            <span
              key={topic}
              className="bg-muted px-2 py-1 text-[10px] font-medium text-muted-foreground"
            >
              {topic}
            </span>
          ))}
        </div>
        <a
          href={talk.tedUrl}
          target="_blank"
          rel="noreferrer"
          className="mt-auto flex items-center gap-1 pt-5 text-[13px] font-semibold text-primary"
        >
          Watch on TED <ArrowRight className="size-4" />
        </a>
      </div>
    </article>
  );
}

export function useSavedTalks() {
  const [saved, setSaved, ready] = usePersistedState<string[]>(
    "tedwise-saved-talks",
    [],
    (value) => Array.isArray(value) && value.every((item) => typeof item === "string"),
    true,
  );
  const toggle = (id: string) =>
    setSaved((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  return { saved, toggle, ready };
}

export function TalkGrid({
  items,
  selectedTopics = [],
  emptyTitle = "No talks found",
  emptyDescription = "Try another search or adjust your filters.",
  emptyAction,
  columns = "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
}: {
  items: Talk[];
  selectedTopics?: string[];
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  columns?: string;
}) {
  const { saved, toggle, ready } = useSavedTalks();
  if (!items.length)
    return (
      <div className="border border-dashed border-border py-16 text-center">
        <Compass className="mx-auto size-8 text-muted-foreground" />
        <h3 className="mt-4 text-lg font-semibold">{emptyTitle}</h3>
        <p className="mt-2 text-sm text-muted-foreground">{emptyDescription}</p>
        {emptyAction && <div className="mt-5">{emptyAction}</div>}
      </div>
    );
  return (
    <div className={`grid ${columns} gap-5`}>
      {items.map((talk) => (
        <TalkCard
          key={talk.id}
          talk={talk}
          selectedTopics={selectedTopics}
          saved={saved.includes(talk.id)}
          onSave={() => toggle(talk.id)}
          bookmarkDisabled={!ready}
        />
      ))}
    </div>
  );
}

export function SearchField({
  value,
  onChange,
  placeholder,
  className = "",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  className?: string;
}) {
  return (
    <div className={`relative ${className}`}>
      <Search className="absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="h-12 rounded-sm border-border bg-background pl-11 text-sm"
      />
    </div>
  );
}

export function TalkPicker({
  value,
  onChange,
  label = "Choose a talk",
  availableTalks = talks,
  searchValue,
  onSearchChange,
}: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  availableTalks?: Talk[];
  searchValue?: string;
  onSearchChange?: (value: string) => void;
}) {
  return (
    <div className="block">
      <span className="mb-2 block text-sm font-medium">{label}</span>
      {onSearchChange && (
        <div className="mb-3">
          <SearchField
            value={searchValue ?? ""}
            onChange={onSearchChange}
            placeholder="Search talks by title or speaker…"
          />
        </div>
      )}
      <span className="relative block">
        <select
          aria-label={label}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-11 w-full appearance-none border border-input bg-background px-3 pr-10 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="">Select a TED Talk…</option>
          {availableTalks.map((talk) => (
            <option key={talk.id} value={talk.id}>
              {talk.title} — {talk.speaker}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      </span>
    </div>
  );
}

export function Mark({ icon = "sparkles" }: { icon?: "sparkles" | "heart" | "idea" }) {
  const Icon = icon === "heart" ? Heart : icon === "idea" ? Lightbulb : Sparkles;
  return (
    <span className="flex size-10 shrink-0 items-center justify-center bg-primary/10 text-primary">
      <Icon className="size-5" />
    </span>
  );
}
