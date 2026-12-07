// Opt-in Google Apps Script check. Node 22+ and installed Chrome required.
// Default: read-only GET. --submit-test sends one clearly labelled test inquiry
// and retries its identical reference once; it may create one Sheet row and email.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {spawn} = require('node:child_process');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname,'..');
const artifacts = path.resolve(root,'..','.qa');
fs.mkdirSync(artifacts,{recursive:true});
const context = {window:{}};
vm.runInNewContext(fs.readFileSync(path.join(root,'site-config.js'),'utf8'),context);
const config = context.window.AKSHAY_CONFIG;
assert.match(config.formEndpoint,/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/);
const website = 'https://akshaygroupofcompany.com';
const submit = process.argv.includes('--submit-test');
const pause = ms => new Promise(resolve=>setTimeout(resolve,ms));
const report = {testSubmitted:false,receiverAccessible:false,acknowledged:false,retryAcknowledged:false};

(async()=>{
  // A signed-out preflight distinguishes deployment permissions from form bugs.
  const response=await fetch(config.formEndpoint,{signal:AbortSignal.timeout(25000)});
  const html=await response.text();
  const host=new URL(response.url).host;
  report.accessCheck={status:response.status,host,signInRequired:host==='accounts.google.com'};
  if(report.accessCheck.signInRequired)throw Error('Google sign-in is required. Set web-app access to Anyone and execute as Me, then deploy again. No test inquiry was sent.');
  assert.equal(response.status,200,'The Google deployment did not return HTTP 200');
  if(html.includes('Akshay Group inquiry receiver')) {
    report.receiverAccessible=true;
    console.log('PASS signed-out GET reached the Akshay Group Google receiver.');
    if(!submit){fs.writeFileSync(path.join(artifacts,'live-inquiry-result.json'),JSON.stringify(report,null,2)+'\n');return;}
  }
  const chrome = spawn(process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',[
    '--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check',
    '--remote-debugging-port=9224',`--user-data-dir=${path.join(artifacts,'chrome-live-profile')}`,'about:blank'
  ],{windowsHide:true,stdio:'ignore'});
  let ws;
  try {
    let tabs;
    for(let i=0;i<40;i++){try{tabs=await(await fetch('http://127.0.0.1:9224/json')).json();break}catch{await pause(250)}}
    assert.ok(tabs,'Chrome did not start');
    ws = new WebSocket(tabs.find(tab=>tab.type==='page').webSocketDebuggerUrl);
    await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject});
    let id=0;
    const pending=new Map(),contexts=new Set(),failures=[];
    const send=(method,params={})=>new Promise((resolve,reject)=>{
      const request=++id;
      const timeout=setTimeout(()=>{pending.delete(request);reject(Error('Browser command timed out: '+method))},15000);
      pending.set(request,{resolve:value=>{clearTimeout(timeout);resolve(value)},reject:error=>{clearTimeout(timeout);reject(error)}});
      ws.send(JSON.stringify({id:request,method,params}));
    });
    const evaluate=async(expression,contextId)=>{
      const response=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,...(contextId?{contextId}:{})});
      if(response.exceptionDetails)throw Error(response.exceptionDetails.text);
      return response.result.value;
    };
    ws.onmessage=event=>{
      const message=JSON.parse(event.data);
      if(message.id){const callback=pending.get(message.id);if(callback){pending.delete(message.id);message.error?callback.reject(message.error):callback.resolve(message.result)}return;}
      if(message.method==='Runtime.executionContextCreated')contexts.add(message.params.context.id);
      if(message.method==='Runtime.executionContextsCleared')contexts.clear();
      if(message.method==='Runtime.executionContextDestroyed')contexts.delete(message.params.executionContextId);
      if(message.method==='Network.loadingFailed')failures.push(message.params.errorText);
      if(message.method==='Fetch.requestPaused'){
        // Serve the local site in this isolated browser at its expected HTTPS origin.
        // This does not publish files, alter DNS or change the real website.
        const request=message.params;
        const url=new URL(request.request.url);
        const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)));
        let body=Buffer.from('Missing'),code=404;
        if(file.startsWith(root+path.sep)){try{body=fs.readFileSync(file);code=200}catch{}}
        const mime=({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.webp':'image/webp'})[path.extname(file)]||'application/octet-stream';
        send('Fetch.fulfillRequest',{requestId:request.requestId,responseCode:code,responseHeaders:[{name:'Content-Type',value:mime}],body:body.toString('base64')}).catch(()=>{});
      }
    };
    await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
    await send('Page.navigate',{url:config.formEndpoint});
    for(let i=0;i<120 && !report.receiverAccessible;i++){
      await pause(250);
      for(const contextId of contexts){
        try{if(await evaluate(`!!document.body && document.body.innerText.includes('Akshay Group inquiry receiver')`,contextId))report.receiverAccessible=true}catch{}
      }
    }
    if(!report.receiverAccessible){
      report.networkFailures=failures;
      report.page=await evaluate(`({title:document.title,host:location.host,text:document.body?document.body.innerText.slice(0,700):''})`);
      throw Error('The Google receiver could not be confirmed from this browser.');
    }
    console.log('PASS Google deployment is publicly accessible without signing in.');
    if(!submit)return;
    await send('Fetch.enable',{patterns:[{urlPattern:website+'/*',requestStage:'Request'}]});
    await send('Network.setBlockedURLs',{urls:['*fonts.googleapis.com*','*fonts.gstatic.com*']});
    await send('Page.navigate',{url:website+'/contact.html?category=9'});
    for(let i=0;i<80;i++){await pause(100);try{if(await evaluate(`location.origin===${JSON.stringify(website)} && !!document.querySelector('#submit-inquiry') && !document.querySelector('#submit-inquiry').disabled`))break}catch{}}
    const ready=await evaluate(`!!document.querySelector('#submit-inquiry') && !document.querySelector('#submit-inquiry').disabled`);
    assert.equal(ready,true,'Current contact page is not ready to submit');
    await evaluate(`window.receivedTestAcks=[];window.addEventListener('message',event=>{if(event.data&&event.data.type==='akshay-inquiry-result')receivedTestAcks.push({origin:event.origin,data:event.data})});
      const form=document.querySelector('#inquiry-form');
      const values={fullName:'TEST Website Integration Check',phone:${JSON.stringify('+'+config.whatsappNumber)},email:${JSON.stringify(config.email)},company:'Akshay Group website test — not a customer lead',category:'9',message:'TEST INQUIRY — checking the website to Google Sheets connection and email notification. This is a technical verification only, not a customer order. You may remove this test inquiry after verification.'};
      Object.entries(values).forEach(([name,value])=>{form.elements.namedItem(name).value=value;form.elements.namedItem(name).dispatchEvent(new Event('input',{bubbles:true}))});
      form.elements.startedAt.value=Date.now()-10000;form.requestSubmit();`);
    report.testSubmitted=true;
    report.reference=await evaluate(`document.querySelector('#inquiry-form').elements.requestId.value`);
    console.log('Submitted clearly labelled test inquiry. Reference: '+report.reference);
    for(let i=0;i<200;i++){await pause(250);const state=await evaluate(`document.querySelector('#form-result').dataset.state`);if(state==='success'||state==='error')break;}
    report.formResult=await evaluate(`({state:document.querySelector('#form-result').dataset.state,message:document.querySelector('#form-result').textContent,whatsappAvailable:!document.querySelector('#continue-whatsapp').hidden,acks:receivedTestAcks})`);
    report.acknowledged=report.formResult.state==='success';
    assert.equal(report.acknowledged,true,'Google did not return confirmed success to the contact form');
    assert.equal(report.formResult.whatsappAvailable,true);
    const previous=report.formResult.acks.length;
    // Repeat exactly the same native POST, testing durable idempotency.
    await evaluate(`HTMLFormElement.prototype.submit.call(document.querySelector('#inquiry-form'))`);
    for(let i=0;i<120;i++){await pause(250);if(await evaluate(`receivedTestAcks.length>${previous}`))break;}
    report.retryAcknowledged=await evaluate(`receivedTestAcks.length>${previous} && receivedTestAcks[receivedTestAcks.length-1].data.ok===true`);
    assert.equal(report.retryAcknowledged,true,'Unchanged reference retry was not acknowledged');
    console.log('PASS live Google acknowledgement, success UI, WhatsApp continuation and unchanged-reference retry.');
    console.log('Email inbox and private Sheet contents were not inspected.');
  } finally {
    fs.writeFileSync(path.join(artifacts,'live-inquiry-result.json'),JSON.stringify(report,null,2)+'\n');
    if(ws)ws.close();chrome.kill();
  }
})().catch(error=>{
  report.failure=error.message;
  fs.writeFileSync(path.join(artifacts,'live-inquiry-result.json'),JSON.stringify(report,null,2)+'\n');
  console.error(error.message);process.exitCode=1;
});
