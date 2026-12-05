import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { rdsPaths } from '../rds-paths';
import { identifierError } from './connections-format';
import { useModifyProxy, useProxy, useTargetGroups } from './connections-queries';
import type { ModifyProxyInput, Proxy, ProxyTargetGroup } from './connections-types';
import {
  changedPool,
  editValues,
  idleSeconds,
  idleTimeoutError,
  poolErrors,
  PROXY_NAME_MAX,
  type ProxyFormValues,
} from './proxies/proxy-form';
import {
  AdvancedSection,
  AuthenticationSection,
  ConnectivitySection,
  ProxyConfigurationSection,
  TargetGroupSection,
} from './proxies/ProxyFormSections';

function sameList(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((item) => right.includes(item));
}

/** ModifyDBProxy takes only what changed; null when nothing did. */
function proxyChanges(
  proxy: Proxy,
  initial: ProxyFormValues,
  values: ProxyFormValues,
): ModifyProxyInput | null {
  const changes: ModifyProxyInput = {};
  if (values.name !== proxy.name) changes.newName = values.name;
  if (idleSeconds(values) !== idleSeconds(initial)) changes.idleClientTimeout = idleSeconds(values);
  if (values.requireTls !== proxy.requireTls) changes.requireTls = values.requireTls;
  if (values.debugLogging !== proxy.debugLogging) changes.debugLogging = values.debugLogging;
  const roleArn = values.role.mode === 'existing' ? values.role.roleArn : null;
  if (roleArn && roleArn !== proxy.roleArn) changes.roleArn = roleArn;
  if (!sameList(values.securityGroupIds, proxy.securityGroupIds)) {
    changes.securityGroupIds = values.securityGroupIds;
  }
  const authChanged =
    !sameList(values.secretArns, initial.secretArns) ||
    values.clientPasswordAuthType !== initial.clientPasswordAuthType ||
    values.iamAuth !== initial.iamAuth;
  if (authChanged) {
    changes.auth = {
      secretArns: values.secretArns,
      clientPasswordAuthType: values.clientPasswordAuthType,
      iamAuth: values.iamAuth,
    };
  }
  return Object.keys(changes).length > 0 ? changes : null;
}

interface ModifyProxyFormProps {
  proxy: Proxy;
  targetGroup: ProxyTargetGroup | undefined;
}

function ModifyProxyForm({ proxy, targetGroup }: ModifyProxyFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const modifyProxy = useModifyProxy();
  const [initial] = useState(() => editValues(proxy, targetGroup));
  const [values, setValues] = useState(initial);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = {
    name: identifierError(values.name, PROXY_NAME_MAX, 'proxy identifier'),
    idleTimeout: idleTimeoutError(values),
    ...poolErrors(values),
    role: values.role.mode === 'existing' && values.role.roleArn ? null : 'Choose an IAM role.',
    secrets: values.secretArns.length > 0 ? null : 'Choose at least one secret.',
  };
  const shownErrors = hasSubmitted ? errors : null;

  function change(changes: Partial<ProxyFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.values(errors).some((error) => error !== null)) return;
    const changes = proxyChanges(proxy, initial, values);
    const pool = changedPool(values, targetGroup);
    if (!changes && !pool) {
      navigate(rdsPaths.proxy(proxy.name));
      return;
    }
    modifyProxy.mutate(
      { name: proxy.name, proxy: changes, pool, targetGroupName: targetGroup?.name ?? 'default' },
      {
        onSuccess: (modified) => {
          const name = modified?.name ?? proxy.name;
          notify({ type: 'success', content: `Successfully modified proxy ${name}.` });
          navigate(rdsPaths.proxy(name));
        },
        onError: (error) => reportError(error, `Failed to modify proxy ${proxy.name}`),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Modify proxy: {proxy.name}</Header>}
        actions={
          <FormActions
            submitLabel="Modify proxy"
            isSubmitting={modifyProxy.isPending}
            onCancel={() => navigate(rdsPaths.proxy(proxy.name))}
          />
        }
      >
        <SpaceBetween size="l">
          <ProxyConfigurationSection values={values} change={change} errors={shownErrors} isEdit />
          <TargetGroupSection values={values} change={change} errors={shownErrors} />
          <AuthenticationSection
            values={values}
            change={change}
            errors={shownErrors}
            isEdit
            managedSecretArn={null}
          />
          <ConnectivitySection
            values={values}
            change={change}
            errors={shownErrors}
            vpcId={proxy.vpcId}
          />
          <AdvancedSection values={values} change={change} />
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Modify proxy (built without a capture). */
export function EditProxyPage() {
  const { name = '' } = useParams();
  const proxy = useProxy(name);
  const targetGroups = useTargetGroups(name);

  if (proxy.isPending || targetGroups.isPending) return <LoadingState text="Loading proxy" />;
  if (isNotFound(proxy.error)) {
    return (
      <NotFoundState
        title="Proxy not found"
        message={`The proxy ${name} doesn't exist or was deleted.`}
        backHref={rdsPaths.proxies}
        backText="Go to proxies"
      />
    );
  }
  const error = proxy.error ?? targetGroups.error;
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="proxy"
        onRetry={() => {
          void proxy.refetch();
          void targetGroups.refetch();
        }}
      />
    );
  }
  if (!proxy.data) return null;
  const defaultGroup =
    targetGroups.data?.find((group) => group.isDefault) ?? targetGroups.data?.[0];
  return <ModifyProxyForm proxy={proxy.data} targetGroup={defaultGroup} />;
}
