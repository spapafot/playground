export const SQS_BASE_PATH = '/sqs';

const QUEUES_PATH = `${SQS_BASE_PATH}/queues`;
export const QUEUE_TAB_SEARCH_PARAM = 'tab';

/** Queue page tabs that other pages return to. */
export type QueueTabId = 'sns-subscriptions' | 'lambda-triggers' | 'redrive-tasks';

function queuePath(queueName: string): string {
  return `${QUEUES_PATH}/${encodeURIComponent(queueName)}`;
}

export const sqsPaths = {
  queues: QUEUES_PATH,
  // "create" is not a valid target for the :name routes; register this pattern before them.
  createQueue: `${QUEUES_PATH}/create`,
  queuePattern: `${QUEUES_PATH}/:name`,
  editQueuePattern: `${QUEUES_PATH}/:name/edit`,
  sendReceivePattern: `${QUEUES_PATH}/:name/send-receive`,
  subscribeToTopicPattern: `${QUEUES_PATH}/:name/subscribe-to-sns-topic`,
  configureLambdaTriggerPattern: `${QUEUES_PATH}/:name/configure-lambda-trigger`,
  startRedrivePattern: `${QUEUES_PATH}/:name/dlq-redrive`,
  queue: queuePath,
  /** The queue page with one of its tabs open. */
  queueTab: (queueName: string, tab: QueueTabId) =>
    `${queuePath(queueName)}?${new URLSearchParams({ [QUEUE_TAB_SEARCH_PARAM]: tab }).toString()}`,
  editQueue: (queueName: string) => `${queuePath(queueName)}/edit`,
  sendReceive: (queueName: string) => `${queuePath(queueName)}/send-receive`,
  subscribeToTopic: (queueName: string) => `${queuePath(queueName)}/subscribe-to-sns-topic`,
  configureLambdaTrigger: (queueName: string) => `${queuePath(queueName)}/configure-lambda-trigger`,
  startRedrive: (queueName: string) => `${queuePath(queueName)}/dlq-redrive`,
};
