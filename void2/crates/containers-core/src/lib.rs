use serde_json::{json, Value};
use std::collections::HashSet;

pub const COLORS: &[&str] = &["blue","turquoise","green","yellow","orange","red","pink","purple"];
pub const ICONS: &[&str] = &["fingerprint","briefcase","dollar","cart","circle","gift","vacation","food"];
#[derive(Debug)]
pub struct Rule { pub host: String, pub id: String, pub subdomains: bool }
#[derive(Debug)]
pub struct Policy { pub rules: Vec<Rule>, pub value: Value }
fn text<'a>(v: &'a Value, key: &str, max: usize) -> Result<&'a str, String> {
 let s=v[key].as_str().ok_or_else(||format!("Missing {key}"))?;
 if s.chars().count()>max || s.chars().any(|c|c.is_control()){return Err(format!("Invalid {key}"))} Ok(s)
}
pub fn host(value: &str) -> bool {
 !value.is_empty() && value.len()<=253 && value==value.to_ascii_lowercase() && value.split('.').all(|label|
  !label.is_empty() && label.len()<=63 && !label.starts_with('-') && !label.ends_with('-') && label.bytes().all(|c|c.is_ascii_lowercase()||c.is_ascii_digit()||c==b'-'))
}
impl Policy {
 pub fn compile(value: Value) -> Result<Self,String> {
  if value["version"]!=1 {return Err("Unsupported containers schema".into())}
  let items=value["items"].as_array().ok_or("Missing containers")?;
  if items.len()>256 {return Err("Maximum 256 managed containers".into())}
  let mut ids=HashSet::new(); let mut stores=HashSet::new(); let mut domains=HashSet::new();let mut rules=Vec::new();
  for item in items {
   let id=text(item,"id",64)?;
   if id.is_empty()||!id.bytes().all(|c|c.is_ascii_lowercase()||c.is_ascii_digit()||c==b'-')||!ids.insert(id.to_owned()){return Err("Invalid or duplicate container ID".into())}
   let store=text(item,"storeId",64)?;
   if !store.strip_prefix("firefox-container-").is_some_and(|s|s.parse::<u32>().is_ok_and(|n|n>0))||!stores.insert(store.to_owned()){return Err("Invalid or duplicate Gecko store".into())}
   if text(item,"name",64)?.trim().is_empty(){return Err("Empty container name".into())}
   text(item,"description",500)?;
   if !COLORS.contains(&text(item,"color",16)?)||!ICONS.contains(&text(item,"icon",24)?){return Err("Invalid Gecko color or icon".into())}
   for key in ["temporary","subdomains"] {if !item[key].is_boolean(){return Err(format!("Invalid {key}"))}}
   for key in ["domains","blockedDomains"] {
    let hosts=item[key].as_array().ok_or("Missing domain list")?;if hosts.len()>100{return Err("Maximum 100 domains per list".into())}
    for domain in hosts {
     let name=domain.as_str().ok_or("Invalid domain")?;
     if !host(name){return Err("Use a canonical domain without URL, path, wildcard or port".into())}
     if key=="domains" {
      if !domains.insert(name.to_owned()){return Err("Domain assigned more than once".into())}
      rules.push(Rule{host:name.into(),id:id.into(),subdomains:item["subdomains"].as_bool().unwrap()});
     }
    }
   }
  }
  if !value["defaultId"].is_null()&&!ids.contains(value["defaultId"].as_str().ok_or("Invalid default container")?){return Err("Default container missing".into())}
  for key in ["enabled","automatic","askFirst","confirmCross"] {if !value[key].is_boolean(){return Err(format!("Invalid {key}"))}}
  if value["confirmCross"]!=true{return Err("Cross-container navigation requires confirmation".into())}
  rules.sort_by(|a,b|b.host.len().cmp(&a.host.len()).then_with(||a.host.cmp(&b.host)));
  Ok(Self{rules,value})
 }
 pub fn route(&self, domain:&str)->Option<&str> {
  self.rules.iter().find(|r|domain==r.host||(r.subdomains&&domain.ends_with(&format!(".{}",r.host)))).map(|r|r.id.as_str())
 }
 pub fn compiled(&self)->Value {json!({"policy":self.value,"rules":self.rules.iter().map(|r|json!({"host":r.host,"id":r.id,"subdomains":r.subdomains})).collect::<Vec<_>>()})}
}
#[cfg(test)]
mod tests {
 use super::*;
 fn policy()->Value {json!({"version":1,"enabled":true,"automatic":false,"askFirst":false,"confirmCross":true,"defaultId":null,"items":[{"id":"work","storeId":"firefox-container-7","name":"Работа","description":"","color":"blue","icon":"briefcase","temporary":false,"subdomains":true,"domains":["example.com"],"blockedDomains":[]}]})}
 #[test] fn route_respects_label_boundary(){let p=Policy::compile(policy()).unwrap();assert_eq!(p.route("a.example.com"),Some("work"));assert_eq!(p.route("badexample.com"),None)}
 #[test] fn rejects_default_or_private_store(){for s in ["firefox-default","firefox-private","firefox-container-0"]{let mut p=policy();p["items"][0]["storeId"]=json!(s);assert!(Policy::compile(p).is_err())}}
 #[test] fn rejects_conflicts_and_invalid_domains(){let mut p=policy();let mut second=p["items"][0].clone();second["id"]=json!("other");second["storeId"]=json!("firefox-container-8");p["items"].as_array_mut().unwrap().push(second);assert!(Policy::compile(p).is_err());for s in ["*.google.com","https://google.com","google.com@evil.com","EXAMPLE.COM","a..b"]{assert!(!host(s))}}
 #[test] fn requires_existing_default_and_confirmation(){let mut p=policy();p["defaultId"]=json!("missing");assert!(Policy::compile(p).is_err());let mut p=policy();p["confirmCross"]=json!(false);assert!(Policy::compile(p).is_err())}
}
