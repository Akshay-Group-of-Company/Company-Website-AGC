const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const crypto = require('node:crypto');
const source = fs.readFileSync(require('node:path').join(__dirname, '../integration/Code.gs'), 'utf8');
function receiver({mailFails = false, sheetFails = false, properties = {}} = {}) {
  const rows = [], mail = [], cache = new Map(); let locked = false;
  const props = {SHEET_ID:'private-sheet', ALLOWED_ORIGINS:'https://akshaygroupofcompany.com', NOTIFY_EMAIL:'owner@example.test', ...properties};
  const sheet = { getLastRow: () => rows.length, appendRow: row => rows.push(row), setFrozenRows() {},
    getRange(row,col,count) {return {getValue:()=>rows[row-1][col-1],setValue:v=>{rows[row-1][col-1]=v},
      createTextFinder(id){return {matchEntireCell(){return this},findNext(){const index=rows.findIndex((r,i)=>i>0&&r[1]===id);return index<0?null:{getRow:()=>index+1}}}}}}};
  const output = html => ({html,setXFrameOptionsMode(){return this}});
  const context = vm.createContext({console,Date,PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k],setProperty:(k,v)=>{props[k]=v}})},
    HtmlService:{createHtmlOutput:output,XFrameOptionsMode:{ALLOWALL:'ALLOWALL'}},
    LockService:{getScriptLock:()=>({tryLock:()=>{locked=true;return true},releaseLock:()=>{locked=false}})},
    SpreadsheetApp:{openById:()=>{if(sheetFails)throw Error('unavailable');return {getSheetByName:()=>sheet}},flush(){}},
    CacheService:{getScriptCache:()=>({get:k=>cache.get(k),put:(k,v)=>cache.set(k,v)})},
    Utilities:{DigestAlgorithm:{SHA_256:'sha256'},computeDigest:(_,v)=>Array.from(crypto.createHash('sha256').update(v).digest()),formatDate:()=> '2026-12-07 12:00:00'},
    MailApp:{getRemainingDailyQuota:()=>100,sendEmail:msg=>{if(mailFails)throw Error('quota');mail.push(msg)}}});
  vm.runInContext(source,context);
  const post = data => {const out=context.doPost({parameter:data,contentLength:JSON.stringify(data).length});const match=out.html.match(/postMessage\((.*),"https:/);return match?JSON.parse(match[1]):{ok:false}};
  return {rows,mail,post,context,locked:()=>locked};
}
const valid = () => ({fullName:'Test Customer',phone:'+91 98765 43210',email:'customer@example.test',company:'Patna',category:'0',message:'Need plots in Patna. Please share available options.',startedAt:Date.now()-10000,requestId:crypto.randomUUID(),replyOrigin:'https://akshaygroupofcompany.com',website:''});
test('saves every field, acknowledges and sends reply-to email',()=>{const r=receiver(),p=valid();assert.equal(r.post(p).ok,true);assert.equal(r.rows.length,2);assert.equal(r.rows[1][2],p.fullName);assert.equal(r.rows[1][7],p.message);assert.equal(r.rows[1][9],'Sent');assert.equal(r.mail[0].replyTo,p.email);assert.equal(r.locked(),false)});
test('durable same-reference retry does not create row or send mail again',()=>{const r=receiver(),p=valid();assert.equal(r.post(p).ok,true);assert.equal(r.post(p).ok,true);assert.equal(r.rows.length,2);assert.equal(r.mail.length,1);p.message+=' Changed';assert.equal(r.post(p).ok,false);assert.equal(r.rows.length,2)});
test('required, format, category, length, honeypot and timing checks reject',()=>{for(const change of [{fullName:' '},{email:'bad'},{phone:'123'},{phone:'+91hello9876543210'},{category:'10'},{category:'1abc'},{message:'short'},{message:'a'.repeat(5001)},{website:'bot'},{startedAt:Date.now()+1000}]) {const r=receiver();assert.equal(r.post({...valid(),...change}).ok,false,JSON.stringify(change));assert.equal(r.rows.length,0)}});
test('unapproved origin and malformed reference rejected',()=>{const r=receiver();assert.equal(r.post({...valid(),replyOrigin:'https://evil.test'}).ok,false);assert.equal(r.post({...valid(),requestId:'bad'}).ok,false)});
test('notification failure preserves saved success',()=>{const r=receiver({mailFails:true});assert.equal(r.post(valid()).ok,true);assert.equal(r.rows.length,2);assert.match(r.rows[1][9],/Failed/)});
test('sheet failure is not success and releases lock',()=>{const r=receiver({sheetFails:true});assert.equal(r.post(valid()).ok,false);assert.equal(r.rows.length,0);assert.equal(r.locked(),false)});
test('optional email can be disabled',()=>{const r=receiver({properties:{NOTIFY_EMAIL:''}});assert.equal(r.post(valid()).ok,true);assert.equal(r.rows[1][9],'Disabled');assert.equal(r.mail.length,0)});
test('formula injection is neutralized, acknowledgement escapes HTML',()=>{const r=receiver();for(const value of ['=IMPORTXML("x")','+919999999999','  @SUM(1)','-1'])assert.ok(r.context.safeCell(value).startsWith("'"));const output=r.context.acknowledgement('https://akshaygroupofcompany.com','x',false,'</script><script>alert(1)</script>');assert.ok(!output.html.includes('<script>alert'));assert.ok(output.html.includes('\\u003c'))});
test('per-email rate limit blocks sixth distinct submission',()=>{const r=receiver();for(let i=0;i<5;i++)assert.equal(r.post(valid()).ok,true);assert.equal(r.post(valid()).ok,false);assert.equal(r.rows.length,6)});
test('category labels match contact dropdown configuration',()=>{assert.deepEqual(Array.from(vm.runInContext('CATEGORIES',receiver().context)),JSON.parse(fs.readFileSync(require('node:path').join(__dirname,'../inquiry-categories.json'),'utf8')))});

test('durable global daily ceiling blocks even with different customer emails',()=>{const r=receiver({properties:{MAX_DAILY_INQUIRIES:'1'}});assert.equal(r.post(valid()).ok,true);assert.equal(r.post({...valid(),email:'another@example.test'}).ok,false);assert.equal(r.rows.length,2)});
