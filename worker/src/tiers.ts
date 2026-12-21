// Contributor Leaderboard World Impact Karma parameters.

export const RATING_MIN_PUBLIC = 10;
export const BAYESIAN_SHRINKAGE_M = 10;
export const BAYESIAN_PRIOR_MEAN = 3.0;
export const DECAY_HALF_LIFE_MONTHS = 24;
export const DEFAULT_VISIBILITY_MODE = "full-public" as const;

export type VisibilityMode = "top-public" | "full-public";
