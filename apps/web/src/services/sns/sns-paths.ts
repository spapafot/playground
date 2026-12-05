export const SNS_BASE_PATH = '/sns';

const TOPICS_PATH = `${SNS_BASE_PATH}/topics`;
const SUBSCRIPTIONS_PATH = `${SNS_BASE_PATH}/subscriptions`;
export const TOPIC_ARN_SEARCH_PARAM = 'topicArn';

// Topics and subscriptions are addressed by ARN, as in the console; ARNs hold colons.
function topicPath(topicArn: string): string {
  return `${TOPICS_PATH}/${encodeURIComponent(topicArn)}`;
}

function subscriptionPath(subscriptionArn: string): string {
  return `${SUBSCRIPTIONS_PATH}/${encodeURIComponent(subscriptionArn)}`;
}

export const snsPaths = {
  topics: TOPICS_PATH,
  // "create" is not a valid target for the :arn routes; register these patterns before them.
  createTopic: `${TOPICS_PATH}/create`,
  topicPattern: `${TOPICS_PATH}/:arn`,
  editTopicPattern: `${TOPICS_PATH}/:arn/edit`,
  publishPattern: `${TOPICS_PATH}/:arn/publish`,
  subscriptions: SUBSCRIPTIONS_PATH,
  createSubscriptionPattern: `${SUBSCRIPTIONS_PATH}/create`,
  subscriptionPattern: `${SUBSCRIPTIONS_PATH}/:arn`,
  editSubscriptionPattern: `${SUBSCRIPTIONS_PATH}/:arn/edit`,
  topic: topicPath,
  editTopic: (topicArn: string) => `${topicPath(topicArn)}/edit`,
  publish: (topicArn: string) => `${topicPath(topicArn)}/publish`,
  subscription: subscriptionPath,
  editSubscription: (subscriptionArn: string) => `${subscriptionPath(subscriptionArn)}/edit`,
  /** Create subscription, with the Topic ARN prefilled when one is given. */
  createSubscription: (topicArn?: string) =>
    topicArn
      ? `${SUBSCRIPTIONS_PATH}/create?${TOPIC_ARN_SEARCH_PARAM}=${encodeURIComponent(topicArn)}`
      : `${SUBSCRIPTIONS_PATH}/create`,
};
