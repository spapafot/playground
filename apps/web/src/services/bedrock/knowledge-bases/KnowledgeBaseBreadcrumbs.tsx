import type { Breadcrumb, RouteChromeProps } from '../../types';
import { useDataSource, useKnowledgeBase } from './knowledge-bases-queries';

// The crumbs after "Amazon Bedrock": "Knowledge Bases (KB)" > the KB > the data source or form
const KNOWLEDGE_BASE_CRUMB_INDEX = 1;
const DATA_SOURCE_CRUMB_INDEX = 2;

function DataSourceCrumbs({
  knowledgeBaseId,
  dataSourceId,
  items,
  render,
}: {
  knowledgeBaseId: string;
  dataSourceId: string;
  items: readonly Breadcrumb[];
  render: (items: readonly Breadcrumb[]) => ReturnType<RouteChromeProps<Breadcrumb>['render']>;
}) {
  const { data: dataSource } = useDataSource(knowledgeBaseId, dataSourceId);
  if (!dataSource) return render(items);
  return render(
    items.map((item, index) =>
      index === DATA_SOURCE_CRUMB_INDEX ? { ...item, text: dataSource.name } : item,
    ),
  );
}

/** Swaps in the Knowledge Base name and the data source name once loaded; the ids show until then. */
export function KnowledgeBaseBreadcrumbs({
  params,
  defaultItems,
  render,
}: RouteChromeProps<Breadcrumb>) {
  const knowledgeBaseId = params.knowledgeBaseId ?? '';
  const { data: knowledgeBase } = useKnowledgeBase(knowledgeBaseId);
  const items = knowledgeBase
    ? defaultItems.map((item, index) =>
        index === KNOWLEDGE_BASE_CRUMB_INDEX ? { ...item, text: knowledgeBase.name } : item,
      )
    : defaultItems;
  if (!params.dataSourceId) return render(items);
  return (
    <DataSourceCrumbs
      knowledgeBaseId={knowledgeBaseId}
      dataSourceId={params.dataSourceId}
      items={items}
      render={render}
    />
  );
}
