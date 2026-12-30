import { cloudFrontPaths } from '../cloudfront-paths';
import { cloudFrontKeys } from '../cloudfront-queries';
import type { DistributionDetail, WebAclChoice } from '../cloudfront-types';
import { LoadedDistribution } from '../distribution/LoadedDistribution';
import { FormPage } from '../forms/FormPage';
import { useSettingsForm } from '../forms/use-settings-form';
import { updateWebAcl, WEB_ACL_CHANGE_KEYS } from './security-queries';
import {
  describeWebAcl,
  reapplyWebAcl,
  toStoredChoice,
  toWebAclChoice,
  toWebAclValues,
  validateWebAcl,
  type WebAclErrors,
  type WebAclValues,
} from './web-acl-form';
import { WebAclFields } from './WebAclFields';

interface WebAclSettings {
  choice: WebAclChoice;
}

function storedArn({ choice }: WebAclSettings): string | null {
  return choice.kind === 'existing' ? choice.arn : null;
}

function EditProtectionsForm({ distribution }: { distribution: DistributionDetail }) {
  const form = useSettingsForm<DistributionDetail, WebAclSettings, WebAclValues, WebAclErrors>({
    state: distribution,
    queryKey: cloudFrontKeys.distribution(distribution.id),
    settingsOf: ({ webAclArn }) => ({ choice: toStoredChoice(webAclArn) }),
    toValues: (settings) => toWebAclValues(settings ? storedArn(settings) : null),
    toSettings: (values) => ({ choice: toWebAclChoice(values) }),
    validate: validateWebAcl,
    save: ({ choice }, loaded) =>
      updateWebAcl(distribution.id, { choice, loaded: loaded ? storedArn(loaded) : null }),
    changedKeys: WEB_ACL_CHANGE_KEYS,
    label: 'web ACL',
    nameOf: () => `of ${distribution.name ?? distribution.id}`,
    backPath: cloudFrontPaths.distribution(distribution.id, 'security'),
    reapply: reapplyWebAcl,
    describe: describeWebAcl,
  });
  return (
    <FormPage title="Edit security protections" submitLabel="Save changes" {...form.pageProps}>
      <WebAclFields values={form.values} errors={form.errors} onChange={form.change} />
    </FormPage>
  );
}

/** Built without a capture: the fields are those of the wizard. */
export function EditProtectionsPage() {
  return (
    <LoadedDistribution isForm>
      {(distribution) => <EditProtectionsForm distribution={distribution} />}
    </LoadedDistribution>
  );
}
