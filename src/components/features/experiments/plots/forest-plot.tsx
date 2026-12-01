'use client';
import { ExclamationTriangleIcon, InfoCircledIcon } from '@radix-ui/react-icons';
import { Box, Callout, Card, Flex, Grid, Heading, Text } from '@radix-ui/themes';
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
  EffectSizeData,
  NEGATIVE_COLOR,
  NEGATIVE_LIGHT_COLOR,
  POSITIVE_COLOR,
  POSITIVE_LIGHT_COLOR,
} from './forest-plot-utils';
import { Fragment, useState } from 'react';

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
  effectSizes?: EffectSizeData[];
  banditEffects?: BanditEffectData[];
  // If provided, use these values as hints for the x-axis domain.
  // May still be adjusted to accommodate the displayed effect sizes.
  minX?: number;
  maxX?: number;
}

const isFrequentistPayload = (payload: EffectSizeData | BanditEffectData): payload is EffectSizeData => {
  return 'isBaseline' in payload;
};

const isBanditPayload = (payload: EffectSizeData | BanditEffectData): payload is BanditEffectData => {
  return 'postPredMean' in payload;
};

// Function to create a diamond shape
const createDiamondShape = (cx: number = 0, cy: number = 0, size: number = 6) => {
  return `${cx},${cy - size} ${cx + size},${cy} ${cx},${cy + size} ${cx - size},${cy}`;
};

const formatValue = (value: number): string => {
  if (!Number.isFinite(value)) return '--';
  // Show <= 2 decimal places only for values < 100
  const formatted =
    Math.abs(value) >= 100 || value === 0
      ? value.toFixed()
      : Math.abs(value) >= 1
        ? value.toFixed(1)
        : value.toFixed(2);
  // Drop the sign of tiny negative values that round to zero, e.g. "-0.00" from floating-point noise.
  return formatted.replace(/^-(?=[0.]+$)/, '');
};

const formatPct = (value: number): string => {
  if (!isFinite(value)) return '--';
  // Cap large percentages so they fit in the table column; the tooltip shows the exact value.
  // The cap starts at 999.5 because formatValue rounds 999.5 up to "1000".
  if (value >= 999.5) return '>999%';
  if (value <= -999.5) return '<-999%';
  return `${formatValue(value)}%`;
};

// The arm-name column grows to fit its content between MIN_NAME_WIDTH_PX and whatever fits inside
// the grid's 50% maxWidth cap; names wider than that truncate.
const MIN_NAME_WIDTH_PX = 88;
const FREQ_COL_WIDTHS = { mean: 72, diff: 72, pct: 68 } as const;
const BANDIT_COL_WIDTHS = { mean: 72, std: 72 } as const;

const FREQ_TABLE_COLUMNS = `minmax(${MIN_NAME_WIDTH_PX}px, 1fr) ${FREQ_COL_WIDTHS.mean}px ${FREQ_COL_WIDTHS.diff}px ${FREQ_COL_WIDTHS.pct}px`;
const BANDIT_TABLE_COLUMNS = `minmax(${MIN_NAME_WIDTH_PX}px, 1fr) ${BANDIT_COL_WIDTHS.mean}px ${BANDIT_COL_WIDTHS.std}px`;
const FREQ_TABLE_MIN_WIDTH_PX = MIN_NAME_WIDTH_PX + FREQ_COL_WIDTHS.mean + FREQ_COL_WIDTHS.diff + FREQ_COL_WIDTHS.pct;
const BANDIT_TABLE_MIN_WIDTH_PX = MIN_NAME_WIDTH_PX + BANDIT_COL_WIDTHS.mean + BANDIT_COL_WIDTHS.std;

// Shared geometry between the HTML stats table and the Recharts ScatterChart so rows align 1:1 with band centers.
const ROW_HEIGHT = 64;
const HEADER_HEIGHT = 26;
const X_AXIS_HEIGHT = 30;
// Leaves room for Recharts' 6px tick mark plus a small gap between the table and the Y-axis line.
const Y_AXIS_WIDTH_PX = 10;

const HEADER_BORDER_STYLE = { borderBottom: '2px solid var(--gray-10)' } as const;
const ROW_BORDER_STYLE = { borderTop: '1px solid var(--gray-a6)' } as const;
const ARM_CELL_STYLE = { borderRight: '1px solid var(--gray-a6)' } as const;
const ARM_CELL_WITH_ROW_BORDER_STYLE = { ...ARM_CELL_STYLE, ...ROW_BORDER_STYLE } as const;

function banditForestXAxis(values: number[], minHint?: number, maxHint?: number) {
  const [minX, maxX] = computeAxisBounds(values, minHint, maxHint);
  return { minX, maxX, ticks: evenAxisTicks(minX, maxX) };
}

