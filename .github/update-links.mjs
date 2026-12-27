// Points the download links and versions saved in index.html at the newest releases.
// app.js does the same in the visitor's browser; these are what they get when GitHub turns that lookup down.
import { readFileSync, writeFileSync } from 'node:fs';

const page = process.argv[2] ?? 'index.html';
const html = readFileSync(page, 'utf8');
const LINK = /(data-(?:get|file)="([\w-]+)" href=")(https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/releases\/download\/([^/"\d]*)\d[^/"]*\/[^"]+(\.\w+))"/g;

async function releases(repo) {
  const headers = { accept: 'application/vnd.github+json' };
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  for (let tries = 1; ; tries++) {
    try {
      const res = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=50`, { headers });
      if (!res.ok) throw new Error(`${repo}: GitHub answered ${res.status}`);
      return (await res.json()).filter((r) => !r.draft && !r.prerelease);
    } catch (error) {
      if (tries === 3) throw error;
      await new Promise((r) => setTimeout(r, tries * 5000));
    }
  }
}

const links = [...html.matchAll(LINK)].map(([, , key, url, repo, prefix, ext]) => ({ key, url, repo, prefix, ext }));
if (!links.length) throw new Error(`No download links found in ${page}`);

const lists = new Map();
for (const repo of new Set(links.map((l) => l.repo))) lists.set(repo, await releases(repo));

const newest = new Map();
for (const { key, repo, prefix, ext } of links) {
  if (newest.has(key)) continue;
  for (const r of lists.get(repo)) {
    if (!r.tag_name.startsWith(prefix) || !/^\d/.test(r.tag_name.slice(prefix.length))) continue;
    const file = r.assets.find((a) => a.name.endsWith(ext) && a.state === 'uploaded');
    if (!file || /["<>\s]/.test(file.browser_download_url)) continue;
    newest.set(key, { url: file.browser_download_url, label: `Version ${r.tag_name.slice(prefix.length)}, ${(file.size / 1e6).toFixed(1)} MB` });
    break;
  }
}

const updated = html
  .replace(LINK, (all, start, key, url) => `${start}${newest.get(key)?.url ?? url}"`)
  .replace(/(<span data-version="([\w-]+)">)[^<]*/g, (all, start, key) => (newest.has(key) ? start + newest.get(key).label : all));

for (const [key, { label }] of newest) console.log(`${key}: ${label}`);
if (updated === html) console.log('Nothing to update');
else writeFileSync(page, updated);
