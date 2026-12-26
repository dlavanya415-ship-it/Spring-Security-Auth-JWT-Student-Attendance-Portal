import { ArrowRight } from 'lucide-react';
import { PROJECT_FILES, TOTAL_LINES } from '../utils/projectFiles';

interface OverviewSectionProps {
  onNavigate: (tab: 'overview' | 'source' | 'lab' | 'hygiene' | 'security', filePath?: string) => void;
}

const ENDPOINTS = [
  {
    method: 'POST',
    path: '/api/v1/auth/login',
    access: 'Public',
    note: 'Verifies BCrypt-12 credentials and issues HS256 JWT (15m TTL).',
  },
  {
    method: 'GET',
    path: '/api/v1/attendance/me',
    access: 'STUDENT, TEACHER, ADMIN',
    note: 'Returns paginated rows scoped to the token studentId claim.',
  },
  {
    method: 'GET',
    path: '/api/v1/attendance',
    access: 'TEACHER, ADMIN',
    note: 'Parameterized prefix search with query hygiene and timing budget.',
  },
  {
    method: 'POST',
    path: '/api/v1/attendance',
    access: 'TEACHER, ADMIN',
    note: 'Validates DTO regex bounds and sanitizes text before persistence.',
  },
  {
    method: 'DELETE',
    path: '/api/v1/attendance/{id}',
    access: 'ADMIN',
    note: 'Deletes a record; returns 404 ProblemDetail when absent.',
  },
  {
    method: 'POST',
    path: '/api/v1/admin/seed',
    access: 'ADMIN',
    note: 'Seeds 60,000 rows in 1,000-row EntityManager batches.',
  },
  {
    method: 'GET',
    path: '/api/v1/admin/timings',
    access: 'ADMIN',
    note: 'Exposes last seed/query durations and configured budgets.',
  },
  {
    method: 'ANY',
    path: '/api/v1/**',
    access: 'Deny all',
    note: 'Fallback .anyRequest().denyAll() rule in SecurityConfig.',
  },
];

const PIPELINE_STEPS = [
  {
    step: '01',
    title: 'JwtAuthenticationFilter',
    detail: 'Enforces Bearer prefix, clears SecurityContext on error, never logs tokens.',
    file: 'src/main/java/com/portal/attendance/security/JwtAuthenticationFilter.java',
  },
  {
    step: '02',
    title: 'JwtService',
    detail: 'Pins HS256, checks 256-bit secret, issuer, expiry, skew, and role claims.',
    file: 'src/main/java/com/portal/attendance/security/JwtService.java',
  },
  {
    step: '03',
    title: 'SecurityConfig & RBAC',
    detail: 'Stateless chain with role matchers, @PreAuthorize, and denyAll fallback.',
    file: 'src/main/java/com/portal/attendance/config/SecurityConfig.java',
  },
  {
    step: '04',
    title: 'InputHygiene & Service',
    detail: 'Strips control chars, clamps length, batches 1,000 rows, logs nanoTime().',
    file: 'src/main/java/com/portal/attendance/service/AttendanceService.java',
  },
  {
    step: '05',
    title: 'GlobalExceptionHandler',
    detail: 'Returns non-leaking RFC 9457 ProblemDetail JSON for every error path.',
    file: 'src/main/java/com/portal/attendance/web/GlobalExceptionHandler.java',
  },
];

