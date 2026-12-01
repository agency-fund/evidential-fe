'use client';
import { ExclamationTriangleIcon, InfoCircledIcon } from '@radix-ui/react-icons';
import { Box, Callout, Card, Flex, Heading, Separator, Text } from '@radix-ui/themes';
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
  YAxisTickContentProps,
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
import { useLayoutEffect, useRef, useState } from 'react';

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

// Column widths for the custom tick table to align each tick's data since we can't use a grid.
const FREQ_COL_WIDTHS = {
  name: 88,
  mean: 72,
  diff: 72,
  pct: 68,
} as const;

// Column widths for bandit tick table (simpler: name, mean, std)
const BANDIT_COL_WIDTHS = {
  name: 88,
  mean: 72,
  std: 72,
} as const;

// The arm-name column grows to the widest rendered name and stops here. Wider names truncate.
const LONGER_NAME_WIDTH_PX = 180;
// Glyphs can be a fraction wider than the box that holds them, which is enough to trip
// text-overflow. This slack also keeps the last letter off the column rule.
const NAME_WIDTH_SLACK_PX = 4;

// Off-screen so measuring the names cannot change the chart layout or the page scrollbar.
const ARM_NAME_PROBE_STYLE = {
  position: 'fixed',
  left: -10000,
  top: 0,
  visibility: 'hidden',
  pointerEvents: 'none',
  whiteSpace: 'nowrap',
} as const;

// Height of each row in the custom tick table.
const ROW_HEIGHT = 64;
// Height of the header attached to the topmost (last) row in the custom tick table.
const HEADER_HEIGHT = 26;
// Height of the XAxis for use in the total chart height calculation.
const X_AXIS_HEIGHT = 28;

// Calculate the total width of the stats table info we'll render alongside each arm tick.
function getYAxisCustomContentWidthPx(isFrequentist: boolean, nameWidthPxOverride?: number) {
  const nameWidth = nameWidthPxOverride ?? (isFrequentist ? FREQ_COL_WIDTHS.name : BANDIT_COL_WIDTHS.name);
  if (isFrequentist) {
    return FREQ_COL_WIDTHS.mean + FREQ_COL_WIDTHS.diff + FREQ_COL_WIDTHS.pct + nameWidth;
  }
  return BANDIT_COL_WIDTHS.mean + BANDIT_COL_WIDTHS.std + nameWidth;
}

// Fit the widest rendered arm name, without shrinking below the default column or growing past the cap.
function fitArmNameColumnWidthPx(measuredWidthPx: number, defaultWidthPx: number): number {
  if (!Number.isFinite(measuredWidthPx) || measuredWidthPx <= 0) return defaultWidthPx;
  return Math.min(LONGER_NAME_WIDTH_PX, Math.max(defaultWidthPx, Math.ceil(measuredWidthPx + NAME_WIDTH_SLACK_PX)));
}

function banditForestXAxis(values: number[], minHint?: number, maxHint?: number) {
  const [minX, maxX] = computeAxisBounds(values, minHint, maxHint);
  return { minX, maxX, ticks: evenAxisTicks(minX, maxX) };
}

type RechartsTickPropsWeUse = Pick<YAxisTickContentProps, 'index' | 'payload' | 'x' | 'y'>;
// Additional props we want to pass along to CustomFreqYAxisTick
interface CustomYAxisTickProps<T extends EffectSizeData | BanditEffectData> extends RechartsTickPropsWeUse {
  allArmEffects: T[];
  isTopmost: boolean;
  nameWidthPx: number; // to allow dynamic sizing of the name column
  totalWidthPx: number; // to properly position and size the svg container for each row
}

