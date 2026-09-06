# -*- coding: utf-8 -*-
import io

p = 'professionalService.js'
s = io.open(p, encoding='utf-8').read()

# 1) mapProduct 新字段
old = '''    id: row.id,
    userId: row.user_id,
    name: row.name,
    keywords: row.keywords,'''
new = '''    id: row.id,
    userId: row.user_id,
    name: row.name,
    productCode: row.product_code || "",
    price: row.price,
    supplyPrice: row.supply_price,
    moq: row.moq || "",
    deliveryDays: row.delivery_days,
    certifications: row.certifications || "",
    imageUrl: row.image_url || "",
    remarks: row.remarks || "",
    keywords: row.keywords,'''
assert old in s, 'mapProduct anchor missing'
s = s.replace(old, new)

# 2) fillProduct 补新字段
old = '''function fillProduct(input = {}) {
  return {
    name: input.name || "Industrial Export Product",'''
new = '''function fillProduct(input = {}) {
  return {
    productCode: String(input.productCode || input.product_code || "").trim(),
    price: input.price in ("", None) or input.price is None if False else (None if input.price in ("", None) else input.price),
    supplyPrice: None if input.supplyPrice in ("", None) else input.supplyPrice,
    moq: String(input.moq or "").strip(),
    deliveryDays: int(input.deliveryDays) if input.deliveryDays else None,
    certifications: String(input.certifications or "").strip(),
    imageUrl: String(input.imageUrl or "").strip(),
    remarks: String(input.remarks or "").strip(),
    name: input.name or "Industrial Export Product",'''
# 上面 price 行太绕，直接用简单表达式
new = new.replace('''    price: input.price in ("", None) or input.price is None if False else (None if input.price in ("", None) else input.price),
    supplyPrice: None if input.supplyPrice in ("", None) else input.supplyPrice,''', '''    price: (None if input.price in ("", None) else input.price),
    supplyPrice: (None if input.supplyPrice in ("", None) else input.supplyPrice),''')
assert old in s, 'fillProduct anchor missing'
s = s.replace(old, new)

# 3) createProduct 配额+编码
old = '''  createProduct(auth, input) {
    const createdAt = now();
    return mapProduct(professionalRepository.createProduct({ id: input.id || id("prd"), userId: auth.id, ...fillProduct(input), createdAt, updatedAt: createdAt }));
  },'''
