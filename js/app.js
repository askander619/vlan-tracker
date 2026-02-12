/**
 * app.js - منطق التطبيق الرئيسي
 * ============================
 */

// المتغيرات العامة
let networks = {
  "network_1": {
    id: "network_1",
    name: "R1",
    vlanData: {},
    dailyReports: {},
    dates: [],
    created: new Date().toISOString(),
    lastModified: new Date().toISOString()
  },
  "network_2": {
    id: "network_2",
    name: "R2",
    vlanData: {},
    dailyReports: {},
    dates: [],
    created: new Date().toISOString(),
    lastModified: new Date().toISOString()
  }
};

let currentNetworkId = "network_1";
let alertHistory = {};
let sequentialSaver = null;

/**
 * تهيئة التطبيق
 */
function init() {
  loadFromStorage();
  initUI();
  
  // تهيئة الحفظ التلقائي المتسلسل
  sequentialSaver = new SequentialPortSaver();
  sequentialSaver.startAutoCheck();
  sequentialSaver.updateLastAutoSaveInfo();

  // إظهار إشعار الترحيب
  setTimeout(() => {
    const lastSaveDate = localStorage.getItem('lastAutoSaveDate');
    const today = getTodayDate();

    if (lastSaveDate !== today) {
      showNotification('🤖 النظام التلقائي مفعل', 'سيتم جلب وحفظ البيانات تلقائياً في الجداول بعد 3 ثواني', 'اضغط "جلب تلقائي الآن" للبدء فوراً');
    } else {
      const lastTime = localStorage.getItem('lastAutoSaveTime');
      const timeStr = lastTime ? new Date(lastTime).toLocaleTimeString('ar-SA') : 'سابقاً';
      showNotification('✅ تم الحفظ اليوم', `آخر حفظ تلقائي: ${timeStr}`, 'يمكنك الضغط على "جلب تلقائي الآن" للتحديث');
    }
  }, 1500);

  console.log('🚀 التطبيق جاهز للعمل');
}

/**
 * تحليل التقرير
 * @param {string} text 
 * @returns {Object}
 */
function parseReport(text) {
  const lines = text.split('\n');
  const vlans = [];
  let parsedCount = 0;

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i].trim();
    if (!line || line.length < 5) continue;

    const match = line.match(/([\u{1F7E0}-\u{1F7EB}❌])[\s\-:]*V(\d+)[\s\-:]*(\d+)[\s\-]*MB[\s\-]*([\s\S]+)/u);
    if (match) {
      let levelSymbol = match[1];
      const vlanNumber = parseInt(match[2]);
      const mb = parseInt(match[3]);
      let fullName = match[4].trim();

      levelSymbol = levelSymbol
        .replace(/\u{1F7E3}/gu, '🟣')
        .replace(/\u{1F7E2}/gu, '🟢')
        .replace(/\u{1F7E0}/gu, '🟠');

      vlans.push({
        id: vlanNumber,
        number: vlanNumber,
        name: fullName,
        fullName: fullName,
        level: levelSymbol,
        mb: mb,
        display: `${levelSymbol} ${mb}MB`,
        shortDisplay: `${levelSymbol}${mb}`
      });
      parsedCount++;
    }
  }

  return {
    vlans: vlans,
    stats: {
      totalLines: lines.length,
      parsedCount: parsedCount,
      success: parsedCount > 0,
      count: vlans.length
    }
  };
}

/**
 * حفظ تقرير اليوم
 */
function saveToday() {
  const network = networks[currentNetworkId];
  const reportText = document.getElementById('fullReport').value.trim();
  const reportDate = document.getElementById('reportDate').value;

  if (!reportDate) { 
    alert('⚠️ حدد التاريخ أولاً'); 
    return; 
  }
  if (!reportText) { 
    alert('⚠️ الصق التقرير أولاً'); 
    return; 
  }

  const result = parseReport(reportText);
  if (!result.stats.success) { 
    alert('❌ لم يتم العثور على بيانات صالحة'); 
    return; 
  }

  const vlans = result.vlans;

  if (network.dailyReports[reportDate]) {
    if (!confirm(`⚠️ اليوم ${reportDate} موجود مسبقاً.\nهل تريد استبدال البيانات؟`)) return;
  }

  // حفظ التقرير
  network.dailyReports[reportDate] = {
    vlans: vlans,
    weak: vlans.filter(v => v.level === '❌').map(v => v.number),
    date: reportDate,
    parsedAt: new Date().toISOString()
  };

  // حفظ بيانات الفيولات
  vlans.forEach(vlan => {
    const vlanId = vlan.id.toString();

    if (!network.vlanData[vlanId]) {
      network.vlanData[vlanId] = {
        id: vlan.id,
        number: vlan.number,
        name: vlan.name,
        fullName: vlan.name,
        days: {},
        originalName: vlan.name,
        firstSeen: reportDate,
        lastReportedName: vlan.name
      };
    }

    network.vlanData[vlanId].days[reportDate] = {
      full: vlan.display,
      short: `${vlan.level}${vlan.mb}`,
      level: vlan.level,
      mb: vlan.mb,
      reportedName: vlan.name,
      reportDate: reportDate
    };

    network.vlanData[vlanId].lastReportedName = vlan.name;
  });

  // تحديث التواريخ
  if (!network.dates.includes(reportDate)) {
    network.dates.push(reportDate);
    network.dates.sort();
  }

  network.lastModified = new Date().toISOString();
  saveToStorage();
  updateStats();
  updateDaysList();

  // رسالة مع تفاصيل
  const newVlans = vlans.filter(v => !network.vlanData[v.id.toString()]);
  const existingVlans = vlans.length - newVlans.length;

  let message = `✅ تم حفظ ${reportDate}\n`;
  message += `📊 ${vlans.length} فيلان\n`;
  if (newVlans.length > 0) {
    message += `🆕 ${newVlans.length} فيلان جديد\n`;
  }
  message += `♻️ ${existingVlans} فيلان مسبق`;

  alert(message);
  
  const fullReportEl = document.getElementById('fullReport');
  if (fullReportEl) fullReportEl.value = '';
  
  showTab('summary');
}

/**
 * حفظ تلقائي (للنظام المتسلسل)
 * @param {string} networkName 
 * @param {string} reportText 
 * @returns {Promise<Object>}
 */
async function saveTodayAuto(networkName, reportText = null) {
  const today = getTodayDate();

  const textToParse = reportText || document.getElementById('fullReport').value.trim();

  if (!textToParse) {
    return { success: false, error: 'لا يوجد نص للحفظ' };
  }

  const result = parseReport(textToParse);
  if (!result.stats.success) {
    return { success: false, error: 'فشل تحليل البيانات' };
  }

  const vlans = result.vlans;

  // تحديد الشبكة المستهدفة
  let targetNetworkId;

  if (networkName === 'R1') {
    targetNetworkId = 'network_1';
  } else if (networkName === 'R2') {
    targetNetworkId = 'network_2';
  } else {
    console.warn(`⚠️ اسم شبكة غير معروف: ${networkName}, سيتم استخدام R1`);
    targetNetworkId = 'network_1';
  }

  const targetNetwork = networks[targetNetworkId];

  // حفظ التقرير
  targetNetwork.dailyReports[today] = {
    vlans: vlans,
    weak: vlans.filter(v => v.level === '❌').map(v => v.number),
    date: today,
    parsedAt: new Date().toISOString(),
    source: 'auto-fetch',
    network: networkName
  };

  // حفظ بيانات كل فيلان
  vlans.forEach(vlan => {
    const vlanId = vlan.id.toString();

    if (!targetNetwork.vlanData[vlanId]) {
      targetNetwork.vlanData[vlanId] = {
        id: vlan.id,
        number: vlan.number,
        name: vlan.name,
        fullName: vlan.name,
        days: {},
        originalName: vlan.name,
        firstSeen: today,
        lastReportedName: vlan.name
      };
    }

    targetNetwork.vlanData[vlanId].days[today] = {
      full: vlan.display,
      short: `${vlan.level}${vlan.mb}`,
      level: vlan.level,
      mb: vlan.mb,
      reportedName: vlan.name,
      reportDate: today,
      source: 'auto-fetch'
    };

    targetNetwork.vlanData[vlanId].lastReportedName = vlan.name;
  });

  if (!targetNetwork.dates.includes(today)) {
    targetNetwork.dates.push(today);
    targetNetwork.dates.sort();
  }

  targetNetwork.lastModified = new Date().toISOString();
  saveToStorage();

  // تحديث الواجهة
  updateUI();

  return { success: true, count: vlans.length, network: networkName };
}

/**
 * تحديث جدول الكل
 */
