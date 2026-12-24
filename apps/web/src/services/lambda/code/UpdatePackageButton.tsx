import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useNotifications } from '../../../shell/notifications';
import { EMPTY_PACKAGE, validatePackage, type PackageOrigin } from '../components/package-source';
import { PackageField } from '../components/PackageField';
import { useUpdatePackage } from './package-api';

const TITLES: Record<PackageOrigin, string> = {
  zip: 'Upload a .zip file',
  s3: 'Upload a file from Amazon S3',
};

interface UpdatePackageModalProps {
  functionName: string;
  origin: PackageOrigin;
  onUpdated: () => void;
  onDismiss: () => void;
}

function UpdatePackageModal({
  functionName,
  origin,
  onUpdated,
  onDismiss,
}: UpdatePackageModalProps) {
  const { notify } = useNotifications();
  const updatePackage = useUpdatePackage(functionName);
  const [draft, setDraft] = useState({ ...EMPTY_PACKAGE, origin });
  const [isSubmitted, setIsSubmitted] = useState(false);
  const error = validatePackage(draft);

  function save(): void {
    setIsSubmitted(true);
    if (error) return;
    // On failure the dialog stays open with the error, so the file or URI can be corrected
    updatePackage.mutate(draft, {
      onSuccess: () => {
        notify({ type: 'success', content: `Successfully updated the function ${functionName}.` });
        onUpdated();
        onDismiss();
      },
    });
  }

  return (
    <Modal
      visible
      header={TITLES[origin]}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={updatePackage.isPending} onClick={save}>
              Save
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        {updatePackage.error && (
          <Alert type="error" header={`Failed to update the function ${functionName}`}>
            {updatePackage.error.message}
          </Alert>
        )}
        <Alert type="warning">
          When you upload a new .zip file package, it overwrites the existing code.
        </Alert>
        <PackageField
          value={draft}
          onChange={setDraft}
          errorText={isSubmitted ? error : undefined}
        />
      </SpaceBetween>
    </Modal>
  );
}

interface UpdatePackageButtonProps {
  functionName: string;
  /** The function has a new package, and the code query holds it. */
  onUpdated: () => void;
}

/** "Update" on the Code source container. */
export function UpdatePackageButton({ functionName, onUpdated }: UpdatePackageButtonProps) {
  const [origin, setOrigin] = useState<PackageOrigin | null>(null);
  return (
    <>
      <ButtonDropdown
        items={[
          { id: 'zip', text: '.zip file' },
          { id: 's3', text: 'Amazon S3 location' },
        ]}
        onItemClick={({ detail }) => setOrigin(detail.id === 's3' ? 's3' : 'zip')}
      >
        Update
      </ButtonDropdown>
      {origin && (
        <UpdatePackageModal
          functionName={functionName}
          origin={origin}
          onUpdated={onUpdated}
          onDismiss={() => setOrigin(null)}
        />
      )}
    </>
  );
}
