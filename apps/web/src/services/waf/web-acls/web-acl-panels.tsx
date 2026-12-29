import { ResourcesPanel } from '../resources/ResourcesPanel';
import { ResponseBodiesPanel } from '../response-bodies/ResponseBodiesPanel';
import { ResponseBodyPanel } from '../response-bodies/ResponseBodyPanel';
import type { PanelDefinition } from '../panels/use-panels';
import { rulePanel } from '../rules/rule-panel';
import type { PanelAddress } from '../waf-paths';
import { DetailsPanel } from './DetailsPanel';
import { HomePanel } from './HomePanel';

/** The panel of a web ACL at an address. An unknown one shows the start panel. */
export function webAclPanel(address: PanelAddress): PanelDefinition {
  const { key, panel, item } = address;
  const holder = { kind: 'web-acls', key } as const;
  switch (panel) {
    case 'details':
      return { title: `Manage ${key.name} details`, content: <DetailsPanel webAclKey={key} /> };
    case 'resources':
      return { title: 'Manage resources', content: <ResourcesPanel webAclKey={key} /> };
    case 'response-bodies':
      return {
        title: `Custom response bodies for ${key.name}`,
        content: <ResponseBodiesPanel holder={holder} />,
      };
    case 'response-body':
      return {
        title: item ?? `Create custom response body for ${key.name}`,
        content: <ResponseBodyPanel holder={holder} bodyName={item} />,
      };
    default:
      return (
        rulePanel(holder, address) ?? {
          title: key.name,
          content: <HomePanel webAclKey={key} />,
        }
      );
  }
}
