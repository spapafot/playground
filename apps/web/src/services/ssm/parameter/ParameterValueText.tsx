import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Toggle from '@cloudscape-design/components/toggle';

import { useDecryptValue } from '../ssm-queries';
import type { ParameterDetail } from '../ssm-types';
import './parameter-value.css';

const MASK = '*'.repeat(12);

function PlainText({ children }: { children: string }) {
  return <span className="ssm-parameter-value">{children}</span>;
}

/** The plain text lives in this component only, and goes when it is hidden or unmounted. */
function SecureValue({ parameter }: { parameter: ParameterDetail }) {
  const decryption = useDecryptValue(parameter);
  const value = decryption.data?.value;

  return (
    <SpaceBetween size="xs">
      {decryption.isError ? (
        <StatusIndicator type="error">
          The value could not be decrypted: {decryption.error.message}
        </StatusIndicator>
      ) : (
        <PlainText>{value ?? MASK}</PlainText>
      )}
      <Toggle
        checked={value !== undefined}
        disabled={decryption.isPending}
        onChange={({ detail }) => (detail.checked ? decryption.mutate() : decryption.reset())}
      >
        Show decrypted value
      </Toggle>
    </SpaceBetween>
  );
}

export function ParameterValueText({ parameter }: { parameter: ParameterDetail }) {
  return parameter.value === null ? (
    // A new version starts hidden again
    <SecureValue key={parameter.version} parameter={parameter} />
  ) : (
    <PlainText>{parameter.value}</PlainText>
  );
}
