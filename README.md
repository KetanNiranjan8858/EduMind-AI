# EduMind AI 🎓⚡

**EduMind AI** is an advanced, full-stack educational platform and Computer-Based Testing (CBT) engine designed to transform raw study materials (PDFs, notes, media, lecture transcripts) into highly interactive, professional-grade assessments rivaling competitive exam portals like **GATE** and **TCS NQT**.

---

## 🏗️ Architecture & Technology Stack

* **Frontend:** React.js (Vite) + Tailwind CSS (sleek dark theme).
  * Fast state management with cross-tab persistence via `localStorage`.
  * Multi-panel layout: **Source Management** (Left), **Conversational Chat Hub** (Center), **AI Studio** (Right).
  * Standalone dedicated **CBT Exam Portal** (`/exam` or `?mode=cbt`).
  * **Analytics & Review Dashboard** with exact time-tracking per question and Gemini AI explanations.
* **Backend:** Node.js + Express.js API routing, Multer multi-modal file ingestion, and AI orchestration.
* **Database:** MySQL for persistent storage of metadata for uploaded documents and user notes (with automatic, resilient zero-config fallback if MySQL is not yet configured).
* **AI Engine:** Google Gemini API via the `@google/genai` SDK, with `gemini-3.5-flash-lite` as the default model.

---

## 🚀 Key Modules & Workflows

### 1. The Central Workspace & Source Management (Left Panel)
* Uploaded documents and media use `UPLOAD_DIR`, which defaults to `backend/uploads/` when started through npm.
* Studio saves note text in the database so that the tutor can still use it if the local note file is missing.
* **Custom Context Menu:** Right-click on any source to preview, toggle selection for the AI Studio, or delete from disk and database.

### 2. The Conversational Chat Hub (Center Panel)
* Conversational workspace powered by Gemini and grounded in selected source materials.
* Ask questions, derive formulas, request practice drills, or inspect notes.

### 3. The AI Studio (Right Panel)
* **Contextual Selection:** Automatically tracks which documents and notes are selected from the Sources panel.
* **Parameters:** Select difficulty (**Easy**, **Medium**, **Hard**, **GATE Level**) and question count (1 to 30 questions).
* **Recent Outputs:** Generated quizzes appear as interactive cards with instant CBT launch buttons.

### 4. Professional Exam Environment (CBT Tab)
* A timed mock opens at `/exam`. Leaving the exam keeps the countdown running. Use **Resume mock** from Overview or Practice to continue.
* **Split-Screen Exam Interface:**
  * **Left:** Question text, formulas, interactive radio buttons (A, B, C, D), *Clear Response*, *Mark for Review & Next*, *Save & Next*.
  * **Right:** Color-coded question palette grid (🟢 Answered, 🔴 Not Answered, 🔵 Marked for Review, ⚪ Not Visited).
* **Dual-Timer System:**
  * The countdown uses the paper's time limit, with one minute per question as the fallback.
  * **Per-Question Time Tracker:** Silently records exact active seconds spent on each question.

### 5. Analytics & Review Dashboard
* Transitions immediately upon submission.
* **Performance Summary:** Total Score, Strict Accuracy % (attempted only, preventing inflated metrics), and Average Time per question.
* **Detailed Review:** Question-by-question breakdown, user choice vs. correct answer, exact time spent on each question, and step-by-step Gemini AI solutions.

---

## Exam recovery and scoring

1. Exam drafts use browser storage scoped to the signed-in account. If the browser blocks storage or runs out of space, keep the tab open. Unsaved changes in memory disappear on refresh.
2. Practice uses a test's ID to match previous scores. Older records without an ID need a unique matching title.
3. Accuracy uses answered questions. The score also reflects marks and penalties for the paper.

---

## ⚡ Quick Start

### 1. Install Dependencies
Run from root to install everything, or install separately:
```bash
# In backend/
cd backend
npm install

# In frontend/
cd ../frontend
npm install
```

