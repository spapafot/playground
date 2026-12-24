import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { type TagDraft } from '../../../utils/tags';
import { VpcSelect } from '../components/VpcSelect';
import { ec2Paths } from '../ec2-paths';
import { validateEc2Tags } from '../shared/ec2-tags';
import { RulesEditor } from './RulesEditor';
import { COPY_FROM_SEARCH_PARAM } from './security-group-paths';
import {
  ALLOWED_CHARACTERS,
  defaultOutboundDraft,
  hasAllowedCharacters,
  hasRuleErrors,
  toRuleDraft,
  toRuleInput,
  validateRuleDraft,
  type RuleDraft,
} from './security-group-rules';
import { useCreateSecurityGroup, useSecurityGroup } from './security-groups-queries';

const MAX_TEXT_LENGTH = 255;
const RESERVED_NAME_PREFIX = 'sg-';

export function validateGroupName(name: string): string | undefined {
  const trimmed = name.trim();
  if (!trimmed) return 'Enter a security group name.';
  if (trimmed.length > MAX_TEXT_LENGTH) return 'Names can have up to 255 characters.';
  if (trimmed.toLowerCase().startsWith(RESERVED_NAME_PREFIX)) return "Names can't start with sg-.";
  if (!hasAllowedCharacters(trimmed)) return `Names can include only ${ALLOWED_CHARACTERS}.`;
  return undefined;
}

export function validateGroupDescription(description: string): string | undefined {
  if (!description.trim()) return 'Enter a description.';
  if (description.length > MAX_TEXT_LENGTH) return 'Descriptions can have up to 255 characters.';
  if (!hasAllowedCharacters(description)) {
    return `Descriptions can include only ${ALLOWED_CHARACTERS}.`;
  }
  return undefined;
}

export function CreateSecurityGroupPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const copyFromId = searchParams.get(COPY_FROM_SEARCH_PARAM) ?? undefined;
  const source = useSecurityGroup(copyFromId);
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createGroup = useCreateSecurityGroup();
  const [groupName, setGroupName] = useState('');
  const [description, setDescription] = useState('');
  const [vpcId, setVpcId] = useState<string | null>(null);
  const [inboundRules, setInboundRules] = useState<RuleDraft[]>([]);
  const [outboundRules, setOutboundRules] = useState<RuleDraft[]>(() =>
    copyFromId ? [] : [defaultOutboundDraft()],
  );
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [hasCopied, setHasCopied] = useState(false);

  // "Copy to new security group" fills the form once from the copied group
  useEffect(() => {
    if (!source.data || hasCopied) return;
    setDescription(source.data.description);
    setVpcId(source.data.vpcId);
    setInboundRules(source.data.inboundRules.map((rule) => toRuleDraft(rule, false)));
    setOutboundRules(source.data.outboundRules.map((rule) => toRuleDraft(rule, false)));
    setHasCopied(true);
  }, [source.data, hasCopied]);

  const onVpcChange = useCallback((nextVpcId: string) => setVpcId(nextVpcId), []);

  const nameError = validateGroupName(groupName);
  const descriptionError = validateGroupDescription(description);
  const tagErrors = validateEc2Tags(tags);
  const rulesInvalid =
    inboundRules.some((draft) => hasRuleErrors(validateRuleDraft(draft, 'inbound'))) ||
    outboundRules.some((draft) => hasRuleErrors(validateRuleDraft(draft, 'outbound')));

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (nameError || descriptionError || rulesInvalid || tagErrors.some(Boolean)) return;
    const name = groupName.trim();
    createGroup.mutate(
      {
        groupName: name,
        description,
        vpcId: vpcId ?? undefined,
        inboundRules: inboundRules.map(toRuleInput),
        outboundRules: outboundRules.map(toRuleInput),
        tags: tags.map((tag) => ({ key: tag.key.trim(), value: tag.value })),
      },
      {
        onSuccess: ({ groupId }) => {
          notify({
            type: 'success',
            content: `Security group (${groupId} | ${name}) was created successfully`,
          });
          navigate(ec2Paths.securityGroup(groupId));
        },
        onError: (error) => reportError(error, 'Failed to create security group'),
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            info={<InfoLink topic="Create security group" />}
            description="A security group acts as a virtual firewall for your instance to control inbound and outbound traffic. To create a new security group, complete the fields below."
          >
            Create security group
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create security group"
            isSubmitting={createGroup.isPending}
            onCancel={() => navigate(ec2Paths.securityGroups)}
          />
        }
      >
        <SpaceBetween size="l">
          {source.error && (
            <ResourceErrorAlert
              error={source.error}
              resourceLabel="the security group to copy"
              onRetry={() => void source.refetch()}
            />
          )}
          <Container header={<Header variant="h2">Basic details</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Security group name"
                info={<InfoLink topic="Security group name" />}
                constraintText="Name cannot be edited after creation."
                errorText={hasSubmitted ? nameError : undefined}
              >
                <Input
                  value={groupName}
                  placeholder="MyWebServerGroup"
                  onChange={({ detail }) => setGroupName(detail.value)}
                />
              </FormField>
              <FormField
                label="Description"
                info={<InfoLink topic="Description" />}
                errorText={hasSubmitted ? descriptionError : undefined}
              >
                <Input
                  value={description}
                  placeholder="Allows SSH access to developers"
                  onChange={({ detail }) => setDescription(detail.value)}
                />
              </FormField>
              <FormField label="VPC" info={<InfoLink topic="VPC" />} controlId="security-group-vpc">
                <VpcSelect
                  controlId="security-group-vpc"
                  selectedVpcId={vpcId}
                  selectDefault
                  onChange={onVpcChange}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Inbound rules" />}>
                Inbound rules
              </Header>
            }
          >
            <RulesEditor
              direction="inbound"
              drafts={inboundRules}
              onChange={setInboundRules}
              showErrors={hasSubmitted}
              showRuleIds={false}
              vpcId={vpcId ?? undefined}
              empty="This security group has no inbound rules."
            />
          </Container>
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Outbound rules" />}>
                Outbound rules
              </Header>
            }
          >
            <RulesEditor
              direction="outbound"
              drafts={outboundRules}
              onChange={setOutboundRules}
              showErrors={hasSubmitted}
              showRuleIds={false}
              vpcId={vpcId ?? undefined}
              empty="This security group has no outbound rules."
            />
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="A tag is a label that you assign to an AWS resource. Each tag consists of a key and an optional value. You can use tags to search and filter your resources or track your AWS costs."
              >
                Tags - <i>optional</i>
              </Header>
            }
          >
            <TagsEditor
              tags={tags}
              keyErrors={hasSubmitted ? tagErrors : {}}
              additionalInfo={(remaining) => `You can add up to ${remaining} more tags`}
              onChange={setTags}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