function updateAllTable() {
  const network = networks[currentNetworkId];
  const tbody = document.getElementById('all-table-body');
  const thead = document.querySelector('#all-table thead');

  if (!tbody || !thead) return;

  if (network.dates.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; padding: 25px; color: var(--text-muted);">لا توجد بيانات - احفظ تقريراً أولاً</td></tr>`;
    const tableStatsEl = document.getElementById('tableStats');
    if (tableStatsEl) tableStatsEl.textContent = '0 فيلان';
    return;
  }

  // بناء رأس الجدول
  let headerHTML = `<tr><th>#</th><th>رقم</th><th>الاسم</th>`;
  network.dates.forEach(date => {
    const d = new Date(date);
    headerHTML += `<th>${d.getDate()}/${d.getMonth()+1}</th>`;
  });
  headerHTML += `<th>الإجمالي (GB)</th><th>إجراءات</th></tr>`;
  thead.innerHTML = headerHTML;

  // بناء أزرار الفلترة
  const ports = getAllPorts();
  let filterButtonsHTML = `
    <div class="port-filters-container">
      <div style="display: flex; gap: 6px; flex-wrap: wrap;">
  `;

  ports.forEach(port => {
    const isActive = currentFilterPort === port;
    filterButtonsHTML += `
      <button class="port-filter-btn ${isActive ? 'active' : ''}"
              data-port="${port}"
              onclick="filterByPort('${port}')"
              style="
                padding: 8px 14px;
                border-radius: 20px;
                border: ${isActive ? 'none' : '1px solid var(--border)'};
                background: ${isActive ? 'var(--primary)' : 'var(--card-bg)'};
                color: ${isActive ? 'white' : 'var(--text)'};
                font-size: 0.85rem;
                font-weight: ${isActive ? '600' : '500'};
                cursor: pointer;
                transition: all 0.2s;
                white-space: nowrap;
                display: flex;
                align-items: center;
                gap: 5px;
              ">
        ${port === 'الكل' ? '🌐' : '📍'} ${port}
      </button>
    `;
  });

  filterButtonsHTML += `
      </div>
    </div>
  `;

  // إدراج أزرار الفلترة
  const tableContainer = document.querySelector('#all-tab .table-container');
  const oldFilter = document.querySelector('.port-filters-container');
  if (oldFilter) oldFilter.remove();

  const card = document.querySelector('#all-tab .card');
  const sortContainer = card ? card.querySelector('.sort-tabs-container') : null;
  if (sortContainer) {
    sortContainer.insertAdjacentHTML('afterend', filterButtonsHTML);
  }

  // الحصول على البيانات المصفاة
  const filteredVlans = getFilteredVlans();
  const vlansArray = filteredVlans.sort((a, b) => a.number - b.number);

  // حساب إجماليات الأيام
  const dayTotals = {};
  network.dates.forEach(date => {
    dayTotals[date] = 0;
  });

  let tableHTML = '';
  vlansArray.forEach((vlan, index) => {
    let rowHTML = `<tr><td>${index + 1}</td><td><strong>${vlan.number}</strong></td><td>${vlan.name}</td>`;
    
    network.dates.forEach(date => {
      const dayData = vlan.days[date];
      if (dayData) {
        const comparisonArrow = getConsumptionComparison(vlan.id.toString(), date);
        rowHTML += `<td class="${getCellClass(dayData.level)}">
          <div style="display: flex; align-items: center; justify-content: center; gap: 3px;">
            <span>${dayData.mb}</span>
            ${comparisonArrow}
          </div>
        </td>`;
        dayTotals[date] += dayData.mb || 0;
      } else {
        rowHTML += `<td>-</td>`;
      }
    });

    rowHTML += `<td class="total-gb">${calculateTotalGB(vlan)}</td>`;
    rowHTML += `<td>
      <div class="action-btns">
        <button class="action-btn edit" onclick="editVlan(${vlan.number})" title="تعديل">✏️</button>
        <button class="action-btn delete" onclick="deleteVlan(${vlan.number})" title="حذف">🗑️</button>
      </div>
    </td>`;
    rowHTML += `</tr>`;
    tableHTML += rowHTML;
  });

  // إضافة سطر إجمالي اليوم
  if (network.dates.length > 0 && vlansArray.length > 0) {
    const lastDate = network.dates[0];
    const todayTotal = dayTotals[lastDate] || 0;

    tableHTML += `
      <tr class="day-total-row">
        <td colspan="3" style="text-align: right; padding-right: 20px; font-weight: 600; color: var(--primary);">
          📊 إجمالي اليوم (${formatDateShort(lastDate)})
        </td>
    `;

    network.dates.forEach(date => {
      const total = dayTotals[date] || 0;
      const isToday = date === lastDate;
      const bgColor = isToday ? 'rgba(99, 102, 241, 0.15)' : 'transparent';
      const fontWeight = isToday ? '700' : '500';
      const totalInGB = total > 0 ? (total / 1024).toFixed(2) + " GB" : "-";

      tableHTML += `<td style="background: ${bgColor}; font-weight: ${fontWeight}; text-align: center;">
        ${totalInGB}
      </td>`;
    });

    const formattedGB = (todayTotal / 1024).toFixed(2);
    tableHTML += `
        <td class="total-gb" style="background: rgba(16, 185, 129, 0.2); font-weight: 700; color: #065f46; text-align: center;">
          ${formattedGB} GB
        </td>
        <td></td>
      </tr>
    `;

    // سطر الإجمالي الكلي
    const totalAllDays = Object.values(dayTotals).reduce((sum, val) => sum + val, 0);
    const totalAllGB = (totalAllDays / 1024).toFixed(2);

    tableHTML += `
      <tr class="grand-total-row">
        <td colspan="3" style="text-align: right; padding-right: 20px; font-weight: 700; color: #065f46;">
          ⚡ الإجمالي الكلي
        </td>
        <td colspan="${network.dates.length}" style="text-align: center; font-weight: 700; color: #065f46;">
          ${totalAllDays.toLocaleString()} GB
        </td>
        <td class="total-gb" style="background: rgba(16, 185, 129, 0.3); font-weight: 800; font-size: 1rem;">
          ${totalAllGB} GB
        </td>
        <td></td>
      </tr>
    `;
  }

  if (vlansArray.length === 0) {
    tableHTML = `<tr><td colspan="${5 + network.dates.length}" style="text-align: center; padding: 30px; color: var(--text-muted);">
      <div style="font-size: 1.2rem; margin-bottom: 10px;">📍</div>
      لا توجد فيلانات في النقطة "${currentFilterPort}"
      <div style="font-size: 0.9rem; margin-top: 10px;">
        <button onclick="filterByPort('الكل')" style="
          padding: 8px 16px;
          border-radius: 20px;
          border: none;
          background: var(--primary);
          color: white;
          cursor: pointer;
          font-weight: 500;
        ">عرض جميع الفيلانات</button>
      </div>
    </td></tr>`;
  }

  tbody.innerHTML = tableHTML;

  const tableStatsEl = document.getElementById('tableStats');
  if (tableStatsEl) {
    if (network.dates.length > 0) {
      const lastDate = network.dates[0];
      const todayTotal = dayTotals[lastDate] || 0;
      tableStatsEl.textContent = `${vlansArray.length} فيلان | اليوم: ${todayTotal.toLocaleString()} MB (${(todayTotal/1024).toFixed(2)} GB)`;
    } else {
      tableStatsEl.textContent = `${vlansArray.length} فيلان${currentFilterPort !== 'الكل' ? ` في ${currentFilterPort}` : ''}`;
    }
  }
}

/**
 * تحديث جدول الطافيات
 */
function updateWeakTable() {
  const network = networks[currentNetworkId];
  const tbody = document.getElementById('weak-table-body');
  const thead = document.querySelector('#weak-table thead');

  if (!tbody || !thead) return;

  const weakVlans = Object.values(network.vlanData).filter(vlan =>
    Object.values(vlan.days).some(day => day.level === '❌')
  );

  if (weakVlans.length === 0) {
    tbody.innerHTML = `<tr><td colspan="3" style="text-align: center; padding: 25px; color: var(--text-muted);">لا توجد طافيات حالياً</td></tr>`;
    const weakTableStatsEl = document.getElementById('weakTableStats');
    if (weakTableStatsEl) weakTableStatsEl.textContent = '0 فيلان طافية';
    return;
  }

  // بناء رأس الجدول
  let headerHTML = `<tr><th>#</th><th>رقم</th><th>الاسم</th>`;
  network.dates.forEach(date => {
    const d = new Date(date);
    headerHTML += `<th>${d.getDate()}/${d.getMonth()+1}</th>`;
  });
  headerHTML += `</tr>`;
  thead.innerHTML = headerHTML;

  // بناء الجسم
  let tableHTML = '';
  weakVlans.sort((a, b) => {
    const aWeak = Object.values(a.days).filter(day => day.level === '❌').length;
    const bWeak = Object.values(b.days).filter(day => day.level === '❌').length;
    return bWeak - aWeak;
  });

  weakVlans.forEach((vlan, index) => {
    let rowHTML = `<tr><td>${index + 1}</td><td><strong style="color: var(--danger);">${vlan.number}</strong></td><td>${vlan.name}</td>`;
    
    network.dates.forEach(date => {
      const dayData = vlan.days[date];
      if (dayData && dayData.level === '❌') {
        rowHTML += `<td class="cell-zero">${dayData.mb}</td>`;
      } else if (dayData) {
        rowHTML += `<td class="${getCellClass(dayData.level)}">${dayData.mb}</td>`;
      } else {
        rowHTML += `<td>-</td>`;
      }
    });
    
    rowHTML += `</tr>`;
    tableHTML += rowHTML;
  });

  tbody.innerHTML = tableHTML;
  
  const weakTableStatsEl = document.getElementById('weakTableStats');
  if (weakTableStatsEl) weakTableStatsEl.textContent = `${weakVlans.length} فيلان طافية`;
}

/**
 * تحديث قائمة الأيام
 */
function updateDaysList() {
  const network = networks[currentNetworkId];
  const tbody = document.getElementById('compactDaysTableBody');
  
  if (!tbody) return;

  if (!network.dates.length) {
    tbody.innerHTML = '<tr><td colspan="4" style="text-align: center; padding: 20px; color: var(--text-muted);">📅 لا توجد أيام</td></tr>';
    updateCompactStats();
    return;
  }
  
  tbody.innerHTML = network.dates.sort().reverse().map(date => {
    const r = network.dailyReports[date];
    const v = r?.vlans?.length || 0;
    const w = r?.weak?.length || 0;
    const d = new Date(date);
    
    return `
      <tr>
        <td style="padding:3px;text-align:center">${d.getDate()}/${d.getMonth()+1}</td>
        <td style="padding:3px;text-align:center">${v} ${w>0?'❌':'✅'}${w}</td>
        <td style="padding:1px;text-align:center"><button onclick="viewDayCompact('${date}')" style="width:22px;height:22px">👁️</button></td>
        <td style="padding:1px;text-align:center"><button onclick="deleteDayCompact('${date}')" style="width:22px;height:22px">🗑️</button></td>
      </tr>
    `;
  }).join('');

  updateCompactStats();
}

/**
 * تحديث الإحصائيات المضغوطة
 */
function updateCompactStats() {
  const network = networks[currentNetworkId];
  
  const compactDaysCountEl = document.getElementById('compactDaysCount');
  const compactTotalVlansEl = document.getElementById('compactTotalVlans');
  const compactTotalWeakEl = document.getElementById('compactTotalWeak');
  
  if (compactDaysCountEl) compactDaysCountEl.textContent = network.dates.length;
  
  let totalVlans = 0;
  let totalWeak = 0;
  
  Object.values(network.dailyReports).forEach(report => {
    totalVlans += report?.vlans?.length || 0;
    totalWeak += report?.weak?.length || 0;
  });
  
  if (compactTotalVlansEl) compactTotalVlansEl.textContent = totalVlans;
  if (compactTotalWeakEl) compactTotalWeakEl.textContent = totalWeak;
}

/**
 * عرض يوم مختصر
 * @param {string} date 
 */
