// Isolated browser-profile fixtures; never reads the user's browser profiles.
const fs=require("node:fs"), os=require("node:os"), path=require("node:path"), assert=require("node:assert/strict");
const {DatabaseSync}=require("node:sqlite");
const root=fs.mkdtempSync(path.join(os.tmpdir(),"void-import-test-"));
process.env.LOCALAPPDATA=path.join(root,"local");
process.env.APPDATA=path.join(root,"roaming");
try {
  for(const [browser,parts] of [
    ["chrome",["Google","Chrome","User Data","Default"]],
    ["edge",["Microsoft","Edge","User Data","Default"]]
  ]){
    const dir=path.join(process.env.LOCALAPPDATA,...parts);
    fs.mkdirSync(dir,{recursive:true});
    fs.writeFileSync(path.join(dir,"Bookmarks"),JSON.stringify({roots:{bar:{name:"Bookmarks bar",children:[
      {name:"Work",children:[{type:"url",name:browser,url:"https://"+browser+".example/"}]}
    ]}}}));
  }
  const ff=path.join(process.env.APPDATA,"Mozilla","Firefox","Profiles","test.default");
  fs.mkdirSync(ff,{recursive:true});
  const db=new DatabaseSync(path.join(ff,"places.sqlite"));
  db.exec(`CREATE TABLE moz_places(id INTEGER PRIMARY KEY,url TEXT,title TEXT,last_visit_date INTEGER);
    CREATE TABLE moz_bookmarks(id INTEGER PRIMARY KEY,parent INTEGER,type INTEGER,title TEXT,fk INTEGER,dateAdded INTEGER);
    INSERT INTO moz_places VALUES(1,'https://firefox.example/','Firefox',1);
    INSERT INTO moz_bookmarks VALUES(1,0,2,'root',NULL,0),(2,1,2,'Bookmarks Menu',NULL,0),
    (3,2,2,'Work',NULL,0),(4,3,1,'Firefox',1,1);`);
  db.close();
  const {importFromBrowser}=require("../src/importer");
  for(const browser of ["chrome","edge","firefox"]){
    const result=importFromBrowser(browser,{bookmarks:true,history:true});
    assert.equal(result.ok,true,browser);
    assert.equal(result.bookmarks.length,1,browser);
    assert.match(result.bookmarks[0].folder,/Work$/,browser);
    assert.equal(result.bookmarks[0].url,"https://"+browser+".example/");
  }
  console.log("Chrome, Edge and Firefox isolated profile imports passed");
} finally { fs.rmSync(root,{recursive:true,force:true}); }
