import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { type ReactNode, useCallback, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { FormModal } from '../../../components/FormModal';
import { InfoLink } from '../../../components/InfoLink';
import { TagsTable } from '../../../components/TagsTable';
import { useLeavePageGuard } from '../../../shell/use-leave-page-guard';
import { formatDateTime } from '../../../utils/format';
import { orEmpty } from '../cloudfront-format';
import { cloudFrontPaths, type FunctionTab } from '../cloudfront-paths';
import type { FunctionDetail, FunctionStage, KeyValueStore } from '../cloudfront-types';
import { LoadedResource } from '../forms/LoadedResource';
import { ManageTagsModal } from '../ManageTagsModal';
import { BuildTab } from './BuildTab';
import { DeleteFunctionModal } from './DeleteFunctionModal';
import { EditFunctionModal } from './EditFunctionModal';
import { STAGE_LABELS } from './function-format';
import { saveFunctionTags, useFunction, useTestFunction } from './function-queries';
import { PublishTab } from './PublishTab';
import { NEW_TEST_FORM } from './test-event';
import { TestTab } from './TestTab';
import { useCodeDraft } from './use-code-draft';

const TAB_PARAM = 'tab';
const TAB_TITLES: Readonly<Record<FunctionTab, string>> = {
  build: 'Build',
  test: 'Test',
  publish: 'Publish',
};
const TABS = Object.keys(TAB_TITLES) as FunctionTab[];

function Details({ edgeFunction, onEdit }: { edgeFunction: FunctionDetail; onEdit: () => void }) {
  const { name, arn, description, development, live } = edgeFunction;
  return (
    <Container
      header={
        <Header variant="h2" actions={<Button onClick={onEdit}>Edit</Button>}>
          Details
        </Header>
      }
    >
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Name', value: name },
          { label: 'Development runtime', value: development.runtime },
          { label: 'ARN', value: <CopyableValue label="ARN" value={arn} /> },
          { label: 'Description', value: orEmpty(description) },
          { label: 'Live runtime', value: orEmpty(live?.runtime) },
          { label: 'Last modified', value: formatDateTime(development.lastModifiedAt) },
        ]}
      />
    </Container>
  );
}

/** Which stages have a store. After a change by another client, they can have different ones. */
function storesOf({ development, live }: FunctionDetail) {
  const stores = new Map<string, KeyValueStore & { stages: string[] }>();
  for (const [stage, detail] of [
    [STAGE_LABELS.DEVELOPMENT, development],
    [STAGE_LABELS.LIVE, live],
  ] as const) {
    for (const store of detail?.keyValueStores ?? []) {
      const known = stores.get(store.arn);
      stores.set(store.arn, { ...store, stages: [...(known?.stages ?? []), stage] });
    }
  }
  return [...stores.values()];
}

/** Only for a function that has a store, which Playground keeps and can't change. */
function KeyValueStores({ stores }: { stores: ReturnType<typeof storesOf> }) {
  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="Associated KeyValueStore" />}>
          Associated KeyValueStore
        </Header>
      }
    >
      <KeyValuePairs
        columns={3}
        items={stores.flatMap(({ arn, name, stages }) => [
          { label: 'Name', value: orEmpty(name) },
          { label: 'ARN', value: <CopyableValue label="ARN of the KeyValueStore" value={arn} /> },
          { label: 'Stage', value: stages.join(', ') },
        ])}
      />
    </Container>
  );
}

interface FunctionContentProps {
  edgeFunction: FunctionDetail;
  /** What to show for a function that is gone. Nothing while it is there. */
  notFound: ReactNode;
}

