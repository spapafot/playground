import Alert from '@cloudscape-design/components/alert';
import type { ComponentType } from 'react';
import { useParams } from 'react-router-dom';

import { RouterLink } from '../../../components/RouterLink';
import { cloudFrontPaths } from '../cloudfront-paths';
import { cloudFrontKeys } from '../cloudfront-queries';
import type {
  CachePolicySettings,
  OriginRequestPolicySettings,
  PolicyBase,
  PolicyDetail,
  PolicyKind,
  ResponseHeadersPolicySettings,
} from '../cloudfront-types';
import { FormPage } from '../forms/FormPage';
import { useSettingsForm } from '../forms/use-settings-form';
import { cachePolicyForm } from './cache-policy-form';
import { CachePolicyFields } from './CachePolicyFields';
import { LoadedPolicy, UnknownPolicyKind } from './LoadedPolicy';
import { originRequestPolicyForm } from './origin-request-policy-form';
import { OriginRequestPolicyFields } from './OriginRequestPolicyFields';
import { describePolicy, type PolicyErrors, type PolicyForm } from './policy-form';
import { isPolicyKind, POLICY_KINDS, policyLabel } from './policy-kinds';
import { createPolicy, POLICY_CHANGE_KEYS, updatePolicy } from './policy-queries';
import { PolicyDetailsFields, type PolicyFieldsProps } from './PolicyDetailsFields';
import { responseHeadersPolicyForm } from './response-headers-policy-form';
import { ResponseHeadersPolicyFields } from './ResponseHeadersPolicyFields';

interface PolicyEditorProps<Settings extends PolicyBase, Values extends PolicyBase> {
  kind: PolicyKind;
  form: PolicyForm<Settings, Values>;
  Fields: ComponentType<PolicyFieldsProps<Values>>;
  /** Nothing for a new policy. */
  policy: PolicyDetail<Settings> | undefined;
}

function PolicyEditor<Settings extends PolicyBase, Values extends PolicyBase>({
  kind,
  form,
  Fields,
  policy,
}: PolicyEditorProps<Settings, Values>) {
  const { label } = POLICY_KINDS[kind];
  const id = policy?.id ?? '';
  const { values, opened, change, errors, isNew, pageProps } = useSettingsForm<
    PolicyDetail<Settings> | undefined,
    Settings,
    Values,
    PolicyErrors
  >({
    state: policy,
    queryKey: cloudFrontKeys.policy(kind, id),
    settingsOf: (state) => state?.settings,
    toValues: (settings) => (settings ? form.toValues(settings) : form.newValues),
    toSettings: form.toSettings,
    validate: form.validate,
    save: (settings, loaded) =>
      loaded ? updatePolicy(kind, id, { ...settings, loaded }) : createPolicy(kind, settings),
    changedKeys: POLICY_CHANGE_KEYS,
    label,
    nameOf: ({ name }) => name,
    backPath: policy ? cloudFrontPaths.policy(kind, id) : cloudFrontPaths.policies(kind),
    reapply: form.reapply,
    describe: (shown) => describePolicy(form, shown),
  });
  const fields = { values, opened, errors, onChange: change };

  return (
    <FormPage
      title={isNew ? `Create ${label}` : `Edit ${label}`}
      submitLabel={isNew ? 'Create' : 'Save changes'}
      {...pageProps}
    >
      <PolicyDetailsFields
        kind={kind}
        values={values}
        errors={errors}
        onChange={(changes) => change(changes as Partial<Values>)}
      />
      <Fields {...fields} />
    </FormPage>
  );
}

/** The API answers the settings of the kind that it was asked for. */
function PolicyEditorOfKind({
  kind,
  policy,
}: {
  kind: PolicyKind;
  policy?: PolicyDetail<PolicyBase>;
}) {
  switch (kind) {
    case 'cache':
      return (
        <PolicyEditor
          kind={kind}
          form={cachePolicyForm}
          Fields={CachePolicyFields}
          policy={policy as PolicyDetail<CachePolicySettings> | undefined}
        />
      );
    case 'origin-request':
      return (
        <PolicyEditor
          kind={kind}
          form={originRequestPolicyForm}
          Fields={OriginRequestPolicyFields}
          policy={policy as PolicyDetail<OriginRequestPolicySettings> | undefined}
        />
      );
    case 'response-headers':
      return (
        <PolicyEditor
          kind={kind}
          form={responseHeadersPolicyForm}
          Fields={ResponseHeadersPolicyFields}
          policy={policy as PolicyDetail<ResponseHeadersPolicySettings> | undefined}
        />
      );
  }
}

export function CreatePolicyPage() {
  const { policyKind } = useParams();
  return isPolicyKind(policyKind) ? (
    <PolicyEditorOfKind kind={policyKind} />
  ) : (
    <UnknownPolicyKind />
  );
}

export function EditPolicyPage() {
  const { policyKind, policyId = '' } = useParams();
  if (!isPolicyKind(policyKind)) return <UnknownPolicyKind />;
  return (
    <LoadedPolicy kind={policyKind} policyId={policyId} isForm>
      {(policy) =>
        policy.isManaged ? (
          <Alert type="info" header="Managed by AWS">
            A managed policy can&apos;t be changed.{' '}
            <RouterLink href={cloudFrontPaths.policy(policyKind, policyId)}>
              View {policyLabel(policy.settings.name, policy.isManaged)}
            </RouterLink>
          </Alert>
        ) : (
          <PolicyEditorOfKind kind={policyKind} policy={policy} />
        )
      }
    </LoadedPolicy>
  );
}
