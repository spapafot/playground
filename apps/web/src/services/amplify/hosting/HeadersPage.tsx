import {
  Alert,
  Button,
  Card,
  Divider,
  Heading,
  Link,
  SwitchField,
  Text,
} from '@aws-amplify/ui-react';
import { useState } from 'react';

import { isChangedSinceOpened } from '../../../api/client';
import { useEditForm } from '../../../api/use-edit-form';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import type { AmplifyApp } from '../amplify-types';
import {
  AmplifyDialog,
  CardField,
  ChangedElsewhereWarning,
  CodeEditorCard,
  ErrorState,
  ExternalLink,
  HEADING_FONT_SIZE,
  Icon,
  LoadingState,
  PageHeading,
  StoredText,
  useAmplifyToast,
} from '../ui';
import { AMPLIFY_DOCS } from './amplify-docs';
import { AppPage, type AppPageContentProps } from './AppPage';
import { downloadTextFile } from '../../../utils/download-text-file';
import {
  hostingQueryKeys,
  useCustomHeaders,
  useUpdateCache,
  useUpdateCustomHeaders,
} from './hosting-queries';
import type { CustomHeaders } from './hosting-types';

const FILE_NAME = 'customHttp.yml';
/** Keeping cookies in the cache key is the AMPLIFY_MANAGED cache type. */
const KEEP_COOKIES = 'AMPLIFY_MANAGED';
const DROP_COOKIES = 'AMPLIFY_MANAGED_NO_COOKIES';
/** The Edit custom headers dialog is 800 px wide in capture 22, wider than the default. */
const DIALOG_WIDTH = 800;

function cookiesLabel(keepCookies: boolean): string {
  return keepCookies ? 'Enabled' : 'Not enabled';
}

/** Custom headers and cache (capture 21) with the headers dialog (22) and cache edit (23). */
export function HeadersPage() {
  return <AppPage crumbs={[{ text: 'Hosting: Manage custom headers' }]} content={HeadersContent} />;
}

function HeadersContent({ app }: AppPageContentProps) {
  const headers = useCustomHeaders(app.appId);
  const [isEditing, setIsEditing] = useState(false);
  const yaml = headers.data?.customHeaders ?? '';

  return (
    <div className="pg-amh-stack">
      <PageHeading
        title="Custom headers and cache"
        actions={
          <>
            <Button
              isDisabled={!headers.isSuccess}
              onClick={() => downloadTextFile(FILE_NAME, yaml, 'text/yaml')}
            >
              <Icon name="download" size={16} />
              Download YML
            </Button>
            <Button
              aria-label="Edit custom headers"
              isDisabled={!headers.isSuccess}
              onClick={() => setIsEditing(true)}
            >
              <Icon name="pencil" size={16} />
              Edit
            </Button>
          </>
        }
        description={
          // The console prints this description in the primary text colour.
          <Text as="p">
            Custom HTTP headers allow you to specify headers for every HTTP response. Response
            headers can be used for debugging, security, and informational purposes.{' '}
            <ExternalLink href={AMPLIFY_DOCS.customHeaders}>Learn more</ExternalLink>
          </Text>
        }
      />
      <Alert variation="info">
        To modify your app&apos;s custom headers, choose &apos;Edit&apos;. Alternatively, you may
        download the YML file and deploy it in the root of your repository as customHttp.yml to
        override this setting.
      </Alert>
      {headers.isPending && <LoadingState text="Loading custom headers" />}
      {headers.isError && (
        <ErrorState
          heading="Failed to load custom headers"
          error={headers.error}
          onRetry={() => void headers.refetch()}
        />
      )}
      {headers.isSuccess && (
        <CodeEditorCard fileName={FILE_NAME} value={yaml} language="yaml" ariaLabel={FILE_NAME} />
      )}
      {headers.data?.isReadable === false && (
        <Alert variation="warning" heading="The site sends none of these headers">
          The text is not a YAML list of patterns with their headers. Choose &apos;Edit&apos; to
          correct it.
        </Alert>
      )}
      <CacheCard app={app} />
      {isEditing && headers.data && (
        <EditHeadersDialog
          appId={app.appId}
          openedWith={headers.data}
          onClose={() => setIsEditing(false)}
        />
      )}
    </div>
  );
}

interface EditHeadersDialogProps {
  appId: string;
  openedWith: CustomHeaders;
  onClose: () => void;
}

