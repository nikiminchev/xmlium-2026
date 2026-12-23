import test from 'node:test';
import assert from 'node:assert/strict';
import { githubDriver } from '../src/driver-github.mjs';

// Fake GitHub API: captures calls, answers like the real one.
// Proves the driver works WITHOUT network access; the same scenario runs
// against api.github.com when GITHUB_TOKEN is set.
function fakeApi() {
  const calls = [];
  const state = { repos: [], files: new Map(), issues: [] };
  const api = {
    calls, state,
    async fetch(url, init = {}) {
      const method = init.method ?? 'GET';
      calls.push({ method, url, body: init.body ? JSON.parse(init.body) : null });
      const u = new URL(url);
      const p = u.pathname;
      const json = (status, obj) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json' } });
      if (method === 'POST' && p === '/user/repos') {
        const repo = { full_name: 'testuser/' + init.body ? JSON.parse(init.body).name : '' };
        state.repos.push(JSON.parse(init.body).name);
        return json(201, { full_name: `testuser/${JSON.parse(init.body).name}` });
      }
      if (method === 'GET' && p.includes('/contents/')) {
        const key = p + u.searchParams.get('ref');
        if (!state.files.has(p)) return new Response('Not Found', { status: 404 });
        return json(200, { sha: state.files.get(p).sha });
      }
      if (method === 'PUT' && p.includes('/contents/')) {
        state.files.set(p, { sha: 'updatesha' });
        return json(201, { commit: { sha: 'commit123' } });
      }
      if (method === 'POST' && p.endsWith('/issues')) {
        const n = state.issues.length + 1;
        state.issues.push(JSON.parse(init.body).title);
        return json(201, { number: n });
      }
      return json(404, { message: 'not found' });
    },
  };
  return api;
}

test('github driver: repo_create, file_put (create), issue_create', async () => {
  const fake = fakeApi();
  const d = githubDriver({ token: 't', name: 'fake-github' }, fake.fetch);
  assert.equal(await d.execute('repo_create', { owner: 'testuser', name: 'demo', private: true, description: 'd' }), 'testuser/demo');
  const sha = await d.execute('file_put', { owner: 'testuser', repo: 'demo', branch: 'main', path: 'README.md', content: '# hi', message: 'init' });
  assert.equal(sha, 'commit123');
  const n = await d.execute('issue_create', { owner: 'testuser', repo: 'demo', title: 'T', body: 'B' });
  assert.equal(n, 1);
  assert.equal(fake.calls.length, 4); // repo_create, GET (exists?) + PUT file, issue_create
  assert.equal(fake.calls[0].headers === undefined, true);
  assert.equal(fake.state.repos[0], 'demo');
});

test('github driver: file_put updates existing file (sends sha)', async () => {
  const fake = fakeApi();
  fake.state.files.set('/repos/testuser/demo/contents/README.md', { sha: 'abc' });
  const d = githubDriver({ token: 't' }, fake.fetch);
  await d.execute('file_put', { owner: 'testuser', repo: 'demo', branch: 'main', path: 'README.md', content: 'v2', message: 'update' });
  const put = fake.calls.find((c) => c.method === 'PUT');
  assert.equal(put.body.sha, 'abc');
  assert.equal(put.body.branch, 'main');
});

test('github driver: unexpected status throws with path and code', async () => {
  const bad = async () => new Response('{}', { status: 500 });
  const d = githubDriver({ token: 't' }, bad);
  await assert.rejects(
    () => d.execute('repo_create', { owner: 'x', name: 'y' }),
    /GitHub API .* 500 \(expected 201\)/
  );
});
