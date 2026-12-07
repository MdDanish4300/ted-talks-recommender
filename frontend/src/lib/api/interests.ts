/** Display labels accepted by the backend interest recommendation endpoint. */
export const supportedInterestLabels = [
  "Artificial Intelligence",
  "Technology",
  "Psychology",
  "Education",
  "Science",
  "Business",
  "Creativity",
  "Leadership",
  "Health",
  "Communication",
  "Environment",
  "Personal Growth",
  "Philosophy",
  "Innovation",
] as const;

export interface InterestLabelSelection {
  interests: string[];
  unsupported: string[];
}

/** Keep supported UI labels verbatim; the backend maps Artificial Intelligence to its `ai` term. */
export function mapInterestLabels(values: string[]): InterestLabelSelection {
  const supported = new Set<string>(supportedInterestLabels);
  const interests: string[] = [];
  const unsupported: string[] = [];

  for (const value of values) {
    if (supported.has(value)) {
      if (!interests.includes(value)) interests.push(value);
    } else if (!unsupported.includes(value)) {
      unsupported.push(value);
    }
  }

  return { interests, unsupported };
}
