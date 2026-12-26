import { useEffect, useState } from 'preact/hooks';
import { db, makeQrToken, makeRecordId, sha256Hex } from './db';
import { evaluateTriage } from './triage';
import { clearMockServer, flushOutbox, loadAuditLog, loadServerRegistry } from './sync';
import type { ServerAuditEntry, VisitRecord, VisitType } from './types';

type Tab = 'intake' | 'queue' | 'triage' | 'registry';

export function App() {
  const [tab, setTab] = useState<Tab>('intake');
  const [lang, setLang] = useState<'en' | 'hi'>('en');
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [simulateSchemaReject, setSimulateSchemaReject] = useState<boolean>(false);

  // Form state
  const [patientName, setPatientName] = useState('');
  const [age, setAge] = useState('');
  const [village, setVillage] = useState('Ormanjhi Block');
  const [visitType, setVisitType] = useState<VisitType>('ANC');
  const [pregnant, setPregnant] = useState(true);
  const [severeHeadache, setSevereHeadache] = useState(false);
  const [blurredVision, setBlurredVision] = useState(false);
  const [highFever, setHighFever] = useState(false);
  const [followUp24h, setFollowUp24h] = useState(false);
  const [notes, setNotes] = useState('');
  const [consent, setConsent] = useState(true);

  const [outbox, setOutbox] = useState<VisitRecord[]>([]);
  const [lastSaved, setLastSaved] = useState<VisitRecord | null>(null);
  const [syncMsg, setSyncMsg] = useState<string>('');
  const [registry, setRegistry] = useState<Record<string, VisitRecord>>({});
  const [auditLog, setAuditLog] = useState<ServerAuditEntry[]>([]);

  async function refreshAll() {
    const rows = await db.outbox.orderBy('seq').reverse().toArray();
    setOutbox(rows);
    setRegistry(loadServerRegistry());
    setAuditLog(loadAuditLog());
  }

  useEffect(() => {
    refreshAll();
  }, []);

  async function handleSaveVisit(e: Event) {
    e.preventDefault();
    const parsedAge = age.trim() === '' ? null : Number(age);
    const triageResult = evaluateTriage({
      patient_name: patientName,
      age_years: parsedAge,
      village,
      visit_type: visitType,
      pregnant,
      severe_headache: severeHeadache,
      blurred_vision: blurredVision,
      high_fever: highFever,
      follow_up_24h: followUp24h,
    });

    const recordId = makeRecordId();
    const { token, expiresAt } = makeQrToken(recordId);
    const payloadCore = {
      record_id: recordId,
      patient_name: patientName.trim() || 'Unnamed',
      age_years: parsedAge,
      village: village.trim(),
      visit_type: visitType,
      pregnant,
      severe_headache: severeHeadache,
      blurred_vision: blurredVision,
      high_fever: highFever,
      follow_up_24h: followUp24h,
      triage: triageResult.level,
      consent,
    };
    const payloadSha256 = await sha256Hex(JSON.stringify(payloadCore));

    const record: VisitRecord = {
      record_id: recordId,
      device_id: 'CHW-JH-0412',
      schema_version: simulateSchemaReject ? '1.9' : '2.1',
      created_at: new Date().toISOString(),
      state: 'QUEUED',
      payload_sha256: payloadSha256,
      consent,
      patient_name: patientName.trim() || 'Unnamed',
      age_years: parsedAge,
      village: village.trim(),
      visit_type: visitType,
      pregnant,
      severe_headache: severeHeadache,
      blurred_vision: blurredVision,
      high_fever: highFever,
      follow_up_24h: followUp24h,
      notes: notes.trim(),
      triage: triageResult.level,
      triage_reasons: triageResult.reasons,
      qr_token: token,
      token_expires_at: expiresAt,
    };

    const seq = await db.outbox.add(record);
    record.seq = seq;
    setLastSaved(record);
    setSyncMsg(`Record saved locally to IndexedDB outbox (seq #${seq}). Ready for store-and-forward sync.`);
    await refreshAll();
    setTab('triage');
  }

  async function handleSyncNow() {
    const res = await flushOutbox(isOnline, simulateSchemaReject);
    setSyncMsg(res.message);
    await refreshAll();
  }

  async function handleResetDemo() {
    await db.outbox.clear();
    clearMockServer();
    setLastSaved(null);
    setSyncMsg('Local outbox and mock central registry have been reset.');
    await refreshAll();
  }

  function fillPreEclampsiaSample() {
    setPatientName('Sunita Devi');
    setAge('26');
    setVillage('Ormanjhi Block');
    setVisitType('ANC');
    setPregnant(true);
    setSevereHeadache(true);
    setBlurredVision(true);
    setHighFever(false);
    setFollowUp24h(false);
    setConsent(true);
    setNotes('BP check pending at PHC');
  }

  const pendingCount = outbox.filter((r) => r.state === 'QUEUED' || r.state === 'FAILED').length;
  const rejectedCount = outbox.filter((r) => r.state === 'REJECTED').length;

  return (
    <div class="gov-page">
      {/* Top Tricolor Accent Band */}
      <div class="tricolor-bar" aria-hidden="true">
        <span class="saffron" />
        <span class="white" />
        <span class="green" />
      </div>

      {/* Utility Strip */}
      <div class="utility-strip">
        <div class="shell-inner utility-flex">
          <div class="utility-left">
            <span>Rural Primary Health Care Portal &mdash; Jharkhand Block Field Prototype</span>
          </div>
          <div class="utility-right">
            <a href="#main-content" class="skip-link">Skip to Main Content</a>
            <span class="sep">|</span>
            <button
              type="button"
              class={`net-pill ${isOnline ? 'online' : 'offline'}`}
              onClick={() => setIsOnline(!isOnline)}
              title="Toggle simulated network state"
            >
              {isOnline ? 'Status: Online' : 'Status: Offline'}
            </button>
            <span class="sep">|</span>
            <button
              type="button"
              class="lang-btn"
              onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
            >
              {lang === 'en' ? 'हिन्दी' : 'English'}
            </button>
          </div>
        </div>
      </div>

      {/* Institutional Header */}
      <header class="gov-header">
        <div class="shell-inner header-flex">
          <div class="brand">
            <div class="emblem-box" aria-hidden="true">
              <svg viewBox="0 0 40 40" width="42" height="42">
                <circle cx="20" cy="20" r="18" fill="#ffffff" stroke="#0b3c5d" stroke-width="2" />
                <path d="M17 10h6v7h7v6h-7v7h-6v-7h-7v-6h7z" fill="#0b3c5d" />
              </svg>
            </div>
            <div>
              <p class="dept-kicker">
                {lang === 'en'
                  ? 'PRIMARY HEALTH CENTRE · OFFLINE-FIRST REFERRAL SYSTEM'
                  : 'प्राथमिक स्वास्थ्य केंद्र · ऑफ़लाइन-प्रथम रेफरल प्रणाली'}
              </p>
              <h1>
                {lang === 'en'
                  ? 'Rural PHC Triage & Referral Sync'
                  : 'ग्रामीण PHC ट्रायज और रेफरल सिंक'}
              </h1>
              <p class="subtitle">
                Prototype Submission &middot; Team D-variables &middot; IIIT Ranchi (Device ID: CHW-JH-0412)
              </p>
            </div>
          </div>
          <div class="header-meta">
            <div class="meta-badge">Schema v2.1</div>
            <div class="meta-sub">Decision-Support Prototype</div>
          </div>
        </div>
      </header>

      {/* Primary Navy Navigation Bar */}
      <nav class="gov-nav" aria-label="Primary Navigation">
        <div class="shell-inner nav-flex">
          <button
            type="button"
            class={tab === 'intake' ? 'active' : ''}
            onClick={() => setTab('intake')}
          >
            {lang === 'en' ? '1. Visit Intake Form' : '1. विज़िट फ़ॉर्म'}
          </button>
          <button
            type="button"
            class={tab === 'queue' ? 'active' : ''}
            onClick={() => setTab('queue')}
          >
            {lang === 'en'
              ? `2. Sync Outbox (${pendingCount + rejectedCount})`
              : `2. सिंक आउटबॉक्स (${pendingCount + rejectedCount})`}
          </button>
          <button
            type="button"
            class={tab === 'triage' ? 'active' : ''}
            onClick={() => setTab('triage')}
          >
            {lang === 'en' ? '3. Triage & QR Token' : '3. ट्रायज और QR'}
          </button>
          <button
            type="button"
            class={tab === 'registry' ? 'active' : ''}
            onClick={() => setTab('registry')}
          >
            {lang === 'en'
              ? `4. Central Registry (${Object.keys(registry).length})`
              : `4. केंद्रीय रजिस्ट्री (${Object.keys(registry).length})`}
          </button>
        </div>
      </nav>

      {/* Informational Notice Strip */}
      <div class="ticker-strip">
        <div class="shell-inner">
          <strong>Notice:</strong> Local store-and-forward mode is active (IndexedDB). Records entered without internet remain queued until server acknowledgement (ACK).
        </div>
      </div>

      {/* Main Content */}
      <main id="main-content" class="shell-inner main-area">
        <div class="breadcrumb">
          Home &rsaquo; Health Services &rsaquo; <span>PHC Triage &amp; Referral Sync</span>
        </div>

        {syncMsg && (
          <div class="gov-alert" role="status">
            <strong>System Message:</strong> {syncMsg}
          </div>
        )}

        {tab === 'intake' && (
          <form class="gov-panel" onSubmit={handleSaveVisit}>
            <div class="panel-header">
              <h2>
                {lang === 'en'
                  ? 'Form A: Patient Visit Intake & Red-Flag Screening'
                  : 'प्रपत्र क: रोगी विज़िट प्रविष्टि और जाँच'}
              </h2>
              <button type="button" class="sample-btn" onClick={fillPreEclampsiaSample}>
                Load Sample (REFER_NOW)
              </button>
            </div>

            <div class="panel-body">
              <div class="section-label">I. Patient &amp; Location Details</div>
              <div class="grid-2">
                <label>
                  {lang === 'en' ? 'Patient Name *' : 'रोगी का नाम *'}
                  <input
                    type="text"
                    value={patientName}
                    onInput={(e) => setPatientName((e.target as HTMLInputElement).value)}
                    placeholder="e.g., Sunita Devi"
                  />
                </label>
                <label>
                  {lang === 'en' ? 'Age (years) *' : 'आयु (वर्ष) *'}
                  <input
                    type="number"
                    min="0"
                    value={age}
                    onInput={(e) => setAge((e.target as HTMLInputElement).value)}
                    placeholder="e.g., 26"
                  />
                </label>
              </div>

              <div class="grid-2">
                <label>
                  {lang === 'en' ? 'Village / Block *' : 'गाँव / ब्लॉक *'}
                  <input
                    type="text"
                    value={village}
                    onInput={(e) => setVillage((e.target as HTMLInputElement).value)}
                  />
                </label>
                <label>
                  {lang === 'en' ? 'Visit Category' : 'विज़िट श्रेणी'}
                  <select
                    value={visitType}
                    onChange={(e) => setVisitType((e.target as HTMLSelectElement).value as VisitType)}
                  >
                    <option value="ANC">Antenatal Care (ANC)</option>
                    <option value="CHILD_HEALTH">Child Health</option>
                    <option value="GENERAL_REFERRAL">General Referral</option>
                  </select>
                </label>
              </div>

              <div class="section-label">II. Deterministic Danger-Sign Checklist (Runs Offline)</div>
              <fieldset class="checks">
                <label class="check">
                  <input
                    type="checkbox"
                    checked={pregnant}
                    onChange={(e) => setPregnant((e.target as HTMLInputElement).checked)}
                  />
                  Pregnant
                </label>
                <label class="check">
                  <input
                    type="checkbox"
                    checked={severeHeadache}
                    onChange={(e) => setSevereHeadache((e.target as HTMLInputElement).checked)}
                  />
                  Severe headache
                </label>
                <label class="check">
                  <input
                    type="checkbox"
                    checked={blurredVision}
                    onChange={(e) => setBlurredVision((e.target as HTMLInputElement).checked)}
                  />
                  Blurred vision
                </label>
                <label class="check">
                  <input
                    type="checkbox"
                    checked={highFever}
                    onChange={(e) => setHighFever((e.target as HTMLInputElement).checked)}
                  />
                  High fever
                </label>
                <label class="check">
                  <input
                    type="checkbox"
                    checked={followUp24h}
                    onChange={(e) => setFollowUp24h((e.target as HTMLInputElement).checked)}
                  />
                  Follow-up required within 24h
                </label>
              </fieldset>

              <label>
                {lang === 'en' ? 'Field Worker Remarks (optional)' : 'स्वास्थ्य कर्मी टिप्पणी'}
                <textarea
                  rows={2}
                  value={notes}
                  onInput={(e) => setNotes((e.target as HTMLTextAreaElement).value)}
                  placeholder="Observations recorded on device"
                />
              </label>

              <div class="consent-box">
                <label class="check">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent((e.target as HTMLInputElement).checked)}
                  />
                  <strong>Consent Declaration:</strong> Patient consent obtained before queuing record for sync.
                </label>
                <label class="check muted">
                  <input
                    type="checkbox"
                    checked={simulateSchemaReject}
                    onChange={(e) => setSimulateSchemaReject((e.target as HTMLInputElement).checked)}
                  />
                  Simulate outdated schema (v1.9) rejection
                </label>
              </div>

              <div class="actions">
                <button type="submit" class="gov-btn-primary">
                  Save to Offline Outbox
                </button>
              </div>
            </div>
          </form>
        )}

        {tab === 'queue' && (
          <section class="gov-panel">
            <div class="panel-header">
              <h2>Device-Local Outbox Queue (IndexedDB)</h2>
              <div class="btn-row">
                <button type="button" class="gov-btn-primary" onClick={handleSyncNow}>
                  Flush Outbox (Sync Now)
                </button>
                <button type="button" class="gov-btn-secondary" onClick={handleResetDemo}>
                  Reset Demo Data
                </button>
              </div>
            </div>
            <div class="panel-body">
              <p class="meta">
                Batch limit: 50 records &middot; Retry triggers: online event, focus/resume, manual flush &middot; Confirmed (ACKED) records are cleared from local outbox.
              </p>
              {outbox.length === 0 ? (
                <div class="empty-box">No pending or rejected records in the local outbox.</div>
              ) : (
                <div class="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Seq</th>
                        <th>Patient Name</th>
                        <th>Triage Level</th>
                        <th>Sync State</th>
                        <th>Schema</th>
                        <th>Record ID</th>
                        <th>Remarks / Reason</th>
                      </tr>
                    </thead>
                    <tbody>
                      {outbox.map((r) => (
                        <tr key={r.record_id}>
                          <td class="mono">#{r.seq}</td>
                          <td>{r.patient_name}</td>
                          <td>
                            <span class={`badge ${r.triage.toLowerCase()}`}>{r.triage}</span>
                          </td>
                          <td>
                            <span class={`badge state-${r.state.toLowerCase()}`}>{r.state}</span>
                          </td>
                          <td class="mono">{r.schema_version}</td>
                          <td class="mono">{r.record_id.slice(0, 12)}&hellip;</td>
                          <td>{r.reject_reason || (r.consent ? 'Ready for HTTPS batch upload' : 'Consent missing')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        )}

        {tab === 'triage' && (
          <section class="gov-panel">
            <div class="panel-header">
              <h2>Triage Assessment &amp; Single-Use Referral Token</h2>
            </div>
            <div class="panel-body">
              {!lastSaved ? (
                <div class="empty-box">
                  Save a visit record in Form A to generate the deterministic triage classification and QR handoff token.
                </div>
              ) : (
                <div class="triage-slip">
                  <div class="triage-top">
                    <div>
                      <p class="label">CLASSIFICATION (FIXED ON-DEVICE RULES)</p>
                      <p class={`decision ${lastSaved.triage.toLowerCase()}`}>{lastSaved.triage}</p>
                      <ul class="reasons">
                        {lastSaved.triage_reasons.map((msg) => (
                          <li key={msg}>{msg}</li>
                        ))}
                      </ul>
                    </div>
                    <div class="qr-box">
                      <div class="qr-title">REFERRAL TOKEN</div>
                      <div class="qr-grid" aria-hidden="true" />
                      <p class="mono qr-code">{lastSaved.qr_token}</p>
                      <p class="qr-exp">Single-use &middot; Valid 24 hrs</p>
                    </div>
                  </div>
                  <dl class="kv">
                    <div><dt>record_id</dt><dd class="mono">{lastSaved.record_id}</dd></div>
                    <div><dt>device_id</dt><dd class="mono">{lastSaved.device_id}</dd></div>
                    <div><dt>seq</dt><dd class="mono">#{lastSaved.seq}</dd></div>
                    <div><dt>state</dt><dd class="mono">{lastSaved.state}</dd></div>
                    <div><dt>payload_sha256</dt><dd class="mono">{lastSaved.payload_sha256.slice(0, 24)}&hellip;</dd></div>
                    <div><dt>created_at</dt><dd class="mono">{lastSaved.created_at}</dd></div>
                  </dl>
                  <p class="disclaimer">
                    Disclaimer: Example triage rules shown for decision-support routing only. Clinical approval is required prior to field deployment.
                  </p>
                </div>
              )}
            </div>
          </section>
        )}

        {tab === 'registry' && (
          <section class="gov-panel">
            <div class="panel-header">
              <h2>Central Registry &amp; SHA-256 Audit Log (Mock)</h2>
            </div>
            <div class="panel-body">
              <p class="meta">
                Records are upserted idempotently by <code>record_id</code>. Every audit log entry chains cryptographically to the previous hash.
              </p>
              {Object.keys(registry).length === 0 ? (
                <div class="empty-box">Flush queued records from the Sync Outbox to populate the central registry.</div>
              ) : (
                <>
                  <div class="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Record ID</th>
                          <th>Patient Name</th>
                          <th>Village / Block</th>
                          <th>Triage Level</th>
                          <th>QR Token</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.values(registry).map((r) => (
                          <tr key={r.record_id}>
                            <td class="mono">{r.record_id.slice(0, 12)}&hellip;</td>
                            <td>{r.patient_name}</td>
                            <td>{r.village}</td>
                            <td><span class={`badge ${r.triage.toLowerCase()}`}>{r.triage}</span></td>
                            <td class="mono">{r.qr_token}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <h3 class="subhead">Audit Trail Entries ({auditLog.length})</h3>
                  <div class="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Seq</th>
                          <th>Event Type</th>
                          <th>Record ID</th>
                          <th>Previous Hash</th>
                          <th>Entry Hash</th>
                        </tr>
                      </thead>
                      <tbody>
                        {auditLog.map((a) => (
                          <tr key={a.seq}>
                            <td class="mono">{a.seq}</td>
                            <td class="mono">{a.event}</td>
                            <td class="mono">{a.record_id.slice(0, 10)}&hellip;</td>
                            <td class="mono">{a.prev_hash.slice(0, 10)}&hellip;</td>
                            <td class="mono">{a.entry_hash.slice(0, 10)}&hellip;</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </section>
        )}
      </main>

      {/* Official Style Footer */}
      <footer class="gov-footer">
        <div class="shell-inner footer-flex">
          <div>
            <strong>Rural PHC Triage &amp; Referral Sync (Prototype)</strong><br />
            Craft N Code &ndash; Jharkhand State Qualifier (HealthTech Track) &middot; Team D-variables, IIIT Ranchi
          </div>
          <div class="footer-right">
            Design Target: Offline-First &middot; Open Web Standards &middot; Not a Live Government Portal
          </div>
        </div>
      </footer>
    </div>
  );
}
