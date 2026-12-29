import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { CertificateActions } from '../../../components/CertificateActions';
import { CertificateSelect } from '../../../components/CertificateSelect';
import { FormActions } from '../../../components/FormActions';
import { JsonEditor } from '../../../components/JsonEditor';
import { TagsEditor } from '../../../components/TagsEditor';
import { apigatewayPaths } from '../apigateway-paths';
import { useFormFlash } from '../../../shell/use-form-flash';
import {
  buildCreateDomainNameInput,
  createDefaultDomainNameValues,
  type DomainNameFormErrors,
  type DomainNameFormValues,
  hasDomainNameErrors,
  validateDomainName,
} from './domain-name-form-model';
import { useCreateDomainName, useDomainNames } from './domain-names-queries';
import type { DomainEndpointType, DomainKind, SecurityPolicy } from './domain-names-types';
import { truststoreErrorOf } from './mutual-tls-model';
import { MutualTlsFields } from './MutualTlsFields';

const API_TYPE_ITEMS = [
  { value: 'rest', label: 'REST API', description: 'Map stages of REST APIs.' },
  { value: 'http', label: 'HTTP API', description: 'Map stages of HTTP APIs.' },
];

const ENDPOINT_TYPE_ITEMS = [
  { value: 'REGIONAL', label: 'Regional', description: 'Clients call the domain directly.' },
  {
    value: 'PRIVATE',
    label: 'Private',
    description: 'Clients call the domain through a VPC endpoint the policy allows.',
  },
];

const TLS_1_2_ITEM = { value: 'TLS_1_2', label: 'TLS 1.2 (recommended)' };
const TLS_1_0_ITEM = { value: 'TLS_1_0', label: 'TLS 1.0' };

/** Built without a capture: the console's Add domain name page. */
export function CreateDomainNamePage() {
  const navigate = useNavigate();
  const flash = useFormFlash('apigateway-domain-names-create-domain-name-page');
  const create = useCreateDomainName();
  const domainNames = useDomainNames();
  const [values, setValues] = useState<DomainNameFormValues>(createDefaultDomainNameValues);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [truststoreError, setTruststoreError] = useState<string>();
  const takenNames = new Set(
    (domainNames.data ?? [])
      .filter((domain) => domain.kind === values.kind && domain.domainNameId === null)
      .map((domain) => domain.domainName),
  );
  const errors = validateDomainName(values, takenNames);
  const shownErrors: DomainNameFormErrors = hasSubmitted ? errors : { tags: [], mutualTls: {} };
  const isRest = values.kind === 'rest';
  const isPrivate = isRest && values.endpointType === 'PRIVATE';

  function change(changes: Partial<DomainNameFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
    if (changes.mutualTls) setTruststoreError(undefined);
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasDomainNameErrors(errors)) return;
    const input = buildCreateDomainNameInput(values);
    create.mutate(input, {
      onSuccess: (domain) => {
        flash.reportSuccess(`Successfully added domain name ${input.domainName}.`);
        navigate(apigatewayPaths.domainName(domain.kind, domain.key));
      },
      onError: (error) => {
        const message = truststoreErrorOf(error);
        if (message) setTruststoreError(message);
        else flash.reportFailure(error, 'Failed to add the domain name');
      },
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Add domain name</Header>}
        actions={
          <FormActions
            submitLabel="Add domain name"
            isSubmitting={create.isPending}
            onCancel={() => navigate(apigatewayPaths.domainNames)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Domain name details</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="API type"
                description="In the emulator, REST APIs and HTTP APIs have separate domain names."
              >
                <RadioGroup
                  value={values.kind}
                  items={API_TYPE_ITEMS}
                  ariaLabel="API type"
                  onChange={({ detail }) =>
                    change({ kind: detail.value as DomainKind, securityPolicy: 'TLS_1_2' })
                  }
                />
              </FormField>
              <FormField
                label="Domain name"
                constraintText="A lower-case name such as api.example.com. A wildcard first label (*.) is allowed."
                errorText={shownErrors.domainName}
              >
                <Input
                  value={values.domainName}
                  ariaLabel="Domain name"
                  placeholder="api.example.com"
                  invalid={shownErrors.domainName !== undefined}
                  onChange={({ detail }) => change({ domainName: detail.value })}
                />
              </FormField>
              {isRest && (
                <FormField label="API endpoint type">
                  <RadioGroup
                    value={values.endpointType}
                    items={ENDPOINT_TYPE_ITEMS}
                    ariaLabel="API endpoint type"
                    onChange={({ detail }) =>
                      change({ endpointType: detail.value as DomainEndpointType })
                    }
                  />
                </FormField>
              )}
              <FormField label="Minimum TLS version">
                <RadioGroup
                  value={isRest ? values.securityPolicy : 'TLS_1_2'}
                  items={isRest ? [TLS_1_2_ITEM, TLS_1_0_ITEM] : [TLS_1_2_ITEM]}
                  ariaLabel="Minimum TLS version"
                  onChange={({ detail }) =>
                    change({ securityPolicy: detail.value as SecurityPolicy })
                  }
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Certificate</Header>}>
            <FormField
              label="ACM certificate"
              description="API Gateway serves the domain name with this certificate. It has to be issued, and an imported certificate is issued at once."
              errorText={shownErrors.certificateArn}
              secondaryControl={<CertificateActions />}
            >
              <CertificateSelect
                notIssuedReason="API Gateway needs an issued certificate."
                certificateArn={values.certificateArn}
                invalid={shownErrors.certificateArn !== undefined}
                onChange={(certificateArn) => change({ certificateArn })}
              />
            </FormField>
          </Container>
          {!isPrivate && (
            <Container header={<Header variant="h2">Mutual TLS</Header>}>
              <MutualTlsFields
                values={values.mutualTls}
                errors={{
                  ...shownErrors.mutualTls,
                  truststoreUri: shownErrors.mutualTls.truststoreUri ?? truststoreError,
                }}
                onChange={(mutualTls) => change({ mutualTls })}
              />
            </Container>
          )}
          {isPrivate && (
            <Container
              header={
                <Header
                  variant="h2"
                  description="Which VPC endpoints can call the domain name. Associate the endpoints after adding it."
                >
                  Resource policy
                </Header>
              }
            >
              <JsonEditor
                value={values.policy}
                ariaLabel="Resource policy"
                errorText={shownErrors.policy}
                validate
                onChange={(policy) => change({ policy })}
              />
            </Container>
          )}
          <Container header={<Header variant="h2">Tags</Header>}>
            <TagsEditor
              tags={values.tags}
              keyErrors={shownErrors.tags}
              onChange={(tags) => change({ tags })}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
