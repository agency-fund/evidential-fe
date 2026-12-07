'use client';
import { useState } from 'react';
import { Badge, Box, Flex, Heading, Select, Tabs, Text, Tooltip } from '@radix-ui/themes';
import { CodeIcon, InfoCircledIcon } from '@radix-ui/react-icons';
import { useAnalyzeCmabExperiment, useAnalyzeExperiment, useListSnapshots } from '@/api/admin';
import {
  CMABContextInputRequest,
  CMABExperimentSpec,
  ContextInput,
  ExperimentAnalysisResponse,
  GetExperimentForUiResponse,
  MABExperimentSpec,
  MetricAnalysis,
  Snapshot,
} from '@/api/methods.schemas';
import { ForestPlot } from '@/components/features/experiments/plots/forest-plot';
import {
  AnalysisState,
  ArmMetadata,
  BanditEffectData,
  computeBoundsForMetric,
  FreqEffectData,
  getAlphaAndPower,
  isBanditAnalysis,
  isFrequentistAnalysis,
  orderBySpecArmIds,
  precomputeBanditEffects,
  precomputeFreqEffectsByMetric,
  transformAnalysisForForestTimeseriesPlot,
} from '@/components/features/experiments/plots/forest-plot-utils';
import ForestTimeseriesPlot from '@/components/features/experiments/plots/forest-timeseries-plot';
import { MdeBadge } from '@/components/features/experiments/mde-badge';
import { AnalysisSnapshotSelector } from '@/components/features/experiments/analysis-snapshot-selector';
import { ContextConfigBox } from '@/components/features/experiments/context-config-box';
import { FreqDesignDetailsDialog } from '@/components/features/experiments/freq-design-details-dialog';
import { GoogleSheetsExperimentTab } from '@/components/features/experiments/google-sheets-experiment-tab';
import { XSpinner } from '@/components/ui/x-spinner';
import { GenericErrorCallout } from '@/components/ui/generic-error';
import { CodeSnippetCard } from '@/components/ui/cards/code-snippet-card';
import { SectionCard } from '@/components/ui/cards/section-card';
import { prettyJSON } from '@/services/json-utils';
import { isCmabExperiment, isCmabSpec, isFrequentistSpec } from '@/services/experiment-utils';
import { extractUtcHHMMLabel, formatUtcDownToMinuteLabel } from '@/services/date-utils';

const SNAPSHOT_ERROR_ALERT_THRESHOLD_MS = 8 * 60 * 60 * 1000;

/** Whether a snapshot failure is recent enough to be worth calling out to the user. */
function isSnapshotFailureRecent(latestFailure: Date | null): boolean {
  return latestFailure !== null && Date.now() - latestFailure.getTime() <= SNAPSHOT_ERROR_ALERT_THRESHOLD_MS;
}

/**
 * Returns the metric's analysis corresponding to the selectedMetricName from a list of analyses.
 * This list should normally come from the selected AnalysisState.
 *
 * If no analysis is found for the selectedMetricName, falls back to the first metric available.
 * This could happen e.g. when the selection is null on the first page load.
 */
function resolveSelectedMetricAnalysis(
  selectedMetricAnalyses: MetricAnalysis[] | null,
  selectedMetricName: string | null,
): MetricAnalysis | null {
  if (!selectedMetricAnalyses) return null;

  const selectedMetric = selectedMetricAnalyses.find((metric) => metric.metric_name === selectedMetricName);
  if (selectedMetric) return selectedMetric;

  return selectedMetricAnalyses[0] ?? null;
}

/**
 * Fallback metric name to use as the active metric if there even were no metric analyses available,
 * as can happen when viewing 'live' data that has not been fetched yet.
 */
function resolveFallbackMetricName(
  selectedMetricAnalyses: MetricAnalysis[] | null,
  analysisHistory: AnalysisState[],
  liveAnalysisData: ExperimentAnalysisResponse | undefined,
): string | undefined {
  const historicalMetricAnalyses = isFrequentistAnalysis(analysisHistory[0]?.data)
    ? analysisHistory[0].data.metric_analyses
    : null;
  const liveMetricAnalyses = isFrequentistAnalysis(liveAnalysisData) ? liveAnalysisData.metric_analyses : null;
  return (
    selectedMetricAnalyses?.[0]?.metric_name ??
    historicalMetricAnalyses?.[0]?.metric_name ??
    liveMetricAnalyses?.[0]?.metric_name ??
    undefined
  );
}

/**
 * Derives min/max CI bounds for more stable plot axes from a recent window of snapshots.
 */