// Custom Y-axis tick for frequentist plots that renders additional stats per arm in a tabular format.
function CustomFreqYAxisTick({
  x = 0,
  y = 0,
  payload,
  allArmEffects,
  isTopmost,
  nameWidthPx,
  totalWidthPx,
}: CustomYAxisTickProps<EffectSizeData>) {
  const armName = String(payload.value ?? '');
  const armData = allArmEffects.find((e) => e.armName === armName);
  if (!armData) return null;

  const isSignificantVariant = !armData.isBaseline && armData.significant;
  const significanceStyle = isSignificantVariant
    ? { color: armData.absDifference > 0 ? COLORS.POSITIVE_CI : COLORS.NEGATIVE_CI }
    : undefined;

  const startX = Number(x) - totalWidthPx;
  const yPosition = Number(y);

  return (
    <g>
      {isTopmost && (
        // Position header row by specifying the top-left corner of the svg container and its size.
        <foreignObject
          x={startX}
          y={yPosition - HEADER_HEIGHT - ROW_HEIGHT / 2}
          width={totalWidthPx}
          height={HEADER_HEIGHT}
        >
          <Box>
            <Flex align="center" justify="between" height="100%">
              <Box width={`${nameWidthPx}px`}>
                <Text size="2" weight="bold">
                  Arm
                </Text>
              </Box>
              <Box width={`${FREQ_COL_WIDTHS.mean}px`} pl="2">
                <Text size="2" weight="bold">
                  Mean
                </Text>
              </Box>
              <Box width={`${FREQ_COL_WIDTHS.diff}px`}>
                <Text size="2" weight="bold">
                  Diff
                </Text>
              </Box>
              <Box width={`${FREQ_COL_WIDTHS.pct}px`}>
                <Text size="2" weight="bold">
                  Diff %
                </Text>
              </Box>
            </Flex>
            <Separator size="4" style={{ height: '2px', backgroundColor: 'var(--gray-10)' }} />
          </Box>
        </foreignObject>
      )}

      <foreignObject x={startX} y={yPosition - ROW_HEIGHT / 2} width={totalWidthPx} height={ROW_HEIGHT}>
        <Separator size="4" />
        <Flex align="center" height="100%">
          {/* Text truncate was not working nested under Box, so use a fix-width Flex */}
          <Flex width={`${nameWidthPx}px`} minWidth="0">
            <Text size="3" title={armName} truncate>
              {armName}
            </Text>
          </Flex>
          <Separator size="4" orientation="vertical" />
          <Box width={`${FREQ_COL_WIDTHS.mean}px`} pl="1">
            <Text size="3">{formatValue(armData.absEffect)}</Text>
          </Box>
          <Box width={`${FREQ_COL_WIDTHS.diff}px`}>
            <Text size="3">{armData.isBaseline ? '--' : formatValue(armData.absDifference)}</Text>
          </Box>
          <Box width={`${FREQ_COL_WIDTHS.pct}px`}>
            <Text size="3" weight={isSignificantVariant ? 'bold' : undefined} style={significanceStyle}>
              {armData.isBaseline ? '--' : formatPct(armData.relEffectPct)}
            </Text>
          </Box>
        </Flex>
      </foreignObject>
    </g>
  );
}

