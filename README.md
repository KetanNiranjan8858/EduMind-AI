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
* **Multi-Modal Uploads:** Upload PDFs, markdown/text notes, images, and videos via custom Multer integration into `server/uploads/`.
* **Note Creation Modal:** Compose lecture notes and formulas directly; saved physically as `.txt` files for Gemini analysis.
* **Custom Context Menu:** Right-click on any source to preview, toggle selection for the AI Studio, or delete from disk and database.

### 2. The Conversational Chat Hub (Center Panel)
* Conversational workspace powered by Gemini and grounded in selected source materials.
* Ask questions, derive formulas, request practice drills, or inspect notes.

### 3. The AI Studio (Right Panel)
* **Contextual Selection:** Automatically tracks which documents and notes are selected from the Sources panel.
* **Parameters:** Select difficulty (**Easy**, **Medium**, **Hard**, **GATE Level**) and question count (1 to 30 questions).
* **Recent Outputs:** Generated quizzes appear as interactive cards with instant CBT launch buttons.

### 4. Professional Exam Environment (CBT Tab)
* **Isolated Environment:** Spawns a dedicated browser tab via `localStorage` handoff (`edumind_active_exam`).
* **Split-Screen Exam Interface:**
  * **Left:** Question text, formulas, interactive radio buttons (A, B, C, D), *Clear Response*, *Mark for Review & Next*, *Save & Next*.
  * **Right:** Color-coded question palette grid (🟢 Answered, 🔴 Not Answered, 🔵 Marked for Review, ⚪ Not Visited).
* **Dual-Timer System:**
  * **Total Paper Countdown:** Starts at 60s per question with auto-submit when hitting 00:00.
  * **Per-Question Time Tracker:** Silently records exact active seconds spent on each question.

### 5. Analytics & Review Dashboard
* Transitions immediately upon submission.
* **Performance Summary:** Total Score, Strict Accuracy % (attempted only, preventing inflated metrics), and Average Time per question.
* **Detailed Review:** Question-by-question breakdown, user choice vs. correct answer, exact time spent on each question, and step-by-step Gemini AI solutions.

---

## 🛠️ Key Engineering Triumphs

1. **Cross-Tab State Management:** `localStorage` handoff cleanly bridges data between the dashboard and the CBT exam tab without cluttering the database.
2. **Crash Prevention (`getSafeOptions`):** Intercepts and normalizes all variations of LLM option formatting (arrays, objects, strings) to prevent any UI crashes or "White Screens of Death."
3. **Strict Scoring Logic:** Bulletproof calculation preventing NaN and impossible accuracy percentages (e.g. 175%) on unattempted questions or edge cases.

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

Open `http://localhost:3000` in your browser. You can immediately click **"Try Demo CBT Exam"** in the top navigation bar to test the full CBT engine and analytics!

## Account setup

- Sign in to use personal workspaces, sources, AI chat, and saved exam history. Guests can browse the question bank and published practice tests.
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
