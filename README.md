# Insuraa Lite — Super Admin Panel

The Super Admin Panel is where **you, the owner of Insuraa Lite**, run the platform. From here you
manage every client company, its trial or paid plan, its own database, platform users, plans and
the shared insurance company list.

> **Who this guide is for:** the platform owner and anyone helping run Insuraa day to day.
> Part 1 explains the panel in business language. Part 2 is the technical setup for developers.

**Contents**

- [Part 1 — Guide](#part-1--guide)
  - [1. How the platform fits together](#1-how-the-platform-fits-together)
  - [2. The panel at a glance](#2-the-panel-at-a-glance)
  - [3. A client's life: trial to paid (or deleted)](#3-a-clients-life-trial-to-paid-or-deleted)
  - [4. Adding a new client](#4-adding-a-new-client)
  - [5. Plans and billing](#5-plans-and-billing)
  - [6. Insurance masters](#6-insurance-masters)
  - [7. Users](#7-users)
  - [8. Provisioning and Atlas](#8-provisioning-and-atlas)
  - [9. Permanently deleting a client](#9-permanently-deleting-a-client)
  - [10. Everyday checklist](#10-everyday-checklist)
  - [11. Questions people ask](#11-questions-people-ask)
- [Part 2 — Technical setup](#part-2--technical-setup)

The diagrams use Mermaid. They display on GitHub and in VS Code's Markdown preview (with a Mermaid
preview extension installed).

---

# Part 1 — Guide

## 1. How the platform fits together

There are three apps and one server. Each client company (an insurance agency) gets **its own
database**, so one client can never see another's customers or policies.

```mermaid
flowchart LR
    SA["Super Admin Panel<br/>(this app, for you)"]
    CA["Client App<br/>(for agencies and their agents)"]
    PORTAL["Customer Portal<br/>(a customer's own policies, opened with a PIN)"]
    API["Insuraa server<br/>(checks every request)"]
    PDB[("Platform database<br/>clients, users, plans,<br/>insurance masters")]
    T1[("Client A's database<br/>customers, policies")]
    T2[("Client B's database<br/>customers, policies")]

    SA --> API
    CA --> API
    PORTAL --> API
    API --> PDB
    API --> T1
    API --> T2
```

| Shared by everyone (platform database) | Private to each client (its own database) |
| --- | --- |
| Client companies and their trial or plan | Customers and family groups |
| User accounts (one login can belong to several clients) | Policies, PDFs and renewals |
| Plans and payments | Agents, commissions and follow-ups |
| Insurance masters (insurers, groups, insurance types) | The client's own insurance company list |

> **Security:** hiding a button in this panel is a convenience only. The server re-checks every
> action, and only a Super Admin account can sign in here.

## 2. The panel at a glance

```mermaid
flowchart TB
    subgraph Business
        D[Dashboard] --- C[Clients] --- U[Users] --- P[Plans] --- M[Insurance masters]
    end
    subgraph Infrastructure
        PR[Provisioning] --- AT[Atlas organizations] --- SH[System health]
    end
    S[Settings]
```

| Menu | What you do there |
| --- | --- |
| **Dashboard** | See clients per state, monthly recurring revenue, trial conversions in the last 30 days, users and customers, and trials ending in the next 3 days. Click a state to open those clients. |
| **Clients** | Search clients, filter by state, see trial days left, policies and AI credits used. Add a new client. Open a client to manage it. |
| **Users** | Every person on the platform. Block or unblock someone, or email them a password-reset link. |
| **Plans** | Create the plans clients can buy (price, billing period, limits, features). Hide or switch off a plan. |
| **Insurance masters** | The shared list of insurance companies, their groups, and insurance types. |
| **Provisioning** | Progress of each client's database set-up. Retry or clean up failed set-ups. |
| **Atlas organizations** | The MongoDB Atlas account used to create client databases, and how much room it has left. |
| **System health** | Server, memory and database information. |
| **Settings** | Your own account, the theme (light, dark, system) and which server this panel uses. |

## 3. A client's life: trial to paid (or deleted)

Every client is always in exactly **one state**, and the state alone decides whether its people can
work. Only three states allow access: **Active trial**, **Trial expiring** and **Active paid**.

```mermaid
stateDiagram-v2
    [*] --> PROVISIONING: client added
    PROVISIONING --> ACTIVE_TRIAL: database ready
    PROVISIONING --> PROVISIONING_FAILED: set-up error
    PROVISIONING_FAILED --> PROVISIONING: you retry
    ACTIVE_TRIAL --> TRIAL_EXPIRING: 2 days left
    TRIAL_EXPIRING --> TRIAL_EXPIRED: trial ends
    ACTIVE_TRIAL --> ACTIVE_PAID: you activate a plan
    TRIAL_EXPIRING --> ACTIVE_PAID: you activate a plan
    TRIAL_EXPIRED --> ACTIVE_PAID: you activate a plan
    TRIAL_EXPIRED --> ACTIVE_TRIAL: you extend the trial
    TRIAL_EXPIRED --> CLEANUP_ELIGIBLE: 14-day retention over
    CLEANUP_ELIGIBLE --> ACTIVE_TRIAL: you extend the trial
    CLEANUP_ELIGIBLE --> ACTIVE_PAID: you activate a plan
    CLEANUP_ELIGIBLE --> DELETION_IN_PROGRESS: you confirm deletion
    DELETION_IN_PROGRESS --> DELETED
    ACTIVE_PAID --> SUSPENDED: you suspend (or plan lapses)
    ACTIVE_TRIAL --> SUSPENDED: you suspend
    SUSPENDED --> ACTIVE_PAID: you reactivate
    DELETED --> [*]
```

| State | Can the client work? | What it means | What you can do |
| --- | --- | --- | --- |
| Provisioning | No | Its database is being prepared | Watch progress |
| Provisioning failed | No | Set-up stopped on an error | Retry, or clean up |
| Active trial | **Yes** | Free trial running (7 days by default) | Extend the trial, activate a plan, suspend |
| Trial expiring | **Yes** | 2 days or less left | Extend the trial, activate a plan, suspend |
| Trial expired | No | Blocked; data kept for 14 days | Extend the trial or activate a plan (same data continues) |
| Cleanup eligible | No | Retention period over; nothing is deleted on its own | Extend the trial, activate a plan, or delete permanently |
| Active paid | **Yes** | A plan is active | Suspend |
| Suspended | No | Blocked by you, or the plan lapsed | Reactivate |
| Deletion in progress → Deleted | No | Being removed for good | Watch progress |

```mermaid
timeline
    title Typical trial (defaults)
    Day 0  : Client added : Owner invited by email
    Day 0  : Database ready : Trial starts (50 policies, 50 AI credits)
    Day 5  : Trial expiring : Owner and you are notified
    Day 7  : Trial expired : Everyone blocked, data kept
    Day 21 : Cleanup eligible : Waits for your decision
```

> **When a client is blocked:** its people see an "account paused" page. Nothing is lost until you
> confirm a deletion.

## 4. Adding a new client

Clients arrive in one of two ways: **you add them** (Clients → Add client), or **they sign up
themselves** on the website. A self sign-up must verify its email and mobile before any company is
created. Both routes end the same way.

```mermaid
sequenceDiagram
    actor You as Super Admin
    participant Panel as Super Admin Panel
    participant Server as Insuraa server
    participant Owner as Client owner

    You->>Panel: Add client (company, owner email, trial days 1–90)
    Panel->>Server: Create client
    Server->>Owner: Invitation email
    Server->>Server: Prepare the client's own database (10 steps)
    Server-->>Panel: State changes to Active trial
    Owner->>Server: Accepts the invitation, chooses their own password
    Note over You,Owner: You never set or see anyone's password.
```

The trial clock starts when the database is **ready**, not when you click Add, so a slow set-up
never eats into the client's trial.

## 5. Plans and billing

```mermaid
flowchart LR
    A[You create plans<br/>on the Plans page] --> B[Client sees plans<br/>on its Billing page]
    B --> C[Client contacts you<br/>and pays offline]
    C --> D[You open the client and<br/>choose Activate plan]
    D --> E[State becomes Active paid;<br/>plan limits apply]
```

| Who | Sees or does |
| --- | --- |
| **You (Super Admin)** | Create plans, record payments, activate plans, extend trials, suspend and reactivate |
| **Client (Billing page)** | Read only: trial days left, current plan, usage against limits, plans on offer |

- **Who pays whom:** the agency pays Insuraa.
- **Online payment:** not built yet. Activating a plan here is the only way a client moves to a paid plan.
- **Changing a plan's price or billing period:** not possible once the plan exists. Create a new plan instead, so existing clients keep what they bought. You can hide a plan from the list or switch it off.
- **Activating a plan:** the client keeps the same account and the same data. Nothing is moved.

## 6. Insurance masters

This is the **master list of insurance companies and insurance types**, shared by every client. It
lets the system recognise the insurer printed on a policy PDF, and keeps reports consistent across
clients.

### Two levels: your master list and each client's own list

```mermaid
flowchart TB
    subgraph Platform["Super Admin: Insurance masters (shared)"]
        G1["Group: HDFC"]
        L1["HDFC Life Insurance Company Ltd<br/>aliases: HDFC Life"]
        L2["HDFC ERGO General Insurance Company Ltd<br/>aliases: HDFC ERGO"]
        G1 --- L1
        G1 --- L2
    end
    subgraph ClientA["Client A's insurance companies"]
        A1["HDFC Life (linked to HDFC Life Insurance Company Ltd)"]
    end
    subgraph ClientB["Client B's insurance companies"]
        B1["HDFC ERGO (linked)"]
        B2["HDFC Life (linked)"]
    end
    L1 -. linked .-> A1
    L1 -. linked .-> B2
    L2 -. linked .-> B1
```

| Term | Meaning | Example |
| --- | --- | --- |
| **Group** | A brand that owns several insurers | HDFC |
| **Legal insurer** | The company named on the policy | HDFC ERGO General Insurance Company Ltd |
| **Alias** | Another name the same insurer is printed as | "HDFC ERGO", "HDFC Ergo General" |
| **Insurance type** | Health, Motor, Life, Personal Accident, Travel, Home, Commercial, Other | Motor → sub-types such as private car and two-wheeler |

- **Clients choose from your list.** A client adds insurers from your list to its own, or the
  system adds one automatically when the client saves a policy with an insurer it hasn't used yet.
- **Adding an insurer to your list** makes it available to all clients. It does not put it into
  their lists.
- **Switching an insurer off** hides it from new choices. Clients' existing policies keep it
  unchanged. Nothing is ever deleted, because clients' records point to it.
- **One name, one insurer:** a name or alias can belong to only one legal insurer. If you try to
  give a second insurer the same alias, the panel refuses and names the insurer that already has it.

### How a name printed on a PDF is matched

Use **Test a printed name** on the Insurance masters page to see this in action.

```mermaid
flowchart TD
    N["Name printed on the PDF"] --> Q1{"Exactly a legal name<br/>or an alias?"}
    Q1 -- Yes --> H["High confidence:<br/>chosen automatically"]
    Q1 -- No --> Q2{"Contains an insurer's name?"}
    Q2 -- Yes --> M["Medium: suggested,<br/>the user confirms"]
    Q2 -- No --> Q3{"Only a group name,<br/>e.g. 'HDFC'?"}
    Q3 -- Yes --> L["Low: the user picks<br/>HDFC Life or HDFC ERGO"]
    Q3 -- No --> X["No match: the user chooses<br/>or adds a new company"]
```

> **Tip:** when clients keep having to choose by hand for a name, add that name as an alias of
> the right insurer. From then on it is recognised automatically for everyone.

## 7. Users

A **user** is one person with one login, who may belong to several clients (for example, an agent
who works with two agencies).

- **Block / unblock:** blocking signs the person out everywhere at once and stops all their logins.
- **Send a password-reset link:** the person chooses a new password. You never see it.
- **No "create user" button:** people join through invitations, from Add client or from a client's
  own Team page.
- **Other Super Admins** can't be blocked or reset from here.

## 8. Provisioning and Atlas

**Provisioning** is the automatic set-up of a client's own database: a project, a cluster, a
database user and the starting data, in 10 steps.

```mermaid
flowchart LR
    S[Client added] --> J[Set-up job runs<br/>10 steps]
    J -->|all steps done| R[Ready: trial starts]
    J -->|temporary problem| W[Waits and retries<br/>by itself]
    W --> J
    J -->|needs a person| F[Failed: needs review]
    F --> RT[You retry]
    F --> CL[You clean up<br/>what was created]
    RT --> J
```

| Page | Use it to |
| --- | --- |
| **Provisioning** | See every set-up job, its current step, attempts and next retry. Retry, mark for review (stops automatic retries) or clean up a failed job. The page refreshes itself while jobs run. |
| **Atlas organizations** | See how many projects the Atlas account holds against its limit. Register an organization; its secret is stored encrypted and never shown again. Only the organization configured on the server is used for new clients. |
| **System health** | Check the server is up, its memory use, and the record counts in the platform database. |

> **Never shown here:** database passwords and connection strings.

## 9. Permanently deleting a client

Deletion is **only for a client whose trial ended, whose 14-day retention passed, and who never
paid** (state **Cleanup eligible**). Nothing is deleted automatically.

```mermaid
flowchart TD
    A["Client is Cleanup eligible"] --> B["You type the company name to confirm"]
    B --> C["Verify ownership"] --> D["Delete database user"] --> E["Delete cluster"]
    E --> F["Wait until the cluster is gone"] --> G["Delete project"] --> H["Clear the registry"]
    H --> I["Delete the client's shared records"] --> J["Remove everyone's access"] --> K["Finish: Deleted"]
    C & D & E & G -. "error" .-> R["Stops and shows the error;<br/>you can retry"]
```

- The page shows each step live and refreshes every 5 seconds.
- The **audit trail** records who confirmed, every step, any errors with their codes, and retries.
- The server refuses to start a deletion when its background worker isn't running; the page says so.
- A deleted company can't sign up for another trial with the same email, mobile or GST number.

## 10. Everyday checklist

| How often | Do this |
| --- | --- |
| Daily | **Dashboard → Trials ending in 3 days**: contact those clients about a plan. |
| Daily | **Provisioning**: any job in *Failed* or *Needs review*? Retry or clean up. |
| Weekly | **Clients → Cleanup eligible**: decide to activate a plan or delete. |
| Weekly | **Insurance masters**: add aliases for insurer names clients keep choosing by hand. |
| Monthly | **Atlas organizations**: check project capacity before it runs out. |
| When paid | Open the client → **Activate plan** with the payment details. |

## 11. Questions people ask

**A client says they're locked out.** Open the client and check its state. *Trial expired* or
*Suspended* blocks everyone in that company. Extend the trial, activate a plan, or reactivate it.

**One person can't sign in, but their colleagues can.** Check **Users**: the person may be blocked.
Otherwise send them a password-reset link.

**Can I give a client more trial time?** Yes. Open the client and choose **Extend trial**. This
works during the trial and also after it ended (Trial expired or Cleanup eligible); the client is
unblocked with its data intact. The new end date is counted from today or the old end date,
whichever is later. It doesn't work before the database is ready.

**If I switch off an insurer, do clients lose their policies?** No. Policies keep it. It just can't
be picked for new policies.

**Can a client see another client's data?** No. Each client has its own database, and the server
checks the company on every request.

**What happens to a client's data when the trial ends?** It is kept. After 14 days the client
becomes *Cleanup eligible* and waits for your decision. Nothing is deleted automatically.

---

# Part 2 — Technical setup

Built with **Next.js 15 (App Router)**, **TypeScript** and **Tailwind CSS**. It talks only to the
backend API (`Insuraa-lite-backend`, `/api/v1/platform/*`, Super Admin token).

## Getting started

Prerequisites: Node.js 18+, the backend running on `http://localhost:5000`, and a Super Admin
account (created with `npm run bootstrap` in the backend).

```bash
npm install
cp .env.local.example .env.local     # NEXT_PUBLIC_API_URL=http://localhost:5000/api
npm run dev                          # http://localhost:3004
```

Anything prefixed `NEXT_PUBLIC_` is visible in the browser, so never put secrets there.
Production build: `npm run build && npm start` (port 3004).

## Pages

| Route | What it is |
| --- | --- |
| `/login`, `/reset-password` | Super Admin sign-in and password reset |
| `/` | Dashboard: clients per lifecycle state (each links to the filtered list) and revenue (MRR) |
| `/tenants` | Clients: search (also from the top bar), filter by lifecycle state, trial days left, policies and AI credits used; add a client (company, owner email, trial days 1–90, counted from when its workspace is ready) |
| `/tenants/[id]` | One client (see below) |
| `/masters` | Insurance masters: insurers, groups, insurance types; "test a printed name" |
| `/provisioning` | All provisioning jobs |
| `/atlas` | The configured Atlas organization and its project capacity |
| `/plans`, `/users`, `/system`, `/settings` | Plans, platform users, system info, own account |

### Client page (`/tenants/[id]`)

- **Lifecycle card:** state, trial start and end, days left, data kept until, policies and AI
  credits used, and the history of every state change.
- **Actions** (only those the client's state allows): extend trial, activate a plan, suspend or reactivate.
- **Permanent deletion:** only for a `CLEANUP_ELIGIBLE` client (trial over and its 14-day retention
  period passed) that never paid.
  - You confirm by typing the company name.
  - Progress is shown step by step and refreshes every 5 seconds. A deletion that stopped on an error can be retried.
  - The deletion audit trail shows who confirmed it, every step done, failures with their codes, retries and the end.
  - The backend refuses deletion when no background worker is running, and the card says so.
  - Nothing is ever deleted automatically.
- **Infrastructure:** workspace status, Atlas project, cluster, database name and user. Passwords and
  connection strings are never shown.
  - Provisioning jobs can be retried, marked for review or cleaned up.
  - "Provision dedicated database" appears only when the client's state allows it. Otherwise the
    reason is shown (for example: being deleted, trial over).
- **Members and invitations:** activate or deactivate members; resend or revoke invitations.

## Project structure

The look matches the client app (`Insuraa-lite-frontend`): `src/app/globals.css` and
`tailwind.config.ts` are the same design tokens (warm neutrals, teal accent, light and dark), and
the UI components, sidebar and top bar follow the same design. Pages use the full window width.

```
src/
  app/
    login/, reset-password/
    (dashboard)/     dashboard, tenants (+ [id]), masters, provisioning, atlas, plans, users, system, settings
  components/
    layout/          Sidebar, Header, ThemeSwitch (light / dark / system)
    tenants/         LifecycleCard (lifecycle, deletion, audit trail), TenantOperations (infrastructure, jobs, members), CleanupStatus
    ui/              Button, Card, Input, Badge, Modal, ...
  context/AuthContext.tsx   Super Admin session
  lib/api.ts         Axios client (access token in sessionStorage, refresh token in an httpOnly cookie)
  lib/utils.ts       formatting, state labels and colors
  lib/theme.ts, themeBoot.ts  theme choice (saved in this browser, applied before first paint)
  types/index.ts     shared types
```

## Configuration files

| File | Purpose |
| --- | --- |
| `package.json` | Dependencies and scripts (`npm run dev` serves on port 3004) |
| `package-lock.json` | Exact dependency versions (managed by npm) |
| `tsconfig.json` | TypeScript settings, including the `@/*` path alias |
| `.env.local.example` | `NEXT_PUBLIC_API_URL`: the backend base URL including `/api` |