function FunctionContent({ edgeFunction, notFound }: FunctionContentProps) {
  const { name, tags } = edgeFunction;
  const stores = storesOf(edgeFunction);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get(TAB_PARAM);
  const activeTab = TABS.find((tab) => tab === requestedTab) ?? 'build';
  const [dialog, setDialog] = useState<'edit' | 'tags' | 'delete' | null>(null);
  const close = () => setDialog(null);
  const [codeStage, setCodeStage] = useState<FunctionStage>('DEVELOPMENT');
  // Kept here, so what the user typed in one tab is still there after a look at another
  const draft = useCodeDraft(edgeFunction, {
    isShown: activeTab === 'build' && codeStage === 'DEVELOPMENT',
  });
  const [testForm, setTestForm] = useState(NEW_TEST_FORM);
  const test = useTestFunction(name);
  /** What the user wanted to do while the code wasn't saved. */
  const [heldAction, setHeldAction] = useState<(() => void) | null>(null);

  const holdLink = useCallback(
    (href: string) => setHeldAction(() => () => navigate(href)),
    [navigate],
  );
  useLeavePageGuard(draft.isUnsaved, holdLink);

  function leave(action: () => void): void {
    if (draft.isUnsaved) setHeldAction(() => action);
    else action();
  }

  function tabContent(tab: FunctionTab) {
    switch (tab) {
      case 'build':
        return (
          <BuildTab
            edgeFunction={edgeFunction}
            stage={codeStage}
            onStageChange={setCodeStage}
            draft={draft}
          />
        );
      case 'test':
        return (
          <TestTab
            isPublished={edgeFunction.live !== null}
            draft={draft}
            form={testForm}
            onFormChange={setTestForm}
            test={test}
          />
        );
      case 'publish':
        return <PublishTab edgeFunction={edgeFunction} draft={draft} leave={leave} />;
    }
  }

  if (notFound && !draft.isUnsaved) return notFound;
  return (
    <ContentLayout
      header={
        <Header variant="h1" actions={<Button onClick={() => setDialog('delete')}>Delete</Button>}>
          {name}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {notFound && (
          <Alert type="warning" header="The function was deleted elsewhere">
            Your changes of the code aren&apos;t saved. Copy the code from the Build tab if you
            still need it.
          </Alert>
        )}
        <Details edgeFunction={edgeFunction} onEdit={() => setDialog('edit')} />
        {stores.length > 0 && <KeyValueStores stores={stores} />}
        <ExpandableSection
          variant="container"
          headerText="Tags"
          headerCounter={`(${Object.keys(tags).length})`}
          headerActions={<Button onClick={() => setDialog('tags')}>Manage tags</Button>}
        >
          <TagsTable tags={tags} emptyDescription="No tags associated with the resource." />
        </ExpandableSection>
        <Tabs
          activeTabId={activeTab}
          onChange={({ detail }) =>
            setSearchParams({ [TAB_PARAM]: detail.activeTabId }, { replace: true })
          }
          tabs={TABS.map((tab) => ({
            id: tab,
            label: TAB_TITLES[tab],
            content: tab === activeTab ? tabContent(tab) : undefined,
          }))}
        />
      </SpaceBetween>
      {dialog === 'edit' && <EditFunctionModal edgeFunction={edgeFunction} onDismiss={close} />}
      {dialog === 'tags' && (
        <ManageTagsModal
          tags={tags}
          save={(change) => saveFunctionTags(name, change)}
          onDismiss={close}
        />
      )}
      {dialog === 'delete' && (
        <DeleteFunctionModal
          name={name}
          onDismiss={close}
          onDeleted={() => navigate(cloudFrontPaths.functions)}
        />
      )}
      {heldAction && (
        <FormModal
          header="Leave without saving the code?"
          saveLabel="Leave"
          saving={false}
          onSave={() => {
            setHeldAction(null);
            draft.discard();
            heldAction();
          }}
          onDismiss={() => setHeldAction(null)}
        >
          <Box>The changes of the code are not saved. They are lost when you leave.</Box>
        </FormModal>
      )}
    </ContentLayout>
  );
}

export function FunctionPage() {
  const { functionName = '' } = useParams();
  return (
    <LoadedResource
      query={useFunction(functionName)}
      label="function"
      id={functionName}
      backHref={cloudFrontPaths.functions}
      backText="View all functions"
      keepsInput
    >
      {(edgeFunction, notFound) => (
        <FunctionContent edgeFunction={edgeFunction} notFound={notFound} />
      )}
    </LoadedResource>
  );
}
