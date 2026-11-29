type UrlSource = unknown;

const URL_CANDIDATE = /https?:\/\/[^\s<>"'`|)\]]+/i;

function decodeHtml(value: string): string {
  return value
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

export function sanitizeTargetUrl(value: string): string {
  let candidate = decodeHtml(value.trim());
  const anchorHref = candidate.match(/<a\b[^>]*\bhref\s*=\s*(["'])(.*?)\1/i)?.[2];
  if (anchorHref) candidate = anchorHref;

  // Jira exports smart links as URL|URL|smart-link; keep the first URL and discard metadata.
  candidate = candidate.replace(/^\s*\[?\s*/, '');
  const match = candidate.match(URL_CANDIDATE);
  if (!match) return '';
  candidate = match[0].replace(/[.,;:!?]+$/, '');

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    if (!parsed.hostname || parsed.username || parsed.password) return '';
    return parsed.toString().replace(/\/$/, parsed.pathname === '/' && !parsed.search && !parsed.hash ? '' : '/');
  } catch {
    return '';
  }
}

export function normalizeUrlsInText(value: string): string {
  return value
    .replace(/<a\b[^>]*\bhref\s*=\s*(["'])(.*?)\1[^>]*>[\s\S]*?<\/a>/gi, (_all, _quote: string, href: string) => sanitizeTargetUrl(href))
    .replace(/\[?(https?:\/\/[^|\s\]]+)\|https?:\/\/[^|\s\]]+\|smart-link\]?/gi, (_all, url: string) => sanitizeTargetUrl(url))
    .replace(/\|smart-link\]?/gi, '')
    .replace(/&amp;/gi, '&');
}

function urlsFromMetadata(value: UrlSource, found: string[], seen: Set<object>): void {
  if (!value || typeof value !== 'object' || seen.has(value as object)) return;
  seen.add(value as object);
  if (Array.isArray(value)) {
    for (const entry of value) urlsFromMetadata(entry, found, seen);
    return;
  }
  const record = value as Record<string, unknown>;
  for (const key of ['url', 'href', 'targetUrl', 'targetURL']) {
    const candidate = record[key];
    if (typeof candidate === 'string') {
      const clean = sanitizeTargetUrl(candidate);
      if (clean) found.push(clean);
    }
  }
  if (record.type === 'text' && typeof record.text === 'string') {
    const clean = sanitizeTargetUrl(record.text);
    if (clean) found.push(clean);
  }
  for (const child of Object.values(record)) urlsFromMetadata(child, found, seen);
}

function metadataTargetUrl(metadata: UrlSource): string {
  const found: string[] = [];
  urlsFromMetadata(metadata, found, new Set<object>());
  return found[0] || '';
}

function targetFromRequirements(requirements: string): string {
  const targetLine = requirements.match(/^\s*(?:[-*]\s*)?Target\s*URL\s*:\s*(.+)$/im)?.[1];
  return sanitizeTargetUrl(targetLine || requirements);
}

export function resolveDiscoveryTargetUrl(options: {
  descriptionText?: string;
  descriptionAdf?: unknown;
  requirementsArtifact?: string;
  storyMetadata?: unknown;
}): string {
  const adfUrl = metadataTargetUrl(options.descriptionAdf);
  if (adfUrl) return adfUrl;
  const descriptionUrl = sanitizeTargetUrl(options.descriptionText || '');
  if (descriptionUrl) return descriptionUrl;
  const artifactUrl = targetFromRequirements(options.requirementsArtifact || '');
  if (artifactUrl) return artifactUrl;
  return metadataTargetUrl(options.storyMetadata);
}
