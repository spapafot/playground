import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import { WebAclField } from '../../../components/WebAclField';
import { WEB_ACL_DESCRIPTION } from './web-acl-texts';

export interface FirewallDraft {
  isOn: boolean;
  webAclArn: string | null;
}

export const NO_FIREWALL: FirewallDraft = { isOn: false, webAclArn: null };

export function validateFirewall({ isOn, webAclArn }: FirewallDraft): string | undefined {
  return isOn && !webAclArn ? 'Choose a web ACL.' : undefined;
}

export interface CloudFrontDraft {
  isOn: boolean;
  /** An internal load balancer can't have it. */
  isAvailable: boolean;
}

/** "Optimize with service integrations"; Global Accelerator is left out. */
export function ServiceIntegrationsSection({
  cloudFront,
  onCloudFrontChange,
  firewall,
  onChange,
  errorText,
}: {
  cloudFront: CloudFrontDraft;
  onCloudFrontChange: (isOn: boolean) => void;
  firewall: FirewallDraft;
  onChange: (firewall: FirewallDraft) => void;
  errorText?: string;
}) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Optimize with service integrations" />}
          description="Optimize your load balancing architecture by integrating AWS services with this load balancer at launch. You can also add these and other services after your load balancer is created by reviewing the load balancer's Integrations tab."
        >
          Optimize with service integrations - <i>optional</i>
        </Header>
      }
    >
      <SpaceBetween size="m">
        <Checkbox
          checked={cloudFront.isOn && cloudFront.isAvailable}
          disabled={!cloudFront.isAvailable}
          description={
            cloudFront.isAvailable
              ? 'Apply application layer acceleration and security protections - in front of the load balancer. Automatically configures and creates a CloudFront distribution with the basic recommended AWS WAF security protections, and associates it to your load balancer.'
              : 'Only an internet-facing load balancer can have a CloudFront distribution here.'
          }
          onChange={({ detail }) => onCloudFrontChange(detail.checked)}
        >
          Amazon CloudFront + AWS Web Application Firewall (WAF)
        </Checkbox>
        <Checkbox
          checked={firewall.isOn}
          description="Apply application layer security protections - in front of targets. Associate one of your existing web ACLs with the load balancer."
          onChange={({ detail }) => onChange({ ...firewall, isOn: detail.checked })}
        >
          AWS Web Application Firewall (WAF)
        </Checkbox>
        {firewall.isOn && (
          <WebAclField
            value={firewall.webAclArn}
            description={WEB_ACL_DESCRIPTION}
            onChange={(webAclArn) => onChange({ ...firewall, webAclArn })}
            errorText={errorText}
          />
        )}
      </SpaceBetween>
    </Container>
  );
}
