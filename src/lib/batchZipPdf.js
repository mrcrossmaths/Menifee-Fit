import { normalizeGender } from "./formatters";

function sanitizeFilenamePart(raw, fallback = "Item") {
  const clean = String(raw || "")
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);
  return clean || fallback;
}

function pdfSafeText(raw) {
  return String(raw == null ? "" : raw)
    .replace(/\u2014|\u2013/g, "-")
    .replace(/\u2022/g, "|")
    .replace(/\u2192/g, "->")
    .replace(/\u2713/g, "Pass")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[^\x20-\x7E]/g, "");
}

function hexToRgb(hex, fallback = [15, 76, 129]) {
  const clean = String(hex || "").replace(/^#/, "").trim();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return fallback;
}

function drawLevelPill(doc, level, x, y, maxWidth) {
  if (!level || !level.label || level.tier === "none") {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(148, 163, 184);
    doc.text("-", x + 4, y + 12);
    return;
  }
  const text = pdfSafeText(level.label);
  const bg =
    level.tier === "exceeds"
      ? [224, 231, 255]
      : level.tier === "passing"
      ? [209, 250, 229]
      : [254, 243, 199];
  const fg =
    level.tier === "exceeds"
      ? [49, 46, 129]
      : level.tier === "passing"
      ? [6, 95, 70]
      : [146, 64, 14];

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  const availW = Math.max(30, maxWidth - 6);
  const lines = doc.splitTextToSize(text, availW - 6);
  const longest = Math.max(
    ...lines.map((ln) => doc.getTextWidth(ln)),
    16
  );
  const pillW = Math.min(longest + 8, availW);
  const pillH = lines.length > 1 ? 6 + lines.length * 8.5 : 13;
  doc.setFillColor(bg[0], bg[1], bg[2]);
  doc.roundedRect(x + 2, y + 3, pillW, pillH, 3.5, 3.5, "F");
  doc.setTextColor(fg[0], fg[1], fg[2]);
  doc.text(lines, x + 6, y + 11.2);
}

function renderStudentPdfBlob(jsPDFCtor, snapshot, meta) {
  const doc = new jsPDFCtor({
    orientation: "portrait",
    unit: "pt",
    format: "letter",
  });

  const pageW = doc.internal.pageSize.getWidth(); // 612
  const pageH = doc.internal.pageSize.getHeight(); // 792
  const margin = 36;
  const contentW = pageW - margin * 2;
  const brandRgb = hexToRgb(meta.themeColor);

  const {
    student = {},
    testComparison = null,
    exerciseSummaries = [],
    timeline = [],
  } = snapshot || {};

  const assignedTestLabel = testComparison?.tests?.length
    ? testComparison.tests.map((t) => t.name).join(" -> ")
    : "";

  // 1. Branded Header Bar
  let y = margin;
  doc.setFillColor(brandRgb[0], brandRgb[1], brandRgb[2]);
  doc.roundedRect(margin, y, contentW, 68, 8, 8, "F");

  let textLeft = margin + 16;
  if (meta.logoDataUrl && /^data:image\/(png|jpe?g|webp);base64,/i.test(meta.logoDataUrl)) {
    try {
      const fmt = meta.logoDataUrl.toLowerCase().includes("image/png")
        ? "PNG"
        : "JPEG";
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(margin + 12, y + 12, 44, 44, 6, 6, "F");
      doc.addImage(meta.logoDataUrl, fmt, margin + 15, y + 15, 38, 38);
      textLeft = margin + 68;
    } catch {
      // Ignore logo embed errors for unsupported formats
    }
  }

  doc.setTextColor(224, 242, 254);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text(
    pdfSafeText(meta.schoolName || "Menifee-Fit PE").toUpperCase(),
    textLeft,
    y + 20
  );

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text(
    pdfSafeText(meta.reportTitle || "Student FitnessGram Report"),
    textLeft,
    y + 39,
    { maxWidth: contentW - (textLeft - margin) - 105 }
  );

  doc.setTextColor(224, 242, 254);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(
    pdfSafeText(
      `${meta.workspaceName || ""} | School Year ${meta.schoolYearLabel || ""}`
    ),
    textLeft,
    y + 54,
    { maxWidth: contentW - (textLeft - margin) - 105 }
  );

  // Right header metadata
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.text(
    pdfSafeText(`Period ${student.period || "-"}`),
    margin + contentW - 14,
    y + 28,
    { align: "right" }
  );
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(224, 242, 254);
  doc.text(
    pdfSafeText(`Generated ${meta.generatedDate || new Date().toLocaleDateString()}`),
    margin + contentW - 14,
    y + 43,
    { align: "right" }
  );

  y += 80;

  // 2. Student Metadata Strip
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentW, 46, 6, 6, "FD");

  const drawMetaCell = (label, value, x, w, isName = false) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(pdfSafeText(label).toUpperCase(), x, y + 15);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(isName ? 12 : 9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(pdfSafeText(value || "-"), x, y + 32, { maxWidth: w - 8 });
  };

  drawMetaCell(
    "Student Name",
    `${student.firstName || ""} ${student.lastName || ""}`.trim(),
    margin + 12,
    185,
    true
  );
  drawMetaCell(
    "Grade / Gender",
    `Grade ${student.gradeLevel || "-"} | ${normalizeGender(student.gender) || "-"}`,
    margin + 205,
    125
  );
  drawMetaCell(
    assignedTestLabel ? "Assigned Fitness Test(s)" : "Period / Group",
    assignedTestLabel ||
      `P${student.period || "-"}${student.group ? ` | ${student.group}` : ""}`,
    margin + 335,
    contentW - 345
  );

  y += 62;

  // 3. Performance Summary Table
  const drawTableHeader = (columns) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.2);
    const wrapped = columns.map((col) =>
      doc.splitTextToSize(pdfSafeText(col.label).toUpperCase(), Math.max(24, col.w - 8))
    );
    const maxLines = Math.max(1, ...wrapped.map((lines) => lines.length));
    const headerH = maxLines > 1 ? 10 + maxLines * 9 : 20;
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.rect(margin, y, contentW, headerH, "FD");
    doc.setTextColor(71, 85, 105);
    let cx = margin;
    columns.forEach((col, idx) => {
      doc.text(wrapped[idx], cx + 4, y + 11);
      cx += col.w;
    });
    y += headerH;
  };

  const ensurePageSpace = (neededHeight) => {
    if (y + neededHeight > pageH - 54) {
      doc.addPage();
      y = margin;
    }
  };

  const isSingleTest = testComparison?.mode === "single_test";
  const isMultiTest = testComparison?.mode === "multi_test";

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  const sectionHeading = isSingleTest
    ? `${testComparison.tests[0]?.name || "Fitness Test"} Results (${meta.schoolYearLabel || ""})`
    : isMultiTest
    ? `Multi-Test Progression & Comparison (${meta.schoolYearLabel || ""})`
    : `FitnessGram & PE Performance Summary (${meta.schoolYearLabel || ""})`;
  doc.text(pdfSafeText(sectionHeading).toUpperCase(), margin, y);
  y += 10;

  if (isSingleTest) {
    const cols = [
      { label: "Exercise", w: 175 },
      { label: "Score / Time", w: 120 },
      { label: "Date", w: 105 },
      { label: "Performance Level", w: contentW - 400 },
    ];
    drawTableHeader(cols);
    (testComparison.rows || []).forEach((row, idx) => {
      ensurePageSpace(22);
      const cell = row.byTest?.[0] || {};
      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, contentW, 20, "F");
      }
      doc.setDrawColor(226, 232, 240);
      doc.line(margin, y + 20, margin + contentW, y + 20);

      let cx = margin;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(15, 23, 42);
      doc.text(pdfSafeText(row.exerciseName), cx + 5, y + 13, { maxWidth: cols[0].w - 8 });
      cx += cols[0].w;

      doc.setFont("helvetica", "bold");
      doc.text(pdfSafeText(cell.displayScore || "-"), cx + 5, y + 13, {
        maxWidth: cols[1].w - 8,
      });
      cx += cols[1].w;

      doc.setFont("helvetica", "normal");
      doc.setTextColor(100, 116, 139);
      doc.text(pdfSafeText(cell.date || "-"), cx + 5, y + 13, {
        maxWidth: cols[2].w - 8,
      });
      cx += cols[2].w;

      drawLevelPill(doc, cell.level, cx, y, cols[3].w);
      y += 20;
    });
  } else if (isMultiTest) {
    const tests = testComparison.tests || [];
    const exW = tests.length >= 4 ? 80 : 90;
    const diffW = tests.length >= 4 ? 76 : 84;
    const lvlW = tests.length >= 4 ? 78 : 88;
    const testW = Math.floor((contentW - exW - diffW - lvlW) / Math.max(1, tests.length));
    const cols = [
      { label: "Exercise", w: exW },
      ...tests.map((t) => ({ label: t.name, w: testW })),
      { label: "Progression", w: diffW },
      { label: "Current Level", w: contentW - exW - testW * tests.length - diffW },
    ];
    drawTableHeader(cols);

    const fontSize = tests.length >= 3 ? 7.2 : 8;
    (testComparison.rows || []).forEach((row, idx) => {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(fontSize);
      const exLines = doc.splitTextToSize(pdfSafeText(row.exerciseName), exW - 6);
      const cellLinesArr = (row.byTest || []).map((cell) =>
        doc.splitTextToSize(pdfSafeText(cell.displayScore || "-"), testW - 6)
      );
      const diffLines = doc.splitTextToSize(pdfSafeText(row.deltaDisplay || "-"), diffW - 6);
      const lvlColW = cols[cols.length - 1].w;
      const lvlText = row.latestLevel?.label ? pdfSafeText(row.latestLevel.label) : "-";
      doc.setFontSize(7);
      const lvlLines = doc.splitTextToSize(lvlText, Math.max(24, lvlColW - 12));

      const maxLineCount = Math.max(
        1,
        exLines.length,
        diffLines.length,
        lvlLines.length,
        ...cellLinesArr.map((l) => l.length)
      );
      const rowH = Math.max(20, 8 + maxLineCount * 9.5);
      ensurePageSpace(rowH + 4);

      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, contentW, rowH, "F");
      }
      doc.setDrawColor(226, 232, 240);
      doc.line(margin, y + rowH, margin + contentW, y + rowH);

      let cx = margin;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(fontSize);
      doc.setTextColor(15, 23, 42);
      doc.text(exLines, cx + 3, y + 11.5);
      cx += exW;

      cellLinesArr.forEach((lines) => {
        doc.setFont("helvetica", "bold");
        doc.setFontSize(fontSize);
        doc.setTextColor(30, 41, 59);
        doc.text(lines, cx + 3, y + 11.5);
        cx += testW;
      });

      doc.setFont("helvetica", "bold");
      doc.setFontSize(fontSize);
      if (row.improved === true) doc.setTextColor(6, 95, 70);
      else if (row.improved === false) doc.setTextColor(146, 64, 14);
      else doc.setTextColor(148, 163, 184);
      doc.text(diffLines, cx + 3, y + 11.5);
      cx += diffW;

      drawLevelPill(doc, row.latestLevel, cx, y + 1, lvlColW);
      y += rowH;
    });
  } else {
    const cols = [
      { label: "Exercise", w: 120 },
      { label: "First", w: 72 },
      { label: "Latest", w: 72 },
      { label: "Best", w: 72 },
      { label: "Growth", w: 96 },
      { label: "Level", w: contentW - 432 },
    ];
    drawTableHeader(cols);
    (exerciseSummaries || []).forEach((ex, idx) => {
      ensurePageSpace(22);
      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, contentW, 20, "F");
      }
      doc.setDrawColor(226, 232, 240);
      doc.line(margin, y + 20, margin + contentW, y + 20);

      let cx = margin;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.text(pdfSafeText(ex.exerciseName), cx + 5, y + 13, { maxWidth: cols[0].w - 8 });
      cx += cols[0].w;

      doc.setFont("helvetica", "normal");
      doc.setTextColor(71, 85, 105);
      doc.text(pdfSafeText(ex.firstDisplay || "-"), cx + 5, y + 13, { maxWidth: cols[1].w - 8 });
      cx += cols[1].w;

      doc.setFont("helvetica", "bold");
      doc.setTextColor(15, 23, 42);
      doc.text(pdfSafeText(ex.latestDisplay || "-"), cx + 5, y + 13, { maxWidth: cols[2].w - 8 });
      cx += cols[2].w;

      doc.setTextColor(brandRgb[0], brandRgb[1], brandRgb[2]);
      doc.text(pdfSafeText(ex.bestDisplay || "-"), cx + 5, y + 13, { maxWidth: cols[3].w - 8 });
      cx += cols[3].w;

      if (ex.improved === true) doc.setTextColor(6, 95, 70);
      else if (ex.improved === false) doc.setTextColor(146, 64, 14);
      else doc.setTextColor(148, 163, 184);
      doc.text(pdfSafeText(ex.deltaDisplay || "-"), cx + 5, y + 13, { maxWidth: cols[4].w - 8 });
      cx += cols[4].w;

      drawLevelPill(doc, ex.latestLevel, cx, y, cols[5].w);
      y += 20;
    });
  }

  // 4. Activity Log (most recent entries)
  y += 22;
  ensurePageSpace(55);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  doc.text(
    pdfSafeText(`Recorded Activity Log (${timeline.length} entries)`).toUpperCase(),
    margin,
    y
  );
  y += 10;

  if (timeline.length === 0) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text("No activities recorded for this student in this selection yet.", margin + 6, y + 14);
    y += 24;
  } else {
    const logCols = [
      { label: "Date", w: 72 },
      { label: "Exercise", w: 110 },
      { label: "Activity Session", w: 188 },
      { label: "Result", w: 75 },
      { label: "Level", w: contentW - 445 },
    ];
    drawTableHeader(logCols);
    timeline.slice(0, 22).forEach((item, idx) => {
      ensurePageSpace(20);
      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, contentW, 19, "F");
      }
      doc.setDrawColor(226, 232, 240);
      doc.line(margin, y + 19, margin + contentW, y + 19);

      let cx = margin;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(pdfSafeText(item.date || "-"), cx + 5, y + 12, { maxWidth: logCols[0].w - 8 });
      cx += logCols[0].w;

      doc.setFont("helvetica", "bold");
      doc.setTextColor(30, 41, 59);
      doc.text(pdfSafeText(item.exerciseName || ""), cx + 5, y + 12, { maxWidth: logCols[1].w - 8 });
      cx += logCols[1].w;

      doc.setFont("helvetica", "normal");
      doc.setTextColor(71, 85, 105);
      const sessLabel = `${item.title || ""}${
        item.fitnessTestName ? ` (${item.fitnessTestName})` : ""
      }`;
      doc.text(pdfSafeText(sessLabel), cx + 5, y + 12, { maxWidth: logCols[2].w - 8 });
      cx += logCols[2].w;

      doc.setFont("helvetica", "bold");
      doc.setTextColor(15, 23, 42);
      doc.text(pdfSafeText(item.displayScore || "-"), cx + 5, y + 12, { maxWidth: logCols[3].w - 8 });
      cx += logCols[3].w;

      drawLevelPill(doc, item.level, cx, y - 0.5, logCols[4].w);
      y += 19;
    });
  }

  // 5. Footer on last page
  const footerY = pageH - 30;
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, footerY - 12, margin + contentW, footerY - 12);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text("Teacher Signature / Notes: _______________________________", margin, footerY);
  doc.text(
    pdfSafeText(`Menifee-Fit | ${meta.schoolYearLabel || ""}`),
    margin + contentW,
    footerY,
    { align: "right" }
  );

  return doc.output("arraybuffer");
}

