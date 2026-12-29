export function sanitizeUsername(value) {
  return String(value || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 39);
}

export function initialDraft(analysis, task) {
  const guide = task?.guidance || {};
  const areaLabel = (guide.areaLabel || 'documentation').toLowerCase();
  const linkLine = task?.issueNumber
    ? `Closes #${task.issueNumber}`
    : 'Related to #[issue-number] — the proposal issue I opened (if one exists)';
  return {
    title: task?.prTitle || '',
    description: [
      '## Summary',
      `[Describe your change in 1–2 sentences. What did you add, fix, or clarify in this ${areaLabel} contribution?]`,
      '',
      '## Why',
      linkLine,
      '',
      '[Explain why this helps the project and its readers or users. One or two plain sentences is perfect.]',
      '',
      '## How I tested it',
      '[Name the command or manual check you ran, and what happened.]',
    ].join('\n'),
    testNotes: '',
    filesChanged: '',
    selfReview: {
      readDiff: false,
      testsPassed: false,
      noStrayFiles: false,
      issueLinked: false,
    },
  };
}

export function composePrText(draft) {
  return `${draft?.title || ''}\n\n${draft?.description || ''}`.trim();
}

export function draftKey(draft) {
  return JSON.stringify({
    title: draft?.title || '',
    description: draft?.description || '',
    testNotes: draft?.testNotes || '',
    filesChanged: draft?.filesChanged || '',
    selfReview: draft?.selfReview || {},
  });
}

export function draftHasPlaceholders(description) {
  const plain = String(description || '').replace(/```[\s\S]*?```/g, ' ');
  return /\[(what|why|how|describe|insert|your|add|e\.g|replace|todo|explain|list|issue-number|describe)[^\]]*\]|\b(TODO|FIXME|TBD)\b|\b(lorem ipsum)\b/i.test(plain);
}
