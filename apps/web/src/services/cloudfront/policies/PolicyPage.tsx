import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { formatDateTime } from '../../../utils/format';
import { UsingDistributions } from '../behaviors/UsingDistributions';
import { orEmpty } from '../cloudfront-format';
import { cloudFrontPaths } from '../cloudfront-paths';
import type {
  CachePolicySettings,
  OriginRequestPolicySettings,
  PolicyBase,
  PolicyDetail,
  PolicyKind,
  ResponseHeadersPolicySettings,
} from '../cloudfront-types';
import { cachePolicyForm } from './cache-policy-form';
import { DeletePolicyModal } from './DeletePolicyModal';
import { LoadedPolicy, UnknownPolicyKind } from './LoadedPolicy';
import { originRequestPolicyForm } from './origin-request-policy-form';
import type { PolicyForm, PolicySection } from './policy-form';
import { isPolicyKind, POLICY_KINDS, policyLabel } from './policy-kinds';
import { responseHeadersPolicyForm } from './response-headers-policy-form';

interface PolicyTexts {
  sections: PolicySection[];
  problems: string[];
}

function textsOf<Settings extends PolicyBase, Values extends PolicyBase>(
  form: PolicyForm<Settings, Values>,
  settings: Settings,
): PolicyTexts {
  const values = form.toValues(settings);
  return { sections: form.sectionsOf(values), problems: form.problemsOf?.(values) ?? [] };
}

/** The API answers the settings of the kind that it was asked for. */
function policyTexts(kind: PolicyKind, settings: PolicyBase): PolicyTexts {
  switch (kind) {
    case 'cache':
      return textsOf(cachePolicyForm, settings as CachePolicySettings);
    case 'origin-request':
      return textsOf(originRequestPolicyForm, settings as OriginRequestPolicySettings);
    case 'response-headers':
      return textsOf(responseHeadersPolicyForm, settings as ResponseHeadersPolicySettings);
  }
}

function PolicyView({ kind, policy }: { kind: PolicyKind; policy: PolicyDetail<PolicyBase> }) {
  const navigate = useNavigate();
  const [isDeleting, setIsDeleting] = useState(false);
  const { id, isManaged, settings } = policy;
  const { sections, problems } = policyTexts(kind, settings);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            !isManaged && (
              <SpaceBetween direction="horizontal" size="xs">
                <Button onClick={() => navigate(cloudFrontPaths.editPolicy(kind, id))}>Edit</Button>
                <Button onClick={() => setIsDeleting(true)}>Delete</Button>
              </SpaceBetween>
            )
          }
        >
          {policyLabel(settings.name, isManaged)}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {problems.map((problem) => (
          <Alert key={problem} type="warning">
            {problem}
          </Alert>
        ))}
        <Container header={<Header variant="h2">Details</Header>}>
          <KeyValuePairs
            columns={4}
            items={[
              { label: 'ID', value: <CopyableValue label="ID" value={id} /> },
              { label: 'Description', value: orEmpty(settings.description) },
              { label: 'Type', value: isManaged ? 'Managed' : 'Custom' },
              { label: 'Last modified', value: formatDateTime(policy.lastModifiedAt) },
            ]}
          />
        </Container>
        {sections.map(({ title, texts }) => (
          <Container key={title} header={<Header variant="h2">{title}</Header>}>
            <KeyValuePairs
              columns={3}
              items={Object.entries(texts).map(([label, text]) => ({
                label,
                value: <Box variant="span">{orEmpty(text)}</Box>,
              }))}
            />
          </Container>
        ))}
        <UsingDistributions
          title="Distributions that use this policy"
          emptyDescription={`No distribution uses this ${POLICY_KINDS[kind].label}.`}
          uses={policy.usedBy}
        />
      </SpaceBetween>
      {isDeleting && (
        <DeletePolicyModal
          kind={kind}
          id={id}
          name={settings.name}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(cloudFrontPaths.policies(kind))}
        />
      )}
    </ContentLayout>
  );
}

/** Built without a capture. */
export function PolicyPage() {
  const { policyKind, policyId = '' } = useParams();
  if (!isPolicyKind(policyKind)) return <UnknownPolicyKind />;
  return (
    <LoadedPolicy kind={policyKind} policyId={policyId}>
      {(policy) => <PolicyView kind={policyKind} policy={policy} />}
    </LoadedPolicy>
  );
}
