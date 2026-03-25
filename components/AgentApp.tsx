"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { skills } from "@/lib/config";

type Message = {
  role: "user" | "assistant";
  content: string;
};

type Attachment = {
  name: string;
  kind: "image" | "pdf" | "text"; // how it will be sent to Claude
  mimeType: string;
  data: string;          // base64 for image/pdf, plain text for csv/xlsx/docx
  previewUrl?: string;   // object URL for image thumbnails
};

type ContentBlock =
  | { type: "text"; text: string }
  | { type: "image"; source: { type: "base64"; media_type: string; data: string } }
  | { type: "document"; source: { type: "base64"; media_type: string; data: string } };

// ─────────────────────────────────────────────────────────────
// File processing utilities
// ─────────────────────────────────────────────────────────────

const ACCEPTED_TYPES = [
  "image/jpeg", "image/png", "image/gif", "image/webp",
  "application/pdf",
  "text/csv",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];
const ACCEPT_ATTR = ACCEPTED_TYPES.join(",") + ",.csv,.xlsx,.xls,.docx";

function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function readAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsText(file);
  });
}

async function processFile(file: File): Promise<Attachment> {
  const MAX_MB = 25;
  if (file.size > MAX_MB * 1024 * 1024) {
    throw new Error(`File exceeds ${MAX_MB}MB limit`);
  }

  const isImage = file.type.startsWith("image/");
  const isPDF = file.type === "application/pdf";
  const isCSV = file.type === "text/csv" || file.name.endsWith(".csv");
  const isExcel =
    file.name.endsWith(".xlsx") ||
    file.name.endsWith(".xls") ||
    file.type.includes("spreadsheetml") ||
    file.type.includes("ms-excel");
  const isDocx =
    file.name.endsWith(".docx") ||
    file.type.includes("wordprocessingml");

  if (isImage) {
    const data = await readAsBase64(file);
    const previewUrl = URL.createObjectURL(file);
    return { name: file.name, kind: "image", mimeType: file.type, data, previewUrl };
  }

  if (isPDF) {
    const data = await readAsBase64(file);
    return { name: file.name, kind: "pdf", mimeType: "application/pdf", data };
  }

  if (isCSV) {
    const data = await readAsText(file);
    return { name: file.name, kind: "text", mimeType: "text/csv", data };
  }

  if (isExcel) {
    const { read, utils } = await import("xlsx");
    const buffer = await file.arrayBuffer();
    const wb = read(buffer);
    // Convert all sheets to markdown-style text
    const sheets = wb.SheetNames.map((name) => {
      const csv = utils.sheet_to_csv(wb.Sheets[name]);
      return `[Sheet: ${name}]\n${csv}`;
    }).join("\n\n");
    return { name: file.name, kind: "text", mimeType: file.type, data: sheets };
  }

  if (isDocx) {
    const { extractRawText } = await import("mammoth");
    const buffer = await file.arrayBuffer();
    const result = await extractRawText({ arrayBuffer: buffer });
    return { name: file.name, kind: "text", mimeType: file.type, data: result.value };
  }

  throw new Error("Unsupported file type. Supported: images, PDF, Excel, CSV, Word (.docx)");
}

function buildApiContent(text: string, attachment: Attachment | null): string | ContentBlock[] {
  if (!attachment) return text;

  const blocks: ContentBlock[] = [];

  if (attachment.kind === "image") {
    blocks.push({
      type: "image",
      source: { type: "base64", media_type: attachment.mimeType, data: attachment.data },
    });
  } else if (attachment.kind === "pdf") {
    blocks.push({
      type: "document",
      source: { type: "base64", media_type: "application/pdf", data: attachment.data },
    });
  } else {
    // CSV, Excel, DOCX — converted to plain text
    blocks.push({
      type: "text",
      text: `[Attached file: ${attachment.name}]\n\n${attachment.data}`,
    });
  }

  if (text.trim()) {
    blocks.push({ type: "text", text: text.trim() });
  }

  return blocks;
}

