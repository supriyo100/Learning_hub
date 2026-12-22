## AWS networking: firewalls and gatekeepers

A firewall checks network traffic against rules and allows or blocks it. In AWS, the main building blocks are **subnets**, **security groups**, and **network ACLs (NACLs)**.

### 1. Subnets and subnet masks

A **subnet** is a range of IP addresses inside a VPC. Its **CIDR block** defines that range and determines how many addresses it contains.

For example, `10.0.1.0/24` is a subnet with 256 total IPv4 addresses (some are reserved by AWS). The `/24` is the prefix length: more bits for the prefix means a smaller subnet.

Subnets organize resources and help control where traffic can go. A subnet by itself is **not** a firewall.

### 2. Security groups

A **security group** is a virtual firewall attached to resources such as EC2 instances and some other AWS services.

- **Inbound rules** decide what traffic can reach the resource.
- **Outbound rules** decide what traffic the resource can send.
- Rules allow traffic; anything not allowed is blocked.
- Security groups are **stateful**: if a connection is allowed in one direction, return traffic for that connection is automatically allowed.

Example: allow inbound HTTPS on port `443` from the internet, while allowing outbound traffic as needed.

### 3. Network ACLs (NACLs)

A **network ACL** is a firewall applied to a **subnet**. It can control traffic entering and leaving that subnet.

- NACLs have **inbound and outbound rules**.
- Rules can **allow or deny** traffic.
- They are **stateless**: return traffic must be allowed separately.
- Rules are evaluated in **number order**, starting with the lowest number; the first matching rule applies.

### How they fit together

Traffic reaching a resource is checked by both the subnet’s NACL and the resource’s security group. Both must allow it. A simple way to remember the difference:

| Control | Applies to | Stateful? | Can deny explicitly? |
|---|---|---:|---:|
| Security group | Resource or network interface | Yes | No |
| NACL | Subnet | No | Yes |

Use security groups for the usual resource-level access rules. Use NACLs when you need subnet-wide rules, including explicit denies.

# Gateways, routers, and AWS networking

A **gateway** is a point where traffic moves between networks. In many everyday networks, the gateway is a router. It receives packets from one network, checks where they need to go, and forwards them toward another network.

A gateway does not automatically make a network “public.” Internet access also depends on routing, IP addresses, and firewall rules.

## Home network: router between the internet and your devices

Your home router connects your private home network to your internet provider. Devices usually have private IPv4 addresses, such as `192.168.1.25`. The router often uses **NAT** to let multiple devices share the router’s public IPv4 address when they connect to the internet.

```mermaid
flowchart LR
    Internet["Public internet<br/>Public IP addresses"] <-->|"Internet provider link"| Router["Home router<br/>Default gateway<br/>Often performs NAT and firewalling"]
    Router <-->|"Home LAN: 192.168.1.0/24"| Devices["Private devices<br/>192.168.1.25<br/>192.168.1.40"]
```

When a laptop sends traffic to a website, it first sends the packet to its **default gateway**: the home router. The router forwards the traffic toward the internet and keeps track of the connection so replies can get back to the laptop.

## AWS VPC: a virtual network with routes

An **Amazon VPC** is a logically isolated network in AWS. You choose its IPv4 address range, then divide that range into **subnets**.

An **internet gateway (IGW)** is an AWS-managed gateway attached to a VPC. It provides a path between the VPC and the public internet when routing and addressing are configured for it.

```mermaid
flowchart LR
    Internet["Public internet"] <-->|"Internet route"| IGW["Internet gateway (IGW)"]
    IGW <-->|"Attached to"| VPC["AWS VPC<br/>10.0.0.0/16"]
    VPC --> Public["Public subnet<br/>10.0.1.0/24"]
    VPC --> Private["Private subnet<br/>10.0.2.0/24"]
    Public --> PublicHost["Public-facing resource<br/>Public IPv4 or IPv6<br/>Security group rules"]
    Private --> PrivateHost["Private resource<br/>Private IP"]
```

A **public subnet** is a subnet whose associated route table has a route to the IGW. A resource in that subnet also needs a suitable public address and rules that allow the traffic. A route to the IGW alone does not make every resource reachable from the internet.

A **private subnet** typically has no direct route for inbound internet traffic through an IGW. It can still reach the internet for outbound IPv4 connections through a **NAT gateway** in a public subnet. NAT lets private resources initiate connections outward; it does not provide unsolicited inbound access to them.

