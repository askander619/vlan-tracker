/**
 * ui.js - إدارة واجهة المستخدم والتفاعل
 * ===================================
 */

// المتغيرات العامة للواجهة
let currentSort = 'number';
let sortAscending = true;
let currentFilterPort = 'الكل';
let isOnlineSectionVisible = false;
let zoomLevel = 1;

/**
 * تهيئة الواجهة
 */
function initUI() {
  setToday();
  loadTheme();
  updateNetworkTabs();
  updateUI();
  initZoomSystem();
  
  // إعداد أحداث الأزرار
  const menuBtn = document.getElementById('menuBtn');
  const onlineBtn = document.getElementById('onlineBtn');
  const fabBtn = document.getElementById('fabBtn');

  if (menuBtn) menuBtn.addEventListener('click', toggleMenu);
  if (onlineBtn) onlineBtn.addEventListener('click', toggleOnlineSection);
  if (fabBtn) fabBtn.addEventListener('click', toggleOnlineSection);

  // تحميل البيانات الأونلاين عند البدء
  loadOnlineByNetwork('R1');
  updateSortButtons();

  // إضافة زر فرز الإجمالي
  setTimeout(addTotalSortButton, 500);

  // فحص حالة المراقبة
  setTimeout(() => {
    const statusEl = document.getElementById('systemStatus');
    if (statusEl) {
      const network = networks[currentNetworkId];
      if (network && network.dates.length >= 2) {
        statusEl.innerHTML = `<span style="color: var(--success);">✅ جاهز للتحليل (${network.dates.length} يوم محفوظ)</span>`;
      } else {
        statusEl.innerHTML = `<span style="color: var(--warning);">⚠️ تحتاج إلى يومين على الأقل (${network ? network.dates.length : 0} يوم محفوظ)</span>`;
      }
    }
  }, 1000);

  // إنشاء نافذة المقارنة إذا لم تكن موجودة
  if (!document.getElementById('comparisonPopup')) {
    createComparisonPopup();
  }
}

/**
 * إنشاء نافذة المقارنة
 */
function createComparisonPopup() {
  const popupHTML = `
    <div id="comparisonPopup" class="comparison-popup">
      <button class="comparison-popup-close" onclick="hideComparisonPopup()">×</button>
      <div class="comparison-popup-content">
        <div class="comparison-popup-title">📊 مقارنة الاستهلاك</div>
        <div id="comparisonDetails" class="comparison-popup-details"></div>
      </div>
    </div>
    <button id="showComparisonsBtn" class="show-comparisons-btn" onclick="showAllComparisons()">📈</button>
  `;
  document.body.insertAdjacentHTML('beforeend', popupHTML);
}

/**
 * عرض تبويب معين
 * @param {string} tabName 
 */
function showTab(tabName) {
  // إخفاء جميع التبويبات
  document.querySelectorAll('.tab-content').forEach(tab => {
    tab.classList.remove('active');
  });

  // إزالة حالة النشط من جميع عناصر التنقل
  document.querySelectorAll('.nav-item').forEach(item => {
    item.classList.remove('active');
  });

  // إظهار التبويب المطلوب
  const tabEl = document.getElementById(tabName + '-tab');
  if (tabEl) tabEl.classList.add('active');

  // تفعيل زر التنقل المقابل
  const activeBtn = Array.from(document.querySelectorAll('.nav-item')).find(btn =>
    btn.getAttribute('onclick') && btn.getAttribute('onclick').includes(`'${tabName}'`)
  );
  if (activeBtn) activeBtn.classList.add('active');

  // تحديث المحتوى حسب التبويب
  switch(tabName) {
    case 'summary':
      updateStats();
      break;
    case 'all':
      updateAllTable();
      break;
    case 'weak':
      updateWeakTable();
      break;
    case 'monitoring':
      updateMonitoringTab();
      break;
    case 'days':
      updateDaysList();
      break;
    case 'backup':
      updateBackupStatus();
      break;
  }
}

/**
 * تبديل عرض القائمة
 */