// ─────────────────────────────────────────────────────────────
// Attachment chip (shows pending file above input)
// ─────────────────────────────────────────────────────────────

function AttachmentChip({
  attachment,
  onRemove,
}: {
  attachment: Attachment;
  onRemove: () => void;
}) {
  const icon =
    attachment.kind === "image" && attachment.previewUrl ? (
      <img
        src={attachment.previewUrl}
        className="w-8 h-8 object-cover rounded flex-shrink-0"
        alt=""
      />
    ) : attachment.kind === "pdf" ? (
      <svg className="w-4 h-4 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
      </svg>
    ) : (
      <svg className="w-4 h-4 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M3 14h18m-9-4v8m-7 0h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
      </svg>
    );

  return (
    <div className="flex items-center gap-2 px-3 py-2 bg-brand-dark border border-brand-border rounded-lg text-xs text-brand-text self-start max-w-xs">
      <div className="w-8 h-8 bg-brand-surface border border-brand-border rounded flex items-center justify-center flex-shrink-0 overflow-hidden">
        {icon}
      </div>
      <span className="truncate flex-1 text-brand-muted">{attachment.name}</span>
      <button
        onClick={onRemove}
        className="text-brand-muted hover:text-red-400 flex-shrink-0 transition-colors"
        title="Remove attachment"
      >
        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>
  );
}

const WELCOME: Message = {
  role: "assistant",
  content:
    "Good to have you. I know your business — parts catalog, pricing, clients, and tone. Use the skill shortcuts on the left or just tell me what you need.",
};

// ─────────────────────────────────────────────────────────────
// Simple markdown renderer (no external dependency)
// Handles: headers, bold, tables, bullet lists, hr, paragraphs
// ─────────────────────────────────────────────────────────────

function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="text-brand-text font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={i}
          className="bg-gray-800 px-1.5 py-0.5 rounded text-brand-accent text-xs font-mono"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

