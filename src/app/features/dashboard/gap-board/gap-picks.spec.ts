import { describe, expect, it } from 'vitest';
import {
  GapRow,
  continuationOf,
  diagnoseTape,
  emptyTableCopy,
  pickStocks,
  tapeHeadline,
} from './gap-picks';

function row(
  partial: Partial<GapRow> & { id: string; open: number; prevClose: number; last: number; side: GapRow['side'] },
): GapRow {
  const gapPts = partial.open - partial.prevClose;
  const gapPct = (gapPts / partial.prevClose) * 100;
  return {
    symbol: partial.id,
    label: partial.id,
    kind: 'stock',
    exchange: 'NSE',
    gapPts,
    gapPct,
    filled: false,
    ...partial,
  };
}

describe('gap picks', () => {
  it('classifies last vs open as extending, fading or filled', () => {
    expect(continuationOf({ open: 1119.1, prevClose: 1106.5, last: 1128.4, side: 'up' }).state).toBe(
      'extending',
    );
    expect(continuationOf({ open: 1105, prevClose: 1127.8, last: 1111.3, side: 'down' }).state).toBe(
      'fading',
    );
    expect(continuationOf({ open: 922.2, prevClose: 945, last: 948, side: 'down' }).state).toBe('filled');
  });

  it('keeps isolated names that hold the open and drops the IT pile', () => {
    const picks = pickStocks([
      row({ id: 'MAXHEALTH', side: 'up', open: 1119.1, prevClose: 1106.5, last: 1128.4 }),
      row({ id: 'TECHM', side: 'down', open: 922.2, prevClose: 945, last: 948 }),
      row({ id: 'INFY', side: 'down', open: 1105, prevClose: 1127.8, last: 1111.3 }),
      row({ id: 'WIPRO', side: 'down', open: 185.9, prevClose: 188.67, last: 189.4 }),
      row({ id: 'TCS', side: 'down', open: 2525, prevClose: 2562.1, last: 2541.1 }),
      row({ id: 'BAJAJ-AUTO', side: 'down', open: 10415, prevClose: 10480, last: 10340 }),
      row({ id: 'BAJAJFINSV', side: 'down', open: 1865, prevClose: 1872.4, last: 1852.3 }),
    ]);
    expect(picks.up.map((r) => r.id)).toEqual(['MAXHEALTH']);
    expect(picks.up[0].optionSide).toBe('CE');
    expect(picks.down.map((r) => r.id)).toEqual(['BAJAJ-AUTO']);
    expect(picks.down[0].optionSide).toBe('PE');
  });

  it('keeps one IT name when several still extend', () => {
    const picks = pickStocks([
      row({ id: 'TCS', side: 'down', open: 2500, prevClose: 2600, last: 2480 }),
      row({ id: 'INFY', side: 'down', open: 1100, prevClose: 1200, last: 1090 }),
    ]);
    expect(picks.down.map((r) => r.id)).toEqual(['INFY']);
  });

  it('empty lists: faded means stocks moved, waiting means feed, quiet means flat', () => {
    const fadedRows = [row({ id: 'TCS', side: 'down', open: 3000, prevClose: 3120, last: 3010 })];
    const faded = diagnoseTape({
      connected: true,
      stocks: fadedRows,
      picks: pickStocks(fadedRows),
    });
    expect(faded.kind).toBe('faded');
    expect(tapeHeadline(faded)).toMatch(/Stocks did move/);
    expect(emptyTableCopy(faded, 'down', false)).toMatch(/Show all gaps/);

    const waitRows: GapRow[] = [
      {
        id: 'INFY',
        symbol: 'INFY',
        label: 'INFY',
        kind: 'stock',
        exchange: 'NSE',
        open: null,
        prevClose: 1500,
        last: 1540,
        gapPts: null,
        gapPct: null,
        side: 'wait',
        filled: false,
      },
    ];
    const waiting = diagnoseTape({
      connected: true,
      stocks: waitRows,
      picks: pickStocks(waitRows),
    });
    expect(waiting.kind).toBe('waiting');
    expect(tapeHeadline(waiting)).toMatch(/not the same as no stocks moving/);

    const disc = diagnoseTape({
      connected: false,
      needTotp: true,
      stocks: [],
      picks: { up: [], down: [], minGapPct: 0.5 },
    });
    expect(disc.kind).toBe('disconnected');
    expect(tapeHeadline(disc)).toMatch(/not connected/);
    expect(emptyTableCopy(disc, 'up', false)).toMatch(/Connect Angel One/);

    const quietRows = [row({ id: 'SBIN', side: 'flat', open: 800, prevClose: 800, last: 801 })];
    const quiet = diagnoseTape({
      connected: true,
      stocks: quietRows,
      picks: pickStocks(quietRows),
    });
    expect(quiet.kind).toBe('quiet');
    expect(emptyTableCopy(quiet, 'up', false)).toMatch(/tape is flat/);
  });
});
