import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { useEditForm } from '../../../api/use-edit-form';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { errorsOfChanges } from '../../../utils/edited-form';
import { rdsPaths } from '../rds-paths';
import { identifierError } from './connections-format';
import { connectionsKeys, useModifyProxy, useProxyToModify } from './connections-queries';
import {
  type OpenedProxy,
  openedValues,
  proxyChanges,
  reapplyProxy,
  replacedSettings,
} from './proxies/proxy-changes';
import { idleTimeoutError, poolErrors, PROXY_NAME_MAX } from './proxies/proxy-form';
import {
  AdvancedSection,
  AuthenticationSection,
  ConnectivitySection,
  ProxyConfigurationSection,
  TargetGroupSection,
} from './proxies/ProxyFormSections';

const NO_PROXY_ERRORS = {
  name: null,
  idleTimeout: null,
  maxConnectionsPercent: null,
  maxIdleConnectionsPercent: null,
  connectionBorrowTimeout: null,
  role: null,
  secrets: null,
};

interface ModifyProxyFormProps {
  openedWith: OpenedProxy;
}

function ModifyProxyForm({ openedWith }: ModifyProxyFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const modifyProxy = useModifyProxy();
  const { state, opened, values, change, hasChanged, reloadAfter } = useEditForm(
    connectionsKeys.proxyToModify(openedWith.proxy.name),
    openedWith,
    openedValues,
    { reapply: reapplyProxy },
  );
  const { proxy } = state;
  const changes = proxyChanges(state, opened, values);
  const replaced = replacedSettings(state, changes);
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
      opened,
      {
        idleTimeout: ['idleHours', 'idleMinutes'],
        maxIdleConnectionsPercent: ['maxIdleConnectionsPercent', 'maxConnectionsPercent'],
        secrets: ['secretArns'],
      },
    ),
  };
  const shownErrors = hasSubmitted ? errors : null;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.values(errors).some((error) => error !== null)) return;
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
        onError: (error) => {
          if (!reloadAfter(error)) reportError(error, `Failed to modify proxy ${proxy.name}`);
        },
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
          {hasChanged && (
            <ChangedElsewhereAlert setting="The connection pool">
              The settings that you left alone now show the new values.
              {replaced.length > 0 && ` Saving again replaces these: ${replaced.join('; ')}.`}
            </ChangedElsewhereAlert>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Modify proxy (built without a capture). */
export function EditProxyPage() {
  const { name = '' } = useParams();
  const query = useProxyToModify(name);
  const openedWith = freshData(query);

  if (isNotFound(query.error)) {
    return (
      <NotFoundState
        title="Proxy not found"
        message={`The proxy ${name} doesn't exist or was deleted.`}
        backHref={rdsPaths.proxies}
        backText="Go to proxies"
      />
    );
  }
  if (query.error && !openedWith) {
    return (
      <ResourceErrorAlert
        error={query.error}
        resourceLabel="proxy"
        onRetry={() => void query.refetch()}
      />
    );
  }
  if (!openedWith) return <LoadingState text="Loading proxy" />;
  return <ModifyProxyForm openedWith={openedWith} />;
}
