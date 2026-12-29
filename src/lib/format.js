export function formatNumber(value) {
  const n = Number(value) || 0;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}m`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1)}k`;
  return String(n);
}

export function shortPath(path, max = 44) {
  const value = String(path || '');
  if (value.length <= max) return value;
  return `…${value.slice(value.length - max + 1)}`;
}

export function fileBase(path) {
  return String(path || '').split('/').pop() || path;
}

export function githubBlobUrl(repoUrl, branch, path) {
  const safeBranch = String(branch || 'main').split('/').map(encodeURIComponent).join('/');
  const safePath = String(path || '').split('/').map(encodeURIComponent).join('/');
  return `${repoUrl}/blob/${safeBranch}/${safePath}`;
}

export function githubIssueUrl(repoUrl, number) {
  return number ? `${repoUrl}/issues/${number}` : `${repoUrl}/issues`;
}

export function shellDoubleQuote(value) {
  return String(value || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/`/g, '\\`').replace(/\$/g, '\\$');
}

export function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function compareUrl(analysis, task, username) {
  const repo = analysis.repo;
  const branch = task?.branchName || analysis.git?.suggestedBranch || 'firstpatch/first-contribution';
  const base = repo.defaultBranch || 'main';
  if (username) return `${repo.url}/compare/${encodeURIComponent(base)}...${encodeURIComponent(username)}:${branch}?expand=1`;
  return `${repo.url}/compare/${encodeURIComponent(base)}...${branch}?expand=1`;
}

export function relativeTime(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const days = Math.floor((Date.now() - date.getTime()) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 30) return `${days} days ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} month${months === 1 ? '' : 's'} ago`;
  const years = Math.floor(months / 12);
  return `${years} year${years === 1 ? '' : 's'} ago`;
}

export function initials(value) {
  return String(value || '?')
    .split(/[\s/-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
}