function viewDayCompact(date) {
  const network = networks[currentNetworkId];
  const report = network.dailyReports[date];
  
  if (!report) {
    alert('❌ لا توجد بيانات');
    return;
  }
  
  const vlanCount = report.vlans?.length || 0;
  const weakCount = report.weak?.length || 0;
  const percentage = vlanCount > 0 ? ((weakCount / vlanCount) * 100).toFixed(1) : '0.0';
  
  // نافذة منبثقة
  const modal = document.createElement('div');
  modal.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0,0,0,0.7);
    z-index: 10000;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
  `;
  
  modal.innerHTML = `
    <div style="
      background: white;
      border-radius: 12px;
      padding: 20px;
      max-width: 400px;
      width: 100%;
      box-shadow: 0 10px 30px rgba(0,0,0,0.3);
      border: 2px solid var(--primary);
    ">
      <div style="text-align: center; margin-bottom: 15px;">
        <div style="font-size: 2rem; color: var(--primary);">📅</div>
        <div style="font-size: 1.1rem; font-weight: 700; margin-top: 5px;">
          ${new Date(date).toLocaleDateString('ar-SA')}
        </div>
      </div>
      
      <div style="background: #f8fafc; padding: 15px; border-radius: 8px; margin-bottom: 15px;">
        <div style="display: flex; justify-content: space-around; margin-bottom: 10px;">
          <div style="text-align: center;">
            <div style="font-size: 1.5rem; font-weight: 700; color: var(--primary);">${vlanCount}</div>
            <div style="font-size: 0.8rem; color: var(--text-muted);">الفيولات</div>
          </div>
          <div style="text-align: center;">
            <div style="font-size: 1.5rem; font-weight: 700; color: ${weakCount > 0 ? 'var(--danger)' : 'var(--success)'};">${weakCount}</div>
            <div style="font-size: 0.8rem; color: var(--text-muted);">الطافيات</div>
          </div>
        </div>
        
        <div style="text-align: center; font-size: 0.9rem;">
          النسبة: <span style="font-weight: 700; color: ${percentage > 10 ? 'var(--danger)' : 'var(--success)'}">${percentage}%</span>
        </div>
      </div>
      
      ${weakCount > 0 ? `
        <div style="background: rgba(239, 68, 68, 0.1); padding: 10px; border-radius: 6px; margin-bottom: 15px; border: 1px solid rgba(239, 68, 68, 0.2);">
          <div style="font-weight: 600; color: var(--danger); margin-bottom: 5px;">❌ الفيولات الطافية:</div>
          <div style="font-size: 0.85rem;">
            ${report.weak.map(vNum => `V${vNum}`).join(', ')}
          </div>
        </div>
      ` : ''}
      
      <button onclick="this.parentElement.parentElement.remove()" 
              style="width: 100%; padding: 10px; background: var(--primary); color: white; border: none; border-radius: 8px; font-weight: 600; cursor: pointer;">
        ✅ إغلاق
      </button>
    </div>
  `;
  
  document.body.appendChild(modal);
  
  modal.addEventListener('click', function(e) {
    if (e.target === modal) {
      modal.remove();
    }
  });
}

/**
 * حذف يوم مختصر
 * @param {string} date 
 */
function deleteDayCompact(date) {
  const dateStr = new Date(date).toLocaleDateString('ar-SA');
  
  if (!confirm(`🗑️ حذف يوم ${dateStr}؟`)) return;
  
  try {
    const network = networks[currentNetworkId];
    
    delete network.dailyReports[date];
    
    const index = network.dates.indexOf(date);
    if (index > -1) {
      network.dates.splice(index, 1);
    }
    
    Object.keys(network.vlanData).forEach(vlanId => {
      if (network.vlanData[vlanId].days && network.vlanData[vlanId].days[date]) {
        delete network.vlanData[vlanId].days[date];
        
        if (Object.keys(network.vlanData[vlanId].days).length === 0) {
          delete network.vlanData[vlanId];
        }
      }
    });
    
    saveToStorage();
    updateDaysList();
    
    showNotification('✅ تم الحذف', `تم حذف يوم ${dateStr}`, new Date().toLocaleTimeString('ar-SA'));
    
  } catch (error) {
    alert('❌ خطأ في الحذف: ' + error.message);
  }
}

/**
 * حذف جميع الأيام
 */
function clearAllDays() {
  const network = networks[currentNetworkId];
  
  if (network.dates.length === 0) {
    alert('❌ لا توجد أيام لحذفها');
    return;
  }
  
  if (!confirm(`⚠️ حذف جميع الأيام (${network.dates.length} يوم)؟\nهذا الإجراء لا يمكن التراجع عنه!`)) {
    return;
  }
  
  network.dailyReports = {};
  network.vlanData = {};
  network.dates = [];
  network.lastModified = new Date().toISOString();
  
  saveToStorage();
  updateDaysList();
  
  alert('✅ تم حذف جميع الأيام');
}

/**
 * تعديل فيلان
 * @param {number} vlanNumber 
 */
function editVlan(vlanNumber) {
  const network = networks[currentNetworkId];
  const vlanId = vlanNumber.toString();
  const vlan = network.vlanData[vlanId];

  if (!vlan) {
    alert('❌ الفيلان غير موجود');
    return;
  }

  const newName = prompt(`تعديل اسم الفيلان V${vlanNumber}\n\nالاسم الحالي: ${vlan.name}\n\nأدخل الاسم الجديد:`, vlan.name);

  if (newName === null) return;
  if (newName.trim() === '') {
    alert('⚠️ الاسم لا يمكن أن يكون فارغاً');
    return;
  }

  vlan.name = newName.trim();
  vlan.fullName = newName.trim();
  vlan.lastModified = new Date().toISOString();
  network.lastModified = new Date().toISOString();

  saveToStorage();
  updateAllTable();
  updateWeakTable();

  alert(`✅ تم تعديل اسم الفيلان V${vlanNumber} إلى: ${newName}`);
}

/**
 * حذف فيلان
 * @param {number} vlanNumber 
 */
function deleteVlan(vlanNumber) {
  const network = networks[currentNetworkId];
  const vlanId = vlanNumber.toString();
  const vlan = network.vlanData[vlanId];

  if (!vlan) {
    alert('❌ الفيلان غير موجود');
    return;
  }

  if (!confirm(`⚠️ هل أنت متأكد من حذف الفيلان التالي؟\n\nV${vlanNumber}: ${vlan.name}\n\n⚠️ سيتم حذف جميع بياناته نهائياً!`)) {
    return;
  }

  delete network.vlanData[vlanId];

  Object.keys(network.dailyReports).forEach(date => {
    const report = network.dailyReports[date];
    if (report && report.vlans) {
      report.vlans = report.vlans.filter(v => v.number !== vlanNumber);
      report.weak = report.weak.filter(num => num !== vlanNumber);
    }
  });

  network.lastModified = new Date().toISOString();

  saveToStorage();
  updateAllTable();
  updateWeakTable();
  updateStats();

  alert(`✅ تم حذف الفيلان V${vlanNumber}`);
}

/**
 * تصدير إلى Excel (الكل)
 */
function exportAllToExcel() {
  const network = networks[currentNetworkId];
  if (network.dates.length === 0) {
    alert('❌ لا توجد بيانات للتصدير');
    return;
  }

  const headers = ['#', 'VLAN', 'Name'];
  network.dates.forEach(date => {
    const d = new Date(date);
    headers.push(`${d.getDate()}/${d.getMonth()+1}`);
  });
  headers.push('الإجمالي (GB)');

  const vlansArray = Object.values(network.vlanData).sort((a, b) => a.number - b.number);

  const data = vlansArray.map((vlan, index) => {
    const row = {
      '#': index + 1,
      'VLAN': `V${vlan.number}`,
      'Name': vlan.name
    };
    network.dates.forEach(date => {
      const dayData = vlan.days[date];
      row[`${new Date(date).getDate()}/${new Date(date).getMonth()+1}`] = dayData ? dayData.mb : '-';
    });
    row['الإجمالي (GB)'] = calculateTotalGB(vlan);
    return row;
  });

  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "التقرير");

  const fileName = `تقرير_فيولات_${network.name}_${new Date().toLocaleDateString('ar-EG').replace(/\//g, '-')}.xlsx`;

  if (window.Android && window.Android.saveBase64File) {
    const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'base64' });
    window.Android.saveBase64File(fileName, wbout);
  } else {
    XLSX.writeFile(wb, fileName);
  }

  alert(`✅ تم طلب تصدير التقرير\n📁 ${fileName}`);
}

/**
 * تصدير الطافيات إلى Excel
 */
function exportWeakToExcel() {
  const network = networks[currentNetworkId];
  const weakVlans = Object.values(network.vlanData).filter(vlan =>
    Object.values(vlan.days).some(day => day.level === '❌')
  );

  if (weakVlans.length === 0) {
    alert('❌ لا توجد طافيات للتصدير');
    return;
  }

  const headers = ['#', 'VLAN', 'Name'];
  network.dates.forEach(date => {
    const d = new Date(date);
    headers.push(`${d.getDate()}/${d.getMonth()+1}`);
  });

  const data = weakVlans.sort((a, b) => {
    const aWeak = Object.values(a.days).filter(d => d.level === '❌').length;
    const bWeak = Object.values(b.days).filter(d => d.level === '❌').length;
    return bWeak - aWeak;
  }).map((vlan, index) => {
    const row = {
      '#': index + 1,
      'VLAN': `V${vlan.number}`,
      'Name': vlan.name
    };
    network.dates.forEach(date => {
      const dayData = vlan.days[date];
      row[`${new Date(date).getDate()}/${new Date(date).getMonth()+1}`] = dayData && dayData.level === '❌' ? dayData.mb : '-';
    });
    return row;
  });

  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "الطافيات");

  const fileName = `فيولات_طافية_${network.name}_${new Date().toLocaleDateString('ar-EG').replace(/\//g, '-')}.xlsx`;

  if (window.Android && window.Android.saveBase64File) {
    const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'base64' });
    window.Android.saveBase64File(fileName, wbout);
  } else {
    XLSX.writeFile(wb, fileName);
  }

  alert(`✅ تم طلب تصدير الطافيات\n📁 ${fileName}`);
}

/**
 * تصدير الأيام إلى Excel
 */
function exportDaysToExcel() {
  const network = networks[currentNetworkId];
  
  if (network.dates.length === 0) {
    alert('❌ لا توجد أيام للتصدير');
    return;
  }

  const data = network.dates.sort().map(date => {
    const report = network.dailyReports[date];
    return {
      'التاريخ': date,
      'عدد الفيولات': report?.vlans?.length || 0,
      'الطافيات': report?.weak?.length || 0,
      'النسبة': report?.vlans?.length > 0 ? ((report.weak.length / report.vlans.length) * 100).toFixed(1) + '%' : '0%'
    };
  });

  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "الأيام");

  const fileName = `أيام_${network.name}_${new Date().toLocaleDateString('ar-EG').replace(/\//g, '-')}.xlsx`;
  XLSX.writeFile(wb, fileName);
}

/**
 * تنظيف الشبكات المكررة
 */
function cleanupDuplicateNetworks() {
  const seenNames = {};
  const toDelete = [];
  let deletedCount = 0;

  const sortedNetworks = Object.entries(networks)
    .sort((a, b) => new Date(b[1].lastModified) - new Date(a[1].lastModified));

  for (const [id, network] of sortedNetworks) {
    if (seenNames[network.name]) {
      if (new Date(network.lastModified) > new Date(seenNames[network.name].lastModified)) {
        const oldId = seenNames[network.name].id;
        toDelete.push(oldId);
        seenNames[network.name] = { id, lastModified: network.lastModified };
        console.log(`🔄 استبدال ${network.name}: احتفظ بـ ${id} (أحدث), حذف ${oldId}`);
      } else {
        toDelete.push(id);
        console.log(`🗑️ حذف ${network.name} (${id}) - نسخة أقدم`);
      }
      deletedCount++;
    } else {
      seenNames[network.name] = { id, lastModified: network.lastModified };
    }
  }

  toDelete.forEach(id => {
    delete networks[id];
  });

  if (toDelete.includes(currentNetworkId) && Object.keys(networks).length > 0) {
    currentNetworkId = Object.keys(networks)[0];
    console.log(`🔄 تغيير الشبكة الحالية إلى: ${networks[currentNetworkId].name}`);
  }

  if (deletedCount > 0) {
    saveToStorage();
    console.log(`✅ تم تنظيف ${deletedCount} شبكة مكررة`);
    updateNetworkTabs();
    return true;
  }

  return false;
}

