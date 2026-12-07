// Dependency-free Chrome DevTools browser checks. Run with Node 22+.
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const {spawn} = require('node:child_process');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const root = path.resolve(__dirname,'..');
const configContext = {window:{}};
vm.runInNewContext(fs.readFileSync(path.join(root,'site-config.js'),'utf8'),configContext);
const publicConfig = configContext.window.AKSHAY_CONFIG;
const artifacts = path.resolve(root,'..','.qa'); fs.mkdirSync(artifacts,{recursive:true});
const chromePath = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const config = `window.AKSHAY_CONFIG={whatsappNumber:'919876543210',email:'business@example.test',formEndpoint:'https://script.google.com/macros/s/test-endpoint/exec'};`;
const server = http.createServer((req,res)=>{
  let pathname = new URL(req.url,'http://localhost').pathname;
  const configured = pathname.startsWith('/configured/');
  const unconfigured = pathname.startsWith('/unconfigured/');
  pathname = pathname.replace(/^\/(configured|unconfigured)/,'');
  if(configured && pathname==='/site-config.js'){res.setHeader('Content-Type','text/javascript');res.end(config);return;}
  if(unconfigured && pathname==='/site-config.js'){res.setHeader('Content-Type','text/javascript');res.end('window.AKSHAY_CONFIG='+JSON.stringify({...publicConfig,formEndpoint:''})+';');return;}
  const target = path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(!target.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}
  try {const data=fs.readFileSync(target);res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.webp':'image/webp','.svg':'image/svg+xml','.png':'image/png'})[path.extname(target)]||'application/octet-stream');res.end(data)}catch{res.writeHead(404);res.end('Missing')}
});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  await new Promise(r=>server.listen(8765,'127.0.0.1',r));
  const chrome=spawn(chromePath,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--remote-debugging-port=9223','--remote-allow-origins=http://localhost:9223',`--user-data-dir=${path.join(artifacts,'chrome-profile')}`,'about:blank'],{windowsHide:true,stdio:'ignore'});
  let ws;
  try {
    let tabs;
    for(let i=0;i<40;i++){try{tabs=await(await fetch('http://127.0.0.1:9223/json')).json();break}catch{await sleep(250)}}
    if(!tabs)throw Error('Chrome debug endpoint did not start');
    ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
    await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
    let id=0;const pending=new Map(), errors=[];
    ws.onmessage=event=>{const m=JSON.parse(event.data);if(m.id){const p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result)}}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text)};
    const send=(method,params={})=>new Promise((resolve,reject)=>{pending.set(++id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))});
    const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value};
    await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
    await send('Network.setBlockedURLs',{urls:['*fonts.googleapis.com*','*fonts.gstatic.com*']});
    const visit=async route=>{await send('Page.navigate',{url:'http://127.0.0.1:8765'+route});for(let i=0;i<50;i++){await sleep(80);if(await evaluate(`document.readyState==='complete' && location.pathname===${JSON.stringify(route.split('?')[0])}`))break;}await sleep(150)};
    if(process.argv.includes('--render-social')) {
      await send('Emulation.setDeviceMetricsOverride',{width:1200,height:630,deviceScaleFactor:1,mobile:false});
      await visit('/images/social-cover.svg');await sleep(300);
      const cover=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
      fs.writeFileSync(path.join(root,'images/social-cover.png'),Buffer.from(cover.data,'base64'));
      console.log('Rendered social preview image (1200 x 630).');
    }
    const setTheme = async theme => {
      if (await evaluate('document.documentElement.dataset.theme') !== theme)
        await evaluate(`document.querySelector('[data-theme-toggle]').click()`);
      assert.equal(await evaluate('document.documentElement.dataset.theme'),theme);
      assert.equal(await evaluate(`document.querySelector('[data-theme-toggle]').getAttribute('aria-label')`),`Switch to ${theme==='dark'?'light':'dark'} theme`);
      assert.equal(await evaluate(`document.querySelector('meta[name="theme-color"]').content`),theme==='dark'?'#0b1120':'#faf7f0');
    };
    await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:'dark'}]});
    await visit('/index.html'); await evaluate(`localStorage.removeItem('akshay-theme')`); await visit('/index.html');
    assert.equal(await evaluate('document.documentElement.dataset.theme'),'dark');
    await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:'light'}]});
    await sleep(60); assert.equal(await evaluate('document.documentElement.dataset.theme'),'light');
    await send('Page.bringToFront');
    await evaluate(`document.querySelector('[data-theme-toggle]').focus()`);
    assert.equal(await evaluate(`document.activeElement.matches('[data-theme-toggle]')`),true);
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:'\r',unmodifiedText:'\r'});
    await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
    assert.equal(await evaluate('document.documentElement.dataset.theme'),'dark');
    await visit('/contact.html');
    assert.equal(await evaluate('document.documentElement.dataset.theme'),'dark');
    assert.equal(await evaluate(`localStorage.getItem('akshay-theme')`),'dark');
    await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:'dark'}]});
    await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:'light'}]});
    await sleep(60);assert.equal(await evaluate('document.documentElement.dataset.theme'),'dark');
    console.log('PASS system preference, keyboard toggle, saved choice across pages, manual override of device setting');
    for(const width of [320,360,390,640,768,960,1024,1180,1280,1440,1672,1920]){
      await send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:width<640});
      for(const file of ['index.html','contact.html']){
        await visit('/'+file);
        for(const theme of ['light','dark']){
          await setTheme(theme);
          const dimensions=await evaluate(`({scroll:document.documentElement.scrollWidth,viewport:innerWidth})`);
          assert.ok(dimensions.scroll<=dimensions.viewport, `${file} ${theme} horizontal overflow at ${width}: ${JSON.stringify(dimensions)}`);
          assert.equal(await evaluate(`document.querySelectorAll('h1').length`),1);
          assert.ok(await evaluate(`getComputedStyle(document.body).fontFamily.includes('Georgia')`));
          if(file==='index.html') assert.ok(await evaluate(`parseFloat(getComputedStyle(document.querySelector('.service-card p')).fontSize)>=16`));
          const controls=await evaluate(`Array.from(document.querySelectorAll('.desktop-nav a, [data-theme-toggle], .menu-toggle')).filter(e=>e.getClientRects().length).map(e=>{const r=e.getBoundingClientRect();return {label:e.textContent.trim(),left:r.left,right:r.right,height:r.height}})`);
          controls.forEach(r=>{assert.ok(r.left>=0&&r.right<=width,`${file} ${width}px clipped header: ${JSON.stringify(r)}`);assert.ok(r.height>=44,`${file} ${width}px undersized control: ${JSON.stringify(r)}`)});
          if(width<=1180) {
            await evaluate(`document.querySelector('.menu-toggle').focus();document.querySelector('.menu-toggle').click()`);
            await sleep(320);
            assert.equal(await evaluate(`document.querySelector('#mobile-menu').open`),true);
            assert.equal(await evaluate(`document.querySelector('.menu-toggle').getAttribute('aria-expanded')`),'true');
            assert.equal(await evaluate(`document.body.classList.contains('menu-open')`),true);
            assert.equal(await evaluate(`document.activeElement.matches('.menu-close')`),true);
            const menuSize=await evaluate(`(()=>{const r=document.querySelector('#mobile-menu').getBoundingClientRect();return {left:r.left,right:r.right,height:r.height}})()`);
            assert.ok(menuSize.left>=0&&menuSize.right<=width,`Menu clipped at ${width}px`);
            if(width===320 && theme==='light') {
              const menuShot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
              fs.writeFileSync(path.join(artifacts,`${file.replace('.html','')}-menu-${width}.png`),Buffer.from(menuShot.data,'base64'));
              await evaluate(`const links=document.querySelectorAll('#mobile-menu a');links[links.length-1].focus()`);
              await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
              await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
              assert.equal(await evaluate(`document.querySelector('#mobile-menu').contains(document.activeElement)`),true);
            }
            await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
            await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
            assert.equal(await evaluate(`document.querySelector('#mobile-menu').open`),false);
            assert.equal(await evaluate(`document.querySelector('.menu-toggle').getAttribute('aria-expanded')`),'false');
            assert.equal(await evaluate(`document.activeElement.matches('.menu-toggle')`),true);
          }
          assert.ok(await evaluate(`document.querySelectorAll('[data-whatsapp]:not([hidden])').length>0`));
          assert.match(await evaluate(`document.querySelector('[data-whatsapp]').href`),/^https:\/\/wa.me\/918969082538\?text=/);
          assert.equal(await evaluate(`document.querySelector('[data-email]').href`),'mailto:akshaybabu1661@gmail.com');
          if(file==='contact.html'){
            assert.equal(await evaluate(`document.querySelector('#submit-inquiry').disabled`),!publicConfig.formEndpoint);
            assert.equal(await evaluate(`getComputedStyle(document.querySelector('.field input')).fontSize`),'16px');
          }
          if(file==='index.html') {
            assert.equal(await evaluate(`document.querySelector('#business-vision').tagName`),'SECTION');
            assert.equal(await evaluate(`document.querySelector('#business-vision summary')`),null);
            assert.equal(await evaluate(`document.querySelectorAll('.vision-model-card').length`),3);
            assert.equal(await evaluate(`document.querySelectorAll('.vision-reward').length`),4);
            if([390,1440].includes(width)) {
              for(const target of ['business-vision','rewards']) {
                await evaluate(`window.scrollTo({top:document.querySelector('#${target}').getBoundingClientRect().top+scrollY-document.querySelector('.site-header').offsetHeight-12,behavior:'instant'})`);
                await sleep(200);
                const visionShot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
                fs.writeFileSync(path.join(artifacts,`${target}-${theme}-${width}.png`),Buffer.from(visionShot.data,'base64'));
              }
              await evaluate(`window.scrollTo({top:0,behavior:'instant'})`);
            }
          }
          if([320,768,1440,1672].includes(width)){
            await sleep(750);
            const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
            fs.writeFileSync(path.join(artifacts,`${file.replace('.html','')}-${theme}-${width}.png`),Buffer.from(shot.data,'base64'));
            if(file==='index.html' && width===1440){
              await evaluate(`window.scrollTo({top:document.querySelector('#services').offsetTop-document.querySelector('.site-header').offsetHeight,behavior:'instant'})`);
              await sleep(750);
              const serviceShot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
              fs.writeFileSync(path.join(artifacts,`services-${theme}-${width}.png`),Buffer.from(serviceShot.data,'base64'));
              await evaluate(`window.scrollTo({top:0,behavior:'instant'})`);
            }
          }
          if([390,1440].includes(width) && theme==='light') {
            const targets=file==='index.html'
              ? ['.process-section','#partners','#founder','#faq','.business-footer']
              : ['.form-panel'];
            for(const selector of targets) {
              await evaluate(`window.scrollTo({top:document.querySelector('${selector}').getBoundingClientRect().top+scrollY-document.querySelector('.site-header').offsetHeight-12,behavior:'instant'})`);
              await sleep(700);
              const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
              fs.writeFileSync(path.join(artifacts,`type-${selector.replace(/[.#]/g,'')}-${width}.png`),Buffer.from(shot.data,'base64'));
            }
            await evaluate(`window.scrollTo({top:0,behavior:'instant'})`);
          }
        }
        console.log(`PASS ${file} ${width}px, light and dark: no overflow, header touch targets, WhatsApp/email links`);
      }
    }
    await send('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:true});
    await visit('/index.html');
    assert.equal(await evaluate(`getComputedStyle(document.querySelector('.site-header')).position`),'static');
    assert.equal(await evaluate(`document.documentElement.scrollWidth<=innerWidth`),true);
    await evaluate(`document.querySelector('.menu-toggle').click()`);
    assert.ok(await evaluate(`document.querySelector('#mobile-menu').getBoundingClientRect().height<=innerHeight-20`));
    await evaluate(`document.querySelector('.menu-close').click()`);
    console.log('PASS short landscape layout and scrollable menu');
    await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    await visit('/index.html');
    await evaluate(`document.querySelector('.menu-toggle').click();document.querySelector('#mobile-menu a[href="index.html#services"]').click()`);
    assert.equal(await evaluate(`document.querySelector('#mobile-menu').open`),false);
    assert.equal(await evaluate(`location.hash`),'#services');
    assert.equal(await evaluate(`document.activeElement.id`),'services');
    await evaluate(`document.querySelector('.slider-next').click()`);
    assert.equal(await evaluate(`document.querySelector('[data-slide-to="1"]').getAttribute('aria-pressed')`),'true');
    await evaluate(`document.querySelector('.slider-prev').click()`);
    assert.equal(await evaluate(`document.querySelector('[data-slide-to="0"]').getAttribute('aria-pressed')`),'true');
    assert.equal(await evaluate(`document.querySelector('#business-vision').tagName`),'SECTION');
    assert.equal(await evaluate(`document.querySelector('#business-vision details, #business-vision summary')`),null);
    for(const id of ['features','rewards','how','ranks']) {
      assert.equal(await evaluate(`document.querySelector('#${id}').getBoundingClientRect().height>0`),true);
      assert.equal(await evaluate(`document.querySelector('#${id}').closest('details')`),null);
    }
    assert.equal(await evaluate(`document.querySelectorAll('.vision-rank-list li').length`),5);
    await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    assert.equal(await evaluate(`getComputedStyle(document.querySelector('.hero-content')).animationName`),'none');
    assert.equal(await evaluate(`getComputedStyle(document.documentElement).scrollBehavior`),'auto');
    await send('Emulation.setEmulatedMedia',{features:[]});
    console.log('PASS service navigation, focus restoration, manual portraits, fully visible vision chapters, reduced motion');
    await send('Emulation.setScriptExecutionDisabled',{value:true});
    await visit('/contact.html');
    assert.equal(await evaluate(`document.documentElement.scrollWidth<=innerWidth`),true);
    assert.match(await evaluate(`document.querySelector('.channel-card[data-email]').href`),/^mailto:/);
    assert.equal(await evaluate(`getComputedStyle(document.querySelector('.desktop-nav')).display`),'flex');
    await send('Emulation.setScriptExecutionDisabled',{value:false});
    console.log('PASS navigation and direct contact links without JavaScript');
    // Simulate a privacy mode that denies all localStorage access.
    const blockedStorage=await send('Page.addScriptToEvaluateOnNewDocument',{source:`Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Blocked','SecurityError')}});`});
    await visit('/contact.html'); await setTheme('light'); await setTheme('dark');
    await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:blockedStorage.identifier});
    console.log('PASS theme toggle with blocked browser storage');
    await visit('/unconfigured/contact.html');
    assert.equal(await evaluate(`document.querySelector('#submit-inquiry').disabled`),true);
    assert.match(await evaluate(`document.querySelector('#integration-status').textContent`),/not available/);
    console.log('PASS missing-endpoint fallback remains disabled with direct contact options');
    await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
    await visit('/configured/contact.html?category=7&intent=bulk');
    assert.equal(await evaluate(`document.querySelector('#category').value`),'7');
    assert.match(await evaluate(`document.querySelector('#message').value`),/bulk quote/);
    assert.equal(await evaluate(`document.querySelector('#submit-inquiry').disabled`),false);
    assert.match(await evaluate(`document.querySelector('[data-whatsapp]').href`),/^https:\/\/wa.me\/919876543210\?text=/);
    assert.equal(await evaluate(`document.querySelector('[data-email]').href`),'mailto:business@example.test');
    await evaluate(`window.form=document.querySelector('#inquiry-form'); form.addEventListener('submit',e=>e.preventDefault());
      function fill(name,value){form.elements.namedItem(name).value=value;form.elements.namedItem(name).dispatchEvent(new Event('input',{bubbles:true}));}
      fill('fullName','Test Customer');document.querySelector('[data-theme-toggle]').click();if(form.elements.fullName.value!=='Test Customer')throw Error('Theme cleared the form');fill('email','customer@example.test');fill('phone','bad-phone');fill('message','Need a solar installation in Patna.');form.elements.startedAt.value=Date.now()-10000;
      form.requestSubmit();`);
    assert.equal(await evaluate(`form.elements.phone.validity.valid`),false);
    await evaluate(`fill('phone','+91 98765 43210');form.requestSubmit();`);
    assert.equal(await evaluate(`document.querySelector('#submit-inquiry').disabled`),true);
    const requestId=await evaluate(`form.elements.requestId.value`);assert.ok(requestId);
    await evaluate(`form.requestSubmit();`);assert.equal(await evaluate(`form.elements.requestId.value`),requestId);
    const ack=async(origin,ok,id=requestId)=>evaluate(`window.dispatchEvent(new MessageEvent('message',{origin:${JSON.stringify(origin)},data:{type:'akshay-inquiry-result',requestId:${JSON.stringify(id)},ok:${ok},message:'Receiver rejected this inquiry.'}}))`);
    await ack('https://evil.test',true);assert.notEqual(await evaluate(`document.querySelector('#form-result').dataset.state`),'success');
    await ack('https://script.googleusercontent.com',true,'wrong-id');assert.notEqual(await evaluate(`document.querySelector('#form-result').dataset.state`),'success');
    await ack('https://script.googleusercontent.com',false);assert.equal(await evaluate(`document.querySelector('#form-result').dataset.state`),'error');
    assert.equal(await evaluate(`form.elements.fullName.value`),'Test Customer');
    await evaluate(`form.requestSubmit()`);assert.equal(await evaluate(`form.elements.requestId.value`),requestId);
    await ack('https://test-script.googleusercontent.com',true);assert.equal(await evaluate(`document.querySelector('#form-result').dataset.state`),'success');
    assert.equal(await evaluate(`document.querySelector('#continue-whatsapp').hidden`),false);
    assert.match(await evaluate(`decodeURIComponent(document.querySelector('#continue-whatsapp').href)`),/Need a solar installation/);
    assert.equal(await evaluate(`document.querySelector('#submit-inquiry').disabled`),true);
    await evaluate(`fill('message','A different requirement for commercial panels.');form.requestSubmit();`);
    assert.notEqual(await evaluate(`form.elements.requestId.value`),requestId);
    const editedId=await evaluate(`form.elements.requestId.value`);
    await ack('https://script.googleusercontent.com',true,editedId);
    assert.deepEqual(errors,[]);
    await evaluate(`window.originalTimeout=window.setTimeout;window.setTimeout=(fn,ms,...args)=>originalTimeout(fn,ms===45000?20:ms,...args);fill('message','Test preserving this request after a network timeout.');form.requestSubmit();`);
    await sleep(100);
    assert.equal(await evaluate(`document.querySelector('#form-result').dataset.state`),'error');
    assert.match(await evaluate(`document.querySelector('#form-result').textContent`),/could not confirm/);
    assert.equal(await evaluate(`form.elements.message.value`),'Test preserving this request after a network timeout.');
    assert.equal(await evaluate(`document.querySelector('#submit-inquiry').disabled`),false);
    console.log('PASS configured contact: category prefill, direct links, invalid phone, duplicate guard, forged acknowledgement rejection, failure preserves data, unchanged retry ID, confirmed success, WhatsApp details, changed payload new ID, timeout preserves data');
    console.log('PASS no runtime exceptions. Submission acknowledgements in this suite are simulated; no live inquiry sent.');
  } finally {if(ws)ws.close();chrome.kill();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
