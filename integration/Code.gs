/** Google Apps Script V8. Deploy as a web app executing as the owner.
 * Private Script Properties: SHEET_ID, NOTIFY_EMAIL (optional), ALLOWED_ORIGINS.
 * ALLOWED_ORIGINS is a comma-separated list of exact HTTPS website origins.
 */
const CATEGORIES = [
  'Real Estate & Plot Tie-Up',
  'Turnkey House Construction & Building Materials',
  'Bulk Manpower / Labour Supply',
  'Hotel / Grocery & Bulk Supply',
  'Home & Commercial Maintenance Services',
  'Transport & Logistics',
  'Wedding & Event Arrangements',
  'Solar Panel & Inverter / Battery Tie-Up',
  'Company Partnership / Business Collaboration',
  'Any Other Inquiry'
];
const HEADERS = ['Received at (Asia/Kolkata)', 'Reference', 'Name', 'Phone / WhatsApp', 'Email', 'Business / City', 'Category', 'Message', 'Follow-up status', 'Notification status', 'Payload hash'];

/** Run once from the Apps Script editor after signing into the business account.
 * Reuses a configured or bound spreadsheet. Never publishes or changes its sharing.
 * Re-running preserves existing leads and existing Script Property values.
 */
function setupInquiries() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw new Error('Another inquiry operation is running. Please try setup again.');
  try {
    const props = PropertiesService.getScriptProperties();
    const id = props.getProperty('SHEET_ID');
    const book = id ? SpreadsheetApp.openById(id)
      : SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.create('Akshay Group — Business Inquiries');
    // Persist immediately so an interrupted setup can reuse the same spreadsheet.
    props.setProperty('SHEET_ID', book.getId());
    let sheet = book.getSheetByName('Inquiries');
    if (!sheet) sheet = book.insertSheet('Inquiries');
    if (!sheet.getLastRow()) sheet.appendRow(HEADERS);
    else {
      const existing = sheet.getRange(1, 1, 1, HEADERS.length).getValues()[0];
      if (!HEADERS.every((name, index) => existing[index] === name)) {
        throw new Error('The existing Inquiries tab has different columns. Rename that tab or use a new spreadsheet; your data has not been changed.');
      }
    }
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold').setBackground('#0b1120').setFontColor('#f5f0e8');
    sheet.setColumnWidths(1, HEADERS.length, 180);
    sheet.setColumnWidth(7, 280);
    sheet.setColumnWidth(8, 420);
    const defaults = {
      ALLOWED_ORIGINS: 'https://akshaygroupofcompany.com',
      NOTIFY_EMAIL: 'akshaybabu1661@gmail.com',
      MAX_DAILY_INQUIRIES: '200'
    };
    Object.keys(defaults).forEach(key => {
      // An empty NOTIFY_EMAIL intentionally disables notifications; preserve it.
      if (props.getProperty(key) === null) props.setProperty(key, defaults[key]);
    });
    SpreadsheetApp.flush();
    const result = {
      sheetUrl: book.getUrl(),
      notificationEmail: props.getProperty('NOTIFY_EMAIL') || 'Disabled',
      allowedOrigins: props.getProperty('ALLOWED_ORIGINS'),
      remainingEmailQuota: MailApp.getRemainingDailyQuota()
    };
    console.log('Setup complete. Keep the spreadsheet private. ' + JSON.stringify(result));
    return result;
  } finally { lock.releaseLock(); }
}

