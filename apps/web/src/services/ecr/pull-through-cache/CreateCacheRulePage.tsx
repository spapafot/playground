import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { focusInvalidField } from '../../../components/focus-invalid-field';
import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ecrPaths } from '../ecr-paths';
import { useRegistry } from '../ecr-queries';
import { PrefixChoiceField } from '../registry/PrefixChoiceField';
import {
  AZURE_URL_SUFFIX,
  chooseRegistry,
  createCacheRuleValues,
  PREFIX_LENGTHS,
  toCacheRuleInput,
  UPSTREAM_REGISTRIES,
  upstreamRegistryOf,
  validateCacheRuleForm,
  type CacheRuleFormValues,
  type UpstreamRegistryId,
} from './cache-rule-model';
import { useCreateCacheRule } from './cache-rules-queries';
import { CredentialSecretField } from './CredentialSecretField';

const HTTP_CONFLICT = 409;
const PREFIX_CONSTRAINT = `${PREFIX_LENGTHS.minLength} to ${PREFIX_LENGTHS.maxLength} characters: lowercase letters, numbers and ._-/ between them.`;
const REGISTRY_OPTIONS = UPSTREAM_REGISTRIES.map(({ id, name, url }) => ({
  value: id,
  label: name,
  description: url ?? `<registry>${AZURE_URL_SUFFIX}`,
}));

/** "<host>/ecr-public/<repository>:<tag>": how to address an image through the rule. */
function exampleImage(values: CacheRuleFormValues, registryHost: string): string {
  const prefix = values.cachePrefix.isRoot
    ? ''
    : `${values.cachePrefix.prefix.trim().replace(/\/$/, '')}/`;
  return `${registryHost}/${prefix}<repository>:<tag>`;
}

/** Add pull through cache rule, built without a capture. */
export function CreateCacheRulePage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const registry = useRegistry();
  const createRule = useCreateCacheRule();
  const [values, setValues] = useState(createCacheRuleValues);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [takenPrefix, setTakenPrefix] = useState<string | null>(null);
  const formErrors = validateCacheRuleForm(values);
  const input = toCacheRuleInput(values);
  const upstream = upstreamRegistryOf(values.registryId);
  const shownErrors = hasSubmitted ? formErrors : null;
  const takenError =
    input.cachePrefix === takenPrefix ? 'A rule with this cache namespace already exists.' : null;

  function change(changes: Partial<CacheRuleFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const form = event.currentTarget;
    setHasSubmitted(true);
    if (Object.values(formErrors).some((error) => error !== null)) return;
    createRule.mutate(input, {
      onSuccess: ({ cachePrefix }) => {
        notify({ type: 'success', content: `Successfully added cache rule ${cachePrefix}.` });
        navigate(ecrPaths.cacheRules);
      },
      onError: (error) => {
        // "No prefix" has no field that could show it
        if (error.status === HTTP_CONFLICT && !values.cachePrefix.isRoot) {
          setTakenPrefix(input.cachePrefix);
          focusInvalidField(form);
        } else reportError(error, 'Failed to add cache rule');
      },
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Add pull through cache rule</Header>}
        actions={
          <FormActions
            submitLabel="Add rule"
            isSubmitting={createRule.isPending}
            onCancel={() => navigate(ecrPaths.cacheRules)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Source</Header>}>
            <SpaceBetween size="l">
              <FormField label="Upstream registry">
                <Select
                  options={REGISTRY_OPTIONS}
                  selectedOption={
                    REGISTRY_OPTIONS.find(({ value }) => value === values.registryId) ?? null
                  }
                  onChange={({ detail }) =>
                    setValues((current) =>
                      chooseRegistry(current, detail.selectedOption.value as UpstreamRegistryId),
                    )
                  }
                />
              </FormField>
              {upstream.url === null && (
                <FormField
                  label="Upstream registry URL"
                  constraintText="The host only, without https://."
                  errorText={shownErrors?.customUrl ?? undefined}
                >
                  <Input
                    value={values.customUrl}
                    placeholder={`myregistry${AZURE_URL_SUFFIX}`}
                    onChange={({ detail }) => change({ customUrl: detail.value })}
                  />
                </FormField>
              )}
            </SpaceBetween>
          </Container>
          {upstream.needsCredentials && (
            <Container
              header={
                <Header
                  variant="h2"
                  description={`${upstream.name} needs credentials, which ECR reads from Secrets Manager.`}
                >
                  Authentication
                </Header>
              }
            >
              <CredentialSecretField
                secretArn={values.credentialArn}
                error={shownErrors?.credentialArn ?? null}
                onChange={(credentialArn) => change({ credentialArn })}
              />
            </Container>
          )}
          <Container header={<Header variant="h2">Destination</Header>}>
            <SpaceBetween size="l">
              <PrefixChoiceField
                label="Cache namespace"
                description="The repositories that the rule creates in your private registry start with this prefix."
                specificLabel="A specific prefix"
                rootLabel="No prefix"
                rootDescription="The rule applies to every repository that no other rule matches."
                prefixLabel="Cache repository prefix"
                prefixConstraint={PREFIX_CONSTRAINT}
                placeholder="prefix"
                value={values.cachePrefix}
                error={takenError ?? shownErrors?.cachePrefix ?? null}
                onChange={(cachePrefix) => change({ cachePrefix })}
              />
              <PrefixChoiceField
                label="Upstream namespace"
                description="The part of the upstream registry that the rule caches."
                specificLabel="A specific namespace"
                rootLabel="All namespaces"
                rootDescription="Every repository of the upstream registry can be pulled."
                prefixLabel="Upstream repository prefix"
                prefixConstraint={PREFIX_CONSTRAINT}
                placeholder="namespace"
                value={values.upstreamPrefix}
                error={shownErrors?.upstreamPrefix ?? null}
                onChange={(upstreamPrefix) => change({ upstreamPrefix })}
              />
              {registry.data && (
                <FormField label="Image URI" description="How to pull an image through the rule.">
                  <Box variant="code">{exampleImage(values, registry.data.host)}</Box>
                </FormField>
              )}
            </SpaceBetween>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
