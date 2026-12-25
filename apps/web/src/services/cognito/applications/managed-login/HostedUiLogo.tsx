import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FileUpload from '@cloudscape-design/components/file-upload';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { dialogFailure } from '../../../../components/dialog-failure';
import { FormModal } from '../../../../components/FormModal';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { DeleteConfirmationModal } from '../../components/DeleteConfirmationModal';
import { FILE_UPLOAD_STRINGS } from '../../file-upload-strings';
import { fileExtension } from '../../image-file';
import { hostedUiLogoUrl } from '../applications-api';
import { useDeleteHostedUiLogo, useSetHostedUiLogo } from '../applications-queries';
import type { UiCustomization } from '../applications-types';

const MAX_LOGO_BYTES = 100 * 1024;
const LOGO_EXTENSIONS: readonly string[] = ['png', 'jpg', 'jpeg'];
/** The classic hosted UI shows a logo of up to this size. */
const LOGO_STYLE = { maxWidth: 350, maxHeight: 178 } as const;

function validateLogo(file: File | null): string | undefined {
  if (!file) return 'Choose an image.';
  if (!LOGO_EXTENSIONS.includes(fileExtension(file.name))) return 'Choose a PNG or JPEG image.';
  if (file.size === 0) return 'The file is empty.';
  return file.size > MAX_LOGO_BYTES ? 'The image must be 100 KB or smaller.' : undefined;
}

function UploadLogoModal({ poolId, onDismiss }: { poolId: string; onDismiss: () => void }) {
  const { notify } = useNotifications();
  const setLogo = useSetHostedUiLogo(poolId);
  const [file, setFile] = useState<File | null>(null);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const fileError = hasSubmitted || file ? validateLogo(file) : undefined;

  function save(): void {
    setHasSubmitted(true);
    if (!file || validateLogo(file)) return;
    setLogo.mutate(file, {
      onSuccess: () => {
        notify({ type: 'success', content: 'Hosted UI (classic) logo updated.' });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header="Upload logo"
      saveLabel="Upload"
      saving={setLogo.isPending}
      error={dialogFailure(setLogo.error, 'Failed to upload the logo')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <FormField
        label="Logo"
        description="The image above the sign-in form of every app client in this user pool."
        constraintText="A PNG or JPEG image of up to 100 KB."
        errorText={fileError}
      >
        <FileUpload
          value={file ? [file] : []}
          accept=".png,.jpg,.jpeg"
          showFileSize
          i18nStrings={FILE_UPLOAD_STRINGS}
          onChange={({ detail }) => setFile(detail.value[0] ?? null)}
        />
      </FormField>
    </FormModal>
  );
}

function RemoveLogoModal({ poolId, onDismiss }: { poolId: string; onDismiss: () => void }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteLogo = useDeleteHostedUiLogo(poolId);

  function remove(): void {
    deleteLogo.mutate(undefined, {
      onSuccess: () => notify({ type: 'success', content: 'Hosted UI (classic) logo removed.' }),
      onError: (error) => reportError(error, 'Failed to remove the logo'),
      onSettled: onDismiss,
    });
  }

  return (
    <DeleteConfirmationModal
      title="Remove logo?"
      confirmLabel="Remove"
      loading={deleteLogo.isPending}
      onConfirm={remove}
      onDismiss={onDismiss}
    >
      Remove the logo from the sign-in pages of every app client? The CSS stays.
    </DeleteConfirmationModal>
  );
}

/** Built without a capture. The logo of the classic hosted UI for every app client. */
export function HostedUiLogo({
  poolId,
  customization,
}: {
  poolId: string;
  customization: UiCustomization;
}) {
  const [openModal, setOpenModal] = useState<'upload' | 'remove' | null>(null);
  const { hasLogo, lastModifiedDate } = customization;
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="The image that the classic hosted UI shows above the sign-in form of every app client in this user pool."
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              {hasLogo && (
                <Button ariaLabel="Remove logo" onClick={() => setOpenModal('remove')}>
                  Remove
                </Button>
              )}
              <Button ariaLabel="Upload logo" onClick={() => setOpenModal('upload')}>
                Upload
              </Button>
            </SpaceBetween>
          }
        >
          Logo
        </Header>
      }
    >
      {hasLogo ? (
        <img
          src={hostedUiLogoUrl(poolId, lastModifiedDate)}
          alt="Logo of the hosted UI (classic)"
          style={LOGO_STYLE}
        />
      ) : (
        <Box color="text-status-inactive">No logo.</Box>
      )}
      {openModal === 'upload' && (
        <UploadLogoModal poolId={poolId} onDismiss={() => setOpenModal(null)} />
      )}
      {openModal === 'remove' && (
        <RemoveLogoModal poolId={poolId} onDismiss={() => setOpenModal(null)} />
      )}
    </Container>
  );
}
