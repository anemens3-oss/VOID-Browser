const TOOLS = [
 ["media","Media Catcher","Доступные прямые медиафайлы без DRM."],
 ["search","Search Filter","Блокировка и выделение доменов в поиске."],
 ["cookies","Cookie Cleaner","Явное отклонение необязательных cookie."],
 ["qr","QR Studio","Локальные QR из текста, изображений и видеокадров."],
 ["privacy","Auto Privacy Cleaner","Очистка выбранных данных по расписанию."],
 ["youtube","YouTube Focus","Скрытие Shorts без изменения обычных видео."],
 ["images","Image Preview","Увеличение изображений при наведении."],
 ["gestures","Mouse Gestures","Alt + перетаскивание для навигации."],
 ["ocr","Smart OCR","Локальное распознавание eng/rus/ukr."],
 ["text","Quick Text","Текстовые сниппеты с подстановкой по пробелу."],
 ["newtab","Smart New Tab","Закладки, приложения, заметки и часы."],
 ["dividers","Bookmark Dividers","Настоящие разделители Firefox bookmarks toolbar."],
 ["zoom","Area Zoom","Локальное увеличение выделенного участка."],
 ["links","Link Preview","Изолированный текстовый предпросмотр без авторизации."],
 ["font","Font Control","Выбранный системный шрифт на разрешённых сайтах."]
];
const DEFAULTS = {
 media:{types:["video","audio","image"],limit:100},
 search:{blocked:[],highlighted:[]},cookies:{},
 qr:{},privacy:{minutes:60,history:false,cache:false,cookies:false,formData:false},
 youtube:{},images:{delay:180},gestures:{threshold:40},
 ocr:{language:"eng+rus+ukr"},text:{snippets:[{trigger:";hello",text:"Здравствуйте!"}]},
 newtab:{apps:[{title:"Wikipedia",url:"https://www.wikipedia.org/"}],showClock:true},
 dividers:{},zoom:{scale:2},links:{maxCharacters:12000},font:{family:"Arial"}
};
const PERMISSIONS={media:["downloads","cookies"],privacy:["browsingData"],newtab:["tabs","bookmarks"],dividers:["bookmarks"],qr:["nativeMessaging"],ocr:["nativeMessaging"]};
function defaults(){return Object.fromEntries(TOOLS.map(([id])=>[id,{enabled:false,options:structuredClone(DEFAULTS[id])}]))}
function safeUrl(text){try{const u=new URL(text);return ["https:","http:"].includes(u.protocol)&&!u.username&&!u.password?u.href:null}catch{return null}}
if(typeof module!=="undefined")module.exports={TOOLS,DEFAULTS,PERMISSIONS,defaults,safeUrl};