function toggleMenu() {
  // إزالة القائمة القديمة إذا كانت موجودة
  const oldMenu = document.querySelector('div[style*="position: fixed"][style*="top: 56px"]');
  if (oldMenu) {
    oldMenu.remove();
    return;
  }

  // إنشاء قائمة منبثقة
  const menu = document.createElement('div');
  menu.style.cssText = `
    position: fixed;
    top: 56px;
    right: 16px;
    background: var(--card-bg);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-lg);
    padding: 12px;
    z-index: 1000;
    border: 1px solid var(--border);
    min-width: 200px;
  `;

  menu.innerHTML = `
    <div style="padding: 8px 0; border-bottom: 1px solid var(--border); font-weight: 600; color: var(--primary);">
      ⚙️ قائمة الإعدادات
    </div>
    <button onclick="changeTheme('light')" style="width: 100%; padding: 10px; margin: 4px 0; border-radius: var(--radius-sm); border: none; background: var(--bg); color: var(--text); text-align: right; font-weight: 500;">🎨 الوضع الفاتح</button>
    <button onclick="changeTheme('dark')" style="width: 100%; padding: 10px; margin: 4px 0; border-radius: var(--radius-sm); border: none; background: var(--bg); color: var(--text); text-align: right; font-weight: 500;">🌙 الوضع الليلي</button>
    <button onclick="changeTheme('blue')" style="width: 100%; padding: 10px; margin: 4px 0; border-radius: var(--radius-sm); border: none; background: var(--bg); color: var(--text); text-align: right; font-weight: 500;">🔵 الوضع الأزرق</button>
    <button onclick="changeTheme('green')" style="width: 100%; padding: 10px; margin: 4px 0; border-radius: var(--radius-sm); border: none; background: var(--bg); color: var(--text); text-align: right; font-weight: 500;">🟢 الوضع الأخضر</button>
  `;

  menu.addEventListener('click', function(e) {
    e.stopPropagation();
  });

  document.body.appendChild(menu);

  // إغلاق القائمة عند النقر خارجها
  setTimeout(() => {
    document.addEventListener('click', function closeMenu(e) {
      if (!menu.contains(e.target) && e.target.id !== 'menuBtn') {
        menu.remove();
        document.removeEventListener('click', closeMenu);
      }
    });
  }, 100);
}

/**
 * تبديل الشبكة
 * @param {string} networkId 
 */
function switchNetwork(networkId) {
  currentNetworkId = networkId;

  document.querySelectorAll('.network-tab').forEach(tab => {
    tab.classList.remove('active');
  });
  
  if (event && event.target) {
    event.target.classList.add('active');
  }

  const currentNetNameEl = document.getElementById('currentNetName');
  const onlineNetSelect = document.getElementById('onlineNetSelect');
  
  if (currentNetNameEl) currentNetNameEl.textContent = networks[networkId].name;
  if (onlineNetSelect) onlineNetSelect.value = networks[networkId].name;

  updateUI();

  const networkName = networks[networkId].name;
  alert(`✅ تم التبديل إلى شبكة: ${networkName}`);

  saveToStorage();
}

/**
 * تحديث الواجهة بالكامل
 */
function updateUI() {
  const network = networks[currentNetworkId];
  
  const currentNetNameEl = document.getElementById('currentNetName');
  if (currentNetNameEl) currentNetNameEl.textContent = network.name;
  
  updateStats();
  updateAllTable();
  updateWeakTable();
  updateDaysList();
  updateBackupStatus();
}

/**
 * تحديث الإحصائيات
 */
function updateStats() {
  const network = networks[currentNetworkId];
  
  const statsDaysEl = document.getElementById('stats-days');
  const statsTotalEl = document.getElementById('stats-total');
  const statsWeakEl = document.getElementById('stats-weak');
  
  if (statsDaysEl) statsDaysEl.textContent = network.dates.length;
  if (statsTotalEl) statsTotalEl.textContent = Object.keys(network.vlanData).length;
  
  const lastDate = network.dates[0];
  const weakToday = lastDate ? (network.dailyReports[lastDate]?.weak?.length || 0) : 0;
  if (statsWeakEl) statsWeakEl.textContent = weakToday;
}

