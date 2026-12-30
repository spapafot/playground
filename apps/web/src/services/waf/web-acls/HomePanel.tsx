import Button from '@cloudscape-design/components/button';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';

import { CopyableValue } from '../../../components/CopyableValue';
import { downloadTextFile } from '../../../utils/download-text-file';
import { PanelBody } from '../panels/PanelBody';
import { PanelCards } from '../panels/PanelCards';
import { wafPaths } from '../waf-paths';
import type { WafKey, WebAclDetail } from '../waf-types';
import { WebAclState } from './WebAclState';

export function downloadWebAcl({ name, document }: WebAclDetail): void {
  downloadTextFile(`${name}.json`, JSON.stringify(document, null, 2), 'application/json');
}

/** The first panel of a web ACL, with the ways to all the others. */
export function HomePanel({ webAclKey }: { webAclKey: WafKey }) {
  return (
    <WebAclState webAclKey={webAclKey}>
      {(webAcl) => (
        <PanelBody>
          <Button
            iconName="download"
            ariaLabel="Download as JSON"
            onClick={() => downloadWebAcl(webAcl)}
          >
            JSON
          </Button>
          <KeyValuePairs
            columns={2}
            items={[
              { label: 'ARN', value: <CopyableValue label="ARN" value={webAcl.arn} /> },
              { label: 'Id', value: <CopyableValue label="Id" value={webAcl.id} /> },
            ]}
          />
          <PanelCards
            cards={[
              {
                title: 'Manage details',
                description: 'Configure protection pack properties and behaviors.',
                icon: 'edit',
                href: wafPaths.webAcl(webAclKey, 'details'),
              },
              {
                title: 'Manage rules',
                description: 'Set up and modify rules that control web traffic.',
                icon: 'security',
                href: wafPaths.webAcl(webAclKey, 'rules'),
              },
              {
                title: 'Manage custom response bodies',
                description:
                  'Create custom responses to web traffic that can be referenced in rules.',
                icon: 'script',
                href: wafPaths.webAcl(webAclKey, 'response-bodies'),
              },
              {
                title: 'Manage resources',
                description: 'Set up AWS resources to protect with this protection pack.',
                icon: 'share',
                href: wafPaths.webAcl(webAclKey, 'resources'),
              },
              {
                title: 'View dashboard, logs and sampled requests',
                description: 'Monitor protection pack performance and activity.',
                icon: 'grid-view',
                href: wafPaths.dashboard(webAclKey),
              },
              {
                title: 'Configure logging and sampled requests',
                description: 'Choose your logging destinations and settings.',
                icon: 'file',
                href: wafPaths.logging(webAclKey),
              },
            ]}
          />
        </PanelBody>
      )}
    </WebAclState>
  );
}
