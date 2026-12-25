import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FileUpload from '@cloudscape-design/components/file-upload';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useRef, useState } from 'react';

import { fieldErrorOf } from '../../../api/field-error';
import { privateKeyError } from '../../../components/pem';
import { EmptyState } from '../../../components/EmptyState';
import { EMPTY_VALUE } from '../../../config';
import { dialogFailure } from '../../../components/dialog-failure';
import { focusInvalidField } from '../../../components/focus-invalid-field';
import { useNotifications } from '../../../shell/notifications';
import { downloadTextFile } from '../../../utils/download-text-file';
import { ConfirmModal } from '../components/ConfirmModal';
import { formatIamDate } from '../iam-format';
import type {
  AssertionEncryptionMode,
  SamlPrivateKey,
  SamlProviderDetail,
} from './identity-providers-api';
import { useReplaceSamlMetadata, useUpdateSamlEncryption } from './identity-providers-queries';
import { MAX_PRIVATE_KEYS, validateMetadataDocument } from './identity-provider-model';

type OpenModal =
  | { kind: 'metadata' }
  | { kind: 'mode' }
  | { kind: 'add-key' }
  | { kind: 'remove-key'; keyId: string }
  | null;

const FILE_UPLOAD_STRINGS = (what: string) => ({
  uploadButtonText: () => 'Choose file',
  dropzoneText: () => `Drop the ${what} here`,
  removeFileAriaLabel: () => `Remove ${what}`,
  errorIconAriaLabel: 'Error',
});

async function readFirstFile(files: File[]): Promise<string | null> {
  const [file] = files;
  return file ? file.text() : null;
}

function ReplaceMetadataModal({ provider, onDismiss }: ModalProps) {
  const { notify } = useNotifications();
  const replaceMetadata = useReplaceSamlMetadata(provider.arn);
  const [files, setFiles] = useState<File[]>([]);
  const [document, setDocument] = useState<string | null>(null);
  const [showError, setShowError] = useState(false);
  const errorText = showError ? validateMetadataDocument(document) : undefined;

  function save(): void {
    if (validateMetadataDocument(document)) {
      setShowError(true);
      return;
    }
    replaceMetadata.mutate(document ?? '', {
      onSuccess: () => {
        notify({ type: 'success', content: `Metadata of ${provider.name} replaced.` });
        onDismiss();
      },
    });
  }

  return (
    <ConfirmModal
      title="Replace metadata"
      confirmLabel="Replace metadata"
      loading={replaceMetadata.isPending}
      error={dialogFailure(replaceMetadata.error, 'Failed to replace the metadata')}
      onConfirm={save}
      onDismiss={onDismiss}
    >
      <FormField
        label="Metadata document"
        description="This document is issued by your IdP."
        errorText={errorText}
      >
        <FileUpload
          value={files}
          accept=".xml,text/xml,application/xml"
          showFileSize
          i18nStrings={FILE_UPLOAD_STRINGS('metadata document')}
          onChange={({ detail }) => {
            setFiles(detail.value);
            setDocument(null);
            void readFirstFile(detail.value).then(setDocument);
          }}
        />
      </FormField>
    </ConfirmModal>
  );
}

interface ModalProps {
  provider: SamlProviderDetail;
  onDismiss: () => void;
}

