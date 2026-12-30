import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { EmptyState } from '../../../components/EmptyState';
import { RouterLink } from '../../../components/RouterLink';
import { formatDateTime } from '../../../utils/format';
import { behaviorLabel, orEmpty } from '../cloudfront-format';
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

function sectionsOf<Settings extends PolicyBase, Values extends PolicyBase>(
  form: PolicyForm<Settings, Values>,
  settings: Settings,
): PolicySection[] {
  return form.sectionsOf(form.toValues(settings));
}

/** The API answers the settings of the kind that it was asked for. */
function settingsSections(kind: PolicyKind, settings: PolicyBase): PolicySection[] {
  switch (kind) {
    case 'cache':
      return sectionsOf(cachePolicyForm, settings as CachePolicySettings);
    case 'origin-request':
      return sectionsOf(originRequestPolicyForm, settings as OriginRequestPolicySettings);
    case 'response-headers':
      return sectionsOf(responseHeadersPolicyForm, settings as ResponseHeadersPolicySettings);
  }
}

function UsingDistributions({ kind, policy }: { kind: PolicyKind; policy: PolicyDetail<unknown> }) {
  const { label } = POLICY_KINDS[kind];
  return (
    <Table
      header={
        <Header variant="h2" counter={`(${policy.usedBy.length})`}>
          Distributions that use this policy
        </Header>
      }
      items={policy.usedBy}
      trackBy="distributionId"
      wrapLines
      columnDefinitions={[
        {
          id: 'distribution',
          header: 'Distribution',
          cell: ({ distributionId }) => (
            <RouterLink href={cloudFrontPaths.distribution(distributionId, 'behaviors')}>
              {distributionId}
            </RouterLink>
          ),
        },
        {
          id: 'description',
          header: 'Description',
          cell: ({ description }) => orEmpty(description),
        },
        {
          id: 'behaviors',
          header: 'Behaviors',
          cell: ({ pathPatterns }) => pathPatterns.map(behaviorLabel).join(', '),
        },
      ]}
      empty={
        <EmptyState title="No distributions" description={`No distribution uses this ${label}.`} />
      }
    />
  );
}

function PolicyView({ kind, policy }: { kind: PolicyKind; policy: PolicyDetail<PolicyBase> }) {
  const navigate = useNavigate();
  const [isDeleting, setIsDeleting] = useState(false);
  const { id, isManaged, settings } = policy;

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
          {isManaged ? policyLabel(settings.name) : settings.name}
        </Header>
      }
    >
      <SpaceBetween size="l">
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
        {settingsSections(kind, settings).map(({ title, texts }) => (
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
        <UsingDistributions kind={kind} policy={policy} />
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
