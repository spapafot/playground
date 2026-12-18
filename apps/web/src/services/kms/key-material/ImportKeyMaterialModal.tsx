import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FileUpload, { type FileUploadProps } from '@cloudscape-design/components/file-upload';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { DateTimeField } from '../../../components/DateTimeField';
import { useNotifications } from '../../../shell/notifications';
import { keyMaterialHint, SYMMETRIC_KEY_SPEC } from '../key-specs';
import { useImportKeyMaterial } from '../kms-queries';
import type { ImportType, KeySummary } from '../kms-types';
import {
  buildImportInput,
  emptyImportDraft,
  type ExpirationOption,
  hasImportErrors,
  type ImportDraft,
  validateImport,
} from './import-model';

const UPLOAD_STRINGS: FileUploadProps.I18nStrings = {
  uploadButtonText: () => 'Choose file',
  dropzoneText: () => 'Drop a file to upload',
  removeFileAriaLabel: (_fileIndex, fileName) => `Remove file ${fileName}`,
  limitShowFewer: 'Show fewer files',
  limitShowMore: 'Show more files',
  errorIconAriaLabel: 'Error',
  warningIconAriaLabel: 'Warning',
};

interface ImportKeyMaterialModalProps {
  keySummary: KeySummary;
  /** Symmetric keys that already hold key material can also take new material for rotation. */
  canImportNewMaterial: boolean;
  onDismiss: () => void;
}

/**
 * Built without a capture. The console has the user download a wrapping key and import token
 * and wrap the material with OpenSSL; Playground takes the plaintext material and wraps it
 * itself with the key's import parameters.
 */
export function ImportKeyMaterialModal({
  keySummary,
  canImportNewMaterial,
  onDismiss,
}: ImportKeyMaterialModalProps) {
  const { notify } = useNotifications();
  const importKeyMaterial = useImportKeyMaterial(keySummary.keyId);
  const [draft, setDraft] = useState<ImportDraft>(() => emptyImportDraft('EXISTING_KEY_MATERIAL'));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isReading, setIsReading] = useState(false);
  const errors = hasSubmitted ? validateImport(draft) : null;
  const isSymmetric = keySummary.keySpec === SYMMETRIC_KEY_SPEC;

  function change(changes: Partial<ImportDraft>): void {
    setDraft((current) => ({ ...current, ...changes }));
    importKeyMaterial.reset();
  }

  async function save(): Promise<void> {
    setHasSubmitted(true);
    if (hasImportErrors(validateImport(draft))) return;
    setIsReading(true);
    const input = await buildImportInput(draft, isSymmetric).finally(() => setIsReading(false));
    importKeyMaterial.mutate(input, {
      onSuccess: () => {
        const action =
          input.importType === 'NEW_KEY_MATERIAL'
            ? 'Imported new key material. Rotate the key to make it current.'
            : `Imported the key material of ${keySummary.keyId}.`;
        notify({ type: 'success', content: action });
        onDismiss();
      },
    });
  }

  return (
    <Modal
      visible
      size="medium"
      header="Import key material"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={isReading || importKeyMaterial.isPending}
              onClick={() => void save()}
            >
              Import key material
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <Alert type="info">
          Choose the plaintext key material. Playground encrypts it with a wrapping public key and
          an import token from AWS KMS before it imports it, the step the console has you do with
          OpenSSL.
        </Alert>
        {canImportNewMaterial && (
          <FormField label="Import type" stretch>
            <RadioGroup
              value={draft.importType}
              ariaLabel="Import type"
              onChange={({ detail }) => change({ importType: detail.value as ImportType })}
              items={[
                {
                  value: 'EXISTING_KEY_MATERIAL',
                  label: 'Reimport key material',
                  description:
                    'Import key material this key already had, for example after it expired or was deleted.',
                },
                {
                  value: 'NEW_KEY_MATERIAL',
                  label: 'New key material',
                  description:
                    'Import new key material for on-demand rotation. Rotate the key to make it current.',
                },
              ]}
            />
          </FormField>
        )}
        <FormField
          label="Key material"
          constraintText={keyMaterialHint(keySummary.keySpec)}
          errorText={errors?.file ?? undefined}
          stretch
        >
          <FileUpload
            value={draft.file ? [draft.file] : []}
            showFileSize
            i18nStrings={UPLOAD_STRINGS}
            onChange={({ detail }) => change({ file: detail.value[0] ?? null })}
          />
        </FormField>
        {isSymmetric && (
          <FormField
            label={
              <span>
                Key material description - <i>optional</i>
              </span>
            }
            errorText={errors?.description ?? undefined}
            constraintText="Up to 256 letters, numbers, spaces and : / _ . -"
            stretch
          >
            <Input
              value={draft.description}
              ariaLabel="Key material description"
              onChange={({ detail }) => change({ description: detail.value })}
            />
          </FormField>
        )}
        <FormField label="Expiration option" stretch>
          <RadioGroup
            value={draft.expiration}
            ariaLabel="Expiration option"
            onChange={({ detail }) => change({ expiration: detail.value as ExpirationOption })}
            items={[
              { value: 'doesNotExpire', label: 'Key material does not expire' },
              {
                value: 'expires',
                label: 'Key material expires',
                description:
                  'AWS KMS deletes the key material at the expiration date, and the key becomes unusable until you import it again.',
              },
            ]}
          />
        </FormField>
        {draft.expiration === 'expires' && (
          <DateTimeField
            label="Expiration date"
            value={draft.expiresAt}
            onChange={(expiresAt) => change({ expiresAt })}
            constraintText="In UTC, within 365 days."
            errorText={errors?.expiresAt ?? null}
          />
        )}
        {importKeyMaterial.error && (
          <Alert type="error" header="Failed to import key material">
            {importKeyMaterial.error.message}
          </Alert>
        )}
      </SpaceBetween>
    </Modal>
  );
}
