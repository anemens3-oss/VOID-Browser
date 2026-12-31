// New-tab widgets. The browser process owns running timers and persisted state.
const VoidWidgets = (() => {
  const W = VoidWidgetState;
  const names = {clock:"Часы", world:"Мировые часы", timer:"Таймер", stopwatch:"Секундомер", calendar:"Календарь", notes:"Заметки", weather:"Погода"};
  const escape = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  let state, signature = "", timerId, draft, noteTimer, weatherKey = "", weatherValue, weatherAt = 0, nativeWeatherAt = 0;
  const button = (action, text) => `<button type="button" data-w-action="${action}">${text}</button>`;
  const duration = ms => {
    const sec = Math.ceil(Math.max(0, ms) / 1000), h = Math.floor(sec / 3600);
    return (h ? h + ":" : "") + String(Math.floor(sec / 60) % 60).padStart(2,"0") + ":" + String(sec % 60).padStart(2,"0");
  };
  const swText = ms => {
    const sec = Math.floor(ms / 1000);
    return String(Math.floor(sec / 60)).padStart(2,"0") + ":" + String(sec % 60).padStart(2,"0");
  };
  const receive = result => { if (result) s.widgets = result; return result; };
  const patch = value => cmd("widgetUpdate", value).then(receive);
  const act = (action, value) => cmd("widgetAction", {action, value}).then(receive);
  let observedSurface, placementFrame = 0, expandedDock = false, dismissedDock = false, dockPage = 0;
  const placementObserver = new ResizeObserver(() => schedulePlacement());
  function schedulePlacement() {
    cancelAnimationFrame(placementFrame);
    placementFrame = requestAnimationFrame(placeDock);
  }
  function placeDock() {
    const surface = document.querySelector("#surface.landing"), dock = surface?.querySelector(".wDock");
    if (!dock) return;
    let toggle = surface.querySelector(".wDockToggle");
    if (!toggle) {
      toggle = document.createElement("button");
      toggle.type = "button"; toggle.className = "wDockToggle"; toggle.textContent = "Виджеты";
      toggle.addEventListener("click", () => { dismissedDock = false; expandedDock = true; schedulePlacement(); });
      surface.append(toggle);
    }
    dock.hidden = false; toggle.hidden = true;
    delete dock.dataset.overlay;
    dock.classList.remove("wSingle");
    dock.classList.remove("wPaged");
    dock.querySelector(".wPageNav")?.remove();
    const items = [...dock.querySelectorAll(".wItem")];
    items.forEach(item => item.classList.remove("wSelected", "wPageHidden"));
    const box = surface.getBoundingClientRect();
    const protectedRects = [...surface.querySelectorAll(".home form, .home button, .home a, .home input, .home time, .home .date, .home h1, .home h2, .voidWeather, .wSettingsButton")]
      .filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden")
      .map(e => e.getBoundingClientRect());
    const width = surface.clientWidth, height = surface.clientHeight, pad = 12;
    const positions = (w,h) => {
      const right = Math.max(pad,width-w-pad), bottom = Math.max(pad,height-h-40);
      const corners = [[right,pad],[pad,pad],[right,bottom],[pad,bottom]];
      if (dock.dataset.position === "left") [corners[0],corners[1]] = [corners[1],corners[0]];
      if (dock.dataset.position === "bottom") corners.unshift(corners.splice(2,1)[0]);
      return corners;
    };
    const free = (x,y,w,h) => !protectedRects.some(r =>
      box.left+x < r.right+4 && box.left+x+w > r.left-4 &&
      box.top+y < r.bottom+4 && box.top+y+h > r.top-4);
    const place = (el,x,y) => {
      el.style.inset = "auto";
      el.style.left = (x+surface.scrollLeft)+"px";
      el.style.top = (y+surface.scrollTop)+"px";
    };
    const w = dock.offsetWidth, h = dock.offsetHeight;
    if(dismissedDock){dock.hidden=true;toggle.hidden=false;const pos=positions(toggle.offsetWidth,toggle.offsetHeight).find(([x,y])=>free(x,y,toggle.offsetWidth,toggle.offsetHeight));place(toggle,...(pos||[pad,pad]));return;}
    const fullPosition = positions(w,h).find(([x,y])=>x+w<=width && y+h<=height && free(x,y,w,h));
    if (fullPosition) { place(dock,...fullPosition); expandedDock = false; return; }
    for (const capacity of [2, 1]) {
      if (items.length <= capacity) continue;
      dock.classList.add("wPaged");
      const ordered = [...items].sort((a,b) => Number(b.dataset.wKind === "weather") - Number(a.dataset.wKind === "weather"));
      const pages = Math.ceil(ordered.length / capacity);
      dockPage = Math.max(0, Math.min(dockPage, pages-1));
      const visible = new Set(ordered.slice(dockPage*capacity, (dockPage+1)*capacity));
      items.forEach(item => item.classList.toggle("wPageHidden", !visible.has(item)));
      dock.style.setProperty("--w-page-size", capacity);
      dock.classList.add("wSingle");
      const nav = document.createElement("div"); nav.className = "wPageNav";
      const control = (label, action) => {
        const b = document.createElement("button"); b.type = "button"; b.textContent = label;
        b.addEventListener("click", action); return b;
      };
      nav.append(control("‹",()=>{dockPage=(dockPage+pages-1)%pages;schedulePlacement();}),
        document.createTextNode((dockPage+1)+" / "+pages),
        control("›",()=>{dockPage=(dockPage+1)%pages;schedulePlacement();}),
        control("Закрыть",()=>{expandedDock=false;dismissedDock=true;schedulePlacement();}));
      dock.append(nav);
      const singleWidth = dock.offsetWidth, singleHeight = dock.offsetHeight;
      const pos = positions(singleWidth,singleHeight).find(([x,y])=>x+singleWidth<=width && y+singleHeight<=height && free(x,y,singleWidth,singleHeight));
      if (pos) {
        place(dock,...(pos || [pad,pad]));
        return;
      }
      if(expandedDock&&capacity===1&&singleWidth<=width-pad*2&&singleHeight<=height-pad*2){dock.dataset.overlay='true';place(dock,pad,pad);return;}
      dock.querySelector(".wPageNav")?.remove();
      dock.classList.remove("wSingle", "wPaged");
      items.forEach(item => item.classList.remove("wPageHidden"));
    }
    if (expandedDock) { place(dock,pad,pad); return; }
    dock.hidden = true; toggle.hidden = false;
    const pos = positions(toggle.offsetWidth,toggle.offsetHeight).find(([x,y])=>free(x,y,toggle.offsetWidth,toggle.offsetHeight));
    place(toggle,...(pos || [pad,pad]));
  }
  function flushNote() {
    clearTimeout(noteTimer);
    if (draft !== undefined) {
      const notes = draft;
      void patch({notes}).then(() => { if (draft === notes) draft = undefined; });
    }
  }
  function widget(kind, w) {
    let content = "";
    if (kind === "clock") content = w.clockStyle === "analog"
      ? '<div class="wAnalog" data-w-analog aria-label="Аналоговые часы"><i></i><b></b></div>'
      : `<div class="wClockFace ${w.horizontal?"wHorizontal":""}" data-style="${w.clockStyle}"><time data-w-time="local"></time>${p.date ? '<span data-w-date></span>' : ''}</div>`;
    if (kind === "world") content = w.zones.map(z => `<div class="wRow"><span>${escape(z.name)}</span><time data-w-time="${escape(z.zone)}"></time></div>`).join("") || "Добавьте город в настройках.";
    if (kind === "timer") content = `<div class="wValue" data-w-timer></div><div class="wActions">${button("timerStart","Пуск")}${button("timerPause","Пауза")}${button("timerReset","Сброс")}</div>
      <div class="wRow"><input type="number" min="1" max="1440" data-w-minutes aria-label="Минуты" value="${Math.round(w.timer.duration/60000)}">${button("timerSet","Задать")}${button("timer25","25 мин")}</div>`;
    if (kind === "stopwatch") content = `<div class="wValue" data-w-stopwatch></div><div class="wActions">${button("stopwatchStart","Пуск")}${button("stopwatchPause","Стоп")}${button("stopwatchReset","Сброс")}</div>`;
    if (kind === "calendar") content = '<div data-w-calendar></div>';
    if (kind === "notes") content = `<textarea data-w-note aria-label="Заметки" maxlength="20000" placeholder="Запишите мысль…">${escape(draft ?? w.notes)}</textarea>`;
    if (kind === "weather") content = '<div data-w-weather></div><div class="wActions">' + button("weatherSetup","Город") + button("weatherRetry","Обновить") + '</div>';
    return `<section class="wItem" data-w-kind="${kind}"><h3>${names[kind]}</h3>${content}</section>`;
  }
  function updateTime() {
    clearTimeout(timerId);
    if (!state || document.hidden || !document.querySelector("#surface.landing")) return;
    const now = new Date(), w = state;
    for (const el of document.querySelectorAll("[data-w-time]")) {
      try { el.textContent = W.clockText(now, el.dataset.wTime === "local" ? undefined : el.dataset.wTime, p.clock24); } catch {}
    }
    for (const el of document.querySelectorAll("[data-w-analog]")) {
      el.style.setProperty("--hour", (now.getHours() % 12 * 30 + now.getMinutes() / 2) + "deg");
      el.style.setProperty("--minute", now.getMinutes() * 6 + "deg");
    }
    for (const el of document.querySelectorAll("[data-w-date]")) el.textContent = now.toLocaleDateString("ru-RU", {weekday:"long", day:"numeric", month:"long"});
    const timer = document.querySelector("[data-w-timer]"), sw = document.querySelector("[data-w-stopwatch]");
    if (timer) timer.textContent = duration(W.remaining(w.timer));
    if (sw) sw.textContent = swText(W.elapsed(w.stopwatch));
    const calendar = document.querySelector("[data-w-calendar]");
    if (calendar) {
      const day = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
      day.setUTCDate(day.getUTCDate() + 4 - (day.getUTCDay() || 7));
      const week = Math.ceil(((day - Date.UTC(day.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
      calendar.textContent = now.toLocaleDateString("ru-RU", {weekday:"long", day:"numeric", month:"long"}) + " · неделя " + week;
    }
    const fast = (timer && w.timer.status === "running") || (sw && !!w.stopwatch.started);
    if (!document.querySelector("[data-w-time],[data-w-analog],[data-w-timer],[data-w-stopwatch],[data-w-calendar],[data-w-date]")) return;
    timerId = setTimeout(updateTime, fast ? 1000 : 15000);
  }
  async function weather() {
    const el = document.querySelector("[data-w-weather]");
    if (!el) return;
    const key = p.weatherCity + "|" + p.weatherUnit;
    const show = value => {
      const target = document.querySelector("[data-w-weather]");
      if (target) target.textContent = value?.error || (value ? value.city + " · " + value.temperature + "°" + p.weatherUnit + " · " + value.description + (value.stale ? " · сохранено" : "") : "Проверяем погоду…");
    };
    if (!p.weatherCity) return show({error:"Выберите город"});
    if (key === weatherKey && Date.now() - weatherAt < 900000) return show(weatherValue);
    weatherKey = key; weatherAt = Date.now(); show(null);
    const value = await cmd("weather");
    if (weatherKey !== key) return;
    weatherValue = value; show(value);
  }
  function refreshWeather() {
    if (document.hidden || !p?.weather || !document.querySelector("#surface.landing")) return;
    if (document.querySelector("[data-w-weather]")) void weather();
    const native = document.querySelector("#weather");
    if (native && Date.now() - nativeWeatherAt >= 900000) {
      nativeWeatherAt = Date.now();
      void weatherNow();
    }
  }
  function mount() {
    state = s.widgets || W.defaults();
    const surface = document.querySelector("#surface.landing");
    if (surface !== observedSurface) {
      placementObserver.disconnect(); observedSurface = surface;
      if (surface) placementObserver.observe(surface);
    }
    if (!surface) { clearTimeout(timerId); flushNote(); signature = ""; return; }
    const existing = surface.querySelector(".wDock");
    const nativeClock = !!surface.querySelector("#time, .clockWidget");
    const nativeWeather = !!surface.querySelector("#weather, .voidWeatherSetup");
    const enabled = k => k === "clock" ? p.clock : k === "weather" ? p.weather : state.enabled[k];
    const kinds = state.order.filter(k => enabled(k) && !(k === "clock" && nativeClock) && !(k === "weather" && nativeWeather));
    surface.classList.toggle("wDockNative", state.dockNative);
    const kindsToShow = state.dockNative ? state.order.filter(enabled) : kinds;
    const sig = JSON.stringify([state, p.clock, p.weather, kindsToShow]);
    if (surface.querySelector(".wSettingsButton") && sig === signature) { schedulePlacement(); return updateTime(); }
    if (document.activeElement?.matches("[data-w-note]") && existing) { updateTime(); return; }
    signature = sig;
    existing?.remove(); surface.querySelector(".wSettingsButton")?.remove();
    surface.querySelector(".wDockToggle")?.remove();
    const clock = surface.querySelector(".clockWidget");
    const edgeClock = surface.querySelector(".edgeClock");
    surface.style.setProperty("--w-scale", state.scale / 100);
    surface.style.setProperty("--w-opacity", state.opacity / 100);
    surface.style.setProperty("--w-clock-color", state.clockColor);
    surface.style.setProperty("--w-bg", state.background);
    surface.classList.toggle("wClearFill", !state.fill);
    surface.classList.toggle("wCustomFill", state.background !== W.defaults().background);
    if (edgeClock) {
      edgeClock.style.color = state.clockColor;
      if (state.clockStyle === "analog") edgeClock.innerHTML = '<div class="wAnalog" data-w-analog aria-label="Аналоговые часы"><i></i><b></b></div>';
      else if (!edgeClock.querySelector("#time")) { edgeClock.innerHTML = '<time id="time"></time>'; tick(); }
    }
    if (clock) {
      clock.style.setProperty("--w-clock-color", state.clockColor);
      clock.dataset.wStyle = state.clockStyle;
      clock.classList.toggle("wHorizontal", state.horizontal);
      if (state.clockStyle === "analog") clock.innerHTML = '<div class="wAnalog" data-w-analog aria-label="Аналоговые часы"><i></i><b></b></div>';
      else if (!clock.querySelector("#time")) {
        clock.innerHTML = '<time id="time"></time>' + (p.date ? '<div class="date" id="date"></div>' : '');
        tick();
      }
    }
    if (kindsToShow.length) {
      const dock = document.createElement("aside");
      dock.className = "wDock";
      dock.dataset.position = state.position;
      dock.classList.toggle("wNoFill", !state.fill);
      dock.classList.toggle("wMotion", state.animations && p.motion && !p.ecoMode && !p.reducedMotion && !p.gameMode);
      dock.style.setProperty("--w-scale", state.scale / 100);
      dock.style.setProperty("--w-opacity", state.opacity / 100);
      dock.style.setProperty("--w-bg", state.background);
      dock.style.setProperty("--w-clock-color", state.clockColor);
      dock.innerHTML = kindsToShow.map(k => widget(k, state)).join("");
      surface.append(dock);
      schedulePlacement();
    }
    const settings = document.createElement("button");
    settings.type = "button"; settings.className = "wSettingsButton"; settings.dataset.wAction = "settings";
    settings.textContent = "Виджеты"; settings.setAttribute("aria-label", "Настроить виджеты");
    surface.append(settings);
    updateTime(); void weather();
  }
  function settings() {
    if (document.querySelector("#widgetSettings")) return;
    const d = document.createElement("dialog"); d.id = "widgetSettings"; d.className = "wDialog";
    function render() {
      const w = s.widgets || W.defaults();
      const check = (key, label, on) => `<label><span>${label}</span><input type="checkbox" data-w-pref="${key}" ${on ? "checked" : ""}></label>`;
      const select = (key, label, values) => `<label><span>${label}</span><select data-w-pref="${key}">${values.map(([v,n])=>`<option value="${v}" ${w[key]===v?"selected":""}>${n}</option>`).join("")}</select></label>`;
      d.innerHTML = `<header><h2>Виджеты новой вкладки</h2>${button("close","Закрыть")}</header>
        <div class="wFields">${W.kinds.map(k=>check(k,names[k],k==="clock"?p.clock:k==="weather"?p.weather:w.enabled[k])).join("")}
        ${select("clockStyle","Стиль часов",[["digital","Цифровые"],["compact","Компактные"],["analog","Стрелочные"]])}
        ${check("horizontal","Дата рядом с часами",w.horizontal)}
        ${check("dockNative","Разместить часы и погоду в панели",w.dockNative)}
        <label><span>Цвет часов</span><input type="color" data-w-pref="clockColor" value="${w.clockColor}"></label>
        <label><span>Город для погоды</span><input data-w-pref="weatherCity" value="${escape(p.weatherCity)}" maxlength="60"></label>
        ${select("position","Расположение панели",[["left","Слева"],["right","Справа"],["bottom","Снизу"]])}
        <label><span>Масштаб</span><input type="range" min="75" max="130" data-w-pref="scale" value="${w.scale}"></label>
        <label><span>Непрозрачность</span><input type="range" min="25" max="100" data-w-pref="opacity" value="${w.opacity}"></label>
        ${check("fill","Заливка фона",w.fill)}<label><span>Цвет фона</span><input type="color" data-w-pref="background" value="${w.background}"></label>
        ${check("animations","Анимации панели",w.animations)}
        <h3>Порядок</h3>${w.order.map((k,i)=>`<div class="wRow"><span>${names[k]}</span><button type="button" data-w-move="${i}" ${i===0?"disabled":""}>Выше</button></div>`).join("")}
        <h3>Мировые часы</h3><div>${w.zones.map((z,i)=>`<div class="wRow"><span>${escape(z.name)} · ${escape(z.zone)}</span><button type="button" data-w-remove="${i}">Удалить</button></div>`).join("")}</div>
        <label><span>Название города</span><input id="wZoneName" maxlength="48"></label>
        <label><span>Часовой пояс</span><input id="wZone" list="wZones" placeholder="Europe/Berlin"><datalist id="wZones">${W.zones.map(z=>`<option value="${escape(z)}"></option>`).join("")}</datalist></label>
        ${button("addZone","Добавить город")}<p id="wError" role="status"></p></div>`;
    }
    render(); document.body.append(d); d.showModal();
    d.onclose = () => d.remove();
    d.onchange = async e => {
      const el = e.target, key = el.dataset.wPref;
      if (!key) return;
      const value = el.type === "checkbox" ? el.checked : el.type === "range" ? +el.value : el.value;
      if (key === "clock" || key === "weather" || key === "weatherCity") await cmd("prefs", {[key]:value, ...(key==="weatherCity" && value ? {weather:true} : {})});
      else if (W.kinds.includes(key)) await patch({enabled:{[key]:value}});
      else await patch({[key]:value});
    };
    d.onclick = async e => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.wAction === "close") return d.close();
      const w = s.widgets || W.defaults();
      if (b.dataset.wMove !== undefined) {
        const order = [...w.order], i = +b.dataset.wMove;
        if (i > 0) [order[i-1],order[i]] = [order[i],order[i-1]];
        await patch({order}); render();
      } else if (b.dataset.wRemove !== undefined) { await patch({zones:w.zones.filter((_,i)=>i!==+b.dataset.wRemove)}); render(); }
      else if (b.dataset.wAction === "addZone") {
        const zone = d.querySelector("#wZone").value, name = d.querySelector("#wZoneName").value.trim() || zone.split("/").pop()?.replaceAll("_"," ");
        if (!W.zones.includes(zone) || w.zones.length >= 12) { d.querySelector("#wError").textContent = "Выберите часовой пояс из списка (до 12)."; return; }
        await patch({zones:[...w.zones,{name,zone}]}); render();
      }
    };
  }
  document.addEventListener("click", async e => {
    const b = e.target.closest("[data-w-action]"); if (!b || b.closest("dialog")) return;
    const action = b.dataset.wAction;
    if (action === "settings") settings();
    else if (action === "weatherSetup") settings();
    else if (action === "weatherRetry") { weatherAt = 0; void weather(); }
    else if (action === "timerSet" || action === "timer25") {
      const minutes = action === "timer25" ? 25 : Number(b.closest(".wItem")?.querySelector("[data-w-minutes]")?.value);
      if (Number.isFinite(minutes) && minutes >= 1 && minutes <= 1440) {
        await act("timerDuration", minutes * 60000);
        if (action === "timer25") await act("timerStart");
      }
    }
    else void act(action);
  });
  document.addEventListener("input", e => {
    if (!e.target.matches("[data-w-note]")) return;
    draft = e.target.value; clearTimeout(noteTimer); noteTimer = setTimeout(flushNote, 250);
  });
  document.addEventListener("focusout", e => { if (e.target.matches("[data-w-note]")) flushNote(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) flushNote(); else { updateTime(); void weather(); } });
  setInterval(refreshWeather, 60000);
  window.addEventListener("beforeunload", flushNote);
  return {mount, settings};
})();
