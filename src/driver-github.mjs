// xmlium-2026 — GitHub driver: automate repository management through
// declarative scenarios. Steps map to the GitHub REST API.
//
// Auth: reads GITHUB_TOKEN from the environment (or options.token).
// Testing: fetchImpl is injectable, so the driver is fully testable offline
// against a fake API — the same scenario then runs unchanged against the
// real api.github.com when a token is present.
//
// Steps:
//   repo_create  {owner, name, private, description}
//   file_put     {owner, repo, branch, path, content, message}
//                (creates the file, or updates it if it already exists)
//   issue_create {owner, repo, title, body}

export function githubDriver(options = {}, fetchImpl = fetch) {
  const token = options.token ?? process.env.GITHUB_TOKEN;
  const api = options.api ?? 'https://api.github.com';
  const name = options.name ?? 'github';
  return {
    name,
    async execute(step, args) {
      const call = async (path, init = {}, expect = 200) => {
        const res = await fetchImpl(api + path, {
          ...init,
          headers: {
            accept: 'application/vnd.github+json',
            'content-type': 'application/json',
            ...(token ? { authorization: `Bearer ${token}` } : {}),
            ...init.headers,
          },
        });
        if (res.status !== expect) {
          const body = await res.text().catch(() => '');
          throw new Error(`GitHub API ${path} -> ${res.status} (expected ${expect}) ${body.slice(0, 200)}`);
        }
        return res;
      };
      switch (step) {
        case 'repo_create': {
          const res = await call('/user/repos', {
            method: 'POST',
            body: JSON.stringify({ name: args.name, private: !!args.private, description: args.description }),
          }, 201);
          const repo = await res.json();
          return repo.full_name;
        }
        case 'file_put': {
          // fetch current sha if the file exists (update vs create)
          let sha;
          const pathEnc = args.path.split('/').map(encodeURIComponent).join('/');
          const existing = await fetchImpl(`${api}/repos/${args.owner}/${args.repo}/contents/${pathEnc}?ref=${args.branch}`, {
            headers: token ? { authorization: `Bearer ${token}` } : {},
          });
          if (existing.status === 200) sha = (await existing.json()).sha;
          else if (existing.status !== 404) throw new Error(`GitHub API contents GET -> ${existing.status}`);
          const res = await call(`/repos/${args.owner}/${args.repo}/contents/${pathEnc}`, {
            method: 'PUT',
            body: JSON.stringify({
              message: args.message,
              content: Buffer ? Buffer.from(args.content).toString('base64') : btoa(args.content),
              branch: args.branch,
              ...(sha ? { sha } : {}),
            }),
          }, 201);
          const commit = await res.json();
          return commit.commit?.sha ?? null;
        }
        case 'issue_create': {
          const res = await call(`/repos/${args.owner}/${args.repo}/issues`, {
            method: 'POST',
            body: JSON.stringify({ title: args.title, body: args.body }),
          }, 201);
          const issue = await res.json();
          return issue.number;
        }
        default:
          throw new Error(`github driver: unknown step "${step}"`);
      }
    },
  };
}
