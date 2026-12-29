export interface DataStream {
  name: string;
  arn: string;
  /** "CREATING", "DELETING", "ACTIVE" or "UPDATING". */
  status: string;
  /** "PROVISIONED" or "ON_DEMAND". */
  capacityMode: string | null;
}
