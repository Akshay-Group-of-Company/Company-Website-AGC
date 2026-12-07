/* Shared enhancement for the existing static site. No private configuration. */
(() => {
  'use strict';
  const config = window.AKSHAY_CONFIG || {};
  const phone = String(config.whatsappNumber || '').replace(/\D/g, '');
  const hasWhatsApp = /^[1-9]\d{9,14}$/.test(phone);
  const hasEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(config.email || '');
  const greeting = 'Hello Akshay Group of Company, I would like to enquire about your services. Please contact me regarding my requirement.';
  const whatsappUrl = message => `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
  document.querySelectorAll('[data-whatsapp]').forEach(link => {
    link.hidden = !hasWhatsApp;
    if (!hasWhatsApp) return;
    link.href = whatsappUrl(greeting);
    link.target = '_blank'; link.rel = 'noopener noreferrer'; link.hidden = false;
  });
  document.querySelectorAll('[data-email]').forEach(link => {
    link.hidden = !hasEmail;
    if (!hasEmail) return;
    link.href = `mailto:${config.email}`;
    (link.querySelector('[data-email-label]') || link).textContent = config.email;
    link.hidden = false;
  });
  const unavailable = document.querySelector('#direct-unavailable');
  if (unavailable) unavailable.hidden = hasEmail || hasWhatsApp;
  const form = document.querySelector('#inquiry-form');
  if (!form) return;
  const result = document.querySelector('#form-result');
  const button = document.querySelector('#submit-inquiry');
  const continuation = document.querySelector('#continue-whatsapp');
  const status = document.querySelector('#integration-status');
  const field = name => form.elements.namedItem(name);
  const endpointReady = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(config.formEndpoint || '');
  status.textContent = endpointReady ? '' : 'Online form submission is not available yet. Please contact us directly on WhatsApp or by email.';
  button.disabled = !endpointReady;
  if (endpointReady) form.action = config.formEndpoint;
  field('startedAt').value = Date.now();
  field('replyOrigin').value = location.origin;
  const params = new URLSearchParams(location.search);
  const category = params.get('category');
  if (/^[0-9]$/.test(category || '')) field('category').value = category;
  const intents = {vendor: 'I would like to register as a vendor / join your network.\nServices offered: \nLocations served: \nCapacity: ', partnership: 'I would like to discuss a business partnership.\nBusiness proposal: \nLocation: ', bulk: 'I would like to request a bulk quote.\nProducts / services: \nQuantity: \nDelivery location: \nTimeline: '};
  if (intents[params.get('intent')]) field('message').value = intents[params.get('intent')];
  let busy = false, completed = false, timer, lastPayload = '', requestId = '';
  const report = (message, state) => { result.textContent = message; result.dataset.state = state; result.focus(); };
  const validatePhone = () => {
    const value = field('phone').value.trim();
    const valid = /^\+?[\d\s()-]+$/.test(value) && /^\d{10,15}$/.test(value.replace(/\D/g, ''));
    field('phone').setCustomValidity(valid ? '' : 'Enter a valid phone number with 10–15 digits.');
  };
  field('phone').addEventListener('input', validatePhone);
  ['fullName', 'message'].forEach(name => field(name).addEventListener('input', () => {
    const min = name === 'fullName' ? 2 : 10;
    field(name).setCustomValidity(field(name).value.trim().length >= min ? '' : `Please enter at least ${min} characters.`);
  }));
  // Match native validation with persistent, accessible inline feedback.
  form.querySelectorAll('.field input, .field select, .field textarea').forEach(input => {
    const error = document.createElement('p');
    error.id = `${input.id}-error`; error.className = 'field-error'; error.hidden = true;
    input.parentElement.append(error);
    const describedBy = input.getAttribute('aria-describedby') || '';
    input.setAttribute('aria-describedby', `${describedBy} ${error.id}`.trim());
    const showError = () => {
      const invalid = !input.validity.valid;
      input.setAttribute('aria-invalid', String(invalid));
      error.textContent = invalid ? input.validationMessage : '';
      error.hidden = !invalid;
    };
    input.addEventListener('invalid', showError);
    input.addEventListener('blur', () => { if (input.value || input.getAttribute('aria-invalid') === 'true') showError(); });
    input.addEventListener('input', () => { if (input.getAttribute('aria-invalid') === 'true') showError(); });
  });
  const counter = document.querySelector('#message-count');
  const updateCount = () => { if (counter) counter.textContent = `${field('message').value.length.toLocaleString('en-IN')} / 5,000 characters`; };
  field('message').addEventListener('input', updateCount); updateCount();
  const payload = () => JSON.stringify(['fullName','phone','email','company','category','message'].map(name => field(name).value.trim()));
  function release() { busy = false; form.setAttribute('aria-busy', 'false'); button.disabled = !endpointReady; button.textContent = 'Send Inquiry ↗'; }
  form.addEventListener('input', () => {
    if (completed) { completed = false; continuation.hidden = true; release(); result.textContent = ''; }
  });
  form.addEventListener('submit', event => {
    if (busy || completed || !endpointReady) { event.preventDefault(); return; }
    validatePhone();
    ['fullName','email','company','message'].forEach(name => { field(name).value = field(name).value.trim(); });
    if (!form.reportValidity()) { event.preventDefault(); return; }
    if (field('website').value) { event.preventDefault(); report('Unable to submit this inquiry. Please use a direct contact option.', 'error'); return; }
    if (Date.now() - Number(field('startedAt').value) < 3000) { event.preventDefault(); report('Please take a moment to review your details, then try again.', 'error'); return; }
    const current = payload();
    // Keep the same ID on an unchanged retry: a timed-out request may already be saved.
    if (current !== lastPayload) { requestId = crypto.randomUUID(); lastPayload = current; }
    field('requestId').value = requestId;
    busy = true; form.setAttribute('aria-busy', 'true'); button.disabled = true; button.textContent = 'Sending your inquiry…'; continuation.hidden = true;
    result.dataset.state = ''; result.textContent = 'Please wait while we confirm your inquiry has been saved.';
    timer = setTimeout(() => {
      release(); report('We could not confirm receipt. Your details are still here. Retry without changing them to avoid a duplicate, or contact us directly.', 'error');
    }, 45000);
    // Native POST to a hidden iframe avoids opaque fetch responses. Only a validated
    // acknowledgement from Apps Script can display success.
  });
  window.addEventListener('message', event => {
    if (!/^https:\/\/(?:[a-z0-9-]+-)?script\.googleusercontent\.com$/.test(event.origin) && event.origin !== 'https://script.google.com') return;
    const data = event.data;
    if (!data || data.type !== 'akshay-inquiry-result' || !requestId || data.requestId !== requestId || payload() !== lastPayload) return;
    clearTimeout(timer);
    if (data.ok === true) {
      busy = false; completed = true; form.setAttribute('aria-busy', 'false'); button.disabled = true; button.textContent = 'Inquiry received ✓';
      report(`Thank you! Your inquiry has been saved. Reference: ${requestId}. Our team will contact you about your requirement.`, 'success');
      if (hasWhatsApp) {
        const label = field('category').selectedOptions[0].textContent;
        continuation.href = whatsappUrl(`Hello Akshay Group of Company, I submitted inquiry ${requestId}.\nName: ${field('fullName').value}\nPhone: ${field('phone').value}\nEmail: ${field('email').value}\nBusiness / city: ${field('company').value || 'Not provided'}\nCategory: ${label}\nRequirement: ${field('message').value}`);
        continuation.target = '_blank'; continuation.rel = 'noopener noreferrer'; continuation.hidden = false;
      }
    } else { release(); report(typeof data.message === 'string' ? data.message : 'Unable to save your inquiry. Your details are preserved; please try again.', 'error'); }
  });
})();
