import { useEffect, useState } from 'react';
import { RefreshCw, Send } from 'lucide-react';
import {
  decodeJwtParts,
  generateRandomBase64Secret,
  signHs256Jwt,
  validateBase64Secret,
  verifyHs256Jwt,
  type PortalRole,
} from '../utils/jwtCrypto';

type TokenMode =
  | 'valid'
  | 'missing'
  | 'non_bearer'
  | 'malformed'
  | 'tampered'
  | 'expired'
  | 'wrong_issuer';

interface EndpointSpec {
  id: string;
  method: 'GET' | 'POST' | 'DELETE';
  path: string;
  allowed: PortalRole[] | 'PUBLIC' | 'DENY_ALL';
  label: string;
}

const ENDPOINTS: EndpointSpec[] = [
  { id: 'login', method: 'POST', path: '/api/v1/auth/login', allowed: 'PUBLIC', label: 'POST /api/v1/auth/login' },
  { id: 'me', method: 'GET', path: '/api/v1/attendance/me', allowed: ['STUDENT', 'TEACHER', 'ADMIN'], label: 'GET /api/v1/attendance/me' },
  { id: 'search', method: 'GET', path: '/api/v1/attendance', allowed: ['TEACHER', 'ADMIN'], label: 'GET /api/v1/attendance' },
  { id: 'create', method: 'POST', path: '/api/v1/attendance', allowed: ['TEACHER', 'ADMIN'], label: 'POST /api/v1/attendance' },
  { id: 'delete', method: 'DELETE', path: '/api/v1/attendance/101', allowed: ['ADMIN'], label: 'DELETE /api/v1/attendance/101' },
  { id: 'seed', method: 'POST', path: '/api/v1/admin/seed', allowed: ['ADMIN'], label: 'POST /api/v1/admin/seed' },
  { id: 'timings', method: 'GET', path: '/api/v1/admin/timings', allowed: ['ADMIN'], label: 'GET /api/v1/admin/timings' },
  { id: 'unknown', method: 'GET', path: '/api/v1/unknown-debug', allowed: 'DENY_ALL', label: 'GET /api/v1/unknown-debug' },
];

const TOKEN_MODES: Array<{ id: TokenMode; label: string }> = [
  { id: 'valid', label: 'Valid Bearer' },
  { id: 'missing', label: 'Missing Header' },
  { id: 'non_bearer', label: 'Basic Scheme' },
  { id: 'malformed', label: 'Malformed JWT' },
  { id: 'tampered', label: 'Tampered Sig' },
  { id: 'expired', label: 'Expired Token' },
  { id: 'wrong_issuer', label: 'Wrong Issuer' },
];

interface SimResult {
  status: number;
  contentType: string;
  body: Record<string, unknown>;
  trace: string[];
  outcome: 'allow' | 'unauth' | 'forbidden';
}