/**
 * تعيين تاريخ اليوم
 */
function setToday() {
  const today = new Date().toISOString().split('T')[0];
  const reportDateEl = document.getElementById('reportDate');
  if (reportDateEl) reportDateEl.value = today;
}

/**
 * مسح الحقول
 */
function clearFields() {
  const fullReportEl = document.getElementById('fullReport');
  if (fullReportEl) fullReportEl.value = '';
}

/**
 * الحصول على فئة الخلية حسب المستوى
 * @param {string} level 
 * @returns {string}
 */
function getCellClass(level) {
  if (level === '❌' || level === '🔴') return 'cell-zero';
  if (level === '🟠' || level === '🟧' || level === '🟡') return 'cell-low';
  if (level === '🟢' || level === '🟩' || level === '✅') return 'cell-normal';
  if (level === '🟣' || level === '🟪' || level === '🟦' || level === '🔵') return 'cell-high';
  return '';
}

/**
 * حساب الإجمالي بالـ GB
 * @param {Object} vlan 
 * @returns {string}
 */
function calculateTotalGB(vlan) {
  if (!vlan || !vlan.days) return '0.00';
  let totalMB = 0;
  Object.values(vlan.days).forEach(day => {
    totalMB += day.mb || 0;
  });
  return (totalMB / 1024).toFixed(2);
}

/**
 * استخراج النقطة من اسم الفيلان
 * @param {string} vlanName 
 * @returns {string}
 */
function extractPortFromVlanName(vlanName) {
  if (!vlanName) return 'عام';

  const portMatch = vlanName.match(/E(\d+)/i);
  if (portMatch) {
    return `E${portMatch[1]}`;
  }

  const etherMatch = vlanName.match(/ether(\d+)/i);
  if (etherMatch) {
    return `E${etherMatch[1]}`;
  }

  return 'عام';
}

/**
 * الحصول على جميع النقاط
 * @returns {Array}
 */
function getAllPorts() {
  const network = networks[currentNetworkId];
  const ports = new Set(['الكل']);

  Object.values(network.vlanData).forEach(vlan => {
    const port = extractPortFromVlanName(vlan.name);
    if (port && port !== 'عام') {
      ports.add(port);
    }
  });

  return Array.from(ports).sort((a, b) => {
    if (a === 'الكل') return -1;
    if (b === 'الكل') return 1;
    const numA = parseInt(a.replace('E', ''));
    const numB = parseInt(b.replace('E', ''));
    return numA - numB;
  });
}

/**
 * فلترة حسب النقطة
 * @param {string} port 
 */
function filterByPort(port) {
  currentFilterPort = port;
  updateAllTable();
}

/**
 * الحصول على الفيلانات المصفاة
 * @returns {Array}
 */
function getFilteredVlans() {
  const network = networks[currentNetworkId];
  let vlansArray = Object.values(network.vlanData);

  if (currentFilterPort !== 'الكل') {
    vlansArray = vlansArray.filter(vlan => {
      const vlanPort = extractPortFromVlanName(vlan.name);
      return vlanPort === currentFilterPort;
    });
  }

  return vlansArray;
}

/**
 * تهيئة نظام الزوم
 */
function initZoomSystem() {
  const body = document.getElementById('theme-root');
  const container = document.querySelector('#all-tab .card');
  if (!container) return;

  const table = container.querySelector('table');
  if (!table) return;

  let initialDist = 0;
  let baseZoom = 1;

  container.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) {
      initialDist = Math.hypot(
        e.touches[0].pageX - e.touches[1].pageX,
        e.touches[0].pageY - e.touches[1].pageY
      );
      baseZoom = zoomLevel;
    }
  });

  container.addEventListener('touchmove', (e) => {
    if (e.touches.length === 2 && initialDist > 0) {
      e.preventDefault();
      let currentDist = Math.hypot(
        e.touches[0].pageX - e.touches[1].pageX,
        e.touches[0].pageY - e.touches[1].pageY
      );
      applyZoom(baseZoom * (currentDist / initialDist), table, container);
    }
  }, { passive: false });

  container.addEventListener('touchend', () => {
    initialDist = 0;
  });
}

