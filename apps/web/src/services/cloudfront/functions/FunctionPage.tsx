import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useCallback, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { FormModal } from '../../../components/FormModal';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TagsTable } from '../../../components/TagsTable';
import { useLeavePageGuard } from '../../../shell/use-leave-page-guard';
import { formatDateTime } from '../../../utils/format';
import { orEmpty } from '../cloudfront-format';
import { cloudFrontPaths, type FunctionTab } from '../cloudfront-paths';
import type { FunctionDetail } from '../cloudfront-types';
import { ManageTagsModal } from '../ManageTagsModal';
import { BuildTab } from './BuildTab';
import { DeleteFunctionModal } from './DeleteFunctionModal';
import { EditFunctionModal } from './EditFunctionModal';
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

/** Only for a function that has a store, which Playground keeps and can't change. */
function KeyValueStores({ stores }: { stores: FunctionDetail['keyValueStores'] }) {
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
        items={stores.flatMap(({ arn, name }) => [
          { label: 'Name', value: orEmpty(name) },
          { label: 'ARN', value: <CopyableValue label="ARN of the KeyValueStore" value={arn} /> },
        ])}
      />
    </Container>
  );
}

function FunctionContent({ edgeFunction }: { edgeFunction: FunctionDetail }) {
  const { name, tags } = edgeFunction;
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get(TAB_PARAM);
  const activeTab = TABS.find((tab) => tab === requestedTab) ?? 'build';
  const [dialog, setDialog] = useState<'edit' | 'tags' | 'delete' | null>(null);
  const close = () => setDialog(null);
  // Kept here, so what the user typed in one tab is still there after a look at another
  const draft = useCodeDraft(edgeFunction);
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
        return <BuildTab edgeFunction={edgeFunction} draft={draft} />;
      case 'test':
        return (
          <TestTab
            isPublished={edgeFunction.live !== null}
            hasUnsavedCode={draft.isUnsaved}
            form={testForm}
            onFormChange={setTestForm}
            test={test}
          />
        );
      case 'publish':
        return (
          <PublishTab edgeFunction={edgeFunction} hasUnsavedCode={draft.isUnsaved} leave={leave} />
        );
    }
  }

  return (
    <ContentLayout
      header={
        <Header variant="h1" actions={<Button onClick={() => setDialog('delete')}>Delete</Button>}>
          {name}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Details edgeFunction={edgeFunction} onEdit={() => setDialog('edit')} />
        {edgeFunction.keyValueStores.length > 0 && (
          <KeyValueStores stores={edgeFunction.keyValueStores} />
        )}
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
  const { data: edgeFunction, error, refetch } = useFunction(functionName);
  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Function not found"
        message={`The function ${functionName} does not exist.`}
        backHref={cloudFrontPaths.functions}
        backText="View all functions"
      />
    );
  }
  if (error && !edgeFunction) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="function" onRetry={() => void refetch()} />
    );
  }
  if (!edgeFunction) return <LoadingState text="Loading function" />;
  return <FunctionContent edgeFunction={edgeFunction} />;
}