export function OverviewSection({ onNavigate }: OverviewSectionProps) {
  return (
    <div className="space-y-10">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between pb-8 border-b border-slate-200">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-medium text-slate-500">
            Java 21 · Spring Boot 3.4.2 · Spring Security 6 · JJWT 0.12.6 · Maven
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900 text-balance">
            Student Attendance Portal JWT Security Service
          </h1>
          <p className="text-[15px] leading-relaxed text-slate-600">
            Complete stateless Bearer JWT backend with externalized fail-fast properties,
            three-role authorization, deterministic input sanitization, batched 60,000-row
            persistence, MockMvc integration tests, and GitHub Actions CI.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('lab')}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 transition-colors whitespace-nowrap shrink-0"
          >
            Open JWT & RBAC Lab
          </button>
          <button
            type="button"
            onClick={() => onNavigate('source', 'src/main/java/com/portal/attendance/config/SecurityConfig.java')}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 transition-colors whitespace-nowrap shrink-0"
          >
            Browse Source ({PROJECT_FILES.length} files)
          </button>
        </div>
      </div>

      {/* 4-column configuration summary strip (unboxed dividers, tabular numerals) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-6 pb-8 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-slate-500">Target Dataset Size</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">60,000</p>
          <p className="mt-1 text-xs text-slate-500">rows · 15,000 ms seed budget</p>
        </div>
        <div>
          <p className="text-xs font-medium text-slate-500">JDBC Batch Size</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">1,000</p>
          <p className="mt-1 text-xs text-slate-500">sequence allocationSize · flush/clear</p>
        </div>
        <div>
          <p className="text-xs font-medium text-slate-500">Access Token TTL</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">15m</p>
          <p className="mt-1 text-xs text-slate-500">HS256 · 30s skew · &gt;= 256-bit key</p>
        </div>
        <div>
          <p className="text-xs font-medium text-slate-500">Maven Project Size</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {PROJECT_FILES.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {TOTAL_LINES.toLocaleString()} source lines
          </p>
        </div>
      </div>

      {/* Honest runtime note */}
      <div className="rounded-md bg-white border border-slate-200 px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-1">
          <p className="text-sm font-medium text-slate-900">Local Maven Execution Required for JVM Timings</p>
          <p className="text-xs leading-relaxed text-slate-600">
            Java and Maven are not installed in this preview container, so measured{' '}
            <code className="font-mono text-slate-800">System.nanoTime()</code> timings are marked
            as pending in <code className="font-mono text-slate-800">README.md</code>. Download
            the ZIP and execute <code className="font-mono text-slate-800">./run.sh</code> to run
            both JUnit 5 suites and record real timings.
          </p>
        </div>
        <code className="text-xs font-mono text-slate-700 bg-slate-100 px-3 py-1.5 rounded border border-slate-200 whitespace-nowrap shrink-0">
          ./run.sh
        </code>
      </div>

      {/* Request Pipeline */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-semibold text-slate-900">Stateless Request Pipeline</h2>
          <p className="text-xs text-slate-500">Select any stage to inspect its Java source</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-5 border border-slate-200 rounded-md bg-white divide-y md:divide-y-0 md:divide-x divide-slate-200">
          {PIPELINE_STEPS.map((item) => (
            <button
              key={item.step}
              type="button"
              onClick={() => onNavigate('source', item.file)}
              className="group text-left p-4 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 transition-colors flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <span className="text-xs font-mono tabular-nums text-slate-400">{item.step}</span>
                <h3 className="text-sm font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
                  {item.title}
                </h3>
                <p className="text-xs leading-relaxed text-slate-600">{item.detail}</p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-600">
                View file
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* RBAC Matrix */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-semibold text-slate-900">Endpoint RBAC Matrix</h2>
          <p className="text-xs text-slate-500">Mirrored across SecurityConfig and @PreAuthorize</p>
        </div>
        <div className="overflow-x-auto bg-white border border-slate-200 rounded-md">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th className="py-2.5 px-4 w-24">Method</th>
                <th className="py-2.5 px-4">Endpoint</th>
                <th className="py-2.5 px-4">Allowed Roles</th>
                <th className="py-2.5 px-4">Behavior</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {ENDPOINTS.map((ep) => (
                <tr key={`${ep.method}-${ep.path}`} className="hover:bg-slate-50 transition-colors">
                  <td className="py-2.5 px-4 font-mono font-semibold text-slate-800 whitespace-nowrap">
                    {ep.method}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-slate-900 whitespace-nowrap">
                    {ep.path}
                  </td>
                  <td className="py-2.5 px-4 text-slate-700 whitespace-nowrap">{ep.access}</td>
                  <td className="py-2.5 px-4 text-slate-600">{ep.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
