/**
 * Great Lakes AI Visibility — lead capture backend.
 * Bound script: create from the Google Sheet (Extensions > Apps Script), paste this file, run setup() once,
 * then Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone). Put the /exec URL in
 * CONFIG.leadEndpoint and CONFIG.intakeEndpoint on the site.
 *
 * Script Properties (Project Settings > Script properties), all optional:
 *   OWNER_EMAIL     where new-lead alerts go (default: the script owner)
 *   BRAND           brand name in emails (default below)
 *   AUDIT_URL       link for "Book the $149 audit" in emails (checkout or site URL)
 *   FOUNDATION_URL  link for "Deploy the $1,050 foundation" in emails
 *   DAILY_EMAIL_CAP max file emails per day (default 100)
 *   FROM_ALIAS      send as this address; must be a verified Gmail "Send mail as" alias on this account
 */

const DEFAULT_BRAND = 'Great Lakes AI Visibility';

const SHEETS = {
  Leads:   ['Timestamp', 'Email', 'Business_Name', 'Website', 'Phone', 'Trade', 'License', 'Cities', 'Differentiators',
            'FAQ_1', 'FAQ_2', 'FAQ_3', 'Email_Sent', 'Status', 'Notes', 'Page'],
  Intakes: ['Timestamp', 'Kind', 'Business_Name', 'Website', 'Trade', 'Cities', 'Competitor_1', 'Competitor_2',
            'Owner_Email', 'Summary', 'Status', 'Paid', 'Notes', 'Page'],
  Generator_Runs: ['Timestamp', 'Business_Name', 'Website', 'Phone', 'Trade', 'License', 'Cities', 'Differentiators', 'Page'],
  Events:  ['Timestamp', 'Event', 'Detail', 'Page']
};

/* ---------- One-time setup (safe to re-run: adds any missing columns, never deletes) ---------- */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(SHEETS).forEach(name => ensureSheet_(ss, name, SHEETS[name]));
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('OWNER_EMAIL')) props.setProperty('OWNER_EMAIL', Session.getEffectiveUser().getEmail());
  if (!props.getProperty('BRAND')) props.setProperty('BRAND', DEFAULT_BRAND);
  // Ask for mail permissions now so the first real lead doesn't fail.
  MailApp.getRemainingDailyQuota();
  GmailApp.getAliases();
}

function ensureSheet_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
    return sh;
  }
  const lastCol = Math.max(sh.getLastColumn(), 1);
  const have = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  const missing = headers.filter(h => have.indexOf(h) === -1);
  if (missing.length) sh.getRange(1, have.filter(String).length + 1, 1, missing.length).setValues([missing]).setFontWeight('bold');
  return sh;
}

/* ---------- Web app ---------- */
function doGet() {
  return json_({ ok: true, service: 'lead-capture' });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const p = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (p.company) return json_({ ok: true }); // honeypot: bots fill it, people never see it
    lock.waitLock(10000);
    switch (p.type) {
      case 'generator_lead':    return json_(handleLead_(p));
      case 'audit_intake':
      case 'foundation_intake': return json_(handleIntake_(p));
      case 'generator_run':     return json_(handleRun_(p));
      case 'event':             return json_(handleEvent_(p));
      default:                  return json_({ ok: false, error: 'unknown type' });
    }
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}

/* ---------- Handlers ---------- */
function handleLead_(p) {
  const email = clean_(p.email, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'bad email' };
  const d = p.inputs || {};
  const faqs = (d.faqs || []).map(f => clean_(f.q, 300) + ' — ' + clean_(f.a, 1000));
  const cities = [].concat(d.cities || [], String(d.other || '').split(',').map(s => s.trim()).filter(String));

  let sent = 'No';
  if (canEmail_(email)) {
    try { sendFiles_(email, d, p.files || {}); sent = 'Yes'; }
    catch (err) { sent = 'Failed: ' + String(err).slice(0, 200); }
  } else {
    sent = 'Skipped (rate limit)';
  }

  append_('Leads', {
    Timestamp: new Date(), Email: email, Business_Name: clean_(d.name), Website: clean_(d.url), Phone: clean_(d.phone),
    Trade: clean_(d.trade), License: clean_(d.license), Cities: cities.join(', '), Differentiators: clean_(d.diffs, 2000),
    FAQ_1: faqs[0] || '', FAQ_2: faqs[1] || '', FAQ_3: faqs[2] || '', Email_Sent: sent, Status: 'New', Page: clean_(p.page)
  });
  notifyOwner_('New generator lead: ' + (clean_(d.name) || email),
    [email, clean_(d.name), clean_(d.url), clean_(d.phone), clean_(d.trade), cities.join(', '), 'File email: ' + sent].join('\n'));
  return { ok: true, emailed: sent === 'Yes' };
}