/**
 * تطبيق الزوم
 * @param {number} level 
 * @param {HTMLElement} table 
 * @param {HTMLElement} container 
 */
function applyZoom(level, table, container) {
  zoomLevel = Math.min(Math.max(0.4, level), 2.2);
  table.style.transform = `scale(${zoomLevel})`;
  container.style.height = (table.offsetHeight * zoomLevel) + "px";
}

/**
 * إعادة تعيين الزوم
 */
function resetZoom() {
  zoomLevel = 1;
  const container = document.querySelector('#all-tab .card');
  const table = container ? container.querySelector('table') : null;

  if (table && container) {
    table.style.transform = 'scale(1)';
    container.style.height = 'auto';
  }

  document.body.classList.remove('reading-mode-active');
  const zoomNotice = document.getElementById('zoom-notice');
  if (zoomNotice) zoomNotice.style.display = 'none';
}

/**
 * إظهار الإشعار
 * @param {string} title 
 * @param {string} body 
 * @param {string} time 
 * @param {boolean} isError 
 */
function showNotification(title, body, time, isError = false) {
  const notif = document.getElementById('notification');
  const notifTitle = document.getElementById('notifTitle');
  const notifBody = document.getElementById('notifBody');
  const notifTime = document.getElementById('notifTime');

  if (!notif) return;

  if (notifTitle) notifTitle.textContent = title;
  if (notifBody) notifBody.textContent = body;
  if (notifTime) {
    notifTime.innerHTML = `${time} <span style="font-size: 10px; opacity: 0.7;">اضغط للإغلاق ✕</span>`;
  }

  if (isError) {
    notif.classList.add('error');
  } else {
    notif.classList.remove('error');
  }

  notif.classList.add('show');

  setTimeout(() => {
    closeNotification();
  }, 8000);
}

/**
 * إغلاق الإشعار
 */
function closeNotification() {
  const notif = document.getElementById('notification');
  if (notif) notif.classList.remove('show');
}

/**
 * إخفاء نافذة المقارنة
 */
function hideComparisonPopup() {
  const popup = document.getElementById('comparisonPopup');
  const overlay = document.getElementById('comparisonOverlay');

  if (popup) popup.classList.remove('show');
  if (overlay) overlay.remove();
}

/**
 * إظهار نافذة المقارنة
 * @param {string} vlanId 
 * @param {string} currentDate 
 * @param {string} previousDate 
 * @param {number} diffValue 
 * @param {number} percentage 
 * @param {string} direction 
 */
