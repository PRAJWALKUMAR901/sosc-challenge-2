import { GLOSSARY, conceptsForTask } from './glossary.js';

const STOPWORDS = new Set([
  'this', 'that', 'with', 'from', 'have', 'into', 'your', 'when', 'what', 'which', 'there', 'their',
  'would', 'could', 'should', 'about', 'after', 'before', 'where', 'while', 'these', 'those', 'been',
  'being', 'does', 'doing', 'make', 'made', 'need', 'needs', 'needed', 'please', 'issue', 'issues',
  'using', 'used', 'also', 'only', 'some', 'more', 'than', 'then', 'them', 'they', 'will', 'want',
  'able', 'support', 'feature', 'request', 'currently', 'possible', 'like', 'just', 'very', 'much',
  'true', 'false', 'none', 'null', 'https', 'http', 'www', 'com', 'github', 'code', 'file', 'files',
  'docs', 'doc', 'documentation', 'readme', 'content', 'page', 'pages', 'index', 'update', 'add', 'adds',
  'added', 'adding', 'fix', 'fixed', 'fixes', 'change', 'changes', 'new', 'use', 'using', 'work', 'working',
  'currently', 'should', 'must', 'might', 'there', 'here', 'have', 'has', 'are', 'was', 'were', 'will',
  'doesn', 'don', 'isn', 'aren', 'wasn', 'weren', 'won', 'cannot', 'not', 'also', 'more', 'most', 'other',
]);

const CODE_EXT = /\.(js|jsx|mjs|cjs|ts|tsx|py|go|rs|java|kt|kts|rb|php|c|cc|cpp|h|hpp|cs|swift|sh|bash|html|css|scss|sass|less|vue|svelte|astro|dart|lua|ex|exs|clj|sql|graphql|gql|proto)$/i;
const DOC_EXT = /\.(md|mdx|rst|txt|adoc)$/i;
const IGNORED_PATH = /(^|\/)(node_modules|vendor|dist|build|coverage|\.next|\.nuxt|\.venv|venv|__pycache__|\.git|target|out|\.cache)\//i;
const BORING_FILE = /(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|poetry\.lock|Cargo\.lock|composer\.lock|Gemfile\.lock|go\.sum)$|\.(png|jpe?g|gif|svg|ico|webp|woff2?|ttf|eot|pdf|zip|gz|map|snap|min\.js|min\.css)$|(^|\/)(fixtures?|__snapshots__|snapshots?)\//i;

function uniq(list) {
  return [...new Set(list.filter(Boolean))];
}

function titleCase(value) {
  return value.replace(/(^|[\s/_-])([a-z])/g, (_, prefix, char) => `${prefix}${char.toUpperCase()}`);
}

function article(word) {
  return /^[aeiou]/i.test(word) ? 'an' : 'a';
}

function listFormat(items) {
  if (items.length <= 1) return items[0] || '';
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function humanList(items, max = 3) {
  const list = items.slice(0, max);
  if (items.length > max) list.push(`${items.length - max} more`);
  return listFormat(list);
}

function stripMarkdownInline(text) {
  return text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/(\*\*|__|\*|_|~~)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncate(text, max = 280) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const slice = clean.slice(0, max);
  const sentenceEnd = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('! '), slice.lastIndexOf('? '));
  if (sentenceEnd > max * 0.55) return slice.slice(0, sentenceEnd + 1);
  const wordEnd = slice.lastIndexOf(' ');
  return `${slice.slice(0, wordEnd > 0 ? wordEnd : max).trim()}…`;
}

