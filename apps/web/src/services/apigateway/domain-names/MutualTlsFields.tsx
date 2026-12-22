import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';

import { CertificateSelect } from '../../../components/CertificateSelect';
import type { MutualTlsFormErrors, MutualTlsFormValues } from './mutual-tls-model';

/** Built without a capture: the console's mutual TLS settings of a regional domain name. */
export function MutualTlsFields({
  values,
  errors,
  onChange,
}: {
  values: MutualTlsFormValues;
  errors: MutualTlsFormErrors;
  onChange: (values: MutualTlsFormValues) => void;
}) {
  function change(changes: Partial<MutualTlsFormValues>): void {
    onChange({ ...values, ...changes });
  }

  return (
    <SpaceBetween size="l">
      <Toggle
        checked={values.enabled}
        description="Callers must present a client certificate that a certificate authority in your truststore signed."
        onChange={({ detail }) => change({ enabled: detail.checked })}
      >
        Mutual TLS authentication
      </Toggle>
      {values.enabled && (
        // SpaceBetween spaces only its direct children, so the fields get their own
        <SpaceBetween size="l">
          <FormField
            label="Truststore URI"
            description="An S3 object with the PEM certificates of the certificate authorities you trust."
            errorText={errors.truststoreUri}
          >
            <Input
              value={values.truststoreUri}
              ariaLabel="Truststore URI"
              placeholder="s3://bucket-name/truststore.pem"
              invalid={errors.truststoreUri !== undefined}
              onChange={({ detail }) => change({ truststoreUri: detail.value })}
            />
          </FormField>
          <FormField
            label={
              <>
                Truststore version - <i>optional</i>
              </>
            }
            description="The S3 object version. Leave it empty to use the latest version."
            errorText={errors.truststoreVersion}
          >
            <Input
              value={values.truststoreVersion}
              ariaLabel="Truststore version"
              invalid={errors.truststoreVersion !== undefined}
              onChange={({ detail }) => change({ truststoreVersion: detail.value })}
            />
          </FormField>
          <FormField
            label="Ownership verification certificate"
            description="Proves that you own the domain name. API Gateway needs it for mutual TLS with an imported certificate."
            errorText={errors.ownershipVerificationCertificateArn}
          >
            <CertificateSelect
              notIssuedReason="API Gateway needs an issued certificate."
              certificateArn={values.ownershipVerificationCertificateArn}
              ariaLabel="Ownership verification certificate"
              invalid={errors.ownershipVerificationCertificateArn !== undefined}
              onChange={(ownershipVerificationCertificateArn) =>
                change({ ownershipVerificationCertificateArn })
              }
            />
          </FormField>
        </SpaceBetween>
      )}
    </SpaceBetween>
  );
}
