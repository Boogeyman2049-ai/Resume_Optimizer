import JSZip from "jszip";
import { getDocumentProxy } from "unpdf";

export type AtsStatus = "pass" | "warning" | "fail";

export interface AtsCheckItem {
  label: string;
  status: AtsStatus;
  detail: string;
}

export interface AtsReport {
  fileType: "pdf" | "docx" | "unknown";
  overallStatus: AtsStatus;
  fontSizeRange: string;
  layoutType: string;
  pageCount: number | null;
  checks: AtsCheckItem[];
}

function buildContentChecks(text: string): AtsCheckItem[] {
  const lower = text.toLowerCase();
  const checks: AtsCheckItem[] = [];

  const hasSummary =
    /\b(summary|objective|profile|about me)\b/i.test(text);
  const hasExperienceOrProjects =
    /\b(experience|employment|work history|internships?|projects?)\b/i.test(
      text
    );
  const hasEducation = /\b(education|academic|b\.?tech|m\.?tech|bachelor|master|university|college)\b/i.test(
    text
  );
  const hasSkills = /\b(skills|technologies|technical stack|competencies|tools)\b/i.test(
    text
  );

  const missingSections: string[] = [];
  if (!hasSummary) missingSections.push("Summary/Objective");
  if (!hasExperienceOrProjects) missingSections.push("Experience/Projects");
  if (!hasEducation) missingSections.push("Education");
  if (!hasSkills) missingSections.push("Skills");

  checks.push({
    label: "Standard ATS section headings",
    status:
      missingSections.length === 0
        ? "pass"
        : missingSections.length <= 1
          ? "warning"
          : "fail",
    detail:
      missingSections.length === 0
        ? "Found Summary, Experience/Projects, Education, and Skills."
        : `Missing or non-standard: ${missingSections.join(", ")}.`,
  });

  const hasEmail = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(text);
  const hasPhone = /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)?\d{3}[\s.-]?\d{4}/.test(
    text
  );
  const hasProfileLink = /(linkedin\.com|github\.com|portfolio)/i.test(lower);

  const contactFound: string[] = [];
  if (hasEmail) contactFound.push("email");
  if (hasPhone) contactFound.push("phone");
  if (hasProfileLink) contactFound.push("LinkedIn/GitHub");

  checks.push({
    label: "Contact details in main body",
    status: hasEmail && hasPhone ? "pass" : hasEmail || hasPhone ? "warning" : "fail",
    detail:
      contactFound.length > 0
        ? `Detected ${contactFound.join(", ")}.`
        : "No email or phone number detected in main body text.",
  });

  return checks;
}

function computeOverallStatus(checks: AtsCheckItem[]): AtsStatus {
  if (checks.some((c) => c.status === "fail")) return "fail";
  if (checks.some((c) => c.status === "warning")) return "warning";
  return "pass";
}

