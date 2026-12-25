import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { dialogFailure } from '../../../components/dialog-failure';
import { useNotifications } from '../../../shell/notifications';
import { isSameValue } from '../../../utils/changed-fields';
import { ConfirmModal } from '../components/ConfirmModal';
import type { OidcProviderDetail } from './identity-providers-api';
import { useAddAudience, useRemoveAudience, useSetThumbprints } from './identity-providers-queries';
import { MAX_THUMBPRINTS, validateAudience, validateThumbprint } from './identity-provider-model';

type OpenModal =
  | { kind: 'add-audience' }
  | { kind: 'remove-audience'; audience: string }
  | { kind: 'thumbprints' }
  | null;

interface ModalProps {
  provider: OidcProviderDetail;
  onDismiss: () => void;
}

function AddAudienceModal({ provider, onDismiss }: ModalProps) {
  const { notify } = useNotifications();
  const addAudience = useAddAudience(provider.arn);
  const [audience, setAudience] = useState('');
  const [showError, setShowError] = useState(false);
  const errorText = showError ? validateAudience(audience, provider.audiences) : undefined;

  function save(): void {
    if (validateAudience(audience, provider.audiences)) {
      setShowError(true);
      return;
    }
    addAudience.mutate(audience, {
      onSuccess: () => {
        notify({ type: 'success', content: `Audience ${audience} added.` });
        onDismiss();
      },
    });
  }

  return (
    <ConfirmModal
      title="Add audience"
      confirmLabel="Add audience"
      loading={addAudience.isPending}
      error={dialogFailure(addAudience.error, 'Failed to add the audience')}
      onConfirm={save}
      onDismiss={onDismiss}
    >
      <FormField
        label="Audience"
        description="The client ID issued by the identity provider for your app."
        errorText={errorText}
      >
        <Input value={audience} onChange={({ detail }) => setAudience(detail.value)} />
      </FormField>
    </ConfirmModal>
  );
}

function RemoveAudienceModal({ provider, audience, onDismiss }: ModalProps & { audience: string }) {
  const { notify } = useNotifications();
  const removeAudience = useRemoveAudience(provider.arn);

  function remove(): void {
    removeAudience.mutate(audience, {
      onSuccess: () => {
        notify({ type: 'success', content: `Audience ${audience} removed.` });
        onDismiss();
      },
    });
  }

  return (
    <ConfirmModal
      title={`Remove audience ${audience}?`}
      confirmLabel="Remove"
      loading={removeAudience.isPending}
      error={dialogFailure(removeAudience.error, 'Failed to remove the audience')}
      onConfirm={remove}
      onDismiss={onDismiss}
    >
      Tokens issued for this audience can no longer be used to assume roles.
    </ConfirmModal>
  );
}

function ManageThumbprintsModal({ provider, onDismiss }: ModalProps) {
  const { notify } = useNotifications();
  const setThumbprints = useSetThumbprints(provider.arn);
  // The page reads the provider again meanwhile; a thumbprint added elsewhere is not one to remove
  const [loaded] = useState(provider.thumbprints);
  const [rows, setRows] = useState(() => loaded.map((value) => ({ value })));
  const [showErrors, setShowErrors] = useState(false);
  const errors = rows.map((row) => validateThumbprint(row.value));
  const hasErrors = rows.length === 0 || errors.some(Boolean);

  function save(): void {
    if (hasErrors) {
      setShowErrors(true);
      return;
    }
    const thumbprints = rows.map(({ value }) =>
      loaded.includes(value) ? value : value.toLowerCase(),
    );
    if (isSameValue(thumbprints, loaded)) {
      onDismiss();
      return;
    }
    setThumbprints.mutate(
      { thumbprints, loaded },
      {
        onSuccess: () => {
          notify({ type: 'success', content: 'Thumbprints updated.' });
          onDismiss();
        },
      },
    );
  }

  return (
    <ConfirmModal
      title="Manage thumbprints"
      confirmLabel="Save changes"
      loading={setThumbprints.isPending}
      error={dialogFailure(setThumbprints.error, 'Failed to update the thumbprints')}
      onConfirm={save}
      onDismiss={onDismiss}
    >
      <FormField
        errorText={showErrors && rows.length === 0 ? 'Keep at least one thumbprint.' : undefined}
      >
        <AttributeEditor
          items={rows}
          addButtonText="Add thumbprint"
          removeButtonText="Remove"
          disableAddButton={rows.length >= MAX_THUMBPRINTS}
          additionalInfo={`You can add up to ${MAX_THUMBPRINTS - rows.length} more thumbprints.`}
          onAddButtonClick={() => setRows([...rows, { value: '' }])}
          onRemoveButtonClick={({ detail }) =>
            setRows(rows.filter((_row, index) => index !== detail.itemIndex))
          }
          definition={[
            {
              label: 'Thumbprint',
              errorText: (_row, index) => (showErrors ? errors[index] : undefined),
              control: (row, index) => (
                <Input
                  value={row.value}
                  ariaLabel={`Thumbprint ${index + 1}`}
                  onChange={({ detail }) =>
                    setRows(rows.map((item, i) => (i === index ? { value: detail.value } : item)))
                  }
                />
              ),
            },
          ]}
          empty="No thumbprints."
        />
      </FormField>
    </ConfirmModal>
  );
}

