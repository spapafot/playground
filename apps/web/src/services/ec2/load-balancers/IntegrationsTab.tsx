import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { CopyableValue } from '../../../components/CopyableValue';
import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { resourceHref } from '../../resource-pages';
import { formatValue } from '../ec2-format';
import { CloudFrontIntegration } from './CloudFrontIntegration';
import type { LoadBalancerSummary, WebAclSummary } from './load-balancer-types';
import { useLoadBalancerWebAcl } from './load-balancers-queries';
import { AssociateWebAclModal, DisassociateWebAclModal } from './WebAclModals';

const DETAIL_COLUMNS = 3;

type OpenDialog = { kind: 'associate' } | { kind: 'disassociate'; webAcl: WebAclSummary };

/** The services in front of an Application Load Balancer. */
export function IntegrationsTab({ loadBalancer }: { loadBalancer: LoadBalancerSummary }) {
  const query = useLoadBalancerWebAcl(loadBalancer.name);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const webAcl = query.data;
  const webAclHref = webAcl && resourceHref(webAcl.arn);
  const closeDialog = () => setDialog(null);

  return (
    <SpaceBetween size="l">
      <CloudFrontIntegration loadBalancer={loadBalancer} />
      <Container
        header={
          <Header
            variant="h2"
            description="Apply application layer security protections in front of targets."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                {webAcl && (
                  <Button onClick={() => setDialog({ kind: 'disassociate', webAcl })}>
                    Disassociate web ACL
                  </Button>
                )}
                <Button
                  disabled={query.data === undefined}
                  onClick={() => setDialog({ kind: 'associate' })}
                >
                  {webAcl ? 'Change web ACL' : 'Associate web ACL'}
                </Button>
              </SpaceBetween>
            }
          >
            AWS Web Application Firewall (WAF)
          </Header>
        }
      >
        {query.isPending && <LoadingState text="Loading the web ACL" />}
        {query.error && (
          <ResourceErrorAlert
            error={query.error}
            resourceLabel="the web ACL"
            onRetry={() => void query.refetch()}
          />
        )}
        {webAcl === null && (
          <EmptyState title="No web ACL" description="No web ACL protects this load balancer." />
        )}
        {webAcl && (
          <KeyValuePairs
            columns={DETAIL_COLUMNS}
            items={[
              {
                label: 'Web ACL',
                value: webAclHref ? (
                  <RouterLink href={webAclHref}>{webAcl.name}</RouterLink>
                ) : (
                  webAcl.name
                ),
              },
              { label: 'Description', value: formatValue(webAcl.description) },
              {
                label: 'Web ACL ARN',
                value: <CopyableValue value={webAcl.arn} label="web ACL ARN" />,
              },
            ]}
          />
        )}
      </Container>
      {dialog?.kind === 'associate' && (
        <AssociateWebAclModal
          loadBalancerName={loadBalancer.name}
          currentArn={webAcl?.arn ?? null}
          onDismiss={closeDialog}
        />
      )}
      {dialog?.kind === 'disassociate' && (
        <DisassociateWebAclModal
          loadBalancerName={loadBalancer.name}
          webAcl={dialog.webAcl}
          onDismiss={closeDialog}
        />
      )}
    </SpaceBetween>
  );
}
