import * as assert from 'assert';
import {
  normalizeUrlsInText,
  resolveDiscoveryTargetUrl,
  sanitizeTargetUrl,
} from './discovery-url';

const clean = 'https://qaplayground.com/practice/radio-checkbox';
const smartLink = `${clean}|${clean}|smart-link]`;

assert.strictEqual(sanitizeTargetUrl(smartLink), clean);
assert.strictEqual(sanitizeTargetUrl(`[${smartLink}`), clean);
assert.strictEqual(sanitizeTargetUrl(`<a href="${clean}">Radio practice</a>`), clean);
assert.strictEqual(sanitizeTargetUrl(`{"targetUrl":"${clean}"}`), clean);
assert.strictEqual(normalizeUrlsInText(`Target: ${smartLink}`), `Target: ${clean}`);
assert.strictEqual(resolveDiscoveryTargetUrl({
  descriptionText: `Validation target: ${smartLink}`,
}), clean);
assert.strictEqual(resolveDiscoveryTargetUrl({
  requirementsArtifact: `Target URL: ${smartLink}`,
}), clean);
assert.strictEqual(resolveDiscoveryTargetUrl({
  descriptionAdf: {
    type: 'doc', content: [{ type: 'text', text: 'Open practice', marks: [{ type: 'link', attrs: { href: smartLink } }] }],
  },
}), clean);
assert.strictEqual(resolveDiscoveryTargetUrl({
  storyMetadata: { targetUrl: smartLink },
}), clean);

console.log('Discovery URL sanitization tests passed.');