## Cisco router: connecting separate networks

A Cisco router is a physical or virtual device that can connect different IP networks. It examines the destination IP address and uses its **routing table** to decide which interface or next hop should receive the packet.

```mermaid
flowchart LR
    LAN["Office LAN<br/>192.168.10.0/24"] <-->|"Interface / gateway<br/>192.168.10.1"| Cisco["Cisco router<br/>Routes between networks"]
    Cisco <-->|"WAN or transit link"| Other["Another network<br/>or upstream router"]
```

For example, a computer on `192.168.10.0/24` can send a packet to another network, such as `192.168.20.0/24`. It sends the packet to its configured default gateway. The Cisco router checks its routing table and forwards the packet toward the network that contains the destination.

Routers generally forward traffic between networks; **firewalls** decide whether traffic is permitted. A router may also include firewall features, but routing and filtering are distinct jobs.

## How the pieces relate

```mermaid
flowchart TB
    A["Application data"] --> B["Port identifies the destination service"]
    B --> C["DNS resolves a name to an IP address"]
    C --> D["IP packet carries source and destination IPs"]
    D --> E["Subnet mask / prefix says which addresses are local"]
    E --> F{"Destination on local subnet?"}
    F -->|"Yes"| G["Send directly on local network"]
    F -->|"No"| H["Send to default gateway"]
    H --> I["Router checks routes and forwards"]
    I --> J["Firewall rules may allow or block traffic"]
```

## IPv4, subnet, DNS, and port

### IPv4 address

An IPv4 address is a 32-bit address, usually written as four decimal numbers, for example `10.0.1.25`.

An address identifies an interface on an IP network. Private IPv4 ranges commonly used inside homes and VPCs include `10.0.0.0/8`, `172.16.0.0/12`, and `192.168.0.0/16`. These addresses are not routed directly across the public internet.

### Subnet and subnet mask

A **subnet** is a range of addresses. In CIDR notation, `10.0.1.0/24` means the first 24 bits identify the network; the remaining 8 bits identify addresses within it.

A subnet mask is another way to express the same boundary. For `/24`, the mask is `255.255.255.0`.

A device uses this boundary to decide whether a destination is local. If it is outside the local subnet, the device sends the packet to its default gateway.

### DNS

**DNS** translates names such as `example.com` into IP addresses. DNS helps a client find the address to connect to; it does not carry the application’s web traffic and does not open firewall access.

After DNS returns an address, the client still needs a route to that address and permission through any relevant firewalls.

### Port

A **port** identifies a service or application endpoint on a device. For example, HTTPS commonly uses TCP port `443`, and DNS commonly uses port `53` over UDP or TCP.

The IP address gets traffic to a host or interface; the port helps deliver it to the right service. A firewall rule often matches both protocol and port, such as “allow TCP 443.”

## IPv6

IPv6 uses 128-bit addresses, written in hexadecimal groups, such as `2001:db8:1234::10`. It provides a much larger address space than IPv4.

IPv6 changes some common network assumptions:

- IPv6 addresses are generally not translated with IPv4-style NAT. Firewalls still control which traffic is allowed.
- A resource with a globally routable IPv6 address can be reachable from the internet if routes and firewall rules permit it.
- In AWS, IPv6 must be assigned and routed explicitly. For internet connectivity, the VPC needs an internet gateway and suitable IPv6 routes; security groups and NACLs must also permit the traffic.
- IPv6 uses **prefix lengths**, such as `/64`, to describe network ranges, just as IPv4 uses CIDR prefixes.

A helpful mental model: **DNS finds an address, the subnet prefix tells a device whether that address is local, the gateway forwards traffic to other networks, and firewall rules decide whether the traffic may pass.**

# AWS VPCs, routers, and private service communication

```mermaid
flowchart LR
    Internet["Public internet"] <--> HomeRouter["Home router<br/>Default gateway"]
    HomeRouter --> D1["Device 1"]
    HomeRouter --> D2["Device 2"]
    HomeRouter --> D3["Device 3"]
```

A router connects networks and forwards traffic between them. Devices on the home network send traffic for outside destinations to the router, their **default gateway**.

An AWS **VPC** is a private, logically isolated network that you define in AWS. You choose its IP address range, then create subnets inside it. VPCs give AWS resources a place to communicate using private IP addresses, with routing and firewall rules you control.

