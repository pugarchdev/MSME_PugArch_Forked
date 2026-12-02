import ExcelJS from 'exceljs';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { canInitiateDownload, triggerBrowserDownload } from '../../../lib/downloadManager';

export interface DemandSupplyReportData {
  generatedAt: string;
  filters: {
    startDate: string | null;
    endDate: string | null;
    category: string;
    status: string;
  };
  summary: {
    totalProcurements: number;
    gotResponses: number;
    totalResponsesReceived: number;
    stillLive: number;
    openPastDue: number;
    expiredOrClosed: number;
    noResponses: number;
    zeroInvitationCount: number;
    responseRatePercent: number;
    totalMatchedOpportunities: number;
    totalNonRespondedOpportunities: number;
    sellerReadiness: {
      totalSellers: number;
      verifiedSellers: number;
      underReviewSellers: number;
      unverifiedSellers: number;
      verifiedAndBidEligible: number;
      sellersWithoutCategories: number;
      totalCategories: number;
      totalProducts: number;
      totalServices: number;
    };
  };
  rootCauses: Array<{
    code: string;
    title: string;
    severity: 'critical' | 'warning' | 'info';
    metricValue: number;
    description: string;
    recommendation: string;
  }>;
  procurements: Array<{
    id: number;
    bidNumber: string;
    title: string;
    category: string;
    buyerOrganizationName: string;
    estimatedValue: number;
    createdAt: string;
    startDate: string;
    endDate: string;
    rawStatus: string;
    displayStatus: string;
    invitationsCount: number;
    responsesCount: number;
    respondedSellers: Array<{
      sellerId: number;
      sellerName: string;
      organizationName: string | null;
      email: string | null;
      phone: string | null;
      quotedAmount: number | null;
      submittedAt: string | null;
    }>;
    matchedSellersCount: number;
    verifiedEligibleMatchedCount: number;
    nonRespondedCount: number;
    nonRespondedSellers: Array<{
      userId: number;
      sellerName: string;
      organizationName: string | null;
      email: string | null;
      phone: string | null;
      verificationStatus: string;
      participateInBid: boolean;
      blockerReason: string;
    }>;
  }>;
  categorySupplyDemand: Array<{
    category: string;
    inCategoryMaster: boolean;
    rfqsFloated: number;
    rfqsWithResponses: number;
    rfqsWithoutResponses: number;
    totalSellers: number;
    verifiedBidEligibleSellers: number;
    underReviewSellers: number;
    unverifiedSellers: number;
    productsCount: number;
    servicesCount: number;
    supplyStatus: string;
  }>;
  dailyTrend: Array<{
    date: string;
    floated: number;
    withResponses: number;
    noResponses: number;
  }>;
}

const fmtIst = (iso: string | null | undefined): string => {
  if (!iso) return '-';
  return new Date(iso).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};

const fmtInr = (val: number | null | undefined): string => {
  const n = Number(val || 0);
  return `INR ${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
};

function styleHeader(row: ExcelJS.Row, hex = '12335F') {
  row.height = 24;
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10, name: 'Calibri' };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${hex}` } };
    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFD1D5DB' } },
      bottom: { style: 'thin', color: { argb: 'FFD1D5DB' } },
      left: { style: 'thin', color: { argb: 'FFD1D5DB' } },
      right: { style: 'thin', color: { argb: 'FFD1D5DB' } },
    };
  });
}

function styleData(row: ExcelJS.Row, isAlt = false) {
  row.eachCell((cell) => {
    cell.font = { size: 10, name: 'Calibri', color: { argb: 'FF1F2937' } };
    if (isAlt) {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
    }
    cell.alignment = { vertical: 'top', horizontal: 'left', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFE5E7EB' } },
      bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } },
      left: { style: 'thin', color: { argb: 'FFE5E7EB' } },
      right: { style: 'thin', color: { argb: 'FFE5E7EB' } },
    };
  });
}