function showComparisonInfo(vlanId, currentDate, previousDate, diffValue, percentage, direction) {
  const network = networks[currentNetworkId];
  const vlan = network.vlanData[vlanId];
  const currentDateShort = formatDateShort(currentDate);
  const previousDateShort = formatDateShort(previousDate);

  const popup = document.getElementById('comparisonPopup');
  const details = document.getElementById('comparisonDetails');

  if (!popup || !details) return;

  let html = `
    <div style="margin-bottom: 15px;">
      <span style="color: ${direction === 'up' ? '#10b981' : '#ef4444'}; font-weight: 700;">
        ${direction === 'up' ? '↑ زيادة' : '↓ انخفاض'}
      </span>
      <div style="font-size: 2rem; font-weight: 800; margin: 10px 0;">
        ${diffValue} MB
      </div>
      <div style="color: var(--text-muted); font-size: 0.9rem;">
        ${percentage}%
      </div>
    </div>
    <div>
      <strong>V${vlanId}</strong><br>
      ${vlan ? vlan.name : 'غير معروف'}
    </div>
    <div style="margin-top: 15px; background: rgba(99, 102, 241, 0.1); padding: 10px; border-radius: 8px;">
      <div>📅 ${currentDateShort} → ${previousDateShort}</div>
      <div style="font-size: 0.8rem; color: var(--text-muted);">
        ${direction === 'up' ? 'زيادة في الاستهلاك' : 'انخفاض في الاستهلاك'}
      </div>
    </div>
  `;

  details.innerHTML = html;
  popup.classList.add('show');

  // طبقة خلفية
  const overlay = document.createElement('div');
  overlay.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0,0,0,0.5);
    z-index: 9999;
  `;
  overlay.id = 'comparisonOverlay';
  overlay.onclick = hideComparisonPopup;
  document.body.appendChild(overlay);
}

/**
 * عرض جميع المقارنات
 */
function showAllComparisons() {
  const network = networks[currentNetworkId];
  const sortedDates = [...network.dates].sort((a, b) => new Date(a) - new Date(b));

  if (sortedDates.length < 2) {
    alert('⚠️ تحتاج إلى يومين على الأقل للمقارنة');
    return;
  }

  let increased = 0;
  let decreased = 0;

  Object.values(network.vlanData).forEach(vlan => {
    for (let i = 1; i < sortedDates.length; i++) {
      const currentDate = sortedDates[i];
      const previousDate = sortedDates[i - 1];

      const currentData = vlan.days[currentDate];
      const previousData = vlan.days[previousDate];

      if (currentData && previousData) {
        const diff = currentData.mb - previousData.mb;

        if (Math.abs(diff) >= 1) {
          if (diff > 0) {
            increased++;
          } else {
            decreased++;
          }
        }
      }
    }
  });

  const popup = document.getElementById('comparisonPopup');
  const details = document.getElementById('comparisonDetails');

  if (!popup || !details) return;

  details.innerHTML = `
    <div class="comparison-popup-title">📈 إحصائيات المقارنة</div>
    <div style="text-align: center; margin-bottom: 20px;">
      <div style="font-size: 0.9rem; color: var(--text-muted);">
        ${sortedDates.length} يوم محفوظ
      </div>
    </div>

    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 20px;">
      <div style="background: rgba(16, 185, 129, 0.1); padding: 10px; border-radius: 10px;">
        <div style="color: #10b981; font-weight: 700; font-size: 1.5rem;">${increased}</div>
        <div style="font-size: 0.8rem; color: var(--text-muted);">زيادات</div>
      </div>
      <div style="background: rgba(239, 68, 68, 0.1); padding: 10px; border-radius: 10px;">
        <div style="color: #ef4444; font-weight: 700; font-size: 1.5rem;">${decreased}</div>
        <div style="font-size: 0.8rem; color: var(--text-muted);">انخفاضات</div>
      </div>
    </div>

    <div style="text-align: right; font-size: 0.85rem;">
      <div>المقارنة بين كل يوم واليوم السابق له</div>
      <div style="color: var(--text-muted); font-size: 0.8rem; margin-top: 10px;">
        سهم أخضر = زيادة عن اليوم السابق<br>
        سهم أحمر = انخفاض عن اليوم السابق
      </div>
    </div>
  `;

  popup.classList.add('show');

  const overlay = document.createElement('div');
  overlay.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0,0,0,0.5);
    z-index: 9999;
  `;
  overlay.id = 'comparisonOverlay';
  overlay.onclick = hideComparisonPopup;
  document.body.appendChild(overlay);
}

/**
 * الحصول على مقارنة الاستهلاك
 * @param {string} vlanId 
 * @param {string} date 
 * @returns {string}
 */
