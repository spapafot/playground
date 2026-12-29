import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import { InfoLink } from '../../../components/InfoLink';
import { EMPTY_VALUE } from '../../../config';
import { agentCorePaths } from '../agentcore-paths';
import { OptionalLabel } from '../components/OptionalLabel';
import { ResourceSelectField } from '../components/ResourceSelectField';
import { evaluationPaths } from '../evaluations/evaluations-paths';
import { isProvidedEvaluator } from '../evaluations/evaluations-format';
import {
  useEvaluationConfiguration,
  useEvaluationConfigurations,
  useEvaluators,
} from '../evaluations/evaluations-queries';
import { toolsPaths } from '../tools/tools-paths';
import { useGateways } from '../tools/tools-queries';
import { type EvaluationValues, withGateway } from './ab-test-form';
import type { CreateAbTestStepProps } from './AbTestDetailsStep';
import { type AbTestKind, withKind, withTraffic } from './create-ab-test-form';
import { OpenResourceButtons } from './OpenResourceButtons';
import { idOfArn } from './optimizations-format';
import { BundleRow, TargetRow, type TrafficProps } from './VariantRows';

const CONTROL_ROLE =
  'The control will serve as the baseline to the A/B test and its evaluator scores will be compared to the variant.';
const VARIANT_ROLE =
  'The variant is the A/B test candidate and its evaluator scores will be compared to the control to determine whether it should be deployed.';
const CHOOSE_TARGET = 'Select the target in the gateway to be used in this A/B test.';
const PROVIDED_PREFIX_PATTERN = /^\w+\./;

/** A page in a new tab, so that the values of the wizard stay. */
function PageLink({ href, children }: { href: string; children: string }) {
  return (
    <Link external variant="primary" fontSize="inherit" href={href}>
      {children}
    </Link>
  );
}

function TypeContainer({ form, errors, onChange }: CreateAbTestStepProps) {
  return (
    <Container header={<Header variant="h2">A/B test type</Header>}>
      <SpaceBetween size="l">
        <Tiles
          ariaLabel="A/B test type"
          columns={2}
          value={form.kind}
          onChange={({ detail }) => onChange(withKind(detail.value as AbTestKind, form.evaluation))}
          items={[
            {
              value: 'BUNDLE',
              label: 'Select from configuration bundles',
              description:
                'Specify configuration bundles, branches, and versions as the A/B test control and variant.',
            },
            {
              value: 'TARGET',
              label: 'Select from gateway targets',
              description: 'Specify gateway targets as the A/B test control and variant.',
            },
          ]}
        />
        {form.kind === 'TARGET' && (
          <SpaceBetween size="s">
            <Box variant="h3">Conditions</Box>
            <FormField
              label={<OptionalLabel>Target path</OptionalLabel>}
              description="Only requests to this path of the gateway take part. Leave it empty for every path."
              constraintText="Up to 500 characters."
              errorText={errors?.targetPath}
            >
              <Input
                value={form.targetPath}
                placeholder="Enter a path"
                onChange={({ detail }) => onChange({ targetPath: detail.value })}
              />
            </FormField>
          </SpaceBetween>
        )}
      </SpaceBetween>
    </Container>
  );
}

function GatewayField({ form, errors, onChange }: CreateAbTestStepProps) {
  const query = useGateways();
  return (
    <ResourceSelectField
      label="Gateway"
      description={
        <>
          Select a previously created gateway or create a new one by navigating to{' '}
          <PageLink href={agentCorePaths.gateways}>gateway</PageLink>.
        </>
      }
      resourceLabel="gateways"
      placeholder="Choose gateway"
      query={query}
      toOption={({ id, name }) => ({ value: id, label: name, description: id })}
      value={form.gatewayId}
      onChange={(gatewayId) => onChange(withGateway(form, gatewayId))}
      errorText={errors?.gatewayId}
      secondaryControl={
        <OpenResourceButtons
          resourceLabel="gateway"
          href={form.gatewayId ? toolsPaths.gateway(form.gatewayId) : null}
          createHref={toolsPaths.createGateway}
          onRefresh={() => void query.refetch()}
          isRefreshing={query.isFetching}
        />
      }
    />
  );
}

function VariantRow({
  variant,
  form,
  errors,
  onChange,
}: CreateAbTestStepProps & { variant: 'control' | 'treatment' }) {
  const isControl = variant === 'control';
  const name = isControl ? 'Control' : 'Variant';
  const role = isControl ? CONTROL_ROLE : VARIANT_ROLE;
  const trafficField = isControl ? 'controlPercentage' : 'treatmentPercentage';
  const candidate = form[variant];
  const traffic: TrafficProps = {
    traffic: form[trafficField],
    onTrafficChange: (text) => onChange(withTraffic(trafficField, text)),
    trafficError: errors?.[trafficField] ?? undefined,
  };

  if (candidate.type === 'BUNDLE') {
    return (
      <BundleRow
        {...traffic}
        label={`${name} configuration bundle`}
        description={
          <>
            Select an existing configuration bundle, branch, and version to be used in this A/B test
            or create a new one in{' '}
            <PageLink href={toolsPaths.gateways('configuration-bundles')}>
              configuration bundles
            </PageLink>
            . {role}
          </>
        }
        bundle={candidate}
        onChange={(bundle) => onChange({ [variant]: { type: 'BUNDLE', ...bundle } })}
        errorText={errors?.[variant]}
      />
    );
  }
  return (
    <TargetRow
      {...traffic}
      label={`${name} target`}
      description={`${role} ${CHOOSE_TARGET}`}
      gatewayId={form.gatewayId}
      targetName={candidate.targetName}
      onChange={(targetName) => onChange({ [variant]: { type: 'TARGET', targetName } })}
      errorText={errors?.[variant]}
    />
  );
}

