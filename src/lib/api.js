export class ApiError extends Error {
  constructor(message, { hint = '', code = 'ERROR', status = 0 } = {}) {
    super(message);
    this.name = 'ApiError';
    this.hint = hint;
    this.code = code;
    this.status = status;
  }
}

async function post(path, body, { signal } = {}) {
  let response;
  try {
    response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new ApiError('FirstPatch could not reach its server.', {
      code: 'NETWORK',
      hint: 'Check that the app is still running (npm run dev), then try again.',
    });
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    // Non-JSON response.
  }

  if (!response.ok) {
    const error = data?.error || {};
    throw new ApiError(error.message || `Request failed with status ${response.status}.`, {
      hint: error.hint || '',
      code: error.code || 'ERROR',
      status: response.status,
    });
  }
  return data;
}

export function analyzeRepo({ repoUrl, demo = false, refresh = false }) {
  return post('/api/analyze', demo ? { demo: true } : { repoUrl, refresh });
}

export function askMentor(payload) {
  return post('/api/mentor', payload);
}

export function testMentorConnection(settings) {
  return post('/api/mentor/test', { settings });
}

export function runReview(payload) {
  return post('/api/review', payload);
}

export function fetchSource(payload, signal) {
  return post('/api/source', payload, { signal });
}
