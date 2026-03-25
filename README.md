# KIT TURBINES — Business Assistant Demo

Private AI assistant built for KIT TURBINES LLC (Murillo Alves, CEO). Demonstrates the full "business brain" product to sell as RichnowCompany's agent offering.

**Status:** Demo / pre-sale — meeting with Murillo scheduled next week (week of 2026-03-23)
**Stack:** Next.js 14 + Anthropic Claude Sonnet + Tailwind + Vercel
**Password:** kit2026 (set via `NEXT_PUBLIC_DEMO_PASSWORD` in `.env.local`)

---

## Running Locally

```bash
cd projects/kit-turbines-demo
cp .env.local.example .env.local   # add your ANTHROPIC_API_KEY
npm install
npm run dev
# → localhost:3000
```

---

## Architecture

```
lib/config.ts          ← The brain. All client context + skill definitions live here.
app/api/chat/route.ts  ← Server-side Claude API call. Key never touches the browser.
components/AgentApp.tsx ← Full-screen chat UI with sidebar, markdown rendering, skill buttons.
app/page.tsx           ← Password gate → renders AgentApp on auth.
```

**How the API key works:** The key lives in `.env.local` (never committed). The API route runs server-side only. The browser sends messages, gets text back — never sees the key.

---

## How Skills Work

Skills are defined in `lib/config.ts` as objects with:
- `id` — unique identifier
- `name` / `description` — displayed in sidebar
- `inputTemplate` — prefills the input box when the button is clicked

The system prompt in `config.ts` contains detailed instructions for each skill — what to collect, what format to output. Claude detects and executes skills **two ways**:

### 1. Button → Input Template (structured)
User clicks a skill button → the input box fills with a template → user replaces brackets with real info → sends → Claude gets a complete message and outputs the result directly.

Example template:
```
Generate a quote for [customer name] at [company] in [city, country].
They need [parts + quantities] for a [PT6 variant]. [Standard/Expedited] shipping.
```

### 2. Free Text (natural language)
User types naturally → Claude reads the system prompt → recognizes which skill matches → executes it.

Example free-text triggers:
- "I need a quote for..." → Quote Generator
- "Draft an email to..." → Email Drafter
- "Write a LinkedIn post about..." → LinkedIn Post

**Both paths produce the same output.** The button is a convenience shortcut, not a gate.

### Skill Detection Rules (in system prompt)
- Scan the message first — extract everything already provided
- Only ask for what's genuinely missing
- Infer country from city (Dallas = USA, Mexico City = Mexico) — never ask
- If all info is present, skip straight to formatted output — no clarifying questions
- Default destination to USA if no location mentioned at all

---

## Current Skills

| Skill | Button Template Trigger | Free Text Triggers |
|-------|------------------------|--------------------|
| Quote Generator | "Generate a quote for [customer]..." | "I need a quote for...", "Build a quote...", "Quote [customer]..." |
| Email Drafter | "Draft an email to [name]..." | "Draft an email to...", "Write an email to...", "Help me reply to..." |
| LinkedIn Post | "Write a LinkedIn post about [topic]..." | "Write a LinkedIn post...", "Post about...", "Create a LinkedIn post..." |

---

## Skill Output Formats

### Quote Generator
```
QUOTE — [Customer Company]
Prepared for: [Name]
Date: [today]
Engine: [PT6 variant]

| Part Name | P/N | Qty | Unit Price | Total |
...

Subtotal / Shipping / TOTAL ESTIMATE
Lead Time | Quote Valid | Notes | KIT TURBINES contact
```

### Email Drafter
```
Subject: [specific subject line]

[2–4 short paragraphs in Murillo's voice]

Best regards,
Murillo Alves | KIT TURBINES LLC | (832) 582-5898 | kitturbines.com
```

### LinkedIn Post
```
[Hook sentence]
[2–3 sentences of value/story]
[CTA]
#hashtag1 #hashtag2 ...
```

---

## Known Issues & Optimizations Backlog