### 2. Configure Environment (`backend/.env`)
Edit `backend/.env` with your settings:
```env
PORT=5000
GEMINI_API_KEY=your_gemini_api_key_here

# Database mode: auto, mysql, or json
DB_MODE=auto
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=
DB_NAME=edumind_db
DB_PORT=3306
```

The backend selects one storage mode at startup. `auto` uses MySQL when it can connect and otherwise opens the local JSON files. Use `mysql` to require MySQL or `json` to keep using local data across restarts. A MySQL schema error stops startup, and a failed query returns an error in the active store. The app applies `backend/schema.sql` and adds missing question columns on startup. Existing JSON and MySQL records remain in their respective stores.

### 3. Start Development Servers
From the root workspace:
```bash
# Start both Backend and Frontend concurrently:
npm run dev

# Or run separately:
npm run backend    # Runs on http://localhost:5000
npm run frontend   # Runs on http://localhost:3000
```

Open `http://localhost:3000`, sign in and choose **Exam Prep → Practice → Generate test**. Choose a subject with questions in the local question bank.

### 4. Run the checks

From the repository root, run each command separately.

```bash
npm --prefix frontend test
npm --prefix backend test
npm run build:frontend
```

The MySQL integration test creates temporary databases. Set `EDUMIND_TEST_MYSQL_PORT` only for a disposable MySQL instance on the loopback interface. Without the variable, that test is skipped. See [the audit report](AUDIT.md) for coverage and remaining release checks.

## Account setup

- The dashboards require sign-in. The public API currently exposes the question bank and published practice tests, including answers. Review that access policy before enabling paid content.
- Admin access is granted to specific account IDs. Use the setup steps below to authorize your account.
- Set `GOOGLE_CLIENT_ID` to a Google OAuth web client ID and allow the frontend's origin in Google Cloud. Existing password accounts keep using password sign-in.
- To send password reset codes locally, configure `EMAIL_USER` and `EMAIL_PASS` with a Gmail address and its app password, or use the Brevo settings below.
- Serve the frontend and API on the same browser origin. Vite's development proxy handles this locally. In production, use HTTPS and set `APP_ORIGINS` to the public frontend URL. Sessions expire after 12 hours. MySQL sessions survive a backend restart, and local JSON sessions live in memory.

## Production deployment on Vercel

### 1. Create the database

