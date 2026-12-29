import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { ServiceRoleChoice } from '../../../components/service-role';
import { EMPTY_VALUE } from '../../../config';
import { iamPaths } from '../../iam/iam-paths';
import { evaluationPaths } from '../evaluations/evaluations-paths';
import { useEvaluationConfigurations } from '../evaluations/evaluations-queries';
import { toolsPaths } from '../tools/tools-paths';
import {
  useConfigurationBundles,
  useConfigurationBundleVersions,
  useGateways,
  useTargets,
} from '../tools/tools-queries';
import type { CreateAbTestForm } from './create-ab-test-form';
import { CANDIDATE_TYPES, idOfArn } from './optimizations-format';
import type { AbTestCandidate, BundleReference } from './optimizations-types';

/** Opens in a new tab, so that the values of the wizard stay. */
function ResourceLink({ href, children }: { href: string; children: string }) {
  return (
    <Link external variant="primary" href={href}>
      {children}
    </Link>
  );
}

/** A new role has no page yet. */
function RoleValue({ role }: { role: ServiceRoleChoice }) {
  if (role.mode === 'new') return role.roleName;
  // The name is the last part of the ARN
  const roleName = idOfArn(role.roleArn ?? '');
  return <ResourceLink href={iamPaths.role(roleName)}>{roleName}</ResourceLink>;
}

function GatewayValue({ gatewayId }: { gatewayId: string }) {
  const { data: gateways } = useGateways();
  const name = gateways?.find(({ id }) => id === gatewayId)?.name;
  return <ResourceLink href={toolsPaths.gateway(gatewayId)}>{name ?? gatewayId}</ResourceLink>;
}

function BundleValue({ bundleArn, versionId }: BundleReference) {
  const bundleId = idOfArn(bundleArn);
  const { data: bundles } = useConfigurationBundles();
  const { data: versions } = useConfigurationBundleVersions(bundleId);
  const name = bundles?.find(({ arn }) => arn === bundleArn)?.name ?? bundleId;
  const branch = versions?.find((version) => version.versionId === versionId)?.lineage.branchName;
  const version = [branch, `Version ${versionId}`].filter(Boolean).join(' - ');
  return (
    <ResourceLink href={toolsPaths.bundleVersion(bundleId, versionId)}>
      {`${name} (${version})`}
    </ResourceLink>
  );
}

function TargetValue({ gatewayId, targetName }: { gatewayId: string; targetName: string }) {
  const { data: targets } = useTargets(gatewayId);
  const target = targets?.find(({ name }) => name === targetName);
  if (!target) return targetName;
  return <ResourceLink href={toolsPaths.target(gatewayId, target.id)}>{targetName}</ResourceLink>;
}

function CandidateValue({
  gatewayId,
  candidate,
}: {
  gatewayId: string;
  candidate: AbTestCandidate;
}) {
  return candidate.type === 'BUNDLE' ? (
    <BundleValue bundleArn={candidate.bundleArn} versionId={candidate.versionId} />
  ) : (
    <TargetValue gatewayId={gatewayId} targetName={candidate.targetName} />
  );
}

function EvaluationValue({ arn }: { arn: string }) {
  const { data: configurations } = useEvaluationConfigurations();
  const id = idOfArn(arn);
  const name = configurations?.find((configuration) => configuration.arn === arn)?.name;
  return <ResourceLink href={evaluationPaths.configuration(id)}>{name ?? id}</ResourceLink>;
}

function evaluationItems({ evaluation }: CreateAbTestForm): KeyValuePairsProps.Item[] {
  if (evaluation.isShared) {
    return [
      { label: 'Evaluation configuration', value: <EvaluationValue arn={evaluation.sharedArn} /> },
    ];
  }
  return [
    {
      label: 'Control evaluation configuration',
      value: <EvaluationValue arn={evaluation.controlArn} />,
    },
    {
      label: 'Variant evaluation configuration',
      value: <EvaluationValue arn={evaluation.treatmentArn} />,
    },
  ];
}

/** The capture shows two bundles; the values of two gateway targets are built the same way. */
export function ReviewAbTestStep({ form }: { form: CreateAbTestForm }) {
  const type = CANDIDATE_TYPES[form.kind].toLowerCase();
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Step 1: A/B test details</Header>}>
        <KeyValuePairs
          columns={2}
          items={[
            { label: 'A/B test name', value: form.name },
            { label: 'Description', value: form.description || EMPTY_VALUE },
            {
              label: 'Run A/B test upon creation',
              value: form.isStarted ? 'Enable' : 'Disable',
            },
            { label: 'Permissions', value: <RoleValue role={form.role} /> },
          ]}
        />
      </Container>
      <Container header={<Header variant="h2">Step 2: Define control and variant</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Gateway', value: <GatewayValue gatewayId={form.gatewayId} /> },
            {
              label: `Control ${type}`,
              value: <CandidateValue gatewayId={form.gatewayId} candidate={form.control} />,
            },
            {
              label: `Variant ${type}`,
              value: <CandidateValue gatewayId={form.gatewayId} candidate={form.treatment} />,
            },
            {
              label: 'Traffic weight',
              value: `${form.controlPercentage}% control, ${form.treatmentPercentage}% variant`,
            },
            ...(form.kind === 'TARGET'
              ? [{ label: 'Target path', value: form.targetPath.trim() || 'Every path' }]
              : []),
            ...evaluationItems(form),
          ]}
        />
      </Container>
    </SpaceBetween>
  );
}
