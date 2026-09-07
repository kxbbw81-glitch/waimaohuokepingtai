import ExcelJS from "exceljs";

function styleSheet(sheet) {
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: sheet.columnCount }
  };
  const header = sheet.getRow(1);
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F8A78" } };
  header.alignment = { vertical: "middle", horizontal: "center" };
  header.height = 22;
  sheet.columns.forEach((column) => {
    column.width = Math.max(column.width || 12, 14);
  });
}

function addLedgerSheet(workbook, customers) {
  const sheet = workbook.addWorksheet("客户台账");
  sheet.columns = [
    { header: "公司名称", key: "company", width: 28 },
    { header: "国家", key: "country", width: 16 },
    { header: "官网", key: "website", width: 34 },
    { header: "公开商务邮箱", key: "contactEmail", width: 28 },
    { header: "等级", key: "grade", width: 10 },
    { header: "阶段", key: "stage", width: 14 },
    { header: "匹配度", key: "fitScore", width: 12 },
    { header: "下次行动", key: "nextAction", width: 36 },
    { header: "跟进状态公式", key: "followupFormula", width: 18 },
    { header: "数据状态", key: "provenance", width: 24 }
  ];
  (customers.length ? customers : [{}]).forEach((customer, index) => {
    const rowNumber = index + 2;
    sheet.addRow({
      company: customer.company,
      country: customer.country,
      website: customer.website,
      contactEmail: customer.contactEmail,
      grade: customer.grade,
      stage: customer.stage,
      fitScore: customer.fitScore,
      nextAction: customer.nextAction,
      provenance: customer.company ? (customer.isDemo ? "历史演示样例，未核验" : "客户台账，联系前需复核") : "",
      followupFormula: { formula: `IF(A${rowNumber}="","",IF(F${rowNumber}="已成交","已成交",IF(H${rowNumber}="","待安排","需跟进")))` }
    });
  });
  styleSheet(sheet);
}

function addFollowupSheet(workbook, followups) {
  const sheet = workbook.addWorksheet("跟进计划");
  sheet.columns = [
    { header: "客户公司", key: "company", width: 28 },
    { header: "客户阶段", key: "stage", width: 14 },
    { header: "到期日期", key: "dueDate", width: 14 },
    { header: "动作", key: "action", width: 44 },
    { header: "状态", key: "status", width: 12 },
    { header: "备注", key: "note", width: 28 },
    { header: "是否逾期公式", key: "overdueFormula", width: 18 }
  ];
  (followups.length ? followups : [{}]).forEach((item, index) => {
    const rowNumber = index + 2;
    sheet.addRow({
      company: item.company,
      stage: item.stage,
      dueDate: item.dueDate,
      action: item.action,
      status: item.status,
      note: item.note,
      overdueFormula: { formula: `IF(A${rowNumber}="","",IF(E${rowNumber}="done","已完成",IF(C${rowNumber}="","待安排",IFERROR(IF(DATEVALUE(C${rowNumber})<TODAY(),"逾期","未逾期"),"日期待核对"))))` }
    });
  });
  styleSheet(sheet);
}

function addDraftSheet(workbook, drafts) {
  const sheet = workbook.addWorksheet("开发信记录");
  sheet.columns = [
    { header: "客户公司", key: "company", width: 28 },
    { header: "公开商务邮箱", key: "contactEmail", width: 28 },
    { header: "类型", key: "type", width: 14 },
    { header: "主题", key: "subject", width: 36 },
    { header: "状态", key: "status", width: 14 },
    { header: "质量检查", key: "qualityCheck", width: 44 },
    { header: "是否可发送公式", key: "sendableFormula", width: 18 }
  ];
  (drafts.length ? drafts : [{}]).forEach((draft, index) => {
    const rowNumber = index + 2;
    sheet.addRow({
      company: draft.company,
      contactEmail: draft.contactEmail,
      type: draft.type,
      subject: draft.subject,
      status: draft.status,
      qualityCheck: Array.isArray(draft.qualityCheck) ? draft.qualityCheck.join("；") : "",
      sendableFormula: { formula: `IF(A${rowNumber}="","",IF(AND(B${rowNumber}<>"",E${rowNumber}="draft"),"需到平台核验并确认","不可发送"))` }
    });
  });
  styleSheet(sheet);
}

export async function buildProfessionalWorkbook({ customers, followups, drafts }) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "AI 外贸客户开发平台";
  workbook.created = new Date();
  workbook.modified = new Date();
  addLedgerSheet(workbook, customers);
  addFollowupSheet(workbook, followups);
  addDraftSheet(workbook, drafts);
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
