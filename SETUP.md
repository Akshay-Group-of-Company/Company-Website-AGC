# Inquiry form setup and publishing

The site remains static HTML/CSS/JavaScript; there is no build step. Publish the contents of `page/` using the current hosting configuration. Keep `CNAME` unchanged. The original founder slider and business-model sections remain; the unsaved waitlist confirmation was replaced by a link to the inquiry page.

## Current configuration

The business supplied WhatsApp **+91 89690 82538** and the current contact email **akshaybabu1661@gmail.com**. Both are configured in `site-config.js`. The supplied Google Apps Script `/exec` URL is configured and Send Inquiry is enabled. Signed-out access and a live form submission now pass: Google acknowledged saving the labelled test inquiry, the success message and WhatsApp continuation appeared, and a retry using the same reference was acknowledged. The test reference is `de8a09a3-8c9f-48c3-8185-2547ce1cc037`. Check the private Sheet and notification inbox for that test; neither was inspected by the development agent. Publish the updated static files to apply this configuration to the public website.

## 1. Add verified contact details

In `site-config.js`, set `whatsappNumber` to international digits only (country code + number, without +) and `email` to the official business email. These two values and the web-app URL are public. Do not put passwords, private keys, OAuth tokens or spreadsheet credentials in this file. Direct WhatsApp links open a prefilled greeting; no WhatsApp API or paid messaging service is used. After a confirmed save, a separate WhatsApp link contains the inquiry details; opening it does not send a message automatically.

## 2. Quick setup: create the Sheet and receiver

Use this path if you have not created the Google Sheet or Apps Script deployment yet.

1. Sign in to the business's Google account and open [Google Apps Script](https://script.google.com/). Create a new project named **Akshay Group Inquiries**.
2. Replace the editor's default `Code.gs` contents with the complete contents of [`integration/Code.gs`](integration/Code.gs).
3. In Project Settings, enable **Show appsscript.json manifest file in editor**. Return to the editor and replace `appsscript.json` with [`integration/appsscript.json`](integration/appsscript.json). It specifies India time, the V8 runtime and permission to access spreadsheets and send email; it does not request Gmail inbox access.
4. Select **setupInquiries** in the editor's function menu and click **Run**. Authorize the requested access under the business account. This creates an inquiry spreadsheet, initializes the columns and stores these defaults in Script Properties:
   - `SHEET_ID`: created spreadsheet ID.
   - `ALLOWED_ORIGINS`: `https://akshaygroupofcompany.com`.
   - `NOTIFY_EMAIL`: `akshaybabu1661@gmail.com`.
   - `MAX_DAILY_INQUIRIES`: `200`.
5. Open the **Execution log** to find the spreadsheet URL. Verify the Sheet's sharing is restricted to appropriate business staff. The helper never publishes the Sheet, changes sharing, or sends a test email. Re-running it reuses the same Sheet and preserves inquiries and explicitly configured settings. If this script is bound to a Sheet, it reuses that Sheet instead of creating another.
6. Click **Deploy ? New deployment ? Web app**. Select **Execute as: Me** and **Who has access: Anyone**, including visitors who are not signed into Google. Authorize if prompted. Organizational account policy may prevent public access; if so, an administrator must enable it or an alternative receiver must be used.
7. Copy the deployed URL ending in **`/exec`**. Paste it into `formEndpoint` in [`site-config.js`](site-config.js), or send that public deployment URL to your developer. Do not send passwords, OAuth tokens or your Google login. Never use the editor-only `/dev` URL.
8. Publish the updated static files and run the live acceptance checks below before advertising the form as working. Verify a real Sheet row, the confirmed-success UI and notification email at `akshaybabu1661@gmail.com`. Account setup has not been run or authorized by the development agent.

When changing receiver code later, update its deployment to a new version. For staging, use a separate Sheet/deployment and add the exact HTTPS staging origin to `ALLOWED_ORIGINS`.

