import { triggerBrowserDownload } from './downloadManager';

/**
 * Enterprise Excel Engine for JSGSMILE Enterprise Procurement Portal
 * Generates properly formatted `.xlsx` reports with official JSGSMILE branding.
 */

export interface ExcelColumn {
  header: string;
  key: string;
  width?: number;
  isCurrency?: boolean;
}

export interface ExcelSheetConfig {
  name: string;
  documentTitle?: string;
  documentSubtitle?: string;
  infoGrid?: Record<string, string>;
  columns: ExcelColumn[];
  data: any[];
  notes?: string[];
}

export interface ExcelDocumentConfig {
  documentTitle: string;
  documentSubtitle?: string;
  documentNumber: string;
  dateStr: string;
  logoUrl?: string | null;
  includeLogo?: boolean;
  infoGrid?: Record<string, string>;
  columns: ExcelColumn[];
  data: any[];
  notes?: string[];
  sheets?: ExcelSheetConfig[];
}

// Colors
const NAVY_BG = 'FF12335F';
const WHITE_TEXT = 'FFFFFFFF';
const ALT_ROW_BG = 'FFF1F5F9';

// Status Colors
const STATUS_COLORS: Record<string, { bg: string; text: string }> = {
  DELIVERED: { bg: 'FFDCFCE7', text: 'FF166534' },
  APPROVED: { bg: 'FFDCFCE7', text: 'FF166534' },
  SETTLED: { bg: 'FFDCFCE7', text: 'FF166534' },
  ACTIVE: { bg: 'FFDCFCE7', text: 'FF166534' },
  'ACTIVE LINKAGE': { bg: 'FFDCFCE7', text: 'FF166534' },
  'ESCROW HELD': { bg: 'FFFEF3C7', text: 'FF92400E' },
  PENDING: { bg: 'FFFFEDD5', text: 'FF9A3412' },
  'INVOICE SUBMITTED': { bg: 'FFDBEAFE', text: 'FF1E40AF' },
  REJECTED: { bg: 'FFFEE2E2', text: 'FF991B1B' },
  CANCELLED: { bg: 'FFFEE2E2', text: 'FF991B1B' },
  FAILED: { bg: 'FFFEE2E2', text: 'FF991B1B' },
};

const getStatusColor = (status: string) => {
  const norm = String(status || '').toUpperCase();
  for (const [key, color] of Object.entries(STATUS_COLORS)) {
    if (norm === key || norm.includes(key)) return color;
  }
  return { bg: 'FFF1F5F9', text: 'FF334155' };
};