function extractReadmeParagraph(readme) {
  if (!readme) return '';
  const lines = readme.replace(/\r/g, '').replace(/<!--[\s\S]*?-->/g, '').split('\n');
  let buffer = [];
  let inCode = false;

  const flush = () => {
    if (!buffer.length) return '';
    const candidate = stripMarkdownInline(buffer.join(' '));
    buffer = [];
    if (candidate.length >= 80 && candidate.split(/\s+/).length >= 12) return candidate;
    return '';
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (/^```/.test(line)) {
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;

    const isNoise = !line
      || /^#{1,6}\s/.test(line)
      || /^([-*_]\s*){3,}$/.test(line)
      || /^[|>]/.test(line)
      || /^<[\w!/]/.test(line)
      || /^\[!\[/.test(line)
      || /^!\[/.test(line)
      || /^\[!|shields\.io|badge|all-contributors|contrib\.rocks|opencollective|codecov|travis-ci|github\/workflows\/.*badge/i.test(line)
      || /^\s*[-*]\s+\[!\[/.test(line);

    if (isNoise) {
      if (!line) {
        const paragraph = flush();
        if (paragraph) return truncate(paragraph, 320);
      }
      continue;
    }

    if (/^\s*[-*+]\s+/.test(line) || /^\s*\d+\.\s+/.test(line)) {
      const paragraph = flush();
      if (paragraph) return truncate(paragraph, 320);
      continue;
    }

    // Lines that are only a link to an image/badge or a lone HTML tag.
    if (/^\[[^\]]*\]\([^)]*\)$/.test(line) && line.length < 80) continue;
    buffer.push(line);
  }
  const paragraph = flush();
  return paragraph ? truncate(paragraph, 320) : '';
}

function extractFeatureBullets(readme) {
  if (!readme) return [];
  const lines = readme.replace(/\r/g, '').split('\n');
  let inSection = false;
  const bullets = [];
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (/^#{1,4}\s+/.test(line)) {
      if (inSection && bullets.length) break;
      inSection = /^#{1,4}\s+(features|highlights|what (it|you) (does|can do|will find)|why (use|choose)|key features)/i.test(line);
      continue;
    }
    if (!inSection) continue;
    const match = line.match(/^[-*+]\s+(.+)/);
    if (match) {
      const clean = stripMarkdownInline(match[1]);
      if (clean.length > 8 && clean.length < 180) bullets.push(clean);
      if (bullets.length >= 4) break;
    }
  }
  return bullets;
}

function safeJson(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function findPath(files, ...candidates) {
  const lookup = new Map(files.map((file) => [file.toLowerCase(), file]));
  for (const candidate of candidates) {
    const found = lookup.get(candidate.toLowerCase());
    if (found) return found;
  }
  return null;
}

function getFileSet(files) {
  // Match case-insensitively but return the repository's real path casing —
  // raw GitHub URLs and preview links are case-sensitive (`README.md` ≠ `readme.md`).
  const lookup = new Map(files.map((file) => [file.toLowerCase(), file]));
  const set = new Set(lookup.keys());
  const has = (name) => set.has(name.toLowerCase());
  const find = (...names) => {
    for (const name of names) {
      const found = lookup.get(name.toLowerCase());
      if (found) return found;
    }
    return null;
  };
  return { set, has, find };
}

function countByExtension(files) {
  const counts = { code: 0, docs: 0, tests: 0, total: files.length };
  for (const file of files) {
    if (IGNORED_PATH.test(file)) continue;
    if (CODE_EXT.test(file)) counts.code += 1;
    if (DOC_EXT.test(file)) counts.docs += 1;
    if (isTestPath(file)) counts.tests += 1;
  }
  return counts;
}

function isTestPath(file) {
  return /(^|\/)(tests?|__tests__|spec|specs|e2e)\//i.test(file)
    || /\.(test|spec)\.[a-z0-9]+$/i.test(file)
    || /(^|\/)test_[^/]+\.py$/i.test(file)
    || /_test\.(go|py|rb|php|rs|js|ts)$/i.test(file)
    || /Tests?\.(java|kt|cs)$/.test(file);
}

/* ------------------------------------------------------------------ */
/* Stack + project type                                                */
/* ------------------------------------------------------------------ */

const FRAMEWORKS = [
  { name: 'Next.js', match: ['next'] },
  { name: 'React', match: ['react'] },
  { name: 'Vue', match: ['vue', 'nuxt'] },
  { name: 'Svelte', match: ['svelte', '@sveltejs/kit'] },
  { name: 'Angular', match: ['@angular/core'] },
  { name: 'Astro', match: ['astro'] },
  { name: 'Express', match: ['express'] },
  { name: 'Fastify', match: ['fastify'] },
  { name: 'NestJS', match: ['@nestjs/core'] },
  { name: 'Django', match: ['django'] },
  { name: 'Flask', match: ['flask'] },
  { name: 'FastAPI', match: ['fastapi'] },
  { name: 'Rails', match: ['rails'] },
  { name: 'Laravel', match: ['laravel/framework'] },
  { name: 'Spring Boot', match: ['spring-boot-starter'] },
  { name: 'React Native', match: ['react-native'] },
  { name: 'Expo', match: ['expo'] },
  { name: 'Flutter', match: ['flutter'] },
  { name: 'Tailwind CSS', match: ['tailwindcss'] },
  { name: 'PyTorch', match: ['torch', 'pytorch'] },
  { name: 'TensorFlow', match: ['tensorflow'] },
  { name: 'LangChain', match: ['langchain'] },
  { name: 'Pandas', match: ['pandas'] },
  { name: 'Vite', match: ['vite'] },
];

function getDependencySet(pkg, raw) {
  const deps = new Set();
  if (pkg) {
    for (const section of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) {
      for (const name of Object.keys(pkg[section] || {})) deps.add(name.toLowerCase());
    }
  }
  return deps;
}

function getPythonText(raw) {
  return [raw.pyproject, raw.requirements, raw.requirementsDev, raw.setupPy].filter(Boolean).join('\n').toLowerCase();
}

function detectStack(bundle, pkg, context = {}) {
  const { files } = bundle;
  const { raw } = bundle;
  const deps = getDependencySet(pkg, raw);
  const pyText = getPythonText(raw);
  const composer = safeJson(raw.composerJson);
  for (const section of ['require', 'require-dev']) {
    for (const name of Object.keys(composer?.[section] || {})) deps.add(name.toLowerCase());
  }
  const cargoText = (raw.cargoToml || '').toLowerCase();
  const goText = (raw.goMod || '').toLowerCase();
  const gemText = (raw.gemfile || '').toLowerCase();

  const depHas = (...names) => names.some((name) => deps.has(name));
  const pyHas = (...names) => names.some((name) => new RegExp(`(^|[^a-z0-9_-])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9_-]|$)`, 'm').test(pyText));

  const languages = Object.entries(bundle.languages || {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name]) => ({ name, kind: 'language' }));

  const frameworks = [];
  for (const framework of FRAMEWORKS) {
    const found = framework.match.some((token) => {
      if (depHas(token)) return true;
      if (['django', 'flask', 'fastapi', 'pytorch', 'tensorflow', 'langchain', 'pandas'].includes(token) && pyHas(token)) return true;
      if (token === 'rails' && /gem ['"]rails['"]/.test(gemText)) return true;
      if (token === 'laravel/framework' && composer?.require?.['laravel/framework']) return true;
      if (token === 'spring-boot-starter' && /spring-boot-starter/.test(raw.pomXml || '')) return true;
      if (token === 'flutter' && /flutter/.test(raw.pubspecYaml || '')) return true;
      return false;
    });
    if (found) frameworks.push({ name: framework.name, kind: 'framework' });
  }

  const tools = [];
  const addTool = (name, condition, kind = 'tool') => {
    if (condition) tools.push({ name, kind });
  };
  addTool('TypeScript', context.has('tsconfig.json') || depHas('typescript') || files.some((f) => /\.tsx?$/.test(f)) && !bundle.languages?.TypeScript);
  addTool('GitHub Actions', files.some((f) => /^\.github\/workflows\/.+\.ya?ml$/i.test(f)));
  addTool('Docker', Boolean(raw.dockerCompose) || context.has('Dockerfile') || files.some((f) => /(^|\/)Dockerfile$/i.test(f)));
  addTool('Jest', depHas('jest'));
  addTool('Vitest', depHas('vitest'));
  addTool('pytest', pyHas('pytest'));
  addTool('Cargo', Boolean(raw.cargoToml), 'language');
  addTool('Go modules', Boolean(raw.goMod), 'language');
  addTool('Bundler', Boolean(raw.gemfile), 'language');
  addTool('Composer', Boolean(raw.composerJson), 'language');
  addTool('Maven', /<project[\s>]/.test(raw.pomXml || '') || Boolean(context.has('pom.xml')));
  addTool('Gradle', Boolean(raw.buildGradle));

  const stack = [];
  const seen = new Set();
  const push = (item) => {
    if (!item?.name || seen.has(item.name.toLowerCase())) return;
    seen.add(item.name.toLowerCase());
    stack.push(item);
  };
  languages.forEach(push);
  frameworks.slice(0, 4).forEach(push);
  // TypeScript as language already appears in `languages`; avoid the duplicate tool chip.
  tools.filter((tool) => !seen.has(tool.name.toLowerCase())).slice(0, 3).forEach(push);

  return { stack: stack.slice(0, 9), deps, pyText, depHas, pyHas };
}

function detectProjectType(bundle, pkg, stackInfo, counts, context) {
  const { raw, repo } = bundle;
  const { deps, pyText, depHas, pyHas } = stackInfo;
  const lowerText = `${repo.name} ${repo.description} ${(repo.topics || []).join(' ')}`.toLowerCase();
  const frameworkNames = stackInfo.stack.filter((s) => s.kind === 'framework').map((s) => s.name);
  const codeDeps = getDependencySet(pkg, raw);

  const docsType = {
    key: 'docs',
    label: 'community documentation project',
    short: 'Docs project',
    analogy: 'a shared handbook that people improve together, one small pull request at a time',
  };

  const hasCodeManifest = Boolean(pkg || raw.pyproject || raw.setupPy || raw.cargoToml || raw.goMod || raw.gemfile || raw.composerJson || raw.pomXml || raw.buildGradle);
  const hasCode = counts.code > 3 || hasCodeManifest;
  const docsTopic = (repo.topics || []).some((topic) => /^(docs?|documentation|content|knowledge-base|handbook)$/i.test(topic));
  const docsDominant = counts.docs >= 20 && (counts.docs >= Math.max(counts.code * 3, 20) || (docsTopic && counts.docs >= 50));
  if (!hasCode && counts.docs >= 2) return docsType;
  if (!hasCode && /contribut|tutorial|guide|roadmap|awesome|docs|handbook|learn/i.test(lowerText) && counts.docs >= 1) return docsType;
  if (docsDominant) return docsType;
  if (!hasCode) {
    return {
      key: 'generic',
      label: 'collaborative project',
      short: 'Project',
      analogy: 'a shared workspace made of many small files that fit together',
    };
  }

  const mlDeps = depHas('torch', 'tensorflow', 'transformers', 'scikit-learn', 'langchain', 'openai', '@tensorflow/tfjs', 'keras');
  if (mlDeps || pyHas('torch', 'tensorflow', 'transformers', 'scikit-learn', 'langchain') || /machine learning|deep learning|neural|llm|ai model/.test(lowerText)) {
    return {
      key: 'ml',
      label: 'machine learning project',
      short: 'ML project',
      analogy: 'an experiment lab where data goes in, models learn patterns, and predictions or generated results come out',
    };
  }

  const mobile = frameworkNames.includes('React Native') || frameworkNames.includes('Expo') || /mobile app|android app|ios app/.test(lowerText);
  if (mobile) {
    return {
      key: 'mobile',
      label: 'mobile app',
      short: 'Mobile app',
      analogy: 'an app people carry in their pocket, built from screens and components that respond to taps',
    };
  }

  const webFrameworks = ['Next.js', 'React', 'Vue', 'Svelte', 'Angular', 'Astro'];
  const backendFrameworks = ['Express', 'Fastify', 'NestJS', 'Django', 'Flask', 'FastAPI', 'Rails', 'Laravel', 'Spring Boot'];
  const isWeb = frameworkNames.some((name) => webFrameworks.includes(name))
    || filesHave(bundle.files, /(^|\/)(vite|next|nuxt|svelte|astro)\.config\./i)
    || /website|web app|webapp|web application|frontend|landing page/.test(lowerText);
  const isBackend = frameworkNames.some((name) => backendFrameworks.includes(name))
    || /rest api|backend|back-end|web service|server framework/.test(lowerText);
  const hasCliBin = Boolean(pkg?.bin) || /\[\[bin\]\]/.test(raw.cargoToml || '') || /(^|\/)cmd\/[^/]+\/main\.go$/.test(bundle.files.join('\n'));
  const looksCli = hasCliBin || /command[- ]line|\bcli\b|terminal tool/.test(lowerText) || /bin\//.test(pkg ? JSON.stringify(pkg.bin || '') : '');

  const isLibrary = Boolean(
    (pkg && !frameworkNames.some((n) => webFrameworks.includes(n) || backendFrameworks.includes(n)) && (pkg.main || pkg.exports || pkg.module || pkg.types))
    || /\[lib\]/.test(raw.cargoToml || '')
    || /^module\s+\S+/m.test(raw.goMod || '')
    || ((raw.pyproject || raw.setupPy) && !frameworkNames.length),
  );

  if (isWeb && (!looksCli || frameworkNames.some((n) => webFrameworks.includes(n)))) {
    return {
      key: 'web',
      label: 'web application',
      short: 'Web app',
      analogy: 'a website or web app you open in a browser, with pages you see and code running behind the scenes',
    };
  }
  if (isBackend && !looksCli) {
    return {
      key: 'backend',
      label: 'backend service',
      short: 'Backend',
      analogy: 'a behind-the-scenes service that receives requests, applies rules, and sends data back',
    };
  }
  if (looksCli) {
    return {
      key: 'cli',
      label: 'command-line tool',
      short: 'CLI tool',
      analogy: 'a Swiss Army knife you run from the terminal: type a command, get a useful result',
    };
  }
  if (isLibrary) {
    return {
      key: 'library',
      label: 'library',
      short: 'Library',
      analogy: 'a toolbox other developers install and use inside their own projects',
    };
  }
  if (codeDeps.size === 0 && (raw.pyproject || raw.setupPy || raw.requirements) && bundle.files.some((f) => (raw.pyproject || '').includes('[project.scripts]'))) {
    return {
      key: 'cli',
      label: 'command-line tool',
      short: 'CLI tool',
      analogy: 'a Swiss Army knife you run from the terminal: type a command, get a useful result',
    };
  }
  return {
    key: 'generic',
    label: 'software project',
    short: 'Project',
    analogy: 'a collaborative codebase made of small pieces that work together',
  };
}

function filesHave(files, regex) {
  return files.some((file) => regex.test(file));
}

/* ------------------------------------------------------------------ */
/* Setup + tooling                                                     */
/* ------------------------------------------------------------------ */

function runScript(pm, script) {
  if (pm === 'pnpm') return `pnpm ${script}`;
  if (pm === 'yarn') return `yarn ${script}`;
  if (pm === 'bun') return `bun run ${script}`;
  return `npm run ${script}`;
}

function execTool(pm, tool) {
  if (pm === 'pnpm') return `pnpm exec ${tool}`;
  if (pm === 'yarn') return `yarn ${tool}`;
  if (pm === 'bun') return `bunx ${tool}`;
  return `npx ${tool}`;
}

function prettyNodeVersion(range) {
  if (!range) return '';
  return String(range).replace(/^[\^~>=v\s]+/, '').replace(/\s+/g, ' ').trim();
}

function deriveSetup(bundle, pkg, stackInfo, projectType, context) {
  const { raw, repo } = bundle;
  const { files } = bundle;
  const { has, find } = context;
  const { depHas, pyHas, pyText } = stackInfo;
  const gitPrereq = { name: 'Git', why: 'Saves snapshots of your work and syncs them with GitHub.' };

  const hasAnyManifest = Boolean(pkg || raw.pyproject || raw.requirements || raw.setupPy || raw.cargoToml || raw.goMod || raw.gemfile || raw.composerJson || raw.pomXml || raw.buildGradle);
  if (projectType.key === 'docs' && !hasAnyManifest) {
    return {
      platform: 'Docs only',
      needsInstall: false,
      prerequisites: [gitPrereq, { name: 'A Markdown editor', why: 'VS Code, Obsidian, or even GitHub’s web editor works.' }],
      install: [],
      run: null,
      test: null,
      lint: null,
      build: null,
      notes: ['This is a docs-first project — there is usually nothing to install. You can often edit right in the GitHub web editor, though the fork → clone workflow below is still great practice.'],
    };
  }

  /* ---------- JavaScript / Node ---------- */
  if (pkg) {
    const pm = has('pnpm-lock.yaml') ? 'pnpm'
      : has('yarn.lock') ? 'yarn'
        : (has('bun.lockb') || has('bun.lock')) ? 'bun'
          : 'npm';
    const scripts = pkg.scripts || {};
    const nodeRange = prettyNodeVersion(pkg.engines?.node || raw.nvmrc);
    const testScript = scripts.test && !/no test specified/i.test(scripts.test) ? 'test' : null;
    const setupScripts = Object.keys(scripts).filter((s) => /^(postinstall|prepare|preinstall)$/.test(s));
    const installNotes = [];
    if (setupScripts.length) installNotes.push(`This project runs its “${setupScripts[0]}” script automatically during install.`);
    if (has('husky') || Object.values(pkg.devDependencies || {}).some((v) => /husky/.test(String(v))) || JSON.stringify(pkg.devDependencies || {}).includes('husky')) {
      installNotes.push('Husky git hooks are installed here — they may run lint/tests when you commit.');
    }

    const devScript = ['dev', 'start', 'serve', 'preview'].find((name) => scripts[name]);
    const run = devScript
      ? { command: runScript(pm, devScript), label: `Start the app with the “${devScript}” script`, note: 'Leave it running while you check your change in the browser. Press Ctrl+C to stop it.' }
      : null;

    let test = null;
    if (testScript) {
      test = { command: runScript(pm, 'test'), label: 'Run the project’s test script', note: 'This is the command CI will run, so it is the one to trust.', confidence: 'high' };
    } else if (scripts['test:unit']) {
      test = { command: runScript(pm, 'test:unit'), label: 'Run the unit tests', note: 'The project exposes a dedicated unit-test script.', confidence: 'high' };
    } else if (scripts['test:ci']) {
      test = { command: runScript(pm, 'test:ci'), label: 'Run the CI test script', note: 'Matches what CI runs more closely than the watch-mode default.', confidence: 'high' };
    } else if (depHas('vitest') || has('vitest.config.ts') || has('vitest.config.js') || has('vitest.config.mjs')) {
      test = { command: `${execTool(pm, 'vitest')} run`, label: 'Run Vitest once', note: 'Vitest was detected in the project. The `run` makes it exit after one pass.', confidence: 'medium' };
    } else if (depHas('jest') || has('jest.config.js') || has('jest.config.ts') || has('jest.config.cjs')) {
      test = { command: execTool(pm, 'jest'), label: 'Run Jest once', note: 'Jest was detected in the project.', confidence: 'medium' };
    } else if (scripts.test === 'echo "Error: no test specified" && exit 1') {
      test = null;
    }

    let lint = null;
    const lintScripts = Object.keys(scripts).filter((name) => /^lint(:|$)/.test(name) && !/typos|fix/.test(name));
    const preferredLint = scripts.lint ? 'lint'
      : projectType.key === 'docs' && scripts['lint:md'] ? 'lint:md'
        : lintScripts[0];
    if (preferredLint) {
      const fixScript = Object.keys(scripts).find((name) => /^fix(:|$)/.test(name) && (name === 'fix' || (preferredLint === 'lint:md' && name.includes('md')) || (preferredLint === 'lint:js' && name.includes('js'))));
      lint = {
        command: runScript(pm, preferredLint),
        note: fixScript ? `Checks formatting and style. The project can auto-fix many issues: \`${runScript(pm, fixScript)}\`.` : 'Run this before pushing to catch style and likely-bug issues.',
      };
    } else if (depHas('eslint') || has('.eslintrc') || has('.eslintrc.js') || has('.eslintrc.cjs') || has('.eslintrc.json') || has('eslint.config.js') || has('eslint.config.mjs')) {
      lint = { command: execTool(pm, 'eslint') + ' .', note: 'ESLint is configured for this project.' };
    }

    let build = null;
    if (scripts.build) build = { command: runScript(pm, 'build'), note: 'A production build; useful before opening a PR that touches app code.' };

    const install = [{ label: 'Install dependencies', command: `${pm} install`, note: 'Reads the manifest and lockfile, then downloads packages into node_modules/.' }];
    return {
      platform: 'Node.js',
      needsInstall: true,
      packageManager: pm,
      prerequisites: [gitPrereq, { name: nodeRange ? `Node.js ${nodeRange}` : 'Node.js (LTS recommended)', why: `Runs the project and comes with ${pm === 'npm' ? 'npm' : 'Corepack, which can enable ' + pm}.` }],
      install,
      run,
      test,
      lint,
      build,
      notes: installNotes,
    };
  }

  /* ---------- Python ---------- */
  const isPython = Boolean(raw.pyproject || raw.requirements || raw.setupPy || Object.keys(bundle.languages || {}).some((l) => l.toLowerCase() === 'python'));
  if (isPython) {
    const usesPoetry = /\[tool\.poetry\]/.test(raw.pyproject || '');
    const usesUv = has('uv.lock');
    const runner = usesPoetry ? 'poetry run ' : usesUv ? 'uv run ' : '';
    const pyVersionMatch = (raw.pyproject || '').match(/requires-python\s*=\s*["']([^"']+)["']/);
    const pyVersion = pyVersionMatch ? pyVersionMatch[1] : '3';
    const prereqs = [gitPrereq, { name: `Python ${pyVersion.replace(/^>=\s*/, '').replace(/^==\s*/, '')}`, why: usesPoetry ? 'Runs the project; Poetry handles dependencies.' : usesUv ? 'Runs the project; uv handles dependencies.' : 'Runs the project; pip handles dependencies.' }];
    if (usesPoetry) prereqs.push({ name: 'Poetry', why: 'This project manages dependencies with Poetry.' });
    if (usesUv) prereqs.push({ name: 'uv', why: 'This project manages dependencies with uv.' });

    let install = [];
    let installLabel = '';
    const hasDevExtra = /\[project\.optional-dependencies\][\s\S]*?\bdev\b\s*=/.test(raw.pyproject || '')
      || /\[tool\.poetry\.group\.dev\]/.test(raw.pyproject || '');
    if (usesPoetry) {
      install = [{ label: 'Install dependencies', command: 'poetry install', note: 'Creates a virtual environment and installs the locked dependencies.' }];
      installLabel = 'Poetry';
    } else if (usesUv) {
      install = [{ label: 'Install dependencies', command: 'uv sync', note: 'Creates .venv and installs dependencies from uv.lock.' }];
      installLabel = 'uv';
    } else {
      const pipSteps = [{ label: 'Create a virtual environment', command: 'python -m venv .venv', note: 'Keeps this project’s packages separate from everything else on your machine.' }];
      const isWindows = process.platform === 'win32';
      pipSteps.push({
        label: 'Activate the virtual environment',
        command: isWindows ? '.venv\\Scripts\\Activate.ps1' : 'source .venv/bin/activate',
        note: isWindows ? 'macOS/Linux: source .venv/bin/activate · If PowerShell blocks the script, run: Set-ExecutionPolicy -Scope Process Bypass' : 'Windows PowerShell: .venv\\Scripts\\Activate.ps1',
      });
      if (raw.pyproject || raw.setupPy) {
        if (raw.requirements && !hasDevExtra) {
          pipSteps.push({ label: 'Install dependencies', command: 'pip install -r requirements.txt', note: 'Installs the runtime dependencies listed in requirements.txt.' });
        }
        pipSteps.push({ label: 'Install the project itself', command: hasDevExtra ? 'pip install -e ".[dev]"' : 'pip install -e .', note: hasDevExtra ? 'Editable install plus the dev tools (pytest, linters) from the dev extra.' : 'Editable install: your local code changes take effect immediately.' });
      } else if (raw.requirementsDev && raw.requirementsDev !== raw.requirements) {
        pipSteps.push({ label: 'Install dependencies', command: 'pip install -r requirements.txt', note: 'Runtime dependencies first.' });
        pipSteps.push({ label: 'Install dev dependencies', command: 'pip install -r requirements-dev.txt', note: 'Adds test and lint tooling.' });
      } else if (raw.requirements) {
        pipSteps.push({ label: 'Install dependencies', command: 'pip install -r requirements.txt', note: 'Installs everything listed in requirements.txt.' });
      }
      install = pipSteps;
      installLabel = 'pip';
    }

    let test = null;
    const testFiles = files.filter(isTestPath);
    if (pyHas('pytest') || /\[tool\.pytest/.test(raw.pyproject || '') || (testFiles.length && pyHas('pytest', 'pytest-cov', 'pytest-asyncio'))) {
      test = { command: `${runner}pytest`, label: 'Run pytest', note: 'Pytest discovers files named test_*.py or *_test.py automatically.', confidence: 'high' };
    } else if (testFiles.length) {
      test = { command: `${runner}python -m unittest discover`, label: 'Run Python’s built-in test runner', note: 'No pytest config was found, so unittest is the safest guess. Check CONTRIBUTING for the exact command.', confidence: 'low' };
    }

    let lint = null;
    if (pyHas('ruff') || /\[tool\.ruff/.test(raw.pyproject || '')) lint = { command: `${runner}ruff check .`, note: 'Ruff checks for style issues and common bugs.' };
    else if (pyHas('flake8') || /\[flake8\]/.test(raw.pyproject || '')) lint = { command: `${runner}flake8 .`, note: 'Flake8 is configured in this project.' };
    else if (pyHas('mypy') || /\[tool\.mypy/.test(raw.pyproject || '')) lint = { command: `${runner}mypy .`, note: 'Mypy checks type annotations.' };

    let run = null;
    const scriptNames = [...(raw.pyproject || '').matchAll(/^([A-Za-z0-9_.-]+)\s*=\s*["'][\w.]+:[\w.]+["']/gm)].map((m) => m[1]);
    if (raw.pyproject && scriptNames.length) {
      run = { command: `${runner}${scriptNames[0]}`, label: `Start the CLI (script: ${scriptNames[0]})`, note: 'This command is registered under [project.scripts] in pyproject.toml.' };
    } else if (has('manage.py')) {
      run = { command: `${runner}python manage.py runserver`, label: 'Start the Django dev server', note: 'Serves the app at http://127.0.0.1:8000 by default.' };
    } else if (pyHas('fastapi') && files.some((f) => /^(app|src)\/main\.py$|^main\.py$/.test(f))) {
      run = { command: `${runner}uvicorn app.main:app --reload`, label: 'Start the FastAPI dev server', note: 'If your main file lives elsewhere, adjust app.main:app to match its import path.' };
    } else if (pyHas('flask') && files.some((f) => /^(app|src)\/__init__\.py$|^app\.py$|^main\.py$/.test(f))) {
      run = { command: `${runner}flask run`, label: 'Start the Flask dev server', note: 'Needs FLASK_APP set if the app is not in app.py or wsgi.py.' };
    } else if (files.some((f) => /(^|\/)__main__\.py$/.test(f)) && pkg?.name) {
      run = { command: `${runner}python -m ${pkg.name}`, label: 'Run the Python module', note: 'Runs the package’s __main__.py entry point.' };
    }

    const build = pyHas('build', 'hatchling', 'poetry-core', 'setuptools')
      ? null
      : null;

    return {
      platform: usesPoetry ? 'Python · Poetry' : usesUv ? 'Python · uv' : 'Python',
      needsInstall: true,
      packageManager: installLabel,
      prerequisites: prereqs,
      install,
      run,
      test,
      lint,
      build,
      notes: [],
    };
  }

  /* ---------- Rust ---------- */
  if (raw.cargoToml) {
    return {
      platform: 'Rust · Cargo',
      needsInstall: true,
      packageManager: 'Cargo',
      prerequisites: [gitPrereq, { name: 'Rust toolchain', why: 'Install via rustup.rs — it includes Cargo, rustc, and rustfmt.' }],
      install: [{ label: 'Fetch dependencies & compile', command: 'cargo build', note: 'Downloads crates and compiles the project once so later test runs are fast.' }],
      run: files.some((f) => /(^|\/)src\/main\.rs$/.test(f)) || /\[\[bin\]\]/.test(raw.cargoToml)
        ? { command: 'cargo run', label: 'Run the project', note: 'Builds and runs the binary target.' }
        : null,
      test: { command: 'cargo test', label: 'Run the test suite', note: 'Runs unit tests, integration tests and doc tests.', confidence: 'high' },
      lint: { command: 'cargo clippy --all-targets', note: 'Clippy is Rust’s standard linter. Run cargo fmt before committing too.' },
      build: { command: 'cargo build --release', note: 'Optional optimized build.' },
      notes: [],
    };
  }

  /* ---------- Go ---------- */
  if (raw.goMod) {
    const hasMain = files.some((f) => /^(main\.go|cmd\/[^/]+\/main\.go)$/.test(f));
    const goVersion = (raw.goMod.match(/^go\s+([\d.]+)/m) || [])[1];
    return {
      platform: 'Go',
      needsInstall: true,
      packageManager: 'Go modules',
      prerequisites: [gitPrereq, { name: `Go${goVersion ? ` ${goVersion}+` : ''}`, why: 'Runs, builds, and tests the project.' }],
      install: [{ label: 'Download dependencies', command: 'go mod download', note: 'Fetches the modules listed in go.mod.' }],
      run: hasMain ? { command: 'go run .', label: 'Run the main package', note: 'Use go run ./cmd/<name> if the entry point lives under cmd/.' } : null,
      test: { command: 'go test ./...', label: 'Run all tests', note: 'The trailing ./... means every package in the module.', confidence: 'high' },
      lint: { command: 'go vet ./...', note: 'Built-in static checks. Some projects also use golangci-lint.' },
      build: { command: 'go build ./...', note: 'Compiles every package to catch build errors.' },
      notes: [],
    };
  }

  /* ---------- Ruby ---------- */
  if (raw.gemfile) {
    const gemText = raw.gemfile.toLowerCase();
    const isRails = /gem ['"]rails['"]/.test(gemText) || files.some((f) => /^bin\/rails$/.test(f));
    return {
      platform: 'Ruby · Bundler',
      needsInstall: true,
      packageManager: 'Bundler',
      prerequisites: [gitPrereq, { name: 'Ruby', why: 'Runs the project.' }, { name: 'Bundler', why: 'Installs the gems listed in the Gemfile (gem install bundler).' }],
      install: [{ label: 'Install gems', command: 'bundle install', note: 'Reads Gemfile and Gemfile.lock.' }],
      run: isRails ? { command: 'bin/rails server', label: 'Start the Rails server', note: 'Usually opens at http://localhost:3000.' } : null,
      test: files.some((f) => /(^|\/)spec\//.test(f)) || /rspec/.test(gemText)
        ? { command: 'bundle exec rspec', label: 'Run RSpec', note: 'Runs the specs in the spec/ folder.', confidence: 'high' }
        : { command: 'bundle exec rake test', label: 'Run the test suite', note: 'Standard Rails/Minitest command.', confidence: 'medium' },
      lint: /rubocop/.test(gemText) ? { command: 'bundle exec rubocop', note: 'Ruby style checks.' } : null,
      build: null,
      notes: [],
    };
  }

  /* ---------- PHP ---------- */
  if (raw.composerJson) {
    const composer = safeJson(raw.composerJson) || {};
    const isLaravel = Boolean(composer.require?.['laravel/framework']);
    return {
      platform: 'PHP · Composer',
      needsInstall: true,
      packageManager: 'Composer',
      prerequisites: [gitPrereq, { name: 'PHP 8+', why: 'Runs the project.' }, { name: 'Composer', why: 'Installs PHP dependencies.' }],
      install: [{ label: 'Install dependencies', command: 'composer install', note: 'Reads composer.json and composer.lock.' }],
      run: isLaravel ? { command: 'php artisan serve', label: 'Start the Laravel dev server', note: 'Usually opens at http://127.0.0.1:8000.' } : null,
      test: (composer['require-dev']?.['phpunit/phpunit'] || files.some((f) => /phpunit\.xml/))
        ? { command: 'vendor/bin/phpunit', label: 'Run PHPUnit', note: 'Runs the PHPUnit test suite.', confidence: 'high' }
        : null,
      lint: composer['require-dev']?.['laravel/pint'] ? { command: 'vendor/bin/pint --test', note: 'Checks PHP style with Laravel Pint.' } : null,
      build: null,
      notes: [],
    };
  }

  /* ---------- Java ---------- */
  if (raw.pomXml || raw.buildGradle) {
    const isMaven = Boolean(raw.pomXml);
    const wrapper = isMaven ? (has('mvnw') ? './mvnw' : 'mvn') : (has('gradlew') ? './gradlew' : 'gradle');
    const javaVersion = isMaven ? ((raw.pomXml.match(/<(?:java\.version|maven\.compiler\.(?:source|release))>([^<]+)</) || [])[1]) : '';
    return {
      platform: isMaven ? 'Java · Maven' : 'Java · Gradle',
      needsInstall: true,
      packageManager: isMaven ? 'Maven' : 'Gradle',
      prerequisites: [gitPrereq, { name: `JDK${javaVersion ? ` ${javaVersion}` : ' 17+'}`, why: 'Compiles and runs Java code.' }, ...(has('mvnw') || has('gradlew') ? [] : [{ name: isMaven ? 'Maven' : 'Gradle', why: 'No wrapper script was found in the repo.' }])],
      install: [{ label: 'Download dependencies & compile', command: `${wrapper} ${isMaven ? 'compile' : 'classes'}`, note: 'Resolves dependencies from the build file.' }],
      run: null,
      test: { command: `${wrapper} test`, label: 'Run the test suite', note: `Uses the project’s ${isMaven ? 'Maven' : 'Gradle'} configuration.`, confidence: 'high' },
      lint: null,
      build: { command: `${wrapper} ${isMaven ? 'package' : 'build'}`, note: 'Creates the runnable artifact.' },
      notes: [],
    };
  }

  /* ---------- Fallback ---------- */
  return {
    platform: 'Custom',
    needsInstall: true,
    packageManager: '',
    prerequisites: [gitPrereq, { name: 'The project’s runtime', why: 'Check the README or CONTRIBUTING guide for the language and version it expects.' }],
    install: [{ label: 'Install dependencies', command: null, note: 'No standard manifest was found. The README or CONTRIBUTING guide should list the exact command.' }],
    run: null,
    test: null,
    lint: null,
    build: null,
    notes: ['FirstPatch could not detect a standard build system. Read README.md and CONTRIBUTING.md for setup commands before installing anything.'],
  };
}

/* ------------------------------------------------------------------ */
/* Architecture + key files                                            */
/* ------------------------------------------------------------------ */

const FOLDER_ROLES = [
  [/^\.github$/, 'GitHub automation', 'Workflows, issue templates and PR automation that run on GitHub.'],
  [/^(src|app|lib|source|core|pkg|internal|cmd)$/, 'Application code', 'The heart of the project — most behaviour-changing code lives here.'],
  [/^(packages|apps|modules|plugins|crates)$/, 'Workspace packages', 'Separate sub-projects or packages that live in one repository.'],
  [/^(tests?|__tests__|spec|specs|e2e|test-utils)$/, 'Automated tests', 'Tests that describe how the project is supposed to behave.'],
  [/^(docs?|documentation|website|site|guides?)$/, 'Documentation', 'Guides and reference pages. A friendly place for a first contribution.'],
  [/^(files|content|pages|entries)$/, 'Documentation content', 'The actual pages and examples people read on the site — most docs changes start here.'],
  [/^(examples?|samples?|demos?|playground|stories)$/, 'Examples', 'Small runnable examples showing how to use the project.'],
  [/^(scripts?|bin|tools|hack)$/, 'Helper scripts', 'Developer utilities and command-line entry points.'],
  [/^(public|static|assets|images|img|media|icons)$/, 'Static assets', 'Images, fonts and files served directly to users.'],
  [/^(components?|ui|views?|pages?|screens?|styles?|frontend|client)$/, 'User interface', 'Screens and reusable visual pieces users interact with.'],
  [/^(api|server|routes?|controllers?|handlers?|services?|backend|models?|db|database|migrations?)$/, 'Backend / data', 'Server logic, routes, and data models.'],
  [/^(config|configs|\.config|infra|deploy|deployment|docker|k8s|\.devcontainer)$/, 'Configuration & infra', 'Settings that control how the project is built, tested, and deployed.'],
  [/^(locales?|i18n|translations?|lang)$/, 'Translations', 'Language files that make the project usable around the world.'],
  [/^(benches|benchmarks?)$/, 'Benchmarks', 'Performance tests and measurements.'],
];

function roleFor(name) {
  const lower = name.toLowerCase();
  for (const [pattern, role, description] of FOLDER_ROLES) {
    if (pattern.test(lower)) return { role, description };
  }
  return { role: 'Project folder', description: 'A collection of related files. Open it and read its README or a couple of files to learn its job.' };
}

function buildArchitecture(files) {
  const rootFiles = [];
  const dirs = new Map();
  const skip = /^(node_modules|vendor|dist|build|coverage|\.next|\.nuxt|\.venv|venv|__pycache__|target|out|\.git|\.cache|\.idea|\.vscode)$/i;

  for (const file of files) {
    const parts = file.split('/');
    if (parts.length === 1) {
      rootFiles.push(file);
      continue;
    }
    const top = parts[0];
    if (skip.test(top)) continue;
    if (!dirs.has(top)) dirs.set(top, { path: top, files: 0, examples: [], code: 0, hasTests: false });
    const entry = dirs.get(top);
    entry.files += 1;
    if (CODE_EXT.test(file) && entry.code < 1) entry.code += 1;
    if (isTestPath(file)) entry.hasTests = true;
    if (entry.examples.length < 2 && !BORING_FILE.test(file) && file.split('/').length <= 4) entry.examples.push(file);
  }

  const directories = [...dirs.values()]
    .sort((a, b) => b.files - a.files)
    .slice(0, 8)
    .map((entry) => {
      const { role, description } = roleFor(entry.path);
      return {
        path: entry.path,
        files: entry.files,
        role,
        description,
        examples: entry.examples.slice(0, 2),
      };
    });

  const codeDirs = directories.filter((d) => ['Application code', 'User interface', 'Backend / data', 'Workspace packages'].includes(d.role));
  return {
    directories,
    rootFileCount: rootFiles.length,
    codeDirs: codeDirs.map((d) => d.path),
  };
}

function pickKeyFiles(bundle, pkg, projectType, context) {
  const { files } = bundle;
  const { find } = context;
  const out = [];
  const add = (path, reason, category, badge, extra = {}) => {
    if (!path || out.some((item) => item.path === path)) return;
    out.push({
      path,
      reason,
      category,
      badge,
      role: extra.role || 'Key file',
      lookFor: extra.lookFor || 'Use the preview’s Find box (or Ctrl/Cmd+F) to search for a word or symbol from the issue.',
    });
  };

  add(find('readme.md', 'readme.rst', 'readme.txt', 'readme'), 'Your map to the project: what it does, how to use it, and often how to run it.', 'docs', 'Start here', {
    role: 'Project map',
    lookFor: 'The “Install”, “Setup”, or “Contributing” sections — and any step the issue says is missing or unclear.',
  });
  add(find('contributing.md', '.github/contributing.md', 'docs/contributing.md', 'contributing.rst', 'contributing'), 'The maintainers’ rulebook: setup, style, commit conventions, and what they expect in a PR.', 'community', 'Read before contributing', {
    role: 'Contributor rulebook',
    lookFor: 'How to set up the project, the rules for commits and pull requests, and whether sign-off (DCO) is required.',
  });

  const manifest = find('package.json', 'pyproject.toml', 'cargo.toml', 'go.mod', 'gemfile', 'composer.json', 'pom.xml', 'build.gradle', 'build.gradle.kts', 'setup.py');
  add(manifest, 'The project manifest: dependencies, scripts, and the source of truth for how to install, test, and run.', 'manifest', 'Manifest', {
    role: 'Dependency & script list',
    lookFor: 'The scripts section (or equivalent) — install, test, lint, and build commands live there.',
  });

  const entry = find(
    'src/index.js', 'src/index.ts', 'src/index.jsx', 'src/index.tsx', 'src/main.js', 'src/main.ts', 'src/main.jsx', 'src/main.tsx',
    'src/app.js', 'src/app.jsx', 'src/app.tsx', 'src/app.ts', 'src/app.vue', 'src/app.svelte', 'src/lib.rs', 'src/main.rs',
    'main.py', 'app.py', 'manage.py', 'main.go', 'cmd/main.go', 'index.php', 'src/main/java',
  ) || files.find((f) => /^(src|app|lib)\/(index|main|app)\.[a-z0-9]+$/i.test(f) && !/(config|test|spec)/i.test(f));
  add(entry, 'A main entry point — reading it shows how the pieces start up and connect.', 'entry', 'Entry point', {
    role: 'Startup entry point',
    lookFor: 'Where the app starts and which modules it imports first — that shows how the pieces connect.',
  });

  const testFile = files.find((f) => isTestPath(f) && !BORING_FILE.test(f) && CODE_EXT.test(f));
  add(testFile, 'A real test file: see how behaviour is checked and use it as a template for your own test.', 'test', 'Test example', {
    role: 'Test template',
    lookFor: 'The setup helpers and one small assertion — copy that pattern for your own test.',
  });

  const workflows = files.filter((f) => /^\.github\/workflows\/.+\.ya?ml$/i.test(f));
  const workflow = workflows.find((f) => /(pr-check|pull-request|ci|test|lint|check|build)/i.test(f)) || workflows[0];
  add(workflow, 'The CI workflow: every check that runs on your pull request is listed here.', 'ci', 'CI checks', {
    role: 'Pull-request checks',
    lookFor: 'The job that runs on pull requests and every command it calls — those are the checks your PR must pass.',
  });

  const config = find('vite.config.ts', 'vite.config.js', 'next.config.js', 'next.config.mjs', 'next.config.ts', 'tsconfig.json', 'docker-compose.yml', 'docker-compose.yaml', 'dockerfile', 'makefile');
  add(config, 'Project configuration — useful when you need to run, build, or test the app locally.', 'config', 'Config', {
    role: 'Local configuration',
    lookFor: 'Ports, build settings, or run commands you need when starting the project on your machine.',
  });

  if (projectType.key === 'docs') {
    const docFiles = files.filter((f) => /\.(md|mdx|rst)$/i.test(f) && !/(^|\/)(\.|readme|contributing|license|code_of_conduct|security|changelog)/i.test(f) && !/node_modules|vendor/i.test(f));
    const guide = docFiles.find((f) => /^(files|docs?|content|pages|guides?)\//i.test(f)) || docFiles.find((f) => /\/web\//i.test(f)) || docFiles[0];
    add(guide, 'One of the actual pages people contribute to. Read its front matter, tone, and structure before editing.', 'docs', 'A page to improve', {
      role: 'Example docs page',
      lookFor: 'The front matter at the top, the headings, and the tone — match that style when you edit a page.',
    });
  } else {
    const core = files.find((f) => /^(src|app|lib|pkg|internal|cmd)\//.test(f) && CODE_EXT.test(f) && !isTestPath(f) && !/\.(config|d)\.[a-z]+$/i.test(f) && !entry);
    add(core, 'A typical source file — open it to get a feel for the code style and conventions.', 'code', 'Source code', {
      role: 'Example source file',
      lookFor: 'Exports, function names, and the code style — so the change you make blends in with the rest.',
    });
  }
  add(files.find((f) => /^docs?\//i.test(f) && DOC_EXT.test(f) && !/contributing/i.test(f)), 'Deeper documentation: good for understanding features and finding docs to improve.', 'docs', 'Documentation', {
    role: 'Deeper documentation',
    lookFor: 'Headings for the feature or term you are working on — skim here before searching the whole repo.',
  });

  return out.slice(0, 8);
}

/* ------------------------------------------------------------------ */
/* Issues → tasks + guidance                                           */
/* ------------------------------------------------------------------ */

const AREA_LABELS = {
  docs: 'Documentation',
  tests: 'Tests',
  bug: 'Bug fix',
  frontend: 'Frontend / UI',
  backend: 'Backend',
  ci: 'CI / tooling',
  general: 'General',
};

const AREA_TIME = {
  docs: '20–40 min',
  tests: '45–75 min',
  bug: '45–90 min',
  frontend: '45–90 min',
  backend: '60–120 min',
  ci: '30–60 min',
  general: '30–75 min',
};

function cleanIssueBody(body, max = 1200) {
  if (!body) return '';
  const clean = String(body)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\r/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return clean.length > max ? `${clean.slice(0, max).trim()}…` : clean;
}

function detectArea(labels, title, body) {
  const text = `${title} ${body}`.toLowerCase();
  const labelText = labels.map((l) => l.name.toLowerCase()).join(' ');

  const docsLabel = /documentation|docs|readme|typo/.test(labelText);
  const docsText = /\b(docs?|documentation|readme|typo|typos|spelling|grammar|broken link|links?|tutorial|guide|translat\w*|example|changelog|jsdoc|docstring)s?\b/.test(title.toLowerCase());
  if (docsLabel || docsText) return 'docs';

  const testLabel = /\btests?\b|testing/.test(labelText);
  const testText = /\b(tests?|testing|unit test|integration test|test coverage|specs?)\b/.test(title.toLowerCase());
  if (testLabel || testText) return 'tests';

  if (/\b(ci|workflow|github actions|pipeline|docker|build|release|deploy|dependabot|pre-commit|lint)\b/.test(title.toLowerCase()) || /ci|continuous integration|github actions/.test(labelText)) return 'ci';

  const frontendText = /\b(ui|ux|button|css|style|styles|layout|responsive|component|modal|tooltip|navbar|header|footer|sidebar|page|form|input|dropdown|theme|dark mode|accessibility|a11y|color|font|icon|animation|screen|frontend|front-end|design)\b/.test(text);
  if (/\b(frontend|front-end|ui|ux|design|css|accessibility|a11y)\b/.test(labelText) || frontendText) return 'frontend';

  const backendText = /\b(api|endpoint|server|database|db|query|migration|auth|authentication|authorization|backend|back-end|route|middleware|cache|webhook|session|token)\b/.test(text);
  if (/\b(backend|back-end|api|database|server)\b/.test(labelText) || backendText) return 'backend';

  if (/\bbug\b|crash|error|exception|fails?|failing|broken|incorrect|wrong|regression|not working|doesn['’]t work/.test(labelText) || /\b(bug|crash|crash(es|ed)?|error|exception|fails?|failing|broken|incorrect|wrong|regression|not working|doesn['’]t work)\b/.test(title.toLowerCase())) return 'bug';

  return 'general';
}

function extractKeywordEntries(text) {
  // Split on punctuation/hyphens so "-webkit-inner-spin-button" yields the
  // individual words that also appear in file paths.
  const words = String(text || '').toLowerCase().match(/[a-z][a-z0-9]{3,}/g) || [];
  const counts = new Map();
  for (const word of words) {
    if (word.length < 4 || STOPWORDS.has(word)) continue;
    counts.set(word, (counts.get(word) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length);
}

function extractKeywords(text) {
  return extractKeywordEntries(text).map(([word]) => word).slice(0, 14);
}

const GENERIC_PATH_TOKENS = new Set([
  'web', 'api', 'files', 'file', 'src', 'app', 'lib', 'index', 'md', 'mdx', 'rst', 'en', 'us', 'docs', 'doc',
  'content', 'pages', 'page', 'readme', 'contributing', 'package', 'json', 'scripts', 'tests', 'test', 'main',
  'public', 'static', 'assets', 'website', 'reference', 'guides', 'guide', 'learn', 'glossary', 'components',
]);

function keywordScore(file, keywordWeights) {
  const tokens = file.toLowerCase().split(/[^a-z0-9]+/).filter((token) => token.length >= 3 && !GENERIC_PATH_TOKENS.has(token));
  let score = 0;
  for (const [word, weight] of keywordWeights) {
    if (word.length < 4 || GENERIC_PATH_TOKENS.has(word)) continue;
    const hit = tokens.some((token) => token === word || token === `${word}s` || token === `${word}es` || word === `${token}s` || word === `${token}es`);
    if (hit) score += weight;
  }
  return score;
}

function matchFilesForArea(area, keywordWeights, bundle, context) {
  const taskText = context.taskText || '';
  const { files } = bundle;
  const { keyFiles } = context;
  const candidates = files.filter((file) => !IGNORED_PATH.test(file) && !BORING_FILE.test(file) && !/^\.git\//.test(file));
  const chosen = [];
  const used = new Set();

  // Starter ideas use generic template wording ("make the README easier"), so keyword
  // matching against them finds noise. Pick files by area and file role instead.
  const keywordMatches = context.isStarter
    ? []
    : candidates
      .map((file) => ({ file, score: keywordScore(file, keywordWeights) }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score || a.file.length - b.file.length)
      .map((entry) => entry.file);
  const keywordPaths = new Set(keywordMatches);

  const searchWords = [...keywordWeights.entries()]
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .map(([word]) => word)
    .filter((word) => word.length >= 4 && !GENERIC_PATH_TOKENS.has(word))
    .slice(0, 3);
  const searchTip = searchWords.length
    ? ` Search for words from the issue such as ${searchWords.map((word) => `“${word}”`).join(', ')}.`
    : '';

  const categoryWhy = (file) => {
    const lower = file.toLowerCase();
    if (area === 'docs') {
      if (/readme/.test(lower)) return 'The project’s front page — likely where the wording, link, or missing explanation from the issue lives.';
      if (/contributing/.test(lower)) return 'Contribution docs — check whether the issue is about how people contribute.';
      if (/docs?\/|guides?\/|website\//.test(lower)) return 'A documentation page. Search inside for the section or wording mentioned in the issue and match the surrounding style.';
      return 'A Markdown page related to the issue. Skim its headings to find the section to update.';
    }
    if (area === 'tests' || isTestPath(lower)) {
      return 'An existing test file: it shows the setup pattern, assertions, and fixtures you can copy for your new test.';
    }
    if (area === 'ci' || /^\.github\/|docker|makefile/.test(lower)) {
      if (/^\.github\/workflows\//.test(lower)) return 'A CI workflow: the checks listed here are the ones your PR must pass.';
      if (/package\.json|pyproject|cargo\.toml|go\.mod|makefile/.test(lower)) return 'Build and script definitions — tooling changes often start here.';
      return 'Build or automation configuration that the issue likely refers to.';
    }
    if (area === 'frontend') {
      if (/\.(css|scss|sass|less)$/.test(lower)) return 'Styles for the interface. Check whether the visual change belongs here or in a component file.';
      if (/\/(components?|ui)\//.test(lower)) return 'A reusable UI component. Find the closest existing pattern and change only what the issue describes.';
      if (/\/(pages?|views?|screens?|app)\//.test(lower) || /\.(jsx|tsx|vue|svelte)$/.test(lower)) return 'A screen or component that likely renders the UI mentioned in the issue.';
      return 'Frontend code related to the issue. Search inside for the visible text or element named in the title.';
    }
    if (area === 'backend') {
      if (/\/(routes?|controllers?|handlers?|endpoints?|api)\//.test(lower)) return 'Request handling: trace the endpoint from here to the logic that answers it.';
      if (/\/(models?|db|database|migrations?|schema)\//.test(lower)) return 'Data layer code. Check whether the issue needs a model or query change here.';
      if (/\/(services?|lib|core|server)\//.test(lower)) return 'Core server logic. Search for the function or endpoint mentioned in the issue.';
      return 'Server-side code likely involved in this issue. Follow the data from input to output.';
    }
    if (area === 'bug') {
      if (isTestPath(lower)) return 'An existing test file — add a regression test here that fails before your fix.';
      if (/\.(test|spec)\./.test(lower)) return 'A test file that shows how this part of the project is expected to behave.';
      return 'A likely home for the bug. Search for the exact error text, function name, or behaviour named in the issue.';
    }
    return 'A relevant place to start exploring. Search for the words in the issue title to confirm it is the right spot.';
  };

  const categoryTag = (file) => {
    const lower = file.toLowerCase();
    if (isTestPath(lower)) return 'Test';
    if (/readme|docs?\/|\.mdx?$/.test(lower)) return 'Docs';
    if (/^\.github\/|docker|makefile/.test(lower)) return 'Automation';
    if (/package\.json|pyproject|cargo\.toml|go\.mod|gemfile|composer\.json|pom\.xml/.test(lower)) return 'Manifest';
    if (/\.(css|scss|sass|less)$/.test(lower)) return 'Styles';
    if (/\/(components?|pages?|views?)\//.test(lower)) return 'Component';
    if (/\/(routes?|controllers?|handlers?|api|server)\//.test(lower)) return 'Server';
    return 'Code';
  };

  const categoryFromTag = (tag) => ({
    Test: 'test',
    Docs: 'docs',
    Automation: 'ci',
    Manifest: 'manifest',
    Styles: 'code',
    Component: 'code',
    Server: 'code',
    Code: 'code',
  }[tag] || 'code');

  const lookForText = (file, tag) => {
    const lower = file.toLowerCase();
    const base = lower.split('/').pop() || '';
    if (/^readme(\.|$)/.test(base)) return `The section closest to the issue title — that is usually where the change belongs.${searchTip}`;
    if (/contributing/.test(lower)) return 'Setup steps and the rules for commits and pull requests.';
    if (tag === 'Test' || isTestPath(lower)) return `The setup helpers and one small assertion you can copy as a template.${searchTip}`;
    if (tag === 'Manifest') return 'The scripts section (or equivalent) to confirm the install, test, lint, and build commands.';
    if (tag === 'Automation') return 'The job or step the issue mentions, and every command it runs.';
    if (tag === 'Styles') return `Existing colors, spacing, and class names so your change matches the rest of the UI.${searchTip}`;
    if (tag === 'Component') return `The text or element named in the issue, and the closest existing component that already does something similar.${searchTip}`;
    if (tag === 'Server') return `The route, function, or endpoint named in the issue — then follow it to the logic that answers it.${searchTip}`;
    if (/\.(md|mdx|rst)$/.test(lower)) return `A heading or sentence from the issue title.${searchTip}`;
    return `A function, class, or constant named in the issue.${searchTip}`;
  };

  // action:
  //   edit      → most likely place your change goes
  //   read      → read first for context, probably not edited
  //   reference → keep handy (commands, rules, CI checks)
  const add = (path, why, tag, action = 'read') => {
    if (!path || used.has(path) || chosen.length >= 5) return;
    used.add(path);
    const resolved = ['edit', 'read', 'reference'].includes(action) ? action : 'read';
    chosen.push({
      path,
      why,
      tag,
      category: categoryFromTag(tag),
      action: resolved,
      actionLabel: resolved === 'edit' ? 'Likely to edit' : resolved === 'read' ? 'Read first' : 'Reference',
      lookFor: lookForText(path, tag),
    });
  };

  const fromKeywords = (file) => (keywordPaths.has(file) ? 'edit' : 'read');

  if (area === 'docs') {
    const readme = files.find((f) => /^readme(\.|$)/i.test(f));
    const readmePath = readme || keyFiles.find((k) => k.category === 'docs')?.path;
    const readmeMentioned = /\breadme\b/i.test(taskText);
    const docKeywordMatches = keywordMatches.filter((f) => /\.(md|mdx|rst)$/i.test(f) && !/(^|\/)(readme|contributing|license|code_of_conduct|changelog)/i.test(f));

    // When the issue names the README, it is the first place to look — don't let
    // loose keyword matches on other pages push it down the list.
    if (readmeMentioned) add(readmePath, categoryWhy(readmePath || 'readme.md'), 'Docs', 'edit');

    // Pages whose filename matches the issue topic come next.
    docKeywordMatches.slice(0, readmeMentioned ? 2 : 3).forEach((f) => add(f, categoryWhy(f), categoryTag(f), 'edit'));

    const pageToImprove = keyFiles.find((k) => k.badge === 'A page to improve');
    if (docKeywordMatches.length === 0 && !readmeMentioned) {
      if (pageToImprove) add(pageToImprove.path, pageToImprove.reason, 'Docs', 'edit');
      // Only fill with generic pages when the topic did not match any specific page.
      const docs = candidates.filter((f) => /\.(md|mdx|rst)$/i.test(f) && /^(docs?|files|content|pages)\//i.test(f) && !/(^|\/)(readme|contributing|license|code_of_conduct|changelog)/i.test(f));
      docs.slice(0, 2).forEach((f) => add(f, categoryWhy(f), categoryTag(f), 'read'));
    }

    if (!readmeMentioned && /\b(contributing|setup|install|documentation|docs|guide)\b/i.test(taskText)) {
      add(readmePath, categoryWhy(readmePath || 'readme.md'), 'Docs', 'read');
    }
    if (chosen.length === 0) add(readmePath, categoryWhy(readmePath || 'readme.md'), 'Docs', 'edit');
  } else if (area === 'tests') {
    keywordMatches.filter((f) => CODE_EXT.test(f) && !isTestPath(f)).slice(0, 2).forEach((f) => add(f, 'Code under test: read it to understand the behaviour your test should check. It is usually not the file you edit.', categoryTag(f), 'read'));
    keywordMatches.filter(isTestPath).forEach((f) => add(f, categoryWhy(f), 'Test', 'edit'));
    const hasKeywordTest = keywordMatches.some(isTestPath);
    candidates.filter((f) => isTestPath(f) && CODE_EXT.test(f)).slice(0, 3).forEach((f) => {
      const needsEditTarget = !hasKeywordTest && !chosen.some((item) => item.action === 'edit');
      add(f, categoryWhy(f), 'Test', needsEditTarget ? 'edit' : 'read');
    });
  } else {
    keywordMatches.filter((f) => CODE_EXT.test(f) || DOC_EXT.test(f)).slice(0, 2).forEach((f) => add(f, categoryWhy(f), categoryTag(f), 'edit'));
    candidates.filter((f) => CODE_EXT.test(f) && !isTestPath(f)).forEach((f) => {
      const lower = f.toLowerCase();
      const fits = (area === 'frontend' && /\.(jsx|tsx|vue|svelte|css|scss|html)$/.test(lower))
        || (area === 'backend' && /\/(api|server|routes?|controllers?|handlers?|services?|models?|db)\//.test(lower))
        || (area === 'ci' && /^\.github\/workflows\//.test(lower))
        || (area === 'bug');
      if (fits) add(f, categoryWhy(f), categoryTag(f), fromKeywords(f));
    });
  }

  if (area === 'bug') {
    const testFile = candidates.find((f) => isTestPath(f) && CODE_EXT.test(f));
    if (testFile) add(testFile, categoryWhy(testFile), 'Test', 'edit');
  }

  // Fill remaining slots with the most useful key files for this kind of task
  // (a docs task doesn't need the CI workflow; a test task doesn't need the entry point).
  const FILL_CATEGORIES = {
    docs: new Set(['docs', 'community', 'manifest']),
    tests: new Set(['test', 'manifest', 'docs', 'community', 'config']),
  };
  const fillAllowed = FILL_CATEGORIES[area] || null;
  for (const file of keyFiles) {
    if (chosen.length >= 4) break;
    if (fillAllowed && !fillAllowed.has(file.category)) continue;
    const tag = categoryTag(file.path);
    add(file.path, file.reason, tag, tag === 'Manifest' ? 'reference' : 'read');
  }
  const manifest = keyFiles.find((f) => f.category === 'manifest');
  if (manifest && chosen.length < 5) add(manifest.path, 'Confirm the test and lint commands here before you start; avoid changing dependencies unless the issue requires it.', 'Manifest', 'reference');
  add(files.find((f) => /^readme(\.|$)/i.test(f)), 'The README explains how to run things — use it whenever a command in the guide does not match this repo.', 'Docs', 'reference');

  // Every code map should say where to start. If the heuristics only found
  // context files, treat the top-ranked one as the likely edit target.
  if (chosen.length > 0 && !chosen.some((item) => item.action === 'edit')) {
    chosen[0].action = 'edit';
    chosen[0].actionLabel = 'Likely to edit';
  }

  return chosen.slice(0, 5);
}

function produceHints(area, files, setup, task) {
  const first = files[0]?.path || 'README.md';
  const second = files[1]?.path || first;
  const testCmd = setup.test?.command;
  const testPhrase = testCmd ? `\`${testCmd}\`` : 'the project’s test command (or check CONTRIBUTING for one)';

  if (area === 'docs') {
    return [
      { label: 'Nudge', text: `Open \`${first}\` and find the section closest to “${truncate(task.title, 70)}”. Read it once without editing — also glance at \`${second}\` to see the tone and format the project already uses.` },
      { label: 'Direction', text: 'Make the smallest change that fully answers the issue. Match the nearest existing heading, link style, and sentence length. Resist rewriting paragraphs that are not part of the problem.' },
      { label: 'Almost there', text: `Preview the rendered Markdown before committing. Do all new links point somewhere real? If the issue is vague, leave a comment on it asking which section they mean before going bigger.` },
    ];
  }
  if (area === 'tests') {
    return [
      { label: 'Nudge', text: `Open \`${files.find((f) => f.tag === 'Test')?.path || first}\`. Find one existing test that uses a similar setup, and notice its arrange → act → assert pattern.` },
      { label: 'Direction', text: `Write one small test for the missing behaviour first. Run ${testPhrase} and make sure it fails for the right reason — not because of a typo or missing import.` },
      { label: 'Almost there', text: 'Now make it pass with the smallest production change. If the test is hard to set up, the behaviour may be doing too much; ask Patch to help you slice it, and keep the diff focused.' },
    ];
  }
  if (area === 'bug') {
    return [
      { label: 'Nudge', text: `Reproduce the bug before changing code. Open \`${first}\` and search for the exact wording, function, or behaviour in the issue. Follow the path without editing anything yet.` },
      { label: 'Direction', text: 'Add a temporary log or breakpoint just before the unexpected result. Write down what you expected and what actually happened — the gap between them is where the bug lives.' },
      { label: 'Almost there', text: `Make the smallest fix, then add a regression test that would fail without it. Run ${testPhrase}. If the fix touches many files, pause and ask whether you found the root cause or just a symptom.` },
    ];
  }
  if (area === 'frontend') {
    return [
      { label: 'Nudge', text: `Open \`${first}\` and find the closest existing component or page. Notice where its text, styles, and data come from before touching anything.` },
      { label: 'Direction', text: 'Reuse existing components and style conventions before inventing new ones. Change one thing, save, and look at it in the browser — then adjust.' },
      { label: 'Almost there', text: 'Check a narrow screen width and keyboard focus. If the change is visible, capture before/after screenshots for your pull request.' },
    ];
  }
  if (area === 'backend') {
    return [
      { label: 'Nudge', text: `Trace the flow before editing: start at the route or entry point near \`${first}\` and follow it to the function that actually handles the request.` },
      { label: 'Direction', text: 'Follow the project’s existing validation and error-handling conventions. Cover the happy path plus one failure path, and avoid changing the API shape unless the issue asks for it.' },
      { label: 'Almost there', text: `Exercise the endpoint or function directly, then run ${testPhrase}. Write down the edge cases you checked so the reviewer can follow your reasoning.` },
    ];
  }
  if (area === 'ci') {
    return [
      { label: 'Nudge', text: `Open \`${first}\` and find the job or step related to the issue. Read the comments and surrounding config to see what it is meant to guarantee.` },
      { label: 'Direction', text: 'Change only the step the issue names. Check that names, versions, and paths match the rest of the file and the project manifest.' },
      { label: 'Almost there', text: 'If you can, reproduce the failing step locally. Otherwise explain in the PR exactly what you expect CI to do differently and watch the checks on your PR.' },
    ];
  }
  return [
    { label: 'Nudge', text: `Read the issue twice and underline the exact outcome being asked for. Open \`${first}\` and search for the words in the title to find the relevant area.` },
    { label: 'Direction', text: 'Look for the nearest existing example of a similar change and follow its pattern. Keep the change small enough to describe in one sentence.' },
    { label: 'Almost there', text: `Before opening the PR, run ${testPhrase} or explain why you could not. If anything in the issue is unclear, ask the maintainer one specific question.` },
  ];
}

function buildTaskGuidance(taskInput, context) {
  const { area, title, body, labels, issueNumber } = taskInput;
  const { files, setup, stack, repo } = context;
  const keywordWeights = new Map();
  for (const [word, count] of extractKeywordEntries(title).slice(0, 14)) keywordWeights.set(word, (keywordWeights.get(word) || 0) + count * 8);
  for (const [word, count] of extractKeywordEntries((body || '').slice(0, 500)).slice(0, 16)) keywordWeights.set(word, (keywordWeights.get(word) || 0) + count);
  const relevantFiles = matchFilesForArea(area, keywordWeights, { files }, {
    ...context,
    taskText: `${title} ${body || ''}`,
    isStarter: taskInput.source === 'starter',
  });
  const testCmd = setup.test?.command || 'the test command in the guide';
  const stackNames = stack.map((s) => s.name);
  const concepts = conceptsForTask(area, stackNames);

  const bodySummary = body ? truncate(stripMarkdownInline(body), 280) : '';
  const meaningByArea = {
    docs: `In plain English: the project’s documentation needs a small improvement — “${truncate(title, 90)}”. You are not being asked to rewrite the docs, just to make one specific thing clearer, more correct, or easier to find.`,
    tests: `In plain English: this part of the project needs a test that proves the behaviour works — “${truncate(title, 90)}”. Your job is to describe the expected behaviour as an automated check, not to change how the feature works.`,
    bug: `In plain English: something behaves differently from what the project promises — “${truncate(title, 90)}”. Your job is to find the cause, fix it narrowly, and leave behind a test that stops it from coming back.`,
    frontend: `In plain English: the user interface needs a change — “${truncate(title, 90)}”. Your job is to make that change using the components and styles the project already has, without redesigning anything else.`,
    backend: `In plain English: the server-side behaviour needs a change — “${truncate(title, 90)}”. Your job is to follow the request from its entry point to the logic that handles it, then make a focused change that respects the existing API.`,
    ci: `In plain English: the project’s automation or build setup needs an adjustment — “${truncate(title, 90)}”. Your job is to change the relevant config step and confirm what it should do differently.`,
    general: `In plain English: the project needs a focused improvement — “${truncate(title, 90)}”. Your job is to find where it belongs, make the smallest change that satisfies the issue, and show that nothing else broke.`,
  };
  const deliverableByArea = {
    docs: 'a small, focused documentation change that makes the project easier to understand for the next person',
    tests: 'a new or updated test that proves the behaviour described in the issue',
    bug: 'a narrow fix for the reported behaviour, plus a regression test when practical',
    frontend: 'a focused UI change that matches the existing design and works on small screens and with a keyboard',
    backend: 'a focused server-side change that follows existing validation and error-handling conventions',
    ci: 'a small, targeted automation or configuration change',
    general: 'a small, well-scoped change that directly addresses what the issue asks for',
  };

  const expectedByArea = {
    docs: [
      'The wording, link, or missing explanation named in the issue is fixed.',
      'The Markdown renders cleanly and every new or changed link works.',
      'No unrelated code, formatting, or pages were changed.',
      'The pull request explains what was confusing and how your change helps.',
    ],
    tests: [
      'A new test fails without the change it is testing and passes with it.',
      'The test checks one clear behaviour with a readable name.',
      'The full test suite still passes.',
      `No production behaviour changes unless the issue asks for it.`,
    ],
    bug: [
      'The steps in the issue no longer produce the unwanted behaviour.',
      'A regression test covers the bug (or the PR explains why one is not practical).',
      'Existing tests still pass.',
      'The diff fixes the cause and does not bundle unrelated refactors.',
    ],
    frontend: [
      'The interface behaves and looks the way the issue describes.',
      'Existing components and styles are reused where possible.',
      'The change works on a narrow screen and can be reached with a keyboard.',
      'Before/after screenshots are attached when the change is visual.',
    ],
    backend: [
      'The endpoint or function now does what the issue asks, including one edge case.',
      'Errors are handled the way the rest of the project handles them.',
      'The API contract stays backwards-compatible unless the issue says otherwise.',
      'Relevant tests pass and any new behaviour has coverage.',
    ],
    ci: [
      'The target workflow/config step is updated as the issue describes.',
      'The change is limited to the steps the issue names.',
      'You explain how you verified it (locally or by watching CI on the PR).',
      'No unrelated workflow files or dependency bumps are included.',
    ],
    general: [
      'The specific outcome described in the issue is now true.',
      'The change follows an existing pattern in the codebase.',
      'Relevant tests pass, or the PR explains what you could not run.',
      'The diff is small enough to review comfortably.',
    ],
  };

  const pitfallsByArea = {
    docs: ['Rewriting a whole page when one sentence would do', 'Adding new tools or dependencies to fix a typo', 'Leaving broken relative links or heading levels'],
    tests: ['Testing several behaviours in one test', 'Changing production code just to make a bad test pass', 'Only checking the happy path'],
    bug: ['Patching the symptom instead of the cause', 'Bundling a refactor with the fix', 'Skipping a regression test'],
    frontend: ['Redesigning parts of the UI nobody asked about', 'Hard-coding text or colours that already exist as tokens', 'Skipping mobile and keyboard checks'],
    backend: ['Changing an API response shape other clients rely on', 'Skipping error handling or logging secrets', 'Leaving debug logs in the final diff'],
    ci: ['Changing more workflow steps than the issue names', 'Hard-coding versions that conflict with the manifest', 'Assuming CI passed without checking the run'],
    general: ['Making the diff bigger than the issue', 'Following a different pattern than the surrounding code', 'Forgetting to run the checks before pushing'],
  };

  const testPlanByArea = {
    docs: ['Preview the rendered Markdown (GitHub or your editor) and click any new links.', 'Read your change as if you were a brand-new user — is it clearer?'],
    tests: ['Confirm the new test fails when you temporarily undo the fix or remove the behaviour, then pass with it.', 'Run the full test command, not just the single test file.'],
    bug: ['Repeat the exact reproduction steps from the issue and confirm the result is now correct.', 'Try one nearby edge case the issue did not mention.', 'Run the full test suite to catch regressions.'],
    frontend: ['Check the changed screen at desktop and mobile widths.', 'Tab through the changed element with the keyboard and confirm focus is visible.', 'Run the existing tests and build if the project has them.'],
    backend: ['Call the endpoint or function directly with a valid and an invalid input.', 'Check logs for errors or leaked sensitive data.', 'Run the test suite.'],
    ci: ['Run the changed command locally if possible.', 'If not, describe the expected CI result and check the PR’s checks once pushed.'],
    general: ['Repeat the scenario from the issue and confirm the new outcome.', 'Run the project’s checks and skim `git diff` for accidental edits.'],
  };

  const questionByArea = {
    docs: 'Is there a particular page or section you would like this to live in, or a preferred tone I should match?',
    tests: 'Is there an existing test file or fixture you would prefer I extend for this?',
    bug: 'Could you share the exact steps or environment where you see this happen? I want to make sure I reproduce the same thing.',
    frontend: 'Do you have a reference design or an existing component I should match for this change?',
    backend: 'Is there an existing endpoint or helper you would prefer I reuse for this?',
    ci: 'Is there a specific workflow run or error log that shows the current problem?',
    general: 'I want to make sure I scope this correctly — is the outcome I described what you have in mind?',
  };

  const testPlan = [];
  if (setup.test?.command) testPlan.push(`Run \`${setup.test.command}\` and make sure the existing checks still pass.`);
  testPlan.push(...testPlanByArea[area]);
  if (setup.lint?.command) testPlan.push(`Run \`${setup.lint.command}\` to catch style issues before pushing.`);
  testPlan.push('Run `git diff` and read every changed line before committing.');

  return {
    area,
    areaLabel: AREA_LABELS[area],
    meaning: meaningByArea[area],
    whatTheIssueSays: bodySummary ? `The issue describes it like this: “${bodySummary}”` : 'The issue has very little description, which is common for small tasks. The title is your main brief — and asking one specific clarifying question on the issue is a good move.',
    deliverable: deliverableByArea[area],
    whyGoodFirst: taskInput.source === 'starter'
      ? 'This is a starter idea FirstPatch suggests when there are no newcomer-labeled issues open. It is small, useful, and easy to propose to maintainers.'
      : labels.some((l) => /good first issue|beginner|easy/i.test(l.name))
        ? 'Maintainers labeled this as newcomer-friendly, so they expect a focused first contribution and will usually guide you through review.'
        : labels.some((l) => /help wanted/i.test(l.name))
          ? 'Maintainers marked it “help wanted” — they want a contributor to pick it up, and the scope is usually smaller than a full feature.'
          : 'There is no newcomer label on this one, so read the thread carefully and ask before investing a lot of time. Start with a small, focused change.',
    relevantFiles,
    expectedResults: expectedByArea[area],
    hints: produceHints(area, relevantFiles, setup, taskInput),
    concepts,
    pitfalls: pitfallsByArea[area],
    testPlan,
    questionForMaintainer: taskInput.source === 'starter'
      ? 'Hi! I’m new to this project and would like to make a small first contribution. Would a change like this be welcome? I’d be happy to open an issue first if you prefer.'
      : questionByArea[area],
  };
}

function conventionalPrefix(task) {
  if (task.area === 'docs') return 'docs';
  if (task.area === 'tests') return 'test';
  if (task.area === 'ci') return 'chore';
  if (/^\s*(add|implement|support|create|introduce)\b/i.test(task.title)) return 'feat';
  return 'fix';
}

export function branchNameFor(task) {
  const prefix = task.area === 'docs' ? 'docs'
    : task.area === 'tests' ? 'test'
      : task.area === 'ci' ? 'chore'
        : 'fix';
  const suffix = task.issueNumber ? `issue-${task.issueNumber}` : task.id.replace(/^starter-/, 'starter-');
  return `${prefix}/${suffix}`;
}

export function makeCommitMessage(task) {
  const prefix = conventionalPrefix(task);
  const clean = task.title.replace(/^please\s+/i, '').replace(/[.!?]+$/, '').trim();
  const maxTitle = 72 - prefix.length - 2;
  let body = clean.length > maxTitle ? `${clean.slice(0, maxTitle - 1).trim()}…` : clean;
  if (prefix !== 'feat') body = body.charAt(0).toLowerCase() + body.slice(1);
  return `${prefix}: ${body}`;
}

export function makePrTitle(task) {
  const prefix = conventionalPrefix(task);
  const clean = task.title.replace(/^please\s+/i, '').replace(/[.!?]+$/, '').trim();
  if (task.source === 'issue') {
    const maxTitle = 72 - prefix.length - 2;
    const lowered = clean.charAt(0).toLowerCase() + clean.slice(1);
    const body = lowered.length > maxTitle ? `${lowered.slice(0, maxTitle - 1).trim()}…` : lowered;
    return `${prefix}: ${body}`;
  }
  return clean.length > 72 ? `${clean.slice(0, 71).trim()}…` : clean;
}

function buildClaimComment(task, repo) {
  if (task.source === 'starter') {
    return `Hi! I'd like to make a small first contribution: “${task.title}”. ${task.guidance.questionForMaintainer}`;
  }
  return `Hi! I'd like to work on this issue. ${task.guidance.questionForMaintainer} I'll open a draft pull request early so you can steer me if I'm heading the wrong way. Thanks!`;
}

function taskLabels(issue) {
  return (issue.labels || [])
    .filter((label) => label && label.name)
    .map((label) => ({ name: label.name, color: (label.color || '6b7280').replace(/^#/, ''), description: label.description || '' }));
}

function niceTimeEstimate(area, difficulty) {
  return difficulty === 'Easy' ? AREA_TIME[area] : AREA_TIME[area].replace(/(\d+)–(\d+)/, (_, a, b) => `${Number(a) + 15}–${Number(b) + 30}`);
}

function issueToTask(issue, context) {
  const title = String(issue.title || '').trim();
  const labels = taskLabels(issue);
  const body = cleanIssueBody(issue.body, 1400);
  const area = detectArea(labels, title, body);
  const labelText = labels.map((l) => l.name.toLowerCase()).join(' | ');
  const hasGfi = /good first issue|good-first-issue|beginner|first timer|first-timers|starter|easy/.test(labelText);
  const hasDocsLabel = /documentation|docs|readme|typo/.test(labelText);
  const hasHelp = /help wanted|up-for-grabs|contributions welcome/.test(labelText);
  const assigned = Boolean(issue.assignees?.length);
  const comments = issue.comments || 0;

  let score = 0;
  if (hasGfi) score += 50;
  if (hasDocsLabel) score += 22;
  if (hasHelp) score += 10;
  if (area === 'docs') score += 14;
  if (area === 'tests') score += 6;
  if (body.length > 100) score += 10;
  else if (body.length > 30) score += 5;
  if (body.length > 600) score -= 4;
  if (comments === 0) score += 6;
  else if (comments <= 2) score += 3;
  if (assigned) score -= 22;
  if (/\b(typo|readme|docs?|documentation|link|broken link|spelling|example)\b/.test(title.toLowerCase())) score += 8;
  if (/\b(rewrite|redesign|migrate|breaking|architecture|refactor all|entire|overhaul)\b/.test(title.toLowerCase())) score -= 18;
  if (!hasGfi && !labels.length) score -= 4;

  const difficulty = (hasGfi || area === 'docs') && !/\b(rewrite|redesign|migrate|breaking|overhaul)\b/i.test(title) ? 'Easy' : 'Medium';
  const taskBase = { title, body, labels, area, issueNumber: issue.number ?? null, source: 'issue' };

  const task = {
    id: `issue-${issue.number}`,
    source: 'issue',
    issueNumber: issue.number,
    title,
    url: issue.html_url,
    labels,
    author: issue.user?.login || '',
    authorAvatar: issue.user?.avatar_url || '',
    comments,
    createdAt: issue.created_at || '',
    updatedAt: issue.updated_at || '',
    area,
    areaLabel: AREA_LABELS[area],
    difficulty,
    timeEstimate: niceTimeEstimate(area, difficulty),
    score,
    assigned,
    excerpt: truncate(body || 'No description was provided — read the title and ask a clarifying question before starting.', 340),
    fullBody: body,
    guidance: buildTaskGuidance(taskBase, context),
  };
  task.claimComment = buildClaimComment(task, context.repo);
  task.whyPicked = buildWhyPicked(task, context);
  return task;
}

function buildWhyPicked(task, context) {
  const reasons = [];
  const labelText = task.labels.map((l) => l.name.toLowerCase()).join(' ');
  if (/good first issue|beginner|first timer|good-first-issue/.test(labelText)) reasons.push('labeled “good first issue” by the maintainers');
  if (task.area === 'docs') reasons.push('documentation-focused, so you can learn the workflow without untangling deep code');
  if (task.area === 'tests') reasons.push('a test-focused task with a clear definition of done');
  if (task.assigned) reasons.push('note: someone is already assigned, so ask before starting');
  else if (task.comments === 0) reasons.push('no one has commented yet, so it may still be unclaimed');
  if (/help wanted/.test(labelText) && !/good first issue/.test(labelText)) reasons.push('marked “help wanted”');
  if (task.guidance.whatTheIssueSays && task.fullBody?.length > 140) reasons.push('the description includes enough detail to know what done looks like');
  if (!reasons.length) reasons.push('it is one of the most newcomer-friendly open issues in this repo right now');
  const sentence = reasons.join('; ');
  return `FirstPatch ranked this highest because it is ${sentence}.`;
}

function buildStarterTasks(context) {
  const starterDefs = [
    {
      id: 'starter-readme',
      title: 'Make the README easier for a brand-new contributor',
      area: 'docs',
      excerpt: 'Find one confusing or missing step in the README — setup, a term that is never explained, or a broken link — and make it clearer for the next person.',
      body: 'Find one confusing or missing step in the README — setup, a term that is never explained, or a broken link — and make it clearer for the next person.',
    },
    {
      id: 'starter-example',
      title: 'Add a small runnable example or walkthrough to the docs',
      area: 'docs',
      excerpt: 'Pick one feature that is hard to understand from the docs alone and add a short, concrete example showing how to use it.',
      body: 'Pick one feature that is hard to understand from the docs alone and add a short, concrete example showing how to use it.',
    },
    {
      id: 'starter-test',
      title: 'Add a test for a small, untested behaviour',
      area: 'tests',
      excerpt: 'Find a small function or edge case that has no test yet, then add one focused test that shows the expected behaviour.',
      body: 'Find a small function or edge case that has no test yet, then add one focused test that shows the expected behaviour.',
    },
  ];

  return starterDefs.map((def, index) => {
    const labels = [{ name: 'starter idea', color: 'e07a3f' }];
    const taskBase = { title: def.title, body: def.body, labels, area: def.area, issueNumber: null, source: 'starter' };
    const guidance = buildTaskGuidance(taskBase, context);
    guidance.whyGoodFirst = 'This is a starter idea from FirstPatch, suggested because no newcomer-labeled issues are open right now. Propose it to the maintainers first — small docs and test contributions are usually welcome.';
    const task = {
      id: def.id,
      source: 'starter',
      issueNumber: null,
      title: def.title,
      url: `${context.repo.url}/issues/new?title=${encodeURIComponent(def.title)}&body=${encodeURIComponent(`Hi! I'm new to this project and would like to make a small first contribution.\n\n${def.body}\n\nWould this be welcome?`)}`,
      labels,
      author: '',
      authorAvatar: '',
      comments: 0,
      createdAt: '',
      updatedAt: '',
      area: def.area,
      areaLabel: AREA_LABELS[def.area],
      difficulty: 'Easy',
      timeEstimate: def.area === 'docs' ? '20–40 min' : '45–75 min',
      score: 1 - index * 0.1,
      assigned: false,
      excerpt: def.excerpt,
      fullBody: def.body,
      guidance,
    };
    task.claimComment = buildClaimComment(task, context.repo);
    task.whyPicked = 'Starter idea: no newcomer-labeled issues are open right now, so this is a useful contribution you can propose to the maintainers.';
    return task;
  });
}

/* ------------------------------------------------------------------ */
/* Public analysis                                                     */
/* ------------------------------------------------------------------ */

function stripMarkdownForExcerpt(text, max = 520) {
  return truncate(stripMarkdownInline(String(text || '').replace(/```[\s\S]*?```/g, ' ')), max);
}

export function analyzeRepository(bundle) {
  const repo = bundle.repo;
  const files = bundle.files || [];
  const contextFileSet = getFileSet(files);
  const raw = bundle.raw || {};
  const pkg = safeJson(raw.packageJson);
  const counts = countByExtension(files);

  const stackInfo = detectStack(bundle, pkg, contextFileSet);
  const projectType = detectProjectType(bundle, pkg, stackInfo, counts, contextFileSet);
  const smartContext = { ...contextFileSet, repo };
  const setup = deriveSetup(bundle, pkg, stackInfo, projectType, smartContext);

  const architecture = buildArchitecture(files);
  const keyFiles = pickKeyFiles(bundle, pkg, projectType, smartContext);

  const readmeParagraph = extractReadmeParagraph(bundle.readme);
  const featureBullets = extractFeatureBullets(bundle.readme);
  const stackNames = stackInfo.stack.map((s) => s.name);
  const primaryStack = stackInfo.stack.filter((s) => s.kind === 'language' || s.kind === 'framework').slice(0, 3).map((s) => s.name);

  const displayName = /^(content|docs?|website|site|repo|project|code|app|main)$/i.test(repo.name) ? repo.fullName : repo.name;
  const whatItIs = `${displayName} is ${article(projectType.label)} ${projectType.label}${primaryStack.length ? ` built with ${listFormat(primaryStack)}` : ''}.`;
  const description = repo.description ? (/[.!?]$/.test(repo.description) ? repo.description : `${repo.description}.`) : '';
  const oneLiner = readmeParagraph || description || `${whatItIs} It is a collaborative project made of many small files that fit together.`;

  const dirHighlights = architecture.directories.slice(0, 3).map((d) => `\`${d.path}/\` (${d.role.toLowerCase()})`);
  const howItsOrganised = architecture.directories.length
    ? `Think of it as ${projectType.analogy}. The most important folders are ${listFormat(dirHighlights)}. You rarely need to understand every folder to make a first contribution — your task guide points you to the few files that matter.`
    : `Think of it as ${projectType.analogy}. Most of the project lives in the root folder, so start with the README and the manifest.`;

  const contributingText = raw.contributing || '';
  const contributingPath = contextFileSet.find('contributing.md', '.github/contributing.md', 'docs/contributing.md', 'contributing.rst', 'contributing', 'docs/contributing.rst');
  const prTemplatePath = contextFileSet.find('.github/pull_request_template.md', 'pull_request_template.md', 'docs/pull_request_template.md');
  const requiresDco = /developer certificate of origin|\bdco\b|signed-off-by|sign[- ]off/i.test(contributingText);

  const hasLabels = (bundle.issues || []).some((issue) => (issue.labels || []).some((l) => /good first issue|help wanted|beginner|easy/i.test(l.name || '')));
  const bundleForContext = { ...bundle, files };
  const baseContext = {
    repo,
    files,
    keyFiles,
    setup,
    stack: stackInfo.stack,
  };

  const issueTasks = (bundle.issues || [])
    .filter((issue) => issue && !issue.pull_request && issue.title)
    .map((issue) => issueToTask(issue, baseContext))
    .sort((a, b) => b.score - a.score);

  const issueTasksCapped = issueTasks.slice(0, 6);
  let tasks;
  if (issueTasksCapped.length === 0) {
    tasks = buildStarterTasks(baseContext);
  } else if (!hasLabels) {
    tasks = [...issueTasksCapped.slice(0, 4), ...buildStarterTasks(baseContext).slice(0, 2)];
  } else {
    tasks = [...issueTasksCapped, ...buildStarterTasks(baseContext).slice(0, 1)];
  }
  tasks = tasks.map((task, index) => ({
    ...task,
    recommended: index === 0,
    branchName: branchNameFor(task),
    commitMessage: makeCommitMessage(task),
    prTitle: makePrTitle(task),
    claimComment: buildClaimComment(task, repo),
  }));

  const fitReasons = [];
  let fitScore = 0;
  if (issueTasksCapped.some((t) => /good first issue|good-first-issue|beginner/.test(t.labels.map((l) => l.name.toLowerCase()).join(' ')))) {
    fitScore += 35;
    fitReasons.push('Maintainers label some open issues as newcomer-friendly.');
  } else if (hasLabels) {
    fitScore += 22;
    fitReasons.push('There are open issues marked “help wanted”.');
  } else {
    fitReasons.push('No issues are labeled for newcomers right now, so FirstPatch added starter ideas you can propose.');
  }
  if (contributingPath) {
    fitScore += 16;
    fitReasons.push('A CONTRIBUTING guide explains the project’s rules.');
  }
  if (bundle.readme) {
    fitScore += 12;
    fitReasons.push('The README gives a clear starting point.');
  }
  if (setup.test?.command) {
    fitScore += 12;
    fitReasons.push('The test command is easy to find, so you’ll know if your change works.');
  }
  if (repo.stars >= 50) fitScore += 4;
  if (repo.sizeKb > 150000) {
    fitScore -= 10;
    fitReasons.push('It is a large repository — expect slower installs and more folders to navigate.');
  } else if (repo.sizeKb > 0 && repo.sizeKb < 15000) {
    fitScore += 5;
  }
  if (repo.archived) {
    fitScore -= 55;
    fitReasons.unshift('This repository is archived, so maintainers are probably not accepting new pull requests.');
  }
  if (projectType.key === 'docs') {
    fitScore += 8;
    fitReasons.push('It is docs-first, which makes the contribution workflow easy to practise.');
  }
  fitScore = clamp(Math.round(fitScore), 5, 98);

  const beginnerFit = {
    score: fitScore,
    label: repo.archived ? 'Archived — read-only' : fitScore >= 72 ? 'Great for beginners' : fitScore >= 48 ? 'Good with a little guidance' : 'A stretch, but doable',
    reasons: fitReasons.slice(0, 5),
  };

  const git = {
    forkUrl: `${repo.url}/fork`,
    upstreamUrl: `${repo.url}.git`,
    cloneUrlTemplate: `https://github.com/<your-username>/${repo.name}.git`,
    suggestedBranch: tasks[0]?.branchName || 'firstpatch/first-contribution',
  };

  return {
    version: 1,
    fetchedAt: bundle.fetchedAt || new Date().toISOString(),
    repo,
    projectType,
    stack: stackInfo.stack,
    summary: {
      whatItIs,
      oneLiner,
      description,
      howItsOrganised,
      features: featureBullets,
      readmeExcerpt: stripMarkdownForExcerpt(bundle.readme, 480),
    },
    beginnerFit,
    stats: {
      files: counts.total,
      codeFiles: counts.code,
      docFiles: counts.docs,
      testFiles: counts.tests,
      languages: Object.keys(bundle.languages || {}).length,
    },
    architecture,
    keyFiles,
    setup,
    git,
    community: {
      hasContributing: Boolean(contributingPath),
      contributingPath: contributingPath || '',
      contributingExcerpt: contributingPath ? stripMarkdownForExcerpt(contributingText, 560) : '',
      requiresDco,
      hasCodeOfConduct: Boolean(contextFileSet.find('code_of_conduct.md', '.github/code_of_conduct.md')),
      hasPrTemplate: Boolean(prTemplatePath),
      prTemplatePath: prTemplatePath || '',
      prTemplate: raw.prTemplate ? raw.prTemplate.slice(0, 3000) : '',
      hasWorkflows: files.some((f) => /^\.github\/workflows\/.+\.ya?ml$/i.test(f)),
    },
    issuesMeta: {
      scope: bundle.issuesScope || 'newcomer labels',
      found: bundle.issues?.length || 0,
      newcomerLabeled: hasLabels,
    },
    tasks,
    glossary: Object.entries(GLOSSARY).map(([key, entry]) => ({ key, ...entry })),
    totalTaskCandidates: issueTasks.length,
  };
}