```mermaid
flowchart TB
    VPC["VPC: private network<br/>Example range: 10.0.0.0/16"]
    VPC --> SubnetA["Subnet A: 10.0.1.0/24"]
    VPC --> SubnetB["Subnet B: 10.0.2.0/24"]
    SubnetA --> EC2["EC2 instance<br/>Private IP: 10.0.1.10"]
    SubnetB --> RDS["RDS database<br/>Private IP: 10.0.2.20"]
```

## What problem does a VPC solve?

```mermaid
flowchart LR
    Need["AWS resources need to communicate"] --> VPC["VPC provides an isolated IP network"]
    VPC --> Addressing["Choose address ranges and subnets"]
    VPC --> Routes["Control paths with route tables"]
    VPC --> Filtering["Control allowed traffic with security groups and NACLs"]
    VPC --> Private["Keep internal traffic on private IPs"]
```

Without a VPC, you would not have a network boundary and routing setup to organize your resources. A VPC lets you decide which resources share a network, which subnets they occupy, and how they can reach other networks.

A VPC is **logically isolated** from other VPCs. Two VPCs do not automatically communicate just because they are in the same AWS account. You must add a connection, such as VPC peering, Transit Gateway, or VPN/Direct Connect, and configure routes and rules.

## Private communication: EC2 to RDS

```mermaid
flowchart LR
    subgraph VPC["Private VPC: 10.0.0.0/16"]
      subgraph AppSubnet["Application subnet"]
        EC2["EC2<br/>10.0.1.10"]
      end
      subgraph DBSubnet["Database subnet"]
        RDS["RDS<br/>10.0.2.20"]
      end
      Route["VPC local route"]
      EC2 -->|"Private IP + database port"| Route
      Route --> RDS
    end
```

EC2 and RDS can communicate over private IP addresses when they are in the same VPC (or connected VPCs), their route tables allow the path, and firewall rules permit the traffic. The connection does not need to go through a public IP or the public internet.

For example, an application might connect to a database on its configured database port. The RDS security group can allow that port from the EC2 security group. This is more specific than allowing access from every IP address.

## Router and route tables in a VPC

AWS manages the underlying networking hardware, but you control virtual routing through **route tables**. Each subnet is associated with a route table. A route says which target handles traffic for a destination range.

```mermaid
flowchart LR
    EC2["EC2 in subnet<br/>10.0.1.10"] --> RT["Subnet route table"]
    RT -->|"10.0.0.0/16: local"| OtherSubnet["Other VPC subnet"]
    RT -->|"0.0.0.0/0: internet gateway"| IGW["Internet gateway"]
    RT -->|"10.1.0.0/16: peering"| Peer["Peered VPC"]
```

The `local` route lets subnets in the VPC communicate with each other, subject to security rules. A route to an internet gateway provides an internet path for eligible resources. A route to a peering connection or Transit Gateway can direct traffic to another network.

## Public and private resources

A resource that must accept connections directly from the internet needs an internet path and a public address. It also needs firewall rules allowing the intended traffic. A public IP alone does not guarantee reachability.

A resource that only needs internal access can use a private IP and stay in a private subnet. For outbound internet access, private IPv4 resources commonly use a NAT gateway; unsolicited inbound internet traffic is not forwarded through NAT to them.

```mermaid
flowchart TB
    Internet["Public internet"] <--> IGW["Internet gateway"]
    IGW <--> PublicRoute["Public subnet route table"]
    PublicRoute --> Web["Public-facing resource<br/>Public address<br/>Security group allows required ports"]

    subgraph VPC["VPC"]
      Web
      PrivateRoute["Private subnet route table"]
      App["Internal application<br/>Private IP"]
      DB["RDS database<br/>Private IP"]
      App -->|"Private traffic"| DB
      PrivateRoute --> App
    end

    App -. "Optional outbound IPv4 path" .-> NAT["NAT gateway in public subnet"]
    NAT -.-> IGW
```

A common design puts a public-facing load balancer or web tier in public subnets, while application and database resources stay in private subnets. The public tier receives internet requests; it then communicates with internal services using private addresses.

## Security groups and NACLs

```mermaid
flowchart LR
    Traffic["Packet enters or leaves subnet"] --> NACL["Subnet NACL<br/>Stateless<br/>Allow or deny rules"]
    NACL --> SG["Resource security group<br/>Stateful<br/>Allow rules"]
    SG --> Resource["EC2, RDS, or other resource"]
```

A **security group** is attached to a resource’s network interface. It has inbound and outbound allow rules and is stateful: response traffic for an allowed connection is automatically permitted.

