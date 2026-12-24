import Alert from '@cloudscape-design/components/alert';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { changedValues, orUnchanged } from '../components/changed-values';
import { EditResourceForm } from '../components/EditResourceForm';
import { toListEdit } from '../components/list-edit';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { encryptionControlPaths } from '../vpc-paths';
import {
  ENCRYPTION_CONTROLS_TITLE,
  ENCRYPTION_MODE_TILES,
  EXCLUSION_LABELS,
  MODIFY_ENCRYPTION_CONTROL_TITLE,
} from './encryption-control-display';
import {
  ENCRYPTION_EXCLUSION_TYPES,
  type EncryptionBlockingResource,
  type EncryptionControlDetail,
  type EncryptionExclusionType,
  type EncryptionMode,
} from './encryption-controls-api';
import {
  useEncryptionBlockingResources,
  useEncryptionControl,
  useModifyEncryptionControl,
} from './encryption-controls-queries';

const EXCLUDED_STATES: ReadonlySet<string | null> = new Set(['enabled', 'enabling']);

function toEncryptionMode(value: string | null): EncryptionMode {
  return value === 'enforce' ? 'enforce' : 'monitor';
}

interface ModifyEncryptionControlFormProps {
  control: EncryptionControlDetail;
  blockingResources: readonly EncryptionBlockingResource[];
}

function ModifyEncryptionControlForm({
  control,
  blockingResources,
}: ModifyEncryptionControlFormProps) {
  const { encryptionControlId } = control;
  const [opened] = useState(() => ({
    mode: toEncryptionMode(control.mode),
    exclusions: control.exclusions
      .filter(({ state }) => EXCLUDED_STATES.has(state))
      .map(({ type }) => type),
  }));
  const [mode, setMode] = useState(opened.mode);
  const [exclusions, setExclusions] = useState<readonly EncryptionExclusionType[]>(
    opened.exclusions,
  );

  function toggleExclusion(type: EncryptionExclusionType, isExcluded: boolean): void {
    setExclusions(
      isExcluded ? [...exclusions, type] : exclusions.filter((excluded) => excluded !== type),
    );
  }

  function toInput() {
    // Monitor mode hides the exclusions and keeps them
    const next = { mode, exclusions: mode === 'enforce' ? [...exclusions] : opened.exclusions };
    const { exclusions: changed, ...changes } = changedValues(opened, next);
    return orUnchanged({
      ...changes,
      ...(changed && { exclusions: toListEdit(opened.exclusions, changed) }),
    });
  }

  return (
    <EditResourceForm
      flashId={`vpc-modify-${encryptionControlId}`}
      update={useModifyEncryptionControl(encryptionControlId)}
      toInput={toInput}
      successText={`Encryption control ${encryptionControlId} was updated.`}
      failureHeader="Failed to update encryption control"
      returnPath={encryptionControlPaths.details(encryptionControlId)}
    >
      {() => (
        <Container header={<Header variant="h2">Encryption control settings</Header>}>
          <SpaceBetween size="l">
            <FormField label="Mode">
              <Tiles
                ariaLabel="Mode"
                value={mode}
                items={ENCRYPTION_MODE_TILES}
                onChange={({ detail }) => setMode(toEncryptionMode(detail.value))}
              />
            </FormField>
            {mode === 'enforce' && blockingResources.length > 0 && (
              <Alert type="warning" header="Some resources cannot encrypt their traffic">
                {`AWS refuses Enforce mode while the VPC has them: ${blockingResources
                  .map(({ id }) => id)
                  .join(', ')}. The emulator allows it.`}
              </Alert>
            )}
            {mode === 'enforce' && (
              <FormField
                label="Exclusions - optional"
                description="Traffic that Enforce mode lets through unencrypted."
              >
                <SpaceBetween size="xs">
                  {ENCRYPTION_EXCLUSION_TYPES.map((type) => (
                    <Checkbox
                      key={type}
                      checked={exclusions.includes(type)}
                      onChange={({ detail }) => toggleExclusion(type, detail.checked)}
                    >
                      {EXCLUSION_LABELS[type]}
                    </Checkbox>
                  ))}
                </SpaceBetween>
              </FormField>
            )}
          </SpaceBetween>
        </Container>
      )}
    </EditResourceForm>
  );
}

export function ModifyEncryptionControlPage() {
  const { encryptionControlId = '' } = useParams();
  const control = useEncryptionControl(encryptionControlId);
  const blocking = useEncryptionBlockingResources(encryptionControlId);
  return (
    <ResourceDetailLayout
      id={encryptionControlId}
      heading={MODIFY_ENCRYPTION_CONTROL_TITLE}
      resourceType="encryption control"
      query={{
        data: control.data && blocking.data && { control: control.data, blocking: blocking.data },
        error: control.error ?? blocking.error,
        isPending: control.isPending || blocking.isPending,
        refetch: () => Promise.all([control.refetch(), blocking.refetch()]),
      }}
      listHref={encryptionControlPaths.list}
      listTitle={ENCRYPTION_CONTROLS_TITLE}
    >
      {(loaded) => (
        <ModifyEncryptionControlForm control={loaded.control} blockingResources={loaded.blocking} />
      )}
    </ResourceDetailLayout>
  );
}
