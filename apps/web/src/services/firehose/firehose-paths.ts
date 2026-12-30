export const FIREHOSE_BASE_PATH = '/firehose';

const LIST_PATH = `${FIREHOSE_BASE_PATH}/streams`;
const CREATE_PATH = `${LIST_PATH}/create`;

/** The query parameter of the create page that chooses a Kinesis data stream as the source. */
export const SOURCE_STREAM_PARAMETER = 'sourceStream';

export const firehosePaths = {
  streams: LIST_PATH,
  createStream: CREATE_PATH,
  createFromDataStream: (streamName: string) =>
    `${CREATE_PATH}?${SOURCE_STREAM_PARAMETER}=${encodeURIComponent(streamName)}`,
};