function colIndexToLetter(index: number): string {
  let temp = index;
  let letter = '';
  while (temp > 0) {
    const rem = (temp - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    temp = Math.floor((temp - 1) / 26);
  }
  return letter || 'A';
}

async function fetchLogoBase64(logoUrl: string): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  try {
    const res = await fetch(logoUrl);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result);
        } else {
          resolve(null);
        }
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export class ExcelEngine {
  private buildSheet(
    workbook: any,
    sheetCfg: ExcelSheetConfig,
    meta: {
      documentNumber: string;
      dateStr: string;
      logoId: number | null;
    }
  ) {
    const safeName = (sheetCfg.name || 'Report').replace(/[\\/*?:[\]]/g, '').slice(0, 31) || 'Report';
    const sheet = workbook.addWorksheet(safeName, {
      views: [{ showGridLines: false }],
    });

    const totalCols = Math.max(
      sheetCfg.columns.length,
      sheetCfg.infoGrid ? Object.keys(sheetCfg.infoGrid).length : 0,
      4
    );
    const lastColLetter = colIndexToLetter(totalCols);

    let currentRow = 1;

    // 1. TOP BRANDED HEADER BANNER
    sheet.getRow(currentRow).height = 30;
    sheet.getRow(currentRow + 1).height = 24;
    sheet.mergeCells(`A${currentRow}:${lastColLetter}${currentRow + 1}`);
    const titleCell = sheet.getCell(`A${currentRow}`);
    const titleText = (sheetCfg.documentTitle || 'JSGSMILE Executive Report').toUpperCase();
    const subText = sheetCfg.documentSubtitle || `JSGSMILE Enterprise Portal  |  Ref: ${meta.documentNumber}  |  Generated: ${meta.dateStr}`;
    titleCell.value = `JSGSMILE — ${titleText}\n${subText}`;
    titleCell.font = { name: 'Arial', size: 12, bold: true, color: { argb: WHITE_TEXT } };
    titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY_BG } };
    titleCell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

    if (meta.logoId !== null) {
      sheet.addImage(meta.logoId, {
        tl: { col: 0.15, row: 0.15 },
        ext: { width: 56, height: 56 },
      });
    }

    currentRow += 3;

    // 2. SUMMARY INFO GRID
    if (sheetCfg.infoGrid && Object.keys(sheetCfg.infoGrid).length > 0) {
      const keys = Object.keys(sheetCfg.infoGrid);
      const vals = Object.values(sheetCfg.infoGrid);
      sheet.getRow(currentRow).height = 20;
      sheet.getRow(currentRow + 1).height = 22;

      keys.forEach((key, idx) => {
        const col = colIndexToLetter(idx + 1);

        const headerCell = sheet.getCell(`${col}${currentRow}`);
        headerCell.value = key;
        headerCell.font = { bold: true, size: 9, color: { argb: 'FF1E293B' } };
        headerCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
        headerCell.border = {
          top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        };
        headerCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

        const valCell = sheet.getCell(`${col}${currentRow + 1}`);
        valCell.value = vals[idx];
        valCell.font = { bold: true, size: 10, color: { argb: 'FF0F172A' } };
        valCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
        valCell.border = {
          top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        };
        valCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
      });
      currentRow += 3;
    }

    // 3. DATA TABLE
    const tableStartRow = currentRow;

    sheet.columns = sheetCfg.columns.map((col) => ({
      key: col.key,
      width: col.width || 18,
    }));

    const headerRow = sheet.getRow(tableStartRow);
    headerRow.values = sheetCfg.columns.map((c) => c.header);
    headerRow.height = 28;
    headerRow.eachCell((cell: any) => {
      cell.font = { bold: true, size: 10, color: { argb: WHITE_TEXT } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY_BG } };
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      cell.border = {
        top: { style: 'medium', color: { argb: NAVY_BG } },
        left: { style: 'thin', color: { argb: 'FF334155' } },
        bottom: { style: 'medium', color: { argb: NAVY_BG } },
        right: { style: 'thin', color: { argb: 'FF334155' } },
      };
    });

    currentRow++;

    sheetCfg.data.forEach((rowData, index) => {
      const row = sheet.getRow(currentRow);
      row.height = 24;

      sheetCfg.columns.forEach((col, colIdx) => {
        const cell = row.getCell(colIdx + 1);
        const val = rowData[col.key];
        cell.value = val;

        if (col.isCurrency) {
          cell.numFmt = '[$₹-en-IN] #,##0.00';
          cell.alignment = { vertical: 'middle', horizontal: 'right', wrapText: true, indent: 1 };
        } else {
          cell.alignment = {
            vertical: 'middle',
            horizontal: colIdx === 0 ? 'left' : 'left',
            wrapText: true,
            indent: 1,
          };
        }

        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: index % 2 === 0 ? WHITE_TEXT : ALT_ROW_BG } };

        if (col.key.toLowerCase().includes('status')) {
          const colors = getStatusColor(val as string);
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: colors.bg } };
          cell.font = { color: { argb: colors.text }, bold: true, size: 10 };
          cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
        } else {
          cell.font = { size: 10, color: { argb: 'FF1E293B' } };
        }

        cell.border = {
          left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        };
      });

      currentRow++;
    });

    sheet.views = [
      { state: 'frozen', xSplit: 0, ySplit: tableStartRow, activeCell: 'A' + (tableStartRow + 1) },
    ];

    if (sheetCfg.columns.length > 0) {
      sheet.autoFilter = {
        from: { row: tableStartRow, column: 1 },
        to: { row: tableStartRow, column: sheetCfg.columns.length },
      };
    }

    // 4. FOOTER NOTES
    if (sheetCfg.notes && sheetCfg.notes.length > 0) {
      currentRow += 2;
      const footerCell = sheet.getCell(`A${currentRow}`);
      footerCell.value = 'Notes / Remarks:\n• ' + sheetCfg.notes.join('\n• ');
      footerCell.font = { italic: true, color: { argb: 'FF64748B' }, size: 9.5 };
      footerCell.alignment = { vertical: 'top', horizontal: 'left', wrapText: true };
      sheet.mergeCells(`A${currentRow}:${lastColLetter}${currentRow + 3}`);
    }
  }

  public async generate(config: ExcelDocumentConfig): Promise<Blob> {
    const ExcelJS = (await import('exceljs')).default;
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'JSGSMILE Enterprise Procurement Portal';
    workbook.created = new Date();

    let logoId: number | null = null;
    if (config.includeLogo !== false) {
      const logoDataUrl = await fetchLogoBase64(config.logoUrl || '/logo.png');
      if (logoDataUrl) {
        logoId = workbook.addImage({
          base64: logoDataUrl,
          extension: 'png',
        });
      }
    }

    const sheetsToBuild: ExcelSheetConfig[] =
      config.sheets && config.sheets.length > 0
        ? config.sheets
        : [
            {
              name: 'Report',
              documentTitle: config.documentTitle,
              documentSubtitle: config.documentSubtitle,
              infoGrid: config.infoGrid,
              columns: config.columns,
              data: config.data,
              notes: config.notes,
            },
          ];

    sheetsToBuild.forEach((s, idx) => {
      this.buildSheet(workbook, s, {
        documentNumber: config.documentNumber,
        dateStr: config.dateStr,
        logoId: idx === 0 ? logoId : null,
      });
    });

    const buffer = await workbook.xlsx.writeBuffer();
    return new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
  }

  public download(blob: Blob, filename: string) {
    triggerBrowserDownload(blob, filename);
  }
}