// Custom Y-axis tick for bandit plots that renders additional stats per arm in a tabular format.
function CustomBanditYAxisTick({
  x = 0,
  y = 0,
  payload,
  allArmEffects,
  isTopmost,
  nameWidthPx,
  totalWidthPx,
}: CustomYAxisTickProps<BanditEffectData>) {
  const armName = String(payload.value ?? '');
  const armData = allArmEffects.find((e) => e.armName === armName);
  if (!armData) return null;

  const startX = Number(x) - totalWidthPx;
  const yPosition = Number(y);

  return (
    <g>
      {isTopmost && (
        <foreignObject
          x={startX}
          y={yPosition - HEADER_HEIGHT - ROW_HEIGHT / 2}
          width={totalWidthPx}
          height={HEADER_HEIGHT}
        >
          <Box>
            <Flex align="center" justify="between" height="100%">
              <Box width={`${nameWidthPx}px`}>
                <Text size="2" weight="bold">
                  Arm
                </Text>
              </Box>
              <Box width={`${BANDIT_COL_WIDTHS.mean}px`} pl="2">
                <Text size="2" weight="bold">
                  Mean
                </Text>
              </Box>
              <Box width={`${BANDIT_COL_WIDTHS.std}px`}>
                <Text size="2" weight="bold">
                  StdDev
                </Text>
              </Box>
            </Flex>
            <Separator size="4" style={{ height: '2px', backgroundColor: 'var(--gray-10)' }} />
          </Box>
        </foreignObject>
      )}

      <foreignObject x={startX} y={yPosition - ROW_HEIGHT / 2} width={totalWidthPx} height={ROW_HEIGHT}>
        <Separator size="4" />
        <Flex align="center" height="100%">
          <Flex width={`${nameWidthPx}px`} minWidth="0">
            <Text size="3" title={armName} truncate>
              {armName}
            </Text>
          </Flex>
          <Separator size="4" orientation="vertical" />
          <Box width={`${BANDIT_COL_WIDTHS.mean}px`} pl="1">
            <Text size="3">{formatValue(armData.postPredMean)}</Text>
          </Box>
          <Box width={`${BANDIT_COL_WIDTHS.std}px`}>
            <Text size="3">{formatValue(armData.postPredStd)}</Text>
          </Box>
        </Flex>
      </foreignObject>
    </g>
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

// Recharts needs the Y-axis width as a number, and each arm row is its own foreignObject,
// so the name column cannot size itself with CSS. Measure the same Text the table renders.
interface ArmNameProbeProps {
  names: string[];
  defaultWidthPx: number;
  onWidth: (widthPx: number) => void;
}

function ArmNameProbe({ names, defaultWidthPx, onWidth }: ArmNameProbeProps) {
  const probeRef = useRef<HTMLDivElement>(null);
  const namesKey = names.join('\u0000');

  useLayoutEffect(() => {
    const probe = probeRef.current;
    if (!probe) return;

    const measure = () => {
      const measured = Math.max(0, ...Array.from(probe.children, (child) => child.getBoundingClientRect().width));
      onWidth(fitArmNameColumnWidthPx(measured, defaultWidthPx));
    };

    measure();
    document.fonts.addEventListener('loadingdone', measure);
    return () => document.fonts.removeEventListener('loadingdone', measure);
  }, [namesKey, defaultWidthPx, onWidth]);

  return (
    <div ref={probeRef} aria-hidden style={ARM_NAME_PROBE_STYLE}>
      {names.map((name, index) => (
        <Text key={`${index}:${name}`} as="div" size="3" style={{ width: 'max-content', whiteSpace: 'nowrap' }}>
          {name}
        </Text>
      ))}
    </div>
  );
}

export function ForestPlot({
  effectSizes: specEffectSizes,
  banditEffects: specBanditEffects,
  minX: minXProp,
  maxX: maxXProp,
}: ForestPlotProps) {
  // Our custom state gives us more control over the data to use in the tooltip vs the default props.
  const [tooltipState, setTooltipState] = useState<TooltipState>({ active: false, payload: null });
  const armNames = (specEffectSizes ?? specBanditEffects ?? []).map((effect) => effect.armName);
  const defaultNameWidthPx = specEffectSizes ? FREQ_COL_WIDTHS.name : BANDIT_COL_WIDTHS.name;
  const [nameWidthPx, setNameWidthPx] = useState<number>(defaultNameWidthPx);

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

  // Calculate various dimensions for sizing the Y-axis and its contents.
  const totalWidthPx = getYAxisCustomContentWidthPx(isFrequentist, nameWidthPx);
  // Use wider axis to accommodate the table display, with extra padding for the actual tick mark.
  const yLeftAxisWidthPx = 10 + totalWidthPx;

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
        <ArmNameProbe names={armNames} defaultWidthPx={defaultNameWidthPx} onWidth={setNameWidthPx} />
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

        <Box height={`${chartHeightPx}px`}>
          <Heading size="2" align="center">
            Difference from {baselineArm.armName}
          </Heading>
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart onMouseLeave={handleHideTooltip} margin={{ top: HEADER_HEIGHT, right: 32 }}>
              {/* Handle explicit display of the tooltip to allow selecting and copying values. */}
              <Tooltip
                active={tooltipState.active}
                defaultIndex={0} // need a default to still show content if we first mouseover a CI instead of data point
                wrapperStyle={{ pointerEvents: 'auto' }}
                content={(props) => <CustomTooltip {...props} state={tooltipState} onMouseLeave={handleHideTooltip} />}
              />

              <CartesianGrid strokeDasharray="3 3" />

              <XAxis
                type="number"
                dataKey="absDifference"
                interval={0} // always show our ticks, to ensure the 0-point is always visible
                scale="linear"
                domain={[minX, maxX]}
                style={COMMON_AXIS_STYLE}
                ticks={xGridPoints} // use our own ticks due to auto rendering issues
                tickFormatter={formatValue}
              />

              {/* Use the left y-axis to display arm names with stats table */}
              <YAxis
                type="category"
                yAxisId="left"
                orientation="left"
                width={yLeftAxisWidthPx}
                style={COMMON_AXIS_STYLE}
                dataKey={(dataPoint: EffectSizeData) => dataPoint.armName}
                tick={(props: RechartsTickPropsWeUse) => {
                  // After reversing spec order, the last row is spec index 0, which sits at the top of the chart.
                  const isTopmost = props.index === effectSizes.length - 1;
                  return (
                    <CustomFreqYAxisTick
                      {...props}
                      allArmEffects={effectSizes}
                      isTopmost={isTopmost}
                      nameWidthPx={nameWidthPx}
                      totalWidthPx={totalWidthPx}
                    />
                  );
                }}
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
    );
  } else if (isBandit) {
    return (
      <Flex direction="column" gap="3">
        <ArmNameProbe names={armNames} defaultWidthPx={defaultNameWidthPx} onWidth={setNameWidthPx} />
        <Box height={`${chartHeightPx}px`}>
          <Heading size="2" align="center">
            Estimated Average Outcomes Given Observations So Far
          </Heading>
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart onMouseLeave={handleHideTooltip} margin={{ top: HEADER_HEIGHT, right: 32 }}>
              {/* Handle explicit display of the tooltip to allow selecting and copying values. */}
              <Tooltip
                active={tooltipState.active}
                defaultIndex={0} // need a default to still show content if we first mouseover a CI instead of data point
                wrapperStyle={{ pointerEvents: 'auto' }}
                content={(props) => <CustomTooltip {...props} state={tooltipState} onMouseLeave={handleHideTooltip} />}
              />

              <CartesianGrid strokeDasharray="3 3" />

              <XAxis
                type="number"
                dataKey="postPredMean"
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
                width={yLeftAxisWidthPx}
                style={COMMON_AXIS_STYLE}
                dataKey={(dataPoint: BanditEffectData) => dataPoint.armName}
                tick={(props: RechartsTickPropsWeUse) => {
                  const isTopmost = props.index === banditEffects.length - 1;
                  return (
                    <CustomBanditYAxisTick
                      {...props}
                      allArmEffects={banditEffects}
                      isTopmost={isTopmost}
                      nameWidthPx={nameWidthPx}
                      totalWidthPx={totalWidthPx}
                    />
                  );
                }}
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
    );
  } else return null;
}