function handleIntake_(p) {
  const email = clean_(p.email, 254).toLowerCase();
  const kind = p.type === 'foundation_intake' ? 'Foundation' : 'Audit';
  append_('Intakes', {
    Timestamp: new Date(), Kind: kind, Business_Name: clean_(p.name), Website: clean_(p.url), Trade: clean_(p.trade),
    Cities: (p.cities || []).map(c => clean_(c, 60)).join(', '), Competitor_1: clean_(p.comp1), Competitor_2: clean_(p.comp2),
    Owner_Email: email, Summary: clean_(p.summary, 3000), Status: 'New', Paid: 'No', Page: clean_(p.page)
  });
  notifyOwner_(kind + ' intake: ' + clean_(p.name), clean_(p.summary, 3000));
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && canEmail_(email)) {
    const brand = prop_('BRAND', DEFAULT_BRAND);
    sendMail_({
      to: email, name: brand, replyTo: prop_('FROM_ALIAS', '') || prop_('OWNER_EMAIL', ''),
      subject: 'We got your ' + kind.toLowerCase() + ' request — ' + brand,
      htmlBody: '<p>Thanks. We received your ' + kind.toLowerCase() + ' request for <b>' + esc_(p.name) + '</b>.</p>' +
        '<p>Here is what you sent:</p><pre style="font:13px/1.5 monospace;background:#f4f4f2;padding:12px;border-radius:8px">' +
        esc_(p.summary) + '</pre><p>Reply to this email with any questions.</p><p>— ' + esc_(brand) + '</p>'
    });
  }
  return { ok: true };
}

function handleRun_(p) {
  const d = p.inputs || {};
  const cities = [].concat(d.cities || [], String(d.other || '').split(',').map(s => s.trim()).filter(String));
  append_('Generator_Runs', {
    Timestamp: new Date(), Business_Name: clean_(d.name), Website: clean_(d.url), Phone: clean_(d.phone),
    Trade: clean_(d.trade), License: clean_(d.license), Cities: cities.join(', '), Differentiators: clean_(d.diffs, 2000), Page: clean_(p.page)
  });
  return { ok: true };
}

function handleEvent_(p) {
  append_('Events', { Timestamp: new Date(), Event: clean_(p.event, 60), Detail: clean_(p.detail, 300), Page: clean_(p.page) });
  return { ok: true };
}

/* ---------- Email with the three files attached ---------- */
function sendFiles_(to, d, files) {
  const brand = prop_('BRAND', DEFAULT_BRAND);
  const audit = prop_('AUDIT_URL', ''), foundation = prop_('FOUNDATION_URL', '');
  const name = clean_(d.name) || 'your business';
  const att = [];
  if (files.llms) att.push(Utilities.newBlob(String(files.llms).slice(0, 50000), 'text/plain', 'llms.txt'));
  if (files.schema) att.push(Utilities.newBlob(String(files.schema).slice(0, 50000), 'application/json', 'schema.json'));
  if (files.factsMd) att.push(Utilities.newBlob(String(files.factsMd).slice(0, 50000), 'text/markdown', 'ai-facts.md'));
  if (files.factsHtml) att.push(Utilities.newBlob(String(files.factsHtml).slice(0, 50000), 'text/html', 'ai-facts.html'));

  const steps = [
    ['Upload llms.txt', 'Put it at your site root so it loads at yoursite.com/llms.txt.'],
    ['Publish /ai-facts', 'Create a page at /ai-facts from ai-facts.html (or .md), and link it in your footer.'],
    ['Add the schema', 'Paste schema.json inside a &lt;script type="application/ld+json"&gt; tag in the &lt;head&gt; of your homepage and /ai-facts. Check it at validator.schema.org.'],
    ['Unblock AI crawlers', 'In robots.txt allow OAI-SearchBot, GPTBot, Google-Extended, PerplexityBot and Bingbot. Check your firewall or security plugin too.'],
    ['Verify Bing Webmaster Tools', 'Verify your site, submit your sitemap, and turn on IndexNow.'],
    ['Claim Bing Places', 'Import from Google Business Profile so both match.'],
    ['Match your top 5 directories', 'Same name, address and phone on Google, Bing, Apple Business Connect, Yelp and your trade directory.'],
    ['Test monthly', 'Ask ChatGPT, Gemini and Google the same 10 buyer questions for your city and note who gets named.']
  ];
  const btn = (href, label, filled) => href ? '<a href="' + esc_(href) + '" style="display:inline-block;margin:4px 8px 4px 0;padding:12px 18px;border-radius:10px;text-decoration:none;font-weight:600;' +
    (filled ? 'background:#0F5132;color:#fff' : 'border:1px solid #0F5132;color:#0F5132') + '">' + label + '</a>' : '';

  const html =
    '<div style="font:15px/1.6 Arial,sans-serif;color:#18181B;max-width:600px">' +
    '<h2 style="margin:0 0 8px">Your AI-ready files for ' + esc_(name) + '</h2>' +
    '<p>Attached: <b>llms.txt</b>, <b>schema.json</b> and your <b>/ai-facts</b> page (HTML and Markdown).</p>' +
    '<h3 style="margin:20px 0 8px">Deployment checklist</h3><ol style="padding-left:20px">' +
    steps.map(s => '<li style="margin-bottom:8px"><b>' + s[0] + '.</b> ' + s[1] + '</li>').join('') + '</ol>' +
    '<div style="background:#E8F0EA;border-radius:12px;padding:16px;margin-top:20px">' +
    '<p style="margin:0 0 8px"><b>Want it done for you?</b> We install these, unblock AI bots, and sync Bing Places + your top 5 directories.</p>' +
    btn(audit, 'Book the $149 video audit', true) + btn(foundation, 'Deploy the $1,050 foundation', false) +
    '<p style="margin:8px 0 0;font-size:13px">100% of the $149 audit is credited toward the foundation if you book within 7 days.</p></div>' +
    '<p style="margin-top:20px">Questions? Just reply.</p><p>— ' + esc_(brand) + '</p></div>';

  sendMail_({ to: to, name: brand, replyTo: prop_('FROM_ALIAS', '') || prop_('OWNER_EMAIL', ''), subject: 'Your AI-ready files for ' + name,
    htmlBody: html, attachments: att });
}

