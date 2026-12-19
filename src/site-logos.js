/* Built-in crisp vector SVG logos for popular sites + real cached favicon support.
 * Ensures bookmarks, history rows & start-page shortcuts show real logos instead of bare letters. */
const SITE_LOGO_SVGS = {
  "wikipedia.org": {
    bg: "#f4f4f6",
    fg: "#1a1a1d",
    svg: '<svg viewBox="0 0 24 24" fill="#1a1a1d"><path d="M12.09 4.5 9.1 11.4 7.05 6.32c-.27-.67-.48-.97-1.15-1.08V4.5h4.32v.74c-.6.06-.82.3-.56.96l1.24 3.06 1.54-3.4c.18-.4-.03-.58-.63-.62V4.5h3.55v.74c-.62.08-.85.33-1.15 1l-.96 2.18 2.4 5.9 2.45-6.1c.26-.64.08-.9-.6-.98V4.5h3.75v.74c-.6.12-.86.4-1.16 1.13L15.1 19.5h-.92l-2.18-5.32L9.75 19.5h-.9L4.2 6.37C3.89 5.6 3.63 5.34 3 5.24V4.5h4.24v.74c-.57.06-.78.28-.53.9l2.7 7.12 1.3-3.1-1.3-3.2c-.26-.6-.5-.82-1.08-.9V4.5h3.76z"/></svg>',
  },
  "github.com": {
    bg: "#161b22",
    fg: "#ffffff",
    svg: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2A10 10 0 0 0 8.84 21.5c.5.08.66-.23.66-.5v-1.69c-2.77.6-3.36-1.34-3.36-1.34-.46-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.87 1.52 2.34 1.07 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.92 0-1.11.38-2 1.03-2.71-.1-.25-.45-1.29.1-2.64 0 0 .84-.27 2.75 1.02.79-.22 1.65-.33 2.5-.33.85 0 1.71.11 2.5.33 1.91-1.29 2.75-1.02 2.75-1.02.55 1.35.2 2.39.1 2.64.65.71 1.03 1.6 1.03 2.71 0 3.82-2.34 4.66-4.57 4.91.36.31.69.92.69 1.85V21c0 .27.16.59.67.5A10 10 0 0 0 12 2z"/></svg>',
  },
  "youtube.com": {
    bg: "#ff0033",
    fg: "#ffffff",
    svg: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21.58 7.19a2.5 2.5 0 0 0-1.76-1.77C18.25 5 12 5 12 5s-6.25 0-7.82.42A2.5 2.5 0 0 0 2.42 7.2 26 26 0 0 0 2 12a26 26 0 0 0 .42 4.81 2.5 2.5 0 0 0 1.76 1.77C5.75 19 12 19 12 19s6.25 0 7.82-.42a2.5 2.5 0 0 0 1.76-1.77A26 26 0 0 0 22 12a26 26 0 0 0-.42-4.81zM10 15V9l5.2 3L10 15z"/></svg>',
  },
  "music.youtube.com": {
    bg: "#ff0033",
    fg: "#ffffff",
    svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.5"/><polygon points="10.5,9.5 15,12 10.5,14.5" fill="currentColor" stroke="none"/></svg>',
  },
  "reddit.com": {
    bg: "#ff4500",
    fg: "#ffffff",
    svg: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm5.93 11.44a2.34 2.34 0 0 1-.82 1.63c-1.15 1.15-3 1.78-5.11 1.78s-4-.63-5.11-1.78a2.34 2.34 0 0 1-.82-1.63 1.66 1.66 0 0 1 1.16-1.57 6.82 6.82 0 0 1 3.77-1.11l.74-3.48a.36.36 0 0 1 .42-.28l2.43.52a1.15 1.15 0 1 1-.16.71l-2.1-.45-.63 2.95a6.77 6.77 0 0 1 3.63 1.1 1.66 1.66 0 0 1 1.16 1.61zM9.2 13.1a1 1 0 1 0 1 1 1 1 0 0 0-1-1zm5.6 0a1 1 0 1 0 1 1 1 1 0 0 0-1-1zm-5.1 3a3.7 3.7 0 0 0 4.6 0 .35.35 0 0 0-.47-.52 3 3 0 0 1-3.66 0 .35.35 0 0 0-.47.52z"/></svg>',
  },
  "developer.mozilla.org": {
    bg: "#1b1b1d",
    fg: "#83d0f2",
    svg: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M9.4 4 3 20h2.5L11.9 4H9.4zm5.2 0L8.2 20h2.5l6.4-16h-2.5zm4.6 0-3.2 8 1.9 1.1L21 4h-1.8z"/></svg>',
  },
  "stackoverflow.com": {
    bg: "#f48024",
    fg: "#ffffff",
    svg: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M17.3 18.8v-4.2h1.4v5.6H5.3v-5.6h1.4v4.2h10.6zM8.1 16.9h7v-1.4h-7v1.4zm.3-3.1 6.8 1.4.3-1.4-6.8-1.4-.3 1.4zm.9-3.2 6.3 2.9.6-1.3-6.3-2.9-.6 1.3zm1.8-3 5.3 4.4.9-1.1-5.3-4.4-.9 1.1zm3.4-3.3-1.1.8 4.1 5.6 1.1-.8-4.1-5.6z"/></svg>',
  },
  "google.com": {
    bg: "#ffffff",
    fg: "#4285f4",
    svg: '<svg viewBox="0 0 24 24"><path fill="#4285F4" d="M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.9h5.5a4.7 4.7 0 0 1-2 3.1v2.6h3.3c1.9-1.8 3-4.4 3-7.6z"/><path fill="#34A853" d="M12 22c2.7 0 5-.9 6.7-2.4l-3.3-2.6c-.9.6-2.1 1-3.4 1-2.6 0-4.9-1.8-5.7-4.2H2.9v2.6A10 10 0 0 0 12 22z"/><path fill="#FBBC05" d="M6.3 13.8A6 6 0 0 1 6 12c0-.6.1-1.2.3-1.8V7.6H2.9a10 10 0 0 0 0 8.8l3.4-2.6z"/><path fill="#EA4335" d="M12 6c1.5 0 2.8.5 3.9 1.5l2.9-2.9A10 10 0 0 0 2.9 7.6l3.4 2.6C7.1 7.8 9.4 6 12 6z"/></svg>',
  },
  "yandex.ru": {
    bg: "#fc3f1d",
    fg: "#ffffff",
    svg: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13.5 20h2.3V4h-3.4c-3.4 0-5.2 1.8-5.2 4.4 0 2.1 1 3.4 2.7 4.5L6.5 20H9l3.7-6.8-1-.7c-1.4-1-2.2-1.8-2.2-3.4 0-1.5 1-2.6 3-2.6h1V20z"/></svg>',
  },
  "vk.com": {
    bg: "#0077ff",
    fg: "#ffffff",
    svg: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13.16 17.5c-5.47 0-8.6-3.75-8.73-10h2.74c.09 4.58 2.1 6.52 3.7 6.92V7.5h2.58v3.95c1.57-.17 3.22-1.97 3.78-3.95h2.58a7.63 7.63 0 0 1-3.51 4.97 7.89 7.89 0 0 1 4.12 5.03h-2.84a4.93 4.93 0 0 0-4.13-3.56v3.56h-.29z"/></svg>',
  },
  "t.me": {
    bg: "#26a5e4",
    fg: "#ffffff",
    svg: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M20.6 4.4 3.5 11a1.1 1.1 0 0 0 .1 2.1l4.4 1.4 1.7 5.2a.8.8 0 0 0 1.3.3l2.4-2.1 4.4 3.2a1 1 0 0 0 1.6-.6l2.6-14.9a1 1 0 0 0-1.4-1.2zM9.2 14l8.3-5.2-6.8 6.5-.3 3-1.2-4.3z"/></svg>',
  },
  "mozilla.org": {
    bg: "#000000",
    fg: "#ffffff",
    svg: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 18V6h3.2l2.2 6.8L11.6 6h3.3l2.1 6.8L19.1 6H21v12h-2.4v-7l-2.1 7h-2l-2.1-7v7H9.9L7.8 11v7H4z"/></svg>',
  },
  "firefox.com": {
    bg: "#ff6611",
    fg: "#ffffff",
    svg: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm0 16a6 6 0 0 1-5.2-9c1 .5 1.8 1.5 2 2.7a3.2 3.2 0 1 0 4.5-4.3 6 6 0 0 1-1.3 10.6z"/></svg>',
  },
  "booking.com": {
    bg: "#003580",
    fg: "#ffffff",
    svg: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h6.5a4 4 0 0 1 2.4 7.2A4.2 4.2 0 0 1 13 20H6V5zm3.3 6h2.7a1.7 1.7 0 0 0 0-3.4H9.3V11zm0 6.2h3.2a1.9 1.9 0 0 0 0-3.8H9.3v3.8z"/></svg>',
  },
  "twitch.tv": {
    bg: "#9146ff",
    fg: "#ffffff",
    svg: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 3h17v11l-5 5h-4l-3 3H7v-3H4V3zm2 2v11h4v3l3-3h4l2-2V5H6zm9 3h2v5h-2V8zm-5 0h2v5h-2V8z"/></svg>',
  },
  "spotify.com": {
    bg: "#1db954",
    fg: "#000000",
    svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 9.5c4-1.2 8.5-.9 12.2 1"/><path d="M7 13c3.3-1 7-.7 10 .8"/><path d="M8.5 16.3c2.5-.7 5.2-.5 7.5.6"/></svg>',
  },
  "chatgpt.com": {
    bg: "#10a37f",
    fg: "#ffffff",
    svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8"/><path d="M12 4v8l6 3.5M6 15.5l6-3.5"/></svg>',
  },
  "openai.com": {
    bg: "#111111",
    fg: "#ffffff",
    svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8"/><path d="M12 4v8l6 3.5M6 15.5l6-3.5"/></svg>',
  },
  "discord.com": {
    bg: "#5865f2",
    fg: "#ffffff",
    svg: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19.5 6.3a15 15 0 0 0-3.7-1.2l-.2.4a13 13 0 0 1 2.9 1.3 12 12 0 0 0-13 0 13 13 0 0 1 2.9-1.3l-.2-.4a15 15 0 0 0-3.7 1.2C2.3 9.7 1.8 13 2 16.3a15 15 0 0 0 4.6 2.3l.9-1.5a9.7 9.7 0 0 1-1.5-.7l.3-.3a10.6 10.6 0 0 0 9.4 0l.3.3a9.7 9.7 0 0 1-1.5.7l.9 1.5a15 15 0 0 0 4.6-2.3c.3-3.8-.5-7.1-2.5-10zM9.2 14.3a1.6 1.6 0 1 1 0-3.2 1.6 1.6 0 0 1 0 3.2zm5.6 0a1.6 1.6 0 1 1 0-3.2 1.6 1.6 0 0 1 0 3.2z"/></svg>',
  },
};

const UNIVERSAL_GLOBE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8M12 3a13.5 13.5 0 0 1 0 18M12 3a13.5 13.5 0 0 0 0 18"/></svg>';

function siteLogoData(item) {
  if (item?.favicon) return { type: "img", src: item.favicon };
  try {
    const host = new URL(item.url).hostname.replace(/^www\./i, "").toLowerCase();
    for (const [key, val] of Object.entries(SITE_LOGO_SVGS)) {
      if (host === key || host.endsWith("." + key)) {
        return { type: "svg", ...val };
      }
    }
  } catch {}
  return { type: "globe" };
}

function renderSiteLogo(item, cls = "siteLogo") {
  const data = siteLogoData(item);
  if (data.type === "img") {
    return `<span class="${cls} siteLogoImg"><img src="${esc(data.src)}" alt=""></span>`;
  }
  if (data.type === "svg") {
    return `<span class="${cls} siteLogoSvg" style="background:${data.bg};color:${data.fg}">${data.svg}</span>`;
  }
  return `<span class="${cls} siteLogoSvg siteLogoGlobe" style="background:rgba(255,255,255,0.09);color:var(--muted)">${UNIVERSAL_GLOBE_SVG}</span>`;
}
