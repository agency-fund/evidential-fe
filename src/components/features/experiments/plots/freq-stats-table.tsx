'use client';
import { Flex, Grid, Text } from '@radix-ui/themes';
import { Fragment } from 'react';
import { FreqEffectSizeData, formatPct, formatValue, NEGATIVE_COLOR, POSITIVE_COLOR } from './forest-plot-utils';

// The arm-name column grows to fit its content between MIN_NAME_WIDTH_PX and whatever fits inside
// the grid's 50% maxWidth cap; names wider than that truncate.
const MIN_NAME_WIDTH_PX = 88;
const FREQ_COL_WIDTHS = { mean: 72, diff: 72, pct: 68 } as const;
const FREQ_TABLE_COLUMNS = `minmax(${MIN_NAME_WIDTH_PX}px, 1fr) ${FREQ_COL_WIDTHS.mean}px ${FREQ_COL_WIDTHS.diff}px ${FREQ_COL_WIDTHS.pct}px`;
const FREQ_TABLE_MIN_WIDTH_PX = MIN_NAME_WIDTH_PX + FREQ_COL_WIDTHS.mean + FREQ_COL_WIDTHS.diff + FREQ_COL_WIDTHS.pct;

const HEADER_BORDER_STYLE = { borderBottom: '2px solid var(--gray-10)' } as const;
const ROW_BORDER_STYLE = { borderTop: '1px solid var(--gray-a6)' } as const;
const ARM_CELL_STYLE = { borderRight: '1px solid var(--gray-a6)' } as const;
const ARM_CELL_WITH_ROW_BORDER_STYLE = { ...ARM_CELL_STYLE, ...ROW_BORDER_STYLE } as const;

export interface FreqStatsTableProps {
  /** Arm rows in top-to-bottom display order. */
  effectSizes: FreqEffectSizeData[];
  headerHeight: number;
  rowHeight: number;
}

export function FreqStatsTable({ effectSizes, headerHeight, rowHeight }: FreqStatsTableProps) {
  return (
    <Grid
      flexShrink="0"
      minWidth={`${FREQ_TABLE_MIN_WIDTH_PX}px`}
      maxWidth="50%"
      columns={FREQ_TABLE_COLUMNS}
      rows={`${headerHeight}px repeat(${effectSizes.length}, ${rowHeight}px)`}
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
          ? { color: arm.absDifference > 0 ? POSITIVE_COLOR : NEGATIVE_COLOR }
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
