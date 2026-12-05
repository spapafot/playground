import { lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { Breadcrumb, RouteParams, ServiceDefinition } from '../types';
import { subscriptionIdFromArn, topicNameFromArn } from './sns-format';
import { SNS_BASE_PATH, snsPaths } from './sns-paths';

const TopicListPage = lazy(async () => ({
  default: (await import('./topics/TopicListPage')).TopicListPage,
}));
const TopicDetailPage = lazy(async () => ({
  default: (await import('./topics/TopicDetailPage')).TopicDetailPage,
}));
const CreateTopicPage = lazy(async () => ({
  default: (await import('./topic-form/CreateTopicPage')).CreateTopicPage,
}));
const EditTopicPage = lazy(async () => ({
  default: (await import('./topic-form/EditTopicPage')).EditTopicPage,
}));
const PublishMessagePage = lazy(async () => ({
  default: (await import('./publish/PublishMessagePage')).PublishMessagePage,
}));
const SubscriptionListPage = lazy(async () => ({
  default: (await import('./subscriptions/SubscriptionListPage')).SubscriptionListPage,
}));
const SubscriptionDetailPage = lazy(async () => ({
  default: (await import('./subscriptions/SubscriptionDetailPage')).SubscriptionDetailPage,
}));
const CreateSubscriptionPage = lazy(async () => ({
  default: (await import('./subscription-form/CreateSubscriptionPage')).CreateSubscriptionPage,
}));
const EditSubscriptionPage = lazy(async () => ({
  default: (await import('./subscription-form/EditSubscriptionPage')).EditSubscriptionPage,
}));

const TOPICS_TITLE = 'Topics';
const SUBSCRIPTIONS_TITLE = 'Subscriptions';
const TOPICS_BREADCRUMB: Breadcrumb = { text: TOPICS_TITLE, href: snsPaths.topics };
const SUBSCRIPTIONS_BREADCRUMB: Breadcrumb = {
  text: SUBSCRIPTIONS_TITLE,
  href: snsPaths.subscriptions,
};

function routeArn(params: RouteParams): string {
  return params.arn ?? '';
}

function topicName(params: RouteParams): string {
  return topicNameFromArn(routeArn(params));
}

function subscriptionId(params: RouteParams): string {
  return subscriptionIdFromArn(routeArn(params));
}

function topicBreadcrumbs(params: RouteParams): Breadcrumb[] {
  return [TOPICS_BREADCRUMB, { text: topicName(params), href: snsPaths.topic(routeArn(params)) }];
}

function subscriptionBreadcrumbs(params: RouteParams): Breadcrumb[] {
  return [
    SUBSCRIPTIONS_BREADCRUMB,
    { text: subscriptionId(params), href: snsPaths.subscription(routeArn(params)) },
  ];
}

export const snsService: ServiceDefinition = {
  id: 'sns',
  name: 'SNS',
  fullName: 'Amazon SNS',
  documentTitleName: 'Simple Notification Service',
  description: 'Managed message topics for Pub/Sub',
  category: 'Application Integration',
  icon: SERVICE_ICONS.sns,
  basePath: SNS_BASE_PATH,
  homePath: snsPaths.topics,
  navItems: [
    { type: 'divider' },
    { type: 'link', text: TOPICS_TITLE, href: snsPaths.topics },
    { type: 'link', text: SUBSCRIPTIONS_TITLE, href: snsPaths.subscriptions },
  ],
  routes: [
    {
      path: snsPaths.topics,
      component: TopicListPage,
      pageTitle: () => TOPICS_TITLE,
      breadcrumbs: () => [TOPICS_BREADCRUMB],
    },
    {
      path: snsPaths.createTopic,
      component: CreateTopicPage,
      pageTitle: () => `Create topic | ${TOPICS_TITLE}`,
      breadcrumbs: () => [TOPICS_BREADCRUMB, { text: 'Create topic', href: snsPaths.createTopic }],
      closesNavigation: true,
    },
    {
      path: snsPaths.topicPattern,
      component: TopicDetailPage,
      pageTitle: (params) => `${topicName(params)} | ${TOPICS_TITLE}`,
      breadcrumbs: topicBreadcrumbs,
    },
    {
      path: snsPaths.editTopicPattern,
      component: EditTopicPage,
      pageTitle: (params) => `Edit topic | ${topicName(params)} | ${TOPICS_TITLE}`,
      breadcrumbs: (params) => [
        ...topicBreadcrumbs(params),
        { text: 'Edit', href: snsPaths.editTopic(routeArn(params)) },
      ],
      closesNavigation: true,
    },
    {
      path: snsPaths.publishPattern,
      component: PublishMessagePage,
      pageTitle: (params) => `Publish message | ${topicName(params)} | ${TOPICS_TITLE}`,
      breadcrumbs: (params) => [
        ...topicBreadcrumbs(params),
        { text: 'Publish message', href: snsPaths.publish(routeArn(params)) },
      ],
      closesNavigation: true,
    },
    {
      path: snsPaths.subscriptions,
      component: SubscriptionListPage,
      pageTitle: () => SUBSCRIPTIONS_TITLE,
      breadcrumbs: () => [SUBSCRIPTIONS_BREADCRUMB],
    },
    {
      path: snsPaths.createSubscriptionPattern,
      component: CreateSubscriptionPage,
      pageTitle: () => `Create subscription | ${SUBSCRIPTIONS_TITLE}`,
      breadcrumbs: () => [
        SUBSCRIPTIONS_BREADCRUMB,
        { text: 'Create subscription', href: snsPaths.createSubscription() },
      ],
      closesNavigation: true,
    },
    {
      path: snsPaths.subscriptionPattern,
      component: SubscriptionDetailPage,
      pageTitle: (params) => `${subscriptionId(params)} | ${SUBSCRIPTIONS_TITLE}`,
      breadcrumbs: subscriptionBreadcrumbs,
    },
    {
      path: snsPaths.editSubscriptionPattern,
      component: EditSubscriptionPage,
      pageTitle: (params) =>
        `Edit subscription | ${subscriptionId(params)} | ${SUBSCRIPTIONS_TITLE}`,
      breadcrumbs: (params) => [
        ...subscriptionBreadcrumbs(params),
        { text: 'Edit', href: snsPaths.editSubscription(routeArn(params)) },
      ],
      closesNavigation: true,
    },
  ],
};