// ========== نظام الحفظ التلقائي المتسلسل ==========

class SequentialPortSaver {
  constructor() {
    this.isRunning = false;
    this.isPaused = false;
    this.results = {
      R1: { success: false, count: 0, error: null },
      R2: { success: false, count: 0, error: null }
    };
    this.saveLogs = [];
    this.delayBetweenNetworks = 2000;
    this.autoSaveEnabled = true;
    this.checkInterval = null;
  }

  checkForAutoSave() {
    const now = new Date();
    const saudiTime = new Date(now.toLocaleString("en-US", {timeZone: "Asia/Riyadh"}));
    const currentHour = saudiTime.getHours();
    const currentMinute = saudiTime.getMinutes();

    const isReportTime = currentHour >= 6;

    if (!isReportTime) {
      console.log(`⏳ انتظار 6:00 (الآن ${currentHour}:${currentMinute})`);
      this.addLog(`⏳ انتظار 6:00 صباحاً (الآن ${currentHour}:${currentMinute})`, 'info');
      return;
    }

    if (!this.autoSaveEnabled) {
      console.log('⏸️ الحفظ التلقائي معطل');
      return;
    }

    if (this.isRunning) {
      console.log('⚠️ النظام مشغول حالياً');
      return;
    }

    const today = getTodayDate();
    const lastAutoSave = localStorage.getItem('lastAutoSaveDate');

    console.log(`📅 التحقق: اليوم ${today}، آخر حفظ ${lastAutoSave || 'لم يحفظ'}`);

    const hasDataToday = this.checkIfDataExistsToday();

    if (lastAutoSave !== today || !hasDataToday) {
      console.log('🔄 بدء الحفظ التلقائي (لم يتم الحفظ اليوم أو لا توجد بيانات)');
      this.addLog('🔄 بدء الحفظ التلقائي - لا توجد بيانات لهذا اليوم', 'info');
      this.showAutoSaveNotification();
      setTimeout(() => {
        this.startSequentialSave();
      }, 3000);
    } else {
      console.log('✅ تم الحفظ اليوم مسبقاً ويوجد بيانات');
      this.addLog('✅ تم الحفظ اليوم مسبقاً', 'success');
      this.updateLastAutoSaveInfo();
    }
  }

  checkIfDataExistsToday() {
    const today = getTodayDate();
    let hasData = false;

    const r1 = networks['network_1'];
    if (r1 && r1.dailyReports[today] && r1.dailyReports[today].vlans.length > 0) {
      hasData = true;
    }

    const r2 = networks['network_2'];
    if (r2 && r2.dailyReports[today] && r2.dailyReports[today].vlans.length > 0) {
      hasData = true;
    }

    return hasData;
  }

  startAutoCheck() {
    if (this.checkInterval) clearInterval(this.checkInterval);

    this.checkInterval = setInterval(() => {
      this.checkForAutoSave();
    }, 1800000);

    console.log('⏰ تم تفعيل التحقق الدوري');

    setTimeout(() => {
      this.checkForAutoSave();
    }, 5000);
  }

  async startSequentialSave() {
    if (this.isRunning) {
      this.addLog('⚠️ النظام مشغول بالفعل', 'warning');
      return;
    }

    this.isRunning = true;
    this.isPaused = false;
    this.resetResults();

    const progressEl = document.getElementById('sequentialProgress');
    if (progressEl) progressEl.style.display = 'block';
    
    const onlineSection = document.getElementById('online-section');
    if (onlineSection) onlineSection.style.display = 'block';
    
    this.updateProgressStatus('بدء العملية...', 0);

    this.addLog('🚀 بدء الحفظ المتسلسل التلقائي', 'info');

    const today = getTodayDate();

    try {
      this.updateProgressStatus('جلب وحفظ R1...', 10);
      const r1Result = await this.saveNetwork('R1');
      this.results.R1 = r1Result;
      this.updateNetworkProgress('R1', r1Result.success ? 100 : 0, r1Result);

      if (r1Result.success) {
        this.addLog(`✅ R1: تم حفظ ${r1Result.count} فيلان تلقائياً`, 'success');
      } else {
        this.addLog(`❌ R1: ${r1Result.error}`, 'error');
      }

      if (this.isPaused) {
        this.updateProgressStatus('⏸️ متوقف مؤقتاً', 50);
        this.addLog('⏸️ تم الإيقاف المؤقت', 'warning');
        return;
      }

      this.updateProgressStatus('انتظار 2 ثانية...', 50);
      await delay(this.delayBetweenNetworks);

      this.updateProgressStatus('جلب وحفظ R2...', 60);
      const r2Result = await this.saveNetwork('R2');
      this.results.R2 = r2Result;
      this.updateNetworkProgress('R2', r2Result.success ? 100 : 0, r2Result);

      if (r2Result.success) {
        this.addLog(`✅ R2: تم حفظ ${r2Result.count} فيلان تلقائياً`, 'success');
      } else {
        this.addLog(`❌ R2: ${r2Result.error}`, 'error');
      }

      const totalSuccess = this.results.R1.success && this.results.R2.success;
      const totalCount = (this.results.R1.count || 0) + (this.results.R2.count || 0);

      if (totalSuccess && totalCount > 0) {
        this.updateProgressStatus(`✅ تم حفظ ${totalCount} فيلان تلقائياً`, 100);
        this.addLog(`🎉 اكتمل: ${totalCount} فيلان محفوظة في الجداول`, 'success');

        localStorage.setItem('lastAutoSaveDate', today);
        localStorage.setItem('lastAutoSaveTime', new Date().toISOString());

        this.updateLastAutoSaveInfo();
        showNotification('✅ تم الحفظ التلقائي', `تم حفظ ${totalCount} فيلان من R1 و R2 في الجداول`, new Date().toLocaleTimeString('ar-SA'));

        updateUI();

      } else if (this.results.R1.success || this.results.R2.success) {
        const partialCount = (this.results.R1.count || 0) + (this.results.R2.count || 0);
        this.updateProgressStatus(`⚠️ اكتمل جزئياً: ${partialCount} فيلان`, 100);
        this.addLog(`⚠️ اكتمل جزئياً: ${partialCount} فيلان`, 'warning');

        if (partialCount > 0) {
          localStorage.setItem('lastAutoSaveDate', today);
          showNotification('⚠️ حفظ جزئي', `تم حفظ ${partialCount} فيلان فقط`, new Date().toLocaleTimeString('ar-SA'), true);
          updateUI();
        }
      } else {
        this.updateProgressStatus('❌ فشل الحفظ الكلي', 100);
        this.addLog('❌ فشل الحفظ في كلا الشبكتين', 'error');
        showNotification('❌ فشل الحفظ', 'تعذر حفظ البيانات من R1 و R2', new Date().toLocaleTimeString('ar-SA'), true);
      }

    } catch (error) {
      console.error('خطأ في الحفظ المتسلسل:', error);
      this.updateProgressStatus('❌ فشل النظام', 0);
      this.addLog(`❌ خطأ نظام: ${error.message}`, 'error');
      showNotification('❌ فشل النظام', error.message, new Date().toLocaleTimeString('ar-SA'), true);
    } finally {
      this.isRunning = false;
      setTimeout(() => {
        if (!this.isPaused) {
          const progressEl = document.getElementById('sequentialProgress');
          if (progressEl) progressEl.style.display = 'none';
        }
      }, 5000);
    }
  }

  async saveNetwork(networkName) {
    this.addLog(`📡 بدء جلب وحفظ ${networkName}...`, 'info');

    try {
      const result = await fetchOnlineData(networkName, true);

      if (result && result.success) {
        return {
          success: true,
          count: result.count,
          network: networkName,
          error: null
        };
      } else {
        const error = result?.error || 'فشل الجلب أو الحفظ';
        return {
          success: false,
          count: 0,
          network: networkName,
          error: error
        };
      }
    } catch (error) {
      this.addLog(`❌ ${networkName}: ${error.message}`, 'error');
      return {
        success: false,
        count: 0,
        network: networkName,
        error: error.message
      };
    }
  }

  pause() {
    this.isPaused = true;
    this.addLog('⏸️ إيقاف مؤقت', 'warning');
  }

  cancel() {
    this.isRunning = false;
    this.isPaused = false;
    const progressEl = document.getElementById('sequentialProgress');
    if (progressEl) progressEl.style.display = 'none';
    this.addLog('❌ تم الإلغاء', 'error');
  }

  updateProgressStatus(status, percent) {
    const progressStatus = document.getElementById('progressStatus');
    const mainProgressBar = document.getElementById('mainProgressBar');
    
    if (progressStatus) progressStatus.textContent = status;
    if (mainProgressBar) mainProgressBar.style.width = percent + '%';
  }

  updateNetworkProgress(network, percent, result) {
    const progressEl = document.getElementById(network.toLowerCase() + 'Progress');
    const detailsEl = document.getElementById(network.toLowerCase() + 'Details');

    if (progressEl) progressEl.style.width = percent + '%';
    if (detailsEl) {
      if (result.success) {
        detailsEl.textContent = `✅ ${result.count} فيلان`;
        detailsEl.style.color = '#10b981';
      } else {
        detailsEl.textContent = `❌ ${result.error || 'فشل'}`;
        detailsEl.style.color = '#ef4444';
      }
    }
  }

  resetResults() {
    this.results = {
      R1: { success: false, count: 0, error: null },
      R2: { success: false, count: 0, error: null }
    };
    
    const r1Progress = document.getElementById('r1Progress');
    const r2Progress = document.getElementById('r2Progress');
    const r1Details = document.getElementById('r1Details');
    const r2Details = document.getElementById('r2Details');
    const saveLogs = document.getElementById('saveLogs');
    
    if (r1Progress) r1Progress.style.width = '0%';
    if (r2Progress) r2Progress.style.width = '0%';
    if (r1Details) r1Details.textContent = '--';
    if (r2Details) r2Details.textContent = '--';
    if (saveLogs) saveLogs.innerHTML = '';
  }

  addLog(message, type = 'info') {
    const time = new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    this.saveLogs.push({ time, message, type });

    const logContainer = document.getElementById('saveLogs');
    if (!logContainer) return;

    const logItem = document.createElement('div');
    logItem.className = 'save-log-item';
    logItem.innerHTML = `
      <span class="save-log-time">${time}</span>
      <span class="save-log-message log-${type}">${message}</span>
    `;

    logContainer.insertBefore(logItem, logContainer.firstChild);

    if (this.saveLogs.length > 50) this.saveLogs.shift();
  }

