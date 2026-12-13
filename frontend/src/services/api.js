import {
  analyzeTrafficClient, analyzeKeywordsClient, analyzeSocialClient,
  analyzeAudienceClient, runSiteAuditClient, getLiveKeywordSuggestions,
  getConnectorSummaryClient
} from './clientEngine';

function getApiBase() {
  if (typeof window !== 'undefined' && window.location) {
    if (window.location.port === '5173' || window.location.port === '3000') {
      return 'http://127.0.0.1:8000/api';
    }
  }
  return '/api';
}

// Remember "backend unreachable" briefly so standalone (Electron/Android)
// users don't pay a probe timeout on every single search. After the TTL a
// new probe is allowed through, so starting the backend mid-session is
// picked up automatically. HTTP error responses do NOT mark it down — those
// mean the backend is alive and the device engine is the right fallback.
let backendDownUntil = 0;
const BACKEND_DOWN_TTL_MS = 30000;

async function tryFetchBackend(endpoint, timeoutMs = 2500) {
  if (Date.now() < backendDownUntil) return null;
  let timer;
  try {
    const controller = new AbortController();
    timer = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(`${getApiBase()}${endpoint}`, {
      signal: controller.signal,
      headers: { 'Accept': 'application/json' }
    });
    clearTimeout(timer);

    if (res.ok) {
      backendDownUntil = 0;
      return await res.json();
    }
    // Non-OK: backend responded, so it is up — just fall back for this call.
    return null;
  } catch (err) {
    // Network failure / timeout: backend unreachable.
    clearTimeout(timer);
    backendDownUntil = Date.now() + BACKEND_DOWN_TTL_MS;
  }
  return null;
}

export async function checkBackendHealth() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1200);
    const rootBase = getApiBase().replace(/\/api$/, '');
    const res = await fetch(`${rootBase}/health`, {
      signal: controller.signal,
      headers: { 'Accept': 'application/json' }
    });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      return { isOnline: true, version: data.version || '1.2.0', status: 'connected' };
    }
  } catch (e) {
    // Backend offline - standalone device edge mode
  }
  return { isOnline: false, version: 'Local Device Engine', status: 'standalone' };
}

export async function fetchTraffic(domain) {
  const backendData = await tryFetchBackend(`/traffic/analyze?domain=${encodeURIComponent(domain)}`);
  if (backendData) return backendData;
  return await analyzeTrafficClient(domain);
}

export async function fetchKeywords(query, country = 'US') {
  const backendData = await tryFetchBackend(`/keywords/analyze?q=${encodeURIComponent(query)}&country=${encodeURIComponent(country)}`);
  if (backendData) return backendData;
  return await analyzeKeywordsClient(query, country);
}

export async function fetchKeywordSuggestions(query) {
  const backendData = await tryFetchBackend(`/keywords/suggestions?q=${encodeURIComponent(query)}`, 1200);
  if (backendData && Array.isArray(backendData) && backendData.length > 0) {
    return backendData;
  }
  return await getLiveKeywordSuggestions(query);
}

export async function fetchSocial(query) {
  const backendData = await tryFetchBackend(`/social/analyze?query=${encodeURIComponent(query)}`);
  if (backendData) return backendData;
  return await analyzeSocialClient(query);
}

export async function fetchVideoTags(videoIdOrUrl) {
  const backendData = await tryFetchBackend(`/social/video-tags?url=${encodeURIComponent(videoIdOrUrl)}`);
  if (backendData) return backendData;
  // The device engine cannot read a video's hidden tags, so never fabricate
  // a plausible-looking sample result — tell the user what is actually needed.
  throw new Error('Video tag inspection needs the Python backend engine, which is currently unreachable. Start the backend (port 8000) and try again.');
}

export async function fetchAudience(topic) {
  const backendData = await tryFetchBackend(`/audience/analyze?topic=${encodeURIComponent(topic)}`);
  if (backendData) return backendData;
  return await analyzeAudienceClient(topic);
}

export async function runSiteAudit(domain, maxPages = 20) {
  const backendData = await tryFetchBackend(`/audit/run?domain=${encodeURIComponent(domain)}&max_pages=${maxPages}`, 15000);
  if (backendData) return backendData;
  return await runSiteAuditClient(domain);
}

export async function fetchSiteAuditResults(domain) {
  const backendData = await tryFetchBackend(`/audit/results?domain=${encodeURIComponent(domain)}`);
  if (backendData) return backendData;
  return await runSiteAuditClient(domain);
}

// The backend connectors endpoints are multipart uploads
// (POST /connectors/gsc/upload, /connectors/ga4/upload) — send real FormData
// so the parsed data actually lands server-side instead of always failing
// over to the client parser.
async function uploadCsv(endpoint, csvText, domain, filename) {
  try {
    const form = new FormData();
    form.append('domain', domain);
    form.append('file', new Blob([csvText], { type: 'text/csv' }), filename);
    const res = await fetch(`${getApiBase()}/connectors/${endpoint}/upload`, {
      method: 'POST',
      body: form
    });
    if (res.ok) return await res.json();
  } catch (e) {}
  return null;
}

export async function uploadGscCsv(csvText, domain) {
  return uploadCsv('gsc', csvText, domain, 'gsc-export.csv');
}

export async function uploadGa4Csv(csvText, domain) {
  return uploadCsv('ga4', csvText, domain, 'ga4-export.csv');
}

export async function fetchConnectorSummary(domain) {
  const backendData = await tryFetchBackend(`/connectors/summary?domain=${encodeURIComponent(domain)}`);
  if (backendData) return backendData;
  return getConnectorSummaryClient(domain);
}

export async function fetchApiKeysStatus() {
  const backendData = await tryFetchBackend('/settings/keys');
  if (backendData) return backendData;
  return { has_dataforseo: false, has_ahrefs: false, has_crux: false };
}

export async function saveApiKeys(payload) {
  // Keys are stored ONLY by the backend. Silently reporting "saved" while
  // the backend is offline would discard the user's credentials without any
  // way to know — so failures must propagate to the caller.
  let res;
  try {
    res = await fetch(`${getApiBase()}/settings/keys`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
  } catch (e) {
    throw new Error('Backend engine unreachable — API keys cannot be saved while it is offline. Start the Python backend (port 8000) and try again.');
  }
  if (!res.ok) {
    throw new Error(`Backend rejected the keys (HTTP ${res.status}).`);
  }
  return await res.json();
}
