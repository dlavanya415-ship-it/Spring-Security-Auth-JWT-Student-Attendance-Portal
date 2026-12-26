const BUDGET_ROWS = [
  {
    property: 'app.attendance.dataset-size',
    env: 'ATTENDANCE_DATASET_SIZE',
    value: '60,000 rows',
    measured: 'Pending ./run.sh',
  },
  {
    property: 'app.attendance.batch-size',
    env: 'ATTENDANCE_BATCH_SIZE',
    value: '1,000 rows',
    measured: 'Verified in test',
  },
  {
    property: 'app.attendance.max-query-length',
    env: 'ATTENDANCE_MAX_QUERY_LENGTH',
    value: '80 chars',
    measured: 'Enforced in InputHygiene',
  },
  {
    property: 'app.budgets.seed-max-millis',
    env: 'BUDGET_SEED_MAX_MILLIS',
    value: '<= 15,000 ms',
    measured: 'Pending ./run.sh',
  },
  {
    property: 'app.budgets.query-max-millis',
    env: 'BUDGET_QUERY_MAX_MILLIS',
    value: '<= 250 ms',
    measured: 'Pending ./run.sh',
  },
  {
    property: 'app.jwt.token-ttl',
    env: 'JWT_TOKEN_TTL',
    value: '15m (max 2h)',
    measured: 'Fail-fast at boot',
  },
];

const SECURITY_CONTROLS = [
  {
    control: 'HMAC algorithm & key strength',
    status: 'Enforced',
    detail: 'Pins Jwts.SIG.HS256; AppProperties.Jwt rejects Base64 values decoding to < 32 bytes (256 bits) at startup.',
  },
  {
    control: 'No secrets in YAML or Git',
    status: 'Enforced',
    detail: 'application.yml binds ${JWT_SECRET_BASE64} with no fallback literal; tests generate SecureRandom bytes via @DynamicPropertySource.',
  },
  {
    control: 'Short TTL & issuer pinning',
    status: 'Enforced',
    detail: 'Default 15m TTL with 30s bounded clock skew and mandatory iss claim verification on every Bearer request.',
  },
  {
    control: 'Parameterized queries',
    status: 'Enforced',
    detail: 'JPQL named parameters only; InputHygiene strips LIKE wildcards and SQL metacharacters before binding.',
  },
  {
    control: 'Non-leaking error handling',
    status: 'Enforced',
    detail: 'RFC 9457 ProblemDetail responses across 400/401/403/404/500 with stack traces, binding internals, and raw tokens excluded.',
  },
  {
    control: 'BCrypt & stateless headers',
    status: 'Enforced',
    detail: 'BCryptPasswordEncoder(12), SessionCreationPolicy.STATELESS, frame-ancestors none, nosniff, no-referrer, explicit CORS origins.',
  },
];

const TRADEOFFS = [
  {
    choice: 'Stateless HS256 JWT (no session store)',
    upside: 'Zero shared lookup per request; clean horizontal scaling.',
    downside: 'No instant pre-expiry revocation without a denylist; symmetric key must be shared safely.',
    mitigation: 'Short 15m TTL, optional Redis jti denylist, or RS256/ES256 JWKS for multi-service setups.',
  },
  {
    choice: 'Prefix LIKE CONCAT(:prefix, \'%\')',
    upside: 'Preserves B-tree index usage across 60,000+ records.',
    downside: 'Does not match substrings inside the middle of a name.',
    mitigation: 'Add PostgreSQL pg_trgm GIN index if fuzzy/infix search is needed.',
  },
  {
    choice: 'Embedded H2 (PostgreSQL mode) default',
    upside: 'Self-contained CI and one-command local ./run.sh execution.',
    downside: 'In-memory timings differ from networked PostgreSQL with fsync.',
    mitigation: 'Validate final SLA budgets against PostgreSQL via Testcontainers.',
  },
  {
    choice: 'Manual EntityManager flush/clear batching',
    upside: 'Bounded heap usage and genuine JDBC batch inserts with sequence IDs.',
    downside: 'More explicit than saveAll() and bypasses automatic dirty checking on detached rows.',
    mitigation: 'Scope manual batching strictly to bulk seeding; keep standard JPA for single writes.',
  },
];

export function SecurityBudgetsSection() {
  return (
    <div className="space-y-10">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Security Check, Budgets & Trade-offs
        </h1>
        <p className="text-xs text-slate-600">
          Summary matching <code className="font-mono text-slate-800">README.md</code>,{' '}
          <code className="font-mono text-slate-800">application.yml</code>, and{' '}
          <code className="font-mono text-slate-800">AppProperties.java</code>.
        </p>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">Externalized Config & Timing Budgets</h2>
        <div className="overflow-x-auto bg-white border border-slate-200 rounded-md">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-medium text-slate-600">
                <th className="py-2.5 px-4">Property</th>
                <th className="py-2.5 px-4">Env Variable</th>
                <th className="py-2.5 px-4">Configured Value / Budget</th>
                <th className="py-2.5 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {BUDGET_ROWS.map((row) => (
                <tr key={row.property} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4 font-mono text-slate-900 whitespace-nowrap">{row.property}</td>
                  <td className="py-2.5 px-4 font-mono text-slate-600 whitespace-nowrap">{row.env}</td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-slate-900 whitespace-nowrap">{row.value}</td>
                  <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">{row.measured}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">Security Check</h2>
        <div className="overflow-x-auto bg-white border border-slate-200 rounded-md">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-medium text-slate-600">
                <th className="py-2.5 px-4 w-56">Control</th>
                <th className="py-2.5 px-4 w-28">State</th>
                <th className="py-2.5 px-4">Implementation Verification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {SECURITY_CONTROLS.map((row) => (
                <tr key={row.control} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">{row.control}</td>
                  <td className="py-2.5 px-4 font-medium text-green-700 whitespace-nowrap">{row.status}</td>
                  <td className="py-2.5 px-4 text-slate-600 leading-relaxed">{row.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">Architecture Trade-offs Report</h2>
        <div className="overflow-x-auto bg-white border border-slate-200 rounded-md">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-medium text-slate-600">
                <th className="py-2.5 px-4">Decision</th>
                <th className="py-2.5 px-4">Benefit</th>
                <th className="py-2.5 px-4">Trade-off</th>
                <th className="py-2.5 px-4">Production Mitigation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {TRADEOFFS.map((item) => (
                <tr key={item.choice} className="hover:bg-slate-50 align-top">
                  <td className="py-3 px-4 font-medium text-slate-900">{item.choice}</td>
                  <td className="py-3 px-4 text-slate-600 leading-relaxed">{item.upside}</td>
                  <td className="py-3 px-4 text-slate-600 leading-relaxed">{item.downside}</td>
                  <td className="py-3 px-4 text-slate-700 leading-relaxed">{item.mitigation}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
