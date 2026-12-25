import type { ExperimentStatus } from '@/components/features/experiments/types';
import {
  AnyFrequentistDesignSpecExperimentType,
  CMABExperimentSpec,
  CMABExperimentSpecExperimentType,
  DesignSpec,
  ExperimentConfig,
  GetExperimentResponse,
  MABDwhExperimentSpec,
  MABDwhExperimentSpecExperimentType,
  MABExperimentSpec,
  MABExperimentSpecExperimentType,
  MetricPowerAnalysis,
  OnlineFrequentistExperimentSpec,
  OnlineFrequentistExperimentSpecExperimentType,
  PowerResponse,
  PreassignedFrequentistExperimentSpec,
  PreassignedFrequentistExperimentSpecExperimentType,
} from '@/api/methods.schemas';

export type ExperimentType = DesignSpec['experiment_type'];

export const getExperimentStatus = (startDate: string, endDate: string): ExperimentStatus => {
  const now = new Date();
  const start = new Date(startDate);
  const end = new Date(endDate);

  if (now < start) {
    return 'upcoming';
  } else if (now > end) {
    return 'finished';
  } else {
    return 'current';
  }
};

export const getPowerAnalysis = (
  powerAnalyses: Pick<PowerResponse, 'analyses'> | null | undefined,
  metricName: string | undefined,
): MetricPowerAnalysis | undefined => {
  const analyses = powerAnalyses?.analyses;
  if (!analyses?.length || !metricName) return undefined;

  return analyses.find((analysis) => analysis.metric_spec.field_name === metricName);
};

/**
 * True when a metric has participants that meet the filters but are missing a value for it, i.e. the
 * targeted population (available_n) is larger than those with a value (available_nonnull_n).
 */
export const metricHasMissingValues = (analysis: MetricPowerAnalysis): boolean => {
  const { available_n, available_nonnull_n } = analysis.metric_spec;
  return available_n != null && available_nonnull_n != null && available_n > available_nonnull_n;
};

export const metricHasNoObservedOutcomes = (analysis: MetricPowerAnalysis): boolean => {
  const { available_n, available_nonnull_n } = analysis.metric_spec;
  return available_n != null && available_n > 0 && available_nonnull_n === 0;
};

/**
 * True when the missing-values warning applies to a metric. Not for a metric with no outcomes yet, which has its own
 * warning, nor for a one-time metric, where the participants without a value are the ones being assigned.
 */
export const metricNeedsMissingValuesWarning = (analysis: MetricPowerAnalysis): boolean =>
  metricHasMissingValues(analysis) &&
  !metricHasNoObservedOutcomes(analysis) &&
  analysis.metric_spec.use_one_time_metric !== true;

/**
 * The most participants that can be assigned for this metric's analysis. Normally every participant that meets the
 * filters (available_n). In one-time mode only participants with no value for the metric can be assigned, so it is
 * available_n - available_nonnull_n. Returns undefined when that can't be computed, rather than overstating it with
 * available_n.
 */
export const getAssignableN = (analysis: MetricPowerAnalysis | undefined): number | undefined => {
  if (!analysis?.metric_spec.use_one_time_metric) {
    return analysis?.metric_spec.available_n ?? undefined;
  }
  return getAvailableWithoutValuesN(analysis);
};

/**
 * Participants who meet the filters but have no value for this metric (available_n - available_nonnull_n), whatever
 * the one-time setting. Returns undefined when either count is missing.
 */
export const getAvailableWithoutValuesN = (analysis: MetricPowerAnalysis | undefined): number | undefined => {
  const availableN = analysis?.metric_spec.available_n ?? undefined;
  const nonNullN = analysis?.metric_spec.available_nonnull_n ?? undefined;
  return availableN !== undefined && nonNullN !== undefined ? availableN - nonNullN : undefined;
};

/**
 * True when the analysis was computed for a different one-time metric setting than `useOneTimeMetric`, e.g. while
 * the power check re-runs after the switch flips. A missing flag counts as off. False without an
 * analysis, since there is nothing to disagree with.
 */
export const isPowerAnalysisForOtherOneTimeMode = (
  analysis: MetricPowerAnalysis | undefined,
  useOneTimeMetric: boolean | undefined,
): boolean => {
  if (!analysis) return false;
  return (analysis.metric_spec.use_one_time_metric === true) !== (useOneTimeMetric === true);
};