export function JwtRbacLab() {
  const [secretB64, setSecretB64] = useState(() => generateRandomBase64Secret(32));
  const [issuer, setIssuer] = useState('student-attendance-portal');
  const [role, setRole] = useState<PortalRole>('STUDENT');
  const [username, setUsername] = useState('student-demo');
  const [studentId, setStudentId] = useState('STU-00001');
  const [ttlMinutes, setTtlMinutes] = useState(15);
  const [issuedToken, setIssuedToken] = useState('');
  const [tokenMode, setTokenMode] = useState<TokenMode>('valid');
  const [selectedEndpointId, setSelectedEndpointId] = useState('search');
  const [result, setResult] = useState<SimResult | null>(null);

  const secretCheck = validateBase64Secret(secretB64);

  useEffect(() => {
    let active = true;
    const mint = async () => {
      if (!secretCheck.valid || !secretCheck.bytes) {
        if (active) setIssuedToken('');
        return;
      }
      const token = await signHs256Jwt({
        secretBytes: secretCheck.bytes,
        username: username.trim() || 'user',
        roles: [role],
        issuer: issuer.trim() || 'student-attendance-portal',
        studentId: role === 'STUDENT' ? studentId : undefined,
        ttlSeconds: Math.max(60, Math.min(7200, ttlMinutes * 60)),
      });
      if (active) setIssuedToken(token);
    };
    mint();
    return () => {
      active = false;
    };
  }, [secretB64, issuer, role, username, studentId, ttlMinutes, secretCheck.valid]);

  const decoded = issuedToken ? decodeJwtParts(issuedToken) : null;

  const handleRoleChange = (nextRole: PortalRole) => {
    setRole(nextRole);
    setUsername(nextRole.toLowerCase() + '-demo');
  };

  const runRequest = async () => {
    const endpoint = ENDPOINTS.find((e) => e.id === selectedEndpointId) ?? ENDPOINTS[0];
    const trace: string[] = [];
    const nowIso = new Date().toISOString();

    if (!secretCheck.valid || !secretCheck.bytes) {
      setResult({
        status: 500,
        contentType: 'application/problem+json',
        outcome: 'unauth',
        trace: [
          'AppProperties.Jwt constructor failed startup validation.',
          secretCheck.error ?? 'Invalid JWT_SECRET_BASE64',
        ],
        body: {
          type: 'https://portal.example/problems/internal_server_error',
          title: 'Startup Validation Failure',
          status: 500,
          detail: secretCheck.error ?? 'JWT secret does not satisfy >= 256-bit HS256 constraint',
          instance: endpoint.path,
          timestamp: nowIso,
        },
      });
      return;
    }

    // Build Authorization header according to selected attack/edge mode
    let authHeader: string | null = null;
    if (tokenMode === 'valid') {
      authHeader = `Bearer ${issuedToken}`;
    } else if (tokenMode === 'non_bearer') {
      authHeader = 'Basic dXNlcjpwYXNz';
    } else if (tokenMode === 'malformed') {
      authHeader = 'Bearer not-a-valid-jwt';
    } else if (tokenMode === 'tampered') {
      const tampered = issuedToken.length > 6 ? `${issuedToken.slice(0, -4)}AAAA` : 'AAAA';
      authHeader = `Bearer ${tampered}`;
    } else if (tokenMode === 'expired') {
      const expToken = await signHs256Jwt({
        secretBytes: secretCheck.bytes,
        username: username.trim() || 'user',
        roles: [role],
        issuer: issuer.trim() || 'student-attendance-portal',
        studentId: role === 'STUDENT' ? studentId : undefined,
        ttlSeconds: 60,
        issuedAtSeconds: Math.floor(Date.now() / 1000) - 600,
      });
      authHeader = `Bearer ${expToken}`;
    } else if (tokenMode === 'wrong_issuer') {
      const badIssToken = await signHs256Jwt({
        secretBytes: secretCheck.bytes,
        username: username.trim() || 'user',
        roles: [role],
        issuer: 'untrusted-issuer',
        studentId: role === 'STUDENT' ? studentId : undefined,
        ttlSeconds: 900,
      });
      authHeader = `Bearer ${badIssToken}`;
    }

    trace.push(`Incoming ${endpoint.method} ${endpoint.path} (SessionCreationPolicy.STATELESS)`);

    // 1. Public login route
    if (endpoint.allowed === 'PUBLIC' && !authHeader) {
      trace.push('JwtAuthenticationFilter: No Authorization header; passing through.');
      trace.push('SecurityConfig: permitAll() matched POST /api/v1/auth/login.');
      setResult({
        status: 200,
        contentType: 'application/json',
        outcome: 'allow',
        trace,
        body: {
          accessToken: `${issuedToken.slice(0, 32)}...`,
          tokenType: 'Bearer',
          expiresAt: new Date(Date.now() + ttlMinutes * 60 * 1000).toISOString(),
          roles: [role],
        },
      });
      return;
    }

    // 2. Bearer verification in JwtAuthenticationFilter
    let authenticatedRoles: PortalRole[] = [];
    let authenticatedSub = '';
    let authenticatedStudentId: string | undefined;

    if (!authHeader) {
      trace.push('JwtAuthenticationFilter: No Authorization header; SecurityContext stays empty.');
      trace.push('RestAuthenticationEntryPoint: Returning 401 ProblemDetail.');
      setResult({
        status: 401,
        contentType: 'application/problem+json',
        outcome: 'unauth',
        trace,
        body: {
          type: 'https://portal.example/problems/unauthorized',
          title: 'Unauthorized',
          status: 401,
          detail: 'Authentication is required to access this resource',
          instance: endpoint.path,
          timestamp: nowIso,
        },
      });
      return;
    }

    if (!authHeader.startsWith('Bearer ')) {
      trace.push('JwtAuthenticationFilter: Rejected non-Bearer Authorization scheme.');
      setResult({
        status: 401,
        contentType: 'application/problem+json',
        outcome: 'unauth',
        trace,
        body: {
          type: 'https://portal.example/problems/unauthorized',
          title: 'Unauthorized',
          status: 401,
          detail: 'Unsupported authorization scheme',
          instance: endpoint.path,
          timestamp: nowIso,
        },
      });
      return;
    }

    const rawToken = authHeader.slice('Bearer '.length).trim();
    const verification = await verifyHs256Jwt(
      rawToken,
      secretCheck.bytes,
      issuer.trim() || 'student-attendance-portal',
      30
    );

    if (!verification.ok || !verification.claims) {
      trace.push(`JwtService.parseAndValidate: Rejected (${verification.reason}).`);
      trace.push('JwtAuthenticationFilter: Cleared SecurityContext; token not logged.');
      setResult({
        status: 401,
        contentType: 'application/problem+json',
        outcome: 'unauth',
        trace,
        body: {
          type: 'https://portal.example/problems/unauthorized',
          title: 'Unauthorized',
          status: 401,
          detail: verification.reason ?? 'Invalid or expired authentication token',
          instance: endpoint.path,
          timestamp: nowIso,
        },
      });
      return;
    }

    authenticatedRoles = verification.claims.roles;
    authenticatedSub = verification.claims.sub;
    authenticatedStudentId = verification.claims.studentId;
    trace.push(`JwtService.parseAndValidate: HS256 signature, issuer, exp, and roles verified for sub=${authenticatedSub}.`);
    trace.push(`SecurityContext populated with [${authenticatedRoles.map((r) => `ROLE_${r}`).join(', ')}].`);

    // 3. Authorization check
    if (endpoint.allowed === 'PUBLIC') {
      trace.push('SecurityConfig: permitAll() matched.');
      setResult({
        status: 200,
        contentType: 'application/json',
        outcome: 'allow',
        trace,
        body: { tokenType: 'Bearer', roles: authenticatedRoles, expiresAt: new Date(verification.claims.exp * 1000).toISOString() },
      });
      return;
    }

    if (endpoint.allowed === 'DENY_ALL') {
      trace.push('SecurityConfig: Matched .anyRequest().denyAll() fallback rule.');
      trace.push('RestAccessDeniedHandler: Returning 403 ProblemDetail.');
      setResult({
        status: 403,
        contentType: 'application/problem+json',
        outcome: 'forbidden',
        trace,
        body: {
          type: 'https://portal.example/problems/forbidden',
          title: 'Forbidden',
          status: 403,
          detail: 'Insufficient permissions for this resource',
          instance: endpoint.path,
          timestamp: nowIso,
        },
      });
      return;
    }

    const allowed = authenticatedRoles.some((r) => endpoint.allowed.includes(r));
    if (!allowed) {
      trace.push(`RBAC denied: requires one of [${(endpoint.allowed as PortalRole[]).join(', ')}].`);
      trace.push('RestAccessDeniedHandler: Returning 403 ProblemDetail.');
      setResult({
        status: 403,
        contentType: 'application/problem+json',
        outcome: 'forbidden',
        trace,
        body: {
          type: 'https://portal.example/problems/forbidden',
          title: 'Forbidden',
          status: 403,
          detail: 'Insufficient permissions for this resource',
          instance: endpoint.path,
          timestamp: nowIso,
        },
      });
      return;
    }

    trace.push(`RBAC allowed: role ${authenticatedRoles.join(', ')} satisfies route & @PreAuthorize.`);

    if (endpoint.id === 'me') {
      setResult({
        status: 200,
        contentType: 'application/json',
        outcome: 'allow',
        trace,
        body: {
          items: [
            {
              id: 101,
              studentId: authenticatedStudentId ?? 'STU-00001',
              studentName: 'Elena Martinez',
              courseCode: 'CS101',
              sessionDate: '2026-12-20',
              status: 'PRESENT',
            },
          ],
          page: 0,
          size: 25,
          totalElements: 1,
          queryBudgetMs: 250,
          note: 'Simulated payload scoped to studentId claim',
        },
      });
    } else if (endpoint.id === 'delete') {
      setResult({
        status: 204,
        contentType: 'none',
        outcome: 'allow',
        trace,
        body: { message: 'No Content (record deleted)' },
      });
    } else if (endpoint.id === 'create') {
      setResult({
        status: 201,
        contentType: 'application/json',
        outcome: 'allow',
        trace,
        body: {
          id: 60001,
          studentId: 'STU-00010',
          courseCode: 'CS204',
          status: 'PRESENT',
          recordedBy: authenticatedSub,
        },
      });
    } else if (endpoint.id === 'timings') {
      setResult({
        status: 200,
        contentType: 'application/json',
        outcome: 'allow',
        trace,
        body: {
          configuredDatasetSize: 60000,
          configuredBatchSize: 1000,
          seedBudgetMs: 15000,
          queryBudgetMs: 250,
          measuredNote: 'Execute ./run.sh locally to collect live JVM timings',
        },
      });
    } else if (endpoint.id === 'seed') {
      setResult({
        status: 200,
        contentType: 'application/json',
        outcome: 'allow',
        trace,
        body: {
          configuredDatasetSize: 60000,
          batchSize: 1000,
          budgetMs: 15000,
          note: 'Simulated admin authorization response',
        },
      });
    } else {
      setResult({
        status: 200,
        contentType: 'application/json',
        outcome: 'allow',
        trace,
        body: {
          items: [
            { id: 101, studentId: 'STU-00001', courseCode: 'CS101', status: 'PRESENT' },
            { id: 102, studentId: 'STU-00002', courseCode: 'CS101', status: 'ABSENT' },
          ],
          page: 0,
          size: 25,
          queryBudgetMs: 250,
        },
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">JWT & RBAC Lab</h1>
        <p className="text-xs text-slate-600">
          Browser-side Web Crypto HS256 simulation mirroring{' '}
          <code className="font-mono text-slate-800">JwtService</code>,{' '}
          <code className="font-mono text-slate-800">JwtAuthenticationFilter</code>, and{' '}
          <code className="font-mono text-slate-800">SecurityConfig</code>. Keys stay in memory only.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Signing config */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-md p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">1. Token Configuration</h2>
            <button
              type="button"
              onClick={() => setSecretB64(generateRandomBase64Secret(32))}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              New 256-bit key
            </button>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="jwt-secret-input" className="block text-xs font-medium text-slate-700">
              JWT_SECRET_BASE64 (ephemeral in-memory)
            </label>
            <input
              id="jwt-secret-input"
              type="text"
              value={secretB64}
              onChange={(e) => setSecretB64(e.target.value)}
              className={`w-full px-3 py-2 text-xs font-mono border rounded-md bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 ${
                secretCheck.valid
                  ? 'border-slate-300 focus:ring-blue-600'
                  : 'border-red-400 focus:ring-red-600'
              }`}
            />
            <p className={`text-[11px] font-mono tabular-nums ${secretCheck.valid ? 'text-green-700' : 'text-red-700'}`}>
              {secretCheck.valid
                ? `Valid HS256 key · ${secretCheck.byteLength} bytes (${secretCheck.byteLength * 8} bits)`
                : secretCheck.error}
            </p>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-700">Role Claim</span>
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-md border border-slate-200">
              {(['STUDENT', 'TEACHER', 'ADMIN'] as PortalRole[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => handleRoleChange(r)}
                  className={`py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    role === r
                      ? 'bg-white text-slate-900 border border-slate-200'
                      : 'text-slate-600 hover:text-slate-900 border border-transparent'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="jwt-username" className="block text-xs font-medium text-slate-700">
                Subject (sub)
              </label>
              <input
                id="jwt-username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="jwt-ttl" className="block text-xs font-medium text-slate-700">
                TTL (minutes)
              </label>
              <input
                id="jwt-ttl"
                type="number"
                min={1}
                max={120}
                value={ttlMinutes}
                onChange={(e) => setTtlMinutes(Number(e.target.value) || 15)}
                className="w-full px-3 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="jwt-issuer" className="block text-xs font-medium text-slate-700">
                Issuer (iss)
              </label>
              <input
                id="jwt-issuer"
                type="text"
                value={issuer}
                onChange={(e) => setIssuer(e.target.value)}
                className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            {role === 'STUDENT' && (
              <div className="space-y-1">
                <label htmlFor="jwt-student-id" className="block text-xs font-medium text-slate-700">
                  studentId Claim
                </label>
                <input
                  id="jwt-student-id"
                  type="text"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}
          </div>

          {decoded && (
            <div className="pt-3 border-t border-slate-200 space-y-2">
              <p className="text-xs font-medium text-slate-700">Decoded Payload</p>
              <pre className="p-3 text-[11px] leading-relaxed font-mono bg-slate-950 text-slate-100 rounded-md overflow-x-auto">
                {JSON.stringify(decoded.payload, null, 2)}
              </pre>
            </div>
          )}
        </div>

        {/* Right: Request tester */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-md p-5 space-y-5">
          <h2 className="text-sm font-semibold text-slate-900">2. Simulate Protected Request</h2>

          <div className="space-y-2">
            <label htmlFor="endpoint-select" className="block text-xs font-medium text-slate-700">
              Target Endpoint
            </label>
            <select
              id="endpoint-select"
              value={selectedEndpointId}
              onChange={(e) => setSelectedEndpointId(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {ENDPOINTS.map((ep) => (
                <option key={ep.id} value={ep.id}>
                  {ep.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-medium text-slate-700">Authorization Header Scenario</span>
            <div className="flex flex-wrap gap-1.5">
              {TOKEN_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setTokenMode(m.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
                    tokenMode === m.id
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={runRequest}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 transition-colors whitespace-nowrap shrink-0"
          >
            <Send className="w-4 h-4" />
            Send Simulated Request
          </button>

          {result ? (
            <div className="pt-4 border-t border-slate-200 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`text-sm font-mono font-semibold tabular-nums ${
                    result.outcome === 'allow'
                      ? 'text-green-700'
                      : result.outcome === 'forbidden'
                      ? 'text-amber-700'
                      : 'text-red-700'
                  }`}
                >
                  HTTP {result.status}{' '}
                  {result.status === 200
                    ? 'OK'
                    : result.status === 201
                    ? 'Created'
                    : result.status === 204
                    ? 'No Content'
                    : result.status === 401
                    ? 'Unauthorized'
                    : result.status === 403
                    ? 'Forbidden'
                    : 'Error'}
                </span>
                <span className="text-xs font-mono text-slate-500">{result.contentType}</span>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-medium text-slate-700">Filter Chain Decision Trace</p>
                <ol className="space-y-1 text-xs font-mono text-slate-600 bg-slate-50 border border-slate-200 rounded-md p-3">
                  {result.trace.map((step, i) => (
                    <li key={i}>
                      {i + 1}. {step}
                    </li>
                  ))}
                </ol>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-medium text-slate-700">Response Body</p>
                <pre className="p-3 text-[12px] leading-relaxed font-mono bg-slate-950 text-slate-100 rounded-md overflow-x-auto">
                  {JSON.stringify(result.body, null, 2)}
                </pre>
              </div>
            </div>
          ) : (
            <div className="pt-4 border-t border-slate-200 text-xs text-slate-500">
              Select a role, endpoint, and header scenario, then click Send Simulated Request to inspect the exact RFC 9457 ProblemDetail response.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
