export type DeskMode = 'paper' | 'live';
export type EntryVariant = 'A' | 'B';
export type CapitalMode = 'custom' | 'broker';

export interface ExitRule {
  id: string;
  group: 'Fixed' | 'Trail' | 'Market' | 'Hybrid';
  label: string;
  hint: string;
}

export const EXIT_RULES: ExitRule[] = [
  { id: 'fix-2000', group: 'Fixed', label: 'Fixed ₹2,000', hint: 'Net profit target ₹2,000' },
  { id: 'fix-2500', group: 'Fixed', label: 'Fixed ₹2,500', hint: 'Net profit target ₹2,500' },
  { id: 'fix-3000', group: 'Fixed', label: 'Fixed ₹3,000', hint: 'Net profit target ₹3,000' },
  { id: 'trail-500', group: 'Trail', label: 'Trail ₹500', hint: 'Arms at ₹2,000 · protect ~₹1,500' },
  { id: 'trail-300', group: 'Trail', label: 'Trail ₹300', hint: 'Arms at ₹2,000 · protect ~₹1,700' },
  { id: 'trail-700', group: 'Trail', label: 'Trail ₹700', hint: 'Arms at ₹2,000 · protect ~₹1,300' },
  { id: 'rev-5m', group: 'Market', label: '5-min reversal', hint: 'Confirmation rule not locked yet' },
  { id: 'rev-vwap', group: 'Market', label: 'VWAP reversal', hint: 'Confirmation rule not locked yet' },
  { id: 'hyb-5m', group: 'Hybrid', label: 'Trail + 5-min', hint: 'Trail plus five-minute reversal' },
  { id: 'hyb-vwap', group: 'Hybrid', label: 'Trail + VWAP + 5-min', hint: 'Trail plus VWAP and five-minute' },
];

export interface DeskConfig {
  mode: DeskMode;
  entry: EntryVariant;
  exitId: string;
  lots: number;
  capitalMode: CapitalMode;
  customCapitalRs: number;
  maxRiskRs: number;
  running: boolean;
}

export function defaultDeskConfig(): DeskConfig {
  return {
    mode: 'paper',
    entry: 'A',
    exitId: 'trail-500',
    lots: 1,
    capitalMode: 'custom',
    customCapitalRs: 100000,
    maxRiskRs: 1500,
    running: false,
  };
}
