import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { RouterLink } from '../../../components/RouterLink';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { validateTags } from '../../../utils/tags';
import { useSubnets, useVpcs } from '../../ec2/shared/network-queries';
import { rdsPaths } from '../rds-paths';
import { useDbClusters, useDbInstances } from '../rds-queries';
import { useCreateProxy } from './connections-queries';
import type { ConnectionPoolInput } from './connections-types';
import {
  createErrors,
  DEFAULT_BORROW_TIMEOUT_SECONDS,
  DEFAULT_MAX_CONNECTIONS_PERCENT,
  DEFAULT_MAX_IDLE_CONNECTIONS_PERCENT,
  idleSeconds,
  initialCreateValues,
  type ProxyFormValues,
  targetOptions,
} from './proxies/proxy-form';
import {
  AdvancedSection,
  AuthenticationSection,
  ConnectivitySection,
  ProxyConfigurationSection,
  TargetGroupSection,
} from './proxies/ProxyFormSections';

/** Only the pool settings that differ from a new target group's defaults. */
function poolInput(values: ProxyFormValues): ConnectionPoolInput {
  const pool: ConnectionPoolInput = {};
  const maxConnections = Number(values.maxConnectionsPercent);
  const maxIdle = Number(values.maxIdleConnectionsPercent);
  if (maxConnections !== DEFAULT_MAX_CONNECTIONS_PERCENT)
    pool.maxConnectionsPercent = maxConnections;
  // The emulator checks idle against the maximum it is sent, so a lower maximum carries both
  if (
    maxIdle !== DEFAULT_MAX_IDLE_CONNECTIONS_PERCENT ||
    pool.maxConnectionsPercent !== undefined
  ) {
    pool.maxIdleConnectionsPercent = maxIdle;
  }
  const borrowTimeout = Number(values.connectionBorrowTimeout);
  if (borrowTimeout !== DEFAULT_BORROW_TIMEOUT_SECONDS)
    pool.connectionBorrowTimeout = borrowTimeout;
  if (values.initQuery.trim()) pool.initQuery = values.initQuery.trim();
  return pool;
}

/** Create proxy (built without a capture, from the current console). */
export function CreateProxyPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createProxy = useCreateProxy();
  // The console names the role it creates rds-proxy-role-<timestamp>
  const [defaultRoleName] = useState(() => `rds-proxy-role-${Date.now()}`);
  const [values, setValues] = useState<ProxyFormValues>(() => initialCreateValues(defaultRoleName));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const instances = useDbInstances();
  const clusters = useDbClusters();
  const vpcs = useVpcs();
  const defaultVpcId = vpcs.data?.find((vpc) => vpc.isDefault)?.vpcId ?? null;
  const options = targetOptions(
    values.engineFamily,
    instances.data ?? [],
    clusters.data ?? [],
    defaultVpcId,
  );
  const vpcId = values.target?.vpcId ?? null;
  const subnets = useSubnets(vpcId ?? undefined);
  const vpcSubnets = (subnets.data ?? []).filter(
    (subnet) => vpcId === null || subnet.vpcId === vpcId,
  );
  const subnetIds = values.subnetIds ?? vpcSubnets.map((subnet) => subnet.subnetId);
  const errors = createErrors(values, subnetIds);
  const shownErrors = hasSubmitted ? errors : null;

  function change(changes: Partial<ProxyFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    const target = values.target;
    if (!target || Object.values(errors).some((error) => error !== null)) return;
    createProxy.mutate(
      {
        name: values.name,
        engineFamily: values.engineFamily,
        idleClientTimeout: idleSeconds(values),
        requireTls: values.requireTls,
        debugLogging: values.debugLogging,
        role:
          values.role.mode === 'new'
            ? { mode: 'new', roleName: values.role.roleName }
            : { mode: 'existing', roleArn: values.role.roleArn ?? '' },
        secretArns: values.secretArns,
        clientPasswordAuthType: values.clientPasswordAuthType,
        iamAuth: values.iamAuth,
        subnetIds,
        securityGroupIds: values.securityGroupIds,
        target: { kind: target.kind, id: target.id },
        connectionPool: poolInput(values),
        tags: values.tags.map((tag) => ({ key: tag.key.trim(), value: tag.value })),
      },
      {
        onSuccess: (proxy) => {
          notify({
            type: 'success',
            content: (
              <>
                Successfully created proxy {proxy.name}.{' '}
                <RouterLink href={rdsPaths.proxy(proxy.name)}>View proxy</RouterLink>
              </>
            ),
          });
          navigate(rdsPaths.proxies);
        },
        onError: (error) => reportError(error, 'Failed to create proxy'),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Create proxy</Header>}
        actions={
          <FormActions
            submitLabel="Create proxy"
            isSubmitting={createProxy.isPending}
            onCancel={() => navigate(rdsPaths.proxies)}
          />
        }
      >
        <SpaceBetween size="l">
          <ProxyConfigurationSection
            values={values}
            change={change}
            errors={shownErrors}
            isEdit={false}
          />
          <TargetGroupSection
            values={values}
            change={change}
            errors={shownErrors}
            targets={{ options, isLoading: instances.isPending || clusters.isPending }}
          />
          <AuthenticationSection
            values={values}
            change={change}
            errors={shownErrors}
            isEdit={false}
            managedSecretArn={values.target?.managedSecretArn ?? null}
            defaultRoleName={defaultRoleName}
          />
          <ConnectivitySection
            values={values}
            change={change}
            errors={shownErrors}
            vpcId={vpcId}
            subnets={{ all: vpcSubnets, selectedIds: subnetIds, isLoading: subnets.isPending }}
          />
          <AdvancedSection values={values} change={change} />
          <Container header={<Header variant="h2">Tags</Header>}>
            <TagsEditor
              tags={values.tags}
              onChange={(tags) => change({ tags })}
              keyErrors={hasSubmitted ? validateTags(values.tags) : {}}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
