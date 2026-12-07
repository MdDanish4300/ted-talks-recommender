import { useMutation, useQuery } from "@tanstack/react-query";

import {
  getCatalogFacets,
  getInterestRecommendations,
  getSimilarTalkRecommendations,
  getTalk,
  getTalks,
} from "@/lib/api/client";
import type { InterestRecommendationRequest, TalkListParams } from "@/lib/api/types";

export const tedwiseQueryKeys = {
  talks: (params: TalkListParams = {}) => ["talks", params] as const,
  talk: (talkId: string) => ["talks", "detail", talkId] as const,
  facets: ["talks", "facets"] as const,
  similarRecommendations: (talkId: string, limit: number) =>
    ["recommendations", "similar", talkId, limit] as const,
};

export function useTalks(params: TalkListParams = {}, enabled = true) {
  return useQuery({
    queryKey: tedwiseQueryKeys.talks(params),
    queryFn: ({ signal }) => getTalks(params, signal),
    enabled,
    staleTime: 60_000,
  });
}

/** Fetch the catalog's first talk without long retry delays so the homepage can show failures promptly. */
export function useFeaturedTalk() {
  const params: TalkListParams = { page: 1, page_size: 1 };
  return useQuery({
    queryKey: tedwiseQueryKeys.talks(params),
    queryFn: ({ signal }) => getTalks(params, signal),
    staleTime: 60_000,
    retry: false,
  });
}

export function useTalk(talkId: string | undefined) {
  return useQuery({
    queryKey: tedwiseQueryKeys.talk(talkId ?? ""),
    queryFn: ({ signal }) => getTalk(talkId!, signal),
    enabled: Boolean(talkId),
    staleTime: 60_000,
  });
}

export function useCatalogFacets() {
  return useQuery({
    queryKey: tedwiseQueryKeys.facets,
    queryFn: ({ signal }) => getCatalogFacets(signal),
    staleTime: 5 * 60_000,
  });
}

export function useSimilarTalkRecommendations(talkId: string | undefined, limit = 5) {
  return useQuery({
    queryKey: tedwiseQueryKeys.similarRecommendations(talkId ?? "", limit),
    queryFn: ({ signal }) => getSimilarTalkRecommendations(talkId!, limit, signal),
    enabled: Boolean(talkId),
  });
}

export function useInterestRecommendations() {
  return useMutation({
    mutationFn: (request: InterestRecommendationRequest) => getInterestRecommendations(request),
  });
}