/** Without the prefix of the ones that the service provides: "Correctness". */
function Evaluators({ configurationId }: { configurationId: string }) {
  const { data: configuration } = useEvaluationConfiguration(configurationId);
  const { data: evaluators } = useEvaluators();
  if (!configuration) return null;
  const names = configuration.evaluatorIds.map((id) =>
    isProvidedEvaluator(id)
      ? id.replace(PROVIDED_PREFIX_PATTERN, '')
      : (evaluators?.find((evaluator) => evaluator.id === id)?.name ?? id),
  );
  return (
    <KeyValuePairs
      items={[{ label: 'Evaluators', value: names.length > 0 ? names.join(', ') : EMPTY_VALUE }]}
    />
  );
}

type ArnField = Exclude<keyof EvaluationValues, 'isShared'>;

function EvaluationField({
  field,
  label,
  form,
  errors,
  onChange,
}: CreateAbTestStepProps & { field: ArnField; label: string }) {
  const query = useEvaluationConfigurations();
  const arn = form.evaluation[field];
  const select = (
    <ResourceSelectField
      label={label}
      description={
        <>
          Select a previously created evaluation configuration or create a new one by navigating to{' '}
          <PageLink href={agentCorePaths.evaluations}>evaluations</PageLink>.
        </>
      }
      resourceLabel="evaluation configurations"
      placeholder="Select an evaluation configuration"
      query={query}
      toOption={(configuration) => ({
        value: configuration.arn,
        label: configuration.name,
        description: configuration.description ?? undefined,
        disabled: !configuration.isEnabled,
        disabledReason: 'Evaluation configuration is disabled',
      })}
      value={arn}
      storedLabel={idOfArn(arn)}
      onChange={(newArn) => onChange({ evaluation: { ...form.evaluation, [field]: newArn } })}
      errorText={arn ? undefined : errors?.evaluation}
      secondaryControl={
        <OpenResourceButtons
          resourceLabel={label.toLowerCase()}
          href={arn ? evaluationPaths.configuration(idOfArn(arn)) : null}
          createHref={evaluationPaths.createConfiguration}
          onRefresh={() => void query.refetch()}
          isRefreshing={query.isFetching}
        />
      }
    />
  );
  return (
    <SpaceBetween size="s">
      {select}
      {arn !== '' && <Evaluators configurationId={idOfArn(arn)} />}
    </SpaceBetween>
  );
}

const GATEWAY_DESCRIPTION =
  'The selected gateway will route traffic to the control and variant configuration bundles for this A/B test through a rule.';
const TARGETS_DESCRIPTION =
  'The selected gateway will route traffic to the control and variant targets for this A/B test through a rule.';

export function ControlAndVariantStep(props: CreateAbTestStepProps) {
  if (props.form.kind === 'BUNDLE') {
    return (
      <SpaceBetween size="l">
        <TypeContainer {...props} />
        <Container
          header={
            <Header variant="h2" description={GATEWAY_DESCRIPTION}>
              Gateway
            </Header>
          }
        >
          <GatewayField {...props} />
        </Container>
        <Container
          header={
            <Header variant="h2" info={<InfoLink topic="Configuration bundles" />}>
              Configuration bundles
            </Header>
          }
        >
          <SpaceBetween size="l">
            <VariantRow {...props} variant="control" />
            <VariantRow {...props} variant="treatment" />
          </SpaceBetween>
        </Container>
        <Container header={<Header variant="h2">Evaluation configuration</Header>}>
          <EvaluationField {...props} field="sharedArn" label="Evaluation configuration" />
        </Container>
      </SpaceBetween>
    );
  }
  return (
    <SpaceBetween size="l">
      <TypeContainer {...props} />
      <Container
        header={
          <Header variant="h2" description={TARGETS_DESCRIPTION}>
            Gateway and targets
          </Header>
        }
      >
        <SpaceBetween size="l">
          <GatewayField {...props} />
          <VariantRow {...props} variant="control" />
          <VariantRow {...props} variant="treatment" />
        </SpaceBetween>
      </Container>
      <Container header={<Header variant="h2">Evaluation configurations</Header>}>
        <SpaceBetween size="l">
          <EvaluationField {...props} field="controlArn" label="Control evaluation configuration" />
          <EvaluationField
            {...props}
            field="treatmentArn"
            label="Variant evaluation configuration"
          />
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}
