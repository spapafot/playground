import {
  Alert,
  Autocomplete,
  Badge,
  Button,
  Divider,
  Heading,
  Link,
  Radio,
  RadioGroupField,
  SelectField,
  SwitchField,
  Text,
  TextAreaField,
} from '@aws-amplify/ui-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { isChangedSinceOpened } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { useEditForm } from '../../../api/use-edit-form';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { errorsOfChanges } from '../../../utils/edited-form';
import { wafPaths } from '../../waf/waf-paths';
import { amplifyPaths } from '../amplify-paths';
import {
  ChangedElsewhereWarning,
  ErrorState,
  ExternalLink,
  HEADING_FONT_SIZE,
  Icon,
  LoadingState,
  PageHeading,
  SelectableCard,
  SelectableCardGroup,
  useAmplifyToast,
} from '../ui';
import { AMPLIFY_DOCS } from './amplify-docs';
import { AppPage, useAppIdParam, type AppPageContentProps } from './AppPage';
import {
  allCountries,
  countryName,
  enabledProtections,
  FIREWALL_DESCRIPTION,
  FIREWALL_ERROR_SOURCES,
  firewallDraft,
  firewallErrors,
  firewallInput,
  ownProtections,
  protectionsOf,
  reapplyFirewall,
  replacedFirewall,
  type FirewallDraft,
} from './firewall-model';
import {
  describeKeptIpSets,
  describeKeptWebAcl,
  describeOtherRules,
  describeSharedWebAcl,
} from './firewall-warnings';
import { FirewallWarnings } from './FirewallWarnings';
import { hostingQueryKeys, useFirewall, useSaveFirewall, useWebAcls } from './hosting-queries';
import type { Firewall, FirewallListAction } from './hosting-types';

const RECOMMENDED_PROTECTIONS = [
  'Protect against the most common vulnerabilities found in web applications',
  'Protect against malicious actors discovering application vulnerabilities',
  'Block IP addresses from potential threats based on Amazon internal threat intelligence',
];
const IP_TEXT =
  'Specify IP addresses to either block or allow access to this app. If you select “Allow” any ' +
  'IP address not on the list will be blocked. If you select “Block” any IP address not on the ' +
  'list will be granted access.';
const COUNTRY_TEXT =
  'Specify countries to either block or allow access to this app. If you select “Allow” any ' +
  'country not on the list will be blocked. If you select “Block” any country not on the list ' +
  'will be granted access.';

/** Add firewall (capture 26). With a firewall it edits it, prefilled, and saves with "Save". */
export function AddFirewallPage() {
  const appId = useAppIdParam();
  return (
    <AppPage
      crumbs={[{ text: 'Security: Firewall', href: amplifyPaths.firewall(appId) }]}
      content={AddFirewall}
    />
  );
}

function AddFirewall({ app }: AppPageContentProps) {
  const appId = app.appId;
  const firewall = useFirewall(appId);
  const openedWith = freshData(firewall);
  return (
    <div className="pg-amh-stack">
      <PageHeading
        title={firewall.data?.webAcl ? 'Edit firewall' : 'Add firewall'}
        description={
          <>
            {FIREWALL_DESCRIPTION} <ExternalLink href={AMPLIFY_DOCS.waf}>Learn more</ExternalLink>
          </>
        }
      />
      {!openedWith && !firewall.isError && <LoadingState text="Loading firewall" />}
      {firewall.isError && (
        <ErrorState
          heading="Failed to load the firewall"
          error={firewall.error}
          onRetry={() => void firewall.refetch()}
        />
      )}
      {openedWith && <FirewallForm appId={appId} openedWith={openedWith} />}
    </div>
  );
}

