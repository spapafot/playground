import Alert from '@cloudscape-design/components/alert';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import { useTrustStores } from '../trust-stores/trust-stores-queries';
import { CertificateFields } from './CertificateFields';
import type { ListenerDraft, ListenerErrors, MutualAuthenticationMode } from './listener-draft';
import { useSslPolicies } from './load-balancers-queries';

const ALPN_POLICIES = ['None', 'HTTP1Only', 'HTTP2Only', 'HTTP2Optional', 'HTTP2Preferred'].map(
  (value) => ({ value, label: value }),
);

interface SecureListenerFieldsProps {
  idPrefix: string;
  draft: ListenerDraft;
  errors: ListenerErrors;
  onChange: (draft: ListenerDraft) => void;
}

function MutualAuthenticationFields({
  idPrefix,
  draft,
  errors,
  onChange,
}: SecureListenerFieldsProps) {
  const trustStores = useTrustStores();
  const { mutualAuthentication } = draft;
  const options = (trustStores.data ?? []).map((store) => ({
    value: store.arn,
    label: store.name,
  }));
  const change = (next: Partial<ListenerDraft['mutualAuthentication']>) =>
    onChange({ ...draft, mutualAuthentication: { ...mutualAuthentication, ...next } });

  return (
    <SpaceBetween size="m">
      <FormField
        label="Client certificate handling"
        info={<InfoLink topic="Mutual authentication" />}
      >
        <RadioGroup
          ariaLabel="Client certificate handling"
          value={mutualAuthentication.mode}
          items={[
            { value: 'off', label: 'Off', description: 'Clients send no certificate.' },
            {
              value: 'passthrough',
              label: 'Passthrough',
              description: 'Send the client certificate to the targets in HTTP headers.',
            },
            {
              value: 'verify',
              label: 'Verify with trust store',
              description: 'Accept only clients with a certificate that a trust store trusts.',
            },
          ]}
          onChange={({ detail }) => change({ mode: detail.value as MutualAuthenticationMode })}
        />
      </FormField>
      {mutualAuthentication.mode === 'verify' && (
        <SpaceBetween size="m">
          <Alert type="info">
            The emulator stores this setting and does not check client certificates, so every client
            can connect.
          </Alert>
          <FormField
            label="Trust store"
            controlId={`${idPrefix}-trust-store`}
            errorText={errors.trustStoreArn}
          >
            <Select
              controlId={`${idPrefix}-trust-store`}
              placeholder="Choose a trust store"
              empty="No trust stores. Create one on the Trust stores page."
              options={options}
              selectedOption={
                options.find((option) => option.value === mutualAuthentication.trustStoreArn) ??
                null
              }
              statusType={
                trustStores.isPending ? 'loading' : trustStores.error ? 'error' : 'finished'
              }
              loadingText="Loading trust stores"
              errorText={trustStores.error?.message}
              onChange={({ detail }) =>
                change({ trustStoreArn: detail.selectedOption.value ?? null })
              }
            />
          </FormField>
          <SpaceBetween size="xs">
            <Checkbox
              checked={mutualAuthentication.ignoreClientCertificateExpiry}
              onChange={({ detail }) => change({ ignoreClientCertificateExpiry: detail.checked })}
            >
              Allow expired client certificates
            </Checkbox>
            <Checkbox
              checked={mutualAuthentication.advertiseTrustStoreCaNames}
              onChange={({ detail }) => change({ advertiseTrustStoreCaNames: detail.checked })}
            >
              Advertise trust store CA subject names
            </Checkbox>
          </SpaceBetween>
        </SpaceBetween>
      )}
    </SpaceBetween>
  );
}

/** "Secure listener settings" of an HTTPS or TLS listener. */
export function SecureListenerFields(props: SecureListenerFieldsProps) {
  const { idPrefix, draft, errors, onChange } = props;
  const isTls = draft.protocol === 'TLS';
  const policies = useSslPolicies(isTls ? 'network' : 'application');
  const policyOptions = (policies.data ?? []).map((policy) => ({
    value: policy.name,
    label: policy.name,
    description: policy.protocols.join(', '),
  }));

  return (
    <SpaceBetween size="l">
      <Header
        variant="h3"
        info={<InfoLink topic="Secure listener settings" />}
        description="These settings apply to all of the certificates of the listener."
      >
        Secure listener settings
      </Header>
      <FormField
        label="Security policy"
        controlId={`${idPrefix}-ssl-policy`}
        description="The TLS versions and ciphers that the load balancer accepts from clients."
      >
        <Select
          controlId={`${idPrefix}-ssl-policy`}
          filteringType="auto"
          filteringPlaceholder="Find security policies"
          options={policyOptions}
          selectedOption={{ value: draft.sslPolicy, label: draft.sslPolicy }}
          statusType={policies.isPending ? 'loading' : policies.error ? 'error' : 'finished'}
          loadingText="Loading security policies"
          errorText={policies.error?.message}
          onChange={({ detail }) =>
            onChange({ ...draft, sslPolicy: detail.selectedOption.value ?? draft.sslPolicy })
          }
        />
      </FormField>
      <FormField
        label="Default SSL/TLS server certificate"
        description="The certificate for clients that ask for no server name, or for one that no other certificate of the listener covers."
        stretch
      >
        <CertificateFields
          idPrefix={idPrefix}
          draft={draft.certificate}
          errors={errors.certificate ?? {}}
          onChange={(certificate) => onChange({ ...draft, certificate })}
        />
      </FormField>
      {isTls ? (
        <FormField
          label="ALPN policy"
          controlId={`${idPrefix}-alpn`}
          description="The application protocols that the load balancer offers in the TLS handshake."
        >
          <Select
            controlId={`${idPrefix}-alpn`}
            options={ALPN_POLICIES}
            selectedOption={
              ALPN_POLICIES.find((option) => option.value === draft.alpnPolicy) ?? null
            }
            onChange={({ detail }) =>
              onChange({ ...draft, alpnPolicy: detail.selectedOption.value ?? draft.alpnPolicy })
            }
          />
        </FormField>
      ) : (
        <MutualAuthenticationFields {...props} />
      )}
    </SpaceBetween>
  );
}
