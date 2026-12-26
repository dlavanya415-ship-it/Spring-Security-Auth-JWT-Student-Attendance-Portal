import pomXml from '../../pom.xml?raw';
import runSh from '../../run.sh?raw';
import readmeMd from '../../README.md?raw';
import ciYml from '../../.github/workflows/ci.yml?raw';

const mainJavaModules = import.meta.glob('/src/main/java/**/*.java', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const mainResourceModules = import.meta.glob('/src/main/resources/**/*', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const testJavaModules = import.meta.glob('/src/test/java/**/*.java', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const testResourceModules = import.meta.glob('/src/test/resources/**/*', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

export interface ProjectFile {
  path: string;
  name: string;
  group: string;
  language: 'java' | 'yaml' | 'xml' | 'bash' | 'markdown' | 'text';
  content: string;
  lines: number;
}

function detectLanguage(path: string): ProjectFile['language'] {
  if (path.endsWith('.java')) return 'java';
  if (path.endsWith('.yml') || path.endsWith('.yaml')) return 'yaml';
  if (path.endsWith('.xml')) return 'xml';
  if (path.endsWith('.sh')) return 'bash';
  if (path.endsWith('.md')) return 'markdown';
  return 'text';
}

function detectGroup(path: string): string {
  if (path.startsWith('src/main/java/com/portal/attendance/config/')) return 'Config';
  if (path.startsWith('src/main/java/com/portal/attendance/security/')) return 'Security';
  if (path.startsWith('src/main/java/com/portal/attendance/service/')) return 'Service';
  if (path.startsWith('src/main/java/com/portal/attendance/web/')) return 'Web & Errors';
  if (path.startsWith('src/main/java/com/portal/attendance/domain/')) return 'Domain';
  if (path.startsWith('src/main/java/com/portal/attendance/repository/')) return 'Repository';
  if (path.startsWith('src/main/java/com/portal/attendance/dto/')) return 'DTOs';
  if (path.startsWith('src/main/resources/')) return 'Resources';
  if (path.startsWith('src/test/')) return 'Tests';
  return 'Root & CI';
}

function toEntry(rawPath: string, content: string): ProjectFile {
  const path = rawPath.replace(/^\/+/, '');
  const parts = path.split('/');
  const name = parts[parts.length - 1];
  const normalized = content ?? '';
  return {
    path,
    name,
    group: detectGroup(path),
    language: detectLanguage(path),
    content: normalized,
    lines: normalized.split('\n').length,
  };
}

const rawEntries: Array<[string, string]> = [
  ['pom.xml', pomXml],
  ['run.sh', runSh],
  ['README.md', readmeMd],
  ['.github/workflows/ci.yml', ciYml],
  ...Object.entries(mainResourceModules),
  ...Object.entries(mainJavaModules),
  ...Object.entries(testResourceModules),
  ...Object.entries(testJavaModules),
];

export const PROJECT_FILES: ProjectFile[] = rawEntries
  .map(([path, content]) => toEntry(path, content))
  .sort((a, b) => a.path.localeCompare(b.path));

export const FILE_GROUPS: string[] = [
  'Root & CI',
  'Config',
  'Security',
  'Web & Errors',
  'Service',
  'Domain',
  'Repository',
  'DTOs',
  'Resources',
  'Tests',
].filter((group) => PROJECT_FILES.some((f) => f.group === group));

export const TOTAL_LINES = PROJECT_FILES.reduce((sum, f) => sum + f.lines, 0);