function FirewallForm({ appId, openedWith }: { appId: string; openedWith: Firewall }) {
  const navigate = useNavigate();
  const toast = useAmplifyToast();
  const save = useSaveFirewall(appId);
  const {
    state: stored,
    opened,
    values: draft,
    change,
    hasChanged,
    reloadAfter,
  } = useEditForm(hostingQueryKeys.firewall(appId), openedWith, firewallDraft, {
    reapply: reapplyFirewall,
  });
  const isNew = stored.webAcl === null;
  const [showErrors, setShowErrors] = useState(false);
  const webAcls = useWebAcls(appId, draft.source === 'EXISTING');
  const listed = webAcls.data ?? [];
  const isListed = listed.some(({ arn }) => arn === stored.webAcl?.arn);
  // The web ACL that the app has stays the chosen one, also when the list can't be loaded
  const webAclOptions = stored.webAcl && !isListed ? [stored.webAcl, ...listed] : listed;
  // A stored value that the user left alone is not checked
  const draftErrors = errorsOfChanges(
    firewallErrors(draft),
    draft,
    isNew ? undefined : opened,
    FIREWALL_ERROR_SOURCES,
  );
  const errors = showErrors ? draftErrors : {};
  const replaced = replacedFirewall(draft, stored);
  const { keptWebAcl } = stored;
  const { rules: ownWebAclRules } = ownProtections(stored);
  const sharedNote = describeSharedWebAcl(stored);
  const otherRules = describeOtherRules(ownWebAclRules);

  function submit(): void {
    setShowErrors(true);
    if (Object.keys(draftErrors).length > 0) {
      return;
    }
    const input = firewallInput(draft, stored);
    if (!input) {
      void navigate(amplifyPaths.firewall(appId));
      return;
    }
    save.mutate(
      { input, isNew },
      {
        onSuccess: ({ keptIpSets }) => {
          const result = isNew ? 'Successfully added firewall.' : 'Successfully updated firewall.';
          toast.show({ type: 'success', message: `${result}${describeKeptIpSets(keptIpSets)}` });
          void navigate(amplifyPaths.firewall(appId));
        },
        onError: (error) => reloadAfter(error),
      },
    );
  }

  return (
    <div className="pg-amh-stack">
      <SelectableCardGroup legend="Select firewall source" columns={2}>
        <SelectableCard
          name="firewallSource"
          value="NEW"
          label="Create new"
          indentDescription
          description="Select this option if you want to create a new AWS WAF configuration."
          checked={draft.source === 'NEW'}
          onChange={() => change({ source: 'NEW' })}
        />
        <SelectableCard
          name="firewallSource"
          value="EXISTING"
          label="Use existing WAF configuration"
          indentDescription
          description="Select this option if you have already created an AWS WAF configuration that you would like to use instead."
          checked={draft.source === 'EXISTING'}
          onChange={() => change({ source: 'EXISTING' })}
        />
      </SelectableCardGroup>
      {draft.source === 'EXISTING' ? (
        <div className="pg-amh-stack pg-amh-stack--small">
          <SelectField
            label="Web ACL"
            descriptiveText="Web ACLs with the CloudFront scope."
            placeholder={webAcls.isPending ? 'Loading web ACLs' : 'Choose a web ACL'}
            value={draft.webAclArn}
            hasError={errors.webAclArn !== undefined || webAcls.isError}
            errorMessage={errors.webAclArn ?? webAcls.error?.message}
            onChange={(event) => change({ webAclArn: event.target.value })}
          >
            {webAclOptions.map((webAcl) => (
              <option key={webAcl.arn} value={webAcl.arn}>
                {webAcl.name}
              </option>
            ))}
          </SelectField>
          <div className="pg-amh-sentence">
            <Button
              size="small"
              isLoading={webAcls.isFetching}
              onClick={() => void webAcls.refetch()}
            >
              Refresh web ACLs
            </Button>
            <ExternalLink href={wafPaths.createWebAcl}>Create web ACL</ExternalLink>
          </div>
        </div>
      ) : (
        <>
          {keptWebAcl && (
            <Alert variation="info">
              {describeKeptWebAcl(keptWebAcl, enabledProtections(keptWebAcl))}
            </Alert>
          )}
          {sharedNote && <Alert variation="info">{sharedNote}</Alert>}
          <FirewallWarnings rules={ownWebAclRules} turnedOn={protectionsOf(draft)} />
          {otherRules && (
            <Text variation="secondary">
              Other rules of the web ACL, which stay as they are when you save: {otherRules}.
            </Text>
          )}
          <NewFirewallFields draft={draft} errors={errors} onChange={change} />
        </>
      )}
      <div className="pg-amh-cost">
        <Text as="strong" fontWeight="bold">
          Amplify Firewall incurs additional costs
        </Text>
        <span>
          WAF will charge an estimated $8 per month (pro-rated hourly) + $1.40 for 1M requests per
          month
        </span>
        <span>In addition to WAF, Amplify will charge $15 per month (pro-rated hourly)</span>
        <span className="pg-amh-cost__links">
          <Link href={AMPLIFY_DOCS.wafPricing} isExternal>
            Amplify Firewall pricing
          </Link>
        </span>
      </div>
      {hasChanged && (
        <ChangedElsewhereWarning setting="The firewall">
          The settings that you left alone now show the new values.
          {replaced.length > 0 && ` Saving again replaces these: ${replaced.join('; ')}.`}
        </ChangedElsewhereWarning>
      )}
      {save.isError && !isChangedSinceOpened(save.error) && (
        <Alert variation="error" heading="Failed to save the firewall">
          {save.error.message}
        </Alert>
      )}
      <div className="pg-amh-form-footer">
        <Divider />
        <div className="pg-amh-actions">
          {!isNew && (
            <Button onClick={() => void navigate(amplifyPaths.firewall(appId))}>Cancel</Button>
          )}
          <DoubleClickGuard>
            <Button variation="primary" isLoading={save.isPending} onClick={submit}>
              {isNew ? 'Add firewall' : 'Save'}
            </Button>
          </DoubleClickGuard>
        </div>
      </div>
    </div>
  );
}

interface NewFirewallFieldsProps {
  draft: FirewallDraft;
  errors: ReturnType<typeof firewallErrors>;
  onChange: (change: Partial<FirewallDraft>) => void;
}

