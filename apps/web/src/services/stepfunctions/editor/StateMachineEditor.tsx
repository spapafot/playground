import Badge from '@cloudscape-design/components/badge';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { stateMachineTypeLabel } from '../stepfunctions-format';
import { CodeTab } from './CodeTab';
import { ConfigTab } from './ConfigTab';
import type { EditorErrors, EditorValues } from './editor-values';
import type { DefinitionCheck } from './use-definition-check';

export type EditorView = 'code' | 'config';

const VIEW_OPTIONS = [
  { id: 'code', text: 'Code', iconName: 'script' },
  { id: 'config', text: 'Config', iconName: 'settings' },
] as const;

interface StateMachineEditorProps {
  values: EditorValues;
  onChange: (changes: Partial<EditorValues>) => void;
  isNew: boolean;
  newRoleName: string;
  view: EditorView;
  onViewChange: (view: EditorView) => void;
  check: DefinitionCheck;
  /** Only once the form was submitted. */
  errors: EditorErrors | undefined;
  actions: ReactNode;
  /** Between the header and the fields, for example after a save that was refused. */
  alert?: ReactNode;
}

/** The page that creates and edits a state machine, without the "Design" view of the console. */
export function StateMachineEditor({
  values,
  onChange,
  isNew,
  newRoleName,
  view,
  onViewChange,
  check,
  errors,
  actions,
  alert,
}: StateMachineEditorProps) {
  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={isNew ? undefined : <Badge>{stateMachineTypeLabel(values.type)}</Badge>}
          actions={actions}
        >
          {values.name || 'State machine'}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <SegmentedControl
          label="View"
          selectedId={view}
          options={VIEW_OPTIONS}
          onChange={({ detail }) =>
            onViewChange(detail.selectedId === 'config' ? 'config' : 'code')
          }
        />
        {alert}
        {/* Stays mounted: the editor reports what was typed with a short delay */}
        <div hidden={view !== 'code'}>
          <CodeTab
            definition={values.definition}
            check={check}
            onChange={(definition) => onChange({ definition })}
          />
        </div>
        {view === 'config' && (
          <ConfigTab
            values={values}
            onChange={onChange}
            isNew={isNew}
            newRoleName={newRoleName}
            errors={errors}
          />
        )}
      </SpaceBetween>
    </ContentLayout>
  );
}
