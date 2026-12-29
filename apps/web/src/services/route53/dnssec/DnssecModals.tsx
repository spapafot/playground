import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { CopyableValue } from '../../../components/CopyableValue';
import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import { kmsPaths } from '../../kms/kms-paths';
import type { HostedZone, KeySigningKey } from '../route53-types';
import { FeatureStatus } from '../zone/FeatureStatus';
import {
  useChangeKeyStatus,
  useCreateKeySigningKey,
  useDeleteKeySigningKey,
  useDisableSigning,
  useEnableSigning,
} from '../zone-features-queries';
import {
  EMPTY_KSK_FORM,
  type KskFormErrors,
  type KskFormValues,
  toNewKey,
  validateKskForm,
} from './ksk-form';
import { KskFields } from './KskFields';

type ZoneName = Pick<HostedZone, 'id' | 'name'>;

/** The state of a form for a new key. `readNewKey` shows the errors, or gives what to send. */
function useKskForm(keySigningKeys: readonly KeySigningKey[]) {
  const [values, setValues] = useState<KskFormValues>(EMPTY_KSK_FORM);
  const [errors, setErrors] = useState<KskFormErrors>({});
  return {
    fields: (
      <KskFields
        values={values}
        errors={errors}
        keySigningKeys={keySigningKeys}
        onChange={(change) => {
          setValues((current) => ({ ...current, ...change }));
          setErrors({});
        }}
      />
    ),
    readNewKey: () => {
      const found = validateKskForm(values, keySigningKeys);
      setErrors(found);
      return Object.keys(found).length === 0 ? toNewKey(values) : null;
    },
  };
}

interface KeysModalProps {
  zone: ZoneName;
  /** As they were when the dialog opened. */
  keySigningKeys: readonly KeySigningKey[];
  onDismiss: () => void;
}

