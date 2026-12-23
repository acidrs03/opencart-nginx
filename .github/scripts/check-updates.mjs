import { spawnSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';

const image = 'acidrs/opencart-nginx:single-trixie';
const platform = 'linux/amd64';
const dockerfile = readFileSync('nginx-fpm/Dockerfile', 'utf8');
const base = dockerfile.match(/^FROM\s+(\S+)/m)?.[1];
const version = dockerfile.match(/^ENV\s+OPENCART_VERSION=([\d.]+)/m)?.[1];
const { GH_TOKEN: token, GITHUB_REPOSITORY: repo, GITHUB_STEP_SUMMARY: summary } = process.env;
const issueTitle = 'OpenCart image updates available';
const issueMarker = '<!-- opencart-image-update-check -->';

function docker(...args) {
  const { status, stdout, stderr, error } = spawnSync('docker', args, {
    encoding: 'utf8',
    timeout: 240_000,
  });
  if (status !== 0) {
    throw new Error(error?.message || stderr.trim() || `Docker exited with status ${status}`);
  }
  return stdout;
}

function inspect(imageRef, field) {
  return JSON.parse(docker('buildx', 'imagetools', 'inspect', imageRef, '--format', `{{json ${field}}}`));
}

async function github(path, { method = 'GET', body } = {}) {
  const response = await fetch(`https://api.github.com${path}`, {
    method,
    headers: {
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'User-Agent': 'opencart-image-update-check',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`GitHub API ${method} ${path} returned HTTP ${response.status}`);
  return response.json();
}

function compareVersions(left, right) {
  const parts = right.split('.').map(Number);
  const differences = left.split('.').map((part, index) => Number(part) - parts[index]);
  return differences.find(difference => difference !== 0) ?? 0;
}

const checks = [
  ['PHP base image', () => {
    if (!base) throw new Error('Could not find the FROM image in the Dockerfile.');
    const provenance = inspect(published, '.Provenance');
    const dependencies = provenance?.SLSA?.buildDefinition?.resolvedDependencies ?? [];
    const dependency = dependencies.find(({ uri }) => uri?.startsWith(`pkg:docker/${base.replace(':', '@')}?`));
    if (!dependency?.digest?.sha256) throw new Error(`Published provenance has no digest for ${base}.`);
    const builtFrom = `sha256:${dependency.digest.sha256}`;
    const current = inspect(base, '.Manifest.Digest');
    if (!/^sha256:[a-f0-9]{64}$/.test(current)) throw new Error(`Could not resolve the digest for ${base}.`);
    return builtFrom === current ? [] : [
      `\`${base}\` has a new digest.`,
      `Published image was built from \`${builtFrom}\`.`,
      `Current base is \`${current}\`.`,
    ];
  }],
  ['Debian packages', () => {
    docker('pull', '--platform', platform, published);
    const output = docker('run', '--rm', '--platform', platform, '--entrypoint', 'sh', published, '-ec',
      'apt-get -o APT::Update::Error-Mode=any update -qq; LC_ALL=C apt-get -s --with-new-pkgs upgrade');
    return [...output.matchAll(/^Inst (.+)$/gm)].map(([, upgrade]) => `\`${upgrade.trim()}\``);
  }],
  ['OpenCart release', async () => {
    if (!version) throw new Error('Could not find OPENCART_VERSION in the Dockerfile.');
    const releases = await github('/repos/opencart/opencart/releases?per_page=100');
    const stable = releases.filter(release => !release.draft && !release.prerelease)
      .map(release => release.tag_name.match(/^v?(\d+\.\d+\.\d+\.\d+)$/)?.[1])
      .filter(Boolean)
      .sort(compareVersions)
      .at(-1);
    if (!stable) throw new Error('Could not identify a stable OpenCart release.');
    return compareVersions(stable, version) <= 0 ? [] : [
      `New stable release [\`${stable}\`](https://github.com/opencart/opencart/releases) (Dockerfile default \`${version}\`). Review and test the upgrade before changing the default.`,
    ];
  }],
];

let published;
const findings = [];
const results = [];
const failures = [];
try {
  const digest = inspect(image, '.Manifest.Digest');
  if (!/^sha256:[a-f0-9]{64}$/.test(digest)) throw new Error(`Could not resolve the digest for ${image}.`);
  published = `${image}@${digest}`;
} catch (error) {
  failures.push(`Published image lookup failed: ${error.message}`);
}

for (const [name, check] of checks) {
  if (!published && name !== 'OpenCart release') continue;
  try {
    const updates = await check();
    results.push(`- ${name}: ${updates.length ? 'updates available' : 'up to date'}`);
    if (updates.length) findings.push(`### ${name}\n\n${updates.map(update => `- ${update}`).join('\n')}`);
  } catch (error) {
    failures.push(`${name} check failed: ${error.message}`);
  }
}

const report = [
  `Checked the published \`${image}\` image and the OpenCart release feed.`,
  results.join('\n'),
  ...findings,
  ...failures.map(failure => `**Check failed**\n\n${failure}`),
].filter(Boolean).join('\n\n');
console.log(report);
if (summary) appendFileSync(summary, `${report}\n`);
if (failures.length) throw new Error('Update check incomplete. The tracking issue was left as is.');

if (repo && token) {
  const issuesPath = `/repos/${repo}/issues`;
  const issues = await github(`${issuesPath}?state=open&creator=github-actions%5Bbot%5D&per_page=100`);
  const issue = issues.find(candidate => candidate.body?.includes(issueMarker));
  if (findings.length) {
    const body = `${issueMarker}\n\n${report}\n`;
    if (!issue) {
      await github(issuesPath, { method: 'POST', body: { title: issueTitle, body } });
    } else if (issue.body !== body) {
      await github(`${issuesPath}/${issue.number}`, { method: 'PATCH', body: { body } });
    }
  } else if (issue) {
    await github(`${issuesPath}/${issue.number}`, { method: 'PATCH', body: { state: 'closed', state_reason: 'completed' } });
  }
}
