const { getDomain } = require('tldts-experimental');

function host(url) {
  try { return new URL(url).hostname.toLowerCase(); } catch { return ''; }
}
function site(url) {
  const h = host(url);
  return h ? getDomain(h, { allowPrivateDomains: true }) || h : '';
}
function thirdParty(details) {
  if (details.resourceType === 'mainFrame') return false;
  let top;
  try { top = details.webContents?.getURL?.(); } catch {}
  top ||= details.referrer || details.initiator;
  const topSite = site(top), targetSite = site(details.url);
  return !!topSite && !!targetSite && topSite !== targetSite;
}
function upgradeUrl(url, enabled) {
  if (!enabled) return url;
  try {
    const u = new URL(url);
    if (u.protocol === 'http:' && !/^(localhost|127(?:\.\d+){3}|\[::1\])$/i.test(u.hostname) && !u.hostname.endsWith('.localhost')) {
      u.protocol = 'https:';
      return u.href;
    }
  } catch {}
  return url;
}
function stripHeader(headers, name) {
  for (const key of Object.keys(headers || {})) if (key.toLowerCase() === name) delete headers[key];
}
function suspiciousUrl(url) {
  try {
    const u = new URL(url);
    return !!(u.username || u.password || u.hostname.split('.').some(p => p.startsWith('xn--')));
  } catch { return false; }
}
function blockedHost(url, list) {
  if (!list) return false;
  const h = host(url);
  return !!h && String(list || '').split(/[\s,;]+/).some(entry => {
    const domain = entry.toLowerCase().replace(/^\*\./, '').replace(/\.$/, '');
    return /^[a-z0-9.-]+$/.test(domain) && (h === domain || h.endsWith('.' + domain));
  });
}
function proxyConfig(mode, address) {
  if (mode !== 'custom') return { mode: mode === 'direct' ? 'direct' : 'system' };
  try {
    const u = new URL(address);
    if (!['http:', 'https:', 'socks5:'].includes(u.protocol) || !u.hostname || !u.port || u.username || u.password || !['', '/'].includes(u.pathname) || u.search || u.hash) return null;
    return { mode: 'fixed_servers', proxyRules: u.protocol + '//' + u.host };
  } catch { return null; }
}
module.exports = { host, site, thirdParty, upgradeUrl, stripHeader, suspiciousUrl, blockedHost, proxyConfig };