function EditHeadersDialog({ appId, openedWith, onClose }: EditHeadersDialogProps) {
  const toast = useAmplifyToast();
  const update = useUpdateCustomHeaders(appId);
  const {
    state: { customHeaders: stored },
    values: { yaml },
    change,
    hasChanged,
    reloadAfter,
  } = useEditForm(hostingQueryKeys.customHeaders(appId), openedWith, ({ customHeaders }) => ({
    yaml: customHeaders,
  }));

  function save(): void {
    if (yaml === stored) {
      onClose();
      return;
    }
    update.mutate(
      { customHeaders: yaml, loaded: { customHeaders: stored } },
      {
        onSuccess: () => {
          toast.show({ type: 'success', message: 'Successfully updated custom headers.' });
          onClose();
        },
        onError: (error) => reloadAfter(error),
      },
    );
  }

  return (
    <AmplifyDialog
      open
      onClose={onClose}
      heading="Edit custom headers"
      maxWidth={DIALOG_WIDTH}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <DoubleClickGuard>
            <Button variation="primary" isLoading={update.isPending} onClick={save}>
              Save
            </Button>
          </DoubleClickGuard>
        </>
      }
    >
      <div className="pg-amh-stack pg-amh-stack--medium">
        <Text>
          Edit inline and save to store your custom header settings on our servers as an alternative
          to storing customHttp.yml in your repository root customHttp.yml.{' '}
          <ExternalLink href={AMPLIFY_DOCS.customHeaders}>Learn more</ExternalLink>
        </Text>
        <CodeEditorCard
          fileName={FILE_NAME}
          value={yaml}
          onChange={(text) => change({ yaml: text })}
          language="yaml"
          ariaLabel="Edit customHttp.yml"
        />
        {hasChanged && (
          <ChangedElsewhereWarning setting="The custom headers">
            {stored === ''
              ? 'They were deleted. Saving again stores yours.'
              : 'Saving again replaces the headers that are stored now.'}
            {stored !== '' && <StoredText label="Stored headers" text={stored} />}
          </ChangedElsewhereWarning>
        )}
        {update.isError && !isChangedSinceOpened(update.error) && (
          <Alert variation="error" heading="Failed to update custom headers">
            {update.error.message}
          </Alert>
        )}
      </div>
    </AmplifyDialog>
  );
}

function CacheCard({ app }: { app: AmplifyApp }) {
  const toast = useAmplifyToast();
  const update = useUpdateCache(app.appId);
  const keepsCookies = app.cacheConfigType === KEEP_COOKIES;
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(keepsCookies);

  function startEditing(): void {
    setDraft(keepsCookies);
    update.reset();
    setIsEditing(true);
  }

  function save(): void {
    update.mutate(draft ? KEEP_COOKIES : DROP_COOKIES, {
      onSuccess: () => {
        toast.show({ type: 'success', message: 'Successfully updated cache key settings.' });
        setIsEditing(false);
      },
    });
  }

  return (
    <Card variation="elevated" as="section" aria-label="Cache key settings">
      <div className="pg-amh-card-body">
        <div className="pg-amh-card-heading">
          <Heading level={2} fontSize={HEADING_FONT_SIZE[2]}>
            Cache key settings
          </Heading>
          {!isEditing && (
            <Button aria-label="Edit cache config" onClick={startEditing}>
              <Icon name="pencil" size={16} />
              Edit
            </Button>
          )}
        </div>
        {isEditing ? (
          <>
            <div className="pg-amh-stack pg-amh-stack--small">
              <Text variation="secondary">Keep cookies in cache key</Text>
              <SwitchField
                label={cookiesLabel(draft)}
                labelPosition="end"
                isChecked={draft}
                onChange={(event) => setDraft(event.target.checked)}
              />
            </div>
            <Alert variation="warning">
              <div className="pg-amh-card-heading">
                <Text color="inherit">
                  Changing this setting can impact your app&apos;s performance.
                </Text>
                <Link
                  className="amplify-button amplify-button--outline"
                  href={AMPLIFY_DOCS.cacheKey}
                  isExternal
                >
                  Learn more
                </Link>
              </div>
            </Alert>
            {update.isError && (
              <Alert variation="error" heading="Failed to update the cache key settings">
                {update.error.message}
              </Alert>
            )}
            <div className="pg-amh-form-footer">
              <Divider />
              <div className="pg-amh-actions">
                <Button onClick={() => setIsEditing(false)}>Cancel</Button>
                <DoubleClickGuard>
                  <Button variation="primary" isLoading={update.isPending} onClick={save}>
                    Save
                  </Button>
                </DoubleClickGuard>
              </div>
            </div>
          </>
        ) : (
          <CardField label="Keep cookies in cache key">{cookiesLabel(keepsCookies)}</CardField>
        )}
      </div>
    </Card>
  );
}
