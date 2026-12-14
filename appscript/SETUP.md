# Lead capture setup (about 5 minutes)

1. Create a new Google Sheet, e.g. "Great Lakes AI Visibility — Leads".
2. In the Sheet: **Extensions → Apps Script**. Delete the starter code and paste in `Code.gs`.
   (Optional: Project Settings → "Show appsscript.json" and paste `appsscript.json`.)
3. Choose `setup` in the function dropdown → **Run** → approve the permissions (Sheets + send email).
   This creates the 4 tabs: Leads, Intakes, Generator_Runs, Events.
4. **Project Settings → Script properties** (all optional):
   - `OWNER_EMAIL`: where lead alerts go (set to your account by setup)
   - `BRAND`: name shown in emails
   - `AUDIT_URL`: your $149 checkout link, used in the files email
   - `FOUNDATION_URL`: your $1,050 checkout link
   - `DAILY_EMAIL_CAP`: default 100
   - `FROM_ALIAS`: send from an alias (see below)
5. **Deploy → New deployment → Web app**. Execute as: **Me**. Who has access: **Anyone**. Copy the `/exec` URL.
6. In `index.html`, set `endpoint: 'https://script.google.com/macros/s/…/exec'` in the `CONFIG` block.
7. Test: generate files on the site, enter your own email, and check that a Leads row and an email both arrive.

After editing Code.gs later: **Deploy → Manage deployments → Edit → Version: New version → Deploy**.
Saving alone does not update the live URL.

## What gets captured

| Tab | When | Contents |
|---|---|---|
| Leads | "Email me a copy" | Email, all generator inputs, whether the file email was sent, Status |
| Intakes | Audit/foundation form submitted | Every intake field + summary, Status, Paid |
| Generator_Runs | Every "Generate" click | Business inputs (no email) |
| Events | Intake opened, playbook copy/print, file copy/download, prompt copy | Event name + detail |

You get an email alert for every lead and intake. Leads get their files (llms.txt, schema.json,
ai-facts.html, ai-facts.md) plus the deployment checklist, sent from your Gmail.

## Limits
- Consumer Gmail can send about 100 emails/day from Apps Script (Workspace: 1,500).
- Each address gets at most one files email per 10 minutes. A hidden `company` field drops bot submissions.

## Sending from an alias

1. In Gmail: Settings → See all settings → **Accounts and Import** → **Send mail as** → *Add another email address*, and verify it.
2. In Apps Script: Project Settings → Script properties → add `FROM_ALIAS` = that address.
3. Run `testAlias` once from the editor (approve the new Gmail permission). Check the From line of the test email.
4. Deploy → Manage deployments → Edit → Version: **New version** → Deploy. The /exec URL stays the same.

All emails (files, confirmations, your alerts) then come from the alias, and lead replies go to it.
If the alias isn't verified in Gmail, emails still send from your main address, with a warning in the Executions log.
