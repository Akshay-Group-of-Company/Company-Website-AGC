# Verification results

Verification completed on 7 December 2026. The business deployed the Google receiver, which was tested live. The development agent did not publish the static website files.

## Passed

- `node --check business.js` and `node --check theme.js`.
- `node --test tests/integration.test.cjs tests/setup.test.cjs`: 19 tests total. Eight cover the setup helper: creation and defaults, repeat-run preservation, bound and configured Sheet reuse, custom/disabled email settings, incompatible headers, lock contention and manifest scopes. Setup-helper tests use mocked services; the development agent did not run account provisioning in Google. The other eleven cover the receiver. The Apps Script services are mocked: field and format validation, origin/reference checks, complete row storage, notification reply-to, durable idempotency, changed-data rejection, notification failure without losing the lead, spreadsheet failure, disabled email, formula/HTML injection defenses, and rate limits.
- `python tests/check_site.py`: both pages have a single H1, unique IDs, valid local links and anchors, image alt text, eight service cards and ten inquiry categories. The former unsaved waitlist success handler is gone.
- `tests/browser-check.cjs` using installed headless Chrome and Node 25: Home and Contact in **both light and dark themes** at 320, 360, 390, 640, 768, 960, 1024, 1440 and 1920 pixel widths. No horizontal overflow or clipped header controls; navigation and appearance controls have at least 44px height. Input text remains 16px. Also checked a short 844 × 390 landscape layout. No JavaScript runtime exceptions. External Google Fonts were blocked during these checks, so fallback fonts were also exercised.
- Appearance checks: first visit follows the device setting, device changes update the theme until a manual choice is made, Enter activates the theme button, the manual choice persists across page navigation, accessible labels and browser theme-color metadata update, the toggle works when local storage is blocked, and changing theme preserves entered form values.
- The real static configuration is checked for WhatsApp `+91 89690 82538` and email `akshaybabu1661@gmail.com`. Link destinations are verified; no WhatsApp message or email was sent.
- Configured-receiver browser checks use **test-only** contact details and an endpoint served by the local test server. Verified category/bulk context, WhatsApp URL/greeting, mailto URL, invalid phone rejection, submission lock, rejection of wrong-origin/wrong-reference acknowledgements, retry after receiver error, unchanged request reference, confirmed-success UI, detailed WhatsApp continuation, new reference for edited inquiry, and timeout error retaining entered data. Acknowledgements are simulated; no real inquiry or email was sent.
- Visually inspected mobile dark Contact, desktop light Contact, and the light services grid. Screenshots from the run are stored outside the published folder in `../.qa/`.
- Optimized local image copies: logo 8,622 bytes; founder office 42,672 bytes; founder portrait 42,852 bytes. Original assets remain available.

## Remaining acceptance checks

Inspect the private Sheet for the test reference and confirm the notification email arrived. Publish the updated static files and run the website acceptance checklist in `SETUP.md` on the actual public host. Anonymous receiver access and actual cross-origin acknowledgement behavior have passed. WhatsApp and email links are active with the business-supplied details. Physical devices and Safari/Firefox were not available; responsive checks used Chrome device emulation.

The public website could not be inspected through the available web tool. No production Lighthouse score, search ranking, inbox delivery or direct inspection of private Sheet contents is claimed.

## Re-run

From this directory:

```powershell
node --check business.js
node --check theme.js
node --test tests/integration.test.cjs tests/setup.test.cjs
python tests/check_site.py
# Node 22+ with built-in WebSocket, and Google Chrome:
node tests/browser-check.cjs
```

Set `CHROME_PATH` if Chrome is installed elsewhere. The browser test starts only a local HTTP server and a temporary headless browser profile. It does not modify the public contact configuration or submit real customer data.

## Live deployment check

The public `/exec` URL supplied by the business is stored in `site-config.js`. A signed-out request reached the expected receiver with HTTP 200, without Google sign-in. The isolated Chrome test served the current local website files at their expected HTTPS origin and submitted one inquiry labelled **TEST Website Integration Check** using the supplied business phone/email.