In Aiven, open **Services → Create service → MySQL** and select **Developer**. When the service is running, use the existing `defaultdb` or create an empty database named `edumind_db` under **Connect → Databases**. Copy the host, port, user and password from **Overview → Connection information**, and download the CA certificate. The database user needs to create and alter tables. [Aiven MySQL setup](https://aiven.io/docs/products/mysql/get-started)

If you want to preserve existing local records, complete the database import below before starting Render. Render applies the schema and adds starter records on first startup when the relevant tables are empty.

### 2. Deploy the API on Render

Select **New → Blueprint**, connect `KetanNiranjan8858/EduMind-AI`, choose branch `main` and use `render.yaml`. Confirm that the preview shows one Starter web service with a 1 GB disk. If the service already exists, apply the settings to that service. [Render Blueprint setup](https://render.com/docs/infrastructure-as-code)

| Render variable | Value |
| --- | --- |
| `APP_ORIGINS` | `https://edu-mind-ai-pearl.vercel.app` |
| `DB_HOST`, `DB_PORT` | Host and port from Aiven |
| `DB_NAME` | `edumind_db` or `defaultdb`, matching the database you chose |
| `DB_USER`, `DB_PASSWORD` | MySQL user and password from Aiven |
| `DB_SSL_CA` | Contents of the downloaded CA certificate, including the PEM header and footer |
| `DB_MODE`, `DB_SSL` | `mysql`, `true` (set by the Blueprint) |
| `UPLOAD_DIR`, `NODE_ENV` | `/var/data/uploads`, `production` (set by the Blueprint) |

After deployment, copy the HTTPS URL from the Render service and open `/api/health` on it. Expect HTTP 200 with `"storage":"mysql"`. Database startup errors appear under **Logs**. Aiven connections use encrypted TLS with certificate and hostname verification.

Add `GEMINI_API_KEY` in Render to enable AI. The model defaults to `gemini-3.5-flash-lite` and can be set using `GEMINI_MODEL`. Use `ADMIN_USER_IDS` for the account IDs that can administer the dashboard. For Google sign-in, add `GOOGLE_CLIENT_ID` and register `https://edu-mind-ai-pearl.vercel.app` under **Google Auth Platform → Clients → your Web application → Authorized JavaScript origins**. If the Google OAuth app is in testing, add your Google account under **Audience → Test users**. Enter all secrets directly in Render. [Google sign-in setup](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid)

For password reset on Render Free, verify a sender in Brevo and create a restricted API key with Transactional email Write access. Add `BREVO_API_KEY` and `RESET_EMAIL_FROM` to Render, using the verified sender address for `RESET_EMAIL_FROM`. Select **Save and deploy**, then request a code from **Forgot Password?** using a registered password account. Brevo sends over HTTPS, which works on Render Free. [Brevo senders](https://help.brevo.com/hc/en-us/articles/208836149-Create-a-new-sender-From-name-and-From-email) · [Brevo key permissions](https://help.brevo.com/hc/en-us/articles/40158285046930-About-API-key-permissions)

### 3. Connect the existing Vercel project

Open **Settings → Environment Variables → Add New**. Set `EDUMIND_API_ORIGIN` to the actual Render HTTPS origin with no path and select **Production**. Go to **Deployments → latest Production deployment → Redeploy**. Keep the existing project. When **Root Directory** is `frontend`, enable **Include source files outside of the Root Directory** because the frontend imports shared scoring code from the backend. The repository root also works. [Vercel environment variables](https://vercel.com/docs/environment-variables)

Run these checks in PowerShell after setting `$renderOrigin` to your Render service's HTTPS origin.

```powershell
curl.exe --fail-with-body "$renderOrigin/api/health"
curl.exe --fail-with-body "https://edu-mind-ai-pearl.vercel.app/api/health"
curl.exe --fail-with-body "https://edu-mind-ai-pearl.vercel.app/api/auth/google/config"
```

Both health responses should report `"storage":"mysql"`. The Google endpoint returns a client ID if configured. Use a test Gmail account to register, sign out and sign back in. Test Google sign-in with a different Gmail account. Reload `/examprep`, then `/examprep/ssc-chsl/library`, and confirm that you stay signed in. In AI Studio, upload a sample PDF, open its preview, ask a question and generate a quiz. In Admin, attach a test image to a question and upload a PDF in Library. On the Render service's **Deploys** page, select **Manual Deploy → Restart service**, then confirm the same session can still view the files and the question's image. [Render deploy and restart controls](https://render.com/docs/deploys)

### Enable Razorpay question packages

Each student gets 20 starting credits shared across GATE and SSC CHSL. Generating a custom Exam Prep mock uses one credit per question included. Saved mocks can be attempted again from Practice for free. Packages are 30 questions for ₹10, 60 for ₹20, 150 for ₹50 and 300 for ₹100.

1. Use a separate MySQL database and deployment when testing. In Razorpay Test Mode, generate API keys and enable automatic payment capture. [Razorpay Standard Checkout setup](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/)
2. In Render, add the values below under **EduMind-AI → Environment**. Enter the keys and webhook secret directly in Render.
3. In Razorpay, go to **Account & Settings → Webhooks → Add New Webhook**. Set the URL to the Render service origin followed by `/api/examprep/payments/webhook`. Use the same webhook secret as Render and subscribe to `payment.captured`. [Razorpay payment webhooks](https://razorpay.com/docs/webhooks/payments/)
4. Deploy both apps. In **Exam Prep → Practice → Generate Question Test**, confirm the 20 starting credits, generate a mock, retake it, and buy a package using test payment details. Confirm the balance increases only once. After testing, repeat the Razorpay setup in Live Mode with live credentials and the production Render webhook URL.

| Render variable | Value |
| --- | --- |
| `EXAM_PREP_PAYMENTS_ENABLED` | `true` to turn on question balances and packages |
| `RAZORPAY_KEY_ID` | Key ID from the matching Test or Live dashboard |
| `RAZORPAY_KEY_SECRET` | Secret for that Key ID |
| `RAZORPAY_WEBHOOK_SECRET` | Your webhook's signing secret |

If a student closes Checkout during payment, they can check or reopen that order under **Question packages → Pending payments**. Razorpay can also confirm a captured payment through the webhook.

### Preserve local JSON records and uploads

Stop the local backend before taking the backup if anyone may still be making changes. Run these commands from the project root in PowerShell. The backup stays outside the repository. The SQL export contains private account and study data, including password hashes.

```powershell
$backup = Join-Path $env:USERPROFILE ('edumind-backup-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Path $backup | Out-Null
Copy-Item -LiteralPath 'backend/data','backend/uploads' -Destination $backup -Recurse
$sqlFile = Join-Path $backup 'edumind-import.sql'
node backend/src/scripts/exportJsonToMySQL.js (Join-Path $backup 'data') $sqlFile
```

Import into the empty Aiven database before launching Render. Set the variables using your Aiven details. Let MySQL prompt for the password. The export creates the tables and imports the records in a transaction. Batch mode stops the import on an error.

```powershell
$mysql = 'C:/Program Files/MySQL/MySQL Server 8.0/bin/mysql.exe'
$dbHost = 'YOUR_AIVEN_HOST'
$dbPort = 'YOUR_AIVEN_PORT'
$dbUser = 'YOUR_AIVEN_USER'
$dbName = 'edumind_db'
$caFile = 'C:/path/to/ca.pem'
Get-Content -Raw -LiteralPath $sqlFile | & $mysql --no-defaults --batch --skip-reconnect --protocol=TCP --host=$dbHost --port=$dbPort --user=$dbUser --password --ssl-mode=VERIFY_IDENTITY --ssl-ca=$caFile $dbName
```

After Render starts, open **Connect → SSH**, add your public key if needed and copy the service's SSH address. From the backup's parent folder, copy the `uploads` directory (including `exam-prep`) into `/var/data` on the Render service. The example uses the `$backup` variable from above and a placeholder for the address shown in Render. Compare the local file count with the service's file count before testing downloads. [Render disk file transfer](https://render.com/docs/disks#transferring-files)

```powershell
$renderSsh = 'YOUR_SERVICE@ssh.YOUR_REGION.render.com'
scp -r (Join-Path $backup 'uploads') "${renderSsh}:/var/data/"
(Get-ChildItem -LiteralPath (Join-Path $backup 'uploads') -File -Recurse).Count
ssh $renderSsh 'find /var/data/uploads -type f | wc -l'
```


## Exam Prep Admin and Study Library

1. Register or sign in to the account you want to use as an administrator. Open **Exam Prep → My account** and copy **Account ID**.
2. In `backend/.env`, set `ADMIN_USER_IDS` to that value. Preserve any existing IDs and separate multiple IDs with commas.
3. Restart the backend and open [Exam Prep Admin](http://localhost:3000/admin) with that account. The **Admin** button also appears in Exam Prep for authorized accounts.
4. In **Question Bank**, use **Type question**, **Import JSON**, or **From image**. To transcribe a photo, choose an image or use the device camera, then select **Extract text with Gemini**. Review the extracted draft and answer before saving. The **Keep this image on the saved question** checkbox attaches the original diagram or photo to the question and future tests. Extraction requires a configured `GEMINI_API_KEY`.
5. In **Students**, select a student to edit their name, candidate ID, target exam, or password-account email. Google-linked email addresses are managed by Google.
6. In **Admin → Library**, use **Add resource** to publish typed notes, a notes PDF, or a PYQ book PDF. Use **Edit** to update resource details or replace an attachment. Students can read notes and download PDFs from the [Study Library](http://localhost:3000/examprep/library).

The import dialog includes a sample JSON array. MCQ uses an answer such as `"B"`, MSQ uses comma-separated choices such as `"A,C"`, and NAT uses a numerical answer string such as `"12.5"`. Include `questionType` explicitly for mixed-format imports.

### SSC CGL practice

The built-in Tier I mock shares its 100 questions with the CGL practice bank, 25 in each subject. **Generate test** uses the full bank. **Generate from this test** uses the questions from a public CGL mock or a student's own saved test that are still in the bank. Students can select a subject, count and time limit. New tests use the current answers and diagrams, and existing attempts keep their original versions. The usual question balance and repeat checks apply.

On startup, the API also repairs older installations with the built-in mock but no corresponding practice rows.

### SSC CGL previous papers

Open **SSC CGL → PYQ → Start quiz** at `/examprep/ssc-cgl/pyq`. The first included Tier I sitting is an adaptation of 30 September 2026, Shift 2. It has 100 questions in four sections, 60 minutes, +2 for a correct answer, −0.5 for a wrong answer and zero for a skip. Wording, some values and choices are adapted to clarify ambiguous items. Explanations and scores are for practice. The source response sheet is not distributed.

The API imports the sitting once into the shared CGL bank, bringing a new installation to 200 CGL questions. Existing drafts and edits are preserved. To add another quiz, import the questions in the CGL admin question bank with the same PYQ year and set, numbering them from 1. Check the count, duration and publication status in the admin PYQ page. Complete published sets appear first. To also match an existing Tier I archive entry, use the sitting date and shift as the set name, for example `1 October, Shift 1` for 2026. **Shift archive and answer sheets** retains external references and local answer sheets for other papers.

### SSC CHSL practice bank

On first startup after this update, the API imports up to 400 original questions into the existing SSC CHSL bank. Each subject gets 100 questions across Easy, Medium and Hard. The pack includes 320 single-answer questions (+2/−0.5), 40 multiple-select questions and 40 numerical questions (+2/0). The latter two are supplemental drills. The 2024 and 2025 adapted Tier I papers retain their own format and scoring.

The JSON and MySQL importers skip existing question IDs and matching CHSL question text. They record `ssc-chsl-practice-400-v1` in `exam_content_imports` so later restarts preserve admin edits and deletions. A fresh bank has 608 questions including the eight starters and 200 adapted paper questions. Manage the pack under **Admin → SSC CHSL → Questions**. No manual bulk upload is needed.

### Previous-year papers

Open **Admin → GATE CS / IT → PYQs → Import GATE 2016–2024** and confirm with your admin password. The importer checks the current database before adding each paper. It skips any set with existing questions, including partial sets. If interrupted, run the import again. Deployments need the question manifests and images under `backend/content/gate-*`. Importing locally only changes the selected local database.

The 2016–2023 images and keys come from the [IIT Guwahati archive](https://gate2026.iitg.ac.in/download.html) and [IISc archive](https://gate2024.iisc.ac.in/download/). These papers use the original printed questions as images. Subject and difficulty tags are estimates. The two 2024 sets reuse the existing project packages. Each GATE paper defaults to 65 questions and 180 minutes.

Use **Edit set** to change the year, set name, duration, expected count or visibility. To prepare a paper privately, hide the set before filling it. The student PYQs page shows published sets once each number from 1 through the expected count appears exactly once. The questions are shared with Practice. Edits apply to new attempts and existing saved attempts retain their original questions.

For official answer keys, use `MTA` to award marks to everyone or separate accepted answers with ` OR `, for example `C OR D`, `A,C,D OR C,D` or `3.7 to 3.8 OR 4.0 to 4.1`.
