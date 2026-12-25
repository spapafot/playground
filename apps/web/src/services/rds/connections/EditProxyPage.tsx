import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { errorsOfChanges } from '../../../utils/edited-form';
import { rdsPaths } from '../rds-paths';
import { identifierError } from './connections-format';
import { useModifyProxy, useProxy, useTargetGroups } from './connections-queries';
import type {
  ModifyProxyInput,
  Proxy,
  ProxyAuthInput,
  ProxyTargetGroup,
} from './connections-types';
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

/** Only what changed, with the opened lists; null when nothing did. */
function proxyChanges(
  proxy: Proxy,
  targetGroup: ProxyTargetGroup | undefined,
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
  const auth: Partial<ProxyAuthInput> = {};
  if (!sameList(values.secretArns, initial.secretArns)) auth.secretArns = values.secretArns;
  if (values.clientPasswordAuthType !== initial.clientPasswordAuthType) {
    auth.clientPasswordAuthType = values.clientPasswordAuthType;
  }
  if (values.iamAuth !== initial.iamAuth) auth.iamAuth = values.iamAuth;
  if (Object.keys(auth).length > 0) changes.auth = auth;
  const pool = changedPool(values, targetGroup);
  if (pool) changes.connectionPool = pool;
  if (Object.keys(changes).length === 0) return null;
  const { secretArns, securityGroupIds } = initial;
  return { ...changes, loaded: { secretArns, securityGroupIds } };
}

const NO_PROXY_ERRORS = {
  name: null,
  idleTimeout: null,
  maxConnectionsPercent: null,
  maxIdleConnectionsPercent: null,
  connectionBorrowTimeout: null,
  role: null,
  secrets: null,
};

interface OpenedProxy {
  proxy: Proxy;
  targetGroup: ProxyTargetGroup | undefined;
}

interface ModifyProxyFormProps {
  openedWith: OpenedProxy;
}

function ModifyProxyForm({ openedWith }: ModifyProxyFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const modifyProxy = useModifyProxy();
  // The proxy is read again meanwhile, and a secret added elsewhere is not one to remove
  const [{ proxy, targetGroup }] = useState(openedWith);
  const [initial] = useState(() => editValues(proxy, targetGroup));
  const [values, setValues] = useState(initial);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  // A proxy made elsewhere can lack a secret or a role: only a changed setting is checked
  const errors = {
    ...NO_PROXY_ERRORS,
    ...errorsOfChanges(
      {
        name: identifierError(values.name, PROXY_NAME_MAX, 'proxy identifier'),
        idleTimeout: idleTimeoutError(values),
        ...poolErrors(values),
        role: values.role.mode === 'existing' && values.role.roleArn ? null : 'Choose an IAM role.',
        secrets: values.secretArns.length > 0 ? null : 'Choose at least one secret.',
      },
      values,
      initial,
      {
        idleTimeout: ['idleHours', 'idleMinutes'],
        maxIdleConnectionsPercent: ['maxIdleConnectionsPercent', 'maxConnectionsPercent'],
        secrets: ['secretArns'],
      },
    ),
  };
  const shownErrors = hasSubmitted ? errors : null;

  function change(changes: Partial<ProxyFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.values(errors).some((error) => error !== null)) return;
    const changes = proxyChanges(proxy, targetGroup, initial, values);
    if (!changes) {
      navigate(rdsPaths.proxy(proxy.name));
      return;
    }
    modifyProxy.mutate(
      { name: proxy.name, input: changes },
      {
        onSuccess: ({ name }) => {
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
  const freshProxy = freshData(proxy);
  const freshGroups = freshData(targetGroups);
  if (!freshProxy || !freshGroups) return <LoadingState text="Loading proxy" />;
  const defaultGroup = freshGroups.find((group) => group.isDefault) ?? freshGroups[0];
  return <ModifyProxyForm openedWith={{ proxy: freshProxy, targetGroup: defaultGroup }} />;
}
