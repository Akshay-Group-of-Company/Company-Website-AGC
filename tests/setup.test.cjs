const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../integration/Code.gs'), 'utf8');
function setup({properties = {}, bound = false, busy = false, existingRows = []} = {}) {
  const props = {...properties};
  const rows = existingRows.map(row => [...row]);
  let locked = false, created = 0, opened = 0, hasTab = existingRows.length > 0;
  const range = {getValues: () => [rows[0] || []], setFontWeight(){return this}, setBackground(){return this}, setFontColor(){return this}};
  const sheet = {getLastRow:()=>rows.length,appendRow:row=>rows.push(Array.from(row)),getRange:()=>range,setFrozenRows(){},setColumnWidths(){},setColumnWidth(){}};
  const book = {getId:()=> 'test-sheet',getUrl:()=> 'https://docs.google.com/spreadsheets/d/test-sheet/edit',getSheetByName:()=>hasTab?sheet:null,insertSheet:name=>{assert.equal(name,'Inquiries');hasTab=true;return sheet}};
  const context = vm.createContext({console:{log(){}},
    LockService:{getScriptLock:()=>({tryLock:()=>{if(busy)return false;locked=true;return true},releaseLock:()=>{locked=false}})},
    PropertiesService:{getScriptProperties:()=>({getProperty:key=>Object.hasOwn(props,key)?props[key]:null,setProperty:(key,value)=>{props[key]=value}})},
    SpreadsheetApp:{openById:id=>{opened++;assert.equal(id,properties.SHEET_ID||'test-sheet');return book},getActiveSpreadsheet:()=>bound?book:null,create:title=>{created++;assert.match(title,/Akshay Group/);return book},flush(){}},
    // No email send or sharing methods are exposed: setup must not call either.
    MailApp:{getRemainingDailyQuota:()=>100}
  });
  vm.runInContext(source,context);
  return {run:()=>context.setupInquiries(),props,rows,context,created:()=>created,opened:()=>opened,locked:()=>locked};
}
test('first run creates the sheet and configured business defaults',()=>{
  const s=setup(),result=s.run();
  assert.equal(s.created(),1);assert.equal(s.props.SHEET_ID,'test-sheet');
  assert.equal(s.props.NOTIFY_EMAIL,'akshaybabu1661@gmail.com');
  assert.equal(s.props.ALLOWED_ORIGINS,'https://akshaygroupofcompany.com');
  assert.equal(s.props.MAX_DAILY_INQUIRIES,'200');
  assert.equal(s.rows.length,1);assert.equal(s.rows[0].length,11);
  assert.equal(result.remainingEmailQuota,100);assert.match(result.sheetUrl,/test-sheet/);
  assert.equal(s.locked(),false);
});
test('repeat setup preserves leads and reuses the sheet',()=>{
  const s=setup();s.run();s.rows.push(['existing lead']);s.run();
  assert.equal(s.created(),1);assert.equal(s.rows.length,2);assert.deepEqual(s.rows[1],['existing lead']);
});
test('a bound spreadsheet is reused rather than creating another',()=>{
  const s=setup({bound:true});s.run();assert.equal(s.created(),0);assert.equal(s.props.SHEET_ID,'test-sheet');
});
test('existing configured spreadsheet is reused',()=>{
  const s=setup({properties:{SHEET_ID:'test-sheet'}});s.run();assert.equal(s.created(),0);assert.equal(s.opened(),1);
});
test('custom settings and explicitly disabled email are preserved',()=>{
  const s=setup({properties:{NOTIFY_EMAIL:'',ALLOWED_ORIGINS:'https://staging.example.test',MAX_DAILY_INQUIRIES:'12'}});
  s.run();assert.equal(s.props.NOTIFY_EMAIL,'');assert.equal(s.props.ALLOWED_ORIGINS,'https://staging.example.test');assert.equal(s.props.MAX_DAILY_INQUIRIES,'12');
});
test('incompatible existing tab is not overwritten and lock is released',()=>{
  const s=setup({existingRows:[['Unrelated data'],['Keep this']]});
  assert.throws(()=>s.run(),/different columns/);assert.deepEqual(s.rows,[['Unrelated data'],['Keep this']]);assert.equal(s.locked(),false);
});
test('busy receiver blocks concurrent setup without creating anything',()=>{
  const s=setup({busy:true});assert.throws(()=>s.run(),/try setup again/);assert.equal(s.created(),0);assert.equal(s.rows.length,0);
});
test('manifest uses India time, V8 and spreadsheet/send-mail scopes only',()=>{
  const m=JSON.parse(fs.readFileSync(path.join(__dirname,'../integration/appsscript.json'),'utf8'));
  assert.equal(m.timeZone,'Asia/Kolkata');assert.equal(m.runtimeVersion,'V8');assert.deepEqual(m.oauthScopes,['https://www.googleapis.com/auth/spreadsheets','https://www.googleapis.com/auth/script.send_mail']);
});
