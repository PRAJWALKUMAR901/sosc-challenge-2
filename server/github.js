const API = 'https://api.github.com';
const RAW = 'https://raw.githubusercontent.com';
const UA = 'FirstPatch/1.0 (+https://github.com/firstpatch)';

export class AppError extends Error {
  constructor(message, { code = 'ERROR', status = 500, hint = '' } = {}) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
    this.hint = hint;
  }
}

/**
 * Accepts full GitHub URLs, SSH remotes, and owner/repo shorthand.
 * Returns { owner, repo, fullName, url } or throws an AppError.
 */
export function parseRepoUrl(input) {
  if (typeof input !== 'string' || !input.trim()) {
    throw new AppError('Paste a GitHub repository link to get started.', {
      code: 'INVALID_URL',
      status: 400,
      hint: 'It should look like https://github.com/owner/repo',
    });
  }

  let value = input.trim().replace(/^<|>$/g, '');
  let owner;
  let repo;

  const ssh = value.match(/^git@github\.com:([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/i);
  const shorthand = value.match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/);

  if (ssh) {
    [, owner, repo] = ssh;
  } else {
    let urlValue = value;
    if (!/^https?:\/\//i.test(urlValue)) {
      if (shorthand) {
        [, owner, repo] = shorthand;
      } else if (/^(?:www\.)?github\.com\//i.test(urlValue)) {
        urlValue = `https://${urlValue}`;
      }
    }

    if (!owner && urlValue !== value || !owner && /^https?:\/\//i.test(urlValue)) {
      let parsed;
      try {
        parsed = new URL(urlValue);
      } catch {
        parsed = null;
      }
      if (!parsed) {
        throw new AppError('That does not look like a valid link.', {
          code: 'INVALID_URL',
          status: 400,
          hint: 'Try a link like https://github.com/owner/repo',
        });
      }
      const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
      if (host !== 'github.com') {
        throw new AppError('FirstPatch only works with public GitHub repositories right now.', {
          code: 'UNSUPPORTED_HOST',
          status: 400,
          hint: 'Paste a link from github.com, such as https://github.com/owner/repo',
        });
      }
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (parts.length < 2) {
        throw new AppError('That link is missing a repository name.', {
          code: 'INVALID_URL',
          status: 400,
          hint: 'A full link looks like https://github.com/owner/repo',
        });
      }
      [owner, repo] = parts;
    }
  }

  if (!owner || !repo) {
    throw new AppError('That link is missing an owner or repository name.', {
      code: 'INVALID_URL',
      status: 400,
      hint: 'A full link looks like https://github.com/owner/repo',
    });
  }

  repo = repo.replace(/\.git$/i, '');
  if (!/^[A-Za-z0-9_.-]+$/.test(owner) || !/^[A-Za-z0-9_.-]+$/.test(repo) || repo === '.' || repo === '..') {
    throw new AppError('That owner or repository name contains characters GitHub does not allow.', {
      code: 'INVALID_URL',
      status: 400,
      hint: 'Double-check the link and try again.',
    });
  }

  return {
    owner,
    repo,
    fullName: `${owner}/${repo}`,
    url: `https://github.com/${owner}/${repo}`,
  };
}

function githubHeaders(raw = false) {
  const headers = {
    Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
    'User-Agent': UA,
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  return headers;
}

async function gh(path, { raw = false, allow404 = false, signal } = {}) {
  const response = await fetch(`${API}${path}`, {
    headers: githubHeaders(raw),
    signal: signal || AbortSignal.timeout(15000),
  });

  if (allow404 && (response.status === 404 || response.status === 410)) {
    return null;
  }

  if (!response.ok) {
    throw await toGitHubError(response);
  }

  return raw ? response.text() : response.json();
}

async function toGitHubError(response) {
  const remaining = response.headers.get('x-ratelimit-remaining');
  const reset = response.headers.get('x-ratelimit-reset');
  let resetText = '';
  if (reset) {
    const minutes = Math.max(1, Math.ceil((Number(reset) * 1000 - Date.now()) / 60000));
    resetText = ` It resets in about ${minutes} minute${minutes === 1 ? '' : 's'}.`;
  }

  if ((response.status === 403 || response.status === 429) && remaining === '0') {
    return new AppError(
      'GitHub’s public API limit for this hour has been reached.',
      {
        code: 'RATE_LIMITED',
        status: 429,
        hint: `Add a GITHUB_TOKEN to .env to raise the limit from 60 to 5,000 requests/hour.${resetText} You can also explore the demo repo while you wait.`,
      },
    );
  }

  if (response.status === 404) {
    return new AppError('We could not find that public repository.', {
      code: 'NOT_FOUND',
      status: 404,
      hint: 'Check the spelling and make sure the repository is public. Private repos are not supported yet.',
    });
  }

  if (response.status === 451) {
    return new AppError('GitHub has made that repository unavailable for legal reasons.', {
      code: 'UNAVAILABLE',
      status: 451,
      hint: 'Try a different public repository.',
    });
  }

  if (response.status === 409) {
    return new AppError('That repository appears to be empty.', {
      code: 'EMPTY_REPO',
      status: 409,
      hint: 'Pick a repository that already has at least one commit.',
    });
  }

  let detail = `GitHub responded with status ${response.status}.`;
  try {
    const body = await response.json();
    if (body?.message) detail = body.message;
  } catch {
    // Ignore non-JSON error bodies.
  }
  return new AppError('GitHub could not complete that request.', {
    code: 'GITHUB_ERROR',
    status: 502,
    hint: `${detail} Please try again in a moment.`,
  });
}

async function fetchRawFile(fullName, branch, path) {
  const encodedPath = path.split('/').map(encodeURIComponent).join('/');
  const encodedBranch = branch.split('/').map(encodeURIComponent).join('/');
  try {
    const response = await fetch(`${RAW}/${fullName}/${encodedBranch}/${encodedPath}`, {
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return null;
    const text = await response.text();
    return text.length > 400_000 ? text.slice(0, 400_000) : text;
  } catch {
    return null;
  }
}

const SOURCE_MAX_LINES = 320;
const SOURCE_MAX_CHARS = 48_000;
const SOURCE_MAX_BYTES = 600_000;

const LANGUAGE_BY_EXT = {
  js: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript', jsx: 'JavaScript',
  ts: 'TypeScript', tsx: 'TypeScript', json: 'JSON', md: 'Markdown', mdx: 'MDX', rst: 'reStructuredText',
  css: 'CSS', scss: 'SCSS', sass: 'Sass', less: 'Less', html: 'HTML', htm: 'HTML', xml: 'XML', svg: 'SVG',
  py: 'Python', rb: 'Ruby', php: 'PHP', go: 'Go', rs: 'Rust', java: 'Java', kt: 'Kotlin', swift: 'Swift',
  c: 'C', h: 'C', cpp: 'C++', hpp: 'C++', cs: 'C#', sh: 'Shell', bash: 'Shell', zsh: 'Shell', ps1: 'PowerShell',
  yml: 'YAML', yaml: 'YAML', toml: 'TOML', ini: 'INI', sql: 'SQL', graphql: 'GraphQL', vue: 'Vue', svelte: 'Svelte',
  txt: 'Text', lock: 'Lockfile',
};

const LANGUAGE_BY_NAME = {
  dockerfile: 'Dockerfile', makefile: 'Makefile', gemfile: 'Ruby', rakefile: 'Ruby', procfile: 'Procfile',
};

export function detectSourceLanguage(filePath) {
  const value = String(filePath || '');
  const base = (value.split('/').pop() || '').toLowerCase();
  if (LANGUAGE_BY_NAME[base]) return LANGUAGE_BY_NAME[base];
  if (base.startsWith('dockerfile')) return 'Dockerfile';
  const ext = base.includes('.') ? base.split('.').pop() : '';
  return LANGUAGE_BY_EXT[ext] || 'Text';
}

function validateSourcePath(path) {
  if (typeof path !== 'string') return null;
  const value = path.trim();
  if (!value || value.length > 400 || /[\u0000-\u001f\u007f\\]/.test(value)) return null;
  if (value.startsWith('/') || value.endsWith('/')) return null;
  const segments = value.split('/');
  if (segments.some((segment) => !segment || segment === '.' || segment === '..')) return null;
  return segments.join('/');
}

function validateSourceRef(ref) {
  if (ref == null || ref === '') return 'main';
  if (typeof ref !== 'string') return null;
  const value = ref.trim();
  if (!value || value.length > 200 || /[\s\\~^:?*\[\]\u0000-\u001f\u007f]/.test(value)) return null;
  if (value.includes('..') || value.startsWith('/') || value.endsWith('/') || value.endsWith('.lock')) return null;
  return value;
}

/**
 * Reads one public source file from raw.githubusercontent.com for the in-app
 * preview. Read-only: nothing is ever written back to GitHub.
 * Returns at most SOURCE_MAX_LINES lines / SOURCE_MAX_CHARS characters.
 */
export async function fetchSourceFile({ repo, ref, path, signal } = {}) {
  const parsed = parseRepoUrl(typeof repo === 'string' ? repo : '');
  const cleanPath = validateSourcePath(path);
  if (!cleanPath) {
    throw new AppError('That file path is not valid.', {
      code: 'BAD_PATH',
      status: 400,
      hint: 'Pick a file from the list instead of typing a path.',
    });
  }
  const cleanRef = validateSourceRef(ref);
  if (!cleanRef) {
    throw new AppError('That branch name is not valid.', {
      code: 'BAD_REF',
      status: 400,
      hint: 'Refresh the analysis to pick up the repository’s default branch again.',
    });
  }

  const encodedPath = cleanPath.split('/').map(encodeURIComponent).join('/');
  const encodedRef = cleanRef.split('/').map(encodeURIComponent).join('/');
  const rawUrl = `${RAW}/${parsed.fullName}/${encodedRef}/${encodedPath}`;

  let response;
  try {
    response = await fetch(rawUrl, {
      headers: { 'User-Agent': UA },
      signal: signal || AbortSignal.timeout(15000),
    });
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') throw error;
    throw new AppError('FirstPatch could not download that file from GitHub.', {
      code: 'FILE_FETCH_FAILED',
      status: 502,
      hint: 'Check your internet connection and try again, or open the file on GitHub.',
    });
  }

  if (response.status === 404 || response.status === 410) {
    throw new AppError('That file was not found on GitHub.', {
      code: 'FILE_NOT_FOUND',
      status: 404,
      hint: 'It may have been moved or renamed since this analysis. Open it on GitHub to check, then refresh the analysis.',
    });
  }
  if (!response.ok) {
    throw new AppError('GitHub could not return that file right now.', {
      code: 'FILE_FETCH_FAILED',
      status: 502,
      hint: `GitHub responded with status ${response.status}. Try again in a moment, or open the file on GitHub.`,
    });
  }

  let text = await response.text();
  const bytes = Buffer.byteLength(text, 'utf8');
  let truncated = text.length > SOURCE_MAX_BYTES;
  if (truncated) text = text.slice(0, SOURCE_MAX_BYTES);
  text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const binary = text.slice(0, 8000).includes('\u0000');

  let lines = binary ? [] : text.split('\n');
  const totalLines = lines.length;
  if (lines.length > SOURCE_MAX_LINES) {
    lines = lines.slice(0, SOURCE_MAX_LINES);
    truncated = true;
  }
  let content = lines.join('\n');
  if (content.length > SOURCE_MAX_CHARS) {
    const cut = content.slice(0, SOURCE_MAX_CHARS);
    const lastBreak = cut.lastIndexOf('\n');
    content = lastBreak > 0 ? cut.slice(0, lastBreak) : cut;
    truncated = true;
  }
  const shownLines = binary ? 0 : content ? content.split('\n').length : 0;

  return {
    repo: parsed.fullName,
    ref: cleanRef,
    path: cleanPath,
    content: binary ? '' : content,
    binary,
    truncated,
    totalLines: binary ? 0 : totalLines,
    shownLines,
    bytes,
    language: detectSourceLanguage(cleanPath),
    htmlUrl: `${parsed.url}/blob/${encodedRef}/${encodedPath}`,
    rawUrl,
  };
}

function lowerIncludes(list, names) {
  const set = new Set(list.map((p) => p.toLowerCase()));
  return names.find((n) => set.has(n.toLowerCase())) || null;
}

/**
 * Fetches everything FirstPatch needs to understand a repository.
 * REST calls are grouped so a single failed optional request doesn't sink the analysis.
 */
export async function fetchRepoBundle(input, { signal } = {}) {
  const { owner, repo, fullName } = parseRepoUrl(input);
  const base = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;

  const repoData = await gh(base, { signal });
  if (repoData.private) {
    throw new AppError('That repository is private.', {
      code: 'PRIVATE_REPO',
      status: 403,
      hint: 'FirstPatch can only read public repositories. Try a public one.',
    });
  }
  if (repoData.size === 0) {
    throw new AppError('That repository is empty.', {
      code: 'EMPTY_REPO',
      status: 409,
      hint: 'Pick a repository that already has some code or docs to explore.',
    });
  }

  const branch = repoData.default_branch || 'main';
  const issueQuery = (labels) => {
    const params = new URLSearchParams({ state: 'open', per_page: '30', sort: 'updated', direction: 'desc' });
    if (labels) params.set('labels', labels);
    return `${base}/issues?${params.toString()}`;
  };

  const [readmeResult, languagesResult, treeResult, gfiResult, helpResult] = await Promise.all([
    gh(`${base}/readme`, { raw: true, allow404: true, signal }).catch(() => null),
    gh(`${base}/languages`, { signal }).catch(() => ({})),
    gh(`${base}/git/trees/${encodeURIComponent(branch)}?recursive=1`, { signal }).catch(() => ({ tree: [] })),
    gh(issueQuery('good first issue'), { allow404: true, signal }).catch(() => []),
    gh(issueQuery('help wanted'), { allow404: true, signal }).catch(() => []),
  ]);

  const allFiles = (treeResult?.tree || [])
    .filter((item) => item.type === 'blob')
    .map((item) => item.path);
  // Keep the full tree. Truncating the start of GitHub's depth-first sorted tree
  // can drop root manifests whose names sort late (e.g. package.json).
  const files = allFiles.length > 60000 ? allFiles.slice(0, 60000) : allFiles;
  const truncatedTree = Boolean(treeResult?.truncated) || allFiles.length > files.length;

  const issueMap = new Map();
  for (const issue of [...(gfiResult || []), ...(helpResult || [])]) {
    if (!issue || issue.pull_request) continue;
    issueMap.set(issue.number, issue);
  }

  let issues = [...issueMap.values()];
  let issuesScope = 'newcomer labels';

  if (issues.length === 0) {
    const openIssues = await gh(issueQuery(null), { allow404: true, signal }).catch(() => []);
    issues = (openIssues || []).filter((issue) => issue && !issue.pull_request).slice(0, 24);
    issuesScope = 'recent open issues';
  }

  // Manifests and community files are read from raw.githubusercontent.com so they
  // don't consume GitHub API quota.
  const find = (...candidates) => lowerIncludes(files, candidates);
  const wanted = {
    packageJson: find('package.json'),
    pyproject: find('pyproject.toml'),
    requirements: find('requirements.txt', 'requirements-dev.txt', 'requirements/base.txt'),
    requirementsDev: find('requirements-dev.txt', 'requirements_dev.txt', 'dev-requirements.txt', 'requirements/dev.txt'),
    setupPy: find('setup.py'),
    cargoToml: find('Cargo.toml'),
    goMod: find('go.mod'),
    gemfile: find('Gemfile'),
    composerJson: find('composer.json'),
    pomXml: find('pom.xml'),
    buildGradle: find('build.gradle', 'build.gradle.kts'),
    makefile: find('Makefile', 'makefile'),
    contributing: find(
      'CONTRIBUTING.md', 'contributing.md', 'CONTRIBUTING.rst', '.github/CONTRIBUTING.md',
      'docs/CONTRIBUTING.md', 'docs/contributing.md', 'CONTRIBUTING', 'docs/contributing.rst',
    ),
    prTemplate: find(
      '.github/PULL_REQUEST_TEMPLATE.md', '.github/pull_request_template.md',
      'PULL_REQUEST_TEMPLATE.md', 'pull_request_template.md', 'docs/PULL_REQUEST_TEMPLATE.md',
    ),
    codeOfConduct: find('CODE_OF_CONDUCT.md', '.github/CODE_OF_CONDUCT.md', 'code_of_conduct.md'),
    dockerCompose: find('docker-compose.yml', 'docker-compose.yaml', 'compose.yml', 'compose.yaml'),
    nvmrc: find('.nvmrc'),
  };

  const uniquePaths = [...new Set(Object.values(wanted).filter(Boolean))];
  const rawEntries = await Promise.all(
    uniquePaths.map(async (path) => [path, await fetchRawFile(fullName, branch, path)]),
  );
  const rawFiles = Object.fromEntries(rawEntries);

  const namedRaw = {};
  for (const [key, path] of Object.entries(wanted)) {
    namedRaw[key] = path ? rawFiles[path] : null;
  }

  return {
    fetchedAt: new Date().toISOString(),
    repo: {
      owner: repoData.owner?.login || owner,
      name: repoData.name || repo,
      fullName: repoData.full_name || fullName,
      url: repoData.html_url || `https://github.com/${fullName}`,
      description: repoData.description || '',
      stars: repoData.stargazers_count || 0,
      forks: repoData.forks_count || 0,
      openIssues: repoData.open_issues_count || 0,
      language: repoData.language || '',
      license: repoData.license?.spdx_id && repoData.license.spdx_id !== 'NOASSERTION'
        ? repoData.license.spdx_id
        : repoData.license?.name || '',
      defaultBranch: branch,
      topics: repoData.topics || [],
      homepage: repoData.homepage || '',
      archived: Boolean(repoData.archived),
      sizeKb: repoData.size || 0,
      avatar: repoData.owner?.avatar_url || '',
      createdAt: repoData.created_at || '',
      pushedAt: repoData.pushed_at || '',
    },
    readme: readmeResult || '',
    languages: languagesResult || {},
    files,
    truncatedTree,
    issues,
    issuesScope,
    raw: namedRaw,
  };
}
