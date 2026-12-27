import Alert from '@cloudscape-design/components/alert';
import type { ReactNode } from 'react';
import { useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { freshData } from '../../../../api/fresh-data';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { DEFAULT_OPTION_GROUP_NOTICE } from '../groups-format';
import { useOptionGroup } from '../groups-queries';
import type { OptionGroup } from '../groups-types';
import { OptionGroupNotFound } from './OptionGroupNotFound';

/** The option group of a page that changes its options, once it is read fresh. */
export function EditedOptionGroup({ children }: { children: (group: OptionGroup) => ReactNode }) {
  const { name = '' } = useParams();
  const query = useOptionGroup(name);
  const group = freshData(query);

  if (isNotFound(query.error)) return <OptionGroupNotFound name={name} />;
  if (query.error && !group) {
    return (
      <ResourceErrorAlert
        error={query.error}
        resourceLabel="option group"
        onRetry={() => void query.refetch()}
      />
    );
  }
  if (!group) return <LoadingState text="Loading option group" />;
  if (group.isDefault) return <Alert type="info">{DEFAULT_OPTION_GROUP_NOTICE}</Alert>;
  return <>{children(group)}</>;
}
