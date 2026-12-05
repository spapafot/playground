export const WIDGET_IDS = ['recentlyVisited', 'resources', 'emulatorHealth'] as const;

export type WidgetId = (typeof WIDGET_IDS)[number];

interface WidgetDefinition {
  title: string;
  /** Shown in the "Add widgets" dialog. */
  description: string;
  /** Size in board columns (4 on a wide window) and 96px rows. */
  columnSpan: number;
  rowSpan: number;
}

export const WIDGET_CATALOG: Readonly<Record<WidgetId, WidgetDefinition>> = {
  recentlyVisited: {
    title: 'Recently visited',
    description: 'The services you opened most recently.',
    columnSpan: 2,
    rowSpan: 4,
  },
  resources: {
    title: 'Resources',
    description: 'How many resources each service holds in the emulator.',
    columnSpan: 2,
    rowSpan: 5,
  },
  emulatorHealth: {
    title: 'Emulator health',
    description: 'The connection to the AWS Emulator, with its endpoint, Region and account.',
    columnSpan: 2,
    rowSpan: 4,
  },
};

export function isWidgetId(value: unknown): value is WidgetId {
  return typeof value === 'string' && (WIDGET_IDS as readonly string[]).includes(value);
}
