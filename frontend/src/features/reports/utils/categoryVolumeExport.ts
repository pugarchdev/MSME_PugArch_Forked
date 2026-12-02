import ExcelJS from 'exceljs';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { canInitiateDownload, triggerBrowserDownload } from '../../../lib/downloadManager';

export interface CategoryVendorDetail {
  userId: number;
  sellerName: string;
  organizationName: string | null;
  email: string | null;
  phone: string | null;
  verificationStatus: string;
  participateInBid: boolean;
  productCount: number;
}

export interface CategoryVolumeExportItem {
  categoryId: number | null;
  category: string;
  transactionCount: number;
  totalAmount: number;
  percentageTransactions: number;
  percentageValue: number;
  vendorCount: number;
  verifiedVendorCount: number;
  underReviewVendorCount: number;
  productCount: number;
  serviceCount: number;
  rfqCount: number;
  vendors: CategoryVendorDetail[];
}

export interface CategoryVolumeExportSummary {
  totalCategories: number;
  totalCategoriesInSystem: number;
  categoriesWithVendors: number;
  zeroVendorCategories: number;
  totalTransactions: number;
  totalTransactionValue: number;
  averageTransactionValue: number;
  topCategory: string;
  topVendorCategory: string;
  highestTransactionVolume: number;
  totalRegisteredVendors: number;
  verifiedBidEligibleVendors: number;
  totalRfqsFloated: number;
}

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

