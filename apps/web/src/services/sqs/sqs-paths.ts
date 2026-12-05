export const SQS_BASE_PATH = '/sqs';

const QUEUES_PATH = `${SQS_BASE_PATH}/queues`;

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
  queue: queuePath,
  editQueue: (queueName: string) => `${queuePath(queueName)}/edit`,
  sendReceive: (queueName: string) => `${queuePath(queueName)}/send-receive`,
};
