import { lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { Breadcrumb, RouteParams, ServiceDefinition } from '../types';
import { SQS_BASE_PATH, sqsPaths } from './sqs-paths';

const QueueListPage = lazy(async () => ({
  default: (await import('./QueueListPage')).QueueListPage,
}));
const QueueDetailPage = lazy(async () => ({
  default: (await import('./QueueDetailPage')).QueueDetailPage,
}));
const CreateQueuePage = lazy(async () => ({
  default: (await import('./queue-form/CreateQueuePage')).CreateQueuePage,
}));
const EditQueuePage = lazy(async () => ({
  default: (await import('./queue-form/EditQueuePage')).EditQueuePage,
}));
const SendReceivePage = lazy(async () => ({
  default: (await import('./send-receive/SendReceivePage')).SendReceivePage,
}));
const SubscribeToTopicPage = lazy(async () => ({
  default: (await import('./sns-subscriptions/SubscribeToTopicPage')).SubscribeToTopicPage,
}));
const ConfigureLambdaTriggerPage = lazy(async () => ({
  default: (await import('./lambda-triggers/ConfigureLambdaTriggerPage'))
    .ConfigureLambdaTriggerPage,
}));
const StartRedrivePage = lazy(async () => ({
  default: (await import('./redrive/StartRedrivePage')).StartRedrivePage,
}));

const QUEUES_BREADCRUMB: Breadcrumb = { text: 'Queues', href: sqsPaths.queues };

function queueBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const queueName = params.name ?? '';
  return [QUEUES_BREADCRUMB, { text: queueName, href: sqsPaths.queue(queueName) }];
}

export const sqsService: ServiceDefinition = {
  id: 'sqs',
  name: 'SQS',
  fullName: 'Amazon SQS',
  documentTitleName: 'Simple Queue Service',
  description: 'SQS Managed Message Queues',
  category: 'Application Integration',
  icon: SERVICE_ICONS.sqs,
  basePath: SQS_BASE_PATH,
  homePath: sqsPaths.queues,
  navItems: [{ type: 'divider' }, { type: 'link', text: 'Queues', href: sqsPaths.queues }],
  routes: [
    {
      path: sqsPaths.queues,
      component: QueueListPage,
      pageTitle: () => 'Queues',
      breadcrumbs: () => [QUEUES_BREADCRUMB],
    },
    {
      path: sqsPaths.createQueue,
      component: CreateQueuePage,
      pageTitle: () => 'Create queue',
      breadcrumbs: () => [QUEUES_BREADCRUMB, { text: 'Create queue', href: sqsPaths.createQueue }],
    },
    {
      path: sqsPaths.queuePattern,
      component: QueueDetailPage,
      pageTitle: () => 'Queue details',
      breadcrumbs: queueBreadcrumbs,
    },
    {
      path: sqsPaths.editQueuePattern,
      component: EditQueuePage,
      pageTitle: () => 'Edit queue',
      breadcrumbs: (params) => [
        ...queueBreadcrumbs(params),
        { text: 'Edit', href: sqsPaths.editQueue(params.name ?? '') },
      ],
    },
    {
      path: sqsPaths.sendReceivePattern,
      component: SendReceivePage,
      pageTitle: () => 'Send and receive messages',
      breadcrumbs: (params) => [
        ...queueBreadcrumbs(params),
        { text: 'Send and receive messages', href: sqsPaths.sendReceive(params.name ?? '') },
      ],
    },
    {
      path: sqsPaths.subscribeToTopicPattern,
      component: SubscribeToTopicPage,
      pageTitle: () => 'Subscribe to Amazon SNS topic',
      breadcrumbs: (params) => [
        ...queueBreadcrumbs(params),
        {
          text: 'Subscribe to Amazon SNS topic',
          href: sqsPaths.subscribeToTopic(params.name ?? ''),
        },
      ],
      closesNavigation: true,
    },
    {
      path: sqsPaths.configureLambdaTriggerPattern,
      component: ConfigureLambdaTriggerPage,
      pageTitle: () => 'Configure Lambda function trigger',
      breadcrumbs: (params) => [
        ...queueBreadcrumbs(params),
        {
          text: 'Configure Lambda function trigger',
          href: sqsPaths.configureLambdaTrigger(params.name ?? ''),
        },
      ],
      closesNavigation: true,
    },
    {
      path: sqsPaths.startRedrivePattern,
      component: StartRedrivePage,
      pageTitle: () => 'Dead-letter queue redrive',
      breadcrumbs: (params) => [
        ...queueBreadcrumbs(params),
        { text: 'Dead-letter queue redrive', href: sqsPaths.startRedrive(params.name ?? '') },
      ],
      closesNavigation: true,
    },
  ],
};