  updateLastAutoSaveInfo() {
    const lastSave = localStorage.getItem('lastAutoSaveDate');
    const infoEl = document.getElementById('lastAutoSaveInfo');

    if (!infoEl) return;

    if (lastSave) {
      const today = getTodayDate();
      if (lastSave === today) {
        infoEl.textContent = '✅ تم الحفظ اليوم';
        infoEl.style.color = '#10b981';
      } else {
        infoEl.textContent = `آخر حفظ: ${lastSave}`;
        infoEl.style.color = '#f59e0b';
      }
    } else {
      infoEl.textContent = 'لم يتم الحفظ بعد';
      infoEl.style.color = '#94a3b8';
    }
  }

  showAutoSaveNotification() {
    showNotification('🤖 الحفظ التلقائي', 'سيتم جلب البيانات تلقائياً خلال 3 ثواني...', 'الآن');
  }

  async testFirebaseConnection() {
    this.addLog('🔍 اختبار الاتصال بـ Firebase...', 'info');
    try {
      const { getDatabase, ref, get } = await import("https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js");
      const db = getDatabase();

      const testRef = ref(db, 'R1/messages/purple/message');
      const snapshot = await get(testRef);

      if (snapshot.exists()) {
        this.addLog('✅ Firebase متصل', 'success');
        showNotification('✅ الاتصال ناجح', 'Firebase متصل ويعمل بشكل صحيح', new Date().toLocaleTimeString('ar-SA'));
      } else {
        this.addLog('⚠️ لا توجد بيانات في R1', 'warning');
        showNotification('⚠️ تحذير', 'متصل لكن لا توجد بيانات', new Date().toLocaleTimeString('ar-SA'), true);
      }
    } catch (error) {
      this.addLog(`❌ فشل الاتصال: ${error.message}`, 'error');
      showNotification('❌ فشل الاتصال', error.message, new Date().toLocaleTimeString('ar-SA'), true);
    }
  }
}

// ========== نظام المراقبة الذكي ==========

/**
 * تحديث تبويب المراقبة
 */
function updateMonitoringTab() {
  const container = document.getElementById('monitoringContent');
  if (!container) {
    console.error("❌ container غير موجود!");
    return;
  }

  const network = networks[currentNetworkId];
  if (!network) {
    container.innerHTML = `<div style="text-align: center; padding: 40px; color: var(--text-muted);">لا توجد شبكة نشطة</div>`;
    return;
  }

  const dates = [...network.dates].sort((a, b) => new Date(a) - new Date(b));
  const hasHistory = Object.keys(alertHistory).length > 0;

  let html = `
    <div style="margin-bottom: 25px;">
      <div style="text-align: center;">
        <div style="font-size: 1.4rem; color: var(--primary); font-weight: 700; margin-bottom: 10px;">
          🔍 نظام مراقبة التغيرات
        </div>
        <div style="font-size: 0.9rem; color: var(--text-muted);">
          ${dates.length >= 2 ? `مقارنة: ${dates[dates.length-2]} ← ${dates[dates.length-1]}` : 'تحتاج يومين للمقارنة'}
        </div>
      </div>
    </div>
  `;

  html += `
    <div style="margin: 20px 0;">
      <button onclick="analyzeToday()"
              style="width: 100%; padding: 15px; background: ${dates.length >= 2 ? 'var(--gradient-primary)' : 'var(--text-muted)'}; color: white; border: none; border-radius: 12px; font-weight: 700; font-size: 1.1rem; box-shadow: 0 4px 15px rgba(99, 102, 241, 0.3); ${dates.length < 2 ? 'opacity: 0.6; cursor: not-allowed;' : ''}">
        🔍 ${dates.length >= 2 ? 'تحليل التغيرات الآن' : 'تحتاج يومين على الأقل'}
      </button>
    </div>
  `;

  if (hasHistory) {
    const lastDate = Object.keys(alertHistory).sort().pop();
    const lastAlert = alertHistory[lastDate];

    if (lastAlert) {
      html += `
        <div style="background: var(--card-bg); border-radius: 12px; padding: 20px; margin-bottom: 20px; border: 2px solid var(--primary); box-shadow: var(--shadow-md);">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;">
            <div>
              <div style="font-weight: 700; color: var(--primary); font-size: 1.1rem;">
                📅 آخر تحليل
              </div>
              <div style="font-size: 0.9rem; color: var(--text-muted);">
                ${lastDate} | ${formatTime(lastAlert.timestamp)}
              </div>
            </div>
            <div style="display: flex; gap: 8px;">
              <span style="background: ${lastAlert.urgent?.length > 0 ? '#ef4444' : '#10b981'}; color: white; padding: 4px 12px; border-radius: 15px; font-weight: 600; font-size: 0.9rem;">
                🚨 ${lastAlert.urgent?.length || 0}
              </span>
              <span style="background: ${lastAlert.warning?.length > 0 ? '#f59e0b' : 'var(--primary)'}; color: white; padding: 4px 12px; border-radius: 15px; font-weight: 600; font-size: 0.9rem;">
                ⚠️ ${lastAlert.warning?.length || 0}
              </span>
            </div>
          </div>

          <div style="display: flex; gap: 10px; margin-top: 15px;">
            <button onclick="showAlertDetails('${lastDate}')"
                    style="flex: 1; padding: 10px; background: var(--primary); color: white; border: none; border-radius: 8px; font-weight: 600; font-size: 0.95rem;">
              👁️ عرض التفاصيل
            </button>
            <button onclick="generateSimpleReport('${lastDate}')"
                    style="flex: 1; padding: 10px; background: var(--success); color: white; border: none; border-radius: 8px; font-weight: 600; font-size: 0.95rem;">
              📋 تقرير الفني
            </button>
          </div>
        </div>
      `;
    }
  }

  if (hasHistory) {
    html += `
      <div style="margin-bottom: 20px;">
        <button onclick="showAlertHistory()"
                style="width: 100%; padding: 12px; background: rgba(99, 102, 241, 0.1); color: var(--primary); border: 1px solid var(--primary); border-radius: 10px; font-weight: 600; font-size: 0.95rem;">
          📜 عرض السجل التاريخي (${Object.keys(alertHistory).length} يوم)
        </button>
      </div>
    `;
  }

  container.innerHTML = html;
}

/**
 * تحليل اليوم
 */
function analyzeToday() {
  console.log("🚀 === بدأ analyzeToday() ===");

  const network = networks[currentNetworkId];
  if (!network) {
    console.error("❌ لا توجد شبكة نشطة");
    alert("❌ لا توجد شبكة نشطة. اختر شبكة أولاً.");
    return;
  }

  console.log("📌 الشبكة النشطة:", network.name);
  console.log("📌 عدد التواريخ:", network.dates.length);

  const dates = [...network.dates].sort((a, b) => new Date(a) - new Date(b));
  if (dates.length < 2) {
    console.error("❌ تحتاج يومين على الأقل");
    alert("⚠️ تحتاج إلى يومين على الأقل للمقارنة\n\nاحفظ تقرير اليوم وأمس أولاً.");
    return;
  }

  const today = dates[dates.length - 1];
  const yesterday = dates[dates.length - 2];

  console.log("📌 اليوم:", today);
  console.log("📌 الأمس:", yesterday);

  const analysisBtn = document.querySelector('button[onclick*="analyzeToday"]');
  if (analysisBtn) {
    console.log("✅ تم العثور على زر التحليل");
    const originalHTML = analysisBtn.innerHTML;
    analysisBtn.innerHTML = '<div class="loader"></div> جاري التحليل...';
    analysisBtn.disabled = true;

    setTimeout(() => {
      analysisBtn.innerHTML = originalHTML;
      analysisBtn.disabled = false;
    }, 10000);
  }

  console.log("🔍 جاري تحليل البيانات...");

  setTimeout(() => {
    try {
      console.log("🔍 استدعاء analyzeAfterSave...");
      const alerts = analyzeAfterSave(today);

      if (alerts) {
        console.log("✅ التحليل مكتمل بنجاح");
        console.log("📊 النتائج:", {
          urgent: alerts.urgent.length,
          warning: alerts.warning.length,
          info: alerts.info.length
        });

        alertHistory[today] = {
          ...alerts,
          urgent: alerts.urgent || [],
          warning: alerts.warning || [],
          info: alerts.info || [],
          timestamp: alerts.timestamp || new Date().toISOString(),
          date: today,
          comparedWith: yesterday
        };

        saveToStorage();
        console.log("✅ تم الحفظ. alertHistory الآن:", Object.keys(alertHistory));

        showAnalysisResults(alerts, today, yesterday);
        console.log("📊 تم عرض النتائج");

        showSimpleAlert(alerts);

      } else {
        console.error("❌ التحليل فشل - analyzeAfterSave أرجع null");
        alert("❌ فشل التحليل. تأكد من وجود بيانات للتاريخين.");
      }

    } catch (error) {
      console.error("❌ خطأ في التحليل:", error);
      alert("❌ حدث خطأ في التحليل:\n" + error.message);
    }

    if (analysisBtn) {
      analysisBtn.innerHTML = '🔄 إعادة التحليل';
      analysisBtn.disabled = false;
    }

  }, 800);
}

/**
 * تحليل بعد الحفظ
 * @param {string} todayDate 
 * @returns {Object|null}
 */