interface FreqStatsTableProps {
  /** Arm rows in top-to-bottom display order. */
  effectSizes: EffectSizeData[];
}

function FreqStatsTable({ effectSizes }: FreqStatsTableProps) {
  return (
    <Grid
      flexShrink="0"
      minWidth={`${FREQ_TABLE_MIN_WIDTH_PX}px`}
      maxWidth="50%"
      columns={FREQ_TABLE_COLUMNS}
      rows={`${HEADER_HEIGHT}px repeat(${effectSizes.length}, ${ROW_HEIGHT}px)`}
    >
      <Flex align="center" pr="2" style={HEADER_BORDER_STYLE}>
        <Text size="2" weight="bold">
          Arm
        </Text>
      </Flex>
      <Flex align="center" pl="2" style={HEADER_BORDER_STYLE}>
        <Text size="2" weight="bold">
          Mean
        </Text>
      </Flex>
      <Flex align="center" style={HEADER_BORDER_STYLE}>
        <Text size="2" weight="bold">
          Diff
        </Text>
      </Flex>
      <Flex align="center" style={HEADER_BORDER_STYLE}>
        <Text size="2" weight="bold">
          Diff %
        </Text>
      </Flex>

      {effectSizes.map((arm, index) => {
        const isSignificantVariant = !arm.isBaseline && arm.significant;
        const significanceStyle = isSignificantVariant
          ? { color: arm.absDifference > 0 ? COLORS.POSITIVE_CI : COLORS.NEGATIVE_CI }
          : undefined;
        const rowBorderStyle = index > 0 ? ROW_BORDER_STYLE : undefined;
        const armCellStyle = index > 0 ? ARM_CELL_WITH_ROW_BORDER_STYLE : ARM_CELL_STYLE;

        return (
          <Fragment key={arm.armId}>
            <Flex align="center" minWidth="0" pr="2" style={armCellStyle}>
              <Text size="3" title={arm.armName} truncate>
                {arm.armName}
              </Text>
            </Flex>
            <Flex align="center" pl="2" style={rowBorderStyle}>
              <Text size="3">{formatValue(arm.absEffect)}</Text>
            </Flex>
            <Flex align="center" style={rowBorderStyle}>
              <Text size="3">{arm.isBaseline ? '--' : formatValue(arm.absDifference)}</Text>
            </Flex>
            <Flex align="center" style={rowBorderStyle}>
              <Text size="3" weight={isSignificantVariant ? 'bold' : undefined} style={significanceStyle}>
                {arm.isBaseline ? '--' : formatPct(arm.relEffectPct)}
              </Text>
            </Flex>
          </Fragment>
        );
      })}
    </Grid>
  );
}

interface BanditStatsTableProps {
  /** Arm rows in top-to-bottom display order. */
  banditEffects: BanditEffectData[];
}

function BanditStatsTable({ banditEffects }: BanditStatsTableProps) {
  return (
    <Grid
      flexShrink="0"
      minWidth={`${BANDIT_TABLE_MIN_WIDTH_PX}px`}
      maxWidth="50%"
      columns={BANDIT_TABLE_COLUMNS}
      rows={`${HEADER_HEIGHT}px repeat(${banditEffects.length}, ${ROW_HEIGHT}px)`}
    >
      <Flex align="center" pr="2" style={HEADER_BORDER_STYLE}>
        <Text size="2" weight="bold">
          Arm
        </Text>
      </Flex>
      <Flex align="center" pl="2" style={HEADER_BORDER_STYLE}>
        <Text size="2" weight="bold">
          Mean
        </Text>
      </Flex>
      <Flex align="center" style={HEADER_BORDER_STYLE}>
        <Text size="2" weight="bold">
          StdDev
        </Text>
      </Flex>

      {banditEffects.map((arm, index) => {
        const rowBorderStyle = index > 0 ? ROW_BORDER_STYLE : undefined;
        const armCellStyle = index > 0 ? ARM_CELL_WITH_ROW_BORDER_STYLE : ARM_CELL_STYLE;

        return (
          <Fragment key={arm.armId}>
            <Flex align="center" minWidth="0" pr="2" style={armCellStyle}>
              <Text size="3" title={arm.armName} truncate>
                {arm.armName}
              </Text>
            </Flex>
            <Flex align="center" pl="2" style={rowBorderStyle}>
              <Text size="3">{formatValue(arm.postPredMean)}</Text>
            </Flex>
            <Flex align="center" style={rowBorderStyle}>
              <Text size="3">{formatValue(arm.postPredStd)}</Text>
            </Flex>
          </Fragment>
        );
      })}
    </Grid>
  );
}

