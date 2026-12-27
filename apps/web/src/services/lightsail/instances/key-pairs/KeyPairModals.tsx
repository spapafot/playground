import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState, type FormEvent, type ReactNode } from 'react';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { useNotifications } from '../../../../shell/notifications';
import { resourceNameError } from '../create/create-instance-model';
import { useCreateKeyPair, useImportKeyPair } from '../instances-queries';
import type { KeyPairSummary } from '../instances-types';
import { downloadPrivateKey } from './download-private-key';

const SSH_RSA_LINE = /^ssh-rsa\s+[A-Za-z0-9+/]+={0,2}(\s.*)?$/s;
const BASE64_KEY = /^AAAAB3NzaC1yc2E[A-Za-z0-9+/]*={0,2}$/;
const EMPTY_NAME_MESSAGE = 'Enter a key pair name.';

function keyPairNameError(name: string): string | null {
  return resourceNameError(name, EMPTY_NAME_MESSAGE);
}

/** Mount the modal while it is open; it starts empty each time. */
interface KeyPairModalProps {
  onDismiss: () => void;
  /** Called with the new key pair, for example to select it in the create form. */
  onCreated?: (keyPair: KeyPairSummary) => void;
}

interface ModalFrameProps {
  header: string;
  submitText: string;
  isSubmitting: boolean;
  errorText: string | null;
  onDismiss: () => void;
  onSubmit: () => void;
  children: ReactNode;
}

function ModalFrame({
  header,
  submitText,
  isSubmitting,
  errorText,
  onDismiss,
  onSubmit,
  children,
}: ModalFrameProps) {
  function submit(event: FormEvent): void {
    event.preventDefault();
    // React bubbles events through the modal portal: keep the create form from submitting too
    event.stopPropagation();
    onSubmit();
  }

  return (
    <Modal visible header={header} onDismiss={onDismiss}>
      <form onSubmit={submit}>
        <Form
          errorText={errorText}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="link" formAction="none" onClick={onDismiss}>
                Cancel
              </Button>
              <DoubleClickGuard>
                <Button variant="primary" loading={isSubmitting}>
                  {submitText}
                </Button>
              </DoubleClickGuard>
            </SpaceBetween>
          }
        >
          <SpaceBetween size="m">{children}</SpaceBetween>
        </Form>
      </form>
    </Modal>
  );
}

/**
 * "Create custom key" (built without a capture): creates a key pair and downloads its private
 * key as <name>.pem at once, because Lightsail returns it only this one time.
 */
export function CreateKeyPairModal({ onDismiss, onCreated }: KeyPairModalProps) {
  const [name, setName] = useState('');
  const [isSubmitted, setSubmitted] = useState(false);
  const createKeyPair = useCreateKeyPair();
  const { notify } = useNotifications();
  const nameError = isSubmitted ? keyPairNameError(name) : null;

  function submit(): void {
    setSubmitted(true);
    if (keyPairNameError(name)) return;
    createKeyPair.mutate(name.trim(), {
      onSuccess: ({ keyPair, privateKey }) => {
        const fileName = `${keyPair.name}.pem`;
        downloadPrivateKey(fileName, privateKey);
        notify({
          type: 'success',
          content: `Created the key pair ${keyPair.name} and downloaded its private key as ${fileName}. Keep it safe: it can't be downloaded again.`,
        });
        onCreated?.(keyPair);
        onDismiss();
      },
    });
  }

  return (
    <ModalFrame
      header="Create custom key"
      submitText="Create key pair"
      isSubmitting={createKeyPair.isPending}
      errorText={createKeyPair.error?.message ?? null}
      onDismiss={onDismiss}
      onSubmit={submit}
    >
      <Box variant="p">
        Lightsail creates an RSA key pair and your browser downloads the private key as a .pem file.
        The private key can&apos;t be downloaded again.
      </Box>
      <FormField
        label="Key pair name"
        constraintText="Letters, numbers, underscores and hyphens."
        errorText={nameError}
      >
        <Input
          value={name}
          onChange={({ detail }) => setName(detail.value)}
          ariaLabel="Key pair name"
          placeholder="my-key"
        />
      </FormField>
    </ModalFrame>
  );
}

function publicKeyError(publicKey: string): string | null {
  const text = publicKey.trim();
  if (!text) return 'Paste a public key.';
  return SSH_RSA_LINE.test(text) || BASE64_KEY.test(text)
    ? null
    : 'Paste an ssh-rsa public key, for example the contents of id_rsa.pub.';
}

/** "Upload key" (built without a capture): imports an ssh-rsa public key. */
export function UploadKeyPairModal({ onDismiss, onCreated }: KeyPairModalProps) {
  const [name, setName] = useState('');
  const [publicKey, setPublicKey] = useState('');
  const [isSubmitted, setSubmitted] = useState(false);
  const importKeyPair = useImportKeyPair();
  const { notify } = useNotifications();
  const nameError = isSubmitted ? keyPairNameError(name) : null;
  const keyError = isSubmitted ? publicKeyError(publicKey) : null;

  function submit(): void {
    setSubmitted(true);
    if (keyPairNameError(name) || publicKeyError(publicKey)) return;
    importKeyPair.mutate(
      { keyPairName: name.trim(), publicKey: publicKey.trim() },
      {
        onSuccess: (keyPair) => {
          notify({ type: 'success', content: `Uploaded the key pair ${keyPair.name}.` });
          onCreated?.(keyPair);
          onDismiss();
        },
      },
    );
  }

  return (
    <ModalFrame
      header="Upload key"
      submitText="Upload"
      isSubmitting={importKeyPair.isPending}
      errorText={importKeyPair.error?.message ?? null}
      onDismiss={onDismiss}
      onSubmit={submit}
    >
      <FormField
        label="Key pair name"
        constraintText="Letters, numbers, underscores and hyphens."
        errorText={nameError}
      >
        <Input
          value={name}
          onChange={({ detail }) => setName(detail.value)}
          ariaLabel="Key pair name"
          placeholder="my-key"
        />
      </FormField>
      <FormField
        label="Public key"
        description="Paste an ssh-rsa public key, for example the contents of ~/.ssh/id_rsa.pub."
        errorText={keyError}
      >
        <Textarea
          value={publicKey}
          onChange={({ detail }) => setPublicKey(detail.value)}
          ariaLabel="Public key"
          placeholder="ssh-rsa AAAA... user@host"
          rows={4}
        />
      </FormField>
    </ModalFrame>
  );
}