A **network ACL (NACL)** applies at the subnet boundary. It has numbered inbound and outbound rules that can allow or deny traffic. It is stateless, so return traffic needs its own matching rule.

For EC2-to-RDS access, a typical setup is:

```mermaid
flowchart LR
    EC2["EC2 security group<br/>Application servers"] -->|"Outbound database traffic"| RDSsg["RDS security group<br/>Inbound allows database port<br/>Source: EC2 security group"]
    RDSsg --> RDS["RDS private endpoint"]
```

## Connecting different VPCs

```mermaid
flowchart LR
    subgraph VPC1["VPC 1: 10.0.0.0/16"]
      App["Application<br/>10.0.1.10"]
      RT1["Route table"]
      App --> RT1
    end
    RT1 -->|"Route to 10.1.0.0/16"| Peer["VPC peering or Transit Gateway"]
    Peer --> RT2["VPC 2 route table"]
    RT2 --> DB["Service or database<br/>10.1.2.20"]
    subgraph VPC2["VPC 2: 10.1.0.0/16"]
      RT2
      DB
    end
```

To connect VPCs, the address ranges must not overlap for common routing options such as VPC peering. You establish the connection, add routes in both directions, and configure security groups and NACLs to allow the required traffic. The VPC connection provides a route; it does not automatically permit traffic through firewalls.

## How other AWS services use a VPC

```mermaid
flowchart TB
    VPC["Your VPC"]
    VPC --> EC2["EC2 instances<br/>Run in selected subnets"]
    VPC --> RDS["RDS databases<br/>Use VPC subnets and security groups"]
    VPC --> LB["Load balancers<br/>Attach to selected subnets"]
    VPC --> Lambda["Lambda functions<br/>Can be configured to reach VPC resources"]
    VPC --> ECS["ECS tasks<br/>Can use VPC networking"]
```

Many AWS services can run inside, attach to, or connect to a VPC. The exact networking behavior varies by service, but the core ideas remain: private IP addressing, subnet placement, routes, and traffic rules.

```mermaid
flowchart LR
    DNS["DNS name"] --> Resolve["DNS lookup returns an IP"]
    Resolve --> IP["IP address identifies destination"]
    IP --> Route["Subnet prefix determines local vs gateway"]
    Route --> Port["Port identifies service"]
    Port --> Firewall["Security group and NACL checks"]
    Firewall --> Result["Traffic allowed or blocked"]
```

**Summary:** A VPC is your AWS private network. Route tables decide where packets go; gateways connect networks; security groups and NACLs filter traffic. EC2 and RDS can communicate inside a VPC over private IPs without sending their service-to-service traffic across the public internet.

# Shared resource
## Servers, security, and VPC isolation

AWS runs many customers’ workloads on shared physical infrastructure. A **hypervisor** is software on a physical server that lets it run separate virtual machines. EC2 instances run in virtual machines, while AWS manages the underlying servers and virtualization layer.

```mermaid
flowchart TB
    Physical["Shared physical server"]
    Physical --> Hypervisor["Hypervisor<br/>Manages virtual machines"]
    Hypervisor --> VM1["Virtual machine<br/>Customer A workload"]
    Hypervisor --> VM2["Virtual machine<br/>Customer B workload"]
    Hypervisor --> VM3["Virtual machine<br/>Another workload"]
```

The workloads are **logically separated** through virtualization and AWS networking controls. A VPC provides a separate, customer-defined network boundary: its own IP ranges, subnets, route tables, and network access rules.

```mermaid
flowchart TB
    AWS["AWS physical infrastructure"]
    AWS --> VPC_A["Customer A VPC<br/>10.0.0.0/16"]
    AWS --> VPC_B["Customer B VPC<br/>10.1.0.0/16"]
    VPC_A -. "isolated by default" .- VPC_B
```

Logical separation means the networks are kept distinct through software and configuration. It does not mean every VPC gets a dedicated physical server. Access between VPCs requires an explicit network connection and suitable routes and security rules.

## Regions and Availability Zones

A **Region** is a geographic AWS area, such as `us-west-1` (N. California) or `us-east-1` (N. Virginia). A Region contains multiple, physically separate **Availability Zones (AZs)**. AZs are designed to provide independent locations within that Region.

A VPC is created in **one Region**. You can create subnets in multiple AZs within that Region. A subnet itself belongs to one AZ.