export async function inspectDocxAts(
  buffer: Buffer,
  extractedText: string
): Promise<AtsReport> {
  const checks: AtsCheckItem[] = [];
  let fontSizeRange = "Unknown";
  let layoutType = "Single-column";

  try {
    const zip = await JSZip.loadAsync(buffer);
    const docXml =
      (await zip.file("word/document.xml")?.async("string")) ?? "";
    const stylesXml =
      (await zip.file("word/styles.xml")?.async("string")) ?? "";

    // Font sizes (<w:sz w:val="22"/> -> 11pt)
    const sizeMatches = Array.from(
      `${docXml} ${stylesXml}`.matchAll(/w:sz\s+w:val="(\d+)"/g)
    ).map((m) => Number(m[1]) / 2);
    const validSizes = sizeMatches.filter((s) => s >= 5 && s <= 72);

    if (validSizes.length > 0) {
      const minSize = Math.min(...validSizes);
      const maxSize = Math.max(...validSizes);
      const sorted = [...validSizes].sort((a, b) => a - b);
      const medianSize = sorted[Math.floor(sorted.length / 2)];
      fontSizeRange = `${minSize}pt – ${maxSize}pt (typical ${medianSize}pt)`;

      if (medianSize < 9.5) {
        checks.push({
          label: "Font size & readability",
          status: "warning",
          detail: `Typical body size looks small (${medianSize}pt). Aim for 10pt–12pt.`,
        });
      } else if (medianSize > 12.5) {
        checks.push({
          label: "Font size & readability",
          status: "warning",
          detail: `Typical body size looks large (${medianSize}pt). Aim for 10pt–12pt.`,
        });
      } else {
        checks.push({
          label: "Font size & readability",
          status: "pass",
          detail: `Detected readable sizing (${fontSizeRange}).`,
        });
      }
    } else {
      checks.push({
        label: "Font size & readability",
        status: "warning",
        detail: "Could not read explicit font sizes from DOCX styles.",
      });
    }

    // Font families
    const fontSet = new Set<string>();
    for (const m of `${docXml} ${stylesXml}`.matchAll(
      /w:(?:ascii|hAnsi)="([^"]+)"/g
    )) {
      if (m[1]) fontSet.add(m[1]);
    }
    if (fontSet.size > 3) {
      checks.push({
        label: "Font consistency",
        status: "warning",
        detail: `Found ${fontSet.size} font families. Stick to 1–2 clean fonts.`,
      });
    } else {
      checks.push({
        label: "Font consistency",
        status: "pass",
        detail:
          fontSet.size > 0
            ? `Uses ${fontSet.size} font family/families (${Array.from(fontSet).join(", ")}).`
            : "Clean default font styling detected.",
      });
    }

    // Tables & multi-column
    const hasTables = /<w:tbl[\s>]/.test(docXml);
    const colMatch = docXml.match(/<w:cols[^>]*w:num="(\d+)"/);
    const numCols = colMatch ? Number(colMatch[1]) : 1;

    if (hasTables || numCols > 1) {
      layoutType = numCols > 1 ? `Multi-column (${numCols})` : "Table-based";
      checks.push({
        label: "Layout & tables",
        status: "warning",
        detail: hasTables
          ? "Contains tables, which can scramble older ATS parsers."
          : `Detected ${numCols}-column layout. Single-column is safest for ATS.`,
      });
    } else {
      checks.push({
        label: "Layout & tables",
        status: "pass",
        detail: "Clean single-column layout with no tables.",
      });
    }

    // Embedded images / text boxes
    const hasDrawing = /<w:drawing[\s>]/.test(docXml);
    const hasPict = /<w:pict[\s>]/.test(docXml);
    const hasTextBox = /<w:txbxContent[\s>]/.test(docXml);

    if (hasDrawing || hasPict || hasTextBox) {
      checks.push({
        label: "Images, shapes & text boxes",
        status: "warning",
        detail:
          "Contains embedded graphics or text boxes. Avoid placing key text inside shapes or images.",
      });
    } else {
      checks.push({
        label: "Images, shapes & text boxes",
        status: "pass",
        detail: "No embedded images or text boxes detected.",
      });
    }

    // Headers / footers contact check
    const headerFiles = Object.keys(zip.files).filter((f) =>
      /^word\/(header|footer)\d*\.xml$/i.test(f)
    );
    let headerHasContact = false;
    for (const f of headerFiles) {
      const xml = await zip.file(f)?.async("string");
      if (xml && /(@|\+?\d{3}[\s.-]?\d{3}[\s.-]?\d{4})/i.test(xml)) {
        headerHasContact = true;
        break;
      }
    }
    if (headerHasContact) {
      checks.push({
        label: "Header / footer contact info",
        status: "warning",
        detail:
          "Contact details appear in a header or footer, which some ATS scanners skip.",
      });
    }
  } catch {
    checks.push({
      label: "DOCX structure inspection",
      status: "warning",
      detail: "Could not fully inspect DOCX XML layout.",
    });
  }

  checks.push(...buildContentChecks(extractedText));

  return {
    fileType: "docx",
    overallStatus: computeOverallStatus(checks),
    fontSizeRange,
    layoutType,
    pageCount: null,
    checks,
  };
}