function EncryptionModeModal({ provider, onDismiss }: ModalProps) {
  const { notify } = useNotifications();
  const updateEncryption = useUpdateSamlEncryption(provider.arn);
  const [openedMode] = useState<AssertionEncryptionMode>(
    provider.assertionEncryptionMode ?? 'Allowed',
  );
  const [mode, setMode] = useState(openedMode);
  const hasKeys = provider.privateKeys.length > 0;

  function save(): void {
    if (mode === openedMode) {
      onDismiss();
      return;
    }
    updateEncryption.mutate(
      { assertionEncryptionMode: mode },
      {
        onSuccess: () => {
          notify({ type: 'success', content: 'Assertion encryption updated.' });
          onDismiss();
        },
      },
    );
  }

  return (
    <ConfirmModal
      title="Edit assertion encryption"
      confirmLabel="Save changes"
      loading={updateEncryption.isPending}
      error={dialogFailure(updateEncryption.error, 'Failed to update the assertion encryption')}
      onConfirm={save}
      onDismiss={onDismiss}
    >
      <RadioGroup
        ariaLabel="Assertion encryption mode"
        value={mode}
        onChange={({ detail }) => setMode(detail.value as AssertionEncryptionMode)}
        items={[
          {
            value: 'Allowed',
            label: 'Allowed',
            description: 'AWS accepts both encrypted and unencrypted SAML assertions.',
          },
          {
            value: 'Required',
            label: 'Required',
            description: hasKeys
              ? 'AWS accepts only encrypted SAML assertions.'
              : 'Add a private key before you require encrypted assertions.',
            disabled: !hasKeys,
          },
        ]}
      />
    </ConfirmModal>
  );
}

function AddPrivateKeyModal({ provider, onDismiss }: ModalProps) {
  const { notify } = useNotifications();
  const updateEncryption = useUpdateSamlEncryption(provider.arn);
  const [files, setFiles] = useState<File[]>([]);
  const field = useRef<HTMLDivElement>(null);
  const [privateKey, setPrivateKey] = useState<string | null>(null);
  const [showError, setShowError] = useState(false);
  const formatError = privateKey?.trim()
    ? privateKeyError(privateKey)
    : 'Choose a private key file.';
  // A new file starts another check
  const refusal =
    updateEncryption.variables?.addPrivateKey === privateKey
      ? fieldErrorOf(updateEncryption.error, 'addPrivateKey')
      : undefined;
  const errorText = showError ? (formatError ?? refusal) : undefined;

  function save(): void {
    setShowError(true);
    if (formatError !== undefined || privateKey === null) return;
    updateEncryption.mutate(
      { addPrivateKey: privateKey },
      {
        onSuccess: () => {
          notify({ type: 'success', content: 'Private key added.' });
          onDismiss();
        },
        onError: (error) => {
          if (fieldErrorOf(error, 'addPrivateKey') && field.current) {
            focusInvalidField(field.current);
          }
        },
      },
    );
  }

  return (
    <ConfirmModal
      title="Add private key"
      confirmLabel="Add private key"
      loading={updateEncryption.isPending}
      error={
        fieldErrorOf(updateEncryption.error, 'addPrivateKey')
          ? undefined
          : dialogFailure(updateEncryption.error, 'Failed to add the private key')
      }
      onConfirm={save}
      onDismiss={onDismiss}
    >
      <div ref={field}>
        <FormField
          label="Private key"
          description="The PEM file of the key that decrypts the assertions your IdP encrypts."
          errorText={errorText}
        >
          <FileUpload
            value={files}
            accept=".pem,.key"
            showFileSize
            i18nStrings={FILE_UPLOAD_STRINGS('private key')}
            onChange={({ detail }) => {
              setFiles(detail.value);
              setPrivateKey(null);
              void readFirstFile(detail.value).then(setPrivateKey);
            }}
          />
        </FormField>
      </div>
    </ConfirmModal>
  );
}

