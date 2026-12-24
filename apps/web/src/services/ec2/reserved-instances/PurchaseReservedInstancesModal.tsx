import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import DatePicker from '@cloudscape-design/components/date-picker';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { useNotifications } from '../../../shell/notifications';
import { DATE_LOCALE } from '../../../utils/date-locale';
import { runEach } from '../security-groups/run-each';
import { NO_BILLING_TEXT } from '../shared/no-billing';
import { wholeNumberError } from '../shared/whole-number';
import { OFFERING_COLUMNS } from './offering-columns';
import { OfferingSearchForm } from './OfferingSearchForm';
import { reservedInstancesApi } from './reserved-instances-api';
import { useOfferingSearch, useReservedInstancesChange } from './reserved-instances-queries';
import {
  describeOffering,
  formatPrice,
  MAX_INSTANCES,
  orderDateError,
  toPurchaseTime,
} from './reserved-instances-rules';
import type { ReservedInstancesOffering } from './reserved-instances-types';

interface CartLine {
  offering: ReservedInstancesOffering;
  quantity: number;
  /** YYYY-MM-DD to queue the purchase for, empty for now. */
  orderOn: string;
  /** Why the last order of this line failed. */
  error: string | null;
}

function countLabel(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

/** EC2 queues regional purchases only. */
function canQueue({ offering }: CartLine): boolean {
  return offering.scope === 'Region';
}

function orderLines(lines: readonly CartLine[]) {
  return runEach(lines, (line) =>
    reservedInstancesApi.purchase({
      offeringId: line.offering.offeringId,
      instanceCount: line.quantity,
      purchaseTime: line.orderOn ? toPurchaseTime(line.orderOn) : undefined,
    }),
  );
}

interface CartProps {
  lines: readonly CartLine[];
  showErrors: boolean;
  onChange: (lines: CartLine[]) => void;
}

function Cart({ lines, showErrors, onChange }: CartProps) {
  const dueNow = lines
    .filter((line) => line.orderOn === '')
    .reduce((sum, line) => sum + line.offering.fixedPrice * line.quantity, 0);
  const currency = lines[0]?.offering.currencyCode ?? null;

  function setOrderOn(target: CartLine, orderOn: string): void {
    onChange(lines.map((line) => (line === target ? { ...line, orderOn } : line)));
  }

  return (
    <SpaceBetween size="m">
      {lines
        .filter((line) => line.error)
        .map((line) => (
          <Alert key={line.offering.offeringId} type="error">
            {describeOffering(line.offering)}: {line.error}
          </Alert>
        ))}
      <Table
        variant="embedded"
        items={[...lines]}
        trackBy={(line) => line.offering.offeringId}
        header={<Header variant="h3">Shopping cart</Header>}
        columnDefinitions={[
          {
            id: 'offering',
            header: 'Reserved Instances',
            cell: (line) => describeOffering(line.offering),
            isRowHeader: true,
          },
          { id: 'quantity', header: 'Quantity', cell: (line) => line.quantity },
          {
            id: 'upfront',
            header: 'Upfront price',
            cell: ({ offering, quantity }) =>
              formatPrice(offering.fixedPrice * quantity, offering.currencyCode),
          },
          {
            id: 'hourly',
            header: 'Hourly rate',
            cell: ({ offering, quantity }) =>
              formatPrice(offering.hourlyPrice * quantity, offering.currencyCode),
          },
          {
            id: 'orderOn',
            header: 'Order on',
            cell: (line) =>
              canQueue(line) ? (
                <FormField errorText={showErrors ? orderDateError(line.orderOn) : undefined}>
                  <DatePicker
                    locale={DATE_LOCALE}
                    value={line.orderOn}
                    placeholder="Now"
                    ariaLabel={`Order on, ${describeOffering(line.offering)}`}
                    openCalendarAriaLabel={() => 'Choose the date of the order'}
                    onChange={({ detail }) => setOrderOn(line, detail.value)}
                  />
                </FormField>
              ) : (
                'Now'
              ),
          },
          {
            id: 'remove',
            header: 'Actions',
            cell: (line) => (
              <Button
                variant="inline-link"
                ariaLabel={`Remove ${describeOffering(line.offering)}`}
                onClick={() => onChange(lines.filter((other) => other !== line))}
              >
                Remove
              </Button>
            ),
          },
        ]}
        empty={
          <EmptyState title="No items" description="You currently have no items in your cart." />
        }
      />
      <Box>
        <Box variant="awsui-key-label">Total due now</Box>
        <Box>{formatPrice(dueNow, currency)}</Box>
      </Box>
      <Alert type="warning">
        {NO_BILLING_TEXT} A purchase cannot be removed until the emulator is reset. To queue a
        purchase, choose a date: it is queued until 00:00 UTC on that day, and you can delete it
        before then.
      </Alert>
    </SpaceBetween>
  );
}

/** Search for offerings, add them to the cart, then order the cart. Mount it only while open. */
export function PurchaseReservedInstancesModal({ onDismiss }: { onDismiss: () => void }) {
  const { notify } = useNotifications();
  const search = useOfferingSearch();
  const order = useReservedInstancesChange(orderLines);
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [cart, setCart] = useState<CartLine[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [hasOrdered, setHasOrdered] = useState(false);

  function addToCart(offering: ReservedInstancesOffering): void {
    const quantity = Number(quantities[offering.offeringId] ?? '1');
    const existing = cart.find((line) => line.offering.offeringId === offering.offeringId);
    setCart(
      existing
        ? cart.map((line) => (line === existing ? { ...line, quantity } : line))
        : [...cart, { offering, quantity, orderOn: '', error: null }],
    );
  }

  function orderAll(): void {
    setHasOrdered(true);
    if (cart.some((line) => orderDateError(line.orderOn) !== null)) return;
    order.mutate(cart, {
      onSuccess: ({ succeeded, failures }) => {
        const bought = succeeded.reduce((sum, line) => sum + line.quantity, 0);
        if (bought > 0) {
          notify({
            type: 'success',
            content: `Successfully ordered ${countLabel(bought, 'Reserved Instance')}`,
          });
        }
        if (failures.length === 0) onDismiss();
        else setCart(failures.map(({ item, error }) => ({ ...item, error: error.message })));
      },
    });
  }

  const searchStep = (
    <SpaceBetween size="l">
      <Box>
        To find a Reserved Instance offering, specify the offering details and choose Search. Enter
        the quantity that you want, choose Add to cart, and then View cart.
      </Box>
      <OfferingSearchForm search={search} submitLabel="Search" />
      {search.data && (
        <Table
          variant="embedded"
          items={search.data}
          trackBy="offeringId"
          header={
            <Header variant="h3" counter={`(${search.data.length})`}>
              Offerings
            </Header>
          }
          columnDefinitions={[
            ...OFFERING_COLUMNS,
            {
              id: 'quantity',
              header: 'Desired quantity',
              cell: (offering) => (
                <Input
                  type="number"
                  inputMode="numeric"
                  ariaLabel={`Desired quantity, ${describeOffering(offering)}`}
                  value={quantities[offering.offeringId] ?? '1'}
                  invalid={
                    wholeNumberError(quantities[offering.offeringId] ?? '1', 1, MAX_INSTANCES) !==
                    null
                  }
                  onChange={({ detail }) =>
                    setQuantities({ ...quantities, [offering.offeringId]: detail.value })
                  }
                />
              ),
              minWidth: 120,
            },
            {
              id: 'add',
              header: 'Actions',
              cell: (offering) => {
                const isAdded = cart.some(
                  (line) => line.offering.offeringId === offering.offeringId,
                );
                return (
                  <Button
                    variant="inline-link"
                    ariaLabel={`${isAdded ? 'Update' : 'Add'} ${describeOffering(offering)}`}
                    disabled={
                      wholeNumberError(quantities[offering.offeringId] ?? '1', 1, MAX_INSTANCES) !==
                      null
                    }
                    onClick={() => addToCart(offering)}
                  >
                    {isAdded ? 'Update cart' : 'Add to cart'}
                  </Button>
                );
              },
              minWidth: 120,
            },
          ]}
          empty={
            <EmptyState
              title="No offerings"
              description="No Reserved Instances match these details."
            />
          }
        />
      )}
    </SpaceBetween>
  );

  return (
    <Modal
      visible
      size="max"
      header="Purchase Reserved Instances"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs" alignItems="center">
            <Box color="text-body-secondary">
              {cart.length === 0
                ? 'You currently have no items in your cart.'
                : `You currently have ${countLabel(cart.length, 'item')} in your cart.`}
            </Box>
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            {isCartOpen ? (
              <SpaceBetween direction="horizontal" size="xs">
                <Button onClick={() => setIsCartOpen(false)}>Back to search</Button>
                <Button
                  variant="primary"
                  loading={order.isPending}
                  disabled={cart.length === 0}
                  onClick={orderAll}
                >
                  Order all
                </Button>
              </SpaceBetween>
            ) : (
              <Button
                variant="primary"
                disabled={cart.length === 0}
                onClick={() => setIsCartOpen(true)}
              >
                View cart
              </Button>
            )}
          </SpaceBetween>
        </Box>
      }
    >
      <div hidden={isCartOpen}>{searchStep}</div>
      {isCartOpen && <Cart lines={cart} showErrors={hasOrdered} onChange={setCart} />}
    </Modal>
  );
}
