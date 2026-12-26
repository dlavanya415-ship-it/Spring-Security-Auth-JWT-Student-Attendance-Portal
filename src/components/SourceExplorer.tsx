import { useMemo, useState } from 'react';
import { Check, Copy, Download, Search } from 'lucide-react';
import { FILE_GROUPS, PROJECT_FILES, type ProjectFile } from '../utils/projectFiles';

interface SourceExplorerProps {
  selectedPath: string;
  onSelectPath: (path: string) => void;
}

function downloadSingleFile(file: ProjectFile) {
  const blob = new Blob([file.content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function SourceExplorer({ selectedPath, onSelectPath }: SourceExplorerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeGroup, setActiveGroup] = useState<string>('All');
  const [copied, setCopied] = useState(false);

  const filteredFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return PROJECT_FILES.filter((file) => {
      if (activeGroup !== 'All' && file.group !== activeGroup) return false;
      if (!q) return true;
      return file.path.toLowerCase().includes(q) || file.group.toLowerCase().includes(q);
    });
  }, [searchQuery, activeGroup]);

  const currentFile =
    PROJECT_FILES.find((f) => f.path === selectedPath) ?? filteredFiles[0] ?? PROJECT_FILES[0];

  const handleCopy = async () => {
    if (!currentFile) return;
    try {
      await navigator.clipboard.writeText(currentFile.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  const lines = currentFile ? currentFile.content.split('\n') : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Project Source</h1>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            {PROJECT_FILES.length} files · read directly from the Maven repository layout
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by filename or path..."
            aria-label="Filter project files"
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
          />
        </div>
      </div>

      {/* Group filter segmented buttons */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md border border-slate-200">
        {['All', ...FILE_GROUPS].map((group) => (
          <button
            key={group}
            type="button"
            onClick={() => setActiveGroup(group)}
            className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              activeGroup === group
                ? 'bg-white text-slate-900 border border-slate-200'
                : 'text-slate-600 hover:text-slate-900 border border-transparent'
            }`}
          >
            {group}
          </button>
        ))}
      </div>

      {/* Split explorer pane */}
      <div className="grid grid-cols-1 lg:grid-cols-12 border border-slate-200 rounded-md bg-white overflow-hidden">
        <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 max-h-[600px] overflow-y-auto divide-y divide-slate-100">
          {filteredFiles.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <p className="text-xs text-slate-600">No files match &ldquo;{searchQuery}&rdquo;.</p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setActiveGroup('All');
                }}
                className="text-xs font-medium text-blue-600 hover:text-blue-700"
              >
                Reset filters
              </button>
            </div>
          ) : (
            filteredFiles.map((file) => {
              const active = currentFile?.path === file.path;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => onSelectPath(file.path)}
                  className={`w-full text-left px-3.5 py-2.5 transition-colors flex flex-col gap-0.5 ${
                    active ? 'bg-blue-50 text-blue-900' : 'hover:bg-slate-50 text-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-mono truncate ${active ? 'font-semibold' : 'font-medium'}`}>
                      {file.name}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                      {file.lines}L
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-slate-500 truncate">{file.path}</span>
                </button>
              );
            })
          )}
        </div>

        <div className="lg:col-span-8 flex flex-col min-w-0">
          {currentFile && (
            <>
              <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-mono font-semibold text-slate-900 truncate">
                    {currentFile.path}
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                    {currentFile.group} · {currentFile.language.toUpperCase()} · {currentFile.lines} lines
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadSingleFile(currentFile)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Save file
                  </button>
                </div>
              </div>

              <div className="overflow-auto max-h-[550px] bg-slate-950 text-slate-100">
                <table className="w-full text-[12px] leading-5 font-mono border-collapse">
                  <tbody>
                    {lines.map((line, idx) => (
                      <tr key={idx} className="hover:bg-slate-900/70">
                        <td className="select-none text-right pr-4 pl-3 py-0 text-slate-500 tabular-nums align-top w-12">
                          {idx + 1}
                        </td>
                        <td className="pr-4 py-0 whitespace-pre text-slate-100">{line || ' '}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
