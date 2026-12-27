/**
 * 硬貨の定義。volume は実物の重さと材質の密度からの概算 (cm³)。
 * design は実在の貨幣の図柄を使わない、水の生き物をテーマにしたオリジナル。
 */
export const COINS = [
  { value: 1, label: '1', volume: 0.37, design: { color: '#ff7eb6', motif: 'drop', outline: 'circle' } },
  { value: 5, label: '5', volume: 0.44, design: { color: '#ffb000', motif: 'star', outline: 'pentagon' } },
  { value: 10, label: '10', volume: 0.51, design: { color: '#ff5a36', motif: 'fish', outline: 'scallop' } },
  { value: 50, label: '50', volume: 0.45, design: { color: '#22c55e', motif: 'leaf', outline: 'hexagon' } },
  { value: 100, label: '100', volume: 0.54, design: { color: '#a24bff', motif: 'jelly', outline: 'flower' } },
  { value: 500, label: '500', volume: 0.84, design: { color: '#1677ff', motif: 'whale', outline: 'octagon' } },
];

export function getCoin(value) {
  const coin = COINS.find((c) => c.value === value);
  if (!coin) throw new Error(`存在しない硬貨です: ${value}`);
  return coin;
}
