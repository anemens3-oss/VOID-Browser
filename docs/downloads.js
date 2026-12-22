const repo = "https://github.com/anemens3-oss/VOID-Browser";
const platforms = [
  ["Windows PC","Windows x64",n=>/\.exe$/i.test(n)],
  ["Android","Android 8+ · смартфоны и планшеты",n=>/android.*mobile.*\.apk$/i.test(n)],
  ["Android TV","Android TV · управление пультом",n=>/android.*tv.*\.apk$/i.test(n)],
  ["Linux","Linux x64 · AppImage / DEB",n=>/\.(AppImage|deb)$/i.test(n)],
  ["iOS","В разработке",()=>false]
];
const root=document.querySelector("#platforms"),status=document.querySelector("#status");
function render(release) {
  root.replaceChildren();
  for (const [name,description,match] of platforms) {
    const card=document.createElement("article"),title=document.createElement("h2"),info=document.createElement("p");
    title.textContent=name;info.textContent=description;card.append(title,info);
    const files=(release?.assets || []).filter(a=>a.size>0 && match(a.name) &&
      a.browser_download_url?.startsWith(repo+"/releases/download/"));
    if (!files.length) { const note=document.createElement("small");note.textContent=name==="iOS"?"В разработке":"Нет опубликованной сборки";card.append(note); }
    for (const a of files) {
      const link=document.createElement("a");
      link.href=a.browser_download_url;
      link.textContent=a.name+" · "+(a.size/1048576).toFixed(1)+" МиБ";
      card.append(link);
    }
    root.append(card);
  }
}
render(null);
fetch("https://api.github.com/repos/anemens3-oss/VOID-Browser/releases?per_page=30")
  .then(r=>{if(!r.ok)throw Error();return r.json();})
  .then(releases=>{
    const r=releases.find(x=>!x.draft && !x.prerelease && x.assets?.some(a=>a.size>0))
      || releases.find(x=>!x.draft && x.assets?.some(a=>a.size>0));
    render(r);
    status.textContent=r ? "Версия "+r.tag_name+" · "+new Date(r.published_at).toLocaleDateString("ru-RU") : "Опубликованных сборок пока нет.";
  }).catch(()=>{status.textContent="Не удалось получить данные GitHub. Откройте список выпусков ниже.";});
