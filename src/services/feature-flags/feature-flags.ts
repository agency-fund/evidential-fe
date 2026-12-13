/** Feature flags for the application are all defined in this file. Only boolean flags support. */
export const FLAGS = {
  CLUSTER_EXPERIMENTS: 'cluster_experiments',
  FILTER_SUGGESTIONS: 'filter_suggestions',
} as const;

// Extract the union type of the FLAGS keys
export type FlagKey = (typeof FLAGS)[keyof typeof FLAGS];

/**
 * Require FLAG_DEFAULTS to include every key defined in FlagKey.
 * To permanently enable a feature, we require a code change that sets the default to true.
 */
export const FLAG_DEFAULTS: Record<FlagKey, boolean> = {
  [FLAGS.CLUSTER_EXPERIMENTS]: true,
  // Requires the backend's inspect-field endpoint.
  [FLAGS.FILTER_SUGGESTIONS]: false,
};
