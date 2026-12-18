import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import {
  hasMetadataErrors,
  type MetadataDraft,
  toMetadataDrafts,
  toObjectMetadata,
} from '../metadata/metadata-draft';
import { MetadataEditor } from '../metadata/MetadataEditor';
import type { ObjectDetail } from '../s3-types';
import { COPY_EDIT_NOTES, FOLDER_NOTE } from './edit-notes';
import { EditModeField } from './EditModeField';
import { type EditMode, objectActionsApi, toActionTargets } from './object-actions-api';
import { ObjectActionForm, type ObjectActionLabels } from './ObjectActionForm';
import { ObjectActionPage, type ObjectSelection } from './ObjectActionPage';
import { SingleObjectLoader } from './SingleObjectLoader';

const LABELS: ObjectActionLabels = {
  title: 'Edit metadata',
  submit: 'Save changes',
  success: 'Successfully edited metadata.',
  succeeded: 'Successfully edited',
  failed: 'Failed to edit',
  error: 'Failed to edit metadata',
};

interface MetadataFormProps {
  selection: ObjectSelection;
  /** Set when a single object is edited. */
  object: ObjectDetail | null;
}

function MetadataForm({ selection, object }: MetadataFormProps) {
  const { bucketName, rows } = selection;
  const [mode, setMode] = useState<EditMode>(object ? 'replace' : 'add');
  const [metadata, setMetadata] = useState<MetadataDraft[]>(() =>
    object ? toMetadataDrafts(object) : [],
  );
  const [showErrors, setShowErrors] = useState(false);

  function prepare() {
    setShowErrors(true);
    if (hasMetadataErrors(metadata)) return null;
    return () =>
      objectActionsApi.editMetadata(
        bucketName,
        toActionTargets(rows),
        mode,
        toObjectMetadata(metadata),
      );
  }

  return (
    <ObjectActionForm
      selection={selection}
      labels={LABELS}
      notes={[...COPY_EDIT_NOTES, FOLDER_NOTE]}
      isSubmitDisabled={mode === 'add' && metadata.length === 0}
      prepare={prepare}
    >
      <Container
        header={
          <Header
            variant="h2"
            description="Metadata is optional information provided as a name-value (key-value) pair."
          >
            Metadata
          </Header>
        }
      >
        <SpaceBetween size="l">
          {!object && <EditModeField subject="metadata" value={mode} onChange={setMode} />}
          <MetadataEditor metadata={metadata} onChange={setMetadata} showErrors={showErrors} />
        </SpaceBetween>
      </Container>
    </ObjectActionForm>
  );
}

export function EditMetadataPage() {
  return (
    <ObjectActionPage>
      {(selection) => (
        <SingleObjectLoader selection={selection}>
          {(object) => <MetadataForm selection={selection} object={object} />}
        </SingleObjectLoader>
      )}
    </ObjectActionPage>
  );
}
