import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { type ReactNode, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { apigatewayPaths } from '../apigateway-paths';
import { useDeleteCors } from '../apigateway-queries';
import type { HttpApiDetail } from '../apigateway-types';
import { HttpApiLayout } from './HttpApiLayout';

const CORS_DOCUMENTATION_URL =
  'https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-cors.html';

function CorsSetting({ label, children }: { label: string; children: ReactNode }) {
  return (
    // The console spaces these settings like form fields, wider than key-value pairs
    <Box margin={{ top: 'l' }}>
      <SpaceBetween size="s">
        <Box variant="awsui-key-label">{label}</Box>
        <div>{children}</div>
      </SpaceBetween>
    </Box>
  );
}

function ValueList({ values, emptyText }: { values: string[]; emptyText: string }) {
  if (values.length === 0) return <>{emptyText}</>;
  return (
    <SpaceBetween size="xxs">
      {values.map((value) => (
        <div key={value}>{value}</div>
      ))}
    </SpaceBetween>
  );
}

function ClearCorsModal({ api, onDismiss }: { api: HttpApiDetail; onDismiss: () => void }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteCors = useDeleteCors(api.id);

  function clear(): void {
    deleteCors.mutate(undefined, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Successfully cleared the CORS configuration of ${api.name}.`,
        });
        onDismiss();
      },
      onError: (error) => reportError(error, `Failed to clear the CORS configuration`),
    });
  }

  return (
    <Modal
      visible
      header="Clear CORS configuration"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={deleteCors.isPending} onClick={clear}>
              Clear
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      Are you sure you want to clear the CORS configuration of <b>{api.name}</b>? API Gateway then
      adds no CORS headers to the answers of this API.
    </Modal>
  );
}

function CorsConfiguration({ api }: { api: HttpApiDetail | undefined }) {
  const navigate = useNavigate();
  const [isClearOpen, setIsClearOpen] = useState(false);
  const cors = api?.cors ?? null;
  const allowsCredentials = cors?.allowCredentials ?? false;

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Configure CORS" />}
          description={
            <>
              CORS allows resources from different domains to be loaded by browsers. If you
              configure CORS for an API, API Gateway ignores CORS headers returned from your backend
              integration. See our{' '}
              <Link href={CORS_DOCUMENTATION_URL} target="_blank">
                CORS documentation
              </Link>{' '}
              for more details.
            </>
          }
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                disabled={!api}
                onClick={() => api && navigate(apigatewayPaths.httpConfigureCors(api.id))}
              >
                Configure
              </Button>
              <Button disabled={!cors} onClick={() => setIsClearOpen(true)}>
                Clear
              </Button>
            </SpaceBetween>
          }
        >
          Configure CORS
        </Header>
      }
    >
      <ColumnLayout columns={2}>
        <CorsSetting label="Access-Control-Allow-Origin">
          <ValueList values={cors?.allowOrigins ?? []} emptyText="No Origins are allowed" />
        </CorsSetting>
        <CorsSetting label="Access-Control-Allow-Headers">
          <ValueList values={cors?.allowHeaders ?? []} emptyText="No headers are allowed" />
        </CorsSetting>
        <CorsSetting label="Access-Control-Allow-Methods">
          <ValueList values={cors?.allowMethods ?? []} emptyText="No Methods are allowed" />
        </CorsSetting>
        <CorsSetting label="Access-Control-Expose-Headers">
          <ValueList values={cors?.exposeHeaders ?? []} emptyText="No Expose Headers are allowed" />
        </CorsSetting>
        <CorsSetting label="Access-Control-Max-Age">{cors?.maxAge ?? 0} Seconds</CorsSetting>
        <CorsSetting label="Access-Control-Allow-Credentials">
          <Toggle checked={allowsCredentials} disabled ariaLabel="Access-Control-Allow-Credentials">
            {allowsCredentials ? 'YES' : 'NO'}
          </Toggle>
        </CorsSetting>
      </ColumnLayout>
      {isClearOpen && api && <ClearCorsModal api={api} onDismiss={() => setIsClearOpen(false)} />}
    </Container>
  );
}

/** Captured with no CORS configuration; the values and the Clear dialog are by convention. */
export function HttpCorsPage() {
  const apiId = useParams().apiId ?? '';
  return (
    <HttpApiLayout apiId={apiId} title="Cross-Origin Resource Sharing">
      {(api) => <CorsConfiguration api={api} />}
    </HttpApiLayout>
  );
}
