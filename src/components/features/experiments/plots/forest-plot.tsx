'use client';
import { ExclamationTriangleIcon, InfoCircledIcon } from '@radix-ui/react-icons';
import { Box, Callout, Card, Flex, Heading, Text } from '@radix-ui/themes';
import {
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  ScatterPointItem,
  Tooltip,
  TooltipContentProps,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BanditEffectData,
  BASELINE_INDICATOR_COLOR,
  COMMON_AXIS_STYLE,
  computeAxisBounds,
  computeFrequentistForestXAxis,
  evenAxisTicks,
  CONTROL_COLOR,
  DEFAULT_POINT_COLOR,
  FreqEffectSizeData,
  formatValue,
  NEGATIVE_COLOR,
  NEGATIVE_LIGHT_COLOR,
  POSITIVE_COLOR,
  POSITIVE_LIGHT_COLOR,
} from './forest-plot-utils';
import { useState } from 'react';

import { BanditStatsTable } from './bandit-stats-table';
import { FreqStatsTable } from './freq-stats-table';
import { HorizontalConfidenceInterval } from './horizontal-confidence-interval';

// Color constants
const COLORS = {
  DEFAULT: DEFAULT_POINT_COLOR,
  DEFAULT_CI: CONTROL_COLOR,
  BASELINE: BASELINE_INDICATOR_COLOR,
  POSITIVE_DIFF: POSITIVE_LIGHT_COLOR,
  POSITIVE_CI: POSITIVE_COLOR,
  NEGATIVE_DIFF: NEGATIVE_LIGHT_COLOR,
  NEGATIVE_CI: NEGATIVE_COLOR,
} as const;

interface ForestPlotProps {
  /** Arm rows in design-spec order (spec index 0 is drawn at the top). */
  armEffects?: FreqEffectSizeData[] | BanditEffectData[];
  // If provided, use these values as hints for the x-axis domain.
  // May still be adjusted to accommodate the displayed effect sizes.
  minX?: number;
  maxX?: number;
}

const isFrequentistEffects = (effects: FreqEffectSizeData[] | BanditEffectData[]): effects is FreqEffectSizeData[] =>
  effects.length > 0 && effects[0].kind === 'freq';

// Function to create a diamond shape
const createDiamondShape = (cx: number = 0, cy: number = 0, size: number = 6) => {
  return `${cx},${cy - size} ${cx + size},${cy} ${cx},${cy + size} ${cx - size},${cy}`;
};

// Shared geometry between the HTML stats table and the Recharts ScatterChart so rows align 1:1 with band centers.
const ROW_HEIGHT = 64;
const HEADER_HEIGHT = 26;
const X_AXIS_HEIGHT = 30;
// Leaves room for Recharts' 6px tick mark plus a small gap between the table and the Y-axis line.
const Y_AXIS_WIDTH_PX = 10;

function banditForestXAxis(values: number[], minHint?: number, maxHint?: number) {
  const [minX, maxX] = computeAxisBounds(values, minHint, maxHint);
  return { minX, maxX, ticks: evenAxisTicks(minX, maxX) };
}

// Custom tooltip content is normally passed TooltipContentProps. We also want to pass in our custom
// TooltipState to allow overriding the payload (if the user mouseover's a CI) that would otherwise
// be associated with the scatterchart data's activeIndex.
type TooltipState = {
  active: boolean;
  payload: FreqEffectSizeData | BanditEffectData | null;
};
type ExtraTooltipProps = {
  state: TooltipState;
  onMouseLeave: () => void; // to hide the tooltip when cursor hovers over then leaves the card
};
type CustomTooltipProps = TooltipContentProps & Partial<ExtraTooltipProps>;

