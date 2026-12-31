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
function cleanTracking(url, enabled) {
  if (!enabled) return url;
  try {
    const u=new URL(url);
    if (!['http:','https:'].includes(u.protocol) || u.username || u.password) return url;
    // Signed/authentication URLs are kept byte-for-byte; never alter signatures.
    const keys=[...u.searchParams.keys()];
    if(keys.some(k=>/^(?:x-amz-|x-goog-|sig(?:nature)?$|token$|code$|state$|samlresponse$)/i.test(k)))return url;
    const remove=keys.filter(k=>/^utm_(?:source|medium|campaign|term|content|id)$/i.test(k)||/^(?:fbclid|gclid|dclid|msclkid|yclid|mc_cid|mc_eid)$/i.test(k));
    if(!remove.length)return url;
    // Filter the original encoded pairs to avoid rewriting unrelated query data.
    const names=new Set(remove);u.search='?'+u.search.slice(1).split('&').filter(pair=>{try{return !names.has(decodeURIComponent(pair.split('=')[0].replaceAll('+',' ')))}catch{return true}}).join('&');
    return u.href;
  }catch{return url}
}
function requestHeaders(details,prefs) {
  const headers={...details.requestHeaders};
  if(prefs.doNotTrack)headers.DNT='1';
  if(prefs.globalPrivacyControl)headers['Sec-GPC']='1';
  const ref=Object.keys(headers).find(k=>k.toLowerCase()==='referer');
  if(ref&&prefs.referrerPolicy==='no-referrer')delete headers[ref];
  else if(ref&&prefs.referrerPolicy==='strict-origin'){
    try {const from=new URL(headers[ref]),to=new URL(details.url);if(from.protocol==='https:'&&to.protocol!=='https:')delete headers[ref];else if(from.origin!==to.origin)headers[ref]=from.origin+'/'}catch{delete headers[ref]}
  }
  if(!prefs.cookies||(!prefs.thirdPartyCookies&&thirdParty(details)))stripHeader(headers,'cookie');
  return headers;
}
const protectionPresets={
 standard:{protectionProfile:'standard',tracking:true,adblockEnabled:true,adblockLevel:'standard',cookies:true,thirdPartyCookies:false,globalPrivacyControl:true,referrerPolicy:'strict-origin',cleanTrackingParams:false,blockPopups:true,doNotTrack:true,httpsOnly:true,webRtcPolicy:'default_public_interface_only'},
 strict:{protectionProfile:'strict',tracking:true,adblockEnabled:true,adblockLevel:'maximum',cookies:true,thirdPartyCookies:false,globalPrivacyControl:true,referrerPolicy:'no-referrer',cleanTrackingParams:true,blockPopups:true,doNotTrack:true,httpsOnly:true,webRtcPolicy:'disable_non_proxied_udp'}
};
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
module.exports = { host, site, thirdParty, upgradeUrl, stripHeader, suspiciousUrl, blockedHost, proxyConfig, cleanTracking, requestHeaders, protectionPresets };
