import type { NotificationInput } from '../../../shell/notifications';

/** The warning flash for what the emulator skipped while importing a definition. */
export function importWarningsNotification(warnings: string[]): NotificationInput | null {
  if (warnings.length === 0) return null;
  return {
    type: 'warning',
    header: 'The definition was imported with warnings',
    content: (
      <ul>
        {warnings.map((warning) => (
          <li key={warning}>{warning}</li>
        ))}
      </ul>
    ),
  };
}
