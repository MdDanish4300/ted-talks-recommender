import { FALLBACK_TALK_IMAGE } from "@/lib/api/catalog";

export type Talk = {
  id: string;
  title: string;
  speaker: string;
  description: string;
  topics: string[];
  duration: number;
  year: number | null;
  image: string;
  imageSource?: "ted-oembed";
  fallbackImage?: string;
  fallbackImageCredit?: {
    alt: string;
    sourceUrl: string;
    licenseUrl: string;
  };
  imageCredit?: {
    alt: string;
    sourceUrl: string;
    licenseUrl: string;
  };
  tedUrl: string;
};

export const topics = [
  "Artificial Intelligence", "Technology", "Psychology", "Education", "Science", "Business",
  "Creativity", "Leadership", "Health", "Communication", "Environment", "Personal Growth",
  "Philosophy", "Innovation",
];

export const talks: Talk[] = [
  { id: "creativity", title: "Do schools kill creativity?", speaker: "Sir Ken Robinson", description: "A passionate case for creating an education system that nurtures creativity.", topics: ["Education", "Creativity", "Learning"], duration: 19, year: 2006, image: FALLBACK_TALK_IMAGE, tedUrl: "https://www.ted.com/talks/ken_robinson_says_schools_kill_creativity" },
  { id: "vulnerability", title: "The power of vulnerability", speaker: "Brené Brown", description: "What vulnerability can teach us about connection, courage, and belonging.", topics: ["Psychology", "Personal Growth", "Health"], duration: 20, year: 2010, image: FALLBACK_TALK_IMAGE, tedUrl: "https://www.ted.com/talks/brene_brown_the_power_of_vulnerability" },
  { id: "leaders", title: "How great leaders inspire action", speaker: "Simon Sinek", description: "A simple pattern that helps explain why some people and organizations inspire.", topics: ["Leadership", "Business", "Communication"], duration: 18, year: 2009, image: FALLBACK_TALK_IMAGE, tedUrl: "https://www.ted.com/talks/simon_sinek_how_great_leaders_inspire_action" },
  { id: "body-language", title: "Your body language may shape who you are", speaker: "Amy Cuddy", description: "Small shifts in posture can change the way we feel and show up.", topics: ["Psychology", "Communication", "Personal Growth"], duration: 21, year: 2012, image: FALLBACK_TALK_IMAGE, tedUrl: "https://www.ted.com/talks/amy_cuddy_your_body_language_may_shape_who_you_are" },
  { id: "ai", title: "How AI could save (not destroy) education", speaker: "Sal Khan", description: "A look at how thoughtful AI tools might support every learner.", topics: ["Artificial Intelligence", "Education", "Technology"], duration: 15, year: 2023, image: FALLBACK_TALK_IMAGE, tedUrl: "https://www.ted.com/talks/sal_khan_how_ai_could_save_not_destroy_education" },
  { id: "happiness", title: "The surprising science of happiness", speaker: "Dan Gilbert", description: "Why our ideas about what makes us happy often miss the mark.", topics: ["Psychology", "Science", "Personal Growth"], duration: 21, year: 2004, image: FALLBACK_TALK_IMAGE, tedUrl: "https://www.ted.com/talks/dan_gilbert_the_surprising_science_of_happiness" },
  { id: "climate", title: "The case for optimism on climate change", speaker: "Al Gore", description: "A clear-eyed look at the challenge and the progress already underway.", topics: ["Environment", "Science", "Innovation"], duration: 16, year: 2016, image: FALLBACK_TALK_IMAGE, tedUrl: "https://www.ted.com/talks/al_gore_the_case_for_optimism_on_climate_change" },
  { id: "design", title: "The first secret of great design", speaker: "Tony Fadell", description: "How noticing the details around us can lead to better ideas.", topics: ["Creativity", "Technology", "Innovation"], duration: 17, year: 2015, image: FALLBACK_TALK_IMAGE, tedUrl: "https://www.ted.com/talks/tony_fadell_the_first_secret_of_great_design" },
  { id: "growth", title: "The power of believing that you can improve", speaker: "Carol Dweck", description: "A fresh perspective on how our beliefs shape learning and achievement.", topics: ["Education", "Psychology", "Personal Growth"], duration: 11, year: 2014, image: FALLBACK_TALK_IMAGE, tedUrl: "https://www.ted.com/talks/carol_dweck_the_power_of_believing_that_you_can_improve" },
  { id: "sleep", title: "Sleep is your superpower", speaker: "Matt Walker", description: "What happens when we sleep—and how to get more of it.", topics: ["Health", "Science"], duration: 19, year: 2019, image: FALLBACK_TALK_IMAGE, tedUrl: "https://www.ted.com/talks/matt_walker_sleep_is_your_superpower" },
  { id: "stories", title: "The danger of a single story", speaker: "Chimamanda Ngozi Adichie", description: "How our stories shape assumptions, understanding, and possibility.", topics: ["Communication", "Education", "Philosophy"], duration: 19, year: 2009, image: FALLBACK_TALK_IMAGE, tedUrl: "https://www.ted.com/talks/chimamanda_ngozi_adichie_the_danger_of_a_single_story" },
  { id: "curiosity", title: "The importance of curiosity", speaker: "Brian Grazer", description: "The unexpected conversations that can change the way we see the world.", topics: ["Personal Growth", "Creativity", "Communication"], duration: 11, year: 2016, image: FALLBACK_TALK_IMAGE, tedUrl: "https://www.ted.com/talks/brian_grazer_the_importance_of_curiosity" },
];

export const featuredTalks = talks.slice(0, 4);

/** Keep catalog durations readable and consistent across every talk surface. */
export function formatTalkDuration(duration: number): string {
  return duration.toFixed(1);
}
