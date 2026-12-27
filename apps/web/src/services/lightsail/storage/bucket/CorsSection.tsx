import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { JsonBlock } from '../../../../components/JsonBlock';
import { JsonEditor } from '../../../../components/JsonEditor';
import { useFormFlash } from '../../../../shell/use-form-flash';
import { useStoredForm } from '../../components/use-stored-form';
import { useUpdateBucket } from '../storage-queries';
import type { BucketCorsRule, BucketDetail } from '../storage-types';
import { formatCorsRules, parseCorsRules } from './bucket-cors';

const TITLE = 'Cross-origin resource sharing (CORS)';
const EXAMPLE =
  '{"rules": [{"allowedMethods": ["GET"], "allowedOrigins": ["https://www.example.com"]}]}';

interface CorsValues {
  text: string;
  /** What the text was filled from. */
  stored: BucketCorsRule[];
}

/** The rules as one JSON document, in the format of the AWS CLI. */
export function CorsSection({ bucket }: { bucket: BucketDetail }) {
  const form = useStoredForm<CorsValues>({
    text: formatCorsRules(bucket.corsRules),
    stored: bucket.corsRules,
  });
  const { values, change, isChanged } = form;
  const updateBucket = useUpdateBucket();
  const flash = useFormFlash('lightsail-cors-section');
  const { rules, errorText } = parseCorsRules(values.text);

  function save(): void {
    updateBucket.mutate(
      {
        name: bucket.name,
        changes: { corsRules: rules, loaded: { corsRules: form.opened.stored } },
      },
      {
        onSuccess: () => {
          form.markSaved(values);
          flash.reportSuccess(`Saved the CORS rules of ${bucket.name}.`);
        },
        onError: (error) => {
          if (!form.reloadAfter(error)) {
            flash.reportFailure(error, `Failed to save the CORS rules of ${bucket.name}`);
          }
        },
      },
    );
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Rules that let web pages of other domains use the objects. The emulator stores them but applies none. On AWS this setting is in the API and the CLI only, not in the console."
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button disabled={!isChanged} onClick={() => change(form.opened)}>
                Reset
              </Button>
              <DoubleClickGuard>
                <Button
                  variant="primary"
                  disabled={!isChanged || errorText !== null}
                  loading={updateBucket.isPending}
                  onClick={save}
                >
                  Save CORS rules
                </Button>
              </DoubleClickGuard>
            </SpaceBetween>
          }
        >
          {TITLE}
        </Header>
      }
    >
      <SpaceBetween size="m">
        <JsonEditor
          ariaLabel={TITLE}
          value={values.text}
          onChange={(text) => change({ text })}
          errorText={errorText ?? undefined}
        />
        <Box variant="small">
          Example: <Box variant="code">{EXAMPLE}</Box>
        </Box>
        {form.hasConflict && (
          <ChangedElsewhereAlert setting="The CORS configuration">
            {bucket.corsRules.length > 0 ? (
              <>
                Saving again replaces the rules that are stored now:
                <JsonBlock text={formatCorsRules(bucket.corsRules)} label="Stored CORS rules" />
              </>
            ) : (
              'The rules were deleted. Saving again stores yours.'
            )}
          </ChangedElsewhereAlert>
        )}
      </SpaceBetween>
    </Container>
  );
}