function analyzeAfterSave(todayDate) {
  const network = networks[currentNetworkId];
  const dates = [...network.dates].sort((a, b) => new Date(a) - new Date(b));

  if (dates.length < 2) return null;

  const todayIndex = dates.indexOf(todayDate);
  if (todayIndex < 1) return null;

  const yesterday = dates[todayIndex - 1];

  const alerts = {
    urgent: [],
    warning: [],
    info: [],
    timestamp: new Date().toISOString(),
    date: todayDate,
    comparedWith: yesterday
  };

  console.log(`🔍 التحليل: ${yesterday} ← ${todayDate}`);
  console.log(`🎯 التركيز على الفيولات الكبار (3GB+)`);

  let analyzedCount = 0;
  let bigVlansCount = 0;

  Object.values(network.vlanData).forEach(vlan => {
    const todayData = vlan.days[todayDate];
    const yesterdayData = vlan.days[yesterday];

    if (!todayData || !yesterdayData) return;

    analyzedCount++;
    const diff = todayData.mb - yesterdayData.mb;
    const percent = (Math.abs(diff) / yesterdayData.mb) * 100;
    const yesterdayMB = yesterdayData.mb;

    const isBigVlan = yesterdayMB >= 3000;
    const isMediumVlan = yesterdayMB >= 1000 && yesterdayMB < 3000;
    const isSmallVlan = yesterdayMB < 1000;

    if (isBigVlan) {
      bigVlansCount++;
      console.log(`📊 فيلان كبير: V${vlan.number} (${yesterdayMB}MB)`);
    }

    if (todayData.level === '❌' && yesterdayData.level !== '❌') {
      if (isBigVlan) {
        alerts.urgent.push({
          type: 'new_float_big',
          vlan: vlan.number,
          name: vlan.name || 'بدون اسم',
          point: extractPortFromVlanName(vlan.name),
          from: yesterdayData.mb,
          to: todayData.mb,
          percent: 100,
          size: 'big',
          originalSize: yesterdayMB
        });
        console.log(`🚨 كبير أصبح طافياً: V${vlan.number}`);
      } else if (isMediumVlan) {
        alerts.warning.push({
          type: 'new_float_medium',
          vlan: vlan.number,
          name: vlan.name || 'بدون اسم',
          point: extractPortFromVlanName(vlan.name),
          from: yesterdayData.mb,
          to: todayData.mb,
          percent: 100,
          size: 'medium',
          originalSize: yesterdayMB
        });
      } else {
        alerts.info.push({
          type: 'new_float_small',
          vlan: vlan.number,
          name: vlan.name || 'بدون اسم',
          point: extractPortFromVlanName(vlan.name),
          from: yesterdayData.mb,
          to: todayData.mb,
          percent: 100,
          size: 'small',
          originalSize: yesterdayMB
        });
      }
    }
    else if (diff < 0 && isBigVlan) {
      if (percent > 50) {
        alerts.urgent.push({
          type: 'big_drop_critical',
          vlan: vlan.number,
          name: vlan.name || 'بدون اسم',
          point: extractPortFromVlanName(vlan.name),
          from: yesterdayData.mb,
          to: todayData.mb,
          percent: Math.round(percent),
          size: 'big',
          originalSize: yesterdayMB,
          dropAmount: Math.abs(diff)
        });
        console.log(`📉 انخفاض خطير في كبير: V${vlan.number} (${percent.toFixed(1)}%)`);
      }
      else if (percent > 20) {
        alerts.warning.push({
          type: 'big_drop_significant',
          vlan: vlan.number,
          name: vlan.name || 'بدون اسم',
          point: extractPortFromVlanName(vlan.name),
          from: yesterdayData.mb,
          to: todayData.mb,
          percent: Math.round(percent),
          size: 'big',
          originalSize: yesterdayMB,
          dropAmount: Math.abs(diff)
        });
      }
    }
    else if (diff < 0 && isMediumVlan && percent > 70) {
      alerts.warning.push({
        type: 'medium_drop',
        vlan: vlan.number,
        name: vlan.name || 'بدون اسم',
        point: extractPortFromVlanName(vlan.name),
        from: yesterdayData.mb,
        to: todayData.mb,
        percent: Math.round(percent),
        size: 'medium',
        originalSize: yesterdayMB
      });
    }
    else if (diff > 0 && isBigVlan && percent > 100) {
      alerts.info.push({
        type: 'big_increase',
        vlan: vlan.number,
        name: vlan.name || 'بدون اسم',
        point: extractPortFromVlanName(vlan.name),
        from: yesterdayData.mb,
        to: todayData.mb,
        percent: Math.round(percent),
        size: 'big',
        originalSize: yesterdayMB,
        increaseAmount: diff
      });
      console.log(`📈 زيادة كبيرة في كبير: V${vlan.number} (+${percent.toFixed(1)}%)`);
    }
  });

  console.log(`✅ تم تحليل ${analyzedCount} فيلان`);
  console.log(`🎯 ${bigVlansCount} فيلان كبير (3GB+)`);
  console.log(`📊 النتائج: ${alerts.urgent.length} عاجل, ${alerts.warning.length} تحذير, ${alerts.info.length} معلومات`);

  return alerts;
}

/**
 * عرض نتائج التحليل
 * @param {Object} alerts 
 * @param {string} today 
 * @param {string} yesterday 
 */
function showAnalysisResults(alerts, today, yesterday) {
  const container = document.getElementById('monitoringContent');
  if (!container) return;

  const urgentCount = alerts.urgent.length;
  const warningCount = alerts.warning.length;

  let html = `
    <div style="margin-bottom: 20px;">
      <div style="text-align: center;">
        <div style="font-size: 1.4rem; color: var(--primary); font-weight: 700; margin-bottom: 5px;">
          ✅ التحليل مكتمل
        </div>
        <div style="font-size: 0.9rem; color: var(--text-muted);">
          ${yesterday} ← ${today}
        </div>
      </div>
    </div>

    <div style="background: var(--card-bg); border-radius: 15px; padding: 20px; margin-bottom: 20px; border: 2px solid var(--border); box-shadow: var(--shadow-md);">
      <div style="display: flex; justify-content: center; gap: 30px; margin-bottom: 25px;">
        <div style="text-align: center;">
          <div style="font-size: 2.5rem; color: ${urgentCount > 0 ? '#ef4444' : '#10b981'}; font-weight: 800;">${urgentCount}</div>
          <div style="font-size: 0.9rem; color: var(--text-muted);">عاجل</div>
        </div>
        <div style="text-align: center;">
          <div style="font-size: 2.5rem; color: ${warningCount > 0 ? '#f59e0b' : 'var(--primary)'}; font-weight: 800;">${warningCount}</div>
          <div style="font-size: 0.9rem; color: var(--text-muted);">تحذير</div>
        </div>
      </div>

      ${urgentCount > 0 ? `
        <button onclick="copyUrgentFast('${today}')"
                style="width: 100%; padding: 16px; background: linear-gradient(135deg, #ef4444 0%, #dc2626 100%); color: white; border: none; border-radius: 12px; font-weight: 800; font-size: 1.1rem; display: flex; align-items: center; justify-content: center; gap: 12px; margin-bottom: 15px; cursor: pointer;">
          <span style="font-size: 1.4rem;">🚨</span>
          <span>نسخ ${urgentCount} مشكلة عاجلة</span>
        </button>
        <div style="text-align: center; font-size: 0.85rem; color: #fca5a5; margin-bottom: 20px;">
          للواتساب/تيليجرام - ينسخ فوراً
        </div>
      ` : `
        <div style="background: rgba(16, 185, 129, 0.1); padding: 15px; border-radius: 10px; text-align: center; margin-bottom: 20px; border: 1px solid rgba(16, 185, 129, 0.3);">
          <div style="font-size: 2rem; margin-bottom: 10px;">✅</div>
          <div style="font-weight: 600; color: #10b981;">لا توجد مشاكل عاجلة</div>
        </div>
      `}

      <button onclick="generateSimpleReport('${today}')"
              style="width: 100%; padding: 14px; background: var(--primary); color: white; border: none; border-radius: 10px; font-weight: 700; font-size: 1rem; margin-bottom: 10px;">
        📋 التقرير الكامل
      </button>

      <button onclick="showAlertDetails('${today}')"
              style="width: 100%; padding: 12px; background: transparent; color: var(--primary); border: 1px solid var(--primary); border-radius: 10px; font-weight: 600; font-size: 0.95rem;">
        👁️ عرض كل التفاصيل
      </button>
    </div>

    <div style="text-align: center; margin-top: 10px;">
      <button onclick="analyzeToday()"
              style="padding: 12px 30px; background: var(--success); color: white; border: none; border-radius: 10px; font-weight: 700; font-size: 1rem;">
        🔄 تحليل جديد
      </button>
    </div>
  `;

  container.innerHTML = html;
}

/**
 * نافذة تنبيه بسيطة
 * @param {Object} alerts 
 */
