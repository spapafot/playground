import Tabs from '@cloudscape-design/components/tabs';
import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';

import { RdsTags } from '../../components/RdsTags';

const TAB_PARAM = 'tab';
const TAGS_TAB = 'tags';
const CONTENT_TAB = 'content';

interface GroupTabsProps {
  group: { name: string; arn: string };
  /** RDS keeps no tags for its default groups. */
  isDefault: boolean;
  /** The tab of the group's own table, for example "Parameters". */
  contentLabel: string;
  content: ReactNode;
  /** For example "This parameter group has no tags." */
  noTagsText: string;
}

/** A group's table and its tags (built without a capture); the open tab is kept in `?tab=`. */
export function GroupTabs({ group, isDefault, contentLabel, content, noTagsText }: GroupTabsProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  if (isDefault) return content;

  return (
    <Tabs
      activeTabId={searchParams.get(TAB_PARAM) === TAGS_TAB ? TAGS_TAB : CONTENT_TAB}
      onChange={({ detail }) =>
        setSearchParams(detail.activeTabId === TAGS_TAB ? { [TAB_PARAM]: TAGS_TAB } : {}, {
          replace: true,
        })
      }
      tabs={[
        { id: CONTENT_TAB, label: contentLabel, content },
        {
          id: TAGS_TAB,
          label: 'Tags',
          content: (
            <RdsTags
              resourceArn={group.arn}
              resourceName={group.name}
              emptyDescription={noTagsText}
            />
          ),
        },
      ]}
    />
  );
}