function getConsumptionComparison(vlanId, date) {
  const network = networks[currentNetworkId];
  const sortedDates = [...network.dates].sort((a, b) => new Date(a) - new Date(b));
  const dateIndex = sortedDates.indexOf(date);

  if (dateIndex <= 0) return '';

  const currentDayData = network.vlanData[vlanId]?.days[date];
  const previousDate = sortedDates[dateIndex - 1];
  const previousDayData = network.vlanData[vlanId]?.days[previousDate];

  if (!currentDayData || !previousDayData) return '';

  const currentMB = currentDayData.mb || 0;
  const previousMB = previousDayData.mb || 0;
  const difference = currentMB - previousMB;

  if (Math.abs(difference) < 1) return '';

  const percentage = previousMB > 0 ? ((Math.abs(difference) / previousMB) * 100).toFixed(1) : '100';

  if (difference > 0) {
    return `<span class="comparison-arrow-up" onclick="showComparisonInfo(${vlanId}, '${date}', '${previousDate}', ${difference.toFixed(1)}, ${percentage}, 'up')">↑</span>`;
  } else {
    return `<span class="comparison-arrow-down" onclick="showComparisonInfo(${vlanId}, '${date}', '${previousDate}', ${Math.abs(difference).toFixed(1)}, ${percentage}, 'down')">↓</span>`;
  }
}

/**
 * تحديث أزرار الفرز
 */
function updateSortButtons() {
  const buttons = [
    { id: 'sortNumberBtn', type: 'number', icon: '🔢', label: 'رقم' },
    { id: 'sortNameBtn', type: 'name', icon: '🏷️', label: 'اسم' },
    { id: 'sortConsumptionBtn', type: 'consumption', icon: '📊', label: 'سحب' },
    { id: 'sortWeakBtn', type: 'weakDays', icon: '❌', label: 'طافيات' }
  ];

  buttons.forEach(btn => {
    const button = document.getElementById(btn.id);
    if (!button) return;

    if (btn.type === currentSort) {
      button.classList.add('active');
      button.style.background = 'var(--primary)';
      button.style.color = 'white';
      button.style.border = 'none';
      button.innerHTML = `${btn.icon} ${btn.label} ${sortAscending ? '⬆️' : '⬇️'}`;
    } else {
      button.classList.remove('active');
      button.style.background = 'var(--card-bg)';
      button.style.color = 'var(--text)';
      button.style.border = '1px solid var(--border)';
      button.innerHTML = `${btn.icon} ${btn.label}`;
    }
  });

  const totalBtn = document.getElementById('sortTotalBtn');
  if (totalBtn) {
    if (currentSort === 'total') {
      totalBtn.classList.add('active');
      totalBtn.style.background = 'var(--primary)';
      totalBtn.style.color = 'white';
      totalBtn.style.border = 'none';
      totalBtn.innerHTML = `<span class="sort-tab-icon">∑</span> الإجمالي ${sortAscending ? '⬆️' : '⬇️'}`;
    } else {
      totalBtn.classList.remove('active');
      totalBtn.style.background = 'var(--card-bg)';
      totalBtn.style.color = 'var(--text)';
      totalBtn.style.border = '1px solid var(--border)';
      totalBtn.innerHTML = '<span class="sort-tab-icon">∑</span> الإجمالي';
    }
  }
}

/**
 * إضافة زر فرز الإجمالي
 */
function addTotalSortButton() {
  const sortTabsContainer = document.querySelector('.sort-tabs-container');
  if (!sortTabsContainer) return;

  const existingTotalBtn = document.getElementById('sortTotalBtn');
  if (!existingTotalBtn) {
    const totalBtn = document.createElement('button');
    totalBtn.className = 'sort-tab';
    totalBtn.id = 'sortTotalBtn';
    totalBtn.innerHTML = '<span class="sort-tab-icon">∑</span><span>الإجمالي</span>';
    totalBtn.onclick = function() {
      sortAllTable('total');
    };

    const excelBtn = sortTabsContainer.querySelector('button[onclick*="exportAllToExcel"]');
    if (excelBtn) {
      sortTabsContainer.insertBefore(totalBtn, excelBtn);
    } else {
      sortTabsContainer.appendChild(totalBtn);
    }
  }
}

/**
 * فرز جدول الكل
 * @param {string} sortType 
 */
