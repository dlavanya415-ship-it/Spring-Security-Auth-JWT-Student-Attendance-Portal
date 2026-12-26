import { useState } from 'react';
import {
  hygieneCleanCode,
  hygieneCleanSearchPrefix,
  hygieneCleanText,
} from '../utils/jwtCrypto';

const MAX_QUERY_LENGTH = 80;

const PRESETS: Array<{ label: string; query: string; course: string }> = [
  {
    label: 'Control chars & tabs',
    query: '  \u0000\u0007Aarav\t\r\n   Patel\u001F  ',
    course: '  cs\u0007101 ',
  },
  {
    label: 'Oversized 160-char query',
    query: 'A'.repeat(160),
    course: 'MATH210',
  },
  {
    label: 'SQL-like injection attempt',
    query: "  ' OR 1=1;-- %_Aarav  ",
    course: 'CS204',
  },
  {
    label: 'Whitespace & null only',
    query: '\u0000\t   \n',
    course: '  \u0007  ',
  },
];

function visualizeControls(input: string): string {
  return Array.from(input)
    .map((ch) => {
      const code = ch.charCodeAt(0);
      if (code < 0x20 || code === 0x7f) {
        return `\\u${code.toString(16).padStart(4, '0')}`;
      }
      return ch;
    })
    .join('');
}

export function InputHygieneLab() {
  const [rawQuery, setRawQuery] = useState("  \u0000' OR 1=1;-- %_Aarav\tPatel\u0007  ");
  const [rawCourse, setRawCourse] = useState('  cs\u0007101  ');

  const cleanedText = hygieneCleanText(rawQuery, MAX_QUERY_LENGTH);
  const queryPrefix = hygieneCleanSearchPrefix(rawQuery, MAX_QUERY_LENGTH);
  const cleanCourse = hygieneCleanCode(rawCourse, 24);
  const removedChars = rawQuery.length - (cleanedText ? cleanedText.length : 0);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Input Hygiene</h1>
        <p className="text-xs text-slate-600">
          Direct mirror of <code className="font-mono text-slate-800">InputHygiene.java</code>: strips
          ASCII/Unicode control characters, collapses whitespace, trims edges, clamps length to{' '}
          <code className="font-mono tabular-nums text-slate-800">{MAX_QUERY_LENGTH}</code>, and removes
          wildcard metacharacters before parameterized JPQL binding.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => {
              setRawQuery(preset.query);
              setRawCourse(preset.course);
            }}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Raw Untrusted Input</h2>
          <div className="space-y-1.5">
            <label htmlFor="raw-q-input" className="block text-xs font-medium text-slate-700">
              Search Query (q)
            </label>
            <textarea
              id="raw-q-input"
              rows={3}
              value={rawQuery}
              onChange={(e) => setRawQuery(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <p className="text-[11px] font-mono text-slate-500 break-all">
              Escaped view ({rawQuery.length} chars): {visualizeControls(rawQuery) || '(empty)'}
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="raw-course-input" className="block text-xs font-medium text-slate-700">
              Course Code (courseCode)
            </label>
            <input
              id="raw-course-input"
              type="text"
              value={rawCourse}
              onChange={(e) => setRawCourse(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Sanitized Output & Bound Parameters</h2>

          <div className="divide-y divide-slate-200 text-xs">
            <div className="py-2.5 flex items-start justify-between gap-4">
              <span className="text-slate-600 shrink-0">cleanText(q, {MAX_QUERY_LENGTH})</span>
              <span className="font-mono text-slate-900 text-right break-all">
                {cleanedText === null ? 'null' : `"${cleanedText}"`}
              </span>
            </div>
            <div className="py-2.5 flex items-start justify-between gap-4">
              <span className="text-slate-600 shrink-0">cleanSearchPrefix(q, {MAX_QUERY_LENGTH})</span>
              <span className="font-mono font-semibold text-blue-700 text-right break-all">
                {queryPrefix === null ? 'null' : `"${queryPrefix}"`}
              </span>
            </div>
            <div className="py-2.5 flex items-start justify-between gap-4">
              <span className="text-slate-600 shrink-0">cleanCode(courseCode, 24)</span>
              <span className="font-mono text-slate-900 text-right break-all">
                {cleanCourse === null ? 'null' : `"${cleanCourse}"`}
              </span>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <span className="text-slate-600">Characters stripped / clamped</span>
              <span className="font-mono tabular-nums text-slate-900">{Math.max(0, removedChars)}</span>
            </div>
          </div>

          <div className="space-y-1.5 pt-2">
            <p className="text-xs font-medium text-slate-700">Parameterized JPQL Binding Preview</p>
            <pre className="p-3 text-[11px] leading-relaxed font-mono bg-slate-950 text-slate-100 rounded-md overflow-x-auto">
{`SELECT a FROM AttendanceRecord a
WHERE (:courseCode IS NULL OR a.courseCode = :courseCode)
  AND (:queryPrefix IS NULL OR a.studentNameNormalized LIKE CONCAT(:queryPrefix, '%'))
ORDER BY a.sessionDate DESC, a.id DESC

-- Bound values (never concatenated into SQL):
:courseCode  = ${cleanCourse === null ? 'NULL' : JSON.stringify(cleanCourse)}
:queryPrefix = ${queryPrefix === null ? 'NULL' : JSON.stringify(queryPrefix)}`}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
