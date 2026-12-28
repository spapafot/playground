/** Where a slider stands for the text of its field: at the minimum while that is no number. */
export function sliderValue(text: string, min: number, max: number): number {
  const value = Number(text);
  if (text.trim() === '' || !Number.isFinite(value)) return min;
  return Math.min(Math.max(value, min), max);
}