/** "Audiences" and "Thumbprints" of an OpenID Connect provider page, built without a capture. */
export function OidcProviderSections({ provider }: { provider: OidcProviderDetail }) {
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const [selectedAudience, setSelectedAudience] = useState<string | null>(null);
  const selected = provider.audiences.find((audience) => audience === selectedAudience);
  const close = () => setOpenModal(null);

  return (
    <SpaceBetween size="l">
      <Table<{ audience: string }>
        items={provider.audiences.map((audience) => ({ audience }))}
        trackBy="audience"
        selectionType="single"
        selectedItems={selected ? [{ audience: selected }] : []}
        onSelectionChange={({ detail }) =>
          setSelectedAudience(detail.selectedItems[0]?.audience ?? null)
        }
        ariaLabels={{
          itemSelectionLabel: (_data, row) => `Select ${row.audience}`,
          selectionGroupLabel: 'Audiences',
        }}
        header={
          <Header
            counter={`(${provider.audiences.length})`}
            description="Also known as client ID, audience is a value that identifies the application that is registered with an OpenID Connect provider."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={!selected || provider.audiences.length === 1}
                  disabledReason={
                    provider.audiences.length === 1
                      ? 'A provider keeps at least one audience.'
                      : undefined
                  }
                  onClick={() =>
                    selected && setOpenModal({ kind: 'remove-audience', audience: selected })
                  }
                >
                  Remove audience
                </Button>
                <Button onClick={() => setOpenModal({ kind: 'add-audience' })}>Add audience</Button>
              </SpaceBetween>
            }
          >
            Audiences
          </Header>
        }
        columnDefinitions={[
          { id: 'audience', header: 'Audience', cell: (row) => row.audience, isRowHeader: true },
        ]}
        empty={<EmptyState title="No audiences" description="Add the client ID of your app." />}
      />
      <Table<{ thumbprint: string }>
        items={provider.thumbprints.map((thumbprint) => ({ thumbprint }))}
        trackBy="thumbprint"
        header={
          <Header
            counter={`(${provider.thumbprints.length})`}
            description="The hex-encoded SHA-1 hash of the certificate the identity provider's server uses."
            actions={
              <Button
                ariaLabel="Manage thumbprints"
                onClick={() => setOpenModal({ kind: 'thumbprints' })}
              >
                Manage
              </Button>
            }
          >
            Thumbprints
          </Header>
        }
        columnDefinitions={[
          {
            id: 'thumbprint',
            header: 'Thumbprint',
            cell: (row) => row.thumbprint,
            isRowHeader: true,
          },
        ]}
        empty={<EmptyState title="No thumbprints" description="IAM keeps no thumbprint." />}
      />
      {openModal?.kind === 'add-audience' && (
        <AddAudienceModal provider={provider} onDismiss={close} />
      )}
      {openModal?.kind === 'remove-audience' && (
        <RemoveAudienceModal provider={provider} audience={openModal.audience} onDismiss={close} />
      )}
      {openModal?.kind === 'thumbprints' && (
        <ManageThumbprintsModal provider={provider} onDismiss={close} />
      )}
    </SpaceBetween>
  );
}
