import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

type Ev = { doc: string; page: number; line: number; quote: string; verification: string };
type Source = {
  id: string;
  method: string;
  mode: string;
  pages: string[];
  fields: Record<string, { value: string; evidence: Ev }>;
  rows: { day: number; description: string; label: string; amount: string; evidence: Ev }[];
};
type Recon = {
  opening: number | null;
  reported_closing: number | null;
  computed_closing: number | null;
  difference: number | null;
  status: string;
  transaction_count: number;
  require_closing_balance: boolean;
};
type Result = {
  outcome: string;
  note: string;
  version: string;
  flags: string[];
  warnings?: string[];
  reconciliation?: Recon;
  metrics: Record<string, number | null>;
  rules: { id: string; description: string; status: string; explanation: string; evidence: Ev[] }[];
};
type FileCase = {
  id: string;
  revision: number;
  docs: Record<string, Source>;
  terms: Record<string, string | number>;
  result: Result;
  decision: { choice: string; actor: string; reason: string } | null;
};
type Entry = { id: string; status: string; outcome: string };
type History = {
  at: string;
  actor: string;
  revision: number;
  action: string;
  reason: string;
  policy: string;
  recommendation: string;
};
type FocusRef = { role: string; doc: string; page: number; line: number };

async function request<T,>(url: string, body?: object): Promise<T> {
  const r = await fetch(
    url,
    body instanceof FormData
      ? { method: 'POST', body }
      : body
        ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
        : {}
  );
  if (!r.ok) {
    const e = await r.json();
    throw Error(typeof e.detail === 'string' ? e.detail : 'Check the form values and try again.');
  }
  return r.json();
}

const terms = ['amount', 'rate', 'months'];
const labels = ['Requested amount (INR)', 'Annual rate (%)', 'Term (months)'];
function LoanTerms({ values }: { values: Record<string, string | number> }) {
  return (
    <div className="grid">
      {terms.map((k, i) => (
        <label key={k}>
          {labels[i]}
          <input required name={k} type="number" step={k === 'months' ? '1' : 'any'} defaultValue={values[k]} />
        </label>
      ))}
    </div>
  );
}

const fmt = (n: number | null, key: string) =>
  n === null
    ? 'Unavailable'
    : key === 'foir'
      ? (n * 100).toFixed(2) + '%'
      : key === 'bounces'
        ? String(n)
        : 'INR ' + Math.round(n).toLocaleString('en-IN');

const fmtMoney = (n: number | null) =>
  n === null ? 'Not reported' : 'INR ' + n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

function Metrics({ result }: { result: Result }) {
  return (
    <div className="metrics">
      {Object.entries(result.metrics).map(([k, v]) => (
        <div key={k}>
          <small>{k.replace(/_/g, ' ')}</small>
          <strong>{fmt(v, k)}</strong>
        </div>
      ))}
    </div>
  );
}

