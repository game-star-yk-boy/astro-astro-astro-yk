export const SURVIVAL_STACKED_LAYOUT_MAX_WIDTH = 700;

export function survivalLayoutMode(width: number): 'stacked' | 'side-by-side' {
  if (!Number.isFinite(width) || width <= 0) throw new Error('Viewport width must be positive');
  return width <= SURVIVAL_STACKED_LAYOUT_MAX_WIDTH ? 'stacked' : 'side-by-side';
}