- Reference: `de8a09a3-8c9f-48c3-8185-2547ce1cc037`.
- Google returned `ok: true` and "Your inquiry has been saved" from its actual Apps Script sandbox origin; the frontend accepted the matching acknowledgement and displayed confirmed success.
- The post-success WhatsApp continuation was available.
- An identical native POST using the same reference was acknowledged successfully, exercising the deployed idempotency path. Local receiver tests separately confirm this path does not append a second row or send another notification.
- Direct Sheet row counts and inbox delivery were not inspected. Check the Sheet for the reference. That original test predates the contact-email update; its inbox recipient has not been re-verified. The labelled test row can be removed after verification.
- The machine-readable report is outside the published folder at `../.qa/live-inquiry-result.json`.

```powershell
# Read-only public-access check (Node 22+):
node tests/live-integration-check.cjs
# Deliberately sends a new labelled inquiry using configured business contact details,
# then retries the same reference. May create a Sheet row and email notification:
node tests/live-integration-check.cjs --submit-test
```

The full browser checker serves local files in an isolated Chrome session at the expected website origin. This does not publish files or change DNS/the public website. The `/macros/library/` link is not used by the website. No further test inquiries are needed for this verified deployment unless code or configuration changes.

## UI and SEO refinement verification

The complete Home and Contact layouts were refined with a compact modal mobile menu, vector hero artwork, a clearer inquiry journey, direct contact cards, a visible FAQ and a visible section retaining the original business model. Shared CSS replaced the old inline stylesheet and duplicate overrides. There are no external font or animation-library requests.

Chrome checks pass at 320, 360, 390, 640, 768, 960, 1024, 1440 and 1920 pixels in both themes. Checks include menu bounds, 44px header controls, opening/closing, Escape, focus restoration, same-page navigation, short landscape overflow, manual founder portraits, reduced motion, no-JavaScript navigation/contact links and blocked local storage. Form success/error/retry behavior is tested using simulated Google acknowledgements, with no new live inquiry sent.

Static checks validate image dimensions and alt text, unique IDs, one H1, local links, canonical/OG consistency, description lengths, large-image social metadata, JSON-LD parsing, all eight service entries and Contact breadcrumbs. The 1200 x 630 social PNG was rendered from the local SVG source. The 19 receiver/setup tests still pass.

Visually reviewed phone Home, phone menu, dark Contact, desktop Home, service cards and the social preview. No Lighthouse score or real search ranking is claimed. Physical Safari and Firefox testing remains outside the available environment.

## Contact email update

Updated the public configuration, both pages' static email links/text and Organization/ContactPoint structured data, setup default, and regression-check expectations to `akshaybabu1661@gmail.com`. The configuration script has a new cache-version query. Static checks and existing receiver/setup tests pass. The existing Google `NOTIFY_EMAIL` property requires the account owner's update; notifications to the new address are not claimed as verified. No new live test inquiry was sent for this change.

## Architectural reference update

Checked Home and Contact in light/dark themes from 320px to 1920px, including 1180px/1280px around the new header breakpoint and 1672px matching the supplied reference width. Verified no horizontal overflow, menu bounds and keyboard behavior, direct contact links, reduced motion and the existing simulated submission/error/retry flows. The 1672px desktop and 320px phone compositions were visually inspected. Responsive WebP artwork is illustrative. No Google receiver code or live Sheet permissions were changed.

## Visible business vision redesign

The new business-vision section is rendered as static HTML, without a summary, plus icon or collapsed ancestor. Static and browser checks verify the three model cards, four rewards, visible model/reward/process/rank chapters and five rank stages. Both themes and widths from 320px through 1920px pass the existing responsive/menu/form suite. Phone and desktop vision/rewards screenshots were visually reviewed. Content was retained; no live inquiry or Google receiver change was needed.

## Site-wide typography refinement

Validated Home and Contact at 320, 360, 390, 640, 768, 960, 1024, 1180, 1280, 1440, 1672 and 1920 pixels in both themes. Browser checks confirm the shared Georgia font family, service body copy at least 16px, form controls at 16px, no horizontal overflow, menu focus/closing, reduced motion, visible vision content and existing simulated form success/error/retry behavior. No new live inquiries were sent.

Phone partnership/form/leadership and desktop service/form/footer screenshots were visually reviewed. The social preview PNG was regenerated from the edited vector source. Static SEO/link checks passed; no search ranking or Lighthouse score is claimed.
