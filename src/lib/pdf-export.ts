/**
 * Multi-page PDF export helper for Cover Letters and Essays using jsPDF.
 * Automatically paginates long text across pages instead of clipping at the bottom margin.
 */
export async function downloadDocumentPdf({
  title,
  subtitle,
  body,
  filename,
}: {
  title: string;
  subtitle?: string;
  body: string;
  filename: string;
}) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 18;
  const marginTop = 20;
  const marginBottom = 20;
  const contentWidth = pageWidth - marginX * 2;

  let y = marginTop;

  // Header
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  const titleLines = doc.splitTextToSize(title || "Document", contentWidth) as string[];
  for (const line of titleLines) {
    doc.text(line, marginX, y);
    y += 6.5;
  }

  if (subtitle) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    const subLines = doc.splitTextToSize(subtitle, contentWidth) as string[];
    for (const line of subLines) {
      doc.text(line, marginX, y);
      y += 5;
    }
    doc.setTextColor(15, 23, 42);
  }

  // Subtle divider
  y += 2;
  doc.setDrawColor(226, 232, 240);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 8;

  // Body paragraphs with automatic page breaks
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  const lineHeight = 5.6;

  const paragraphs = (body || "").replace(/\r\n/g, "\n").split("\n");
  for (const para of paragraphs) {
    if (!para.trim()) {
      y += 3.5;
      if (y > pageHeight - marginBottom) {
        doc.addPage();
        y = marginTop;
      }
      continue;
    }

    const wrapped = doc.splitTextToSize(para, contentWidth) as string[];
    for (const line of wrapped) {
      if (y + lineHeight > pageHeight - marginBottom) {
        doc.addPage();
        y = marginTop;
      }
      doc.text(line, marginX, y);
      y += lineHeight;
    }
    y += 1.8;
  }

  const cleanFile =
    (filename || "launchpath-document")
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 64) || "launchpath-document";

  doc.save(`${cleanFile}.pdf`);
}
