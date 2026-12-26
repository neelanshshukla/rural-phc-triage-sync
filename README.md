# Rural PHC Triage & Referral Sync (Government Portal UI — v2)

Offline-first store-and-forward PWA prototype styled as a clean Indian public-health portal (**tricolor accent bar, institutional navy header, bilingual EN/HI toggle, notice ticker, structured form sections, and high-contrast data tables**).

## Run locally
```bash
npm install
npm run dev
```

## Build static bundle (GitHub Pages / Vercel)
```bash
npm run build
```

## Screenshots for the deck
- `images/proto-intake.png` — Tab 1 (**Visit Intake Form**): click *Load Sample (REFER_NOW)* and capture.
- `images/proto-queue.png` — Tab 2 (**Sync Outbox**): toggle *Status: Offline*, save a visit, and capture.
- `images/proto-triage.png` — Tab 3 (**Triage & QR Token**): capture the `REFER_NOW` slip and QR token card.
