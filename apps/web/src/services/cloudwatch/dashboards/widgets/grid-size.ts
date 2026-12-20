/** Height of one dashboard grid row; CloudWatch widgets are 6 rows tall by default. */
export const ROW_HEIGHT_PX = 36;
export const ROW_GAP_PX = 8;
/** Widget header, legend and padding around a chart. */
const WIDGET_CHROME_PX = 160;
const MIN_CHART_HEIGHT_PX = 80;

export function chartHeight(rows: number): number {
  const widgetHeight = rows * ROW_HEIGHT_PX + (rows - 1) * ROW_GAP_PX;
  return Math.max(MIN_CHART_HEIGHT_PX, widgetHeight - WIDGET_CHROME_PX);
}
