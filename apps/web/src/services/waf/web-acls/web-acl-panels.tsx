import type { PanelDefinition } from '../panels/use-panels';
import { ResourcesPanel } from '../resources/ResourcesPanel';
import { responseBodyPanel } from '../response-bodies/response-body-panels';
import { rulePanel } from '../rules/rule-panel';
import type { PanelAddress } from '../waf-paths';
import { DetailsPanel } from './DetailsPanel';
import { HomePanel } from './HomePanel';

/** The panel of a web ACL at an address. An unknown one shows the start panel. */
export function webAclPanel(address: PanelAddress): PanelDefinition {
  const { key, panel } = address;
  const holder = { kind: 'web-acls', key } as const;
  switch (panel) {
    case 'details':
      return { title: `Manage ${key.name} details`, content: <DetailsPanel webAclKey={key} /> };
    case 'resources':
      return { title: 'Manage resources', content: <ResourcesPanel webAclKey={key} /> };
    default:
      return (
        rulePanel(holder, address) ??
        responseBodyPanel(holder, address) ?? {
          title: key.name,
          content: <HomePanel webAclKey={key} />,
        }
      );
  }
}
