/**
 * Copyright (C) 2026 Jhamal Symister
 * Licensed under the GNU General Public License v2.0.
 */
/**
 * Folio GitHub Repository Telemetry Plugin
 * Fetches real repository metrics, languages, releases, and contributors from
 * the public GitHub REST API and maps them into Folio's chart DATA schema.
 */
(function (global) {
  'use strict';

  const PALETTE = [
    { color: 'var(--violet)', text: 'var(--on-violet)' },
    { color: 'var(--vermilion)', text: 'var(--on-vermilion)' },
    { color: 'var(--magenta)', text: 'var(--on-magenta)' },
    { color: 'var(--ink)', text: 'var(--paper)' },
    { color: 'var(--neutral-data)', text: 'var(--ink)' }
  ];

  async function fetchJson(url, token) {
    const headers = { Accept: 'application/vnd.github+json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(url, { headers });
    if (!res.ok) {
      const msg = res.status === 403
        ? 'GitHub API rate limit reached. Provide a personal access token or retry shortly.'
        : `GitHub API returned HTTP ${res.status} for ${url}`;
      throw new Error(msg);
    }
    return res.json();
  }

  async function runGitHubRepoPlugin(repoSlug, options = {}) {
    const cleanSlug = String(repoSlug || '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, '');
    if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(cleanSlug)) {
      throw new Error('Enter a valid GitHub repository in owner/repo format (for example, vercel/next.js).');
    }

    const base = `https://api.github.com/repos/${cleanSlug}`;
    const token = options.token || '';

    const [repo, languages, releases, contributors] = await Promise.all([
      fetchJson(base, token),
      fetchJson(`${base}/languages`, token),
      fetchJson(`${base}/releases?per_page=7`, token).catch(() => []),
      fetchJson(`${base}/contributors?per_page=24`, token).catch(() => [])
    ]);

    // 1. Map languages to 100% stacked bar (Section 02A)
    const langEntries = Object.entries(languages || {});
    const totalBytes = langEntries.reduce((acc, [, v]) => acc + v, 0) || 1;
    const topLangs = langEntries.slice(0, 4);
    const otherBytes = langEntries.slice(4).reduce((acc, [, v]) => acc + v, 0);
    const stackItems = topLangs.map(([name, bytes], idx) => {
      const pct = Math.max(1, Math.round((bytes / totalBytes) * 100));
      return { name, value: pct, color: PALETTE[idx].color, text: PALETTE[idx].text };
    });
    if (otherBytes > 0) {
      stackItems.push({
        name: 'Other',
        value: Math.max(1, Math.round((otherBytes / totalBytes) * 100)),
        color: PALETTE[4].color,
        text: PALETTE[4].text
      });
    }
    // Normalize to 100
    if (stackItems.length > 0) {
      const sum = stackItems.reduce((a, b) => a + b.value, 0);
      stackItems[0].value = Math.max(1, stackItems[0].value + (100 - sum));
    }

    // 2. Map releases to Section 05 Timeline
    const sortedReleases = Array.isArray(releases) ? [...releases].reverse() : [];
    const nowYr = new Date().getFullYear();
    const events = sortedReleases.slice(0, 7).map((rel, idx) => {
      const pub = (rel.published_at || `${nowYr}-01-01`).slice(0, 10);
      const parts = pub.split('-').map(Number);
      const yr = parts[0] || nowYr;
      const mo = parts[1] || 1;
      const clampedPos = Math.max(2021.1, Math.min(2026.1, yr + (mo - 1) / 12));
      const tag = rel.tag_name || `v${idx + 1}.0`;
      const author = (rel.author && rel.author.login) ? rel.author.login : 'maintainer';
      return {
        id: `gh-rel-${idx}`,
        pos: Number(clampedPos.toFixed(3)),
        date: pub,
        short: tag.slice(0, 16),
        title: rel.name || `Release ${tag}`,
        summary: (rel.body || `Published release ${tag} for ${cleanSlug}.`).replace(/[#*`]/g, '').slice(0, 220),
        why: `Authored by @${author} · synced live from GitHub Releases API.`
      };
    });

    // 3. Map contributors into Hero Unit Matrix breakdown
    const contribList = Array.isArray(contributors) ? contributors : [];
    const topContribCount = contribList.slice(0, 4).map((c, idx) => ({
      name: `@${c.login || `Contributor ${idx + 1}`}`,
      count: Math.max(8, Math.min(180, Math.round((c.contributions || 10) / 5)))
    }));
    const matrixTotal = topContribCount.reduce((a, b) => a + b.count, 0) || 412;

    const totalCommitsSampled = contribList.reduce((a, c) => a + (c.contributions || 0), 0);
    const stars = repo.stargazers_count || 0;
    const forks = repo.forks_count || 0;
    const issues = repo.open_issues_count || 0;

    return {
      schemaVersion: '1.0',
      source: `GitHub REST API · ${repo.full_name}`,
      corporateMeta: {
        company: (repo.owner && repo.owner.login) || cleanSlug.split('/')[0],
        title: `${repo.name} Telemetry`,
        year: 'GitHub Live',
        classification: `GitHub Plugin · ${repo.full_name} · ${repo.license ? repo.license.spdx_id : 'Open Source'}`,
        kpis: [
          {
            value: stars,
            decimals: 0,
            prefix: '',
            suffix: '',
            caption: `GitHub stargazers tracked on ${repo.full_name}`
          },
          {
            value: forks,
            decimals: 0,
            prefix: '',
            suffix: '',
            caption: 'repository forks across contributor ecosystem'
          },
          {
            value: issues,
            decimals: 0,
            prefix: '',
            suffix: '',
            caption: 'open issues & active pull requests'
          },
          {
            value: contribList.length,
            decimals: 0,
            prefix: '',
            suffix: '+',
            caption: `core contributors (${totalCommitsSampled.toLocaleString('en-GB')} commits sampled)`,
            delta: repo.default_branch ? `Branch: ${repo.default_branch}` : ''
          }
        ]
      },
      dataPatch: {
        heroMatrix: topContribCount.length >= 2 ? {
          total: matrixTotal,
          region: topContribCount
        } : undefined,
        sampleFunction: stackItems.length > 0 ? stackItems : undefined,
        regulationEvents: events.length > 0 ? events : undefined
      },
      rawSummary: {
        fullName: repo.full_name,
        description: repo.description || '',
        stars,
        forks,
        issues,
        languageCount: langEntries.length,
        releaseCount: events.length
      }
    };
  }

  global.FolioPlugins = global.FolioPlugins || {};
  global.FolioPlugins.githubRepoPulse = {
    id: 'github-repo-pulse',
    run: runGitHubRepoPlugin
  };
})(window);