If you already have an existing Sheet, set its spreadsheet ID as `SHEET_ID` in Project Settings ? Script Properties **before** running `setupInquiries`. The helper refuses to overwrite an existing `Inquiries` tab with incompatible columns. To disable notifications, set `NOTIFY_EMAIL` to an empty value. Setup preserves an explicitly empty value. Custom origins and inquiry limits are also preserved.

If an incognito visit to the `/exec` URL opens Google sign-in, the deployment is not accessible anonymously. Update access to **Anyone** (choose the option that permits signed-out visitors). If your account only offers organization-restricted choices, your Workspace administrator must enable public deployments or you must deploy from an account that permits them.

Google references: [Web app deployment](https://developers.google.com/apps-script/guides/web), [authorization scopes](https://developers.google.com/apps-script/concepts/scopes).

## How submission works

A native POST targets a hidden iframe. The Apps Script receiver validates the fields and saves the row under a lock, then sends an acknowledgement to the exact allowed website origin. The frontend accepts only Google Apps Script response origins and a matching inquiry reference and payload. This avoids treating an opaque `fetch(..., {mode: 'no-cors'})` response as proof of delivery. No customer data is put in a URL or persistent browser storage. Only the separately selected WhatsApp link uses query parameters.

Rows contain timestamp in Asia/Kolkata, inquiry reference, name, phone, email, business/city, category, complete message, follow-up status, email status and payload hash. Name, phone, email and message cells are protected against formula injection. Retries with the same reference and data return the existing success rather than creating a second row. A lock prevents simultaneous retries from duplicating rows. An unchanged retry keeps the reference for the life of the loaded page; reloading or opening another tab generates a new reference.

Email uses MailApp, the visitor address as reply-to, and a plain-text message containing every inquiry field. A saved inquiry remains successful if email fails; check the notification-status column and follow up from the Sheet. Pending can mean an execution was interrupted. Review failed/pending notifications manually; notifications are not automatically retried.

## Spam controls and operating limits

Honeypot, minimum completion time, server validation, length limits, hashed per-email hourly limits and a global counter provide basic protection. The hourly counter uses Google CacheService and can be evicted, so it is approximate. The global daily ceiling is stored in Script Properties under a lock and resets by date in Asia/Kolkata. Do not manually edit the automatically maintained `DAILY_INQUIRIES` property. Allowed origins route acknowledgements and do not authenticate callers. A determined bot can bypass these controls. If abuse occurs, use a server-verified CAPTCHA or a gateway with durable rate limits; no CAPTCHA credentials have been invented or embedded.

Apps Script and MailApp have account-dependent quotas that can change. The current published consumer-account email allowance is limited; check the official quota table for your account. The receiver checks remaining mail quota and records failures without discarding saved inquiries. Sheet access/execution quota failures can prevent saving, in which case the form preserves inputs and never promises success. No monthly paid API is required, but availability and quotas are controlled by Google.

Quota reference: https://developers.google.com/apps-script/guides/services/quotas

## Required live acceptance checks

- On desktop, tablet and mobile, open Home and Contact; check navigation, no horizontal overflow, keyboard focus, labels and all eight service cards.
- Check every card selects its matching inquiry category. Check partner/vendor/bulk links prefill the correct context.
- Check real WhatsApp destination and greeting, official mailto address and floating button on both pages.
- In an incognito browser signed out of Google, submit one complete inquiry on the published HTTPS domain. Verify exactly one Sheet row, timestamp, all fields and a visible confirmed success.
- Confirm notification email arrives and Reply targets the customer. Test notification disabled and quota/failure paths with a staging receiver.
- Double-click Send, retry after a simulated timeout, test invalid phone/email, whitespace-only name/message, invalid category, honeypot and rapid submissions. Confirm no extra rows for unchanged retries.
- Test connection failure and an invalid deployment URL. The form must retain data and show no false success. Test Google acknowledgement from the actual deployment: sandbox/postMessage behavior cannot be fully validated without a live receiver.
- Inspect the console for CSP or framing errors. If hosting sets restrictive frame-src/form-action policies, allow the deployed Google Apps Script origins (script.google.com and script.googleusercontent.com and its subdomains).
- Verify page titles, canonical URLs, Open Graph tags, sitemap and robots on the published host. No Lighthouse score is claimed until measured there.

## Privacy and maintenance

Restrict the Sheet and script to staff who need lead access. Set a retention period and periodically remove old inquiries. Respond to correction/deletion requests and review the supplied privacy wording against actual business practices before publishing. Use `Follow-up status` to record New / Contacted / Quoted / Closed. No invented ratings, opening hours, service coverage or street address are included. Organization structured data uses only the existing name, domain and Patna/Bihar location.

## Files

- Modified: `index.html` (services, navigation, partner CTAs, SEO and truthful waitlist replacement).
- Added: `contact.html`, `business.css`, `business.js`, `theme.css`, `theme.js`, `site.js`, `site-config.js`, `inquiry-categories.json`, `robots.txt`, `sitemap.xml`.
- Integration: `integration/Code.gs`, `integration/appsscript.json` and this setup guide. The receiver includes the `setupInquiries` editor helper.
- Checks: `tests/integration.test.cjs`, `tests/setup.test.cjs`, `tests/check_site.py`, and `tests/browser-check.cjs` (Chrome, Node 22+). The standard browser suite uses simulated acknowledgements and does not send live inquiries. `tests/live-integration-check.cjs` checks signed-out access; pass `--submit-test` only to deliberately send a labelled test inquiry and repeat its reference once.
- Added optimized WebP logo and founder images; original images and CNAME remain in place.

## Appearance, navigation and device layouts

The header has a compact native modal menu at widths up to 1180px. It supports keyboard focus, Escape, backdrop dismissal, same-page service navigation and focus restoration. Browsers without native dialog support, or with JavaScript disabled, retain visible header links. Direct WhatsApp/email links are available in static HTML as well as enhanced from `site-config.js`.

The theme button switches between light and dark. On the first visit it follows the device appearance. A manual choice is saved under `akshay-theme` in local storage, shared across pages and synchronized across tabs. Clear that key to follow the device again. If storage is blocked, the toggle still works for the current page. `theme.js` runs before rendering to avoid a flash of the opposite theme.

`business.css` contains the shared layout and components; `theme.css` contains semantic color palettes. `site.js` handles navigation, progressive scroll reveals, the back-to-top button and manual/swipe portrait controls. There is no timed carousel. Reduced-motion settings disable animations and smooth scrolling. System fonts avoid external font requests. Founder images have dimensions to reserve layout space and load lazily.

The service grid uses three columns on large screens, two on tablets and one on phones. Below 960px the contact form and supporting content stack; below 600px form fields stack. Inputs remain 16px to prevent unwanted mobile zoom. The floating WhatsApp control becomes an icon on small screens and respects device safe areas.

## Technical SEO

Both pages include unique titles/descriptions, one H1, canonical URLs, locale metadata, Open Graph and Twitter large-image tags, and a 1200 x 630 branded social preview. Structured data links the Organization, WebSite, service OfferCatalog and page; Contact adds breadcrumb data. Only supplied business information is used. A LocalBusiness rich-result claim, street address, ratings, opening hours and service guarantees have not been invented.

All eight service descriptions remain static HTML with category-specific inquiry links. A visible FAQ answers common inquiry questions. The business model, rewards, process and rank journey are fully visible static sections. The sitemap lists the two canonical pages. `robots.txt` excludes development support folders; this is indexing guidance, not access control. `.nojekyll` serves this static project without template processing on GitHub Pages.

`images/social-cover.svg` is the editable source for `images/social-cover.png`. To intentionally regenerate the PNG, use `node tests/browser-check.cjs --render-social` with Node 22+ and installed Chrome. The regular browser suite does not regenerate it or submit live inquiries.

SEO implementation follows [Google's SEO starter guide](https://developers.google.com/search/docs/fundamentals/seo-starter-guide). Search Console indexing, real traffic, search rankings and field performance must be assessed after publishing; metadata alone does not establish those outcomes.

Shared UI assets use the release query `v=20261207-ux`; the updated contact configuration uses `v=20261207-email`. Increment the relevant query when publishing future revisions so returning visitors receive current files.

## Updating the existing email notification recipient

The current website email and new-project setup default are `akshaybabu1661@gmail.com`. The already deployed Apps Script stores its recipient separately. In that Google project, open **Project Settings ? Script properties**, change **NOTIFY_EMAIL** to **akshaybabu1661@gmail.com**, and save. The receiver reads this property on each submission. Changing `site-config.js` or re-running `setupInquiries` does not overwrite an existing recipient. The development agent has not changed or verified the live Google property.

## Architectural reference design

`presentation.css` applies the supplied reference's ivory/gold direction to both pages, with a full photographic hero, gold ribbons, larger wordmark, floating opportunity card and service shortcut strip on Home. The native menu opens below 1181px; smaller screens place the architectural image below the main actions. Dark theme, reduced-motion handling and inquiry behavior remain supported. The image is an illustrative architectural concept, not a claim that the pictured buildings are company projects.

The final assets are `images/architecture-hero-v2.webp` (1672px wide, 208,140 bytes) and `images/architecture-hero-v2-mobile.webp` (960px wide, 78,720 bytes), selected with `srcset`/`sizes`. The built-in image generation tool produced the artwork; WebP export and downscaling were used for web delivery. All interface text, ribbons, icons and controls remain native HTML/SVG/CSS.

### Final artwork prompt

Use case: ads-marketing. Asset type: photographic architectural background for the Akshay Group of Company website hero, inspired by an ivory-and-gold luxury business website. Generate an original photorealistic architectural visualization only, NOT a webpage or UI mockup. Wide panoramic landscape composition, approximately 16:9. The RIGHT TWO THIRDS show a sophisticated modern mixed-use business and residential district in India, a prominent mid-rise corner office building with tall blue-grey glass windows, warm ivory stone facade, elegant bronze/gold frames and sunlit interiors, flanked by taller residential buildings receding at far right. Street-level gardens, neat trees and lawns, broad clean pavement along the bottom. A low three-quarter camera angle, highly realistic architecture and glass reflections. Sunset / golden-hour lighting, calm pale blue sky with a soft warm cream glow at left. Main building is on the right around 70% of canvas, with its roof comfortably below the top edge. LEFT THIRD should have very low detail: softly lit pale ivory sky and atmospheric open space, with at most faint distant skyline near the bottom, so large dark website text can be overlaid. Premium, polished, aspirational, believable proportions. No people in foreground. No text, no logos, no company names, no UI, no cards, no buttons, no watermarks, no decorative gold ribbons (those will be added in code).

## Business vision and growth journey

`#business-vision` is an ordinary labelled section, with no `details`, `summary`, plus button or expand/collapse behavior. Its four visible chapters retain the original business-model, rewards, process and rank content. Model cards, consistent line icons, a navy rewards band, numbered process steps and a responsive rank timeline match the ivory/gold design. Existing `#features`, `#rewards`, `#how` and `#ranks` links remain valid. The FAQ retains its separate native disclosure interaction. Shared styles for the removed business-vision accordion have been deleted.

The shared base and presentation stylesheets use `v=20261207-vision` for this release. The Google form receiver and account settings are unchanged.

## Shared typography and component design

The opening brand statement sets the typography across Home and Contact. `theme.css` defines `--font-display`, `--font-body` and `--font-ui`, using Georgia with a Times New Roman fallback. `presentation.css` applies a common heading, body, label and card scale to the entire site. The Hindi tagline retains a Devanagari-capable font stack. System fonts avoid external font requests.

Services, inquiry steps, partnerships, leadership, the visible business vision, FAQs, footer and Contact now share the ivory/navy/gold treatment, consistent spacing and larger text. Service descriptions are at least 16px, form controls remain 16px, and mobile reward items stack for easier reading. Existing form validation, inquiry parameters and Google receiver settings are unchanged.

The three stylesheets and the social preview image use the `20261207-typography` release query. The social SVG source was restyled and its PNG rendered locally; no new generated photograph was needed.
