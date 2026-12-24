import Alert from '@cloudscape-design/components/alert';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { LaunchDraft } from './launch-draft';
import { sourceSettingsOf, type SourceContext } from './source-settings';

/** Names what the source of the form sets without a field here, and what the changes leave out. */
export function SourceSettingsNote({ draft, ...context }: { draft: LaunchDraft } & SourceContext) {
  const { kept, dropped } = sourceSettingsOf(draft, context);
  if (kept.length === 0 && dropped.length === 0) return null;
  return (
    <Alert type="info">
      <SpaceBetween size="xs">
        {kept.length > 0 && (
          <div>
            The source also has settings without a field in this form, which stay as they are:{' '}
            {kept.join('; ')}.
          </div>
        )}
        {dropped.length > 0 && (
          <div>Your changes leave out these settings of the source: {dropped.join('; ')}.</div>
        )}
      </SpaceBetween>
    </Alert>
  );
}
