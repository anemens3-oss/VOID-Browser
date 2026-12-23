// Runs in an isolated world. Only visible, ordinary text fields are exposed.
function inspectForm(update) {
  if(update && location.href!==update.url)return {count:0};
  const elements=[...document.querySelectorAll("input,textarea")];
  const fields=[]; let count=0;
  elements.forEach((el,index)=>{
    if(fields.length>=100 || el.disabled || el.readOnly || !el.getClientRects().length ||
      getComputedStyle(el).visibility==="hidden" ||
      !["text","search","email","url","tel","textarea"].includes(el.type))return;
    const label=([...(el.labels||[])].map(x=>x.innerText).join(" ") ||
      el.getAttribute("aria-label") || el.placeholder || el.name || "").trim().slice(0,120);
    if(!label || /pass(word)?|парол|credit|card|карта|cvv|cvc|secret|token|паспорт|one.time|otp|payment|cc-/i.test(
      [label,el.name,el.id,el.autocomplete].join(" ")))return;
    fields.push({index,label});
    const change=update?.fields?.find(f=>f.index===index && f.label===label);
    if(change && typeof change.value==="string" && change.value.length<=1000) {
      const proto=el.tagName==="TEXTAREA"?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto,"value").set.call(el,change.value);
      el.dispatchEvent(new Event("input",{bubbles:true}));
      el.dispatchEvent(new Event("change",{bubbles:true}));
      count++;
    }
  });
  return {url:location.href,fields,count};
}
module.exports={inspectForm};
