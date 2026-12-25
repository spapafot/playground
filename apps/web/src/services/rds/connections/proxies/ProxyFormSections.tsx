import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Multiselect, { type MultiselectProps } from '@cloudscape-design/components/multiselect';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useQuery } from '@tanstack/react-query';

import type { ApiError } from '../../../../api/client';
import {
  listServiceRoleOptions,
  serviceRolesQueryKey,
  type ServiceRoleOption,
} from '../../../../components/service-role';
import { ServiceRoleField } from '../../../../components/ServiceRoleField';
import { lookupStatusProps } from '../../../ec2/components/network-select-status';
import { SecurityGroupMultiselect } from '../../../ec2/components/SecurityGroupMultiselect';
import type { SubnetSummary } from '../../../ec2/shared/ec2-shared-types';
import { formatEngine } from '../../rds-format';
import { PROXY_OPTIONS_SERVICE_ID } from '../connections-api';
import {
  CLIENT_AUTH_LABELS,
  CLIENT_AUTH_TYPES_BY_FAMILY,
  ENGINE_FAMILY_LABELS,
  IAM_AUTH_LABELS,
} from '../connections-format';
import { useProxySecrets } from '../connections-queries';
import type { ClientPasswordAuthType, IamAuthMode, ProxyEngineFamily } from '../connections-types';
import type { ProxyFormValues, ProxyTargetOption } from './proxy-form';

const RDS_SERVICE_PRINCIPAL = 'rds.amazonaws.com';

type Errors = Partial<Record<string, string | null>>;

interface SectionProps {
  values: ProxyFormValues;
  change: (changes: Partial<ProxyFormValues>) => void;
  errors: Errors | null;
}

interface ProxyConfigurationProps extends SectionProps {
  isEdit: boolean;
}

export function ProxyConfigurationSection({
  values,
  change,
  errors,
  isEdit,
}: ProxyConfigurationProps) {
  return (
    <Container header={<Header variant="h2">Proxy configuration</Header>}>
      <SpaceBetween size="l">
        {!isEdit && (
          <FormField
            label="Engine family"
            description="The type of database engine that the proxy can connect to."
          >
            <Select
              selectedOption={{
                value: values.engineFamily,
                label: ENGINE_FAMILY_LABELS[values.engineFamily],
              }}
              options={(['MYSQL', 'POSTGRESQL'] as const).map((family) => ({
                value: family,
                label: ENGINE_FAMILY_LABELS[family],
              }))}
              onChange={({ detail }) => {
                const family = (detail.selectedOption.value ?? 'POSTGRESQL') as ProxyEngineFamily;
                change({
                  engineFamily: family,
                  target: null,
                  subnetIds: null,
                  clientPasswordAuthType: CLIENT_AUTH_TYPES_BY_FAMILY[family][0],
                });
              }}
            />
          </FormField>
        )}
        <FormField
          label="Proxy identifier"
          description="Specify a name that is unique for all proxies owned by your AWS account in the current AWS Region."
          constraintText="The proxy identifier is not case sensitive. Constraints: 1 to 60 alphanumeric characters or hyphens. First character must be a letter. Can't end with a hyphen or contain two consecutive hyphens."
          errorText={errors?.name}
        >
          <Input value={values.name} onChange={({ detail }) => change({ name: detail.value })} />
        </FormField>
        <FormField
          label="Idle client connection timeout"
          description="The amount of time that a client connection can be inactive before the proxy disconnects it."
          constraintText="Between 1 minute and 8 hours."
          errorText={errors?.idleTimeout}
        >
          <SpaceBetween direction="horizontal" size="xs" alignItems="center">
            <Input
              type="number"
              ariaLabel="Idle client connection timeout hours"
              value={values.idleHours}
              onChange={({ detail }) => change({ idleHours: detail.value })}
            />
            <span>hours</span>
            <Input
              type="number"
              ariaLabel="Idle client connection timeout minutes"
              value={values.idleMinutes}
              onChange={({ detail }) => change({ idleMinutes: detail.value })}
            />
            <span>minutes</span>
          </SpaceBetween>
        </FormField>
      </SpaceBetween>
    </Container>
  );
}

interface TargetGroupProps extends SectionProps {
  /** Left out on Modify: the registered target does not change there. */
  targets?: { options: readonly ProxyTargetOption[]; isLoading: boolean };
}