```mermaid
flowchart TB
    AWS["AWS"]
    AWS --> West["us-west-1 Region"]
    AWS --> East["us-east-1 Region"]

    West --> WestAZ1["Availability Zone 1"]
    West --> WestAZ2["Availability Zone 2"]
    WestAZ1 --> WestVPC["VPC in us-west-1<br/>Subnets can span AZs"]
    WestAZ2 --> WestVPC

    East --> EastAZ1["Availability Zone 1"]
    East --> EastAZ2["Availability Zone 2"]
    EastAZ1 --> EastVPC["Separate VPC in us-east-1"]
    EastAZ2 --> EastVPC
```

The VPC in `us-west-1` does **not** automatically extend into `us-east-1`. To connect networks across Regions, you can use options such as **VPC peering** or **AWS Transit Gateway** with inter-Region connectivity, then configure routes and security rules.

For resilience, applications often place resources in more than one AZ in the same Region:

```mermaid
flowchart LR
    subgraph Region["One AWS Region"]
      subgraph VPC["One VPC"]
        subgraph AZ1["Availability Zone A"]
          App1["Application instance"]
        end
        subgraph AZ2["Availability Zone B"]
          App2["Application instance"]
        end
      end
    end
    Users["Users"] --> LB["Load balancer"]
    LB --> App1
    LB --> App2
```

This lets an application keep serving traffic if one AZ has a problem. The VPC gives the instances a shared network; the load balancer distributes requests between them.
```mermaid
flowchart TB
    VPC["VPC address range<br/>10.0.0.0/16"]
    VPC --> SubnetA["Subnet in AZ A<br/>10.0.1.0/24"]
    VPC --> SubnetB["Subnet in AZ B<br/>10.0.2.0/24"]
    SubnetA --> EC2["EC2 private IP<br/>10.0.1.10"]
    SubnetB --> RDS["RDS private IP<br/>10.0.2.20"]
```
	
# CIDR

# CIDR, VPCs, subnets, and routes

## CIDR: defining an IP address range

**CIDR** (“Classless Inter-Domain Routing”) is a way to write an IP network range. It combines a starting network address with a prefix length:

```text
10.0.0.0/16
```

The `/16` means the first 16 bits identify the network. The remaining bits can identify addresses within it. A smaller prefix number gives a larger range; a larger prefix number gives a smaller range.

```mermaid
flowchart LR
    Range["VPC range<br/>10.0.0.0/16"] --> SubnetA["Subnet A<br/>10.0.1.0/24"]
    Range --> SubnetB["Subnet B<br/>10.0.2.0/24"]
    SubnetA --> HostA["Example address<br/>10.0.1.10"]
    SubnetB --> HostB["Example address<br/>10.0.2.20"]
```

A `/16` contains 65,536 IPv4 addresses in total. A `/24` contains 256. AWS reserves some addresses in each subnet, so not all are assignable to resources.

When you create a VPC, you choose its CIDR range. For example, `10.0.0.0/16` gives you a private address space that you can divide into smaller subnet ranges.

## Why use a VPC?

A VPC is a network boundary you control for your AWS resources. It lets you:

- Give resources private IP addresses and let them communicate privately.
- Divide resources into subnets, such as public-facing, application, and database subnets.
- Control paths with route tables.
- Filter traffic with security groups and network ACLs.
- Organize the network across multiple Availability Zones.

The VPC is an abstraction: AWS provides and manages the networking infrastructure, while you configure the logical network and its rules.

```mermaid
flowchart TB
    VPC["VPC<br/>Your chosen IP range"]
    VPC --> Subnets["Subnets in Availability Zones"]
    Subnets --> Routes["Route tables decide traffic paths"]
    Subnets --> Filters["Security groups and NACLs filter traffic"]
    Subnets --> Resources["EC2, RDS, load balancers, and other resources"]
```

## How many subnets do you need?

There is no fixed number. Choose subnets based on the resources you run, the network tiers you need, and how many Availability Zones you want to use.

A common starting design has:

- A **public subnet** for resources that need direct internet connectivity, such as a public load balancer.
- A **private application subnet** for application servers.
- A **private database subnet** for databases such as RDS.

For resilience, teams often create a subnet for each tier in two or more Availability Zones. Each subnet belongs to one AZ.

