import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { JsonBlock } from '../../../components/JsonBlock';
import { JsonEditor } from '../../../components/JsonEditor';
import { countUtf8Bytes } from '../../../utils/format';
import type { FunctionDetail, FunctionStage } from '../cloudfront-types';
import { STAGE_LABELS } from './function-format';
import { StoredCodeAlert } from './StoredCodeAlert';
import type { CodeDraft } from './use-code-draft';

const MAX_CODE_BYTES = 10_240;
const EDITOR_HEIGHT_PX = 400;
const REPLACEMENT_CHARACTER = '\uFFFD';

function codeError(code: string): string | undefined {
  if (!code) return 'Enter the code of the function.';
  const size = countUtf8Bytes(code);
  return size > MAX_CODE_BYTES
    ? `The code can have up to 10 KB (${MAX_CODE_BYTES} bytes). It has ${size}.`
    : undefined;
}

interface BuildTabProps {
  edgeFunction: FunctionDetail;
  /** The stage whose code is shown. */
  stage: FunctionStage;
  onStageChange: (stage: FunctionStage) => void;
  draft: CodeDraft;
}

export function BuildTab({ edgeFunction, stage, onStageChange, draft }: BuildTabProps) {
  const { development, live } = edgeFunction;
  const error = draft.isUnsaved ? codeError(draft.code) : undefined;
  const isDevelopment = stage === 'DEVELOPMENT';
  const shownStage = isDevelopment ? development : live;

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Function code" />}
          actions={
            isDevelopment && (
              <DoubleClickGuard>
                <Button
                  disabled={!draft.isUnsaved || error !== undefined}
                  loading={draft.isSaving}
                  onClick={draft.save}
                >
                  Save changes
                </Button>
              </DoubleClickGuard>
            )
          }
        >
          Function code
        </Header>
      }
    >
      <SpaceBetween size="m">
        <SegmentedControl
          selectedId={stage}
          label="Stage"
          options={Object.entries(STAGE_LABELS).map(([id, text]) => ({ id, text }))}
          onChange={({ detail }) => onStageChange(detail.selectedId as FunctionStage)}
        />
        {shownStage?.isUtf8 === false && (
          <Alert type="warning">
            The stored code isn&apos;t valid UTF-8. What can&apos;t be read is shown as{' '}
            {REPLACEMENT_CHARACTER}.
            {isDevelopment &&
              ' If you save a change of the code here, these characters replace the stored ones for good. A change of the description or the runtime keeps them.'}
          </Alert>
        )}
        {isDevelopment && (
          <JsonEditor
            key="development"
            language="javascript"
            ariaLabel="Code of the development stage"
            height={EDITOR_HEIGHT_PX}
            value={draft.code}
            errorText={error}
            onChange={draft.change}
          />
        )}
        {!isDevelopment && live && (
          <JsonEditor
            key="live"
            language="javascript"
            ariaLabel="Code of the live stage"
            readOnly
            height={EDITOR_HEIGHT_PX}
            value={live.code}
            onChange={() => undefined}
          />
        )}
        {!isDevelopment && !live && (
          <EmptyState
            title="No live stage"
            description="Publish the function to copy the development stage to the live stage."
          />
        )}
        {isDevelopment && draft.newStoredCode !== null && draft.wasRefused && (
          <ChangedElsewhereAlert setting="The code of the function">
            Saving again replaces the code that is stored now.
            <ExpandableSection headerText="Show the stored code">
              <JsonBlock text={draft.newStoredCode} label="Stored code" />
            </ExpandableSection>
          </ChangedElsewhereAlert>
        )}
        {isDevelopment && draft.newStoredCode !== null && !draft.wasRefused && (
          <StoredCodeAlert
            storedCode={draft.newStoredCode}
            action={<Button onClick={draft.discard}>Discard my changes</Button>}
          >
            The editor shows your changes of the older code. They aren&apos;t saved.
          </StoredCodeAlert>
        )}
      </SpaceBetween>
    </Container>
  );
}