function computeCiBoundsForForestPlot(
  activeMetricName: string | undefined,
  analysisHistory: AnalysisState[],
  liveAnalysis: AnalysisState,
): ReturnType<typeof computeBoundsForMetric> {
  const analysesForBounds = liveAnalysis.data ? [...analysisHistory, liveAnalysis] : analysisHistory;
  return computeBoundsForMetric(activeMetricName, analysesForBounds);
}

function buildInitialCmabRequest(
  designSpec: GetExperimentForUiResponse['config']['design_spec'],
): CMABContextInputRequest {
  if (isCmabSpec(designSpec) && designSpec.contexts) {
    const contextInputs = designSpec.contexts
      .filter((ctx) => ctx.context_id !== undefined)
      .map((ctx) => ({ context_id: ctx.context_id!, context_value: 0.0 }));
    return { type: 'cmab_assignment', context_inputs: contextInputs };
  }
  return { type: 'cmab_assignment', context_inputs: [] };
}

interface AnalysisSectionProps {
  organizationId: string;
  datasourceId: string;
  experimentId: string;
  experiment: GetExperimentForUiResponse;
}

export function AnalysisSection({ organizationId, datasourceId, experimentId, experiment }: AnalysisSectionProps) {
  const [lastErrorTimestamp, setLastErrorTimestamp] = useState<null | Date>(null);
  const [isLastSnapshotErrorRelevant, setIsLastSnapshotErrorRelevant] = useState(false);

  const [analysisHistory, setAnalysisHistory] = useState<AnalysisState[]>([]);
  const [liveAnalysis, setLiveAnalysis] = useState<AnalysisState>({
    key: 'live',
    data: undefined,
    updated_at: new Date(),
    label: 'No live data yet',
    effectSizesByMetric: undefined,
    banditEffects: undefined,
  });
  // The key of the selected analysis to display ('live' or a snapshot ID) in the Forest Plot.
  const [selectedAnalysisKey, setSelectedAnalysisKey] = useState<AnalysisState['key'] | null>(null);
  const [selectedMetricName, setSelectedMetricName] = useState<string | null>(null);
  const [cmabAnalysisRequest, setCmabAnalysisRequest] = useState<CMABContextInputRequest>(() =>
    buildInitialCmabRequest(experiment.config.design_spec),
  );

  const { design_spec, assign_summary } = experiment.config;
  const { alpha } = getAlphaAndPower(experiment.config); // undefined for non-frequentist experiments

  const {
    mutate: analyzeLive,
    data: analyzeExperimentData,
    isLoading: isLoadingLiveAnalysis,
    error: liveAnalysisError,
  } = useAnalyzeExperiment(datasourceId, experimentId, undefined, {
    swr: {
      enabled: !!datasourceId && !isCmabExperiment(experiment.config),
      // Disable revalidation to only allow manual triggering of the live analysis
      revalidateIfStale: false,
      revalidateOnFocus: false,
      revalidateOnMount: false,
      revalidateOnReconnect: false,
      shouldRetryOnError: false,
      onSuccess: (analysisData) => handleLiveAnalysisSuccess(analysisData),
    },
  });

  const {
    trigger: analyzeLiveCmab,
    data: analyzeCmabExperimentData,
    isMutating: isLoadingLiveCmabAnalysis,
    error: liveCmabAnalysisError,
  } = useAnalyzeCmabExperiment(datasourceId, experimentId, {
    swr: {
      onSuccess: (analysisData) => handleLiveAnalysisSuccess(analysisData),
    },
  });

  const { isLoading: isLoadingHistory, error: analysisHistoryError } = useListSnapshots(
    organizationId,
    datasourceId,
    experimentId,
    { status: ['success'], page_size: Number.MAX_SAFE_INTEGER },
    {
      swr: {
        enabled: !!organizationId && !!datasourceId && !!experimentId,
        shouldRetryOnError: false,
        focusThrottleInterval: 15 * 60_000, // refresh on focus after 15 minutes
        onSuccess: async (data) => {
          // Make human-readable labels for the dropdown, showing UTC down to the minute.
          // Use the snapshot ID as the key, looking up the analysisState by ID upon selection.

          // Do live analysis if there are no snapshots and we don't have live analysis data already. This avoids
          // duplicating a potentially expensive query when useListSnapshots runs.
          if (data.items.length === 0) {
            // No snapshots. First check if we have (cached) live analysis data. If so, use that for display.
            if (isCmabExperiment(experiment.config) && analyzeCmabExperimentData !== undefined) {
              handleLiveAnalysisSuccess(analyzeCmabExperimentData);
            } else if (analyzeExperimentData !== undefined) {
              handleLiveAnalysisSuccess(analyzeExperimentData);
            } else {
              await triggerLiveAnalysis();
            }
            return;
          }

          // Group snapshots by date and keep only the most recent one per date
          const snapshotsByDate = new Map<string, Snapshot>();

          for (const s of data.items) {
            const dateKey = s.updated_at.split('T')[0]; // Get YYYY-MM-DD from ISO string
            const existing = snapshotsByDate.get(dateKey);
            if (!existing || s.updated_at > existing.updated_at) {
              snapshotsByDate.set(dateKey, s);
            }
          }

          // Convert to array
          const filteredSnapshots = Array.from(snapshotsByDate.values());
          const history: AnalysisState[] = filteredSnapshots.map((s) => {
            // The results are guaranteed to be non-null because of the status filter.
            const analysisData = s.data as ExperimentAnalysisResponse;
            const date = new Date(s.updated_at);
            return {
              key: s.id,
              data: analysisData,
              updated_at: date,
              label: formatUtcDownToMinuteLabel(date),
              effectSizesByMetric: precomputeFreqEffectsByMetric(analysisData, alpha),
              banditEffects: precomputeBanditEffects(analysisData),
            };
          });

          const latestFailure = data.latest_failure === null ? null : new Date(data.latest_failure);
          setLastErrorTimestamp(latestFailure);
          setIsLastSnapshotErrorRelevant(isSnapshotFailureRecent(latestFailure));
          setAnalysisHistory(history);
        },
        onError: async () => {
          // Trigger live analysis if snapshot loading fails
          await triggerLiveAnalysis();
        },
      },
    },
  );

  const cmabContextInputs = cmabAnalysisRequest.context_inputs ?? [];
  const googleSheetsExperimentUrl = experiment.config.spreadsheet_full_url ?? null;
  const specArmIds = design_spec.arms.flatMap((arm) => (arm.arm_id ? [arm.arm_id] : []));
  const isFrequentistExperiment = isFrequentistSpec(design_spec);

  // Using this key, we derive the displayed analysis for the Forest Plot:
  // selected analysis > first historical analysis > live.
  const activeAnalysisKey = selectedAnalysisKey ?? analysisHistory[0]?.key ?? 'live';

  // And if the selected key is stale, try to fall back to the first again else live.
  const selectedAnalysisState =
    activeAnalysisKey === 'live'
      ? liveAnalysis
      : (analysisHistory.find((opt) => opt.key === activeAnalysisKey) ?? analysisHistory[0] ?? liveAnalysis);

  // Get the list of metrics' analyses that may be displayed for dropdown selection.
  const selectedMetricAnalyses = isFrequentistAnalysis(selectedAnalysisState.data)
    ? selectedAnalysisState.data.metric_analyses
    : null;

  const selectedMetricAnalysis = resolveSelectedMetricAnalysis(selectedMetricAnalyses, selectedMetricName);

  const fallbackMetricName = resolveFallbackMetricName(selectedMetricAnalyses, analysisHistory, liveAnalysis.data);

  const activeMetricName = selectedMetricAnalysis?.metric_name ?? fallbackMetricName;

  const activeMetricEffectSizes = activeMetricName
    ? selectedAnalysisState.effectSizesByMetric?.get(activeMetricName)
    : undefined;

  const ciBounds = computeCiBoundsForForestPlot(activeMetricName, analysisHistory, liveAnalysis);

  const showLoadingAnalysisSpinner = isLoadingLiveAnalysis || isLoadingLiveCmabAnalysis || isLoadingHistory;

  const metricPowerAnalysis = experiment.config.power_analyses?.analyses?.find(
    (analysis) => analysis.metric_spec.field_name === selectedMetricAnalysis?.metric?.field_name,
  );

  const targetMdePct =
    selectedMetricAnalysis?.metric?.metric_pct_change != null
      ? (selectedMetricAnalysis.metric.metric_pct_change * 100).toFixed(1)
      : null;

  const estimatedMdePct =
    metricPowerAnalysis?.pct_change_with_desired_n != null
      ? (metricPowerAnalysis.pct_change_with_desired_n * 100).toFixed(1)
      : null;

  const mdePct = estimatedMdePct ?? targetMdePct;

  const orderedArmEffects: FreqEffectData[] | BanditEffectData[] | undefined = activeMetricEffectSizes
    ? orderBySpecArmIds(activeMetricEffectSizes, specArmIds)
    : selectedAnalysisState.banditEffects
      ? orderBySpecArmIds(selectedAnalysisState.banditEffects, specArmIds)
      : undefined;

  // Fall back to the newest historical snapshot with matching data so the timeseries
  // still renders if the user switches to 'live' while it is loading or errored.
  const fallbackHistoryEffects: readonly ArmMetadata[] | undefined = activeMetricName
    ? analysisHistory
        .find((s) => s.effectSizesByMetric?.has(activeMetricName))
        ?.effectSizesByMetric?.get(activeMetricName)
    : analysisHistory.find((s) => s.banditEffects !== undefined)?.banditEffects;

  const armMetadata: readonly ArmMetadata[] =
    orderedArmEffects ?? (fallbackHistoryEffects ? orderBySpecArmIds(fallbackHistoryEffects, specArmIds) : []);

  const { timeseriesData, minDate, maxDate } = transformAnalysisForForestTimeseriesPlot(
    analysisHistory,
    activeMetricName,
  );

  // Wrapper around the live analysis functions for CMAB and non-CMAB experiments.
  const triggerLiveAnalysis = async (requestOverride?: CMABContextInputRequest) => {
    const request = requestOverride ?? cmabAnalysisRequest;
    return isCmabExperiment(experiment.config) ? await analyzeLiveCmab(request) : await analyzeLive();
  };

  const handleLiveAnalysisSuccess = (analysisData: ExperimentAnalysisResponse) => {
    const date = new Date();
    const analysis: AnalysisState = {
      key: 'live',
      data: analysisData,
      updated_at: date,
      label: `LIVE as of ${extractUtcHHMMLabel(date)}`,
      effectSizesByMetric: precomputeFreqEffectsByMetric(analysisData, alpha),
      banditEffects: precomputeBanditEffects(analysisData),
    };
    setLiveAnalysis(analysis);
  };

  const handleSelectAnalysis = async (key: string) => {
    setSelectedAnalysisKey(key);
    if (key === 'live') {
      // If we haven't fetched it yet, trigger a live analysis.
      if (liveAnalysis.data === undefined) {
        await triggerLiveAnalysis();
      }
    }
  };

  const handleUpdateCmabContextValue = async (key: string, context_inputs: ContextInput[]) => {
    if (key === 'live') {
      const updatedRequest = { ...cmabAnalysisRequest, context_inputs: context_inputs };
      setCmabAnalysisRequest(updatedRequest);
      await triggerLiveAnalysis(updatedRequest);
    } else {
      console.warn('Cannot update context values for snapshot analyses.');
    }
  };

  return (
    <SectionCard
      headerLeft={
        <Flex gap="3" align="center" wrap="wrap">
          <Heading size="3">Analysis</Heading>
          <AnalysisSnapshotSelector
            datasourceId={datasourceId}
            experimentId={experimentId}
            liveAnalysisLabel={liveAnalysis.label}
            analysisHistory={analysisHistory}
            activeAnalysisKey={activeAnalysisKey}
            onSelectAnalysis={handleSelectAnalysis}
            lastErrorTimestamp={lastErrorTimestamp}
            isLastSnapshotErrorRelevant={isLastSnapshotErrorRelevant}
            isRefreshingLiveAnalysis={isLoadingLiveAnalysis || isLoadingLiveCmabAnalysis}
            onRefreshLiveAnalysis={() => triggerLiveAnalysis()}
          />
          {isFrequentistSpec(design_spec) ? (
            <Flex gap="3" align="center" wrap="wrap">
              <Badge size="2">
                <Flex gap="2" align="center">
                  <Heading size="2">Metric:</Heading>
                  {selectedMetricAnalyses && selectedMetricAnalyses.length > 1 ? (
                    <Select.Root
                      size="1"
                      value={activeMetricName ?? undefined}
                      onValueChange={(metricName) => {
                        setSelectedMetricName(metricName);
                      }}
                    >
                      <Select.Trigger style={{ height: 18 }} />
                      <Select.Content>
                        {selectedMetricAnalyses.map((metric) => {
                          return (
                            <Select.Item key={metric.metric_name} value={metric.metric_name}>
                              {metric.metric_name}
                            </Select.Item>
                          );
                        })}
                      </Select.Content>
                    </Select.Root>
                  ) : (
                    <Text>{activeMetricName ?? 'Unknown Metric'}</Text>
                  )}
                </Flex>
              </Badge>
              <MdeBadge value={mdePct} kind={estimatedMdePct != null ? 'estimated' : 'target'} />
            </Flex>
          ) : isBanditAnalysis(selectedAnalysisState.data) &&
            selectedAnalysisState.banditEffects &&
            selectedAnalysisState.banditEffects.length > 1 ? (
            <>
              <Badge size="2">
                <Flex gap="2" align="center">
                  <Heading size="2"> Prior Type:</Heading>
                  <Text>{(experiment.config.design_spec as MABExperimentSpec).prior_type}</Text>
                </Flex>
              </Badge>
              <Badge size="2">
                <Flex gap="2" align="center">
                  <Heading size="2">Reward Type:</Heading>
                  <Text>{(experiment.config.design_spec as MABExperimentSpec).reward_type}</Text>
                </Flex>
              </Badge>
              {cmabContextInputs.length > 0 && (
                <ContextConfigBox
                  analysisKey={selectedAnalysisState.key}
                  contexts={(experiment.config.design_spec as CMABExperimentSpec).contexts || []}
                  contextValues={cmabContextInputs}
                  onUpdate={handleUpdateCmabContextValue}
                />
              )}
            </>
          ) : null}
        </Flex>
      }
      headerRight={
        <Flex gap="3" wrap="wrap" align="center">
          {googleSheetsExperimentUrl && (
            <GoogleSheetsExperimentTab experimentSpreadsheetUrl={googleSheetsExperimentUrl} />
          )}
          {isFrequentistSpec(design_spec) ? (
            <FreqDesignDetailsDialog
              designSpec={design_spec}
              experimentSchema={experiment.experiment_schema}
              assignSummary={assign_summary}
              powerAnalyses={experiment.config.power_analyses?.analyses}
            />
          ) : null}
          {!isFrequentistExperiment && (
            <Badge size="2">
              <Flex gap="4" align="center">
                <Tooltip
                  content={`The leaderboard and timeseries show the posterior predictive mean—the estimated average outcome for each arm after observing data and accounting for prior beliefs and noise. This is not a treatment effect! The CI is a confidence interval indicating the interval that contains the true average outcome with 95% probability.`}
                >
                  <InfoCircledIcon />
                </Tooltip>
              </Flex>
            </Badge>
          )}
        </Flex>
      }
    >
      <Flex direction="column" gap="3">
        <Tabs.Root defaultValue="leaderboard">
          <Tabs.List>
            <Tabs.Trigger value="leaderboard">Leaderboard</Tabs.Trigger>
            <Tabs.Trigger value="raw">
              <Flex gap="2" align="center">
                Raw Data <CodeIcon />
              </Flex>
            </Tabs.Trigger>
            {showLoadingAnalysisSpinner && (
              <Tabs.Trigger value="loading" disabled={true}>
                <Flex gap="2" align="center">
                  <XSpinner message="Loading analyses..." />
                </Flex>
              </Tabs.Trigger>
            )}
          </Tabs.List>
          <Box px="4">
            <Tabs.Content value="leaderboard">
              <Flex direction="column" gap="3" py="3">
                {/* Analysis may not be available yet or the experiment hasn't collected enough data. */}
                {(liveAnalysisError || liveCmabAnalysisError) && (
                  <GenericErrorCallout
                    title="Error loading live analysis"
                    error={liveAnalysisError ?? liveCmabAnalysisError}
                  />
                )}

                {selectedAnalysisState.data && (
                  <ForestPlot armEffects={orderedArmEffects} minX={ciBounds[0]} maxX={ciBounds[1]} />
                )}

                {analysisHistoryError && (
                  <GenericErrorCallout
                    title="Error loading historical analyses"
                    message="Historical analyses may not be available yet."
                  />
                )}

                {!isLoadingHistory && (
                  <ForestTimeseriesPlot
                    data={timeseriesData}
                    armMetadata={armMetadata}
                    minDate={minDate}
                    maxDate={maxDate}
                    confidenceLevel={1 - (alpha ?? 0.05)}
                    onPointClick={handleSelectAnalysis}
                  />
                )}
              </Flex>
            </Tabs.Content>

            <Tabs.Content value="raw">
              <Flex direction="column" gap="3" py="3">
                <CodeSnippetCard
                  title="Raw Data"
                  content={selectedAnalysisState.data ? prettyJSON(selectedAnalysisState.data) : 'NO DATA'}
                  height="200px"
                  tooltipContent="Copy raw data"
                  variant="ghost"
                />
              </Flex>
            </Tabs.Content>
          </Box>
        </Tabs.Root>
      </Flex>
    </SectionCard>
  );
}