### Fixed
- [x] Skill buttons prefill input instead of auto-sending — prevented premature requests.
- [x] Country inference no longer asks for confirmation when city implies country.
- [x] "Something went wrong" on first run — simplified to non-streaming JSON response.
- [x] `max_tokens` raised 2048 → 4096 — multi-part quotes no longer truncate silently.
- [x] `stop_reason === "max_tokens"` detected — appends visible warning instead of broken output.
- [x] 30-second fetch timeout with `AbortController` — no more infinite spinners.
- [x] Message history pruned to last 20 turns before sending — prevents bloated payloads.
- [x] Error messages now distinguish timeout / rate limit / overloaded / generic failure.
- [x] PDF button shows fallback message on failure instead of failing silently.
- [x] Agent no longer outputs HTML when asked for a PDF — points to Download PDF button.
- [x] Quote PDF export — branded jsPDF output with header, parts table, totals, footer.
- [x] Document Analysis skill — file upload for images, PDF, Excel, CSV, Word (.docx).

### Pending Optimizations
- [x] **Streaming responses** — implemented. Text streams word-by-word; dots show until first chunk arrives.
- [x] **Vercel function timeout** — resolved by streaming. No longer subject to the 10s Hobby plan limit.
- [ ] **Session persistence** — conversation resets on page refresh. Store in `localStorage`.
- [ ] **Skill auto-detection highlight** — highlight sidebar button when free-text matches a skill.
- [ ] **Mobile layout** — sidebar collapses; skills move to a top pill row.
- [ ] **Real parts catalog** — replace placeholder pricing with Murillo's actual P/Ns and pricing post-onboarding.
- [ ] **Real client context** — populate 7 context files from onboarding: business.md, services.md, parts-catalog.md, clients.md, pricing-logic.md, tone.md, brand.md.
- [ ] **Password server-side** — currently `NEXT_PUBLIC_` (browser-visible). Move to middleware before production.
- [ ] **Custom domain** — deploy to `agent.kitturbines.com` or similar.
- [ ] **pptx support** — Word and Excel covered; PowerPoint uploads not yet supported.

---

## Client Context (KIT TURBINES LLC)

- **CEO:** Murillo Alves
- **Location:** 10060 West Road, Suite 201, Houston, TX 77064
- **Phone:** (832) 582-5898
- **Website:** kitturbines.com
- **Social:** LinkedIn + Instagram (@kitturbines)
- **Business:** Authorized PT6 turboprop engine parts distributor, 20+ years experience
- **Clients:** MRO facilities, flight schools, regional carriers, charter operators, independent A&P mechanics
- **Operations:** B2B fulfillment, custom maintenance kit sourcing, international import/export
- **PT6 Coverage:** PT6A-20, PT6A-27, PT6A-34, PT6A-34AG, PT6A-42, PT6A-60A, PT6A-67A, PT6A-67D

---

## Sales Context

**Meeting:** Week of 2026-03-23
**Pitch:** "A business brain that knows your parts catalog, your clients, and your tone — draft a quote, write a proposal, or post on LinkedIn in under 60 seconds."

**Pricing tiers to present:**

| Tier | Includes | Price |
|------|----------|-------|
| Starter | App + 4 core skills + 4 context files | $800 |
| Standard | App + all 8 skills + full context brain + walkthrough | $1,500 |
| Standard + Retainer | Standard + monthly updates | $1,500 + $200/mo |

**Questions to ask Murillo at the meeting:**
- Top 5–10 parts ordered — P/Ns and pricing?
- Which PT6 variants do you cover exactly?
- Countries you ship to most / any you avoid (ITAR)?
- Current quoting process — spreadsheet, email?
- Main buyer types — any named accounts?
- Brand assets — logo files, colors?
- Communication tone preference — formal, conversational?
- What would you say to the assistant on a typical day?
- Top 2–3 most repetitive time drains?
- Phone, laptop, or both?
- Anyone else needs access besides you?

---

## File Map

```
kit-turbines-demo/
├── app/
│   ├── globals.css         dark theme + scrollbar + table + dot animation styles
│   ├── layout.tsx          metadata + font
│   ├── page.tsx            password gate → AgentApp
│   └── api/chat/route.ts   Claude API (server-side, non-streaming)
├── components/
│   └── AgentApp.tsx        full-screen UI: sidebar, chat, markdown, copy button, PDF export
├── lib/
│   └── config.ts           ALL client config: branding, skills, system prompt
├── skills/
│   └── quote-builder.md    reusable blueprint — system prompt block, PDF logic, edge cases
├── .env.local              ANTHROPIC_API_KEY + NEXT_PUBLIC_DEMO_PASSWORD (not committed)
├── .env.local.example      template for new installs
└── README.md               this file
```
