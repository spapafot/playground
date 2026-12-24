import { EC2_BASE_PATH } from '../ec2-paths';

const CAPACITY_RESERVATIONS_PATH = `${EC2_BASE_PATH}/capacity-reservations`;

export const capacityReservationPaths = {
  list: CAPACITY_RESERVATIONS_PATH,
  create: `${CAPACITY_RESERVATIONS_PATH}/create`,
  purchaseBlock: `${CAPACITY_RESERVATIONS_PATH}/purchase-capacity-block`,
  detailPattern: `${CAPACITY_RESERVATIONS_PATH}/:capacityReservationId`,
  detail: (capacityReservationId: string) =>
    `${CAPACITY_RESERVATIONS_PATH}/${encodeURIComponent(capacityReservationId)}`,
};
