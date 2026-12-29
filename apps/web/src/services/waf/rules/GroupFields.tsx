import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { ValueSelect } from '../components/ValueSelect';
import { wafKeyFromArn } from '../waf-paths';
import {
  useManagedRuleGroup,
  useManagedRuleGroups,
  useRuleGroup,
  useRuleGroups,
} from '../waf-queries';
import type { Scope, WafKey } from '../waf-types';
import { actionTypeOf } from './action-draft';
import { NEW_COMBINED } from './combined-draft';
import { CombinedFields } from './CombinedFields';
import type { GroupDraft, GroupErrors, GroupRef } from './group-draft';
import { managedGroupNote, managedGroupTitle } from './managed-group-texts';
import { OverrideFields } from './OverrideFields';
import { SetSelect } from './SetSelect';

interface GroupFieldsProps {
  draft: GroupDraft;
  errors: GroupErrors | undefined;
  scope: Scope;
  onChange: (changes: Partial<GroupDraft>) => void;
}

type ManagedGroupRef = Extract<GroupRef, { source: 'managed' }>;

function ManagedGroupFields({
  draft,
  group,
  errors,
  scope,
  onChange,
}: GroupFieldsProps & { group: ManagedGroupRef }) {
  const { vendorName, name, version } = group;
  const groups = useManagedRuleGroups(scope);
  const detail = useManagedRuleGroup(scope, {
    vendorName,
    name,
    ...(version && { version }),
  });
  const { defaultVersion, versions = [], capacity, rules = [], labels = [] } = detail.data ?? {};
  const description = groups.data?.find((listed) => listed.name === name)?.description;
  const note = managedGroupNote(name);
  const versionOptions = [
    { value: '', label: defaultVersion ? `Default (using ${defaultVersion})` : 'Default' },
    ...versions.map((value) => ({ value, label: value })),
  ];

  return (
    <SpaceBetween size="m">
      {detail.error && (
        <ResourceErrorAlert
          error={detail.error}
          resourceLabel="the AWS-managed rule group"
          onRetry={() => void detail.refetch()}
        />
      )}
      <ExpandableSection variant="container" headerText="Details" defaultExpanded>
        <SpaceBetween size="m">
          <KeyValuePairs
            items={[
              { label: 'AWS-managed rule group name', value: managedGroupTitle(name) },
              { label: 'Capacity', value: capacity ?? '-' },
            ]}
          />
          {(versions.length > 0 || version !== '') && (
            <ValueSelect
              label="Version"
              value={version}
              options={versionOptions}
              onChange={(value) => onChange({ group: { ...group, version: value } })}
            />
          )}
          {description && <Box variant="p">{description}</Box>}
          {note && <Alert type="info">{note}</Alert>}
        </SpaceBetween>
      </ExpandableSection>
      <ExpandableSection variant="container" headerText="Inspection" defaultExpanded>
        <SpaceBetween size="m">
          <Tiles
            ariaLabel="Inspection"
            value={draft.scopeDown ? 'statement' : 'all'}
            items={[
              { value: 'all', label: 'All requests' },
              { value: 'statement', label: 'Match statement' },
            ]}
            onChange={({ detail: { value } }) =>
              onChange({ scopeDown: value === 'all' ? null : NEW_COMBINED })
            }
          />
          {draft.scopeDown && (
            <CombinedFields
              draft={draft.scopeDown}
              errors={errors?.scopeDown}
              scope={scope}
              onChange={(scopeDown) => onChange({ scopeDown })}
            />
          )}
        </SpaceBetween>
      </ExpandableSection>
      <ExpandableSection variant="container" headerText="Rule overrides" defaultExpanded>
        <OverrideFields
          rules={rules}
          isLoading={detail.isPending}
          isCountOnly={draft.isCountOnly}
          overrides={draft.overrides}
          onChange={onChange}
        />
      </ExpandableSection>
      <ExpandableSection variant="container" headerText="Available labels" defaultExpanded>
        {labels.length === 0 ? (
          <Box color="text-status-inactive">No labels</Box>
        ) : (
          <SpaceBetween size="xs">
            {labels.map((label) => (
              <div key={label}>{label}</div>
            ))}
          </SpaceBetween>
        )}
      </ExpandableSection>
    </SpaceBetween>
  );
}

function OwnGroupOverrides({
  groupKey,
  draft,
  onChange,
}: Pick<GroupFieldsProps, 'draft' | 'onChange'> & { groupKey: WafKey }) {
  const { data, isPending, error, refetch } = useRuleGroup(groupKey);
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="the rule group"
        onRetry={() => void refetch()}
      />
    );
  }
  const rules = (data?.document.Rules ?? []).map((rule) => ({
    name: rule.Name,
    action: actionTypeOf(rule.Action) ?? null,
  }));
  return (
    <ExpandableSection variant="container" headerText="Rule overrides" defaultExpanded>
      <OverrideFields
        rules={rules}
        isLoading={isPending}
        isCountOnly={draft.isCountOnly}
        overrides={draft.overrides}
        onChange={onChange}
      />
    </ExpandableSection>
  );
}

/** The fields of a rule that brings in a managed or an own rule group. */
export function GroupFields(props: GroupFieldsProps) {
  const { draft, errors, scope, onChange } = props;
  const { group } = draft;
  const ruleGroups = useRuleGroups();
  if (group.source === 'managed') return <ManagedGroupFields {...props} group={group} />;
  const groupKey = wafKeyFromArn(group.arn);
  return (
    <SpaceBetween size="m">
      <Container>
        <SetSelect
          label="Rule group"
          placeholder="Find rule group"
          resourceLabel="rule groups"
          query={ruleGroups}
          scope={scope}
          arn={group.arn}
          errorText={errors?.group}
          // The overrides name rules of the group that was chosen before
          onChange={(arn) => onChange({ group: { source: 'own', arn }, overrides: [] })}
        />
      </Container>
      {groupKey && <OwnGroupOverrides groupKey={groupKey} draft={draft} onChange={onChange} />}
    </SpaceBetween>
  );
}
