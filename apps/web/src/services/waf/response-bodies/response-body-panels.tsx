import type { RuleHolderRef } from '../panels/rule-holder';
import type { PanelDefinition } from '../panels/use-panels';
import type { PanelAddress } from '../waf-paths';
import { ResponseBodiesPanel } from './ResponseBodiesPanel';
import { ResponseBodyPanel } from './ResponseBodyPanel';

/** The panels about own responses, which web ACLs and rule groups share. Null for all others. */
export function responseBodyPanel(
  holder: RuleHolderRef,
  { panel, item }: PanelAddress,
): PanelDefinition | null {
  const { name } = holder.key;
  switch (panel) {
    case 'response-bodies':
      return {
        title: `Custom response bodies for ${name}`,
        content: <ResponseBodiesPanel holder={holder} />,
      };
    case 'response-body':
      return {
        title: item ?? `Create custom response body for ${name}`,
        content: <ResponseBodyPanel holder={holder} bodyName={item} />,
      };
    default:
      return null;
  }
}
