/**
 * Copyright (C) 2026 Jhamal Symister
 * Licensed under the GNU General Public License v2.0.
 */
/**
 * Folio GitHub Raw / Gist Loader & Corporate CSV/Python Bridge Plugins
 */
(function (global) {
  'use strict';

  function parseCsv(text) {
    const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').filter(l => l.trim().length > 0);
    if (lines.length < 2) throw new Error('CSV must include a header row and at least one data row.');

    function splitRow(line) {
      const cells = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (ch === ',' && !inQuotes) {
          cells.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      cells.push(cur.trim());
      return cells;
    }

    const headers = splitRow(lines[0]).map(h => h.toLowerCase());
    return lines.slice(1).map(line => {
      const vals = splitRow(line);
      const obj = {};
      headers.forEach((h, i) => {
        obj[h] = vals[i] !== undefined ? vals[i] : '';
      });
      return obj;
    });
  }

  function mapCorporateCsvToPayload(csvText, sourceLabel = 'Corporate CSV Import') {
    const rows = parseCsv(csvText);
    const markets = rows.map((r, idx) => {
      const market = r.market || r.country || r.unit || r.department || r.name || `Unit ${idx + 1}`;
      const region = r.region || r.segment || r.division || 'Global';
      const n = Math.max(1, Math.round(Number(r.records || r.n || r.count || 12) || 12));
      const policy = Math.min(100, Math.max(0, Math.round(Number(r.policy_pct || r.policy || r.score || 72) || 72)));
      const share = Number((Number(r.adoption_pct || r.share || r.y2026 || 15.0) || 15.0).toFixed(1));
      const bps = Math.round(Number(r.efficiency_bps || r.bps || 11) || 11);
      const delta = Number((Number(r.yoy_delta || r.delta || 3.0) || 3.0).toFixed(1));
      const trend = [
        Number(r.y2021) || Number((share * 0.32).toFixed(1)),
        Number(r.y2022) || Number((share * 0.45).toFixed(1)),
        Number(r.y2023) || Number((share * 0.61).toFixed(1)),
        Number(r.y2024) || Number((share * 0.74).toFixed(1)),
        Number(r.y2025) || Number((share * 0.87).toFixed(1)),
        Number(r.y2026) || share
      ];
      return { market, region, n, policy, share, bps, delta, trend };
    });

    const regionTotals = new Map();
    markets.forEach(m => {
      const cur = regionTotals.get(m.region) || { region: m.region, n: 0, shares: [] };
      cur.n += m.n;
      cur.shares.push(m.share);
      regionTotals.set(m.region, cur);
    });

    const totalRecords = markets.reduce((a, m) => a + m.n, 0) || 1;
    const sampleRegion = Array.from(regionTotals.values())
      .map(item => ({
        region: item.region,
        n: item.n,
        share: Number(((item.n / totalRecords) * 100).toFixed(1)),
        medianBook: Number((item.shares.reduce((a, b) => a + b, 0) / item.shares.length * 1.9).toFixed(1))
      }))
      .sort((a, b) => b.n - a.n);

    const sectors = ['Retail', 'Logistics', 'Energy', 'SaaS', 'Media'];
    const deals = markets.map((m, idx) => ({
      id: idx + 1,
      sector: sectors[idx % sectors.length],
      score: Math.min(96, Math.max(10, m.policy)),
      bps: Math.max(92, Math.round(225 - m.policy * 1.15))
    }));

    return {
      schemaVersion: '1.0',
      source: sourceLabel,
      corporateMeta: {
        kpis: [
          { value: totalRecords, decimals: 0, prefix: '', suffix: '', caption: 'corporate records imported from CSV dataset' },
          { value: markets.length, decimals: 0, prefix: '', suffix: '', caption: `markets / units across ${sampleRegion.length} regions` },
          { value: Math.round(markets.reduce((a, m) => a + m.policy, 0) / markets.length), decimals: 0, prefix: '', suffix: '%', caption: 'mean policy compliance score across rows' },
          { value: Number((markets.reduce((a, m) => a + m.share, 0) / markets.length).toFixed(1)), decimals: 1, prefix: '', suffix: '%', caption: 'mean platform adoption across imported markets' }
        ]
      },
      dataPatch: {
        heroMatrix: {
          total: totalRecords,
          region: sampleRegion.map(r => ({ name: r.region, count: r.n }))
        },
        sampleRegion,
        markets,
        pricing: { deals }
      }
    };
  }

  async function loadFromGitHubUrl(urlInput) {
    const url = String(urlInput || '').trim();
    if (!/^https:\/\/(raw\.githubusercontent\.com|gist\.githubusercontent\.com|api\.github\.com\/gists)\//i.test(url)) {
      throw new Error('Provide a valid raw.githubusercontent.com, gist.githubusercontent.com, or api.github.com/gists/... URL.');
    }
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Failed to fetch GitHub dataset (HTTP ${res.status}).`);
    const text = await res.text();

    if (url.includes('api.github.com/gists/')) {
      const gist = JSON.parse(text);
      const files = Object.values(gist.files || {});
      if (!files.length) throw new Error('Gist contains no files.');
      const first = files[0];
      if (first.filename && first.filename.endsWith('.csv')) {
        return mapCorporateCsvToPayload(first.content || '', `GitHub Gist · ${first.filename}`);
      }
      return validatePythonOrFolioJson(JSON.parse(first.content || '{}'), `GitHub Gist · ${first.filename}`);
    }

    if (url.toLowerCase().endsWith('.csv') || (!text.trim().startsWith('{') && !text.trim().startsWith('['))) {
      return mapCorporateCsvToPayload(text, `GitHub Raw CSV · ${url.split('/').pop()}`);
    }
    return validatePythonOrFolioJson(JSON.parse(text), `GitHub Raw JSON · ${url.split('/').pop()}`);
  }

  function validatePythonOrFolioJson(obj, fallbackSource = 'Python ETL JSON') {
    if (!obj || typeof obj !== 'object') {
      throw new Error('JSON payload must be an object.');
    }
    if (obj.dataPatch || obj.corporateMeta) {
      return {
        schemaVersion: obj.schemaVersion || '1.0',
        source: obj.source || fallbackSource,
        corporateMeta: obj.corporateMeta || {},
        dataPatch: obj.dataPatch || {}
      };
    }
    if (obj.markets || obj.heroMatrix || obj.priorities) {
      return {
        schemaVersion: '1.0',
        source: fallbackSource,
        corporateMeta: {},
        dataPatch: obj
      };
    }
    throw new Error('Unrecognized JSON schema. Expected output from python/folio_exporter.py or a Folio DATA object.');
  }

  global.FolioPlugins = global.FolioPlugins || {};
  global.FolioPlugins.corporateCsvMapper = {
    id: 'corporate-csv-mapper',
    parseCsvToPayload: mapCorporateCsvToPayload
  };
  global.FolioPlugins.githubGistLoader = {
    id: 'github-gist-loader',
    load: loadFromGitHubUrl
  };
  global.FolioPlugins.pythonBridge = {
    id: 'python-pipeline-bridge',
    validate: validatePythonOrFolioJson
  };
})(window);
