# Amazon VPC gateways and shared network resources

The pages next to the ones in `vpc.md`: NAT gateways first, then the other gateways and shared resources as they are added. All of them are built without a capture, from console conventions and the AWS documentation. The shared chrome, the resource IDs as links and "Manage tags" are described in `vpc.md`.

## What the pages share

- **List:** a `ResourceTable` with single selection, "Find `<resources>`" search over the IDs, names, states and tags, an "Actions" menu and the primary button "Create `<resource>`". Actions that a resource cannot take stay in the menu, disabled with the reason.
- **Create page:** the container "`<Resource>` settings", the container "Tags", "Cancel" and "Create `<resource>`". Fields are checked on submit and show their message under the field. A name goes into the `Name` tag. After a success the page opens the new resource.
- **Details page:** H1 is the ID, "Actions" on the right, the container "Details", then tabs. An unknown ID shows "`<Resource>` not found" with "Back to `<list>`".
- **Delete:** typed confirmation, "delete".

## NAT gateways

### List

- H1 "NAT gateways", columns: Name, NAT gateway ID, Connectivity type, State, State message, Primary public IPv4 address, Primary private IPv4 address, Primary network interface ID, VPC, Subnet, Created, Deleted.
- Actions: "Edit secondary IP address associations", "Manage tags", "Delete NAT gateway". Editing needs the state Available; a deleting, deleted or failed gateway cannot be deleted.
- The delete dialog says that routes to the gateway stop working and, for a public gateway, that its Elastic IP addresses stay allocated.
- A deleted gateway stays in the list with the state "Deleted".

### Create NAT gateway

- "Name - optional", "Subnet", "Connectivity type" ("Public", "Private").
- Public: "Elastic IP allocation ID" lists the addresses nothing uses, with the button "Allocate Elastic IP", which allocates one and selects it. "Additional settings" holds "Secondary Elastic IP allocation ID - optional".
- Private: "Primary private IPv4 address - optional". The address must be in the subnet's range, outside the first four addresses and the last one, which AWS keeps.
- Messages: "Select a subnet.", "Select an Elastic IP or allocate one.", "Enter an IPv4 address such as 10.0.0.10."
- Left out: the availability mode "Regional", and secondary private addresses at creation (the edit page adds them afterwards).

### Details

- Details: NAT gateway ID, Connectivity type, State, State message, VPC, Subnet, Primary public IPv4 address (opens the Elastic IP), Primary private IPv4 address, Primary network interface ID, Created, Deleted.
- Tab "Secondary IPv4 addresses": Private IPv4 address, Public IPv4 address, Allocation ID, Association ID, Network interface ID, Status, Failure message, with the button "Edit secondary IP address associations".
- Tab "Monitoring": a graph for each `AWS/NATGateway` metric, with the time range and refresh controls of the other Monitoring tabs.
- Tab "Tags".

### Edit secondary IP address associations

- The current secondary addresses with "Remove". After a removal, "Maximum drain duration - optional" takes 1 to 4000 seconds (default 350).
- "Add a secondary address": an Elastic IP for a public gateway; for a private one "Do not add an address", "Auto-assign an address of the subnet" or "Enter an address".
- One save either removes or adds, because a gateway takes no new address while one drains. The add section says why it is closed: a removal waits to be saved, an address is changing, or the gateway has its maximum (2 addresses for a public gateway, 8 for a private one, the primary included).

### Emulator behaviour

- `AvailabilityMode=regional` and secondary private addresses at creation answer 501.
- The primary address cannot be disassociated.
- The gateway's network interface is not listed and cannot be described, so Playground shows its ID as text.
- An available gateway publishes its metrics every minute, and every value is 0: nothing in the emulator sends traffic through a gateway.
