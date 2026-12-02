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
* **AI Engine:** Google Gemini API (`gemini-2.5-flash`) via the `@google/genai` SDK and File API for structured JSON generation strictly without hallucinations.

---

## 🚀 Key Modules & Workflows

### 1. The Central Workspace & Source Management (Left Panel)
* **Multi-Modal Uploads:** Upload PDFs, markdown/text notes, images, and videos via custom Multer integration into `server/uploads/`.
* **Note Creation Modal:** Compose lecture notes and formulas directly; saved physically as `.txt` files for Gemini analysis.
* **Custom Context Menu:** Right-click on any source to preview, toggle selection for the AI Studio, or delete from disk and database.

### 2. The Conversational Chat Hub (Center Panel)
* Conversational workspace powered by Gemini 2.5 Flash grounded strictly in selected source materials.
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
- To send password reset codes, configure `EMAIL_USER` and `EMAIL_PASS` with a Gmail address and its app password.
- Serve the frontend and API on the same origin. Vite's development proxy handles this locally. In production, use HTTPS, set `NODE_ENV=production`, and preserve the original Host header at the reverse proxy. Sessions expire after 12 hours and are cleared on backend restart.

## Production deployment on Vercel

Vercel serves the React site and forwards `/api` requests to the Express service on Render. Express connects to managed MySQL. A persistent Render disk stores PDFs and images. The Render Blueprint uses a paid Starter web service and a 1 GB disk.

1. Create or use an existing managed MySQL database. In the provider dashboard, get the host, port, database name, username, password, and CA certificate if the provider supplies one. For example, Aiven lists them under **Overview → Connection information**. The database user needs permission to create and alter tables in that database because the API applies its schema at startup.
2. In Render, select **New → Blueprint** and connect this repository. The Blueprint sets `DB_MODE=mysql`, enables verified TLS, and mounts the upload disk. Fill in `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD`. Set `APP_ORIGINS` to the full public Vercel origin, for example `https://your-site.vercel.app`, with no trailing slash. Use comma-separated origins if you also use a custom domain. If your database requires a private CA, add `DB_SSL_CA` in Render with the certificate's PEM contents. Save the variables and let the service deploy.
3. Open `/api/health` on the public Render service URL. Continue when it returns HTTP 200 with `"storage":"mysql"`.
4. In your existing Vercel project, set the **Production** environment variable `EDUMIND_API_ORIGIN` to the Render HTTPS origin, with no path. Leave **Root Directory** at the repository root or use `frontend` with **Include source files outside of the Root Directory** enabled because the frontend imports shared scoring code from the backend. Use the repository's build settings and redeploy.
5. Open `/api/health` on your Vercel domain and confirm it also reports `"storage":"mysql"`. Sign up or sign in there and reload `/examprep` to check the browser session and direct dashboard links.

Configure `GEMINI_API_KEY`, `ADMIN_USER_IDS`, `GOOGLE_CLIENT_ID`, and `EMAIL_USER` / `EMAIL_PASS` in Render as needed. Add your production website origin to the Google OAuth web client's authorized JavaScript origins if Google sign-in is enabled. Keep database credentials and API keys in the hosting dashboard.

A new database starts with the application schema and starter records. Existing records from a local MySQL database require a database export and import. Records saved using local JSON storage and previously uploaded files require a separate migration. Check which storage mode your local app reports at `/api/health` before moving existing data.


## Exam Prep Admin and Study Library

1. Register or sign in to the account you want to use as an administrator. Open **Exam Prep → My account** and copy **Account ID**.
2. In `backend/.env`, set `ADMIN_USER_IDS` to that value. Preserve any existing IDs and separate multiple IDs with commas.
3. Restart the backend and open [Exam Prep Admin](http://localhost:3000/admin) with that account. The **Admin** button also appears in Exam Prep for authorized accounts.
4. In **Question Bank**, use **Type question**, **Import JSON**, or **From image**. To transcribe a photo, choose an image or use the device camera, then select **Extract text with Gemini**. Review the extracted draft and answer before saving. The **Keep this image on the saved question** checkbox attaches the original diagram or photo to the question and future tests. Extraction requires a configured `GEMINI_API_KEY`.
5. In **Students**, select a student to edit their name, candidate ID, target exam, or password-account email. Google-linked email addresses are managed by Google.
6. In **Admin → Library**, use **Add resource** to publish typed notes, a notes PDF, or a PYQ book PDF. Use **Edit** to update resource details or replace an attachment. Students can read notes and download PDFs from the [Study Library](http://localhost:3000/examprep/library).

The import dialog includes a sample JSON array. MCQ uses an answer such as `"B"`, MSQ uses comma-separated choices such as `"A,C"`, and NAT uses a numerical answer string such as `"12.5"`. Include `questionType` explicitly for mixed-format imports.
