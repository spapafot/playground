import type { ReactNode } from 'react';

import { freshData } from '../../../api/fresh-data';
import { WafQueryState } from '../components/WafQueryState';
import { WEB_ACL_LABEL, WEB_ACL_LIST_TITLE } from '../waf-labels';
import { wafPaths } from '../waf-paths';
import { useWebAcl } from '../waf-queries';
import type { WafKey, WebAclDetail } from '../waf-types';

interface WebAclStateProps {
  webAclKey: WafKey;
  /** For a form: waits for a state that was read after the panel opened. */
  needsFreshState?: boolean;
  children: (webAcl: WebAclDetail) => ReactNode;
}

/** Loads the web ACL of a panel or page. */
export function WebAclState({ webAclKey, needsFreshState = false, children }: WebAclStateProps) {
  const query = useWebAcl(webAclKey);
  return (
    <WafQueryState
      query={query}
      data={needsFreshState ? freshData(query) : query.data}
      resourceLabel={WEB_ACL_LABEL}
      name={webAclKey.name}
      list={{ href: wafPaths.webAcls, text: WEB_ACL_LIST_TITLE }}
    >
      {children}
    </WafQueryState>
  );
}
