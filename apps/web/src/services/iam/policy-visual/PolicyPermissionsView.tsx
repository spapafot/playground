import SegmentedControl from '@cloudscape-design/components/segmented-control';

import { PolicyDocumentView } from '../components/PolicyDocumentView';
import { PolicySummaryView } from './PolicySummaryView';

export type PermissionsView = 'summary' | 'json';

/** The console's "Summary" | "JSON" control of "Permissions defined in this policy". */
export function PermissionsViewControl({
  view,
  onChange,
}: {
  view: PermissionsView;
  onChange: (view: PermissionsView) => void;
}) {
  return (
    <SegmentedControl
      label="Permissions view"
      selectedId={view}
      options={[
        { id: 'summary', text: 'Summary' },
        { id: 'json', text: 'JSON' },
      ]}
      onChange={({ detail }) => onChange(detail.selectedId as PermissionsView)}
    />
  );
}

export function PolicyPermissionsView({
  view,
  document,
  jsonLabel,
}: {
  view: PermissionsView;
  document: string;
  jsonLabel: string;
}) {
  return view === 'summary' ? (
    <PolicySummaryView document={document} />
  ) : (
    <PolicyDocumentView document={document} label={jsonLabel} />
  );
}