function CustomTooltip({ active, payload, state, onMouseLeave }: CustomTooltipProps) {
  // If our custom state is overriding things, it must be active.
  if (state && !state.active) return null;
  // Else if we're using default props, it must be active.
  if (!state && (!active || !payload || !payload.length)) return null;

  // Use the payload from our state if it exists, otherwise the default props payload.
  const data = (state?.payload ?? payload?.[0]?.payload) as FreqEffectSizeData | BanditEffectData | undefined;
  if (!data) return null;

  switch (data.kind) {
    case 'freq':
      return (
        <Card onMouseLeave={onMouseLeave} style={{ padding: '8px' }}>
          <Text weight="bold">{data.armName}</Text>
          <Flex direction="row" gap="2">
            <Flex direction="column" gap="2" align="end">
              <Text>Arm Mean: </Text>
              {!data.isBaseline && <Text>Difference: </Text>}
              <Text>{data.isBaseline ? 'Mean 95% CI: ' : 'Diff 95% CI: '}</Text>
              <Text>Std. error: </Text>
              {!data.isBaseline && <Text>p-value: </Text>}
            </Flex>
            <Flex direction="column" gap="2">
              <Text>{formatValue(data.absEffect)}</Text>
              {!data.isBaseline && (
                <Text weight={data.significant ? 'bold' : undefined}>
                  {formatValue(data.absDifference)}
                  {isFinite(data.relEffectPct) ? ` (${formatValue(data.relEffectPct)}%)` : ' (--%)'}
                </Text>
              )}
              <Text>
                [{data.ci95Lower.toFixed(2)}, {data.ci95Upper.toFixed(2)}]
              </Text>
              <Text>{data.stdError ? formatValue(data.stdError) : '--'}</Text>
              {!data.isBaseline && <Text>{data.pValue?.toFixed(3) ?? '--'}</Text>}
            </Flex>
          </Flex>
        </Card>
      );
    case 'bandit':
      return (
        <Card onMouseLeave={onMouseLeave} style={{ padding: '8px' }}>
          <Text weight="bold">{data.armName}</Text>
          <Flex direction="row" gap="2">
            <Flex direction="column" gap="2" align="end">
              <Text>Mean outcome: </Text>
              <Text>95% CI: </Text>
              <Text>Std. deviation: </Text>
            </Flex>
            <Flex direction="column" gap="2">
              <Text>{data.postPredMean.toFixed(2)}</Text>
              <Text>
                [{data.postPredCI95Lower.toFixed(2)}, {data.postPredCI95Upper.toFixed(2)}]
              </Text>
              <Text>{data.postPredStd.toFixed(2)}</Text>
            </Flex>
          </Flex>
        </Card>
      );
  }
}