function RemovePrivateKeyModal({ provider, keyId, onDismiss }: ModalProps & { keyId: string }) {
  const { notify } = useNotifications();
  const updateEncryption = useUpdateSamlEncryption(provider.arn);

  function remove(): void {
    updateEncryption.mutate(
      { removePrivateKey: keyId },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Private key ${keyId} removed.` });
          onDismiss();
        },
      },
    );
  }

  return (
    <ConfirmModal
      title={`Remove private key ${keyId}?`}
      confirmLabel="Remove"
      loading={updateEncryption.isPending}
      error={dialogFailure(updateEncryption.error, 'Failed to remove the private key')}
      onConfirm={remove}
      onDismiss={onDismiss}
    >
      Encrypted assertions made for this key can no longer be decrypted.
    </ConfirmModal>
  );
}

/** "Metadata" and "SAML encryption" of a SAML provider page, built without a capture. */
export function SamlProviderSections({ provider }: { provider: SamlProviderDetail }) {
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const selected = provider.privateKeys.find((key) => key.keyId === selectedKey);
  const isLastRequiredKey =
    provider.assertionEncryptionMode === 'Required' && provider.privateKeys.length === 1;
  const close = () => setOpenModal(null);

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            description="The metadata document your IdP issued: its sign-in URL and signing certificates."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  onClick={() =>
                    downloadTextFile(
                      `${provider.name}-metadata.xml`,
                      provider.metadataDocument,
                      'application/xml',
                    )
                  }
                >
                  Download metadata
                </Button>
                <Button onClick={() => setOpenModal({ kind: 'metadata' })}>Replace metadata</Button>
              </SpaceBetween>
            }
          >
            Metadata
          </Header>
        }
      >
        <KeyValuePairs
          columns={2}
          items={[
            { label: 'Valid until', value: formatIamDate(provider.validUntil) },
            {
              label: 'Size',
              value: `${provider.metadataDocument.length.toLocaleString('en-US')} characters`,
            },
          ]}
        />
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            actions={
              <Button
                ariaLabel="Edit assertion encryption"
                onClick={() => setOpenModal({ kind: 'mode' })}
              >
                Edit
              </Button>
            }
          >
            SAML encryption
          </Header>
        }
      >
        <SpaceBetween size="l">
          <KeyValuePairs
            items={[
              {
                label: 'Assertion encryption mode',
                value: provider.assertionEncryptionMode ?? EMPTY_VALUE,
              },
            ]}
          />
          <Table<SamlPrivateKey>
            variant="borderless"
            items={provider.privateKeys}
            trackBy="keyId"
            selectionType="single"
            selectedItems={selected ? [selected] : []}
            onSelectionChange={({ detail }) =>
              setSelectedKey(detail.selectedItems[0]?.keyId ?? null)
            }
            ariaLabels={{
              itemSelectionLabel: (_data, key) => `Select ${key.keyId}`,
              selectionGroupLabel: 'Private keys',
            }}
            header={
              <Header
                variant="h3"
                counter={`(${provider.privateKeys.length})`}
                actions={
                  <SpaceBetween direction="horizontal" size="xs">
                    <Button
                      disabled={!selected || isLastRequiredKey}
                      disabledReason={
                        isLastRequiredKey
                          ? 'Set assertion encryption to Allowed before you remove the last key.'
                          : undefined
                      }
                      onClick={() =>
                        selected && setOpenModal({ kind: 'remove-key', keyId: selected.keyId })
                      }
                    >
                      Remove
                    </Button>
                    <Button
                      disabled={provider.privateKeys.length >= MAX_PRIVATE_KEYS}
                      disabledReason={`A provider can have up to ${MAX_PRIVATE_KEYS} private keys.`}
                      onClick={() => setOpenModal({ kind: 'add-key' })}
                    >
                      Add private key
                    </Button>
                  </SpaceBetween>
                }
              >
                Private keys
              </Header>
            }
            columnDefinitions={[
              { id: 'keyId', header: 'Key ID', cell: (key) => key.keyId, isRowHeader: true },
              { id: 'timestamp', header: 'Added', cell: (key) => formatIamDate(key.timestamp) },
            ]}
            empty={
              <EmptyState
                title="No private keys"
                description="Add a private key to decrypt encrypted SAML assertions."
              />
            }
          />
        </SpaceBetween>
      </Container>
      {openModal?.kind === 'metadata' && (
        <ReplaceMetadataModal provider={provider} onDismiss={close} />
      )}
      {openModal?.kind === 'mode' && <EncryptionModeModal provider={provider} onDismiss={close} />}
      {openModal?.kind === 'add-key' && (
        <AddPrivateKeyModal provider={provider} onDismiss={close} />
      )}
      {openModal?.kind === 'remove-key' && (
        <RemovePrivateKeyModal provider={provider} keyId={openModal.keyId} onDismiss={close} />
      )}
    </SpaceBetween>
  );
}