function splitTokens(raw?: string) {
  return (raw || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function badgeMeta(token: string): { label: string; tone: string } {
  const t = token.toLowerCase();
  if (t === 'deterministic') return { label: 'Deterministic', tone: 'det' };
  if (t === 'offline') return { label: 'Offline', tone: 'muted' };
  if (t === 'live model') return { label: 'Live LLM', tone: 'llm' };
  if (t === 'model unavailable') return { label: 'Model unavailable', tone: 'warn' };
  if (t === 'ocr') return { label: 'OCR', tone: 'ocr' };
  if (t === 'ocr unavailable') return { label: 'OCR unavailable', tone: 'danger' };
  if (t === 'ruled table') return { label: 'Ruled table', tone: 'det' };
  if (t === 'pdf text') return { label: 'PDF text', tone: 'muted' };
  if (t === 'text') return { label: 'Text', tone: 'muted' };
  return { label: token, tone: 'muted' };
}

function ProcessingBadges({ method, mode }: { method?: string; mode?: string }) {
  const tokens = Array.from(new Set([...splitTokens(mode), ...splitTokens(method)]));
  if (!tokens.length) return null;
  return (
    <div className="badges">
      {tokens.map((tok) => {
        const m = badgeMeta(tok);
        return (
          <span key={tok} className={'badge badge-' + m.tone}>
            {m.label}
          </span>
        );
      })}
    </div>
  );
}

function roleForDoc(docs: Record<string, Source>, docId: string): string {
  return Object.entries(docs).find(([, d]) => d.id === docId)?.[0] || Object.keys(docs)[0] || 'statement';
}

function reconLabel(status: string): { text: string; tone: string } {
  if (status === 'matched') return { text: 'Reconciled', tone: 'pass' };
  if (status === 'mismatch') return { text: 'Mismatch', tone: 'fail' };
  if (status === 'missing_closing') return { text: 'Closing balance missing', tone: 'warn' };
  return { text: 'Opening balance missing', tone: 'fail' };
}

function ReconciliationCard({ recon, warnings }: { recon: Recon; warnings?: string[] }) {
  const badge = reconLabel(recon.status);
  return (
    <section className="recon-card">
      <div className="top">
        <h2>Statement reconciliation</h2>
        <span className={'status-pill status-' + badge.tone}>{badge.text}</span>
      </div>
      <div className="recon-grid">
        <div>
          <small>Opening balance</small>
          <strong>{fmtMoney(recon.opening)}</strong>
        </div>
        <div>
          <small>Computed closing</small>
          <strong>{fmtMoney(recon.computed_closing)}</strong>
        </div>
        <div>
          <small>Reported closing</small>
          <strong>{fmtMoney(recon.reported_closing)}</strong>
        </div>
        <div>
          <small>Difference</small>
          <strong>{recon.difference === null ? 'N/A' : fmtMoney(recon.difference)}</strong>
        </div>
        <div>
          <small>Transactions</small>
          <strong>{recon.transaction_count}</strong>
        </div>
      </div>
      {warnings && warnings.length > 0 && (
        <div className="warning-list">
          {warnings.map((w) => (
            <p key={w}>{w}</p>
          ))}
        </div>
      )}
    </section>
  );
}

function EvidencePane({
  docs,
  route,
  focus,
  onSelectRole,
}: {
  docs: Record<string, Source>;
  route: string;
  focus: FocusRef | null;
  onSelectRole: (role: string) => void;
}) {
  const roles = Object.keys(docs);
  const activeRole = focus && docs[focus.role] ? focus.role : roles[0];
  const doc = activeRole ? docs[activeRole] : null;
  const [pageIdx, setPageIdx] = useState(0);
  const lineRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (focus && focus.role === activeRole) {
      setPageIdx(Math.max(0, focus.page - 1));
    }
  }, [focus, activeRole]);

  useEffect(() => {
    if (lineRef.current) {
      lineRef.current.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [focus, pageIdx, activeRole]);

  if (!doc) {
    return (
      <section className="evidence-pane">
        <p className="muted-note">No documents uploaded.</p>
      </section>
    );
  }
  const pages = doc.pages.length ? doc.pages : [''];
  const safePage = Math.min(pageIdx, pages.length - 1);
  const lines = pages[safePage]
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  const targetLine = focus && focus.doc === doc.id && focus.page === safePage + 1 ? focus.line : null;

  return (
    <section className="evidence-pane">
      <div className="top">
        <h2>Document evidence</h2>
        <a href={route + '/original/' + doc.id} target="_blank" rel="noreferrer">
          Open original
        </a>
      </div>
      <div className="doc-switch" role="tablist">
        {roles.map((r) => (
          <button
            type="button"
            role="tab"
            aria-selected={r === activeRole}
            key={r}
            className={r === activeRole ? 'active' : ''}
            onClick={() => {
              onSelectRole(r);
              setPageIdx(0);
            }}
          >
            {r === 'slip' ? 'Salary slip' : 'Bank statement'}
          </button>
        ))}
      </div>
      <ProcessingBadges method={doc.method} mode={doc.mode} />
      {pages.length > 1 && (
        <div className="page-switch">
          {pages.map((_, i) => (
            <button
              type="button"
              key={i}
              className={i === safePage ? 'active' : ''}
              onClick={() => setPageIdx(i)}
            >
              Page {i + 1}
            </button>
          ))}
        </div>
      )}
      <div className="doc-lines">
        {lines.length === 0 ? (
          <p className="muted-note">No readable text on this page.</p>
        ) : (
          lines.map((txt, idx) => {
            const lineNo = idx + 1;
            const isHit = targetLine === lineNo;
            return (
              <div key={lineNo} ref={isHit ? lineRef : undefined} className={'doc-line' + (isHit ? ' highlighted' : '')}>
                <span className="line-no">{lineNo}</span>
                <span className="line-text">{txt}</span>
              </div>
            );
          })
        )}
      </div>
      {Object.keys(doc.fields).length > 0 && (
        <div className="compact-fields">
          <small>Extracted fields</small>
          {Object.entries(doc.fields).map(([k, f]) => (
            <div key={k} className="kv">
              <span>{k}</span>
              <b>{f.value}</b>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function formatClock() {
  const now = new Date();
  let hours = now.getHours();
  const minutes = now.getMinutes().toString().padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${hours}:${minutes} ${ampm}`;
}

function StarIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </svg>
  );
}

function ArrowUpRightIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <line x1="7" y1="17" x2="17" y2="7" />
      <polyline points="7 7 17 7 17 17" />
    </svg>
  );
}

function Desk() {
  const [queue, Q] = useState<Entry[]>([]);
  const [file, F] = useState<FileCase | null>(null);
  const [tab, T] = useState('Assessment');
  const [error, E] = useState('');
  const [busy, B] = useState(false);
  const [history, H] = useState<History[]>([]);
  const [sim, S] = useState<Result | null>(null);
  const [adding, A] = useState(false);
  const [target, C] = useState('');
  const [focus, setFocus] = useState<FocusRef | null>(null);
  const [search, setSearch] = useState('');
  const [outcomeFilter, setOutcomeFilter] = useState<string>('All');
  const [clock, setClock] = useState(formatClock());
  const [scrolled, setScrolled] = useState(false);

  const heroRef = useRef<HTMLDivElement | null>(null);
  const base = '/api/cases';

  async function run(fn: () => Promise<void>) {
    B(true);
    E('');
    try {
      await fn();
    } catch (e) {
      E(String(e));
    } finally {
      B(false);
    }
  }

  async function refresh() {
    const q = await request<Entry[]>(base);
    Q(q);
    return q;
  }

  async function open(id: string) {
    const f = await request<FileCase>(base + '/' + id);
    F(f);
    A(false);
    T('Assessment');
    S(null);
    C('');
    const firstRole = Object.keys(f.docs)[0];
    setFocus(firstRole ? { role: firstRole, doc: f.docs[firstRole].id, page: 1, line: 0 } : null);
    H(await request<History[]>(base + '/' + id + '/audit'));
  }

  useEffect(() => {
    void run(async () => {
      const q = await refresh();
      if (q.length) await open(q[0].id);
      else A(true);
    });
  }, []);

  // Live clock
  useEffect(() => {
    const id = window.setInterval(() => setClock(formatClock()), 30000);
    return () => window.clearInterval(id);
  }, []);

  // Reveal observer + nav scroll + parallax
  useEffect(() => {
    const revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) entry.target.classList.add('active');
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -40px 0px' }
    );
    document.querySelectorAll('.reveal').forEach((el) => revealObserver.observe(el));

    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 50);
      if (heroRef.current && y < 1000) {
        heroRef.current.style.transform = `translateY(${y * 0.35}px)`;
        heroRef.current.style.opacity = String(Math.max(0, 1 - y / 620));
      }
      const cardsOffset = Math.max(-40, Math.min(40, (y - 900) * 0.04));
      document.querySelectorAll<HTMLElement>('.parallax-card-up').forEach((el) => {
        el.style.setProperty('--scroll-offset-up', `${-cardsOffset}px`);
      });
      document.querySelectorAll<HTMLElement>('.parallax-card-down').forEach((el) => {
        el.style.setProperty('--scroll-offset-down', `${cardsOffset}px`);
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => {
      revealObserver.disconnect();
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  function scrollToSection(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function startNewIntake() {
    A(true);
    E('');
    scrollToSection('desk');
  }

  function jumpToDesk(filter = 'All') {
    setOutcomeFilter(filter);
    A(false);
    scrollToSection('desk');
  }

  const route = base + '/' + file?.id;

  async function submit(e: React.FormEvent<HTMLFormElement>, action: string) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const values = Object.fromEntries(data);
    await run(async () => {
      if (action === 'create') {
        for (const [k, v] of data) if (v instanceof File && !v.size) data.delete(k);
        const f = await request<FileCase>(base, data);
        await refresh();
        await open(f.id);
        return;
      }
      if (action === 'document') {
        data.set('revision', String(file?.revision));
        const f = await request<FileCase>(route + '/document', data);
        await refresh();
        await open(f.id);
        return;
      }
      if (action === 'simulate') {
        S(await request<Result>(route + '/simulate', { ...values, months: Number(values.months) }));
        return;
      }
      const [role, field, index] = target.split('/');
      const body = action === 'correct' ? { ...values, role, field, row: index === undefined ? null : Number(index) } : values;
      const f = await request<FileCase>(route + '/' + action, { ...body, revision: file?.revision });
      await refresh();
      await open(f.id);
    });
  }

  const reviewer = (
    <div className="grid">
      <label>
        Reviewer
        <input required name="actor" maxLength={80} placeholder="Your name" />
      </label>
      <label>
        Justification
        <input required minLength={3} name="reason" maxLength={600} placeholder="Brief audit note" />
      </label>
    </div>
  );

  const options = file
    ? Object.entries(file.docs).flatMap(([role, d]) => [
        ...Object.keys(d.fields).map((k) => [role + '/' + k, role + ' / ' + k + ' = ' + d.fields[k].value]),
        ...d.rows.map((r, i) => [role + '/label/' + i, r.description + ' = ' + r.label]),
      ])
    : [];

  const allModes = file ? Object.values(file.docs).map((d) => d.mode).join(', ') : '';
  const allMethods = file ? Object.values(file.docs).map((d) => d.method).join(', ') : '';

  const counts = {
    total: queue.length,
    approve: queue.filter((q) => q.outcome === 'Approve').length,
    refer: queue.filter((q) => q.outcome === 'Refer').length,
    reject: queue.filter((q) => q.outcome === 'Reject').length,
  };

  const filteredQueue = queue.filter((q) => {
    const matchesSearch =
      !search.trim() ||
      q.id.toLowerCase().includes(search.toLowerCase()) ||
      q.status.toLowerCase().includes(search.toLowerCase());
    const matchesOutcome = outcomeFilter === 'All' || q.outcome === outcomeFilter;
    return matchesSearch && matchesOutcome;
  });

  function jumpTo(ev: Ev) {
    if (!file) return;
    const role = roleForDoc(file.docs, ev.doc);
    setFocus({ role, doc: ev.doc, page: ev.page, line: ev.line });
  }

  return (
    <div className="app-shell">
      <div className="noise-overlay" aria-hidden="true" />

      {/* Navigation */}
      <nav id="main-nav" className={scrolled ? 'scrolled' : ''}>
        <div className="container nav-inner">
          <a href="#top" className="nav-logo">
            Ledgerline.
          </a>

          <div className="nav-links">
            <a href="#overview">Overview</a>
            <a href="#workflow">Workflow</a>
            <a href="#desk">Loan Desk</a>
            <a href="/docs" target="_blank" rel="noreferrer">
              API Docs
            </a>
            <span className="nav-author">By Ronit</span>
          </div>

          <button type="button" className="nav-cta" onClick={startNewIntake}>
            Start Review
          </button>
        </div>
      </nav>

      {/* Hero Section */}
      <section id="top" className="hero-section">
        <div className="hero-bg">
          <div className="hero-bg-img-wrap">
            <img src="/assets/atmosphere.png" alt="" />
          </div>
          <div className="hero-bg-fade" />
        </div>

        <div className="hero-hand-left animate-float-left">
          <img src="/assets/hand-left.png" alt="" />
        </div>

        <div className="hero-hand-right animate-float-right">
          <img src="/assets/hand-right.png" alt="" />
        </div>

        <div ref={heroRef} className="hero-content">
          <div className="reveal active">
            <h1 className="hero-title">
              Ledgerline.
              <br />
              <span className="hero-italic">The loan desk copilot.</span>
            </h1>
          </div>

          <div className="reveal active" style={{ transitionDelay: '180ms' }}>
            <p className="hero-subtitle">
              We turn raw statements into verified decisions. An underwriting desk where every calculation cites its line.
            </p>
          </div>

          <div className="reveal active" style={{ transitionDelay: '340ms' }}>
            <div className="hero-cta-wrap">
              <div className="hero-cta-glow" />
              <button type="button" className="hero-cta-btn" onClick={() => jumpToDesk('All')}>
                Enter the Desk
              </button>
            </div>

            <div className="hero-meta">
              <span>{clock}</span>
              <span className="sep" />
              <span>{file?.result.version || 'SYN-NBFC-2.0'}</span>
              <span className="sep" />
              <span>{counts.total} Active Files</span>
            </div>
          </div>
        </div>
      </section>

      {/* Editorial Overview & Live Portfolio Strip */}
      <section id="overview" className="mission-section">
        <div className="container">
          <div className="mission-copy reveal">
            <h2>We design the quiet clarity behind every credit decision.</h2>
            <p>
              Elegance is precision. Ingest payslips and bank statements, reconcile every balance, and trace every policy
              finding back to the exact line before you sign.
            </p>
          </div>

          <div className="portfolio-strip">
            <button type="button" className="portfolio-stat reveal" onClick={() => jumpToDesk('All')}>
              <span className="stat-num">{String(counts.total).padStart(2, '0')}</span>
              <span className="stat-label">Applications</span>
            </button>
            <button
              type="button"
              className="portfolio-stat stat-approve reveal"
              style={{ transitionDelay: '90ms' }}
              onClick={() => jumpToDesk('Approve')}
            >
              <span className="stat-num">{String(counts.approve).padStart(2, '0')}</span>
              <span className="stat-label">Approved</span>
            </button>
            <button
              type="button"
              className="portfolio-stat stat-refer reveal"
              style={{ transitionDelay: '180ms' }}
              onClick={() => jumpToDesk('Refer')}
            >
              <span className="stat-num">{String(counts.refer).padStart(2, '0')}</span>
              <span className="stat-label">Referred</span>
            </button>
            <button
              type="button"
              className="portfolio-stat stat-reject reveal"
              style={{ transitionDelay: '270ms' }}
              onClick={() => jumpToDesk('Reject')}
            >
              <span className="stat-num">{String(counts.reject).padStart(2, '0')}</span>
              <span className="stat-label">Rejected</span>
            </button>
          </div>
        </div>
      </section>

      {/* Dual Parallax Action Cards */}
      <section id="workflow" className="cards-section">
        <div className="cards-dots" aria-hidden="true" />
        <div className="container">
          <div className="cards-heading reveal">
            <h2>
              Define your
              <br />
              <em>credit review</em>
            </h2>
          </div>

          <div className="cards-grid">
            <div className="parallax-card-down">
              <button
                type="button"
                className="editorial-card card-accent reveal"
                onClick={() => {
                  A(false);
                  T('Assessment');
                  scrollToSection('desk');
                }}
              >
                <div className="card-top">
                  <div className="card-icon">
                    <StarIcon />
                  </div>
                  <span className="card-num">01</span>
                </div>

                <div>
                  <h3>
                    Live
                    <br />
                    Assessment
                  </h3>
                  <p>
                    Inspect P01–P06 policy rules, line-cited document evidence, and real-time balance reconciliation.
                  </p>
                  <div className="card-footer-line">
                    <span>Open queue</span>
                    <span>{counts.total} cases →</span>
                  </div>
                </div>
              </button>
            </div>

            <div className="parallax-card-up">
              <button
                type="button"
                className="editorial-card card-dark reveal"
                style={{ transitionDelay: '150ms' }}
                onClick={startNewIntake}
              >
                <div className="card-top">
                  <div className="card-icon">
                    <ArrowUpRightIcon />
                  </div>
                  <span className="card-num">02</span>
                </div>

                <div>
                  <h3>
                    Fresh
                    <br />
                    Intake
                  </h3>
                  <p>
                    Upload a salary slip and bank statement PDF or text file to extract, simulate, and sign off.
                  </p>
                  <div className="card-footer-line">
                    <span>Process application</span>
                    <span>PDF / TXT →</span>
                  </div>
                </div>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Live Interactive Loan Desk Workspace */}
      <section id="desk" className="desk-section">
        <div className="container">
          <div className="desk-section-head reveal">
            <div>
              <span className="eyebrow">Connected to FastAPI backend</span>
              <h2>
                Underwriting <em>Workspace</em>
              </h2>
            </div>
            <div className="desk-header-actions">
              {file && !adding && (
                <a className="pill-ghost" href={route + '/note'}>
                  Export Decision Note
                </a>
              )}
              <button type="button" className="pill-accent" disabled={busy} onClick={startNewIntake}>
                + New Application
              </button>
            </div>
          </div>

          <div className="desk-frame">
            <aside className="desk-aside">
              <div className="aside-top">
                <h3>Applications</h3>
                <button
                  type="button"
                  className="btn-new"
                  disabled={busy}
                  onClick={() => {
                    A(true);
                    E('');
                  }}
                >
                  + New
                </button>
              </div>

              <input
                type="search"
                className="queue-search"
                placeholder="Search case ID or status..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search applications"
              />

              <div className="filter-pills">
                {['All', 'Approve', 'Refer', 'Reject'].map((f) => (
                  <button
                    key={f}
                    type="button"
                    className={'filter-chip' + (outcomeFilter === f ? ' active' : '')}
                    onClick={() => setOutcomeFilter(f)}
                  >
                    {f}
                  </button>
                ))}
              </div>

              <div className="queue-list">
                {filteredQueue.length === 0 ? (
                  <p className="muted-note">No matching applications.</p>
                ) : (
                  filteredQueue.map((q) => (
                    <button
                      type="button"
                      disabled={busy}
                      className={'item ' + (file?.id === q.id && !adding ? 'selected' : '')}
                      key={q.id}
                      onClick={() => run(() => open(q.id))}
                    >
                      <div className="item-top">
                        <b>{q.id}</b>
                        <span className={'outcome-dot ' + q.outcome.toLowerCase()} title={q.outcome} />
                      </div>
                      <small>{q.status}</small>
                    </button>
                  ))
                )}
              </div>
            </aside>

            <article className="desk-article" aria-busy={busy}>
              {error && <p role="alert">{error}</p>}
              {busy && (
                <div className="status-bar" role="status">
                  <span className="status-spinner" />
                  <span>Processing request...</span>
                </div>
              )}

              {adding ? (
                <>
                  <small className="breadcrumb">Personal lending / Intake</small>
                  <div className="top title-row">
                    <h1>New application</h1>
                  </div>
                  <form onSubmit={(e) => submit(e, 'create')}>
                    <label>
                      Synthetic applicant ID
                      <input required name="key" pattern="[A-Za-z0-9_-]{1,40}" placeholder="e.g. QA-201" />
                    </label>
                    <LoanTerms values={{ amount: 200000, rate: 12, months: 24 }} />
                    {['slip', 'statement'].map((k) => (
                      <label key={k}>
                        {k === 'slip' ? 'Salary slip' : 'Bank statement'} (PDF or UTF-8 text)
                        <input type="file" accept=".txt,.pdf" name={k} />
                      </label>
                    ))}
                    <button disabled={busy}>Process application</button>
                  </form>
                </>
              ) : (
                file && (
                  <>
                    <small className="breadcrumb">Personal lending / Application review</small>
                    <div className="top title-row">
                      <div className="title-id-group">
                        <h1>{file.id}</h1>
                        <span className="rev-tag">Rev {file.revision}</span>
                      </div>
                      <ProcessingBadges method={allMethods} mode={allModes} />
                    </div>

                    <nav className="desk-tabs" aria-label="Case views">
                      {['Assessment', 'Sources', 'Correction', 'Simulator', 'Officer decision', 'Audit'].map((t) => (
                        <button type="button" key={t} aria-pressed={t === tab} onClick={() => T(t)}>
                          {t}
                        </button>
                      ))}
                    </nav>

                    {tab === 'Assessment' && (
                      <>
                        <Metrics result={file.result} />
                        <section className={'verdict-card verdict-' + file.result.outcome.toLowerCase()}>
                          <div className="top">
                            <small className="breadcrumb" style={{ margin: 0 }}>
                              {file.result.version} / Draft recommendation
                            </small>
                            <span className={'status-pill status-' + file.result.outcome.toLowerCase()}>
                              {file.result.outcome}
                            </span>
                          </div>
                          <h2 className="verdict-outcome">{file.result.outcome}</h2>
                          <p>{file.result.note}</p>
                          {file.decision && (
                            <span className="disposition-line">
                              Officer disposition: {file.decision.choice} &middot; {file.decision.actor}
                            </span>
                          )}
                        </section>

                        {file.result.reconciliation && (
                          <ReconciliationCard recon={file.result.reconciliation} warnings={file.result.warnings} />
                        )}

                        <div className="split-review">
                          <div className="findings-col">
                            {file.result.flags.length > 0 && (
                              <section className="flag-card">
                                <h2>Investigate</h2>
                                {file.result.flags.map((x) => (
                                  <p key={x}>{x}</p>
                                ))}
                              </section>
                            )}
                            <section>
                              <h2>Policy findings</h2>
                              {file.result.rules.map((r) => (
                                <details key={r.id} open={r.status === 'fail' || r.status === 'unknown'}>
                                  <summary>
                                    <span className="summary-left">
                                      <b>{r.id}</b>
                                      <span>{r.description}</span>
                                    </span>
                                    <em className={'rule-' + r.status}>{r.status}</em>
                                  </summary>
                                  <p>{r.explanation}</p>
                                  <div className="ref-list">
                                    {r.evidence.map((ev, idx) => {
                                      const role = roleForDoc(file.docs, ev.doc);
                                      const isActive =
                                        focus &&
                                        focus.doc === ev.doc &&
                                        focus.page === ev.page &&
                                        focus.line === ev.line;
                                      return (
                                        <button
                                          type="button"
                                          key={ev.doc + '-' + ev.page + '-' + ev.line + '-' + idx}
                                          className={'ref-btn' + (isActive ? ' active' : '')}
                                          onClick={() => jumpTo(ev)}
                                        >
                                          <div className="ref-head">
                                            <span className="ref-loc">
                                              {role === 'slip' ? 'Slip' : 'Statement'} &middot; p{ev.page}:L{ev.line}
                                            </span>
                                            <span className="ref-ver">{ev.verification}</span>
                                          </div>
                                          <span className="ref-quote">{ev.quote}</span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                </details>
                              ))}
                            </section>
                          </div>

                          <EvidencePane
                            docs={file.docs}
                            route={route}
                            focus={focus}
                            onSelectRole={(r) => setFocus({ role: r, doc: file.docs[r].id, page: 1, line: 0 })}
                          />
                        </div>
                      </>
                    )}

                    {tab === 'Sources' &&
                      Object.entries(file.docs).map(([role, d]) => (
                        <section key={role}>
                          <div className="top">
                            <h2>{role === 'slip' ? 'Salary slip' : 'Bank statement'}</h2>
                            <a href={route + '/original/' + d.id} target="_blank" rel="noreferrer">
                              Open original
                            </a>
                          </div>
                          <div className="meta-row">
                            <small>
                              {d.method} / {d.mode}
                            </small>
                            <ProcessingBadges method={d.method} mode={d.mode} />
                          </div>
                          {d.pages.map((p, i) => (
                            <pre key={i}>
                              Page {i + 1}
                              {'\n'}
                              {p || 'No readable text'}
                            </pre>
                          ))}
                          {d.rows.length > 0 && (
                            <div className="tx-table">
                              {d.rows.map((r, i) => (
                                <div className="tx-row" key={i}>
                                  <span className="tx-day">Day {r.day}</span>
                                  <span className="tx-desc">{r.description}</span>
                                  <span className="tx-amt">{r.amount}</span>
                                  <b>{r.label}</b>
                                </div>
                              ))}
                            </div>
                          )}
                        </section>
                      ))}

                    {tab === 'Sources' && (
                      <section>
                        <details>
                          <summary>
                            <span className="summary-left">
                              <b>+</b>
                              <span>Add or replace a source document</span>
                            </span>
                          </summary>
                          <form onSubmit={(e) => submit(e, 'document')}>
                            <label>
                              Document type
                              <select name="role">
                                <option value="slip">Salary slip</option>
                                <option value="statement">Bank statement</option>
                              </select>
                            </label>
                            <label>
                              New source
                              <input type="file" accept=".pdf,.txt" required name="source" />
                            </label>
                            {reviewer}
                            <button disabled={busy}>Update source and reassess</button>
                          </form>
                        </details>
                      </section>
                    )}

                    {tab === 'Correction' && (
                      <form onSubmit={(e) => submit(e, 'correct')}>
                        <h2>Correct extraction</h2>
                        <label>
                          Source field
                          <select required value={target} onChange={(e) => C(e.target.value)}>
                            <option value="">Choose a field</option>
                            {options.map(([v, t]) => (
                              <option key={v} value={v}>
                                {t}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Corrected value
                          {target.includes('/label/') ? (
                            <select name="value">
                              {['salary', 'emi', 'bounce', 'other', 'unknown'].map((x) => (
                                <option key={x}>{x}</option>
                              ))}
                            </select>
                          ) : (
                            <input name="value" required placeholder="Enter corrected value" />
                          )}
                        </label>
                        {reviewer}
                        <button disabled={busy}>Save and reassess</button>
                      </form>
                    )}

                    {tab === 'Simulator' && (
                      <>
                        <form onSubmit={(e) => submit(e, 'simulate')}>
                          <h2>What-if loan terms</h2>
                          <LoanTerms values={file.terms} />
                          <button disabled={busy}>Calculate scenario</button>
                        </form>
                        {sim && (
                          <section className={'verdict-card verdict-' + sim.outcome.toLowerCase()}>
                            <div className="top">
                              <h2>Scenario: {sim.outcome}</h2>
                              <span className={'status-pill status-' + sim.outcome.toLowerCase()}>{sim.outcome}</span>
                            </div>
                            <Metrics result={sim} />
                          </section>
                        )}
                      </>
                    )}

                    {tab === 'Officer decision' && (
                      <form onSubmit={(e) => submit(e, 'decision')}>
                        <h2>Officer disposition</h2>
                        <p>{file.result.note}</p>
                        <label>
                          Decision
                          <select name="choice" defaultValue={file.decision?.choice || file.result.outcome}>
                            {['Approve', 'Reject', 'Refer'].map((x) => (
                              <option key={x}>{x}</option>
                            ))}
                          </select>
                        </label>
                        {reviewer}
                        <div>
                          <button disabled={busy}>Record decision</button>
                          <a className="export-link" href={route + '/note'}>
                            Export note
                          </a>
                        </div>
                      </form>
                    )}

                    {tab === 'Audit' && (
                      <section>
                        <h2>Review history</h2>
                        {history.map((h) => (
                          <div className="event" key={h.revision}>
                            <small>
                              Revision {h.revision} / {new Date(h.at).toLocaleString()}
                            </small>
                            <h3>{h.action}</h3>
                            <p>{h.reason}</p>
                            <small>
                              {h.actor} / {h.policy} / Draft {h.recommendation}
                            </small>
                          </div>
                        ))}
                      </section>
                    )}
                  </>
                )
              )}
            </article>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="site-footer">
        <div className="container footer-inner">
          <h2 className="footer-watermark">LEDGERLINE.</h2>

          <div className="footer-right">
            <div className="footer-links">
              <a href="#overview">Overview</a>
              <a href="#workflow">Workflow</a>
              <a href="#desk">Loan Desk</a>
              <a href="/docs" target="_blank" rel="noreferrer">
                API Docs
              </a>
            </div>
            <p className="footer-copy">© 2026 Ledgerline · Built by Ronit Choudhary · Synthetic underwriting demo.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<Desk />);