function renderTable(lines: string[]): React.ReactNode {
  const isSeparator = (l: string) => /^\|[\s\-:|]+\|$/.test(l.trim());
  const dataLines = lines.filter((l) => !isSeparator(l));
  const rows = dataLines.map((l) =>
    l
      .split("|")
      .filter((_, i, arr) => i > 0 && i < arr.length - 1)
      .map((cell) => cell.trim())
  );
  if (rows.length === 0) return null;
  const [headers, ...bodyRows] = rows;
  return (
    <div className="overflow-x-auto my-3">
      <table className="md-table">
        <thead>
          <tr>
            {headers.map((h, i) => (
              <th key={i}>{renderInline(h)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {bodyRows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j}>{renderInline(cell)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MarkdownContent({ text }: { text: string }) {
  const lines = text.split("\n");
  const nodes: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Horizontal rule
    if (line.trim() === "---") {
      nodes.push(
        <hr key={i} className="border-brand-border my-4" />
      );
      i++;
      continue;
    }

    // H1
    if (line.startsWith("# ")) {
      nodes.push(
        <h1 key={i} className="text-xl font-bold text-brand-text mt-5 mb-2">
          {line.slice(2)}
        </h1>
      );
      i++;
      continue;
    }

    // H2
    if (line.startsWith("## ")) {
      nodes.push(
        <h2
          key={i}
          className="text-base font-semibold text-brand-accent mt-4 mb-1.5"
        >
          {line.slice(3)}
        </h2>
      );
      i++;
      continue;
    }

    // H3
    if (line.startsWith("### ")) {
      nodes.push(
        <h3
          key={i}
          className="text-sm font-semibold text-brand-text mt-3 mb-1"
        >
          {line.slice(4)}
        </h3>
      );
      i++;
      continue;
    }

    // Table — collect consecutive table lines
    if (line.includes("|") && line.trim().startsWith("|")) {
      const tableLines: string[] = [];
      while (
        i < lines.length &&
        lines[i].includes("|") &&
        lines[i].trim().startsWith("|")
      ) {
        tableLines.push(lines[i]);
        i++;
      }
      nodes.push(
        <div key={`table-${i}`}>{renderTable(tableLines)}</div>
      );
      continue;
    }

    // Bullet list — collect consecutive bullet items
    if (line.startsWith("- ") || line.startsWith("* ")) {
      const items: string[] = [];
      while (
        i < lines.length &&
        (lines[i].startsWith("- ") || lines[i].startsWith("* "))
      ) {
        items.push(lines[i].slice(2));
        i++;
      }
      nodes.push(
        <ul
          key={`ul-${i}`}
          className="list-disc list-inside space-y-1 my-2 text-gray-300 text-sm"
        >
          {items.map((item, j) => (
            <li key={j}>{renderInline(item)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // Empty line — skip
    if (line.trim() === "") {
      i++;
      continue;
    }

    // Regular paragraph
    nodes.push(
      <p key={i} className="text-sm text-gray-300 leading-relaxed my-1">
        {renderInline(line)}
      </p>
    );
    i++;
  }

  return <div className="space-y-0.5">{nodes}</div>;
}

// ─────────────────────────────────────────────────────────────
// Quote PDF generation
// ─────────────────────────────────────────────────────────────

function isQuoteMessage(content: string): boolean {
  return content.includes("**QUOTE —") || content.includes("**QUOTE—");
}

interface ParsedQuote {
  customerCompany: string;
  preparedFor: string;
  date: string;
  engine: string;
  tableRows: string[][];
  subtotal: string;
  shipping: string;
  total: string;
  leadTime: string;
  quoteValid: string;
  notes: string;
}

function parseQuote(content: string): ParsedQuote {
  const lines = content.split("\n");

  const get = (prefix: string) => {
    const l = lines.find((l) => l.includes(prefix));
    if (!l) return "";
    const idx = l.indexOf(prefix) + prefix.length;
    return l.slice(idx).replace(/\*+/g, "").trim();
  };

  // Title: **QUOTE — COMPANY NAME**
  const titleLine = lines.find((l) => l.includes("QUOTE —") || l.includes("QUOTE—")) ?? "";
  const customerCompany = titleLine
    .replace(/\*+/g, "")
    .replace(/QUOTE\s*[—-]\s*/, "")
    .trim();

  // Table rows (pipe-delimited, skip separator rows)
  const tableRows: string[][] = [];
  let inTable = false;
  for (const line of lines) {
    if (line.trim().startsWith("|") && line.includes("|")) {
      inTable = true;
      if (/^\|[\s\-:|]+\|$/.test(line.trim())) continue; // separator
      const cells = line
        .split("|")
        .filter((_, i, arr) => i > 0 && i < arr.length - 1)
        .map((c) => c.trim());
      if (cells.length >= 2) tableRows.push(cells);
    } else if (inTable && line.trim() === "") {
      inTable = false;
    }
  }
  const [, ...bodyRows] = tableRows; // skip header row

  // Totals — strip markdown bold and leading label
  const extractAmount = (prefix: string) => {
    const l = lines.find((l) => l.includes(prefix)) ?? "";
    const after = l.slice(l.indexOf(prefix) + prefix.length);
    return after.replace(/\*+/g, "").trim();
  };

  // Notes — may span multiple lines after **Notes:**
  const notesIdx = lines.findIndex((l) => l.includes("**Notes:**"));
  let notes = "";
  if (notesIdx >= 0) {
    notes = lines[notesIdx].replace("**Notes:**", "").replace(/\*+/g, "").trim();
    if (!notes && lines[notesIdx + 1]) {
      notes = lines[notesIdx + 1].replace(/\*+/g, "").trim();
    }
  }

  return {
    customerCompany,
    preparedFor: get("Prepared for: "),
    date: get("Date: "),
    engine: get("Engine: "),
    tableRows: bodyRows,
    subtotal: extractAmount("**Subtotal:**"),
    shipping: extractAmount("Estimated Shipping"),
    total: extractAmount("**TOTAL ESTIMATE:**"),
    leadTime: get("Lead Time: "),
    quoteValid: get("Quote Valid: "),
    notes,
  };
}

async function generateQuotePDF(content: string) {
  const { jsPDF } = await import("jspdf");

  const q = parseQuote(content);
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

  const W = 210;
  const marginL = 18;
  const marginR = 18;
  const contentW = W - marginL - marginR;

  // ── Colours ──
  const DARK: [number, number, number] = [13, 17, 23];
  const ACCENT: [number, number, number] = [88, 166, 255];
  const WHITE: [number, number, number] = [255, 255, 255];
  const LIGHT: [number, number, number] = [240, 243, 246];
  const MUTED: [number, number, number] = [130, 145, 165];

  // ── Header band ──
  doc.setFillColor(...DARK);
  doc.rect(0, 0, W, 42, "F");

  doc.setTextColor(...WHITE);
  doc.setFontSize(18);
  doc.setFont("helvetica", "bold");
  doc.text("KIT TURBINES LLC", marginL, 17);

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...ACCENT);
  doc.text("PT6 Engine Parts & Maintenance Kits", marginL, 25);

  // "QUOTE" badge top-right
  doc.setFillColor(...ACCENT);
  doc.roundedRect(W - marginR - 28, 8, 28, 10, 2, 2, "F");
  doc.setTextColor(...DARK);
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.text("QUOTE", W - marginR - 14, 14.5, { align: "center" });

  // Accent line under header
  doc.setDrawColor(...ACCENT);
  doc.setLineWidth(0.5);
  doc.line(0, 42, W, 42);

  // ── Customer info block ──
  let y = 52;
  const labelX = marginL;
  const valueX = marginL + 38;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);

  const infoRows: [string, string][] = [
    ["Prepared for:", q.preparedFor || "—"],
    ["Date:", q.date || "—"],
    ["Engine:", q.engine || "—"],
  ];

  for (const [label, value] of infoRows) {
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...MUTED);
    doc.text(label, labelX, y);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...DARK);
    doc.text(value, valueX, y);
    y += 7;
  }

  // ── Section divider ──
  y += 4;
  doc.setDrawColor(...ACCENT);
  doc.setLineWidth(0.3);
  doc.line(marginL, y, W - marginR, y);
  y += 6;

  // ── Parts Table ──
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...DARK);
  doc.text("PARTS", marginL, y);
  y += 5;

  // Column widths (total = contentW = 174)
  const colW = [65, 28, 14, 34, 33];
  const colX = [marginL];
  for (let i = 0; i < colW.length - 1; i++) colX.push(colX[i] + colW[i]);
  const rowH = 8;

  const tableHeaders = ["Part Name", "P/N", "Qty", "Unit Price", "Total"];

  // Header row
  doc.setFillColor(...ACCENT);
  doc.rect(marginL, y, contentW, rowH, "F");
  doc.setTextColor(...DARK);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  for (let i = 0; i < tableHeaders.length; i++) {
    const align = i >= 2 ? "right" : "left";
    const xPos = align === "right" ? colX[i] + colW[i] - 2 : colX[i] + 2;
    doc.text(tableHeaders[i], xPos, y + 5.5, { align });
  }
  y += rowH;

  // Body rows
  const dataRows = q.tableRows.length > 0 ? q.tableRows : [["No parts listed", "—", "—", "—", "—"]];
  for (let r = 0; r < dataRows.length; r++) {
    const row = dataRows[r];
    doc.setFillColor(...(r % 2 === 0 ? LIGHT : WHITE));
    doc.rect(marginL, y, contentW, rowH, "F");
    doc.setTextColor(...DARK);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    for (let i = 0; i < Math.min(row.length, colW.length); i++) {
      const cell = row[i] ?? "";
      const align = i >= 2 ? "right" : "left";
      const xPos = align === "right" ? colX[i] + colW[i] - 2 : colX[i] + 2;
      // Truncate long text to fit column
      const maxChars = Math.floor(colW[i] / 2);
      const display = cell.length > maxChars ? cell.slice(0, maxChars - 1) + "…" : cell;
      doc.text(display, xPos, y + 5.5, { align });
    }
    y += rowH;
  }

  // Bottom border of table
  doc.setDrawColor(...MUTED);
  doc.setLineWidth(0.2);
  doc.line(marginL, y, W - marginR, y);
  y += 8;

  // ── Totals block ──
  const totalRows: [string, string][] = [
    ["Subtotal", q.subtotal || "—"],
    ["Shipping", q.shipping || "—"],
    ["TOTAL ESTIMATE", q.total || "—"],
  ];

  for (let i = 0; i < totalRows.length; i++) {
    const [label, value] = totalRows[i];
    const isTotal = i === totalRows.length - 1;

    if (isTotal) {
      doc.setFillColor(...DARK);
      doc.rect(marginL + contentW - 80, y - 5, 80, 9, "F");
      doc.setTextColor(...WHITE);
    } else {
      doc.setTextColor(...DARK);
    }

    doc.setFont("helvetica", isTotal ? "bold" : "normal");
    doc.setFontSize(isTotal ? 9 : 8);
    doc.text(label, W - marginR - 42, y, { align: "right" });
    doc.text(value, W - marginR - 2, y, { align: "right" });
    y += isTotal ? 10 : 7;
  }

  // ── Lead time / validity ──
  y += 2;
  doc.setTextColor(...MUTED);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  if (q.leadTime) doc.text(`Lead Time: ${q.leadTime}`, marginL, y);
  y += 6;
  if (q.quoteValid) doc.text(`Quote Valid: ${q.quoteValid}`, marginL, y);
  y += 6;

  // ── Notes ──
  if (q.notes) {
    y += 2;
    doc.setDrawColor(...ACCENT);
    doc.setLineWidth(0.3);
    doc.line(marginL, y, W - marginR, y);
    y += 6;
    doc.setTextColor(...DARK);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.text("Notes:", marginL, y);
    y += 5;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...MUTED);
    const wrapped = doc.splitTextToSize(q.notes, contentW);
    doc.text(wrapped, marginL, y);
    y += wrapped.length * 5;
  }

  // ── Footer ──
  const footerY = 277;
  doc.setDrawColor(...DARK);
  doc.setLineWidth(0.3);
  doc.line(marginL, footerY, W - marginR, footerY);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(...DARK);
  doc.text("KIT TURBINES LLC  |  Houston, TX  |  (832) 582-5898  |  kitturbines.com", marginL, footerY + 5);
  doc.setTextColor(...MUTED);
  doc.text("All pricing subject to final confirmation.", marginL, footerY + 10);
  doc.setTextColor(...ACCENT);
  doc.text("Powered by RichnowCompany", W - marginR, footerY + 5, { align: "right" });

  const filename = `KIT-TURBINES-Quote-${q.customerCompany.replace(/\s+/g, "-") || "Draft"}.pdf`;
  doc.save(filename);
}

// ─────────────────────────────────────────────────────────────
// PDF Download button
// ─────────────────────────────────────────────────────────────

function PDFButton({ content }: { content: string }) {
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  async function handleDownload() {
    setLoading(true);
    setFailed(false);
    try {
      await generateQuotePDF(content);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }

  if (failed) {
    return (
      <span className="text-xs text-red-400 px-2 py-1">
        PDF failed — use Copy instead
      </span>
    );
  }

  return (
    <button
      onClick={handleDownload}
      disabled={loading}
      className="flex items-center gap-1 text-xs text-brand-accent hover:text-blue-300 transition-colors px-2 py-1 rounded hover:bg-brand-accent/10 disabled:opacity-50"
      title="Download branded PDF"
    >
      {loading ? (
        <>
          <svg className="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          Generating…
        </>
      ) : (
        <>
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3M3 17V7a2 2 0 012-2h6l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
          </svg>
          Download PDF
        </>
      )}
    </button>
  );
}

// ─────────────────────────────────────────────────────────────
// Copy button
// ─────────────────────────────────────────────────────────────

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  function copy() {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  return (
    <button
      onClick={copy}
      className="flex items-center gap-1 text-xs text-brand-muted hover:text-brand-accent transition-colors px-2 py-1 rounded hover:bg-white/5"
      title="Copy to clipboard"
    >
      {copied ? (
        <>
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
          Copied
        </>
      ) : (
        <>
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
          </svg>
          Copy
        </>
      )}
    </button>
  );
}

// ─────────────────────────────────────────────────────────────
// Skill icons (inline SVG, no emoji)
// ─────────────────────────────────────────────────────────────

function SkillIcon({ id }: { id: string }) {
  if (id === "quote") {
    return (
      <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
      </svg>
    );
  }
  if (id === "email") {
    return (
      <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
      </svg>
    );
  }
  if (id === "analyze") {
    return (
      <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
      </svg>
    );
  }
  if (id === "linkedin") {
    return (
      <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M7 20l4-16m2 16l4-16M6 9h14M4 15h14" />
      </svg>
    );
  }
  return null;
}

// ─────────────────────────────────────────────────────────────
// Main Agent App
// ─────────────────────────────────────────────────────────────

export default function AgentApp() {
  const [messages, setMessages] = useState<Message[]>([WELCOME]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [activeSkill, setActiveSkill] = useState<string | null>(null);
  const [attachment, setAttachment] = useState<Attachment | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [streamingContent, setStreamingContent] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading, streamingContent]);

  const sendMessage = useCallback(
    async (text: string) => {
      const currentAttachment = attachment;
      if (!text.trim() && !currentAttachment || loading) return;

      // Build display content (text-only — file data never stored in state)
      const displayParts = [text.trim(), currentAttachment ? `[Attached: ${currentAttachment.name}]` : ""].filter(Boolean);
      const userMsg: Message = { role: "user", content: displayParts.join("\n") };
      const updated = [...messages, userMsg];
      setMessages(updated);
      setInput("");
      setAttachment(null);
      setFileError(null);
      setLoading(true);
      setStreamingContent("");

      // Prune history — keep last 20, always start on a user turn
      const MAX_HISTORY = 20;
      let history = updated.length > MAX_HISTORY ? updated.slice(-MAX_HISTORY) : [...updated];
      while (history.length > 0 && history[0].role === "assistant") {
        history = history.slice(1);
      }

      // Replace last message with multimodal content if a file was attached
      const apiMessages = [
        ...history.slice(0, -1),
        { role: "user" as const, content: buildApiContent(text.trim(), currentAttachment) },
      ];

      const controller = new AbortController();

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: apiMessages }),
          signal: controller.signal,
        });

        // Pre-stream errors (429, 503, 400) come back as JSON
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.message ?? data.error ?? "api_failed");
        }

        // Read the stream chunk by chunk
        const reader = res.body!.getReader();
        const decoder = new TextDecoder();
        let accumulated = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunk = decoder.decode(value, { stream: true });
          accumulated += chunk;
          setStreamingContent(accumulated);
        }

        // Commit the complete response to messages
        setMessages((prev) => [...prev, { role: "assistant", content: accumulated }]);
        setStreamingContent(null);
      } catch (err) {
        setStreamingContent(null);
        const isAbort = err instanceof Error && err.name === "AbortError";
        const errMsg = err instanceof Error ? err.message : "";
        const display = isAbort
          ? "Request timed out — the server took too long to respond. Please try again."
          : errMsg.length > 10 && !errMsg.startsWith("api_")
          ? errMsg
          : "Something went wrong. Please try again.";
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: display },
        ]);
      } finally {
        setLoading(false);
        setActiveSkill(null);
      }
    },
    [messages, loading, attachment]
  );

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // reset so same file can be re-selected
    if (!file) return;
    setFileError(null);
    try {
      const processed = await processFile(file);
      setAttachment(processed);
      setActiveSkill("analyze");
      inputRef.current?.focus();
    } catch (err) {
      setFileError(err instanceof Error ? err.message : "Failed to read file");
    }
  }

  function handleSkill(skill: (typeof skills)[number]) {
    if (skill.id === "analyze") {
      fileInputRef.current?.click();
      return;
    }
    setActiveSkill(skill.id);
    setInput(skill.inputTemplate);
    inputRef.current?.focus();
    setTimeout(() => inputRef.current?.select(), 0);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  }

  function clearChat() {
    setMessages([WELCOME]);
    setActiveSkill(null);
    setAttachment(null);
    setFileError(null);
    inputRef.current?.focus();
  }

  return (
    <div className="flex h-full bg-brand-dark text-brand-text">
      {/* ── SIDEBAR ── */}
      <aside className="w-56 flex-shrink-0 bg-brand-surface border-r border-brand-border flex flex-col">
        {/* Logo */}
        <div className="px-4 py-5 border-b border-brand-border">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded bg-brand-accent/10 border border-brand-accent/30 flex items-center justify-center">
              <svg className="w-4 h-4 text-brand-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
              </svg>
            </div>
            <div>
              <p className="text-xs font-semibold text-brand-text leading-tight">
                KIT TURBINES
              </p>
              <p className="text-[10px] text-brand-muted leading-tight">
                Business Assistant
              </p>
            </div>
          </div>
        </div>

        {/* Skills */}
        <div className="px-3 py-4 flex-1">
          <p className="text-[10px] font-semibold text-brand-muted uppercase tracking-wider px-1 mb-2">
            Skills
          </p>
          <div className="space-y-1">
            {skills.map((skill) => (
              <button
                key={skill.id}
                onClick={() => handleSkill(skill)}
                disabled={loading}
                className={`w-full text-left px-3 py-2.5 rounded-md transition-all group border ${
                  activeSkill === skill.id
                    ? "bg-brand-accent/10 border-brand-accent/40 text-brand-accent"
                    : "border-transparent hover:bg-white/5 hover:border-brand-border text-gray-400 hover:text-brand-text"
                } disabled:opacity-40 disabled:cursor-not-allowed`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={
                      activeSkill === skill.id
                        ? "text-brand-accent"
                        : "text-brand-muted group-hover:text-brand-text"
                    }
                  >
                    <SkillIcon id={skill.id} />
                  </span>
                  <div>
                    <p className="text-xs font-medium leading-tight">
                      {skill.name}
                    </p>
                    <p className="text-[10px] text-brand-muted leading-tight mt-0.5">
                      {skill.description}
                    </p>
                  </div>
                </div>
              </button>
            ))}
          </div>

          <div className="mt-4 px-1">
            <p className="text-[10px] text-brand-muted leading-relaxed">
              Or just type — I know your parts catalog, pricing, and tone.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-brand-border">
          <p className="text-[10px] text-brand-muted">
            Powered by{" "}
            <span className="text-brand-accent font-medium">RichnowCompany</span>
          </p>
        </div>
      </aside>

      {/* ── MAIN CHAT AREA ── */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="flex items-center justify-between px-6 py-4 border-b border-brand-border flex-shrink-0">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5">
              <span className="inline-block w-2 h-2 rounded-full bg-green-400"></span>
              <span className="text-xs text-brand-muted">Online</span>
            </span>
            <span className="text-brand-border">|</span>
            <span className="text-xs text-brand-muted">
              Claude Sonnet — KIT TURBINES context loaded
            </span>
          </div>
          <button
            onClick={clearChat}
            className="text-xs text-brand-muted hover:text-brand-text transition-colors px-2 py-1 rounded hover:bg-white/5"
          >
            Clear chat
          </button>
        </header>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {messages.map((msg, i) => (
            <div
              key={i}
              className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
            >
              {msg.role === "assistant" ? (
                <div className="max-w-[85%] w-full">
                  <div className="bg-brand-surface border border-brand-border rounded-xl px-5 py-4">
                    <MarkdownContent text={msg.content} />
                  </div>
                  <div className="flex justify-end gap-1 mt-1">
                    {isQuoteMessage(msg.content) && (
                      <PDFButton content={msg.content} />
                    )}
                    <CopyButton text={msg.content} />
                  </div>
                </div>
              ) : (
                <div className="max-w-[70%] bg-brand-accent/15 border border-brand-accent/25 text-brand-text text-sm rounded-xl px-4 py-3 leading-relaxed">
                  {msg.content}
                </div>
              )}
            </div>
          ))}

          {/* Streaming response — dots while waiting for first chunk, then live text */}
          {loading && (
            <div className="flex justify-start">
              <div className="max-w-[85%] w-full">
                <div className="bg-brand-surface border border-brand-border rounded-xl px-5 py-4">
                  {!streamingContent ? (
                    <div className="flex items-center gap-1.5 py-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-brand-muted dot-1" />
                      <span className="w-1.5 h-1.5 rounded-full bg-brand-muted dot-2" />
                      <span className="w-1.5 h-1.5 rounded-full bg-brand-muted dot-3" />
                    </div>
                  ) : (
                    <MarkdownContent text={streamingContent} />
                  )}
                </div>
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Input */}
        <div className="border-t border-brand-border bg-brand-surface px-6 py-4 flex-shrink-0">
          {/* Attachment chip */}
          {attachment && (
            <div className="mb-2">
              <AttachmentChip attachment={attachment} onRemove={() => { setAttachment(null); setActiveSkill(null); }} />
            </div>
          )}
          {/* File error */}
          {fileError && (
            <p className="text-xs text-red-400 mb-2">{fileError}</p>
          )}
          <div className="flex gap-2 items-center">
            {/* Hidden file input */}
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPT_ATTR}
              onChange={handleFileSelect}
              className="hidden"
            />
            {/* Paperclip button */}
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={loading}
              title="Attach file (image, PDF, Excel, CSV, Word)"
              className={`w-10 h-10 rounded-lg border flex items-center justify-center flex-shrink-0 transition-colors disabled:opacity-30 ${
                attachment
                  ? "border-brand-accent/60 bg-brand-accent/10 text-brand-accent"
                  : "border-brand-border bg-brand-dark text-brand-muted hover:text-brand-text hover:border-brand-accent/40"
              }`}
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
              </svg>
            </button>
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => { setInput(e.target.value); setActiveSkill(null); }}
              onKeyDown={handleKeyDown}
              placeholder={attachment ? "Describe what you need from this file…" : "Ask anything or use a skill shortcut..."}
              disabled={loading}
              className="flex-1 bg-brand-dark border border-brand-border rounded-lg px-4 py-2.5 text-sm text-brand-text placeholder-brand-muted outline-none focus:border-brand-accent/60 transition-colors disabled:opacity-50"
            />
            <button
              onClick={() => sendMessage(input)}
              disabled={(!input.trim() && !attachment) || loading}
              className="w-10 h-10 rounded-lg bg-brand-accent text-brand-dark flex items-center justify-center disabled:opacity-30 hover:bg-blue-400 transition-colors flex-shrink-0"
              aria-label="Send"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
                <path d="M3.478 2.405a.75.75 0 00-.926.94l2.432 7.905H13.5a.75.75 0 010 1.5H4.984l-2.432 7.905a.75.75 0 00.926.94 60.519 60.519 0 0018.445-8.986.75.75 0 000-1.218A60.517 60.517 0 003.478 2.405z" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
