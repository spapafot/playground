import FormField from '@cloudscape-design/components/form-field';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import type { ApiError } from '../../../api/client';
import { CertificateActions } from '../../../components/CertificateActions';
import {
  type CertificateOption,
  certificateOptionsQueryKey,
  listCertificateOptions,
} from '../../../components/certificate-options';
import { useIdentityProviders } from '../../iam/identity-providers/identity-providers-queries';
import { useFunctions } from '../../lambda/lambda-queries';
import { withCurrentValue } from '../components/lookup-options';
import { LookupSelect } from '../components/LookupSelect';
import { HANDLER_NAME_PREFIX } from './client-vpn-form';

const ISSUED = 'ISSUED';
const SAML = 'SAML';

interface PickerFieldProps {
  controlId: string;
  value: string | null;
  errorText?: string;
  onChange: (value: string) => void;
}

export function CertificateField({
  label,
  description,
  controlId,
  value,
  errorText,
  onChange,
  showsActions = false,
}: PickerFieldProps & {
  label: string;
  description: ReactNode;
  /** For one of several fields: they share the list, and the buttons load it for all of them. */
  showsActions?: boolean;
}) {
  const certificates = useQuery<CertificateOption[], ApiError>({
    queryKey: certificateOptionsQueryKey,
    queryFn: listCertificateOptions,
  });
  const options = (certificates.data ?? []).map(({ arn, domainName, status }) => ({
    value: arn,
    label: domainName,
    description: arn,
    disabled: status !== ISSUED,
    disabledReason: 'The certificate is not issued.',
  }));
  return (
    <FormField
      label={label}
      description={description}
      controlId={controlId}
      errorText={errorText}
      secondaryControl={showsActions && <CertificateActions />}
    >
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
