import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { saveFailure, useLoadedState } from '../../../api/use-loaded-state';
import { CertificateActions } from '../../../components/CertificateActions';
import { CertificateSelect } from '../../../components/CertificateSelect';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { FormModal } from '../../../components/FormModal';
import { changedFields } from '../../../utils/changed-fields';
import { useFormFlash } from '../../../shell/use-form-flash';
import { formatSecurityPolicy } from './domain-name-format';
import { domainNameKeys, useUpdateDomainName } from './domain-names-queries';
import type { DomainNameDetail, UpdateDomainNameInput } from './domain-names-types';
import {
  hasMutualTlsErrors,
  mutualTlsValuesOf,
  toMutualTlsInput,
  truststoreErrorOf,
  validateMutualTls,
} from './mutual-tls-model';
import { MutualTlsFields } from './MutualTlsFields';

const TLS_ITEMS = [
  { value: 'TLS_1_2', label: 'TLS 1.2 (recommended)' },
  { value: 'TLS_1_0', label: 'TLS 1.0' },
];

/** The dialog offers the two classic policies. A domain can have a newer one, which stays. */
function tlsItems(storedPolicy: string | null) {
  if (storedPolicy === null || TLS_ITEMS.some((item) => item.value === storedPolicy)) {
    return TLS_ITEMS;
  }
  return [
    { value: storedPolicy, label: `${formatSecurityPolicy(storedPolicy)} (current)` },
    ...TLS_ITEMS,
  ];
}

function describeMutualTls({ mutualTls }: DomainNameDetail): string {
  if (!mutualTls) return 'Mutual TLS authentication is off now.';
  const version = mutualTls.truststoreVersion ? ` in version ${mutualTls.truststoreVersion}` : '';
  return `The truststore is ${mutualTls.truststoreUri}${version} now.`;
}

/**
 * Built without a capture: the certificate, minimum TLS version and, for regional domain names,
 * mutual TLS. Mount it only while open.
 */
export function EditDomainNameModal({
  domain,
  onDismiss,
}: {
  domain: DomainNameDetail;
  onDismiss: () => void;
}) {
  const flash = useFormFlash('apigateway-domain-names-edit-domain-name-modal');
  const update = useUpdateDomainName({ kind: domain.kind, domainKey: domain.key });
  const [loaded] = useState<UpdateDomainNameInput>(() => ({
    certificateArn: domain.certificateArn,
    securityPolicy: domain.securityPolicy,
    ...toMutualTlsInput(mutualTlsValuesOf(domain)),
  }));
  const {
    state: stored,
    hasChanged,
    reloadAfter,
  } = useLoadedState(domainNameKeys.detail(domain.kind, domain.key), domain);
  const [certificateArn, setCertificateArn] = useState(domain.certificateArn);
  const [securityPolicy, setSecurityPolicy] = useState(domain.securityPolicy);
  const [mutualTls, setMutualTls] = useState(() => mutualTlsValuesOf(domain));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [truststoreError, setTruststoreError] = useState<string>();
  const isRegional = domain.endpointType !== 'PRIVATE';
  const certificateError = certificateArn ? undefined : 'Choose an ACM certificate.';
  const mutualTlsErrors = validateMutualTls(mutualTls);

  function save(): void {
    setHasSubmitted(true);
    if (!certificateArn || hasMutualTlsErrors(mutualTlsErrors)) return;
    const edited = { certificateArn, securityPolicy, ...toMutualTlsInput(mutualTls) };
    const changes = changedFields<UpdateDomainNameInput>(loaded, edited);
    if (changes.mutualTls !== undefined) changes.loaded = { mutualTls: stored.mutualTls };
    if (Object.keys(changes).length === 0) {
      onDismiss();
      return;
    }
    update.mutate(changes, {
      onSuccess: () => {
        flash.reportSuccess(`Successfully updated domain name ${domain.domainName}.`);
        onDismiss();
      },
      onError: (error) => {
        setTruststoreError(truststoreErrorOf(error));
        reloadAfter(error);
      },
    });
  }

  return (
    <FormModal
      header="Edit domain name"
      saving={update.isPending}
      // A refused truststore stands on its field
      error={
        truststoreErrorOf(update.error)
          ? undefined
          : saveFailure(update.error, `Failed to update domain name ${domain.domainName}`)
      }
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        {hasChanged && (
          <ChangedElsewhereAlert setting="The mutual TLS settings of this domain name">
            {describeMutualTls(stored)} Saving again replaces that with yours.
          </ChangedElsewhereAlert>
        )}
        <FormField
          label="ACM certificate"
          errorText={hasSubmitted ? certificateError : undefined}
          secondaryControl={<CertificateActions />}
        >
          <CertificateSelect
            notIssuedReason="API Gateway needs an issued certificate."
            certificateArn={certificateArn}
            invalid={hasSubmitted && certificateError !== undefined}
            onChange={setCertificateArn}
          />
        </FormField>
        {domain.kind === 'rest' && (
          <FormField label="Minimum TLS version">
            <RadioGroup
              value={securityPolicy}
              items={tlsItems(domain.securityPolicy)}
              ariaLabel="Minimum TLS version"
              onChange={({ detail }) => setSecurityPolicy(detail.value)}
            />
          </FormField>
        )}
        {isRegional && (
          <MutualTlsFields
            values={mutualTls}
            errors={{
              ...(hasSubmitted ? mutualTlsErrors : {}),
              truststoreUri: (hasSubmitted && mutualTlsErrors.truststoreUri) || truststoreError,
            }}
            onChange={(values) => {
              setMutualTls(values);
              setTruststoreError(undefined);
            }}
          />
        )}
      </SpaceBetween>
    </FormModal>
  );
}
