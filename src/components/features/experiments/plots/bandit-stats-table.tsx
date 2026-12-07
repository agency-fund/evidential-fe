'use client';
import { Flex, Grid, Text } from '@radix-ui/themes';
import { Fragment } from 'react';
import { BanditEffectData, formatValue } from './forest-plot-utils';

// The arm-name column grows to fit its content between MIN_NAME_WIDTH_PX and whatever fits inside
// the grid's 50% maxWidth cap; names wider than that truncate.
const MIN_NAME_WIDTH_PX = 88;
const BANDIT_COL_WIDTHS = { mean: 72, std: 72 } as const;
const BANDIT_TABLE_COLUMNS = `minmax(${MIN_NAME_WIDTH_PX}px, 1fr) ${BANDIT_COL_WIDTHS.mean}px ${BANDIT_COL_WIDTHS.std}px`;
const BANDIT_TABLE_MIN_WIDTH_PX = MIN_NAME_WIDTH_PX + BANDIT_COL_WIDTHS.mean + BANDIT_COL_WIDTHS.std;

const HEADER_BORDER_STYLE = { borderBottom: '2px solid var(--gray-10)' } as const;
const ROW_BORDER_STYLE = { borderTop: '1px solid var(--gray-a6)' } as const;
const ARM_CELL_STYLE = { borderRight: '1px solid var(--gray-a6)' } as const;
const ARM_CELL_WITH_ROW_BORDER_STYLE = { ...ARM_CELL_STYLE, ...ROW_BORDER_STYLE } as const;

export interface BanditStatsTableProps {
  /** Arm rows in top-to-bottom display order. */
  banditEffects: BanditEffectData[];
  headerHeight: number;
  rowHeight: number;
}

export function BanditStatsTable({ banditEffects, headerHeight, rowHeight }: BanditStatsTableProps) {
  return (
    <Grid
      flexShrink="0"
      minWidth={`${BANDIT_TABLE_MIN_WIDTH_PX}px`}
      maxWidth="50%"
      columns={BANDIT_TABLE_COLUMNS}
      rows={`${headerHeight}px repeat(${banditEffects.length}, ${rowHeight}px)`}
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
