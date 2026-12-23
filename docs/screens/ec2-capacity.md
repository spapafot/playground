# EC2 capacity screen specs

Capacity Reservations and Capacity Blocks. Shared chrome, routes and cross-area emulator facts are in `ec2.md`; `docs/service-coverage/ec2.md` records what is built. Labels are verbatim from the real console unless marked "(convention)".

## Captures used

None for Capacity Reservations. The section is **built without a capture**: the terms come from the EC2 User Guide and the API, the layout from the console's conventions.

## Capacity Reservations (`/ec2/capacity-reservations`, convention)

### List

- Full-page table, header `Capacity Reservations` with the counter `(n)` and Info. Actions in order: refresh icon, `Actions`, `Purchase Capacity Blocks for ML`, primary `Create Capacity Reservation`.
- Single selection. Columns: `Name` · `Capacity Reservation ID` (link) · `Reservation type` (`On-Demand`, `Capacity Block`, `Interruptible`) · `State` · `Instance type` · `Total capacity` · `Available capacity` · `Availability Zone` · `Platform` · `Tenancy` · `Instance eligibility` (`Open`, `Targeted`) · `Start date` · `End date` (`Manually` without one) · `Capacity Reservation Fleet ID`.
- Sorted by name. Reservations without a name follow, the newest first, because cancelled reservations stay in the list.
- Empty state: `No Capacity Reservations`, "You do not have any Capacity Reservations in this Region."
- `Actions` (also on the detail page), each enabled only when the reservation allows it: `Modify Capacity Reservation` · `Split Capacity Reservation` · `Move capacity` · `Manage interruptible capacity` · `Cancel Capacity Reservation` · `Manage tags`. A Capacity Block and an interruptible reservation allow only `Manage tags`.

### Details (`/ec2/capacity-reservations/:capacityReservationId`)

- h1 the ID. `Capacity Reservation details`: Capacity Reservation ID · Name · State · Reservation type · Instance type · Platform · Availability Zone (with the zone ID) · Tenancy · Instance eligibility · Start date · End date · Commitment ends · Created · Capacity Block ID · Capacity Reservation Fleet ID · Capacity Reservation ARN.
- `Capacity`: Total capacity · Available capacity · Used capacity · `Interruptible capacity` (`<n> in <link>`; on the interruptible reservation itself `Source Capacity Reservation`), then a progress bar `Capacity in use` with "`<used>` of `<total>` instances".
- `Instances`: Name · Instance ID (link) · Instance state · Launch time, for the instances that use the reservation. `Tags` with `Manage tags`.
- Not found: `Capacity Reservation not found`.

### Dialogs

| Dialog                          | Fields and rules                                                                                                                                                                                                                                                                      |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Modify Capacity Reservation`   | `Total capacity` (not below what is in use), `Capacity Reservation ends` (`Manually`, `At a specific time`), `Instance eligibility` (fixed while instances use the reservation). `Save` sends only what changed                                                                       |
| `Split Capacity Reservation`    | `Quantity to split` (at least one instance stays in the source), `Tags of the new Capacity Reservation`. Confirm `Split`                                                                                                                                                              |
| `Move capacity`                 | `Destination Capacity Reservation` (only active ones with the same instance type, platform, Availability Zone, tenancy and end type), `Quantity to move`. Confirm `Move`                                                                                                              |
| `Manage interruptible capacity` | `Interruptible instances`: the capacity that an interruptible reservation holds. 0 takes all of it back                                                                                                                                                                               |
| `Cancel Capacity Reservation`   | Confirm `Cancel Capacity Reservation`, dismiss `Keep`. Running instances keep running. Inside a commitment the dialog asks for a quote first (`Get cancellation quote`: Quote ID, Quote expires, Committed instances, Charged hours, Charges end), and cancelling accepts its charges |

### Create Capacity Reservation (`/create`)

- `Instance details`: `Instance type` (searchable), `Platform` (default `Linux/UNIX`), `Availability Zone` (only zones that offer the type), `Tenancy` (`Default`, `Dedicated`), `Total capacity` (1 to 1,000, default 1).
- `Reservation details`: `Capacity Reservation starts` (`Immediately`, `At a specific time`), `Capacity Reservation ends` (`Manually`, `At a specific time`), `Instance eligibility` (`Open`, `Targeted`). A future start needs `Start date and time` (5 to 120 days ahead) and `Commitment duration (days)` (at least 14), and allows only `Targeted`. An end date must lie after the commitment.
- `Tags - optional`. Buttons `Cancel`, `Create`. Flash `Successfully created Capacity Reservation <id>`.

### Purchase Capacity Blocks for ML (`/purchase-capacity-block`)

- `Capacity attributes`: `Instance type` (the accelerated types that AWS sells as blocks: P4d, P4de, P5, P6 and Trn families), `Total capacity` (1 to 64), `Duration (days)` (1 to 14, or a multiple of 7 up to 182), `Earliest start date and time - optional`. Button `Find Capacity Blocks`.
- `Recommended Capacity Blocks`: the ten earliest offerings with Start date, End date, Availability Zone, Total capacity and Upfront price; single selection.
- `Capacity Block details`: `Platform`, `Tags - optional`. Primary `Purchase Capacity Block` opens a dialog that says the block cannot be changed or cancelled and asks to type `confirm`.

### Left out

- Capacity Reservation Fleets: the console has no page for them, they are made with the CLI. The reservations of a fleet are listed with its ID.
- Sharing with other accounts and billing assignment (the emulator has one account), and changing the start date of a future-dated reservation (needs a quote that the emulator cannot create).

### Emulator behaviour

- An open reservation takes matching instances without a target. The preference `capacity-reservations-only` is stored but not enforced. A stopped instance keeps its place.
- A launch into a reservation of another type, platform, zone or tenancy, or with too few free places, always answers `ReservationCapacityExceeded`. Without a subnet the instance goes to the zone of its reservation. The market type `interruptible-capacity-reservation` without a target is accepted and takes any open reservation, and a Spot Instance can name a reservation: the launch form allows neither. The reservation settings of an instance change only while it is stopped.
- ModifyCapacityReservation refuses a total below the used capacity and a change of eligibility while in use. Cancelling works while in use: the instances keep running without the reservation. Cancelled reservations stay listed.
- CreateCapacityReservationBySplitting keeps at least one instance in the source. MoveCapacityReservationInstances may empty it to 0.
- Future-dated reservations are `scheduled` after a short `assessing`. Inside the commitment a cancellation needs CreateCapacityReservationCancellationQuote. CreateCapacityReservationDateChangeQuote is a stub (501).
- A zone that does not offer the type is accepted, so the form offers only the zones that have it. The placement group of a reservation never validates.
- CreateInterruptibleCapacityReservationAllocation moves capacity to a second reservation (`Interruptible`) within seconds; the update call returns it, and 0 ends the allocation. No instance is interrupted: one that runs in the reservation keeps running without it.
- Capacity Blocks: the emulator sells blocks for every instance type. A purchased block is `payment-pending`, then `scheduled`, then `active`, and cannot be modified or cancelled. The purchase takes tags for the block only, so Playground tags its reservation afterwards. Launches into a block work, also before it starts, and do not lower its available capacity.
