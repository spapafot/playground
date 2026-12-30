import type { ReactNode } from 'react';

import { freshData } from '../../../api/fresh-data';
import { WafQueryState } from '../components/WafQueryState';
import type { WafKey } from '../waf-types';
import type { SetKind, StoredSet } from './set-kinds';
import { useSet } from './set-queries';

interface SetStateProps {
  kind: SetKind;
  setKey: WafKey;
  /** For a form: waits for a state that was read after the page opened. */
  needsFreshState?: boolean;
  children: (set: StoredSet) => ReactNode;
}

export function SetState({ kind, setKey, needsFreshState = false, children }: SetStateProps) {
  const query = useSet(kind, setKey);
  return (
    <WafQueryState
      query={query}
      data={needsFreshState ? freshData(query) : query.data}
      resourceLabel={kind.label}
      name={setKey.name}
      list={{ href: kind.paths.list, text: kind.texts.navigation }}
    >
      {children}
    </WafQueryState>
  );
}