export async function inspectPdfAts(
  arrayBuffer: ArrayBuffer,
  extractedText: string
): Promise<AtsReport> {
  const checks: AtsCheckItem[] = [];
  let fontSizeRange = "Unknown";
  let layoutType = "Single-column";
  let pageCount: number | null = null;

  try {
    const pdf = await getDocumentProxy(new Uint8Array(arrayBuffer));
    pageCount = pdf.numPages;

    const heights: number[] = [];
    let likelyMultiColumn = false;

    for (let p = 1; p <= Math.min(pdf.numPages, 4); p++) {
      const page = await pdf.getPage(p);
      const content = await page.getTextContent();
      const yBuckets = new Map<number, number[]>();

      for (const item of content.items) {
        if (!("str" in item) || !item.str.trim()) continue;
        const h =
          typeof item.height === "number" && item.height > 0
            ? item.height
            : Array.isArray(item.transform)
              ? Math.abs(Number(item.transform[3]) || 0)
              : 0;
        if (h >= 5 && h <= 60) {
          heights.push(Number(h.toFixed(1)));
        }

        if (Array.isArray(item.transform) && item.str.trim().length > 3) {
          const x = Math.round(Number(item.transform[4]) || 0);
          const y = Math.round((Number(item.transform[5]) || 0) / 6) * 6;
          const arr = yBuckets.get(y) ?? [];
          arr.push(x);
          yBuckets.set(y, arr);
        }
      }

      // Detect rows with widely separated X clusters (possible multi-column)
      let wideGapRows = 0;
      for (const xs of yBuckets.values()) {
        if (xs.length < 2) continue;
        const minX = Math.min(...xs);
        const maxX = Math.max(...xs);
        if (maxX - minX > 260) {
          wideGapRows++;
        }
      }
      if (wideGapRows >= 4) {
        likelyMultiColumn = true;
      }
    }

    if (heights.length > 0) {
      const sorted = [...heights].sort((a, b) => a - b);
      const minH = sorted[0];
      const maxH = sorted[sorted.length - 1];
      const medianH = sorted[Math.floor(sorted.length / 2)];
      fontSizeRange = `${minH}pt – ${maxH}pt (typical ${medianH}pt)`;

      if (medianH < 9) {
        checks.push({
          label: "Font size & readability",
          status: "warning",
          detail: `Estimated body font is small (${medianH}pt). Aim for 10pt–12pt.`,
        });
      } else if (medianH > 13) {
        checks.push({
          label: "Font size & readability",
          status: "warning",
          detail: `Estimated body font is large (${medianH}pt). Aim for 10pt–12pt.`,
        });
      } else {
        checks.push({
          label: "Font size & readability",
          status: "pass",
          detail: `Estimated readable sizing (${fontSizeRange}).`,
        });
      }
    }

    layoutType = likelyMultiColumn ? "Likely multi-column" : "Single-column";
    checks.push({
      label: "Layout & columns",
      status: likelyMultiColumn ? "warning" : "pass",
      detail: likelyMultiColumn
        ? "Detected widely separated text columns on the same lines. Single-column parses best."
        : "Appears to use a clean single-column layout.",
    });

    checks.push({
      label: "Page count",
      status: pageCount <= 2 ? "pass" : "warning",
      detail:
        pageCount <= 2
          ? `${pageCount} page${pageCount === 1 ? "" : "s"} (ideal length).`
          : `${pageCount} pages detected. Early-career resumes should ideally fit on 1–2 pages.`,
    });
  } catch {
    checks.push({
      label: "PDF structure inspection",
      status: "warning",
      detail: "Could not fully inspect PDF layout geometry.",
    });
  }

  checks.push(...buildContentChecks(extractedText));

  return {
    fileType: "pdf",
    overallStatus: computeOverallStatus(checks),
    fontSizeRange,
    layoutType,
    pageCount,
    checks,
  };
}
