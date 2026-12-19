(() => {
  try {
    const u = new URL(location.href);
    const bad = ["utm_source","utm_medium","utm_campaign","utm_term","utm_content","yclid","fbclid","gclid","igshid","_openstat","ysclid"];
    let changed = false;
    for (const k of bad) {
      if (u.searchParams.has(k)) { u.searchParams.delete(k); changed = true; }
    }
    if (changed) history.replaceState(history.state, "", u.toString());
  } catch {}
})();