export async function downloadDemandSupplyExcel(report: DemandSupplyReportData, periodLabel: string): Promise<void> {
  if (!canInitiateDownload('demand-supply-xlsx')) return;

  const wb = new ExcelJS.Workbook();
  wb.creator = 'JSGSMILE Admin Portal';
  wb.created = new Date();

  // Sheet 1: Executive Summary
  const wsSummary = wb.addWorksheet('Executive Summary');
  wsSummary.columns = [{ width: 40 }, { width: 22 }, { width: 58 }];

  const tRow = wsSummary.addRow(['JSGSMILE — Procurement & Demand-Supply Analytics Report']);
  tRow.height = 28;
  tRow.getCell(1).font = { bold: true, size: 15, color: { argb: 'FF12335F' } };
  wsSummary.mergeCells('A1:C1');

  const subRow = wsSummary.addRow([
    `Period: ${periodLabel}   |   Generated: ${fmtIst(report.generatedAt)} IST   |   Category: ${report.filters.category}   |   Status: ${report.filters.status}`,
  ]);
  subRow.getCell(1).font = { italic: true, size: 10, color: { argb: 'FF4B5563' } };
  wsSummary.mergeCells('A2:C2');
  wsSummary.addRow([]);

  const h1 = wsSummary.addRow(['Procurement Activity Metric', 'Count / Value', 'Notes']);
  styleHeader(h1);
  const s = report.summary;
  const sr = s.sellerReadiness;
  const kpiRows: Array<[string, string | number, string]> = [
    ['Total Procurements Floated', s.totalProcurements, 'RFQs created within selected date & filter range'],
    ['Procurements with Responses', s.gotResponses, `${s.responseRatePercent}% response rate (${s.totalResponsesReceived} total bids received)`],
    ['Still Live (Active & Open)', s.stillLive, 'Status is OPEN and closing deadline has not passed'],
    ['Marked OPEN (Deadline Passed)', s.openPastDue, 'Status is still OPEN in DB even though endDate passed'],
    ['Expired / Closed', s.expiredOrClosed, 'Closed or expired procurements'],
    ['Got No Responses', s.noResponses, 'Procurements with 0 vendor bids submitted'],
    ['Zero Direct Invitations Sent', s.zeroInvitationCount, 'Procurements floated publicly with 0 targeted invitations'],
    ['Matched Category Seller Opportunities', s.totalMatchedOpportunities, `${s.totalNonRespondedOpportunities} did not respond`],
  ];
  kpiRows.forEach((r, idx) => styleData(wsSummary.addRow(r), idx % 2 === 1));

  wsSummary.addRow([]);
  const h2 = wsSummary.addRow(['Platform Seller Supply Readiness', 'Count', 'Impact']);
  styleHeader(h2, '0F766E');
  const sellerRows: Array<[string, number, string]> = [
    ['Total Registered Sellers', sr.totalSellers, `Across ${sr.totalCategories} active categories (${sr.totalProducts} products, ${sr.totalServices} services)`],
    ['Verified Sellers (VERIFIED)', sr.verifiedSellers, 'Approved seller profiles'],
    ['Compliance Under Review (UNDER_REVIEW)', sr.underReviewSellers, 'Blocked from bidding until compliance review completes'],
    ['Pending / Unverified', sr.unverifiedSellers, 'Onboarding incomplete'],
    ['Verified & Bid-Eligible (participateInBid)', sr.verifiedAndBidEligible, 'Effective active bidding pool'],
    ['Sellers Without Category Mapping', sr.sellersWithoutCategories, 'Cannot be auto-matched to category RFQs'],
  ];
  sellerRows.forEach((r, idx) => styleData(wsSummary.addRow(r), idx % 2 === 1));

  wsSummary.addRow([]);
  const h3 = wsSummary.addRow(['Root Cause Issue', 'Metric', 'Diagnostic & Recommended Action']);
  styleHeader(h3, '991B1B');
  report.rootCauses.forEach((rc, idx) => {
    styleData(wsSummary.addRow([rc.title, rc.metricValue, `${rc.description} Action: ${rc.recommendation}`]), idx % 2 === 1);
  });

  // Sheet 2: Procurements & Responses
  const wsProc = wb.addWorksheet('Procurements & Responses', { views: [{ state: 'frozen', ySplit: 1 }] });
  wsProc.columns = [
    { width: 17 },
    { width: 28 },
    { width: 26 },
    { width: 32 },
    { width: 15 },
    { width: 20 },
    { width: 20 },
    { width: 16 },
    { width: 13 },
    { width: 34 },
    { width: 15 },
    { width: 38 },
  ];
  const pHead = wsProc.addRow([
    'Bid Number',
    'Title',
    'Category',
    'Buyer Organization',
    'Est. Value (INR)',
    'Floated On (IST)',
    'Closing Date (IST)',
    'Status',
    'Responses',
    'Responding Vendors',
    'Matched Sellers',
    'Non-Responding Category Sellers',
  ]);
  styleHeader(pHead);
  wsProc.autoFilter = 'A1:L1';

  report.procurements.forEach((p, idx) => {
    const respText = p.respondedSellers.length
      ? p.respondedSellers
          .map((r) => `${r.sellerName}${r.organizationName ? ` (${r.organizationName})` : ''}: ${r.quotedAmount !== null ? fmtInr(r.quotedAmount) : 'N/A'}`)
          .join('\n')
      : 'None';
    const nonRespText = p.nonRespondedSellers.length
      ? p.nonRespondedSellers
          .map((nr) => `${nr.sellerName}${nr.organizationName ? ` (${nr.organizationName})` : ''} [${nr.verificationStatus}]`)
          .join('\n')
      : p.matchedSellersCount === 0
      ? '0 sellers in this category'
      : 'All matched sellers responded';

    const row = wsProc.addRow([
      p.bidNumber,
      p.title,
      p.category,
      p.buyerOrganizationName,
      p.estimatedValue,
      fmtIst(p.createdAt),
      fmtIst(p.endDate),
      p.displayStatus,
      p.responsesCount,
      respText,
      p.matchedSellersCount,
      nonRespText,
    ]);
    styleData(row, idx % 2 === 1);
    row.getCell(5).numFmt = '#,##0.00';
  });

  // Sheet 3: Non-Responding Sellers
  const wsNonResp = wb.addWorksheet('Non-Responding Sellers', { views: [{ state: 'frozen', ySplit: 1 }] });
  wsNonResp.columns = [
    { width: 8 },
    { width: 17 },
    { width: 26 },
    { width: 24 },
    { width: 22 },
    { width: 28 },
    { width: 28 },
    { width: 16 },
    { width: 16 },
    { width: 34 },
  ];
  const nrHead = wsNonResp.addRow([
    '#',
    'Bid Number',
    'RFQ Title',
    'Category',
    'Seller Name',
    'Organization / Business',
    'Email',
    'Phone',
    'Verification',
    'Blocker / Reason',
  ]);
  styleHeader(nrHead, '991B1B');
  wsNonResp.autoFilter = 'A1:J1';

  let nrIdx = 0;
  for (const p of report.procurements) {
    for (const nr of p.nonRespondedSellers) {
      nrIdx += 1;
      const row = wsNonResp.addRow([
        nrIdx,
        p.bidNumber,
        p.title,
        p.category,
        nr.sellerName,
        nr.organizationName || 'Not Linked',
        nr.email || 'N/A',
        nr.phone || 'N/A',
        nr.verificationStatus,
        nr.blockerReason,
      ]);
      styleData(row, nrIdx % 2 === 0);
    }
  }

  // Sheet 4: Category Demand vs Supply
  const wsCat = wb.addWorksheet('Category Demand vs Supply', { views: [{ state: 'frozen', ySplit: 1 }] });
  wsCat.columns = [
    { width: 36 },
    { width: 14 },
    { width: 13 },
    { width: 15 },
    { width: 15 },
    { width: 15 },
    { width: 18 },
    { width: 18 },
    { width: 14 },
    { width: 14 },
    { width: 26 },
  ];
  const cHead = wsCat.addRow([
    'Category Name',
    'In Master?',
    'RFQs Floated',
    'With Responses',
    'No Responses',
    'Total Sellers',
    'Verified & Eligible',
    'Under Review / Unverified',
    'Products',
    'Services',
    'Supply Status',
  ]);
  styleHeader(cHead, '1E3A8A');
  wsCat.autoFilter = 'A1:K1';

  report.categorySupplyDemand.forEach((c, idx) => {
    const row = wsCat.addRow([
      c.category,
      c.inCategoryMaster ? 'Yes' : 'No',
      c.rfqsFloated,
      c.rfqsWithResponses,
      c.rfqsWithoutResponses,
      c.totalSellers,
      c.verifiedBidEligibleSellers,
      c.underReviewSellers + c.unverifiedSellers,
      c.productsCount,
      c.servicesCount,
      c.supplyStatus,
    ]);
    styleData(row, idx % 2 === 1);
  });

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const stamp = new Date().toISOString().slice(0, 10);
  triggerBrowserDownload(blob, `JSGSMILE_Demand_Supply_Report_${stamp}.xlsx`);
}

