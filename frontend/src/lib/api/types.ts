/** Types mirror the current FastAPI response schemas; image can be null. */
export interface TalkSummary {
  id: string;
  title: string;
  speaker: string;
  description: string;
  topics: string[];
  duration: number;
  year: number | null;
  image: string | null;
  tedUrl: string;
}

export interface TalkListResponse {
  items: TalkSummary[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface CatalogFacetsResponse {
  topics: string[];
  speakers: string[];
}

export interface RecommendationItem {
  talk: TalkSummary;
  score: number;
  reason: string;
  matchedTopics: string[];
}

export interface RecommendationResponse {
  strategy: "tfidf" | "hybrid_experimental";
  items: RecommendationItem[];
  total: number;
}

export interface InterestRecommendationRequest {
  interests: string[];
  limit?: number;
}

export interface TalkListParams {
  q?: string;
  topic?: string[];
  speaker?: string;
  sort?: "relevant" | "alphabetical" | "shortest" | "longest" | "newest" | "oldest";
  page?: number;
  page_size?: number;
}

export interface HealthResponse {
  status: "alive";
}
