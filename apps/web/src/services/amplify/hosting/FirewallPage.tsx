import { Alert, Button, Card, Heading, Text } from '@aws-amplify/ui-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { resourceHref } from '../../resource-pages';
import { amplifyPaths } from '../amplify-paths';
import {
  AmplifyDialog,
  CardField,
  ErrorState,
  ExternalLink,
  HEADING_FONT_SIZE,
  Icon,
  LoadingState,
  PageHeading,
  StatusLabel,
  useAmplifyToast,
  type StatusLabelStatus,
} from '../ui';
import { AMPLIFY_DOCS } from './amplify-docs';
import { AppPage, type AppPageContentProps } from './AppPage';
import {
  describeCountryProtection,
  describeIpProtection,
  FIREWALL_DESCRIPTION,
} from './firewall-model';
import {
  describeKeptIpSets,
  describeOtherRules,
  describeRemoval,
  hasProtections,
  withoutProtections,
} from './firewall-warnings';
import { FirewallWarnings } from './FirewallWarnings';
import { useFirewall, useRemoveFirewall } from './hosting-queries';
import type { Firewall } from './hosting-types';

const ENABLED = 'Enabled';
const NOT_ENABLED = 'Not enabled';
const NO_RULES = 'None';

const WAF_STATUSES: Readonly<Record<string, { status: StatusLabelStatus; label: string }>> = {
  ASSOCIATION_SUCCESS: { status: 'success', label: ENABLED },
  ASSOCIATING: { status: 'pending', label: 'Associating' },
  ASSOCIATION_FAILED: { status: 'error', label: 'Failed' },
  DISASSOCIATING: { status: 'pending', label: 'Removing' },
};

function wafStatus(firewall: Firewall): { status: StatusLabelStatus; label: string } {
  return WAF_STATUSES[firewall.wafStatus ?? ''] ?? { status: 'success', label: ENABLED };
}

function onOff(enabled: boolean): string {
  return enabled ? ENABLED : NOT_ENABLED;
}

/** Firewall (built without a capture): the app's protections, or "Add firewall". */
export function FirewallPage() {
  return <AppPage crumbs={[{ text: 'Security: Firewall' }]} content={FirewallContent} />;
}

function FirewallContent({ app }: AppPageContentProps) {
  const appId = app.appId;
  const firewall = useFirewall(appId);
  return (
    <div className="pg-amh-stack">
      <PageHeading
        title="Firewall"
        description={
          <>
            {FIREWALL_DESCRIPTION} <ExternalLink href={AMPLIFY_DOCS.waf}>Learn more</ExternalLink>
          </>
        }
      />
      {firewall.isPending && <LoadingState text="Loading firewall" />}
      {firewall.isError && (
        <ErrorState
          heading="Failed to load the firewall"
          error={firewall.error}
          onRetry={() => void firewall.refetch()}
        />
      )}
      {firewall.data && <FirewallCard appId={appId} firewall={firewall.data} />}
    </div>
  );
}

function FirewallCard({ appId, firewall }: { appId: string; firewall: Firewall }) {
  const navigate = useNavigate();
  const [isRemoving, setIsRemoving] = useState(false);
  const { webAcl, settings } = firewall;
  const status = webAcl ? wafStatus(firewall) : null;
  const webAclHref = webAcl && resourceHref(webAcl.arn);
  const showsProtections = hasProtections(firewall);
  const rules = showsProtections ? firewall.rules : withoutProtections(firewall.rules);
  const otherRules = describeOtherRules(rules);

  return (
    <Card variation="elevated" as="section" aria-label="Firewall protections">
      <div className="pg-amh-card-body">
        <div className="pg-amh-card-heading">
          <Heading level={2} fontSize={HEADING_FONT_SIZE[2]}>
            Firewall protections
          </Heading>
          <div className="pg-amh-actions">
            {webAcl ? (
              <>
                <Button onClick={() => setIsRemoving(true)}>Remove firewall</Button>
                <Button onClick={() => void navigate(amplifyPaths.addFirewall(appId))}>
                  <Icon name="pencil" size={16} />
                  Edit
                </Button>
              </>
            ) : (
              <Button
                variation="primary"
                onClick={() => void navigate(amplifyPaths.addFirewall(appId))}
              >
                Add firewall
              </Button>
            )}
          </div>
        </div>
        {status ? (
          <StatusLabel status={status.status}>{status.label}</StatusLabel>
        ) : (
          <Text>{NOT_ENABLED}</Text>
        )}
        {firewall.statusReason && <Text variation="error">{firewall.statusReason}</Text>}
        {webAcl && (
          <div className="pg-amh-fields">
            <CardField label="Web ACL">
              {webAclHref ? (
                <Link className="amplify-link" to={webAclHref}>
                  {webAcl.name}
                </Link>
              ) : (
                webAcl.name
              )}
              {!webAcl.managedByPlayground && ' (existing WAF configuration)'}
            </CardField>
            {showsProtections ? (
              <>
                <CardField label="Amplify-recommended Firewall protection">
                  {onOff(settings.amplifyRecommended)}
                </CardField>
                <CardField label="Restrict access to amplifyapp.com">
                  {onOff(settings.restrictDefaultDomain)}
                </CardField>
                <CardField label="IP address protection">
                  {describeIpProtection(settings)}
                </CardField>
                <CardField label="Country protection">
                  {describeCountryProtection(settings)}
                </CardField>
                {otherRules && (
                  <CardField label="Other rules of the web ACL">{otherRules}</CardField>
                )}
              </>
            ) : (
              <CardField label="Rules of the web ACL">{otherRules ?? NO_RULES}</CardField>
            )}
          </div>
        )}
        <FirewallWarnings rules={rules} />
      </div>
      <RemoveFirewallDialog
        appId={appId}
        description={describeRemoval(firewall)}
        open={isRemoving}
        onClose={() => setIsRemoving(false)}
      />
    </Card>
  );
}

interface RemoveFirewallDialogProps {
  appId: string;
  description: string;
  open: boolean;
  onClose: () => void;
}

function RemoveFirewallDialog({ appId, description, open, onClose }: RemoveFirewallDialogProps) {
  const toast = useAmplifyToast();
  const remove = useRemoveFirewall(appId);

  function close(): void {
    remove.reset();
    onClose();
  }

  return (
    <AmplifyDialog
      open={open}
      onClose={close}
      heading="Remove firewall?"
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
          <DoubleClickGuard>
            <Button
              variation="destructive"
              isLoading={remove.isPending}
              onClick={() =>
                remove.mutate(undefined, {
                  onSuccess: ({ keptIpSets }) => {
                    toast.show({
                      type: 'success',
                      message: `Successfully removed firewall.${describeKeptIpSets(keptIpSets)}`,
                    });
                    close();
                  },
                })
              }
            >
              Remove
            </Button>
          </DoubleClickGuard>
        </>
      }
    >
      <div className="pg-amh-stack pg-amh-stack--medium">
        <Text>{description}</Text>
        {remove.isError && (
          <Alert variation="error" heading="Failed to remove the firewall">
            {remove.error.message}
          </Alert>
        )}
      </div>
    </AmplifyDialog>
  );
}