// Custom tooltip content is normally passed TooltipContentProps. We also want to pass in our custom
// TooltipState to allow overriding the payload (if the user mouseover's a CI) that would otherwise
// be associated with the scatterchart data's activeIndex.
type TooltipState = {
  active: boolean;
  payload: EffectSizeData | BanditEffectData | null;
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
  const data = state?.payload ?? payload[0].payload;

  if (isFrequentistPayload(data)) {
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
  } else if (isBanditPayload(data)) {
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
  return null;
}

export function ForestPlot({
  effectSizes: specEffectSizes,
  banditEffects: specBanditEffects,
  minX: minXProp,
  maxX: maxXProp,
}: ForestPlotProps) {
  // Our custom state gives us more control over the data to use in the tooltip vs the default props.
  const [tooltipState, setTooltipState] = useState<TooltipState>({ active: false, payload: null });

  const handleShowTooltip = (payload: EffectSizeData | BanditEffectData | null) => {
    setTooltipState({ active: true, payload });
  };
  const handleScatterMouseEnter = (point: ScatterPointItem) => {
    const payload = point.payload as EffectSizeData | BanditEffectData | undefined;
    handleShowTooltip(payload ?? null);
  };
  const handleHideTooltip = () => setTooltipState({ active: false, payload: null });

  // Only render if we have data
  if ((!specEffectSizes && !specBanditEffects) || (specEffectSizes?.length === 0 && specBanditEffects?.length === 0)) {
    return (
      <Callout.Root color={'orange'}>
        <Callout.Icon>
          <InfoCircledIcon />
        </Callout.Icon>
        <Callout.Text>No analysis to display yet.</Callout.Text>
      </Callout.Root>
    );
  }

  // Recharts category Y draws index 0 at the bottom. Reverse so spec index 0 is at the top.
  const effectSizes = specEffectSizes?.toReversed();
  const banditEffects = specBanditEffects?.toReversed();

  const isFrequentist = effectSizes !== undefined;
  const isBandit = banditEffects !== undefined;

  // Flatten effect sizes into array of CI bounds for axis calculation.
  // Skip the baseline arm's CI: it is not drawn, and including it would stretch the domain
  // symmetrically around 0 even when every treatment interval sits on one side.
  const xAxisValues = isFrequentist
    ? effectSizes.flatMap((d) =>
        d.isBaseline || !Number.isFinite(d.ci95) ? [d.absDifference] : [d.absDifference, d.ci95Lower, d.ci95Upper],
      )
    : banditEffects!.flatMap((d) => [
        Math.min(d.postPredabsCI95Lower, d.priorPredabsCI95Lower),
        Math.max(d.postPredabsCI95Upper, d.priorPredabsCI95Upper),
      ]);
  const {
    minX,
    maxX,
    ticks: xGridPoints,
  } = isFrequentist
    ? computeFrequentistForestXAxis(xAxisValues, minXProp, maxXProp)
    : banditForestXAxis(xAxisValues, minXProp, maxXProp);

  // Adjust plot height based on the number of arms.
  const lenEffects = isFrequentist ? effectSizes.length : banditEffects!.length;
  const chartHeightPx = ROW_HEIGHT * lenEffects + HEADER_HEIGHT + X_AXIS_HEIGHT;

  if (isFrequentist) {
    if (!specEffectSizes) return null;
    const missingControlArm = specEffectSizes.find((e) => e.isBaseline && e.isMissingAllValues);
    const baselineArm = specEffectSizes.find((e) => e.isBaseline) ?? specEffectSizes[0];
    // Filter arms with issues and create specific messages for each. Without control values, no arm has
    // statistical results, so a single message about the control replaces those warnings.
    const armsWithIssues = missingControlArm
      ? specEffectSizes.filter((e) => e.isMissingAllValues && !e.isBaseline)
      : specEffectSizes.filter((e) => e.isMissingAllValues || e.invalidStatTest);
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
            <FreqStatsTable effectSizes={specEffectSizes} />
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

                  <CartesianGrid strokeDasharray="3 3" />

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
                    tick={false}
                    style={COMMON_AXIS_STYLE}
                    dataKey={(dataPoint: EffectSizeData) => dataPoint.armName}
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
                        armName={d.armName}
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
                        props.payload as EffectSizeData;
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
  } else if (isBandit) {
    if (!specBanditEffects) return null;
    return (
      <Flex direction="column" gap="3">
        <Flex direction="column" gap="2">
          <Heading size="2" align="center">
            Estimated Average Outcomes Given Observations So Far
          </Heading>
          <Flex align="start">
            <BanditStatsTable banditEffects={specBanditEffects} />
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

                  <CartesianGrid strokeDasharray="3 3" />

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
                    tick={false}
                    style={COMMON_AXIS_STYLE}
                    dataKey={(dataPoint: BanditEffectData) => dataPoint.armName}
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
                        armName={e.armName}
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
  } else return null;
}
