import Alert from '@cloudscape-design/components/alert';
import type { ReactNode } from 'react';

import type { Section } from '../s3-types';

interface SettingsSectionProps<T> {
  section: Section<T>;
  children: (value: T) => ReactNode;
}

/** Body of one bucket settings container: its value, or why the emulator has none. */
export function SettingsSection<T>({ section, children }: SettingsSectionProps<T>) {
  if (section.status === 'unsupported') {
    return (
      <Alert type="info" header="Not supported by the emulator">
        The emulator does not implement this setting.
      </Alert>
    );
  }
  if (section.status === 'error') {
    return (
      <Alert type="error" header="Failed to load this setting">
        {section.message}
      </Alert>
    );
  }
  return <>{children(section.value)}</>;
}