function showSimpleAlert(alerts) {
  const urgentCount = alerts.urgent.length;
  const warningCount = alerts.warning.length;

  let message = `📊 نتائج التحليل\n\n`;
  message += `✅ تم تحليل البيانات بنجاح\n\n`;
  message += `📈 الإحصائيات:\n`;
  message += `• 🚨 المشاكل العاجلة: ${urgentCount}\n`;
  message += `• ⚠️ تحتاج متابعة: ${warningCount}\n`;
  message += `• 📊 المعلومات: ${alerts.info.length}\n\n`;

  if (urgentCount > 0) {
    message += `📋 أهم المشاكل:\n`;
    alerts.urgent.slice(0, 2).forEach((alert, index) => {
      message += `${index + 1}. V${alert.vlan}: ${alert.percent}%\n`;
    });
  } else {
    message += `🎉 لا توجد مشاكل عاجلة اليوم\n`;
  }

  message += `\n⏰ الوقت: ${formatTime(alerts.timestamp)}`;

  const overlay = document.createElement('div');
  overlay.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0,0,0,0.7);
    z-index: 9999;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
  `;

  const modal = document.createElement('div');
  modal.style.cssText = `
    background: white;
    border-radius: 15px;
    padding: 25px;
    max-width: 400px;
    width: 100%;
    text-align: center;
    box-shadow: 0 10px 40px rgba(0,0,0,0.3);
    border-top: 5px solid var(--primary);
  `;

  modal.innerHTML = `
    <div style="font-size: 3rem; margin-bottom: 15px; color: ${urgentCount > 0 ? '#ef4444' : '#10b981'}">
      ${urgentCount > 0 ? '🚨' : '✅'}
    </div>
    <div style="font-size: 1.2rem; font-weight: 700; color: var(--text); margin-bottom: 10px;">
      ${urgentCount > 0 ? 'يوجد مشاكل عاجلة' : 'كل شيء على ما يرام'}
    </div>
    <div style="color: var(--text-muted); margin-bottom: 20px; white-space: pre-line; font-size: 0.95rem;">
      ${message}
    </div>
    <button onclick="this.parentElement.parentElement.remove()"
            style="width: 100%; padding: 12px; background: var(--primary); color: white; border: none; border-radius: 10px; font-weight: 700; font-size: 1rem;">
      ✅ فهمت
    </button>
  `;

  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  setTimeout(() => {
    if (overlay.parentElement) {
      overlay.remove();
    }
  }, 8000);
}

/**
 * عرض تفاصيل التحذيرات
 * @param {string} date 
 */
function showAlertDetails(date) {
  console.log("🔍 showAlertDetails called for:", date);

  const alert = alertHistory[date];
  if (!alert) {
    alert("❌ لا توجد بيانات للتاريخ: " + date);
    console.error("❌ alertHistory[date] is undefined for:", date);
    return;
  }

  let details = "";
  details += `📊 تقرير تحليل يوم ${date}\n`;
  details += `⏰ وقت التحليل: ${alert.timestamp ? formatTime(alert.timestamp) : 'غير معروف'}\n`;
  details += "─".repeat(40) + "\n\n";

  if (alert.urgent && alert.urgent.length > 0) {
    details += `🚨 المشاكل العاجلة (${alert.urgent.length}):\n\n`;
    alert.urgent.forEach((item, index) => {
      details += `${index + 1}. V${item.vlan}: ${item.name || 'بدون اسم'}\n`;
      details += `   📍 النقطة: ${item.point || 'عام'}\n`;
      if (item.from !== undefined && item.to !== undefined) {
        details += `   📉 الاستهلاك: ${item.from}MB → ${item.to}MB\n`;
      }
      if (item.percent) {
        details += `   📊 النسبة: ${item.percent}%\n`;
      }
      details += "\n";
    });
    details += "─".repeat(40) + "\n\n";
  }

  if (alert.warning && alert.warning.length > 0) {
    details += `⚠️ تحتاج متابعة (${alert.warning.length}):\n\n`;
    alert.warning.forEach((item, index) => {
      details += `${index + 1}. V${item.vlan}: ${item.name || 'بدون اسم'}\n`;
      details += `   📍 النقطة: ${item.point || 'عام'}\n`;
      if (item.percent) {
        details += `   📉 الانخفاض: ${item.percent}%\n`;
      }
      details += "\n";
    });
    details += "─".repeat(40) + "\n\n";
  }

  if (alert.info && alert.info.length > 0) {
    details += `📈 معلومات إيجابية (${alert.info.length}):\n\n`;
    alert.info.forEach((item, index) => {
      details += `${index + 1}. V${item.vlan}: ${item.name || 'بدون اسم'}\n`;
      details += `   📍 النقطة: ${item.point || 'عام'}\n`;
      if (item.percent) {
        details += `   📈 الزيادة: +${item.percent}%\n`;
      }
      details += "\n";
    });
    details += "─".repeat(40) + "\n\n";
  }

  if ((!alert.urgent || alert.urgent.length === 0) &&
      (!alert.warning || alert.warning.length === 0) &&
      (!alert.info || alert.info.length === 0)) {
    details += "✅ لا توجد مشاكل أو تغييرات مهمة في هذا اليوم\n\n";
  }

  details += `📊 ملخص اليوم:\n`;
  details += `• المشاكل العاجلة: ${alert.urgent ? alert.urgent.length : 0}\n`;
  details += `• تحتاج متابعة: ${alert.warning ? alert.warning.length : 0}\n`;
  details += `• تحسينات إيجابية: ${alert.info ? alert.info.length : 0}\n`;
  details += `• تم المقارنة مع: ${alert.comparedWith || 'اليوم السابق'}\n`;

  showCustomAlert(details, `📊 تفاصيل يوم ${date}`);
}

/**
 * نافذة مخصصة للعرض
 * @param {string} message 
 * @param {string} title 
 */
function showCustomAlert(message, title) {
  console.log("📋 عرض النافذة المخصصة");

  const oldOverlay = document.getElementById('customAlertOverlay');
  if (oldOverlay) oldOverlay.remove();

  const overlay = document.createElement('div');
  overlay.id = 'customAlertOverlay';
  overlay.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0,0,0,0.7);
    z-index: 99999;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
    backdrop-filter: blur(5px);
  `;

  const modal = document.createElement('div');
  modal.style.cssText = `
    background: var(--card-bg);
    border-radius: 20px;
    padding: 25px;
    max-width: 500px;
    width: 100%;
    max-height: 80vh;
    overflow-y: auto;
    box-shadow: 0 20px 60px rgba(0,0,0,0.3);
    border: 3px solid var(--primary);
    animation: popIn 0.3s ease;
  `;

  const style = document.createElement('style');
  style.textContent = `
    @keyframes popIn {
      from { opacity: 0; transform: scale(0.9); }
      to { opacity: 1; transform: scale(1); }
    }
  `;
  document.head.appendChild(style);

  modal.innerHTML = `
    <div style="margin-bottom: 20px;">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
        <h3 style="color: var(--primary); margin: 0; font-size: 1.3rem; font-weight: 700;">${title}</h3>
        <button onclick="document.getElementById('customAlertOverlay').remove()"
                style="background: var(--danger); color: white; border: none; border-radius: 50%; width: 35px; height: 35px; font-size: 1.2rem; cursor: pointer; display: flex; align-items: center; justify-content: center;">×</button>
      </div>
      <div style="height: 3px; background: linear-gradient(to right, var(--primary), var(--secondary)); border-radius: 3px;"></div>
    </div>

    <div style="background: rgba(99, 102, 241, 0.05); padding: 20px; border-radius: 15px; margin-bottom: 20px;">
      <div style="white-space: pre-wrap; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; font-size: 0.95rem; line-height: 1.6; text-align: right; direction: rtl;">
        ${message.replace(/\n/g, '<br>')}
      </div>
    </div>

    <div style="display: flex; gap: 15px;">
      <button onclick="copyAlertToClipboard('${message.replace(/'/g, "\\'").replace(/\n/g, '\\n')}')"
              style="flex: 1; padding: 12px; background: var(--primary); color: white; border: none; border-radius: 10px; font-weight: 700; font-size: 1rem; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px;">
        📋 نسخ التقرير
      </button>
      <button onclick="document.getElementById('customAlertOverlay').remove()"
              style="flex: 1; padding: 12px; background: var(--success); color: white; border: none; border-radius: 10px; font-weight: 700; font-size: 1rem; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px;">
        ✅ إغلاق
      </button>
    </div>
  `;

  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  overlay.addEventListener('click', function(e) {
    if (e.target === overlay) {
      overlay.remove();
    }
  });
}

/**
 * نسخ التقرير إلى الحافظة
 * @param {string} text 
 */
function copyAlertToClipboard(text) {
  console.log("📋 نسخ التقرير إلى الحافظة");

  const cleanText = text.replace(/\\n/g, '\n');

  try {
    navigator.clipboard.writeText(cleanText).then(() => {
      showCopySuccess();
    }).catch(err => {
      console.error("❌ خطأ في النسخ:", err);
      copyFallback(cleanText);
    });
  } catch (e) {
    copyFallback(cleanText);
  }
}

/**
 * نسخ احتياطي
 * @param {string} text 
 */
function copyFallback(text) {
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();

  try {
    document.execCommand('copy');
    showCopySuccess();
  } catch (err) {
    alert("❌ تعذر النسخ. حاول يدوياً.");
    console.error("❌ تعذر النسخ:", err);
  }

  document.body.removeChild(textarea);
}

/**
 * رسالة نجاح النسخ
 */
function showCopySuccess() {
  const successMsg = document.createElement('div');
  successMsg.innerHTML = '✅ تم نسخ التقرير!';
  successMsg.style.cssText = `
    position: fixed;
    top: 20px;
    left: 50%;
    transform: translateX(-50%);
    background: var(--success);
    color: white;
    padding: 12px 24px;
    border-radius: 10px;
    font-weight: 700;
    z-index: 100000;
    box-shadow: 0 5px 20px rgba(16, 185, 129, 0.4);
    animation: fadeInOut 2s ease;
  `;

  const style = document.createElement('style');
  style.textContent = `
    @keyframes fadeInOut {
      0% { opacity: 0; transform: translate(-50%, -20px); }
      20% { opacity: 1; transform: translate(-50%, 0); }
      80% { opacity: 1; transform: translate(-50%, 0); }
      100% { opacity: 0; transform: translate(-50(), -20px); }
    }
  `;
  document.head.appendChild(style);

  document.body.appendChild(successMsg);

  setTimeout(() => {
    if (successMsg.parentElement) {
      successMsg.remove();
    }
    if (style.parentElement) {
      style.remove();
    }
  }, 2000);
}

/**
 * توليد تقرير الفني
 * @param {string} date 
 */
function generateSimpleReport(date) {
  console.log("📋 توليد تقرير للتاريخ:", date);

  const alert = alertHistory[date];
  if (!alert) {
    alert("❌ لا توجد بيانات للتاريخ: " + date);
    return;
  }

  let report = "";

  report += `📍 تقرير مهام الصيانة\n`;
  report += `📅 التاريخ: ${date}\n`;
  report += `⏰ وقت التقرير: ${alert.timestamp ? formatTime(alert.timestamp) : 'غير معروف'}\n`;
  report += "─".repeat(35) + "\n\n";

  if (alert.urgent && alert.urgent.length > 0) {
    report += `🚨 الأولوية العالية (${alert.urgent.length}):\n\n`;
    alert.urgent.forEach((item, index) => {
      report += `${index + 1}. V${item.vlan} - ${item.name || 'بدون اسم'}\n`;
      report += `   📍 النقطة: ${item.point || 'عام'}\n`;
      if (item.from !== undefined && item.to !== undefined) {
        report += `   📉 التغيير: ${item.from}MB → ${item.to}MB\n`;
      }
      if (item.percent) {
        report += `   📊 النسبة: ${item.percent}% ${item.type === 'new_float' ? '(أصبح طافياً)' : '(انخفاض مفاجئ)'}\n`;
      }
      report += `\n`;
    });
    report += "─".repeat(35) + "\n\n";
  }

  if (alert.warning && alert.warning.length > 0) {
    report += `⚠️ تحتاج متابعة (${alert.warning.length}):\n\n`;
    alert.warning.forEach((item, index) => {
      report += `${index + 1}. V${item.vlan} - ${item.name || 'بدون اسم'}\n`;
      report += `   📍 النقطة: ${item.point || 'عام'}\n`;
      if (item.percent) {
        report += `   📉 الانخفاض: ${item.percent}%\n`;
      }
      report += `\n`;
    });
    report += "─".repeat(35) + "\n\n";
  }

  if (alert.info && alert.info.length > 0) {
    report += `📈 معلومات إيجابية (${alert.info.length}):\n\n`;
    alert.info.forEach((item, index) => {
      report += `${index + 1}. V${item.vlan} - ${item.name || 'بدون اسم'}\n`;
      report += `   📍 النقطة: ${item.point || 'عام'}\n`;
      if (item.percent) {
        report += `   📈 الزيادة: +${item.percent}%\n`;
      }
      report += `\n`;
    });
    report += "─".repeat(35) + "\n\n";
  }

  if ((!alert.urgent || alert.urgent.length === 0) &&
      (!alert.warning || alert.warning.length === 0)) {
    report += `✅ لا توجد مشاكل مهمة اليوم\n\n`;
  }

  report += `📌 التعليمات:\n`;
  report += `1. ابدأ بالنقاط ذات الأولوية العالية\n`;
  report += `2. تحقق من الكابلات والأجهزة\n`;
  report += `3. سجل وقت الإصلاح\n\n`;

  report += `✅ تم إنشاء التقرير آلياً بواسطة:\n`;
  report += `⚡ نظام تتبع الفيولات\n`;

  try {
    navigator.clipboard.writeText(report).then(() => {
      showReportSuccess(report);
    }).catch(err => {
      console.error("❌ خطأ في النسخ:", err);
      copyReportFallback(report);
    });
  } catch (e) {
    copyReportFallback(report);
  }
}

/**
 * نسخ تقرير احتياطي
 * @param {string} report 
 */