/* ---------- Helpers ---------- */
function append_(sheetName, obj) {
  const sh = ensureSheet_(SpreadsheetApp.getActiveSpreadsheet(), sheetName, SHEETS[sheetName]);
  const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  sh.appendRow(headers.map(h => (obj[h] === undefined ? '' : safeCell_(obj[h]))));
}

// One file email per address per 10 minutes, plus a daily cap, so the endpoint can't be used to spam people.
function canEmail_(email) {
  const cache = CacheService.getScriptCache();
  const key = 'em_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, email));
  if (cache.get(key)) return false;
  const dayKey = 'day_' + Utilities.formatDate(new Date(), 'America/Detroit', 'yyyyMMdd');
  const props = PropertiesService.getScriptProperties();
  const count = Number(props.getProperty(dayKey) || 0);
  if (count >= Number(prop_('DAILY_EMAIL_CAP', '100')) || MailApp.getRemainingDailyQuota() < 5) return false;
  props.setProperty(dayKey, String(count + 1));
  cache.put(key, '1', 600);
  return true;
}

function notifyOwner_(subject, body) {
  const to = prop_('OWNER_EMAIL', '');
  if (!to) return;
  try { sendMail_({ to: to, subject: '[' + prop_('BRAND', DEFAULT_BRAND) + '] ' + subject, body: body + '\n\nSheet: ' + SpreadsheetApp.getActiveSpreadsheet().getUrl() }); }
  catch (err) { console.error(err); }
}

// Sends through Gmail so FROM_ALIAS works. Falls back to the account address if the alias isn't set up.
function sendMail_(o) {
  const opts = { name: o.name || prop_('BRAND', DEFAULT_BRAND) };
  if (o.htmlBody) opts.htmlBody = o.htmlBody;
  if (o.attachments) opts.attachments = o.attachments;
  if (o.replyTo) opts.replyTo = o.replyTo;
  const alias = prop_('FROM_ALIAS', '').toLowerCase();
  if (alias) {
    if (GmailApp.getAliases().map(a => a.toLowerCase()).indexOf(alias) !== -1) {
      opts.from = alias;
      if (!o.replyTo) opts.replyTo = alias;
    } else console.warn('FROM_ALIAS ' + alias + ' is not a Gmail "Send mail as" alias on this account; sending from the account address.');
  }
  const plain = o.body || String(o.htmlBody || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  GmailApp.sendEmail(o.to, o.subject, plain, opts);
}

// Run once from the editor after setting FROM_ALIAS: sends a test email to OWNER_EMAIL and logs the aliases Gmail knows.
function testAlias() {
  console.log('Aliases on this account: ' + JSON.stringify(GmailApp.getAliases()));
  sendMail_({ to: prop_('OWNER_EMAIL', Session.getEffectiveUser().getEmail()), subject: 'Alias test', body: 'If the From line shows your alias, it works.' });
}

function prop_(k, d) { return PropertiesService.getScriptProperties().getProperty(k) || d; }
function clean_(v, max) { return String(v == null ? '' : v).trim().slice(0, max || 500); }
function safeCell_(v) { return (typeof v === 'string' && /^[=+\-@]/.test(v)) ? "'" + v : v; } // block formula injection
function esc_(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