/**
 * Generates one clearly-named PDF per student and bundles them into a single .zip file
 * downloaded directly in the teacher's browser (100% client-side, zero server upload).
 */
export async function downloadStudentReportsZip({
  batchPayload,
  testSlug = "Fitness_Report",
}) {
  const snapshots = Array.isArray(batchPayload?.snapshots)
    ? batchPayload.snapshots
    : [];
  if (snapshots.length === 0) {
    throw new Error("Select at least one student before downloading a ZIP.");
  }

  const [{ jsPDF }, { default: JSZip }] = await Promise.all([
    import("jspdf"),
    import("jszip"),
  ]);

  const zip = new JSZip();
  const cleanTestSlug = sanitizeFilenamePart(testSlug, "Fitness_Report");
  const usedNames = new Map();

  snapshots.forEach((snap) => {
    const stu = snap?.student || {};
    const lastPart = sanitizeFilenamePart(stu.lastName, "Student");
    const firstPart = sanitizeFilenamePart(stu.firstName, "");
    const nameBase = firstPart ? `${lastPart}_${firstPart}` : lastPart;
    const baseFileName = `${nameBase}_-_${cleanTestSlug}`;
    const count = (usedNames.get(baseFileName) || 0) + 1;
    usedNames.set(baseFileName, count);
    const finalPdfName =
      count === 1 ? `${baseFileName}.pdf` : `${baseFileName}_${count}.pdf`;

    const pdfBytes = renderStudentPdfBlob(jsPDF, snap, batchPayload);
    zip.file(finalPdfName, pdfBytes);
  });

  const zipBlob = await zip.generateAsync({ type: "blob" });
  const zipFilename = `MenifeeFit_${sanitizeFilenamePart(
    batchPayload.schoolYearLabel,
    "Year"
  )}_${sanitizeFilenamePart(batchPayload.periodLabel, "Class")}_${cleanTestSlug}.zip`;

  const url = URL.createObjectURL(zipBlob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", zipFilename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return { fileCount: snapshots.length, zipFilename };
}
