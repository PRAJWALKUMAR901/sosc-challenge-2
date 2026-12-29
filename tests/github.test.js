import test from 'node:test';
import assert from 'node:assert/strict';
import { AppError, fetchSourceFile, parseRepoUrl } from '../server/github.js';

test('parseRepoUrl accepts common GitHub URL shapes', () => {
  const cases = [
    ['https://github.com/mdn/content', 'mdn', 'content'],
    ['https://github.com/mdn/content/', 'mdn', 'content'],
    ['https://www.github.com/mdn/content.git', 'mdn', 'content'],
    ['https://github.com/mdn/content/tree/main/files', 'mdn', 'content'],
    ['https://github.com/mdn/content?tab=readme-ov-file', 'mdn', 'content'],
    ['http://github.com/firstcontributions/first-contributions', 'firstcontributions', 'first-contributions'],
    ['github.com/mdn/content', 'mdn', 'content'],
    ['mdn/content', 'mdn', 'content'],
    ['mdn/content.git', 'mdn', 'content'],
    ['git@github.com:mdn/content.git', 'mdn', 'content'],
    ['  <https://github.com/mdn/content>  ', 'mdn', 'content'],
  ];

  for (const [input, owner, repo] of cases) {
    const parsed = parseRepoUrl(input);
    assert.equal(parsed.owner, owner, `owner for ${JSON.stringify(input)}`);
    assert.equal(parsed.repo, repo, `repo for ${JSON.stringify(input)}`);
    assert.equal(parsed.fullName, `${owner}/${repo}`);
    assert.equal(parsed.url, `https://github.com/${owner}/${repo}`);
  }
});

test('parseRepoUrl rejects empty input with a helpful hint', () => {
  for (const value of ['', '   ', null, undefined, 42]) {
    assert.throws(() => parseRepoUrl(value), (error) => {
      assert.ok(error instanceof AppError);
      assert.equal(error.code, 'INVALID_URL');
      assert.equal(error.status, 400);
      assert.match(error.hint, /github\.com\/owner\/repo/);
      return true;
    });
  }
});

test('parseRepoUrl rejects non-GitHub hosts', () => {
  for (const value of ['https://gitlab.com/mdn/content', 'https://bitbucket.org/a/b', 'https://example.com/a/b']) {
    assert.throws(() => parseRepoUrl(value), (error) => {
      assert.ok(error instanceof AppError);
      assert.equal(error.code, 'UNSUPPORTED_HOST');
      assert.equal(error.status, 400);
      return true;
    });
  }
});

test('parseRepoUrl rejects links that are missing an owner or repository', () => {
  for (const value of ['https://github.com/mdn', 'https://github.com/', 'not a url', 'https://github.com/mdn/..']) {
    assert.throws(() => parseRepoUrl(value), (error) => {
      assert.ok(error instanceof AppError);
      assert.equal(error.code, 'INVALID_URL');
      assert.equal(error.status, 400);
      return true;
    });
  }
});

test('fetchSourceFile validates repo, branch, and path before any network call', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = () => { throw new Error('network should not be called for invalid input'); };
  try {
    for (const badPath of ['../secrets.txt', '/etc/passwd', 'docs//guide.md', 'docs/./guide.md', '', 'docs\\guide.md']) {
      await assert.rejects(() => fetchSourceFile({ repo: 'mdn/content', path: badPath }), (error) => {
        assert.ok(error instanceof AppError);
        assert.equal(error.code, 'BAD_PATH', JSON.stringify(badPath));
        assert.equal(error.status, 400);
        return true;
      });
    }
    for (const badRef of ['bad ref', 'a..b', 'main\\x', '']) {
      if (badRef === '') continue; // empty ref intentionally falls back to "main"
      await assert.rejects(() => fetchSourceFile({ repo: 'mdn/content', ref: badRef, path: 'README.md' }), (error) => {
        assert.ok(error instanceof AppError);
        assert.equal(error.code, 'BAD_REF', JSON.stringify(badRef));
        return true;
      });
    }
    await assert.rejects(() => fetchSourceFile({ repo: 'https://gitlab.com/mdn/content', path: 'README.md' }), (error) => error.code === 'UNSUPPORTED_HOST');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('fetchSourceFile returns a read-only preview with line limits, binary detection, and 404 mapping', async () => {
  const originalFetch = globalThis.fetch;
  try {
    let call = null;
    globalThis.fetch = async (url, init) => {
      call = { url: String(url), init };
      return new Response('# Hello\r\n\r\nWorld\r\n', { status: 200 });
    };
    const file = await fetchSourceFile({ repo: 'mdn/content', ref: 'main', path: 'docs/Guide.md' });
    assert.equal(call.url, 'https://raw.githubusercontent.com/mdn/content/main/docs/Guide.md');
    assert.equal(call.init.method, undefined, 'preview must stay a read-only GET');
    assert.equal(file.content, '# Hello\n\nWorld\n');
    assert.equal(file.language, 'Markdown');
    assert.equal(file.htmlUrl, 'https://github.com/mdn/content/blob/main/docs/Guide.md');
    assert.equal(file.binary, false);
    assert.equal(file.truncated, false);
    assert.equal(file.ref, 'main');

    const longText = Array.from({ length: 400 }, (_, i) => `line ${i + 1}`).join('\r\n');
    globalThis.fetch = async () => new Response(longText, { status: 200 });
    const long = await fetchSourceFile({ repo: 'mdn/content', ref: 'main', path: 'big.js' });
    assert.equal(long.language, 'JavaScript');
    assert.equal(long.truncated, true);
    assert.equal(long.totalLines, 400);
    assert.equal(long.shownLines, 320);
    assert.ok(!long.content.includes('\r'));

    globalThis.fetch = async () => new Response('PNG\u0000binary', { status: 200 });
    const binary = await fetchSourceFile({ repo: 'mdn/content', path: 'logo.png' });
    assert.equal(binary.binary, true);
    assert.equal(binary.content, '');
    assert.equal(binary.shownLines, 0);

    globalThis.fetch = async () => new Response('not found', { status: 404 });
    await assert.rejects(() => fetchSourceFile({ repo: 'mdn/content', path: 'missing.md' }), (error) => {
      assert.ok(error instanceof AppError);
      assert.equal(error.code, 'FILE_NOT_FOUND');
      assert.equal(error.status, 404);
      assert.match(error.hint, /GitHub/i);
      return true;
    });

    globalThis.fetch = async () => new Response('boom', { status: 500 });
    await assert.rejects(() => fetchSourceFile({ repo: 'mdn/content', path: 'oops.md' }), (error) => {
      assert.ok(error instanceof AppError);
      assert.equal(error.code, 'FILE_FETCH_FAILED');
      assert.equal(error.status, 502);
      return true;
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});