export function ForestPlot({ armEffects, minX: minXProp, maxX: maxXProp }: ForestPlotProps) {
  // Our custom state gives us more control over the data to use in the tooltip vs the default props.
  const [tooltipState, setTooltipState] = useState<TooltipState>({ active: false, payload: null });

  const handleShowTooltip = (payload: FreqEffectSizeData | BanditEffectData | null) => {
    setTooltipState({ active: true, payload });
  };
  const handleScatterMouseEnter = (point: ScatterPointItem) => {
    const payload = point.payload as FreqEffectSizeData | BanditEffectData | undefined;
    handleShowTooltip(payload ?? null);
  };
  const handleHideTooltip = () => setTooltipState({ active: false, payload: null });

  // Only render if we have data
  if (!armEffects || armEffects.length === 0) {
    return (
      <Callout.Root color={'orange'}>
        <Callout.Icon>
          <InfoCircledIcon />
        </Callout.Icon>
        <Callout.Text>No analysis to display yet.</Callout.Text>
      </Callout.Root>
    );
  }

  // Adjust plot height based on the number of arms.
  const chartHeightPx = ROW_HEIGHT * armEffects.length + HEADER_HEIGHT + X_AXIS_HEIGHT;

  if (isFrequentistEffects(armEffects)) {
    // Recharts category Y draws index 0 at the bottom. Reverse so spec index 0 is at the top.
    const effectSizes = armEffects.toReversed();
    // Flatten effect sizes into array of CI bounds for axis calculation.
    // Skip the baseline arm's CI: it is not drawn, and including it would stretch the domain
    // symmetrically around 0 even when every treatment interval sits on one side.
    const xAxisValues = effectSizes.flatMap((d) =>
      d.isBaseline || !Number.isFinite(d.ci95) ? [d.absDifference] : [d.absDifference, d.ci95Lower, d.ci95Upper],
    );
    const { minX, maxX, ticks: xGridPoints } = computeFrequentistForestXAxis(xAxisValues, minXProp, maxXProp);

    const missingControlArm = armEffects.find((e) => e.isBaseline && e.isMissingAllValues);
    const baselineArm = armEffects.find((e) => e.isBaseline) ?? armEffects[0];
    // Filter arms with issues and create specific messages for each. Without control values, no arm has
    // statistical results, so a single message about the control replaces those warnings.
    const armsWithIssues = missingControlArm
      ? armEffects.filter((e) => e.isMissingAllValues && !e.isBaseline)
      : armEffects.filter((e) => e.isMissingAllValues || e.invalidStatTest);
    return (
      <Flex direction="column" gap="3">
        {missingControlArm ? (
          <Callout.Root color="orange" size="1">
            <Callout.Icon>
              <ExclamationTriangleIcon />
            </Callout.Icon>
            <Callout.Text>
              The control arm (<Text weight="bold">{missingControlArm.armName}</Text>) has no values for this metric, so
              the other arms can&apos;t be compared to it. Please wait for values to be collected.
            </Callout.Text>
          </Callout.Root>
        ) : null}
        {armsWithIssues.map((arm) => (
          <Callout.Root key={arm.armId} color="orange" size="1">
            <Callout.Icon>
              <ExclamationTriangleIcon />
            </Callout.Icon>
            <Callout.Text>
              {arm.isMissingAllValues ? (
                <>
                  <Text weight="bold">{arm.armName}</Text>: assignments have no valid values for this metric. Please
                  wait for values to be collected.
                </>
              ) : (
                <>
                  <Text weight="bold">{arm.armName}</Text>: has invalid statistical results. The experiment might not
                  have enough data or no variation in the metric right now.
                </>
              )}
            </Callout.Text>
          </Callout.Root>
        ))}

        <Flex direction="column" gap="2">
          <Heading size="2" align="center">
            Difference from {baselineArm.armName}
          </Heading>
          <Flex align="start">
            <FreqStatsTable effectSizes={armEffects} headerHeight={HEADER_HEIGHT} rowHeight={ROW_HEIGHT} />
            <Box flexGrow="1" minWidth="0" height={`${chartHeightPx}px`}>
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart
                  onMouseLeave={handleHideTooltip}
                  margin={{ top: HEADER_HEIGHT, right: 32, bottom: 0, left: 0 }}
                >
                  {/* Handle explicit display of the tooltip to allow selecting and copying values. */}
                  <Tooltip
                    active={tooltipState.active}
                    defaultIndex={0} // need a default to still show content if we first mouseover a CI instead of data point
                    wrapperStyle={{ pointerEvents: 'auto' }}
                    content={(props) => (
                      <CustomTooltip {...props} state={tooltipState} onMouseLeave={handleHideTooltip} />
                    )}
                  />

                  <CartesianGrid strokeDasharray="3 3" yAxisId="left" horizontal={false} syncWithTicks />

                  <XAxis
                    type="number"
                    dataKey="absDifference"
                    height={X_AXIS_HEIGHT}
                    interval={0} // always show our ticks, to ensure the 0-point is always visible
                    scale="linear"
                    domain={[minX, maxX]}
                    style={COMMON_AXIS_STYLE}
                    ticks={xGridPoints} // use our own ticks due to auto rendering issues
                    tickFormatter={formatValue}
                  />

                  <YAxis
                    type="category"
                    yAxisId="left"
                    orientation="left"
                    width={Y_AXIS_WIDTH_PX}
                    axisLine={false}
                    tick={false}
                    tickLine={false}
                    style={COMMON_AXIS_STYLE}
                    dataKey={(dataPoint: FreqEffectSizeData) => dataPoint.armId}
                  />

                  {/* Control arm mean - vertical marker below points and CIs */}
                  {missingControlArm ? null : (
                    <ReferenceLine
                      x={0}
                      yAxisId="left"
                      stroke={COLORS.BASELINE}
                      strokeWidth={6}
                      strokeDasharray="2 1"
                      onMouseEnter={() => handleShowTooltip(baselineArm)}
                    />
                  )}

                  {/* Confidence intervals - place under points */}
                  {effectSizes.map((d) => {
                    // Skip rendering if missing data or is baseline, since we're highlighting *differences* from the baseline.
                    if (isNaN(d.ci95) || d.isBaseline) return null;
                    let strokeColor: string = COLORS.DEFAULT_CI;
                    if (d.significant && !d.isBaseline) {
                      strokeColor = d.absDifference > 0 ? COLORS.POSITIVE_CI : COLORS.NEGATIVE_CI;
                    }
                    return (
                      <HorizontalConfidenceInterval
                        key={d.armId}
                        armId={d.armId}
                        lower={d.ci95Lower}
                        upper={d.ci95Upper}
                        strokeColor={strokeColor}
                        onMouseEnter={() => handleShowTooltip(d)}
                        yAxisId="left"
                      />
                    );
                  })}

                  {/* Points showing the arm mean differences from the baseline, and the baseline reference mean.
                      No dataKey: since Recharts 3.11 a Scatter's dataKey overrides the YAxis dataKey, which would put
                      the value on the arm axis. The XAxis and YAxis dataKeys position the points. */}
                  <Scatter
                    onMouseEnter={handleScatterMouseEnter}
                    data={effectSizes}
                    yAxisId="left"
                    shape={(props: ScatterPointItem) => {
                      // Always return an element even if empty.
                      if (!props.payload) return <g />;
                      const { significant, isBaseline, absDifference, isMissingAllValues } =
                        props.payload as FreqEffectSizeData;
                      // No point when there's no difference to plot, e.g. when the control arm has no values.
                      if (isMissingAllValues || !Number.isFinite(absDifference)) return <g />;

                      const { cx: centerX, cy: centerY } = props;
                      let fillColor: string = COLORS.DEFAULT;
                      if (significant && !isBaseline) {
                        fillColor = absDifference > 0 ? POSITIVE_LIGHT_COLOR : COLORS.NEGATIVE_DIFF;
                      }
                      if (isBaseline) {
                        // Mark the control arm with a larger diamond shape
                        return (
                          <polygon
                            points={createDiamondShape(centerX, centerY, 9)}
                            fill={COLORS.DEFAULT}
                            stroke={COLORS.DEFAULT_CI}
                          />
                        );
                      }
                      return <circle cx={centerX} cy={centerY} r={6} fill={fillColor} stroke={COLORS.DEFAULT_CI} />;
                    }}
                  />
                </ScatterChart>
              </ResponsiveContainer>
            </Box>
          </Flex>
        </Flex>
      </Flex>
    );
  }

  // Recharts category Y draws index 0 at the bottom. Reverse so spec index 0 is at the top.
  const banditEffects = armEffects.toReversed();
  const xAxisValues = banditEffects.flatMap((d) => [
    Math.min(d.postPredabsCI95Lower, d.priorPredabsCI95Lower),
    Math.max(d.postPredabsCI95Upper, d.priorPredabsCI95Upper),
  ]);
  const { minX, maxX, ticks: xGridPoints } = banditForestXAxis(xAxisValues, minXProp, maxXProp);

  return (
    <Flex direction="column" gap="3">
      <Flex direction="column" gap="2">
        <Heading size="2" align="center">
          Estimated Average Outcomes Given Observations So Far
        </Heading>
        <Flex align="start">
          <BanditStatsTable banditEffects={armEffects} headerHeight={HEADER_HEIGHT} rowHeight={ROW_HEIGHT} />
          <Box flexGrow="1" minWidth="0" height={`${chartHeightPx}px`}>
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart
                onMouseLeave={handleHideTooltip}
                margin={{ top: HEADER_HEIGHT, right: 32, bottom: 0, left: 0 }}
              >
                {/* Handle explicit display of the tooltip to allow selecting and copying values. */}
                <Tooltip
                  active={tooltipState.active}
                  defaultIndex={0} // need a default to still show content if we first mouseover a CI instead of data point
                  wrapperStyle={{ pointerEvents: 'auto' }}
                  content={(props) => (
                    <CustomTooltip {...props} state={tooltipState} onMouseLeave={handleHideTooltip} />
                  )}
                />

                <CartesianGrid strokeDasharray="3 3" yAxisId="left" horizontal={false} syncWithTicks />

                <XAxis
                  type="number"
                  dataKey="postPredMean"
                  height={X_AXIS_HEIGHT}
                  interval="preserveStartEnd"
                  scale="linear"
                  domain={[minX, maxX]}
                  style={COMMON_AXIS_STYLE}
                  ticks={xGridPoints} // use our own ticks due to auto rendering issues
                  tickFormatter={formatValue}
                />
                <YAxis
                  type="category"
                  yAxisId="left"
                  orientation="left"
                  width={Y_AXIS_WIDTH_PX}
                  axisLine={false}
                  tick={false}
                  tickLine={false}
                  style={COMMON_AXIS_STYLE}
                  dataKey={(dataPoint: BanditEffectData) => dataPoint.armId}
                />

                {/* arm mean markers - vertical marker below points and CIs */}
                {banditEffects.map((e) => (
                  <ReferenceLine
                    key={e.armId}
                    x={e.postPredMean}
                    yAxisId="left"
                    stroke={COLORS.BASELINE}
                    strokeWidth={6}
                    strokeDasharray="2 1"
                  />
                ))}

                {/* Confidence intervals - place under points */}
                {banditEffects.map((e) => {
                  const strokeColor: string = COLORS.DEFAULT_CI;
                  return (
                    <HorizontalConfidenceInterval
                      key={e.armId}
                      armId={e.armId}
                      lower={e.postPredCI95Lower}
                      upper={e.postPredCI95Upper}
                      strokeColor={strokeColor}
                      onMouseEnter={() => handleShowTooltip(e)}
                      yAxisId="left"
                    />
                  );
                })}

                {/* Points showing the arm mean outcomes. No dataKey, as above: the axes' dataKeys position the points. */}
                <Scatter
                  onMouseEnter={handleScatterMouseEnter}
                  data={banditEffects}
                  yAxisId="left"
                  shape={(props: ScatterPointItem) => {
                    // Always return an element even if empty.
                    if (!props.payload) return <g />;

                    const { cx: centerX, cy: centerY } = props;
                    const fillColor: string = COLORS.DEFAULT;

                    return <circle cx={centerX} cy={centerY} r={6} fill={fillColor} stroke={COLORS.DEFAULT_CI} />;
                  }}
                />
              </ScatterChart>
            </ResponsiveContainer>
          </Box>
        </Flex>
      </Flex>
    </Flex>
  );
}
