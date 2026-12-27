import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type ReactNode } from 'react';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';

interface DeleteResourceTabProps {
  /** Lower-case resource type for the texts, for example "instance" or "load balancer". */
  resourceType: string;
  resourceName: string;
  /** What deleting removes, under the heading. */
  description: ReactNode;
  /** Extra controls inside the confirmation (for example "Create a final snapshot"). */
  confirmationContent?: ReactNode;
  /** Why the resource can't be deleted now. */
  blockedReason?: string | null;
  isDeleting: boolean;
  onDelete: () => void;
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Lightsail's resource pages end with a "Delete" tab (built without a capture): a heading, what
 * deleting removes, and a button that asks for confirmation first.
 */
export function DeleteResourceTab({
  resourceType,
  resourceName,
  description,
  confirmationContent,
  blockedReason = null,
  isDeleting,
  onDelete,
}: DeleteResourceTabProps) {
  const [isConfirming, setConfirming] = useState(false);
  const title = `Delete ${resourceType}`;

  return (
    <Container header={<Header variant="h2">{title}</Header>}>
      <SpaceBetween size="m">
        <Box variant="p">{description}</Box>
        <Box>
          <Button
            disabled={blockedReason !== null}
            disabledReason={blockedReason ?? undefined}
            onClick={() => setConfirming(true)}
          >
            {capitalise(title)}
          </Button>
        </Box>
      </SpaceBetween>
      <Modal
        visible={isConfirming}
        header={`${capitalise(title)} ${resourceName}?`}
        onDismiss={() => setConfirming(false)}
        footer={
          <Box float="right">
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="link" onClick={() => setConfirming(false)}>
                Cancel
              </Button>
              <DoubleClickGuard>
                <Button variant="primary" loading={isDeleting} onClick={onDelete}>
                  Delete
                </Button>
              </DoubleClickGuard>
            </SpaceBetween>
          </Box>
        }
      >
        <SpaceBetween size="m">
          <Box variant="p">
            Deleting <strong>{resourceName}</strong> is permanent and cannot be undone.
          </Box>
          {confirmationContent}
        </SpaceBetween>
      </Modal>
    </Container>
  );
}