```mermaid
flowchart TB
    subgraph VPC["VPC: 10.0.0.0/16"]
      subgraph AZ1["Availability Zone A"]
        Pub1["Public subnet<br/>Load balancer"]
        App1["Private app subnet<br/>Application"]
        DB1["Private DB subnet<br/>Database"]
      end
      subgraph AZ2["Availability Zone B"]
        Pub2["Public subnet<br/>Load balancer"]
        App2["Private app subnet<br/>Application"]
        DB2["Private DB subnet<br/>Database"]
      end
    end
```

## How routes connect subnets

Each subnet is associated with a **route table**. A route table says where to send traffic based on its destination IP range.

VPCs have a `local` route that lets subnets in the same VPC route traffic to one another. Security groups and NACLs still determine whether that traffic is allowed.

```mermaid
flowchart LR
    App["Application<br/>10.0.11.10"] --> AppRT["App subnet route table"]
    AppRT -->|"10.0.0.0/16: local"| DB["Database<br/>10.0.21.20"]
    AppRT -->|"0.0.0.0/0: NAT gateway"| NAT["NAT gateway"]
    NAT --> IGW["Internet gateway"]
    IGW --> Internet["Public internet"]
```

A route to the internet gateway is generally used by a **public subnet**. A private IPv4 subnet often uses a NAT gateway when its resources need to start outbound internet connections, such as downloading updates. The NAT gateway does not make those resources directly accessible for unsolicited inbound connections.

For two subnets in the same VPC, the local route provides the network path. For different VPCs, you need a connection such as VPC peering or Transit Gateway, plus routes in both directions.

## Request to a private backend

A typical request path is: the internet reaches a public load balancer, the load balancer forwards to an application in a private subnet, and the application connects to a database over private IP.

```mermaid
sequenceDiagram
    participant User as User on internet
    participant LB as Public load balancer
    participant App as Private application
    participant DB as Private database

    User->>LB: HTTPS request
    LB->>App: Forward request over VPC private network
    App->>DB: Query using database private IP and port
    DB-->>App: Query result
    App-->>LB: Response
    LB-->>User: HTTPS response
```

The application-to-database connection does not need a public IP or public internet route. The route tables provide the private path, and the database security group can allow the database port only from the application’s security group.


## CIDR

**CIDR** (pronounced “cider”) is a compact way to describe an IP address range. It looks like this:

```text
10.0.0.0/16
```

The number after the slash tells how many bits identify the **network**. The rest identify individual addresses inside that network.

```mermaid
flowchart LR
    CIDR["10.0.0.0/16"] --> Network["First 16 bits<br/>Network part"]
    CIDR --> Hosts["Remaining 16 bits<br/>Address space inside network"]
    Network --> Addresses["65,536 total IPv4 addresses"]
```

### The slash number controls range size

A **smaller** number after `/` means a **larger** range. A larger number means a smaller range.

```mermaid
flowchart LR
    Large["10.0.0.0/16<br/>65,536 addresses"] --> Split["Divide into smaller ranges"]
    Split --> Small1["10.0.1.0/24<br/>256 addresses"]
    Split --> Small2["10.0.2.0/24<br/>256 addresses"]
```

For example, you could choose `10.0.0.0/16` for a VPC, then assign smaller ranges such as `10.0.1.0/24` and `10.0.2.0/24` to its subnets.

```mermaid
flowchart TB
    VPC["VPC range<br/>10.0.0.0/16"]
    VPC --> Public["Public subnet<br/>10.0.1.0/24"]
    VPC --> App["Private app subnet<br/>10.0.2.0/24"]
    VPC --> DB["Private database subnet<br/>10.0.3.0/24"]
```

Each subnet’s CIDR range must fit inside the VPC range, and subnet ranges within a VPC must not overlap. AWS also reserves some IPv4 addresses in each subnet, so a `/24` subnet has fewer than 256 addresses available for your resources.

For IPv4, the address has **32 bits**. In CIDR, the number after `/` tells how many bits are fixed for the network. The rest are free for addresses within that range.

| CIDR | Fixed bits | Free bits | Total addresses |
|---|---:|---:|---:|
| `/8` | 8 | 24 | 16,777,216 |
| `/16` | 16 | 16 | 65,536 |
| `/24` | 24 | 8 | 256 |
| `/32` | 32 | 0 | 1 |

```mermaid
flowchart LR
    A["IPv4 address: 32 bits"] --> B["CIDR /8: 8 fixed + 24 free"]
    B --> C["2^24 = 16,777,216 total addresses"]
```

These are **total** IPv4 addresses in the range. In AWS, some addresses in each subnet are reserved, so the number available to assign to resources is lower.