async function loadLogoDataUrl(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  try {
    const res = await fetch('/logo.png');
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function downloadDemandSupplyPdf(report: DemandSupplyReportData, periodLabel: string): Promise<void> {
  if (!canInitiateDownload('demand-supply-pdf')) return;

  const logoDataUrl = await loadLogoDataUrl();
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const s = report.summary;
  const sr = s.sellerReadiness;

  const drawPageHeader = () => {
    doc.setFillColor(18, 51, 95); // #12335f
    doc.rect(0, 0, pageWidth, 68, 'F');

    let textX = 32;
    if (logoDataUrl) {
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(28, 11, 46, 46, 6, 6, 'F');
      doc.addImage(logoDataUrl, 'PNG', 32, 15, 38, 38);
      textX = 86;
    }

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.text('JSGSMILE — Procurement Demand & Supply Analytics Report', textX, 30);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(
      `Period: ${periodLabel}   |   Category: ${report.filters.category}   |   Status: ${report.filters.status}   |   Generated: ${fmtIst(report.generatedAt)} IST`,
      textX,
      49
    );
  };

  drawPageHeader();

  // KPI Summary Table
  autoTable(doc, {
    startY: 82,
    head: [['Total Floated', 'Got Responses', 'Still Live', 'Open (Past Due)', 'No Responses', 'Total Sellers', 'Verified & Eligible', 'Under Review']],
    body: [[
      String(s.totalProcurements),
      `${s.gotResponses} (${s.responseRatePercent}%)`,
      String(s.stillLive),
      String(s.openPastDue),
      String(s.noResponses),
      String(sr.totalSellers),
      String(sr.verifiedAndBidEligible),
      String(sr.underReviewSellers),
    ]],
    theme: 'plain',
    styles: { lineColor: [203, 213, 225], lineWidth: 0.5 },
    headStyles: { fillColor: [15, 118, 110], textColor: 255, fontSize: 9, halign: 'center', lineWidth: 0 },
    bodyStyles: { fontSize: 10, fontStyle: 'bold', halign: 'center', textColor: [18, 51, 95] },
    margin: { left: 28, right: 28 },
  });

  // Root Causes
  const afterKpiY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 16;
  doc.setTextColor(18, 51, 95);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Key Root Causes & Diagnostics', 28, afterKpiY);

  autoTable(doc, {
    startY: afterKpiY + 6,
    head: [['Issue', 'Count', 'Diagnostic Finding', 'Recommended Action']],
    body: report.rootCauses.map((rc) => [rc.title, String(rc.metricValue), rc.description, rc.recommendation]),
    theme: 'striped',
    styles: { lineColor: [226, 232, 240], lineWidth: 0.3 },
    headStyles: { fillColor: [153, 27, 27], textColor: 255, fontSize: 8.5, lineWidth: 0 },
    bodyStyles: { fontSize: 8, textColor: [31, 41, 55] },
    columnStyles: { 0: { cellWidth: 150, fontStyle: 'bold' }, 1: { cellWidth: 45, halign: 'center' } },
    margin: { left: 28, right: 28 },
  });

  // Procurements Table
  doc.addPage();
  drawPageHeader();
  doc.setTextColor(18, 51, 95);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(`Procurements & Response Breakdown (${report.procurements.length})`, 28, 86);

  autoTable(doc, {
    startY: 94,
    head: [['Bid No.', 'Title', 'Category', 'Buyer Organization', 'Est. Value', 'Floated (IST)', 'Status', 'Resp.', 'Matched', 'Non-Resp.']],
    body: report.procurements.map((p) => [
      p.bidNumber,
      p.title,
      p.category,
      p.buyerOrganizationName,
      fmtInr(p.estimatedValue),
      fmtIst(p.createdAt),
      p.displayStatus,
      String(p.responsesCount),
      String(p.matchedSellersCount),
      String(p.nonRespondedCount),
    ]),
    theme: 'striped',
    styles: { lineColor: [226, 232, 240], lineWidth: 0.3 },
    headStyles: { fillColor: [18, 51, 95], textColor: 255, fontSize: 8, lineWidth: 0 },
    bodyStyles: { fontSize: 7.5 },
    margin: { left: 28, right: 28 },
  });

  // Non-Responding Sellers Table
  const nrRows: string[][] = [];
  for (const p of report.procurements) {
    for (const nr of p.nonRespondedSellers) {
      nrRows.push([
        String(nrRows.length + 1),
        p.bidNumber,
        p.category,
        nr.sellerName,
        nr.organizationName || 'Not Linked',
        nr.email || '-',
        nr.phone || '-',
        nr.verificationStatus,
        nr.blockerReason,
      ]);
    }
  }

  if (nrRows.length > 0) {
    doc.addPage();
    drawPageHeader();
    doc.setTextColor(153, 27, 27);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(`Non-Responding Sellers in Same Category (${nrRows.length})`, 28, 86);

    autoTable(doc, {
      startY: 94,
      head: [['#', 'Bid No.', 'Category', 'Seller Name', 'Organization', 'Email', 'Phone', 'Verification', 'Likely Blocker']],
      body: nrRows,
      theme: 'striped',
      styles: { lineColor: [226, 232, 240], lineWidth: 0.3 },
      headStyles: { fillColor: [153, 27, 27], textColor: 255, fontSize: 7.5, lineWidth: 0 },
      bodyStyles: { fontSize: 7 },
      margin: { left: 28, right: 28 },
    });
  }

  // Category Demand vs Supply Table (Active / Non-Empty Categories)
  const activeCats = report.categorySupplyDemand.filter((c) => c.rfqsFloated > 0 || c.totalSellers > 0);
  if (activeCats.length > 0) {
    doc.addPage();
    drawPageHeader();
    doc.setTextColor(18, 51, 95);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(`Category Demand vs. Supply (${activeCats.length} Active Categories)`, 28, 86);

    autoTable(doc, {
      startY: 94,
      head: [['Category', 'Master?', 'RFQs', 'Resp.', 'No Resp.', 'Total Sellers', 'Verified & Eligible', 'Products', 'Supply Status']],
      body: activeCats.map((c) => [
        c.category,
        c.inCategoryMaster ? 'Yes' : 'No',
        String(c.rfqsFloated),
        String(c.rfqsWithResponses),
        String(c.rfqsWithoutResponses),
        String(c.totalSellers),
        String(c.verifiedBidEligibleSellers),
        String(c.productsCount),
        c.supplyStatus,
      ]),
      theme: 'striped',
      styles: { lineColor: [226, 232, 240], lineWidth: 0.3 },
      headStyles: { fillColor: [30, 58, 138], textColor: 255, fontSize: 8, lineWidth: 0 },
      bodyStyles: { fontSize: 7.5 },
      margin: { left: 28, right: 28 },
    });
  }

  const stamp = new Date().toISOString().slice(0, 10);
  doc.save(`JSGSMILE_Demand_Supply_Report_${stamp}.pdf`);
}
