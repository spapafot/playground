import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import { cloudFrontPaths } from '../cloudfront-paths';
import type { DistributionDetail, LegacyLogging } from '../cloudfront-types';
import { LoadedDistribution } from '../distribution/LoadedDistribution';
import { usePartForm } from '../distribution/use-part-form';
import { FormPage } from '../forms/FormPage';
import { BucketField } from './BucketField';
import {
  describeLegacyLogging,
  type LegacyLoggingErrors,
  reapplyLegacyLogging,
  validateLegacyLogging,
} from './legacy-logging-form';
import { bucketNameOfDomain, LEGACY_TYPE, toBucketDomain, withPrefix } from './log-format';
import { updateLegacyLogging } from './logging-queries';

const ON = 'on';
const OFF = 'off';

function LegacyLoggingForm({ distribution }: { distribution: DistributionDetail }) {
  const { id, legacyLogging } = distribution;
  const { values, change, errors, isNew, pageProps } = usePartForm<
    LegacyLogging,
    LegacyLogging,
    LegacyLoggingErrors
  >({
    distribution,
    // Always there: another client can switch it on or off while the form is open
    findPart: (state) => state.legacyLogging,
    isNew: !legacyLogging.isEnabled,
    toValues: (settings) => settings ?? legacyLogging,
    toSettings: (current) => current,
    implied: { isEnabled: true },
    validate: validateLegacyLogging,
    save: (settings, loaded) =>
      updateLegacyLogging(id, { ...settings, loaded: loaded ?? legacyLogging }),
    label: 'legacy log destination',
    nameOf: ({ bucket, prefix }) => withPrefix(bucketNameOfDomain(bucket), prefix),
    backPath: cloudFrontPaths.distribution(id, 'logging'),
    reapply: reapplyLegacyLogging,
    describe: describeLegacyLogging,
  });
  return (
    <FormPage
      title={`${isNew ? 'Add' : 'Edit'} ${LEGACY_TYPE} destination`}
      info={<InfoLink topic="Amazon S3 (Legacy) access logs" />}
      submitLabel={isNew ? 'Add destination' : 'Save changes'}
      {...pageProps}
    >
      <Container header={<Header variant="h2">Destination</Header>}>
        <SpaceBetween size="l">
          <BucketField
            label="S3 bucket"
            description="The bucket must have ACLs enabled. You can change that under Object Ownership, on the tab Permissions of the bucket."
            bucketName={bucketNameOfDomain(values.bucket)}
            error={errors.bucket}
            onChange={(bucketName) => change({ bucket: toBucketDomain(bucketName) })}
          />
          <FormField
            label={
              <span>
                Log prefix - <i>optional</i>
              </span>
            }
            description="The start of the name of every log file, for example exampleprefix/."
          >
            <Input
              value={values.prefix}
              onChange={({ detail }) => change({ prefix: detail.value })}
            />
          </FormField>
          <FormField
            label="Cookie logging"
            description="Includes the cookies of the requests. In the emulator, this applies only to this destination."
          >
            <RadioGroup
              value={values.includesCookies ? ON : OFF}
              items={[
                { value: OFF, label: 'Off' },
                { value: ON, label: 'On' },
              ]}
              onChange={({ detail }) => change({ includesCookies: detail.value === ON })}
            />
          </FormField>
        </SpaceBetween>
      </Container>
    </FormPage>
  );
}

/** Built without a capture. */
export function LegacyLoggingPage() {
  return (
    <LoadedDistribution isForm>
      {(distribution) => <LegacyLoggingForm distribution={distribution} />}
    </LoadedDistribution>
  );
}