function NewFirewallFields({ draft, errors, onChange }: NewFirewallFieldsProps) {
  return (
    <>
      <div className="pg-amh-stack pg-amh-stack--medium">
        <SwitchField
          className="pg-amh-strong-switch"
          label="Enable Amplify-recommended Firewall protection"
          labelPosition="end"
          isChecked={draft.amplifyRecommended}
          onChange={(event) => onChange({ amplifyRecommended: event.target.checked })}
        />
        <ul className="pg-amh-list pg-amh-list--wide">
          {RECOMMENDED_PROTECTIONS.map((protection) => (
            <li key={protection}>{protection}</li>
          ))}
        </ul>
      </div>
      <SwitchField
        className="pg-amh-strong-switch"
        label="Restrict access to amplifyapp.com"
        labelPosition="end"
        isChecked={draft.restrictDefaultDomain}
        onChange={(event) => onChange({ restrictDefaultDomain: event.target.checked })}
      />
      <section className="pg-amh-stack pg-amh-stack--medium" aria-label="IP addresses">
        <Heading level={2} fontSize={HEADING_FONT_SIZE[2]}>
          IP addresses
        </Heading>
        <Text variation="secondary">{IP_TEXT}</Text>
        <SwitchField
          className="pg-amh-strong-switch"
          label="Enable IP address protection"
          labelPosition="end"
          isChecked={draft.ipEnabled}
          onChange={(event) => onChange({ ipEnabled: event.target.checked })}
        />
        {draft.ipEnabled && (
          <>
            <ListActionField
              name="ipAction"
              legend="IP address action"
              value={draft.ipAction}
              onChange={(ipAction) => onChange({ ipAction })}
            />
            <TextAreaField
              label="IP addresses"
              descriptiveText="One IPv4 or IPv6 CIDR per line, for example 192.0.2.0/24."
              rows={5}
              value={draft.addresses}
              hasError={errors.addresses !== undefined}
              errorMessage={errors.addresses}
              onChange={(event) => onChange({ addresses: event.target.value })}
            />
          </>
        )}
      </section>
      <section className="pg-amh-stack pg-amh-stack--medium" aria-label="Countries">
        <Heading level={2} fontSize={HEADING_FONT_SIZE[2]}>
          Countries
        </Heading>
        <Text variation="secondary">{COUNTRY_TEXT}</Text>
        <SwitchField
          className="pg-amh-strong-switch"
          label="Enable country protection"
          labelPosition="end"
          isChecked={draft.countryEnabled}
          onChange={(event) => onChange({ countryEnabled: event.target.checked })}
        />
        {draft.countryEnabled && (
          <>
            <ListActionField
              name="countryAction"
              legend="Country action"
              value={draft.countryAction}
              onChange={(countryAction) => onChange({ countryAction })}
            />
            <CountriesField
              value={draft.countryCodes}
              error={errors.countryCodes}
              onChange={(countryCodes) => onChange({ countryCodes })}
            />
          </>
        )}
      </section>
    </>
  );
}

interface ListActionFieldProps {
  name: string;
  legend: string;
  value: FirewallListAction;
  onChange: (value: FirewallListAction) => void;
}

function ListActionField({ name, legend, value, onChange }: ListActionFieldProps) {
  return (
    <RadioGroupField
      name={name}
      legend={legend}
      legendHidden
      direction="row"
      value={value}
      onChange={(event) => onChange(event.target.value === 'ALLOW' ? 'ALLOW' : 'BLOCK')}
    >
      <Radio value="ALLOW">Allow</Radio>
      <Radio value="BLOCK">Block</Radio>
    </RadioGroupField>
  );
}

interface CountriesFieldProps {
  value: string[];
  error: string | undefined;
  onChange: (value: string[]) => void;
}

/** "Countries": a searchable list that adds a country per choice, each chosen one removable. */
function CountriesField({ value, error, onChange }: CountriesFieldProps) {
  const [search, setSearch] = useState('');
  const chosen = new Set(value);
  const options = allCountries()
    .filter((country) => !chosen.has(country.code))
    .map((country) => ({ id: country.code, label: `${country.name} (${country.code})` }));

  return (
    <div className="pg-amh-stack pg-amh-stack--small">
      <Autocomplete
        label="Countries"
        placeholder="Search countries"
        options={options}
        value={search}
        hasError={error !== undefined}
        errorMessage={error}
        onChange={(event) => setSearch(event.target.value)}
        onClear={() => setSearch('')}
        onSelect={(option) => {
          onChange([...value, option.id]);
          setSearch('');
        }}
      />
      {value.length > 0 && (
        <div className="pg-amh-sentence" aria-label="Chosen countries">
          {value.map((code) => (
            <Badge key={code}>
              {countryName(code)}
              <Button
                size="small"
                variation="link"
                aria-label={`Remove ${countryName(code)}`}
                onClick={() => onChange(value.filter((candidate) => candidate !== code))}
              >
                <Icon name="x" size={12} />
              </Button>
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}