/** Built without a capture. */
export function EnableSigningModal({ zone, keySigningKeys, onDismiss }: KeysModalProps) {
  const { notify } = useNotifications();
  const enableSigning = useEnableSigning(zone.id);
  const form = useKskForm(keySigningKeys);
  const activeNames = keySigningKeys
    .filter(({ status }) => status === 'ACTIVE')
    .map(({ name }) => name);
  const needsNewKey = activeNames.length === 0;

  function save(): void {
    const newKey = needsNewKey ? form.readNewKey() : null;
    if (needsNewKey && !newKey) return;
    enableSigning.mutate(newKey, {
      onSuccess: () => {
        notify({ type: 'success', content: `DNSSEC signing is on for ${zone.name}.` });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      size="medium"
      header="Enable DNSSEC signing"
      saveLabel={needsNewKey ? 'Create KSK and enable signing' : 'Enable signing'}
      saving={enableSigning.isPending}
      error={dialogFailure(enableSigning.error, 'Failed to enable DNSSEC signing')}
      onSave={save}
      onDismiss={onDismiss}
    >
      {needsNewKey ? (
        <SpaceBetween size="m">
          <Box>
            Route 53 signs the records of <b>{zone.name}</b> with a key-signing key (KSK) that is
            based on a customer managed key of KMS.
          </Box>
          {form.fields}
        </SpaceBetween>
      ) : (
        <Box>
          Sign the records of <b>{zone.name}</b> with the active key-signing key{' '}
          <b>{activeNames.join(', ')}</b>?
        </Box>
      )}
    </FormModal>
  );
}

/** Built without a capture. */
export function CreateKskModal({ zone, keySigningKeys, onDismiss }: KeysModalProps) {
  const { notify } = useNotifications();
  const createKey = useCreateKeySigningKey(zone.id);
  const form = useKskForm(keySigningKeys);
  const [isActive, setIsActive] = useState(true);

  function save(): void {
    const newKey = form.readNewKey();
    if (!newKey) return;
    createKey.mutate(
      { ...newKey, isActive },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `KSK ${newKey.name} was created.` });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      size="medium"
      header="Create KSK"
      saveLabel="Create KSK"
      saving={createKey.isPending}
      error={dialogFailure(createKey.error, 'Failed to create the KSK')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        {form.fields}
        <Checkbox checked={isActive} onChange={({ detail }) => setIsActive(detail.checked)}>
          Activate the KSK
        </Checkbox>
      </SpaceBetween>
    </FormModal>
  );
}

/** Built without a capture. */
export function DisableSigningModal({ zone, onDismiss }: Omit<KeysModalProps, 'keySigningKeys'>) {
  const { notify } = useNotifications();
  const disableSigning = useDisableSigning(zone.id);
  const [isConfirmed, setIsConfirmed] = useState(false);

  function save(): void {
    disableSigning.mutate(undefined, {
      onSuccess: () => {
        notify({ type: 'success', content: `DNSSEC signing is off for ${zone.name}.` });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header="Disable DNSSEC signing"
      saveLabel="Disable"
      saveDisabled={!isConfirmed}
      saving={disableSigning.isPending}
      error={dialogFailure(disableSigning.error, 'Failed to disable DNSSEC signing')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Alert type="warning">
          Delete the DS record of <b>{zone.name}</b> in its parent zone first, and wait until its
          TTL has passed. Until then, resolvers that check DNSSEC refuse the answers of a hosted
          zone that is no longer signed.
        </Alert>
        <Box>The key-signing keys stay. Deactivate and delete them after this, if you like.</Box>
        <Checkbox checked={isConfirmed} onChange={({ detail }) => setIsConfirmed(detail.checked)}>
          The parent zone has no DS record for this hosted zone
        </Checkbox>
      </SpaceBetween>
    </FormModal>
  );
}

interface KskModalProps {
  zone: ZoneName;
  /** As it was when the dialog opened. */
  keySigningKey: KeySigningKey;
  onDismiss: () => void;
}

/** Built without a capture. */
export function ChangeKskStatusModal({ zone, keySigningKey, onDismiss }: KskModalProps) {
  const { notify } = useNotifications();
  const changeStatus = useChangeKeyStatus(zone.id);
  const { name } = keySigningKey;
  const isActivating = keySigningKey.status !== 'ACTIVE';
  const action = isActivating ? 'Activate' : 'Deactivate';

  function save(): void {
    changeStatus.mutate(
      { name, isActive: isActivating },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `KSK ${name} was ${action.toLowerCase()}d.` });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header={`${action} KSK`}
      saveLabel={action}
      saving={changeStatus.isPending}
      error={dialogFailure(changeStatus.error, `Failed to ${action.toLowerCase()} the KSK`)}
      onSave={save}
      onDismiss={onDismiss}
    >
      <Box>
        {action} the key-signing key <b>{name}</b> of {zone.name}?{' '}
        {!isActivating && 'Delete its DS record in the parent zone first.'}
      </Box>
    </FormModal>
  );
}

/** Built without a capture. */
export function DeleteKskModal({ zone, keySigningKey, onDismiss }: KskModalProps) {
  return (
    <DeleteResourceModal
      resourceType="key-signing key"
      name={keySigningKey.name}
      deletion={useDeleteKeySigningKey(zone.id)}
      variables={keySigningKey.name}
      onDismiss={onDismiss}
    >
      Its customer managed key stays in KMS.
    </DeleteResourceModal>
  );
}

function withType(name: string, type: number | null): string {
  return type === null ? name || EMPTY_VALUE : `${name} (${type})`;
}

/** Everything about a key, with the DS record for the parent zone. Built without a capture. */
export function KskDetailsModal({ zone, keySigningKey, onDismiss }: KskModalProps) {
  const key = keySigningKey;
  const kmsKeyId = key.kmsKeyArn.split('/').at(-1) ?? '';
  return (
    <Modal
      visible
      size="large"
      header={key.name}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <Button variant="primary" onClick={onDismiss}>
            Close
          </Button>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <Box>
          To establish the chain of trust, create a record in the parent zone of <b>{zone.name}</b>:
          with this name, the type DS and the value below. If the parent zone is a hosted zone here,
          you can create it there.
        </Box>
        <KeyValuePairs
          columns={1}
          items={[
            { label: 'DS record', value: <CopyableValue label="DS record" value={key.dsRecord} /> },
            { label: 'Digest', value: <CopyableValue label="Digest" value={key.digest} /> },
            {
              label: 'Public key',
              value: <CopyableValue label="Public key" value={key.publicKey} />,
            },
          ]}
        />
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Status', value: <FeatureStatus status={key.status} /> },
            { label: 'Key tag', value: key.keyTag ?? EMPTY_VALUE },
            { label: 'Flags', value: key.flag ?? EMPTY_VALUE },
            {
              label: 'Signing algorithm',
              value: withType(key.signingAlgorithm, key.signingAlgorithmType),
            },
            {
              label: 'Digest algorithm',
              value: withType(key.digestAlgorithm, key.digestAlgorithmType),
            },
            {
              label: 'Customer managed key',
              value: <RouterLink href={kmsPaths.customerKey(kmsKeyId)}>{kmsKeyId}</RouterLink>,
            },
            { label: 'Creation date', value: formatDateTime(key.createdAt) },
            { label: 'Last modified', value: formatDateTime(key.lastModifiedAt) },
          ]}
        />
      </SpaceBetween>
    </Modal>
  );
}
