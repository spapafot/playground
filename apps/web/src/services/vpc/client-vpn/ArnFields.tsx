import FormField from '@cloudscape-design/components/form-field';
import type { SelectProps } from '@cloudscape-design/components/select';
import type { ReactNode } from 'react';

import { useAcmCertificates } from '../../apigateway/domain-names/domain-names-queries';
import { useIdentityProviders } from '../../iam/identity-providers/identity-providers-queries';
import { useFunctions } from '../../lambda/lambda-queries';
import { LookupSelect } from '../components/LookupSelect';
import { useLogGroupNames } from '../flow-logs/flow-logs-queries';
import { HANDLER_NAME_PREFIX } from './client-vpn-form';

const ISSUED = 'ISSUED';
const SAML = 'SAML';

interface PickerFieldProps {
  controlId: string;
  value: string | null;
  errorText?: string;
  onChange: (value: string) => void;
}

/** Keeps a saved value visible after what it names is deleted. */
function withCurrentValue(
  options: SelectProps.Option[],
  value: string | null,
  isLoaded: boolean,
): SelectProps.Option[] {
  const isKnown = value === null || options.some((option) => option.value === value);
  return isKnown || !isLoaded ? options : [{ value, label: value }, ...options];
}

export function CertificateField({
  label,
  description,
  controlId,
  value,
  errorText,
  onChange,
}: PickerFieldProps & { label: string; description: ReactNode }) {
  const certificates = useAcmCertificates();
  const options = (certificates.data ?? []).map(({ arn, domainName, status }) => ({
    value: arn,
    label: domainName,
    description: arn,
    disabled: status !== ISSUED,
    disabledReason: 'The certificate is not issued.',
  }));
  return (
    <FormField label={label} description={description} controlId={controlId} errorText={errorText}>
      <LookupSelect
        controlId={controlId}
        lookup={certificates}
        options={withCurrentValue(options, value, certificates.isSuccess)}
        selectedValue={value}
        onChange={onChange}
        resourceLabel="certificates"
        placeholder="Select a certificate"
        empty="No certificates in AWS Certificate Manager"
        invalid={errorText !== undefined}
      />
    </FormField>
  );
}

export function SamlProviderField({ controlId, value, errorText, onChange }: PickerFieldProps) {
  const providers = useIdentityProviders();
  const options = (providers.data ?? [])
    .filter(({ type }) => type === SAML)
    .map(({ arn, name }) => ({ value: arn, label: name, description: arn }));
  return (
    <FormField
      label="SAML provider ARN"
      description="The IAM identity provider that signs the users in."
      controlId={controlId}
      errorText={errorText}
    >
      <LookupSelect
        controlId={controlId}
        lookup={providers}
        options={withCurrentValue(options, value, providers.isSuccess)}
        selectedValue={value}
        onChange={onChange}
        resourceLabel="SAML providers"
        placeholder="Select a SAML provider"
        invalid={errorText !== undefined}
      />
    </FormField>
  );
}

export function LogGroupField({ controlId, value, errorText, onChange }: PickerFieldProps) {
  const logGroups = useLogGroupNames();
  const options = (logGroups.data ?? []).map((name) => ({ value: name, label: name }));
  return (
    <FormField label="CloudWatch Logs log group name" controlId={controlId} errorText={errorText}>
      <LookupSelect
        controlId={controlId}
        lookup={logGroups}
        options={withCurrentValue(options, value, logGroups.isSuccess)}
        selectedValue={value}
        onChange={onChange}
        resourceLabel="log groups"
        placeholder="Select a log group"
        invalid={errorText !== undefined}
      />
    </FormField>
  );
}

export function ConnectHandlerField({ controlId, value, errorText, onChange }: PickerFieldProps) {
  const functions = useFunctions();
  const options = (functions.data ?? [])
    .filter(({ functionName }) => functionName.startsWith(HANDLER_NAME_PREFIX))
    .map(({ functionArn, functionName }) => ({
      value: functionArn,
      label: functionName,
      description: functionArn,
    }));
  return (
    <FormField
      label="Client connect handler ARN"
      description={`A Lambda function whose name begins with ${HANDLER_NAME_PREFIX}.`}
      controlId={controlId}
      errorText={errorText}
    >
      <LookupSelect
        controlId={controlId}
        lookup={functions}
        options={withCurrentValue(options, value, functions.isSuccess)}
        selectedValue={value}
        onChange={onChange}
        resourceLabel="functions"
        placeholder="Select a function"
        empty={`No functions whose name begins with ${HANDLER_NAME_PREFIX}`}
        invalid={errorText !== undefined}
      />
    </FormField>
  );
}
