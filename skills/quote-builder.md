# Skill: Quote Builder

**Status:** Production — live in KIT TURBINES demo
**Reusable:** Yes — adapt the parts catalog and fields per client

---

## What It Does

Takes a natural-language parts request and outputs a fully formatted, print-ready quote. The UI automatically detects quote output and surfaces a **Download PDF** button — no extra steps for the user.

---

## Required Inputs

The skill collects six pieces of information before outputting a quote:

| # | Field | Example | Notes |
|---|-------|---------|-------|
| 1 | Customer name | James Whitfield | — |
| 2 | Company name | Skyline Aviation | — |
| 3 | Parts needed | Hot Section Inspection Kit x1 | Match against catalog |
| 4 | Engine variant | PT6A-42 | Used for compatibility check |
| 5 | Destination | Dallas | Infer country from city — never ask |
| 6 | Shipping urgency | Standard / Expedited | Drives lead time line |

**Rule:** Scan the message first. Extract everything present. Only ask about what's genuinely missing. If all six are provided, skip straight to the formatted quote — no clarifying questions.

---

## Output Format

The system prompt instructs the model to output this exact markdown structure (which the UI parses for PDF generation):

```
---
**QUOTE — [Customer Company]**
Prepared for: [Customer Name]
Date: [today's date]
Engine: [PT6 variant]

**PARTS:**

| Part Name | P/N | Qty | Unit Price | Total |
|-----------|-----|-----|------------|-------|
| [part] | [P/N or TBC] | [qty] | $XX,XXX | $XX,XXX |

**Subtotal:** $XX,XXX
**Estimated Shipping ([destination]):** $X,XXX
**TOTAL ESTIMATE:** $XX,XXX

Lead Time: [Standard: 5–10 business days / Expedited: 2–3 business days]
Quote Valid: 30 days from date above

**Notes:** [ITAR flags, special handling, compatibility warnings]

*Prepared by: [Company] | [City] | [Phone] | [Website]*
---
```

---

## System Prompt Block

Drop this into any client's system prompt under a `## SKILL: QUOTE GENERATOR` section. Replace the catalog and contact details.

```
## SKILL: QUOTE GENERATOR

When [user] asks to generate a quote, you need these six pieces of information:
1. Customer name and company
2. [Product/engine variant]
3. Parts or services needed (look up in the catalog below)
4. Quantity per item
5. Destination country (infer from city — never ask)
6. Urgency: Standard ([X–X days]) or Expedited ([X–X days])

IMPORTANT: Scan the message first. Extract everything present. Only ask about what is genuinely missing. If all six are provided upfront, skip straight to the formatted quote — no clarifying questions. Always infer country from city without asking. If no location is mentioned, default to USA and note it.

Once you have all information, output this exact format:

---
**QUOTE — [Customer Company]**
Prepared for: [Customer Name]
Date: [today's date]
[Variant/product line]: [value]

**PARTS:**

| Part Name | P/N | Qty | Unit Price | Total |
|-----------|-----|-----|------------|-------|
| [part] | [P/N or TBC] | [qty] | $XX,XXX | $XX,XXX |

**Subtotal:** $XX,XXX
**Estimated Shipping ([destination]):** $X,XXX
**TOTAL ESTIMATE:** $XX,XXX

Lead Time: [Standard: X–X business days / Expedited: X–X business days]
Quote Valid: 30 days from date above

**Notes:** [Any flags, compliance notes, or compatibility warnings]

*Prepared by: [Company] | [City] | [Phone] | [Website]*
---

Always note: "All pricing subject to final confirmation."
```

---

## PDF Generation

The UI detects a quote by checking for `**QUOTE —` in the assistant response. When found, a **Download PDF** button appears automatically next to the Copy button.

**What the PDF includes:**
- Dark branded header (company name, tagline, "QUOTE" badge)
- Customer info block (Prepared for, Date, variant)
- Parts table with alternating rows
- Right-aligned totals with highlighted TOTAL row
- Notes section
- Footer: company contact info + "Powered by RichnowCompany"

**Key files:**
- Detection + PDF generation: `components/AgentApp.tsx` — `isQuoteMessage()`, `parseQuote()`, `generateQuotePDF()`, `PDFButton`
- Library: `jspdf` (client-side dynamic import — no SSR issues)

**To adapt for a new client:** Update the branding constants in `generateQuotePDF()` — company name, colors (DARK/ACCENT), contact line in the footer.

---

## Skill Button Config

In `lib/config.ts`:

```ts
{
  id: "quote",
  name: "Generate Quote",
  description: "Build a formatted parts quote",
  inputTemplate:
    "Generate a quote for [customer name] at [company] in [city, country]. They need [parts + quantities] for a [product variant]. [Standard/Expedited] shipping.",
}
```

---

## Notes & Edge Cases

- **Unknown P/N:** Write `TBC` and flag it — never fabricate a part number
- **Pricing:** Always append "All pricing subject to final confirmation"
- **ITAR (aviation-specific):** Flag export compliance for turbine blades, fuel control units, hot section parts to restricted countries (Russia, China, Iran, North Korea)
- **Compatibility:** If a part is listed for PT6A-34 but customer has PT6A-42, add a "Heads up" note in the Notes field
- **Multi-part quotes:** All parts go in the same table — one quote per customer per message
