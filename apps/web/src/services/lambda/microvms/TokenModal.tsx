import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { DialogError } from '../../../components/DialogError';
import { JsonBlock } from '../../../components/JsonBlock';
import { CopyableValue } from '../../../components/CopyableValue';
import { useCreateAuthToken, useCreateShellToken, type TokenHeaders } from './microvms-api';

const DEFAULT_MINUTES = 15;
const MAX_MINUTES = 60;
const MAX_PORT = 65_535;
const EMULATOR_CA = '<emulator CA certificate>';

export type TokenKind = 'http' | 'shell';

function validateWholeNumber(text: string, maximum: number, unit: string): string | undefined {
  const value = Number(text);
  return Number.isInteger(value) && value >= 1 && value <= maximum
    ? undefined
    : `Enter a whole number of ${unit} from 1 to ${maximum}.`;
}

/** A curl command that sends the token headers, as the endpoint expects. */
export function exampleCommand(kind: TokenKind, url: string, headers: TokenHeaders): string {
  const headerFlags = Object.entries(headers)
    .map(([name, value]) => `-H '${name}: ${value}'`)
    .join(' ');
  const request = kind === 'shell' ? `-X POST --data 'uname -a' ${url}/` : `${url}/`;
  return `curl --cacert ${EMULATOR_CA} ${headerFlags} ${request}`;
}

interface TokenModalProps {
  kind: TokenKind;
  microvmId: string;
  url: string;
  onDismiss: () => void;
}

/** Creates an HTTP or shell token for the MicroVM and shows how to send it. */
export function TokenModal({ kind, microvmId, url, onDismiss }: TokenModalProps) {
  const createAuthToken = useCreateAuthToken(microvmId);
  const createShellToken = useCreateShellToken(microvmId);
  const [minutes, setMinutes] = useState(String(DEFAULT_MINUTES));
  const [port, setPort] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [headers, setHeaders] = useState<TokenHeaders | null>(null);
  const minutesError = validateWholeNumber(minutes, MAX_MINUTES, 'minutes');
  const portError = port.trim() ? validateWholeNumber(port, MAX_PORT, 'port') : undefined;
  const isPending = createAuthToken.isPending || createShellToken.isPending;
  const error = dialogFailure(
    createAuthToken.error ?? createShellToken.error,
    'Failed to create the token',
  );
  const title = kind === 'shell' ? 'Create shell token' : 'Create auth token';

  function create(): void {
    setIsSubmitted(true);
    if (minutesError || portError) return;
    const callbacks = { onSuccess: setHeaders };
    const expirationInMinutes = Number(minutes);
    if (kind === 'shell') createShellToken.mutate({ expirationInMinutes }, callbacks);
    else {
      createAuthToken.mutate(
        { expirationInMinutes, port: port.trim() ? Number(port) : undefined },
        callbacks,
      );
    }
  }

  return (
    <Modal
      visible
      size="large"
      header={title}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          {headers ? (
            <Button variant="primary" onClick={onDismiss}>
              Close
            </Button>
          ) : (
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="link" onClick={onDismiss}>
                Cancel
              </Button>
              <Button variant="primary" loading={isPending} onClick={create}>
                Create token
              </Button>
            </SpaceBetween>
          )}
        </Box>
      }
    >
      {headers ? (
        <SpaceBetween size="l">
          <Alert type="info">
            Send these headers with each request. The token is not shown again.
          </Alert>
          <KeyValuePairs
            columns={1}
            items={Object.entries(headers).map(([name, value]) => ({
              label: name,
              value: <CopyableValue label={name} value={value} />,
            }))}
          />
          <FormField
            label="Example"
            description="The endpoint uses the emulator's certificate, so curl needs its CA file."
          >
            <JsonBlock
              text={exampleCommand(kind, url, headers)}
              label="Example command"
              showCopyButton
            />
          </FormField>
        </SpaceBetween>
      ) : (
        <SpaceBetween size="l">
          <Box>
            {kind === 'shell'
              ? 'A shell token lets you POST commands to the MicroVM and read their output.'
              : 'An auth token lets you send HTTP requests to the MicroVM.'}
          </Box>
          <FormField
            label="Expiration (minutes)"
            constraintText={`Up to ${MAX_MINUTES} minutes.`}
            errorText={isSubmitted ? minutesError : undefined}
          >
            <Input
              type="number"
              inputMode="numeric"
              value={minutes}
              ariaLabel="Expiration"
              onChange={({ detail }) => setMinutes(detail.value)}
            />
          </FormField>
          {kind === 'http' && (
            <FormField
              label="Port - optional"
              description="Limits the token to one port of the MicroVM. Leave it empty for every port."
              errorText={isSubmitted ? portError : undefined}
            >
              <Input
                type="number"
                inputMode="numeric"
                value={port}
                ariaLabel="Port"
                onChange={({ detail }) => setPort(detail.value)}
              />
            </FormField>
          )}
          {error && <DialogError error={error} />}
        </SpaceBetween>
      )}
    </Modal>
  );
}