export function TargetGroupSection({ values, change, errors, targets }: TargetGroupProps) {
  return (
    <Container header={<Header variant="h2">Target group configuration</Header>}>
      <SpaceBetween size="l">
        {targets && (
          <FormField
            label="Database"
            description="Choose a database that the proxy can connect to."
            errorText={errors?.target}
          >
            <Select
              selectedOption={
                values.target ? { value: values.target.id, label: values.target.id } : null
              }
              placeholder="Choose a database"
              statusType={targets.isLoading ? 'loading' : 'finished'}
              loadingText="Loading databases"
              empty={`No ${ENGINE_FAMILY_LABELS[values.engineFamily]} databases`}
              filteringType="auto"
              options={targets.options.map((option) => ({
                value: option.id,
                label: option.id,
                description: formatEngine(option.engine),
                tags: [option.kind === 'cluster' ? 'Aurora cluster' : 'DB instance'],
              }))}
              onChange={({ detail }) =>
                change({
                  target:
                    targets.options.find((option) => option.id === detail.selectedOption.value) ??
                    null,
                  subnetIds: null,
                  securityGroupIds: [],
                })
              }
            />
          </FormField>
        )}
        <FormField
          label="Connection pool maximum connections"
          description="The maximum allowed connections, as a percentage of the maximum connection limit of your database."
          constraintText="Must be from 1 to 100."
          errorText={errors?.maxConnectionsPercent}
        >
          <Input
            type="number"
            value={values.maxConnectionsPercent}
            onChange={({ detail }) => change({ maxConnectionsPercent: detail.value })}
          />
        </FormField>
        <ExpandableSection headerText="Additional target group configuration">
          <SpaceBetween size="l">
            <FormField
              label="Connection borrow timeout"
              description="How long the proxy waits for a database connection to become available, in seconds."
              constraintText="Must be from 0 to 300 seconds."
              errorText={errors?.connectionBorrowTimeout}
            >
              <Input
                type="number"
                value={values.connectionBorrowTimeout}
                onChange={({ detail }) => change({ connectionBorrowTimeout: detail.value })}
              />
            </FormField>
            <FormField
              label={
                <>
                  Initialization query - <i>optional</i>
                </>
              }
              description="SQL statements the proxy runs when it opens each new database connection."
            >
              <Input
                value={values.initQuery}
                onChange={({ detail }) => change({ initQuery: detail.value })}
              />
            </FormField>
            <FormField
              label="Maximum idle connections"
              description="The maximum idle connections, as a percentage of the maximum connection limit of your database."
              constraintText="Must be from 0 to the connection pool maximum connections."
              errorText={errors?.maxIdleConnectionsPercent}
            >
              <Input
                type="number"
                value={values.maxIdleConnectionsPercent}
                onChange={({ detail }) => change({ maxIdleConnectionsPercent: detail.value })}
              />
            </FormField>
          </SpaceBetween>
        </ExpandableSection>
      </SpaceBetween>
    </Container>
  );
}

/** Modify proxy: an existing role only (ModifyDBProxy takes a role ARN). */
function ExistingRoleSelect({
  roleArn,
  onChange,
}: {
  roleArn: string | null;
  onChange: (roleArn: string) => void;
}) {
  const roles = useQuery<ServiceRoleOption[], ApiError>({
    queryKey: serviceRolesQueryKey(PROXY_OPTIONS_SERVICE_ID),
    queryFn: () => listServiceRoleOptions(PROXY_OPTIONS_SERVICE_ID),
  });
  const options = (roles.data ?? []).map((role) => ({
    value: role.arn,
    label: role.name,
    description: role.servicePrincipals.join(', ') || undefined,
  }));
  const selected = options.find((option) => option.value === roleArn);
  return (
    <Select
      ariaLabel="IAM role"
      selectedOption={selected ?? (roleArn ? { value: roleArn, label: roleArn } : null)}
      options={options}
      placeholder="Choose an IAM role"
      filteringType="auto"
      {...lookupStatusProps(roles, 'Loading roles')}
      onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
    />
  );
}

interface AuthenticationProps extends SectionProps {
  isEdit: boolean;
  managedSecretArn: string | null;
  /** The name the "new role" option starts with (Create proxy only). */
  defaultRoleName?: string;
}