/**
 * Whether the chosen sample size reaches the minimum required to detect the metric's target MDE.
 * Assignment enrolls exactly the chosen sample (including participants with missing values),
 * regardless of how many participants the datasource could supply.
 * Returns undefined when the analysis or the relevant sample size value is missing.
 */
export const isChosenSampleSufficient = (
  analysis: MetricPowerAnalysis | undefined,
  isClustered: boolean,
  desiredN?: number | null,
  desiredNClusters?: number | null,
): boolean | undefined => {
  if (analysis === undefined) return undefined;
  if (isClustered) {
    return analysis.num_clusters_total != null && desiredNClusters != null
      ? desiredNClusters >= analysis.num_clusters_total
      : undefined;
  }
  return analysis.target_n != null && desiredN != null ? desiredN >= analysis.target_n : undefined;
};

export const isFreqExperimentType = (
  experimentType?: ExperimentType,
): experimentType is AnyFrequentistDesignSpecExperimentType =>
  experimentType === PreassignedFrequentistExperimentSpecExperimentType.freq_preassigned ||
  experimentType === OnlineFrequentistExperimentSpecExperimentType.freq_online;

export const isCmabExperimentType = (
  experimentType?: ExperimentType,
): experimentType is CMABExperimentSpecExperimentType =>
  experimentType === CMABExperimentSpecExperimentType.cmab_online;

// Only mab_online: a DWH-target MAB is this type plus a target column, never its own wizard type.
export const isMabExperimentType = (
  experimentType?: ExperimentType,
): experimentType is MABExperimentSpecExperimentType => experimentType === MABExperimentSpecExperimentType.mab_online;

export const isBanditExperimentType = (
  experimentType?: ExperimentType,
): experimentType is
  | MABExperimentSpecExperimentType
  | MABDwhExperimentSpecExperimentType
  | CMABExperimentSpecExperimentType =>
  experimentType === MABExperimentSpecExperimentType.mab_online ||
  // A DWH-target MAB is a MAB for every read/display purpose (arms, priors, contexts).
  experimentType === MABDwhExperimentSpecExperimentType.mab_online_dwh ||
  experimentType === CMABExperimentSpecExperimentType.cmab_online;

export const isFrequentistSpec = (
  spec: DesignSpec | undefined,
): spec is OnlineFrequentistExperimentSpec | PreassignedFrequentistExperimentSpec =>
  !!spec && isFreqExperimentType(spec.experiment_type);

export const isFreqPreassignedSpec = (spec: DesignSpec | undefined): spec is PreassignedFrequentistExperimentSpec =>
  !!spec && spec.experiment_type === PreassignedFrequentistExperimentSpecExperimentType.freq_preassigned;

export const isClusteredPreassignedSpec = (
  spec: DesignSpec | undefined,
): spec is PreassignedFrequentistExperimentSpec => isFreqPreassignedSpec(spec) && !!spec.cluster_key;

export function isMabSpec(spec: DesignSpec | undefined): spec is MABExperimentSpec | MABDwhExperimentSpec {
  return (
    !!spec &&
    (spec.experiment_type === MABExperimentSpecExperimentType.mab_online ||
      // A DWH-target MAB is structurally a MAB for display (same arms/priors/contexts).
      spec.experiment_type === MABDwhExperimentSpecExperimentType.mab_online_dwh)
  );
}

export function isMabDwhSpec(spec: DesignSpec | undefined): spec is MABDwhExperimentSpec {
  return !!spec && spec.experiment_type === MABDwhExperimentSpecExperimentType.mab_online_dwh;
}

export function isCmabSpec(spec: DesignSpec | undefined): spec is CMABExperimentSpec {
  return !!spec && spec.experiment_type === CMABExperimentSpecExperimentType.cmab_online;
}

export const isBanditSpec = (
  spec: DesignSpec | undefined,
): spec is MABExperimentSpec | MABDwhExperimentSpec | CMABExperimentSpec => isMabSpec(spec) || isCmabSpec(spec);

export const isCmabExperiment = (experiment: GetExperimentResponse | ExperimentConfig | undefined): boolean =>
  !!experiment && isCmabSpec(experiment.design_spec);

/**
 * Equal arm weights that sum exactly to 100.
 * Split 100% into tenths of a percent and give the leftover tenths to the first arms.
 */
export const equalArmWeights = (numArms: number): number[] => {
  if (numArms <= 0) return [];
  const base = Math.floor(1000 / numArms);
  const leftover = 1000 - base * numArms;
  return Array.from({ length: numArms }, (_, i) => (base + (i < leftover ? 1 : 0)) / 10);
};