export async function downloadCategoryVolumeExcel(
  summary: CategoryVolumeExportSummary,
  categories: CategoryVolumeExportItem[]
): Promise<void> {
  if (!canInitiateDownload('category-volume-xlsx')) return;

  const wb = new ExcelJS.Workbook();
  wb.creator = 'JSGSMILE Admin Portal';
  wb.created = new Date();

  // Sheet 1: Summary & Insights
  const wsSummary = wb.addWorksheet('Executive Summary');
  wsSummary.columns = [{ width: 38 }, { width: 26 }, { width: 52 }];
  const titleRow = wsSummary.addRow(['JSGSMILE — Category Volume & Vendor Supply Report']);
  titleRow.height = 28;
  titleRow.getCell(1).font = { bold: true, size: 15, color: { argb: 'FF12335F' } };
  wsSummary.mergeCells('A1:C1');
  wsSummary.addRow([`Generated On: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`]);
  wsSummary.mergeCells('A2:C2');
  wsSummary.addRow([]);

  const h1 = wsSummary.addRow(['Key Metric', 'Value', 'Insight']);
  styleHeader(h1);
  const summaryRows: Array<[string, string | number, string]> = [
    ['Total Registered Categories', summary.totalCategoriesInSystem, `${summary.categoriesWithVendors} have vendors, ${summary.zeroVendorCategories} have 0 vendors`],
    ['Total Registered Vendors', summary.totalRegisteredVendors, `${summary.verifiedBidEligibleVendors} verified & bid-eligible`],
    ['Total RFQs Floated', summary.totalRfqsFloated, 'Across all procurement categories'],
    ['Total Purchase Orders (POs)', summary.totalTransactions, `Total PO Value: INR ${Math.round(summary.totalTransactionValue).toLocaleString('en-IN')}`],
    ['Average Transaction Value', `INR ${Math.round(summary.averageTransactionValue).toLocaleString('en-IN')}`, 'Mean PO value'],
    ['Top Category (by Value)', summary.topCategory, 'Highest monetary share'],
    ['Top Category (by Vendors)', summary.topVendorCategory, 'Deepest supplier pool'],
  ];
  summaryRows.forEach((r, idx) => styleData(wsSummary.addRow(r), idx % 2 === 1));

  // Sheet 2: Category Volume & Supply
  const wsCat = wb.addWorksheet('Category Volume & Supply', { views: [{ state: 'frozen', ySplit: 1 }] });
  wsCat.columns = [
    { width: 8 },
    { width: 36 },
    { width: 14 },
    { width: 16 },
    { width: 14 },
    { width: 14 },
    { width: 15 },
    { width: 18 },
    { width: 14 },
    { width: 14 },
    { width: 38 },
  ];
  const cHead = wsCat.addRow([
    '#',
    'Category',
    'Total Vendors',
    'Verified Vendors',
    'RFQs Floated',
    'Products',
    'PO Count',
    'Total Amount (INR)',
    '% Txns',
    '% Value',
    'Vendors in Category',
  ]);
  styleHeader(cHead);
  wsCat.autoFilter = 'A1:K1';

  categories.forEach((c, idx) => {
    const vendorNames = c.vendors.length
      ? c.vendors.map((v) => `${v.sellerName}${v.organizationName ? ` (${v.organizationName})` : ''}`).join(', ')
      : 'None';
    const row = wsCat.addRow([
      idx + 1,
      c.category,
      c.vendorCount,
      c.verifiedVendorCount,
      c.rfqCount,
      c.productCount,
      c.transactionCount,
      c.totalAmount,
      `${c.percentageTransactions}%`,
      `${c.percentageValue}%`,
      vendorNames,
    ]);
    styleData(row, idx % 2 === 1);
    row.getCell(8).numFmt = '#,##0.00';
  });

  // Sheet 3: Category Vendors Directory
  const wsVendors = wb.addWorksheet('Category Vendors Directory', { views: [{ state: 'frozen', ySplit: 1 }] });
  wsVendors.columns = [
    { width: 8 },
    { width: 32 },
    { width: 24 },
    { width: 30 },
    { width: 28 },
    { width: 16 },
    { width: 16 },
    { width: 12 },
  ];
  const vHead = wsVendors.addRow([
    '#',
    'Category',
    'Vendor Name',
    'Organization / Business',
    'Email',
    'Phone',
    'Verification',
    'Products',
  ]);
  styleHeader(vHead, '0F766E');
  wsVendors.autoFilter = 'A1:H1';

  let vIdx = 0;
  for (const c of categories) {
    for (const v of c.vendors) {
      vIdx += 1;
      const row = wsVendors.addRow([
        vIdx,
        c.category,
        v.sellerName,
        v.organizationName || 'Not Linked',
        v.email || 'N/A',
        v.phone || 'N/A',
        v.verificationStatus,
        v.productCount,
      ]);
      styleData(row, vIdx % 2 === 0);
    }
  }

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBrowserDownload(blob, `JSGSMILE_Category_Volume_Analysis_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export async function downloadCategoryVolumePdf(
  summary: CategoryVolumeExportSummary,
  categories: CategoryVolumeExportItem[]
): Promise<void> {
  if (!canInitiateDownload('category-volume-pdf')) return;

  const logoDataUrl = await loadLogoDataUrl();
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  const drawHeader = () => {
    doc.setFillColor(18, 51, 95);
    doc.rect(0, 0, pageWidth, 68, 'F');
    let textX = 28;
    if (logoDataUrl) {
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(28, 11, 46, 46, 6, 6, 'F');
      doc.addImage(logoDataUrl, 'PNG', 32, 15, 38, 38);
      textX = 86;
    }
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.text('JSGSMILE — Category-wise Volume & Vendor Analytics Report', textX, 30);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(
      `Categories: ${summary.totalCategories}   |   With Vendors: ${summary.categoriesWithVendors}   |   Registered Vendors: ${summary.totalRegisteredVendors}   |   Generated: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`,
      textX,
      49
    );
  };

  drawHeader();

  autoTable(doc, {
    startY: 82,
    head: [['Categories', 'With Vendors', '0-Vendor Cats', 'Total Vendors', 'Bid-Eligible', 'Total POs', 'Total PO Value', 'Top Vendor Category']],
    body: [[
      String(summary.totalCategoriesInSystem),
      String(summary.categoriesWithVendors),
      String(summary.zeroVendorCategories),
      String(summary.totalRegisteredVendors),
      String(summary.verifiedBidEligibleVendors),
      String(summary.totalTransactions),
      `INR ${Math.round(summary.totalTransactionValue).toLocaleString('en-IN')}`,
      summary.topVendorCategory,
    ]],
    theme: 'plain',
    styles: { lineColor: [203, 213, 225], lineWidth: 0.5 },
    headStyles: { fillColor: [15, 118, 110], textColor: 255, fontSize: 8.5, halign: 'center', lineWidth: 0 },
    bodyStyles: { fontSize: 9.5, fontStyle: 'bold', halign: 'center', textColor: [18, 51, 95] },
    margin: { left: 28, right: 28 },
  });

  const startY2 = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 14;
  doc.setTextColor(18, 51, 95);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Category Breakdown (${categories.length})`, 28, startY2);

  autoTable(doc, {
    startY: startY2 + 6,
    head: [['#', 'Category', 'Vendors', 'Verified', 'RFQs', 'Products', 'POs', 'PO Value (INR)', 'Vendors List']],
    body: categories.map((c, idx) => [
      String(idx + 1),
      c.category,
      String(c.vendorCount),
      String(c.verifiedVendorCount),
      String(c.rfqCount),
      String(c.productCount),
      String(c.transactionCount),
      Math.round(c.totalAmount).toLocaleString('en-IN'),
      c.vendors.length ? c.vendors.map((v) => v.sellerName).join(', ') : '-',
    ]),
    theme: 'striped',
    styles: { lineColor: [226, 232, 240], lineWidth: 0.3 },
    headStyles: { fillColor: [18, 51, 95], textColor: 255, fontSize: 8, lineWidth: 0 },
    bodyStyles: { fontSize: 7.5 },
    margin: { left: 28, right: 28 },
  });

  doc.save(`JSGSMILE_Category_Volume_Analysis_${new Date().toISOString().slice(0, 10)}.pdf`);
}