export function AuthenticationSection({
  values,
  change,
  errors,
  isEdit,
  managedSecretArn,
  defaultRoleName = '',
}: AuthenticationProps) {
  const secrets = useProxySecrets();
  const secretOptions: MultiselectProps.Option[] = (secrets.data ?? []).map((secret) => ({
    value: secret.arn,
    label: secret.name,
    description: secret.arn,
    tags: secret.arn === managedSecretArn ? ['Managed by RDS'] : undefined,
  }));
  const clientAuthTypes = CLIENT_AUTH_TYPES_BY_FAMILY[values.engineFamily];

  return (
    <Container header={<Header variant="h2">Authentication</Header>}>
      <SpaceBetween size="l">
        <FormField
          label="IAM role"
          description="Choose an IAM role that has permission to access the Secrets Manager secrets."
          errorText={errors?.role}
        >
          {isEdit ? (
            <ExistingRoleSelect
              roleArn={values.role.mode === 'existing' ? values.role.roleArn : null}
              onChange={(roleArn) => change({ role: { mode: 'existing', roleArn } })}
            />
          ) : (
            <ServiceRoleField
              serviceId={PROXY_OPTIONS_SERVICE_ID}
              servicePrincipal={RDS_SERVICE_PRINCIPAL}
              defaultRoleName={defaultRoleName}
              value={values.role}
              onChange={(role) => change({ role })}
            />
          )}
        </FormField>
        <FormField
          label="Secrets Manager secrets"
          description="Choose at least one Secrets Manager secret that contains the database credentials."
          constraintText={
            isEdit
              ? 'The IAM role must be allowed to read every chosen secret, or the targets become unavailable.'
              : undefined
          }
          errorText={errors?.secrets}
        >
          <Multiselect
            placeholder="Choose secrets"
            filteringType="auto"
            empty="No secrets"
            options={secretOptions}
            // A secret that is gone stays visible: hidden, it would get lost with the next choice
            selectedOptions={values.secretArns.map(
              (arn) => secretOptions.find((option) => option.value === arn) ?? { value: arn },
            )}
            onChange={({ detail }) =>
              change({
                secretArns: detail.selectedOptions.map((option) => option.value ?? ''),
              })
            }
            {...lookupStatusProps(secrets, 'Loading secrets')}
          />
        </FormField>
        <FormField
          label="Client authentication type"
          description="The authentication type the proxy uses for connections from clients."
        >
          <Select
            selectedOption={{
              value: values.clientPasswordAuthType,
              label: CLIENT_AUTH_LABELS[values.clientPasswordAuthType],
            }}
            options={clientAuthTypes.map((type) => ({
              value: type,
              label: CLIENT_AUTH_LABELS[type],
            }))}
            onChange={({ detail }) =>
              change({
                clientPasswordAuthType: (detail.selectedOption.value ??
                  clientAuthTypes[0]) as ClientPasswordAuthType,
              })
            }
          />
        </FormField>
        <FormField
          label="IAM authentication"
          description="Choose whether to require or disallow IAM authentication for connections to the proxy."
        >
          <RadioGroup
            value={values.iamAuth}
            onChange={({ detail }) => change({ iamAuth: detail.value as IamAuthMode })}
            items={(['DISABLED', 'REQUIRED'] as const).map((mode) => ({
              value: mode,
              label: IAM_AUTH_LABELS[mode],
            }))}
          />
        </FormField>
      </SpaceBetween>
    </Container>
  );
}

interface ConnectivityProps extends SectionProps {
  vpcId: string | null;
  /** Left out on Modify: ModifyDBProxy cannot change the subnets. */
  subnets?: { all: readonly SubnetSummary[]; selectedIds: readonly string[]; isLoading: boolean };
}

export function ConnectivitySection({ values, change, errors, vpcId, subnets }: ConnectivityProps) {
  const subnetOptions: MultiselectProps.Option[] = (subnets?.all ?? []).map((subnet) => ({
    value: subnet.subnetId,
    label: subnet.subnetId,
    description: [subnet.name, subnet.availabilityZone].filter(Boolean).join(' - ') || undefined,
    labelTag: subnet.cidrBlock ?? undefined,
  }));
  return (
    <Container header={<Header variant="h2">Connectivity</Header>}>
      <SpaceBetween size="l">
        <FormField>
          <Checkbox
            checked={values.requireTls}
            onChange={({ detail }) => change({ requireTls: detail.checked })}
            description="Requires TLS connections to the proxy."
          >
            Require Transport Layer Security
          </Checkbox>
        </FormField>
        {subnets && (
          <FormField
            label="Subnets"
            description="Choose the subnets in the database's VPC that the proxy can use."
            errorText={errors?.subnets}
          >
            <Multiselect
              placeholder="Choose subnets"
              empty="No subnets"
              statusType={subnets.isLoading ? 'loading' : 'finished'}
              loadingText="Loading subnets"
              options={subnetOptions}
              selectedOptions={subnetOptions.filter((option) =>
                subnets.selectedIds.includes(option.value ?? ''),
              )}
              onChange={({ detail }) =>
                change({ subnetIds: detail.selectedOptions.map((option) => option.value ?? '') })
              }
            />
          </FormField>
        )}
        <ExpandableSection headerText="Additional connectivity configuration">
          <FormField
            label="VPC security group"
            description="Choose the security groups that allow connections to the proxy."
          >
            <SecurityGroupMultiselect
              ariaLabel="VPC security group"
              vpcId={vpcId ?? undefined}
              selectedGroupIds={values.securityGroupIds}
              onChange={(securityGroupIds) => change({ securityGroupIds })}
            />
          </FormField>
        </ExpandableSection>
      </SpaceBetween>
    </Container>
  );
}

export function AdvancedSection({ values, change }: Omit<SectionProps, 'errors'>) {
  return (
    <Container header={<Header variant="h2">Advanced configuration</Header>}>
      <Checkbox
        checked={values.debugLogging}
        onChange={({ detail }) => change({ debugLogging: detail.checked })}
        description="Enhanced logging records the proxy's activity to help you debug connection issues."
      >
        Activate enhanced logging
      </Checkbox>
    </Container>
  );
}
