# EduMind AI local audit

The audit used the existing React and Express application with synthetic accounts and isolated data. No deployment, production database change, live payment or external email was made.

## Changes that affect users

| Area | What changed |
| --- | --- |
| Navigation and loading | Routes have clearer titles. Failed session, exam list, question bank and history requests offer recovery. Custom exam routes wait for the dashboard list. |
| Exam Prep | Test history matches by ID, with a unique-title fallback for older attempts. Subject search handles names and codes. Practice marks a saved mock as in progress and offers Resume mock and Start over separately. |
| Drafts and results | Browser storage failures retain work in memory for the current tab. Error recovery preserves saved drafts. Submission handling guards against duplicate saves. |
| Responsive layout | Fixed horizontal overflow on the tablet landing page. Dashboard summaries, headers, library controls and forms adapt to narrow screens. |
| Accessibility | Shared dialogs support focus management, Escape and return to the opening control. Improved labels, keyboard resizing, focus indicators and error announcements. |
| AI Studio | Changing accounts or workspaces clears stale selections and guards against old requests updating the new workspace. Stored note text remains usable when its local copy is missing. Incomplete generated quizzes are rejected. |
| Administration | The question lookup respects the selected exam. Custom mock titles persist. Student details show loading and recovery states instead of a previous selection. |
| API handling | Tightened validation of uploads, metadata, forms and attempts. Batches use one insert. Password reset checks the account's current email. Revised storage and AI error paths keep internal details out of responses. |
| Initial load | Deferred large views and Studio requests until needed. The main JavaScript file fell from about 510 kB to 319 kB, about 94 kB compressed. These are build sizes, not a measured change in page load time. |

## Verification

| Check | Result |
| --- | --- |
| Backend | 13 passed, including JSON and disposable MySQL restart and migration tests, access control, exam separation, reports, upload handling and provider simulations. |
| Frontend | 4 passed, covering same-title tests, legacy scores, subject filtering and restricted browser storage. |
| Production frontend build | Passed. The Express backend runs directly in Node. |
| Responsive browser checks | Tested 360 × 800, 768 × 1024 and 1366 × 860 in one browser. The checked landing, dashboard, Practice, Library, Progress, tools, Studio, profile, admin and route recovery screens fit horizontally. |
| Practice session | Generated five questions, saved an answer and a bookmark, left, reloaded, resumed and submitted. One correct, one wrong and three skipped gave 50% accuracy and 0.67/5 after the penalty. Progress showed two unique attempts out of 16. |
| Retake and leaderboard | A retake resumed at question two from Practice. GATE showed two coins and the student's rank. SSC CHSL showed zero coins and no GATE resume action. |
| Additional browser checks | Checked guest sign-in gates, mobile navigation and theme switching, Studio note creation, admin student details, and keyboard dismissal of the question editor. |

## Before release

1. **Decide the question access policy before charging for content.** Existing documented guest endpoints return questions and published mocks with answers. This behavior is covered by the repository's tests and was preserved. Generation credits meter new mocks. If the content itself should be private, check permissions on the server and return answer keys only during authorized review.
2. **Verify the hosted services in staging.** Test Google sign-in, password reset delivery, a real Gemini request and Razorpay test-mode checkout and webhook retries with separate test accounts. The local checks cannot confirm external credentials or delivery.
3. **Check durable storage.** Upload a PDF and a question image, restart the staging service and confirm that the same account can still open both. Also check the API health response through the frontend and directly on the backend.
4. **Check physical devices.** Repeat the timed exam, keyboard navigation and PDF reader flow in iOS Safari and Android Chrome. The viewport checks do not establish hardware, browser or screen reader compatibility. Draft recovery is limited to the same browser and account, and memory-only changes are lost on refresh.
