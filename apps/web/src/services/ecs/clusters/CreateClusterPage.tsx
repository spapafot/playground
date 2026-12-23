import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { focusInvalidField } from '../../../components/focus-invalid-field';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { toTagMap, validateTags, type TagDraft } from '../../../utils/tags';
import { ecsPaths } from '../ecs-paths';
import {
  CLUSTER_NAME_CONSTRAINT,
  DEFAULT_CLUSTER_SETTINGS,
  toClusterSettingsInput,
  validateClusterName,
  validateDefaultNamespace,
  validateExecuteCommandLogging,
  type ClusterSettingsValues,
} from './cluster-form-model';
import { generateResourceName } from './clusters-format';
import { useCreateCluster } from './clusters-queries';
import {
  EncryptionSection,
  MonitoringSection,
  ServiceConnectDefaultsSection,
} from './ClusterSettingsSections';
import { TagsSection } from './TagsSection';

const FARGATE_ONLY = 'fargate';
const NAME_TAKEN_CODE = 'ClusterAlreadyExistsException';

/**
 * Create cluster as captured, with "Fargate only": the other two tiles need Auto Scaling groups
 * and container instances. Gateways are left out.
 */
export function CreateClusterPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createCluster = useCreateCluster();
  const [clusterName, setClusterName] = useState(generateResourceName);
  const [settings, setSettings] = useState<ClusterSettingsValues>(DEFAULT_CLUSTER_SETTINGS);
  const [tags, setTags] = useState<TagDraft[]>([]);
  // Errors stay hidden until the first submit, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const isNameTaken =
    createCluster.error?.code === NAME_TAKEN_CODE &&
    createCluster.variables?.clusterName === clusterName;
  const nameError = isNameTaken
    ? `A cluster named ${clusterName} already exists.`
    : hasSubmitted
      ? validateClusterName(clusterName)
      : null;
  const loggingError = hasSubmitted ? validateExecuteCommandLogging(settings) : null;
  const namespaceError = hasSubmitted ? validateDefaultNamespace(settings) : null;
  const tagErrors = hasSubmitted ? validateTags(tags) : [];

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const form = event.currentTarget;
    setHasSubmitted(true);
    if (
      validateClusterName(clusterName) !== null ||
      validateExecuteCommandLogging(settings) !== null ||
      validateDefaultNamespace(settings) !== null ||
      validateTags(tags).some((message) => message !== null)
    ) {
      return;
    }
    const input = {
      clusterName,
      ...toClusterSettingsInput(settings),
      tags: toTagMap(tags),
    };
    createCluster.mutate(input, {
      onSuccess: (cluster) => {
        notify({
          type: 'success',
          content: `Cluster ${cluster.clusterName} has been created successfully.`,
        });
        navigate(ecsPaths.cluster(cluster.clusterName));
      },
      onError: (error) => {
        if (error.code === NAME_TAKEN_CODE) focusInvalidField(form);
        else reportError(error, 'Failed to create cluster');
      },
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header
            variant="h1"
            info={<InfoLink topic="Create cluster" />}
            description="An Amazon ECS cluster groups together tasks, and services, and allows for shared capacity and common configurations. All of your tasks, services, and capacity must belong to a cluster."
          >
            Create cluster
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create"
            isSubmitting={createCluster.isPending}
            onCancel={() => navigate(ecsPaths.clusters)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Cluster configuration</Header>}>
            <FormField
              label="Cluster name"
              constraintText={CLUSTER_NAME_CONSTRAINT}
              errorText={nameError ?? undefined}
            >
              <Input
                value={clusterName}
                ariaLabel="Cluster name"
                placeholder="DevCluster"
                invalid={nameError !== null}
                onChange={({ detail }) => setClusterName(detail.value)}
              />
            </FormField>
          </Container>
          <ServiceConnectDefaultsSection
            values={settings}
            namespaceError={namespaceError}
            onChange={(changes) => setSettings((current) => ({ ...current, ...changes }))}
          />
          <ExpandableSection
            variant="container"
            defaultExpanded
            headerText={
              <>
                Infrastructure - <i>advanced</i>
              </>
            }
            headerInfo={<InfoLink topic="Infrastructure" />}
            headerDescription="Configure the manner of obtaining compute resources that will be used to host your application."
          >
            <FormField
              label="Select a method of obtaining compute capacity"
              description="Your cluster is automatically configured for AWS Fargate (serverless), but you may choose to add Amazon EC2 instances (servers)."
              stretch
            >
              <Tiles
                ariaLabel="Select a method of obtaining compute capacity"
                value={FARGATE_ONLY}
                columns={3}
                items={[
                  {
                    value: FARGATE_ONLY,
                    label: 'Fargate only',
                    description:
                      "Serverless - you don't think about creating or managing servers. Great for most common workloads.",
                  },
                ]}
              />
            </FormField>
          </ExpandableSection>
          <MonitoringSection
            values={settings}
            loggingError={loggingError}
            onChange={(changes) => setSettings((current) => ({ ...current, ...changes }))}
          />
          <EncryptionSection
            values={settings}
            onChange={(changes) => setSettings((current) => ({ ...current, ...changes }))}
          />
          <TagsSection
            description="Tags help you to identify and organize your clusters."
            tags={tags}
            keyErrors={tagErrors}
            onChange={setTags}
          />
        </SpaceBetween>
      </Form>
    </form>
  );
}