function copyReportFallback(report) {
  const textarea = document.createElement('textarea');
  textarea.value = report;
  document.body.appendChild(textarea);
  textarea.select();

  try {
    document.execCommand('copy');
    showReportSuccess(report);
  } catch (err) {
    alert("❌ تعذر النسخ. سيتم عرض التقرير:");
    showCustomAlert(report, "📋 تقرير الفني (انسخه يدوياً)");
  }

  document.body.removeChild(textarea);
}

/**
 * عرض نجاح التقرير
 * @param {string} report 
 */
function showReportSuccess(report) {
  const preview = report.length > 150 ? report.substring(0, 150) + "..." : report;

  const overlay = document.createElement('div');
  overlay.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0,0,0,0.8);
    z-index: 99999;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
  `;

  const modal = document.createElement('div');
  modal.style.cssText = `
    background: white;
    border-radius: 20px;
    padding: 25px;
    max-width: 450px;
    width: 100%;
    text-align: center;
    box-shadow: 0 20px 50px rgba(0,0,0,0.4);
    border: 3px solid var(--success);
  `;

  modal.innerHTML = `
    <div style="font-size: 4rem; margin-bottom: 15px; color: var(--success);">✅</div>
    <div style="font-size: 1.3rem; font-weight: 700; color: var(--text); margin-bottom: 10px;">
      تم نسخ تقرير الفني
    </div>
    <div style="color: var(--text-muted); margin-bottom: 20px; font-size: 0.95rem;">
      جاهز للمشاركة عبر واتساب أو تيليجرام
    </div>

    <div style="background: #f8fafc; padding: 15px; border-radius: 10px; margin-bottom: 20px; border: 1px solid #e2e8f0; text-align: right; direction: rtl;">
      <div style="font-weight: 600; color: var(--primary); margin-bottom: 8px;">معاينة:</div>
      <div style="font-size: 0.9rem; color: #64748b; white-space: pre-wrap; max-height: 100px; overflow-y: auto;">
        ${preview.replace(/\n/g, '<br>')}
      </div>
    </div>

    <div style="display: flex; gap: 15px;">
      <button onclick="document.getElementById('customAlertOverlay') ? document.getElementById('customAlertOverlay').remove() : null; this.parentElement.parentElement.parentElement.remove()"
              style="flex: 1; padding: 12px; background: var(--success); color: white; border: none; border-radius: 10px; font-weight: 700; font-size: 1rem; cursor: pointer;">
        ✅ تم الإرسال
      </button>
      <button onclick="showCustomAlert('${report.replace(/'/g, "\\'").replace(/\n/g, '\\n')}', '📋 تقرير الفني الكامل')"
              style="flex: 1; padding: 12px; background: var(--primary); color: white; border: none; border-radius: 10px; font-weight: 700; font-size: 1rem; cursor: pointer;">
        👁️ معاينة كاملة
      </button>
    </div>
  `;

  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  overlay.addEventListener('click', function(e) {
    if (e.target === overlay) {
      overlay.remove();
    }
  });
}

/**
 * نسخ سريع للمشاكل العاجلة
 * @param {string} date 
 */
function copyUrgentFast(date) {
  const alert = alertHistory[date];
  if (!alert || !alert.urgent || alert.urgent.length === 0) {
    alert("⚠️ لا توجد مشاكل عاجلة لنسخها");
    return;
  }

  const bigUrgent = alert.urgent.filter(item => item.size === 'big');

  if (bigUrgent.length === 0) {
    alert("⚠️ لا توجد مشاكل عاجلة في الفيولات الكبار");
    return;
  }

  let report = `🚨 مشاكل الفيولات الكبار (3GB+) - ${date}\n\n`;

  bigUrgent.forEach((item, index) => {
    report += `${index + 1}. V${item.vlan}`;

    if (item.name && item.name.trim()) {
      let shortName = item.name;
      shortName = shortName.replace(/E\d+/g, '')
                          .replace(/PE\d+/gi, '')
                          .replace(/kt/gi, '')
                          .trim();

      if (shortName.length > 15) {
        shortName = shortName.substring(0, 12) + '...';
      }

      if (shortName) {
        report += ` (${shortName})`;
      }
    }

    if (item.type === 'new_float_big') {
      report += ` 💀`;
    } else {
      report += ` 🔴↓`;
    }

    if (item.from !== undefined && item.to !== undefined) {
      const fromGB = (item.from / 1024).toFixed(1);
      const toGB = (item.to / 1024).toFixed(1);
      report += ` ${fromGB}GB → ${toGB}GB`;
    }

    if (item.type !== 'new_float_big' && item.percent) {
      report += ` (${item.percent}%)`;
    }

    if (item.point && item.point !== 'عام') {
      report += ` | ${item.point}`;
    }

    if (item.dropAmount) {
      const dropGB = (item.dropAmount / 1024).toFixed(1);
      report += ` 🔻${dropGB}GB`;
    }

    report += `\n`;
  });

  const totalBigVlans = Object.values(networks[currentNetworkId].vlanData).filter(vlan => {
    const data = vlan.days[date];
    return data && data.mb >= 3000;
  }).length;

  report += `\n📊 إحصائيات الكبار:\n`;
  report += `• الفيولات الكبار الكلية: ${totalBigVlans}\n`;
  report += `• المصابين: ${bigUrgent.length} (${((bigUrgent.length / totalBigVlans) * 100).toFixed(1)}%)\n`;
  report += `• نوع المشاكل:\n`;

  const floatCount = bigUrgent.filter(item => item.type === 'new_float_big').length;
  const dropCount = bigUrgent.filter(item => item.type === 'big_drop_critical').length;

  if (floatCount > 0) report += `  - أصبحوا طافيين: ${floatCount}\n`;
  if (dropCount > 0) report += `  - انخفاض شديد: ${dropCount}\n`;

  report += `\n⏰ ${formatTime(new Date())}\n`;
  report += `📍 نظام تتبع الفيولات - مراقبة الكبار`;

  copyFastToClipboard(report);
}

/**
 * نسخ سريع مباشر
 * @param {string} text 
 */
function copyFastToClipboard(text) {
  const originalButtons = document.querySelectorAll('button[onclick*="copyUrgentFast"]');
  originalButtons.forEach(btn => {
    const originalHTML = btn.innerHTML;
    btn.innerHTML = '<span style="font-size: 1.2rem;">⏳</span> جاري النسخ...';
    btn.disabled = true;
    btn.style.background = '#f59e0b';

    setTimeout(() => {
      btn.innerHTML = originalHTML;
      btn.disabled = false;
      btn.style.background = 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)';
    }, 3000);
  });

  try {
    navigator.clipboard.writeText(text).then(() => {
      showQuickSuccess();
    }).catch(err => {
      console.error("❌ خطأ في النسخ:", err);
      copyFallbackFast(text);
    });
  } catch (e) {
    copyFallbackFast(text);
  }
}

/**
 * نسخ احتياطي سريع
 * @param {string} text 
 */
function copyFallbackFast(text) {
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand('copy');
  document.body.removeChild(textarea);
  showQuickSuccess();
}

/**
 * رسالة نجاح سريعة
 */
function showQuickSuccess() {
  const successMsg = document.createElement('div');
  successMsg.innerHTML = `
    <div style="display: flex; align-items: center; gap: 10px;">
      <div style="font-size: 1.5rem;">✅</div>
      <div>
        <div style="font-weight: 700; font-size: 1rem;">تم النسخ!</div>
        <div style="font-size: 0.8rem; opacity: 0.9;">جاهز للصق في الواتساب</div>
      </div>
    </div>
  `;

  successMsg.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    background: #10b981;
    color: white;
    padding: 15px 20px;
    border-radius: 12px;
    z-index: 100000;
    box-shadow: 0 6px 25px rgba(16, 185, 129, 0.4);
    animation: slideInRight 0.3s ease, slideOutRight 0.3s ease 2s forwards;
    max-width: 250px;
    border-left: 4px solid #059669;
  `;

  const style = document.createElement('style');
  style.textContent = `
    @keyframes slideInRight {
      from { transform: translateX(100%); opacity: 0; }
      to { transform: translateX(0); opacity: 1; }
    }
    @keyframes slideOutRight {
      from { transform: translateX(0); opacity: 1; }
      to { transform: translateX(100%); opacity: 0; }
    }
  `;
  document.head.appendChild(style);

  document.body.appendChild(successMsg);

  setTimeout(() => {
    if (successMsg.parentElement) {
      successMsg.remove();
    }
    if (style.parentElement) {
      style.remove();
    }
  }, 4500);
}

/**
 * عرض السجل التاريخي
 */
function showAlertHistory() {
  const dates = Object.keys(alertHistory).sort();
  
  if (dates.length === 0) {
    alert('📜 لا يوجد سجل تحليلات');
    return;
  }

  let html = `<div style="max-height: 60vh; overflow-y: auto;">`;
  html += `<h3 style="color: var(--primary); margin-bottom: 15px;">📜 سجل التحليلات (${dates.length} يوم)</h3>`;
  
  dates.reverse().forEach(date => {
    const alert = alertHistory[date];
    const totalAlerts = (alert.urgent?.length || 0) + (alert.warning?.length || 0);
    
    html += `
      <div style="background: var(--card-bg); border-radius: 10px; padding: 15px; margin-bottom: 10px; border: 1px solid var(--border);">
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <div>
            <div style="font-weight: 700; color: var(--text);">${date}</div>
            <div style="font-size: 0.85rem; color: var(--text-muted);">${formatTime(alert.timestamp)}</div>
          </div>
          <div style="display: flex; gap: 5px;">
            ${alert.urgent?.length > 0 ? `<span style="background: #ef4444; color: white; padding: 2px 8px; border-radius: 10px; font-size: 0.75rem;">${alert.urgent.length} 🚨</span>` : ''}
            ${alert.warning?.length > 0 ? `<span style="background: #f59e0b; color: white; padding: 2px 8px; border-radius: 10px; font-size: 0.75rem;">${alert.warning.length} ⚠️</span>` : ''}
            ${totalAlerts === 0 ? '<span style="background: #10b981; color: white; padding: 2px 8px; border-radius: 10px; font-size: 0.75rem;">✅ جيد</span>' : ''}
          </div>
        </div>
        <button onclick="showAlertDetails('${date}')" style="margin-top: 10px; width: 100%; padding: 8px; background: var(--primary); color: white; border: none; border-radius: 6px; font-size: 0.85rem; cursor: pointer;">
          👁️ عرض التفاصيل
        </button>
      </div>
    `;
  });
  
  html += `</div>`;

  showCustomAlert(html, '📜 السجل التاريخي');
}

// بدء التطبيق عند تحميل الصفحة
document.addEventListener('DOMContentLoaded', init);

// أحداث إضافية
document.addEventListener('focusin', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
    document.body.style.overflow = 'hidden';
  }
});

document.addEventListener('focusout', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
    document.body.style.overflow = 'auto';
  }
});

window.addEventListener('scroll', () => {
  if (isOnlineSectionVisible && window.scrollY > 100) {
    toggleOnlineSection();
  }
});