function doGet() {
  return HtmlService.createHtmlOutput('Akshay Group inquiry receiver. Submit inquiries through the official website.');
}
function doPost(e) {
  const p = e && e.parameter || {};
  const props = PropertiesService.getScriptProperties();
  const allowed = (props.getProperty('ALLOWED_ORIGINS') || '').split(',').map(s => s.trim()).filter(s => /^https:\/\/[^/]+$/.test(s));
  const origin = allowed.includes(p.replyOrigin) ? p.replyOrigin : '';
  const id = String(p.requestId || '').slice(0, 100);
  const answer = (ok, message) => acknowledgement(origin, id, ok, message);
  if (!origin) return HtmlService.createHtmlOutput('This website is not configured for inquiries.');
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(id)) return answer(false, 'Please reload the page and try again.');
  if ((e.contentLength || 0) > 30000) return answer(false, 'Your inquiry is too long. Please shorten it.');
  const data = {};
  ['fullName','phone','email','company','category','message'].forEach(k => data[k] = String(p[k] || '').trim());
  const age = Date.now() - Number(p.startedAt);
  const valid = !p.website && Number.isFinite(age) && age >= 3000 &&
    data.fullName.length >= 2 && data.fullName.length <= 100 &&
    data.phone.length <= 25 && /^\+?[\d\s()-]+$/.test(data.phone) && /^\d{10,15}$/.test(data.phone.replace(/\D/g, '')) &&
    data.email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email) &&
    data.company.length <= 160 && /^[0-9]$/.test(data.category) &&
    data.message.length >= 10 && data.message.length <= 5000;
  if (!valid) return answer(false, 'Please check your name, phone, email, category and message, then try again.');
  const hash = digest(JSON.stringify(data));
  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    locked = lock.tryLock(20000);
    if (!locked) return answer(false, 'We are receiving other inquiries. Your details are preserved; please try again.');
    const sheetId = props.getProperty('SHEET_ID');
    if (!sheetId) throw new Error('Missing SHEET_ID');
    const book = SpreadsheetApp.openById(sheetId);
    let sheet = book.getSheetByName('Inquiries');
    if (!sheet) sheet = book.insertSheet('Inquiries');
    if (!sheet.getLastRow()) { sheet.appendRow(HEADERS); sheet.setFrozenRows(1); }
    // Durable idempotency: checked in the sheet, under the same lock as insertion.
    const rows = sheet.getLastRow();
    const match = rows > 1 ? sheet.getRange(2, 2, rows - 1, 1).createTextFinder(id).matchEntireCell(true).findNext() : null;
    if (match) {
      return sheet.getRange(match.getRow(), 11).getValue() === hash
        ? answer(true, 'Your inquiry has been saved.')
        : answer(false, 'This reference was already used. Please reload the page before sending a different inquiry.');
    }
    // Basic abuse controls. Origin is a routing check, not authentication.
    const cache = CacheService.getScriptCache();
    const emailKey = 'email:' + digest(data.email.toLowerCase());
    const hourKey = emailKey + ':' + Math.floor(Date.now() / 3600000);
    const today = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd');
    const dailyState = JSON.parse(props.getProperty('DAILY_INQUIRIES') || '{}');
    const count = Number(cache.get(hourKey) || 0);
    const daily = dailyState.date === today ? Number(dailyState.count || 0) : 0;
    const limit = Math.max(1, Number(props.getProperty('MAX_DAILY_INQUIRIES')) || 200);
    if (count >= 5 || daily >= limit) return answer(false, 'The inquiry limit has been reached. Please try later or use a direct contact option.');
    cache.put(hourKey, String(count + 1), 3600);
    // Persist the global daily ceiling under the lock; unlike cache it cannot be evicted.
    props.setProperty('DAILY_INQUIRIES', JSON.stringify({date: today, count: daily + 1}));
    const received = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd HH:mm:ss');
    const notify = props.getProperty('NOTIFY_EMAIL');
    sheet.appendRow([received, id, safeCell(data.fullName), safeCell(data.phone), safeCell(data.email), safeCell(data.company), CATEGORIES[Number(data.category)], safeCell(data.message), 'New', notify ? 'Pending' : 'Disabled', hash]);
    SpreadsheetApp.flush();
    const row = sheet.getLastRow();
    // Once saved, notification failures must never tell the customer to resubmit.
    if (notify) {
      let notification = 'Sent';
      try {
        if (MailApp.getRemainingDailyQuota() < 1) throw new Error('Email quota unavailable');
        MailApp.sendEmail({to: notify, replyTo: data.email, name: 'Akshay Group Website', subject: 'New inquiry: ' + CATEGORIES[Number(data.category)], body: [
          'New website inquiry', 'Reference: ' + id, 'Received (Asia/Kolkata): ' + received,
          'Name: ' + data.fullName, 'Phone / WhatsApp: ' + data.phone, 'Email: ' + data.email,
          'Business / City: ' + (data.company || 'Not provided'), 'Category: ' + CATEGORIES[Number(data.category)],
          '', data.message, '', 'Review and update follow-up status in your private inquiry sheet.'
        ].join('\n')});
      } catch (err) { notification = 'Failed — review Sheet and email quota'; console.error('Inquiry notification failed: ' + id); }
      try { sheet.getRange(row, 10).setValue(notification); } catch (err) { console.error('Notification status update failed: ' + id); }
    }
    return answer(true, 'Your inquiry has been saved.');
  } catch (err) {
    console.error('Inquiry processing failed: ' + id);
    return answer(false, 'We could not confirm receipt. Your details are preserved. Retry unchanged or contact us directly.');
  } finally { if (locked) lock.releaseLock(); }
}
function safeCell(value) {
  // Prevent spreadsheet formula injection, including leading whitespace/control characters.
  return /^[\s\u0000-\u001f]*[=+@-]/.test(value) ? "'" + value : value;
}
function digest(value) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, value).map(b => ('0' + ((b + 256) % 256).toString(16)).slice(-2)).join('');
}
function acknowledgement(origin, requestId, ok, message) {
  const encode = value => JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  const payload = {type: 'akshay-inquiry-result', requestId, ok, message};
  // Apps Script runs HTML in a sandbox iframe. The top window is the website.
  return HtmlService.createHtmlOutput('<!doctype html><html><body><script>window.top.postMessage(' + encode(payload) + ',' + encode(origin) + ');</script></body></html>')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
