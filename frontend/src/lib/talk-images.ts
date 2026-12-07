import educationIllustration from "@/assets/talk-education.svg";
import generalIllustration from "@/assets/talk-general.svg";
import leadershipIllustration from "@/assets/talk-leadership.svg";
import psychologyIllustration from "@/assets/talk-psychology.svg";
import scienceIllustration from "@/assets/talk-science.svg";
import technologyIllustration from "@/assets/talk-technology.svg";

export const TALK_IMAGE_CATEGORIES = [
  "education",
  "technology",
  "psychology",
  "leadership",
  "science",
  "general",
] as const;

export type TalkImageCategory = (typeof TALK_IMAGE_CATEGORIES)[number];

export const categoryIllustrations: Record<TalkImageCategory, string> = {
  education: educationIllustration,
  technology: technologyIllustration,
  psychology: psychologyIllustration,
  leadership: leadershipIllustration,
  science: scienceIllustration,
  general: generalIllustration,
};

type TalkImageMetadata = {
  title?: string | null;
  description?: string | null;
  topics?: readonly string[] | null;
};

const categoryTerms: Record<Exclude<TalkImageCategory, "general">, readonly string[]> = {
  education: [
    "education", "educational", "learning", "school", "schools", "teaching", "teacher",
    "student", "students", "classroom", "pedagogy", "university", "universities",
  ],
  technology: [
    "technology", "technologies", "tech", "artificial intelligence", "ai", "machine learning",
    "computer", "computing", "robot", "robotics", "software", "internet", "digital",
    "innovation", "engineering",
  ],
  psychology: [
    "psychology", "psychological", "mental health", "behavior", "behaviour", "cognitive",
    "emotion", "emotions", "neuroscience", "happiness", "wellbeing", "well being",
    "personal growth", "vulnerability", "mindfulness",
  ],
  leadership: [
    "leadership", "leader", "leaders", "management", "manager", "business", "entrepreneur",
    "entrepreneurship", "organization", "organizations", "organisation", "organisations",
  ],
  science: [
    "science", "scientific", "research", "biology", "physics", "chemistry", "climate",
    "environment", "space", "astronomy", "medicine", "health", "nature", "evolution",
  ],
};

const tieBreakOrder: readonly Exclude<TalkImageCategory, "general">[] = [
  "education",
  "technology",
  "psychology",
  "leadership",
  "science",
];

function normalize(value: string): string {
  return value
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function containsTerm(text: string, term: string): boolean {
  const normalizedText = ` ${normalize(text)} `;
  const normalizedTerm = ` ${normalize(term)} `;
  return normalizedText.includes(normalizedTerm);
}

function matchedTerms(text: string, terms: readonly string[]): number {
  return terms.reduce((total, term) => total + Number(containsTerm(text, term)), 0);
}

/**
 * Selects category art from topic tags first, then title and description.
 * Fixed category order makes equal scores deterministic; speaker names are ignored.
 */
export function selectTalkImageCategory(talk: TalkImageMetadata): TalkImageCategory {
  const title = talk.title ?? "";
  const description = talk.description ?? "";
  const topics = talk.topics ?? [];

  let selected: Exclude<TalkImageCategory, "general"> | undefined;
  let selectedScore: readonly [number, number, number] = [0, 0, 0];

  for (const category of tieBreakOrder) {
    const terms = categoryTerms[category];
    const topicHits = topics.filter(topic => matchedTerms(topic, terms) > 0).length;
    const titleHits = matchedTerms(title, terms);
    const descriptionHits = matchedTerms(description, terms);
    const score = [topicHits, titleHits, descriptionHits] as const;

    if (
      score[0] > selectedScore[0] ||
      (score[0] === selectedScore[0] && score[1] > selectedScore[1]) ||
      (score[0] === selectedScore[0] && score[1] === selectedScore[1] && score[2] > selectedScore[2])
    ) {
      selected = category;
      selectedScore = score;
    }
  }

  return selected && selectedScore.some(value => value > 0) ? selected : "general";
}