new = '''  createProduct(auth, input) {
    const user = userRepository.findById(auth.id);
    const quotas = planQuotas(user);
    if (quotas.productLimit !== null) {
      const count = professionalRepository.counts(auth.id).products;
      if (count >= quotas.productLimit) {
        throw quotaError("product_library", "当前套餐产品库上限 " + quotas.productLimit + " 个，已满。升级套餐可获得更大产品库。");
      }
    }
    const createdAt = now();
    const filled = fillProduct(input);
    let productCode = String(filled.productCode || "").trim();
    const existingCodes = professionalRepository.allProductCodes();
    if (productCode && existingCodes.includes(productCode)) {
      throw Object.assign(new Error("产品编码 " + productCode + " 已存在"), { status: 409 });
    }
    if (!productCode) {
      productCode = "PRD-" + randomBytesCode();
      while (existingCodes.includes(productCode)) productCode = "PRD-" + randomBytesCode();
    }
    return mapProduct(professionalRepository.createProduct({ id: input.id || id("prd"), userId: auth.id, ...filled, productCode, createdAt, updatedAt: createdAt }));
  },

  async productTemplate() {
    const ExcelJS = (await import("exceljs")).default;
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("产品库");
    const headers = ["产品名称", "产品编码（选填，自动生成）", "类目", "规格参数", "核心卖点", "特点与工艺", "供货价", "建议零售价", "起订量MOQ", "交期天数", "认证标准", "图片链接", "备注"];
    sheet.addRow(headers);
    sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F8A78" } };
    sheet.addRow(["Foot massager ZD-100", "PRD-A1B2C3", "按摩健康", "气泵+8个气囊+3档力度；PU革面", "折叠便携；静音气泵", "环保PU+静音气泵", 12, 29, "100 pcs", 30, "CE,RoHS", "https://example.com/zd100.jpg", "主打欧美市场"]);
    const guide = workbook.addWorksheet("填写说明");
    guide.columns = [{ width: 22 }, { width: 10 }, { width: 80 }];
    guide.addRow(["字段", "是否必填", "说明"]);
    guide.getRow(1).font = { bold: true };
    [
      ["产品名称", "必填", "与类目一起构成知识库检索主体"],
      ["产品编码", "选填", "留空自动生成 PRD-XXXXXX；重复会提示"],
      ["规格参数", "建议填写", "知识库检索与 AI 回复的主要依据"],
      ["核心卖点", "建议填写", "AI 沟通回复中优先引用"],
      ["供货价/建议零售价", "选填", "数字；供货价仅自己可见"],
      ["MOQ/交期", "选填", "如 100 pcs / 30"],
      ["认证标准", "选填", "CE,RoHS 逗号分隔"]
    ].forEach(function (row) { guide.addRow(row); });
    const buffer = await workbook.xlsx.writeBuffer();
    return { fileName: "产品库导入模板.xlsx", buffer };
  },

  importProducts(auth, input) {
    const input0 = input || {};
    const user = userRepository.findById(auth.id);
    const quotas = planQuotas(user);
    const buffer = input0.fileBase64 ? Buffer.from(String(input0.fileBase64).replace(/^data:.*?;base64,/, ""), "base64") : null;
    if (!buffer) throw Object.assign(new Error("请上传产品模板文件"), { status: 400 });
    const wb = XLSX.read(buffer, { type: "buffer" });
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "", raw: false });
    if (!rows.length) throw Object.assign(new Error("文件为空"), { status: 400 });
    const headers = rows[0].map(function (h) { return String(h || "").trim(); });
    const idx = function (names) { return headers.findIndex(function (h) { return names.includes(h.replace(/\\s/g, "")); }); };
    const col = {
      name: idx(["产品名称", "名称", "品名"]),
      code: idx(["产品编码（选填，自动生成）", "产品编码", "编码", "SKU"]),
      category: idx(["类目", "分类"]),
      spec: idx(["规格参数", "规格"]),
      selling: idx(["核心卖点", "卖点"]),
      featuresCol: idx(["特点与工艺", "特点"]),
      supply: idx(["供货价", "供货价格"]),
      retail: idx(["建议零售价", "零售价"]),
      moq: idx(["起订量MOQ", "MOQ", "起订量"]),
      delivery: idx(["交期天数", "交期"]),
      cert: idx(["认证标准", "认证"]),
      image: idx(["图片链接", "图片"]),
      remarks: idx(["备注"])
    };
    if (col.name < 0) throw Object.assign(new Error("未找到「产品名称」列：推荐下载标准模板填写后导入"), { status: 400 });
    const limit = quotas.productLimit;
    let count = professionalRepository.counts(auth.id).products;
    const created = [];
    const rowErrors = [];
    const dataRows = rows.slice(1).filter(function (row) { return row.some(function (v) { return String(v || "").trim(); }); });
    if (limit !== null && count + dataRows.length > limit) {
      throw quotaError("product_library", "本次导入 " + dataRows.length + " 条后超出产品库上限 " + limit + "（现有 " + count + " 条）。");
    }
    const existingCodes = professionalRepository.allProductCodes();
    dataRows.forEach(function (row, i) {
      const rowNumber = i + 2;
      const name = String(row[col.name] || "").trim();
      if (!name) {
        if (rowErrors.length < 20) rowErrors.push({ row: rowNumber, level: "skipped", message: "产品名称为空，已跳过" });
        return;
      }
      let code = col.code >= 0 ? String(row[col.code] || "").trim() : "";
      if (code && existingCodes.includes(code)) {
        if (rowErrors.length < 20) rowErrors.push({ row: rowNumber, level: "skipped", message: "产品编码 " + code + " 重复，已跳过" });
        return;
      }
      if (!code) {
        code = "PRD-" + randomBytesCode();
        while (existingCodes.includes(code)) code = "PRD-" + randomBytesCode();
      }
      existingCodes.push(code);
      const createdAt = now();
      const product = professionalRepository.createProduct({
        id: id("prd"), userId: auth.id,
        name: name, productCode: code,
        keywords: name,
        category: col.category >= 0 ? String(row[col.category] || "").trim() : "通用",
        applications: col.spec >= 0 ? String(row[col.spec] || "").trim() : "",
        advantages: col.selling >= 0 ? String(row[col.selling] || "").trim() : "",
        price: col.retail >= 0 ? Number(row[col.retail]) || null : null,
        supplyPrice: col.supply >= 0 ? Number(row[col.supply]) || null : null,
        moq: col.moq >= 0 ? String(row[col.moq] || "").trim() : "",
        deliveryDays: col.delivery >= 0 ? Number(row[col.delivery]) || null : null,
        certifications: col.cert >= 0 ? String(row[col.cert] || "").trim() : "",
        imageUrl: col.image >= 0 ? String(row[col.image] || "").trim() : "",
        remarks: col.remarks >= 0 ? String(row[col.remarks] || "").trim() : "",
        status: "active",
        createdAt: createdAt, updatedAt: createdAt
      });
      created.push(mapProduct(product));
      count += 1;
    });
    return { import: { fileName: input0.fileName || "products.xlsx", rowCount: created.length }, products: created, rowErrors: rowErrors, skippedRows: rowErrors.filter(function (e) { return e.level === "skipped"; }).length };
  },

  knowledgeStats(auth) {
    const products = professionalRepository.listProducts(auth.id);
    return { products: products.length, chunks: products.length, sources: ["产品名称", "类目", "规格参数", "核心卖点", "特点与工艺", "认证"] };
  },

  searchKnowledge(auth, query) {
    const q = String(query || "").trim().toLowerCase();
    const products = professionalRepository.listProducts(auth.id);
    const terms = q.split(/[\\s,，。;；]+/).filter(Boolean);
    const scored = products.map(function (product) {
      const haystack = (product.name + " " + product.category + " " + product.keywords + " " + product.applications + " " + product.advantages + " " + product.certifications + " " + (product.remarks || "")).toLowerCase();
      let score = 0;
      for (const term of terms) if (haystack.includes(term)) score += term.length;
      const chunk = "【" + product.name + "】类目 " + product.category + "。规格参数：" + (product.applications || "待补充") + "。核心卖点：" + (product.advantages || "待补充") + "。认证：" + (product.certifications || "无") + "。MOQ：" + (product.moq || "待定") + "。交期：" + (product.deliveryDays ? product.deliveryDays + " 天" : "待定") + "。";
      return { product: mapProduct(product), chunk: chunk, score: score };
    }).filter(function (item) { return !terms.length || item.score > 0; })
      .sort(function (a, b) { return b.score - a.score; })
      .slice(0, 5);
    return { query: q, results: scored };
  },

  async assistantReply(auth, input) {
    const input0 = input || {};
    const customerMessage = String(input0.customerMessage || "").trim();
    if (!customerMessage) throw Object.assign(new Error("请粘贴客户原话"), { status: 400 });
    const goal = String(input0.goal || "推进询盘");
    const language = String(input0.language || "英文");
    const tone = String(input0.tone || "专业友好");
    const knowledge = this.searchKnowledge(auth, customerMessage);
    const context = knowledge.results.map(function (item) { return item.chunk; }).join("\\n") || "（产品库暂无匹配产品：请基于通用外贸策略回复，并提示补充产品资料）";

    const systemPrompt = "你是外贸智能沟通助手。工作方式：先判断客户所处阶段（新询盘/有效需求/比价/样品/谈判/沉默/可疑），再指出信息缺口与风险，给出推进策略与下一步动作，最后生成一版可人工修改的回复。价格、交期、认证、付款与发送由用户最终确认，不得编造认证、产能、客户案例。回复正文只用指定语言，其余分析用中文。";
    const userPrompt = "【产品知识库上下文】\\n" + context + "\\n\\n【客户原话】\\n" + customerMessage + "\\n\\n【本次目标】" + goal + "\\n【回复语言】" + language + "\\n【语气】" + tone + "\\n\\n输出结构（Markdown）：\\n## 客户判断\\n## 信息缺口\\n## 推进策略\\n## 回复草稿（" + language + "）\\n## 风险提醒\\n## 下一步";

    const ai = await aiClient.chat(auth.id, systemPrompt, userPrompt);
    if (ai.ok) {
      return { ok: true, text: ai.text, degraded: false, mode: "configured_ai", knowledgeHits: knowledge.results.length };
    }
    return heuristicReply(customerMessage, goal, language, knowledge.results);
  },'''
assert old in s, 'createProduct anchor missing'
s = s.replace(old, new)

io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('professionalService products/knowledge/assistant patched')