function sortAllTable(sortType) {
  const network = networks[currentNetworkId];
  const vlansArray = getFilteredVlans();

  if (vlansArray.length === 0) return;

  switch(sortType) {
    case 'number':
      if (currentSort === 'number' && sortAscending) {
        vlansArray.sort((a, b) => b.number - a.number);
        sortAscending = false;
      } else {
        vlansArray.sort((a, b) => a.number - b.number);
        sortAscending = true;
      }
      currentSort = 'number';
      break;

    case 'name':
      if (currentSort === 'name' && sortAscending) {
        vlansArray.sort((a, b) => b.name.localeCompare(a.name, 'ar'));
        sortAscending = false;
      } else {
        vlansArray.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
        sortAscending = true;
      }
      currentSort = 'name';
      break;

    case 'consumption':
      if (currentSort === 'consumption' && sortAscending) {
        vlansArray.sort((a, b) => {
          const today = network.dates[0];
          const aMb = a.days[today]?.mb || 0;
          const bMb = b.days[today]?.mb || 0;
          return aMb - bMb;
        });
        sortAscending = false;
      } else {
        vlansArray.sort((a, b) => {
          const today = network.dates[0];
          const aMb = a.days[today]?.mb || 0;
          const bMb = b.days[today]?.mb || 0;
          return bMb - aMb;
        });
        sortAscending = true;
      }
      currentSort = 'consumption';
      break;

    case 'weakDays':
      if (currentSort === 'weakDays' && sortAscending) {
        vlansArray.sort((a, b) => {
          const aWeak = Object.values(a.days).filter(d => d.level === '❌').length;
          const bWeak = Object.values(b.days).filter(d => d.level === '❌').length;
          return aWeak - bWeak;
        });
        sortAscending = false;
      } else {
        vlansArray.sort((a, b) => {
          const aWeak = Object.values(a.days).filter(d => d.level === '❌').length;
          const bWeak = Object.values(b.days).filter(d => d.level === '❌').length;
          return bWeak - aWeak;
        });
        sortAscending = true;
      }
      currentSort = 'weakDays';
      break;

    case 'total':
      if (currentSort === 'total' && sortAscending) {
        vlansArray.sort((a, b) => {
          const totalA = parseFloat(calculateTotalGB(a)) || 0;
          const totalB = parseFloat(calculateTotalGB(b)) || 0;
          return totalA - totalB;
        });
        sortAscending = false;
      } else {
        vlansArray.sort((a, b) => {
          const totalA = parseFloat(calculateTotalGB(a)) || 0;
          const totalB = parseFloat(calculateTotalGB(b)) || 0;
          return totalB - totalA;
        });
        sortAscending = true;
      }
      currentSort = 'total';
      break;
  }

  displaySortedVlans(vlansArray);
  updateSortButtons();
}

/**
 * عرض الفيلانات مرتبة
 * @param {Array} sortedVlans 
 */
function displaySortedVlans(sortedVlans) {
  const network = networks[currentNetworkId];
  const tbody = document.getElementById('all-table-body');

  if (!tbody) return;

  if (sortedVlans.length === 0) {
    tbody.innerHTML = `<tr><td colspan="${5 + network.dates.length}" style="text-align: center; padding: 30px; color: var(--text-muted);">
      لا توجد بيانات
    </td></tr>`;
    return;
  }

  let tableHTML = '';
  sortedVlans.forEach((vlan, index) => {
    let rowHTML = `<tr><td>${index + 1}</td><td><strong>${vlan.number}</strong></td><td>${vlan.name}</td>`;
    
    network.dates.forEach(date => {
      const dayData = vlan.days[date];
      if (dayData) {
        rowHTML += `<td class="${getCellClass(dayData.level)}">${dayData.mb}</td>`;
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

  tbody.innerHTML = tableHTML;
  
  const tableStatsEl = document.getElementById('tableStats');
  if (tableStatsEl) {
    tableStatsEl.textContent = `${sortedVlans.length} فيلان${currentFilterPort !== 'الكل' ? ` في ${currentFilterPort}` : ''}`;
  }
}
