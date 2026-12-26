# Rural PHC Triage & Referral Sync

Offline-first store-and-forward PWA prototype for rural primary health centres. Built with **TypeScript, Preact, Vite, and Dexie.js (IndexedDB)** using an institutional public-health portal UI.

> **Track:** HealthTech &nbsp;|&nbsp; **Event:** Craft N Code – Jharkhand State Qualifier (IIIT Bhubaneswar) &nbsp;|&nbsp; **Team:** D-variables (IIIT Ranchi)

---

## System Architecture

```mermaid
flowchart LR
    A[CHW Intake Form<br/>Preact + TypeScript] --> B[Deterministic Triage<br/>Fixed Red-Flag Rules]
    B --> C[(Device-Local Outbox<br/>Dexie.js / IndexedDB)]
    C -->|Online / Focus / Manual Sync<br/>Batch <= 50 over HTTPS| D[Sync Manager<br/>Retry + Backoff]
    D -->|ACK| E[(Central Registry<br/>Upsert by record_id)]
    D -->|REJECTED| C
    E --> F[SHA-256 Hash-Chained<br/>Audit Log]
```

## Sync State Machine

```mermaid
stateDiagram-v2
    [*] --> QUEUED : Save offline
    QUEUED --> SENDING : Flush batch (seq order)
    SENDING --> ACKED : Server confirms
    SENDING --> FAILED : Network drop
    FAILED --> SENDING : Retry (2s -> 5m + jitter)
    SENDING --> REJECTED : Invalid schema / no consent
    REJECTED --> QUEUED : Fix & resend
    ACKED --> [*] : Removed from local outbox
```

## Triage Decision Flow (On-Device)

```mermaid
flowchart TD
    S[Visit Record Submitted] --> Q1{All required<br/>fields filled?}
    Q1 -- No --> NR[NEEDS_REVIEW]
    Q1 -- Yes --> Q2{Danger sign<br/>present?}
    Q2 -- Yes --> RN[REFER_NOW<br/>+ QR Referral Token]
    Q2 -- No --> Q3{Follow-up<br/>within 24h?}
    Q3 -- Yes --> R24[REFER_24H]
    Q3 -- No --> RT[ROUTINE]
```

---

## Key Engineering Highlights

| Component | Implementation | Purpose |
| :--- | :--- | :--- |
| **Offline Outbox** | Dexie.js on IndexedDB | Persists visits locally before any network call |
| **Idempotency** | `record_id` + `seq` + `payload_sha256` | Prevents duplicate records and detects tampering |
| **QR Handoff** | Single-use token (`24h` expiry) | Traces patient from CHW visit to PHC scan |
| **Audit Trail** | SHA-256 hash chain (`prev_hash` → `entry_hash`) | Tamper-evident event log in central registry |
| **Cross-Device** | Responsive PWA (Android / PC) | Runs in low-cost Android and desktop browsers |

---

## Prototype Targets (Simulated)

| Metric | Target | Notes |
| :--- | :--- | :--- |
| Data loss across offline/online transitions | `0%` | Pending records stay in IndexedDB until `ACKED` |
| Local intake save latency | `< 2s` | Non-blocking write on device |
| Batch flush size | `<= 50` records | Ordered by device `seq` |

*Prototype simulation targets only — not audited clinical claims. Triage rules shown are examples and require clinical approval before field deployment.*

---

## Run Locally

```bash
npm install
npm run dev
```

## Production Build

```bash
npm run build
npm run preview
```

---

## Project Structure

```text
src/
├── App.tsx       # 4-tab portal UI (Intake, Outbox, Triage/QR, Registry)
├── db.ts         # Dexie.js schema, SHA-256 helper, QR token generator
├── sync.ts       # Store-and-forward batch flush & mock audit log
├── triage.ts     # Deterministic on-device red-flag rules
├── types.ts      # Record & audit entry TypeScript interfaces
└── styles.css    # Government portal stylesheet
```
