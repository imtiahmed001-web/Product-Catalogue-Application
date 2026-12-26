/**
 * Al_Barkat Trading LLC - Gemini Plus Workflow Bridge (No API Key Required)
 * Prepares compact, token-efficient catalog exports, ready-made prompts,
 * a reusable Gemini Gem setup guide, and a local catalog health report
 * designed to work directly with a consumer Google AI Plus (Gemini Plus) subscription.
 */
(function(window) {
  'use strict';

  const GEMINI_APP_URL = 'https://gemini.google.com/app';
  const INLINE_COPY_LIMIT = 60;

  const EXPORT_COLUMNS = [
    'brand',
    'category',
    'sku',
    'name',
    'supplier_barcode',
    'customer_barcode',
    'supplier_code',
    'alt_sku_1',
    'alt_sku_2',
    'alt_sku_3',
    'saudi_sku',
    'supplier_name',
    'has_image1',
    'has_image2'
  ];

  const TASK_TEMPLATES = [
    {
      id: 'audit',
      icon: '🔍',
      title: 'Audit Missing Data',
      desc: 'Find missing barcodes, Saudi SKUs, supplier codes, photos & duplicates',
      prompt: (meta) =>
        `I am attaching my Al_Barkat Trading LLC product catalog (${meta.count} products, scope: ${meta.scopeLabel}).\n` +
        `Please perform a thorough data quality audit:\n` +
        `1. Summarize how many products are missing Supplier Barcode, Customer Barcode, Saudi SKU, Supplier Code, Photos (has_image1/has_image2), or Supplier Name.\n` +
        `2. Flag any duplicate SKUs, duplicate barcodes, or suspiciously similar product names.\n` +
        `3. List the top priority items to fix first, grouped by brand and supplier.\n` +
        `4. If you spot obvious data entry issues (extra spaces, inconsistent capitalization, wrong category), show them in a table with Current Value vs Suggested Fix.`
    },
    {
      id: 'search',
      icon: '💬',
      title: 'Smart Search & Match',
      desc: 'Find matching SKUs, alt SKUs, Saudi SKUs or supplier items',
      prompt: (meta) =>
        `I am attaching my Al_Barkat Trading LLC product catalog (${meta.count} products, scope: ${meta.scopeLabel}).\n` +
        `Act as my catalog lookup assistant. Search across SKU, Alternative SKUs (alt_sku_1/2/3), Saudi SKU, Item Name, Brand, Category, Barcodes, Supplier Code, and Supplier Name.\n\n` +
        `My lookup request: [TYPE PRODUCT NAME, SKU, BARCODE, OR SUPPLIER QUESTION HERE]\n\n` +
        `Return matches in a clean table showing: Brand | SKU | Saudi SKU | Item Name | Supplier Barcode | Customer Barcode | Supplier Name.`
    },
    {
      id: 'copy',
      icon: '✍️',
      title: 'Write Titles & Listings',
      desc: 'Generate clean product titles, bullet highlights & marketplace copy',
      prompt: (meta) =>
        `I am attaching ${meta.count} products from the Al_Barkat Trading LLC catalog (${meta.scopeLabel}).\n` +
        `For each item (or the top 10 if the list is large), write:\n` +
        `1. A clean, customer-friendly e-commerce product title (concise, no duplicate words, keep size/material/model).\n` +
        `2. 3 short, accurate bullet-point highlights based only on the provided attributes (do not invent specs or prices).\n` +
        `3. A suggested category tag if the current category can be made clearer.\n` +
        `Keep the tone clear and professional for UAE & KSA retail/wholesale buyers.`
    },
    {
      id: 'suppliers',
      icon: '📊',
      title: 'Brand & Supplier Report',
      desc: 'Breakdown by brand, category & supplier with insights',
      prompt: (meta) =>
        `I am attaching my Al_Barkat Trading LLC product catalog (${meta.count} products, scope: ${meta.scopeLabel}).\n` +
        `Create an executive summary containing:\n` +
        `1. Product count and % share by Brand.\n` +
        `2. Product count by Category (highlight top 10 and tiny/one-off categories that could be merged).\n` +
        `3. Product count by Supplier Name (flag any supplier concentration risks or unattributed products).\n` +
        `4. KSA readiness summary (how many items per brand already have a Saudi SKU vs missing).\n` +
        `Present the numbers cleanly in markdown tables.`
    },
    {
      id: 'cleanup',
      icon: '🧹',
      title: 'Clean & Re-Import CSV',
      desc: 'Standardize names/categories and output import-ready CSV',
      prompt: (meta) =>
        `I am attaching my Al_Barkat Trading LLC product catalog (${meta.count} products, scope: ${meta.scopeLabel}).\n` +
        `Please standardize the data for re-import back into my catalog app:\n` +
        `- Trim extra spaces and fix inconsistent capitalization in Brand, Category, Item Name, and Supplier Name.\n` +
        `- Never alter SKU, Alternative SKUs, Saudi SKU, Supplier Barcode, Customer Barcode, or Supplier Code values.\n` +
        `- Flag anything uncertain in a short notes section BEFORE the CSV.\n` +
        `- Output a valid CSV code block using these exact column headers:\n` +
        `brand,category,sku,name,supplier_barcode,customer_barcode,supplier_code,alt_sku_1,alt_sku_2,alt_sku_3,saudi_sku,supplier_name`
    },
    {
      id: 'custom',
      icon: '✨',
      title: 'Custom Question',
      desc: 'Write your own question for Gemini Plus about this catalog',
      prompt: (meta) =>
        `I am attaching my Al_Barkat Trading LLC product catalog (${meta.count} products, scope: ${meta.scopeLabel}).\n` +
        `Columns include: brand, category, sku, name, supplier_barcode, customer_barcode, supplier_code, alt_sku_1, alt_sku_2, alt_sku_3, saudi_sku, supplier_name, has_image1, has_image2.\n\n` +
        `My question:\n` +
        `[TYPE YOUR QUESTION HERE]`
    }
  ];

  const GEM_NAME = 'Al_Barkat Catalog Assistant';
  const GEM_INSTRUCTIONS = `You are the dedicated Product & SKU Catalog Assistant for Al_Barkat Trading LLC.

You work with exported catalog files (CSV or JSON) containing these 14 product attributes:
- brand (Brand Name, e.g., Homecare, Redblossom, NeoOrbit)
- category (Product Category)
- sku (Primary SKU — unique identifier; NEVER modify unless explicitly asked)
- name (Item Name)
- supplier_barcode (Supplier Barcode / UPC / EAN / Code128)
- customer_barcode (Customer / Retail Barcode)
- supplier_code (Supplier / Vendor Code)
- alt_sku_1, alt_sku_2, alt_sku_3 (Alternative SKUs)
- saudi_sku (KSA / Saudi market identifier)
- supplier_name (Supplier / Vendor Name)
- has_image1, has_image2 (whether photos are attached in the app; Base64 image blobs are stripped to keep the file fast)
- image1_url, image2_url (included only if the product uses an external http/https image URL)

Rules you must always follow:
1. Ground every answer strictly in the attached catalog data. Never invent SKUs, barcodes, prices, stock quantities, or specifications.
2. When searching, check sku, alt_sku_1, alt_sku_2, alt_sku_3, saudi_sku, supplier_barcode, customer_barcode, supplier_code, name, brand, category, and supplier_name.
3. Preserve exact barcode and SKU strings (do not convert long numeric barcodes to scientific notation).
4. Treat empty strings or "-" as missing values during audits.
5. When generating data meant to be re-imported into the Product Catalog app, return a clean CSV code block with these exact headers:
   brand,category,sku,name,supplier_barcode,customer_barcode,supplier_code,alt_sku_1,alt_sku_2,alt_sku_3,saudi_sku,supplier_name
6. Prefer concise markdown tables for comparisons, audit findings, and supplier/brand summaries.`;

  const GeminiPlusBridge = {
    activeTab: 'launch',
    selectedScope: 'all',
    selectedTaskId: 'audit',
    includeUrls: true,
    eventsBound: false,

    init() {
      this.bindEvents();
    },

    bindEvents() {
      if (this.eventsBound) return;
      this.eventsBound = true;

      const modal = document.getElementById('geminiPlusModal');
      if (modal) {
        modal.addEventListener('click', (e) => {
          if (e.target === modal) modal.classList.remove('show');
        });
      }

      document.getElementById('chkGeminiIncludeUrls')?.addEventListener('change', (e) => {
        this.includeUrls = Boolean(e.target.checked);
        this.updateStatsAndPreview();
      });

      document.querySelectorAll('input[name="geminiScope"]').forEach((radio) => {
        radio.addEventListener('change', (e) => {
          this.selectedScope = e.target.value;
          this.updateStatsAndPreview(true);
        });
      });

      document.getElementById('btnGeminiOpenModal')?.addEventListener('click', () => this.openModal());
    },

    openModal(defaultTab) {
      const modal = document.getElementById('geminiPlusModal');
      if (!modal) return;

      this.bindEvents();
      this.renderTaskChips();
      this.populateGemTab();
      this.updateScopeCounts();
      this.updateStatsAndPreview(true);
      this.renderHealthReport();
      this.switchTab(defaultTab || this.activeTab || 'launch');

      modal.classList.add('show');
    },

    closeModal() {
      const modal = document.getElementById('geminiPlusModal');
      if (modal) modal.classList.remove('show');
    },

    switchTab(tabId) {
      this.activeTab = tabId;
      document.querySelectorAll('#geminiPlusModal .gemini-tab-btn').forEach((btn) => {
        btn.classList.toggle('active', btn.getAttribute('data-gemini-tab') === tabId);
      });
      document.querySelectorAll('#geminiPlusModal .gemini-tab-panel').forEach((panel) => {
        panel.classList.toggle('active', panel.getAttribute('data-gemini-panel') === tabId);
      });
      if (tabId === 'health') {
        this.renderHealthReport();
      }
    },

    getAllProducts() {
      if (typeof state !== 'undefined' && Array.isArray(state.products)) {
        return state.products;
      }
      return [];
    },

    getFilteredProducts() {
      if (typeof state !== 'undefined' && typeof state.getFilteredProducts === 'function') {
        return state.getFilteredProducts();
      }
      return this.getAllProducts();
    },

    getSelectedProducts() {
      const all = this.getAllProducts();
      if (typeof state !== 'undefined' && state.selectedIds instanceof Set && state.selectedIds.size > 0) {
        return all.filter((p) => state.selectedIds.has(p.id));
      }
      return [];
    },

    getScopedProducts() {
      if (this.selectedScope === 'filtered') return this.getFilteredProducts();
      if (this.selectedScope === 'selected') return this.getSelectedProducts();
      return this.getAllProducts();
    },

    getScopeLabel() {
      if (this.selectedScope === 'filtered') return 'Current Filtered View';
      if (this.selectedScope === 'selected') return 'Selected Items';
      return 'All Products';
    },

    cleanVal(val) {
      if (val === null || val === undefined) return '';
      const s = String(val).trim();
      if (!s || s === '-' || s === '—' || s.toLowerCase() === 'n/a') return '';
      return s;
    },

    isHttpUrl(val) {
      if (!val || typeof val !== 'string') return false;
      const s = val.trim();
      return s.startsWith('http://') || s.startsWith('https://');
    },

    hasImage(val) {
      if (!val || typeof val !== 'string') return false;
      const s = val.trim();
      if (!s || s === '-' || s === '—') return false;
      return true;
    },

    toCompactRecord(p) {
      const supBarcode = this.cleanVal(p.supplier_barcode) || this.cleanVal(p.barcode);
      const rec = {
        brand: this.cleanVal(p.brand),
        category: this.cleanVal(p.category),
        sku: this.cleanVal(p.sku),
        name: this.cleanVal(p.name),
        supplier_barcode: supBarcode,
        customer_barcode: this.cleanVal(p.customer_barcode),
        supplier_code: this.cleanVal(p.supplier_code),
        alt_sku_1: this.cleanVal(p.alt_sku_1),
        alt_sku_2: this.cleanVal(p.alt_sku_2),
        alt_sku_3: this.cleanVal(p.alt_sku_3),
        saudi_sku: this.cleanVal(p.saudi_sku),
        supplier_name: this.cleanVal(p.supplier_name),
        has_image1: this.hasImage(p.image1),
        has_image2: this.hasImage(p.image2)
      };

      if (this.includeUrls) {
        if (this.isHttpUrl(p.image1)) rec.image1_url = p.image1.trim();
        if (this.isHttpUrl(p.image2)) rec.image2_url = p.image2.trim();
      }
      return rec;
    },

    getActiveColumns(records) {
      const cols = EXPORT_COLUMNS.slice();
      if (this.includeUrls) {
        if (records.some((r) => r.image1_url)) cols.push('image1_url');
        if (records.some((r) => r.image2_url)) cols.push('image2_url');
      }
      return cols;
    },

    csvCell(val) {
      const s = val === null || val === undefined ? '' : String(val);
      if (/[",\r\n]/.test(s)) {
        return '"' + s.replace(/"/g, '""') + '"';
      }
      return s;
    },

    buildCsv(records) {
      const cols = this.getActiveColumns(records);
      const lines = [cols.map((c) => this.csvCell(c)).join(',')];
      for (const rec of records) {
        lines.push(cols.map((c) => this.csvCell(rec[c])).join(','));
      }
      return lines.join('\r\n');
    },

    buildJsonPack(records, scopeLabel) {
      const uniqueCount = (field) => {
        const set = new Set();
        records.forEach((r) => {
          if (r[field]) set.add(r[field]);
        });
        return Array.from(set).sort();
      };

      return JSON.stringify(
        {
          meta: {
            app: 'Al_Barkat Trading LLC - Product & SKU Catalog',
            exportedFor: 'Google AI Plus (Gemini Plus)',
            exportedAt: new Date().toISOString(),
            scope: scopeLabel,
            totalProducts: records.length,
            imagesNote: this.includeUrls
              ? 'Base64 images stripped to keep upload small; external URLs and has_image flags preserved.'
              : 'All image data stripped; has_image1/has_image2 flags preserved.',
            brands: uniqueCount('brand'),
            categories: uniqueCount('category'),
            suppliers: uniqueCount('supplier_name')
          },
          products: records
        },
        null,
        2
      );
    },

    formatBytes(bytes) {
      if (bytes < 1024) return bytes + ' B';
      if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
      return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
    },

    updateScopeCounts() {
      const allCount = this.getAllProducts().length;
      const filteredCount = this.getFilteredProducts().length;
      const selectedCount = this.getSelectedProducts().length;

      const setText = (id, text) => {
        const el = document.getElementById(id);
        if (el) el.textContent = text;
      };

      setText('geminiScopeAllCount', `${allCount} items`);
      setText('geminiScopeFilteredCount', `${filteredCount} items`);
      setText('geminiScopeSelectedCount', `${selectedCount} items`);

      const selRadio = document.getElementById('geminiScopeSelected');
      if (selRadio) {
        selRadio.disabled = selectedCount === 0;
        if (selectedCount === 0 && this.selectedScope === 'selected') {
          this.selectedScope = 'all';
          const allRadio = document.getElementById('geminiScopeAll');
          if (allRadio) allRadio.checked = true;
        }
      }

      document.querySelectorAll('#geminiPlusModal .gemini-scope-card').forEach((card) => {
        const radio = card.querySelector('input[name="geminiScope"]');
        if (!radio) return;
        card.classList.toggle('active', radio.checked);
        card.classList.toggle('disabled', radio.disabled);
      });
    },

    renderTaskChips() {
      const container = document.getElementById('geminiTaskGrid');
      if (!container) return;

      container.innerHTML = TASK_TEMPLATES.map((t) => `
        <button type="button" class="gemini-task-chip ${t.id === this.selectedTaskId ? 'active' : ''}" data-task-id="${t.id}">
          <span class="gemini-task-icon">${t.icon}</span>
          <span class="gemini-task-text">
            <span class="gemini-task-title">${this.escapeHtml(t.title)}</span>
            <span class="gemini-task-desc">${this.escapeHtml(t.desc)}</span>
          </span>
        </button>
      `).join('');

      container.querySelectorAll('.gemini-task-chip').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.selectedTaskId = btn.getAttribute('data-task-id');
          container.querySelectorAll('.gemini-task-chip').forEach((b) => {
            b.classList.toggle('active', b === btn);
          });
          this.updateStatsAndPreview(true);
        });
      });
    },

    updateStatsAndPreview(refreshPrompt = false) {
      this.updateScopeCounts();
      const items = this.getScopedProducts();
      const records = items.map((p) => this.toCompactRecord(p));
      const csvStr = this.buildCsv(records);
      const byteSize = new Blob([csvStr]).size;

      const sizeEl = document.getElementById('geminiPackSize');
      if (sizeEl) {
        sizeEl.textContent = `${records.length} products · ~${this.formatBytes(byteSize)} CSV (Base64 images stripped)`;
      }

      const inlineBtn = document.getElementById('btnGeminiCopyInline');
      if (inlineBtn) {
        inlineBtn.textContent =
          records.length > INLINE_COPY_LIMIT
            ? `📋 Copy Prompt + First ${INLINE_COPY_LIMIT} Rows`
            : `📋 Copy Prompt + Data (${records.length} rows)`;
      }

      if (refreshPrompt) {
        const task = TASK_TEMPLATES.find((t) => t.id === this.selectedTaskId) || TASK_TEMPLATES[0];
        const ta = document.getElementById('geminiPromptTextarea');
        if (ta) {
          ta.value = task.prompt({
            count: records.length,
            scopeLabel: this.getScopeLabel()
          });
        }
      }
    },

    populateGemTab() {
      const nameEl = document.getElementById('geminiGemNameText');
      if (nameEl) nameEl.textContent = GEM_NAME;
      const instrEl = document.getElementById('geminiGemInstructions');
      if (instrEl) instrEl.value = GEM_INSTRUCTIONS;
    },

    computeHealthStats(products) {
      const total = products.length;
      const brands = new Map();
      const categories = new Map();
      const suppliers = new Map();
      const skuCounts = new Map();
      const supBcCounts = new Map();

      let missingSupBarcode = 0;
      let missingCustBarcode = 0;
      let missingSaudiSku = 0;
      let missingSupCode = 0;
      let missingPhotos = 0;
      let missingSupplier = 0;

      products.forEach((p) => {
        const r = this.toCompactRecord(p);
        const brandKey = r.brand || '(No Brand)';
        const catKey = r.category || '(No Category)';
        const supKey = r.supplier_name || '(No Supplier)';

        brands.set(brandKey, (brands.get(brandKey) || 0) + 1);
        categories.set(catKey, (categories.get(catKey) || 0) + 1);
        if (r.supplier_name) suppliers.set(supKey, (suppliers.get(supKey) || 0) + 1);

        if (!r.supplier_barcode) missingSupBarcode++;
        if (!r.customer_barcode) missingCustBarcode++;
        if (!r.saudi_sku) missingSaudiSku++;
        if (!r.supplier_code) missingSupCode++;
        if (!r.has_image1 && !r.has_image2) missingPhotos++;
        if (!r.supplier_name) missingSupplier++;

        if (r.sku) {
          const k = r.sku.toLowerCase();
          skuCounts.set(k, (skuCounts.get(k) || 0) + 1);
        }
        if (r.supplier_barcode) {
          const k = r.supplier_barcode.toLowerCase();
          supBcCounts.set(k, (supBcCounts.get(k) || 0) + 1);
        }
      });

      const dupSkus = Array.from(skuCounts.values()).filter((c) => c > 1).length;
      const dupBarcodes = Array.from(supBcCounts.values()).filter((c) => c > 1).length;
      const topEntries = (map, n = 5) =>
        Array.from(map.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, n);

      return {
        total,
        brandCount: Array.from(brands.keys()).filter((k) => k !== '(No Brand)').length,
        categoryCount: Array.from(categories.keys()).filter((k) => k !== '(No Category)').length,
        supplierCount: suppliers.size,
        missingSupBarcode,
        missingCustBarcode,
        missingSaudiSku,
        missingSupCode,
        missingPhotos,
        missingSupplier,
        dupSkus,
        dupBarcodes,
        topBrands: topEntries(brands, 5),
        topSuppliers: topEntries(suppliers, 5)
      };
    },

    pct(num, total) {
      if (!total) return '0%';
      return Math.round((num / total) * 100) + '%';
    },

    renderHealthReport() {
      const container = document.getElementById('geminiHealthContent');
      if (!container) return;

      const s = this.computeHealthStats(this.getAllProducts());
      const metricCard = (label, value, sub, tone) => `
        <div class="gemini-health-card ${tone}">
          <div class="gemini-health-value">${value}</div>
          <div class="gemini-health-label">${this.escapeHtml(label)}</div>
          <div class="gemini-health-sub">${this.escapeHtml(sub)}</div>
        </div>
      `;

      const listRows = (entries) =>
        entries.length
          ? entries
              .map(
                ([name, count]) => `
                <div class="gemini-bar-row">
                  <span class="gemini-bar-name" title="${this.escapeHtml(name)}">${this.escapeHtml(name)}</span>
                  <span class="gemini-bar-count">${count} (${this.pct(count, s.total)})</span>
                </div>`
              )
              .join('')
          : '<div class="gemini-muted-note">No records found yet.</div>';

      container.innerHTML = `
        <div class="gemini-health-grid">
          ${metricCard('Missing Supplier Barcode', s.missingSupBarcode, `${this.pct(s.missingSupBarcode, s.total)} of ${s.total}`, s.missingSupBarcode ? 'warn' : 'ok')}
          ${metricCard('Missing Customer Barcode', s.missingCustBarcode, `${this.pct(s.missingCustBarcode, s.total)} of ${s.total}`, s.missingCustBarcode ? 'info' : 'ok')}
          ${metricCard('Missing Saudi SKU', s.missingSaudiSku, `${this.pct(s.missingSaudiSku, s.total)} of ${s.total}`, s.missingSaudiSku ? 'warn' : 'ok')}
          ${metricCard('Missing Supplier Code', s.missingSupCode, `${this.pct(s.missingSupCode, s.total)} of ${s.total}`, s.missingSupCode ? 'info' : 'ok')}
          ${metricCard('Missing Photos', s.missingPhotos, `${this.pct(s.missingPhotos, s.total)} without Image 1/2`, s.missingPhotos ? 'warn' : 'ok')}
          ${metricCard('Missing Supplier Name', s.missingSupplier, `${this.pct(s.missingSupplier, s.total)} unattributed`, s.missingSupplier ? 'danger' : 'ok')}
          ${metricCard('Duplicate SKUs', s.dupSkus, 'Exact matches (case-insensitive)', s.dupSkus ? 'danger' : 'ok')}
          ${metricCard('Duplicate Barcodes', s.dupBarcodes, 'Shared supplier barcodes', s.dupBarcodes ? 'warn' : 'ok')}
        </div>

        <div class="gemini-split-grid">
          <div class="gemini-panel-box">
            <h4>🏷️ Top Brands (${s.brandCount} total)</h4>
            ${listRows(s.topBrands)}
          </div>
          <div class="gemini-panel-box">
            <h4>🏭 Top Suppliers (${s.supplierCount} total)</h4>
            ${listRows(s.topSuppliers)}
          </div>
        </div>
      `;
    },

    buildHealthReportText() {
      const s = this.computeHealthStats(this.getAllProducts());
      const lines = [
        `Al_Barkat Trading LLC — Catalog Health Report (${new Date().toISOString().slice(0, 10)})`,
        `Total Products: ${s.total} | Brands: ${s.brandCount} | Categories: ${s.categoryCount} | Suppliers: ${s.supplierCount}`,
        ``,
        `Completeness Gaps:`,
        `- Missing Supplier Barcode: ${s.missingSupBarcode} (${this.pct(s.missingSupBarcode, s.total)})`,
        `- Missing Customer Barcode: ${s.missingCustBarcode} (${this.pct(s.missingCustBarcode, s.total)})`,
        `- Missing Saudi SKU: ${s.missingSaudiSku} (${this.pct(s.missingSaudiSku, s.total)})`,
        `- Missing Supplier Code: ${s.missingSupCode} (${this.pct(s.missingSupCode, s.total)})`,
        `- Missing Photos (Image 1 & 2): ${s.missingPhotos} (${this.pct(s.missingPhotos, s.total)})`,
        `- Missing Supplier Name: ${s.missingSupplier} (${this.pct(s.missingSupplier, s.total)})`,
        `- Duplicate SKUs: ${s.dupSkus}`,
        `- Duplicate Supplier Barcodes: ${s.dupBarcodes}`,
        ``,
        `Top Brands: ` + (s.topBrands.map(([k, v]) => `${k} (${v})`).join(', ') || 'None'),
        `Top Suppliers: ` + (s.topSuppliers.map(([k, v]) => `${k} (${v})`).join(', ') || 'None'),
        ``,
        `Based on this health report, please give me a practical step-by-step cleanup plan prioritized by business impact.`
      ];
      return lines.join('\n');
    },

    downloadBlob(content, filename, mimeType) {
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },

    getDateSlug() {
      return new Date().toISOString().slice(0, 10);
    },

    downloadCompactCsv() {
      const items = this.getScopedProducts();
      if (!items.length) {
        this.toast('No products found in this scope to export.', 'warning');
        return;
      }
      const records = items.map((p) => this.toCompactRecord(p));
      const csv = '\uFEFF' + this.buildCsv(records);
      const filename = `albarkat-gemini-${this.selectedScope}-${this.getDateSlug()}.csv`;
      this.downloadBlob(csv, filename, 'text/csv;charset=utf-8;');
      this.toast(`Downloaded ${filename} (${records.length} products, ready for Gemini Plus)!`, 'success');
    },

    downloadCompactJson(forceAll = false) {
      const prevScope = this.selectedScope;
      const items = forceAll ? this.getAllProducts() : this.getScopedProducts();
      const scopeLabel = forceAll ? 'All Products (Gem Knowledge Pack)' : this.getScopeLabel();
      if (!items.length) {
        this.toast('No products found in this scope to export.', 'warning');
        return;
      }
      const records = items.map((p) => this.toCompactRecord(p));
      const json = this.buildJsonPack(records, scopeLabel);
      const slug = forceAll ? 'gem-knowledge' : prevScope;
      const filename = `albarkat-gemini-${slug}-${this.getDateSlug()}.json`;
      this.downloadBlob(json, filename, 'application/json;charset=utf-8;');
      this.toast(`Downloaded ${filename} (${records.length} products, compact JSON)!`, 'success');
    },

    getPromptText() {
      const ta = document.getElementById('geminiPromptTextarea');
      return ta ? ta.value.trim() : '';
    },

    copyText(text, msg) {
      if (window.AppUI && typeof window.AppUI.copyText === 'function') {
        window.AppUI.copyText(text, msg);
        return;
      }
      navigator.clipboard?.writeText(text).then(() => this.toast(msg, 'info'));
    },

    copyPromptAndOpenGemini() {
      const prompt = this.getPromptText();
      if (!prompt) {
        this.toast('Prompt is empty. Pick a template or type your question.', 'warning');
        return;
      }
      this.copyText(prompt, 'Prompt copied! Paste it in Gemini Plus and attach your downloaded CSV/JSON file.');
      window.open(GEMINI_APP_URL, '_blank', 'noopener,noreferrer');
    },

    copyPromptWithInlineData() {
      const items = this.getScopedProducts();
      if (!items.length) {
        this.toast('No products found in this scope.', 'warning');
        return;
      }
      const prompt = this.getPromptText();
      const slice = items.slice(0, INLINE_COPY_LIMIT).map((p) => this.toCompactRecord(p));
      const csv = this.buildCsv(slice);
      const truncatedNote =
        items.length > INLINE_COPY_LIMIT
          ? `\n(Showing first ${INLINE_COPY_LIMIT} of ${items.length} products inline. For all ${items.length}, attach the downloaded CSV/JSON file.)\n`
          : '';
      const combined = `${prompt}${truncatedNote}\n\n\`\`\`csv\n${csv}\n\`\`\``;
      this.copyText(
        combined,
        items.length > INLINE_COPY_LIMIT
          ? `Copied prompt + first ${INLINE_COPY_LIMIT} rows! Paste directly into Gemini Plus.`
          : `Copied prompt + all ${slice.length} rows! Paste directly into Gemini Plus.`
      );
    },

    copyGemName() {
      this.copyText(GEM_NAME, 'Gem name copied!');
    },

    copyGemInstructions() {
      this.copyText(GEM_INSTRUCTIONS, 'Gem instructions copied! Paste into your new Gem in Gemini Plus.');
    },

    copyHealthReport() {
      this.copyText(this.buildHealthReportText(), 'Catalog health report copied! Paste it into Gemini Plus.');
    },

    openGeminiApp() {
      window.open(GEMINI_APP_URL, '_blank', 'noopener,noreferrer');
    },

    toast(message, type = 'info') {
      if (window.AppUI && typeof window.AppUI.showToast === 'function') {
        window.AppUI.showToast(message, type);
      } else {
        console.log(`[GeminiPlus:${type}]`, message);
      }
    },

    escapeHtml(str) {
      if (str === null || str === undefined) return '';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
    }
  };

  window.GeminiPlusBridge = GeminiPlusBridge;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => GeminiPlusBridge.init());
  } else {
    GeminiPlusBridge.init();
  }
})(window);
