/**
 * storage.js - إدارة التخزين المحلي (localStorage)
 * ============================================
 */

// مفاتيح التخزين
const STORAGE_KEYS = {
  NETWORKS: 'vlan_networks',
  CURRENT_NETWORK: 'vlan_current_network',
  THEME: 'appTheme',
  LAST_AUTO_SAVE: 'lastAutoSaveDate',
  LAST_AUTO_SAVE_TIME: 'lastAutoSaveTime',
  ALERT_HISTORY: 'vlan_alert_history'
};

/**
 * حفظ البيانات في localStorage
 * @returns {boolean} نجاح العملية
 */
function saveToStorage() {
  try {
    // تأكد من أن جميع الشبكات لها الخصائص المطلوبة
    Object.values(networks).forEach(network => {
      if (!network.vlanData) network.vlanData = {};
      if (!network.dailyReports) network.dailyReports = {};
      if (!network.dates) network.dates = [];
      if (!network.created) network.created = new Date().toISOString();
      network.lastModified = new Date().toISOString();
    });

    localStorage.setItem(STORAGE_KEYS.NETWORKS, JSON.stringify(networks));
    localStorage.setItem(STORAGE_KEYS.CURRENT_NETWORK, currentNetworkId);

    // حفظ سجل التنبيهات
    localStorage.setItem(STORAGE_KEYS.ALERT_HISTORY, JSON.stringify(alertHistory));

    console.log(`💾 تم حفظ ${Object.keys(networks).length} شبكة في التخزين`);

    return true;
  } catch (error) {
    console.error('❌ خطأ في حفظ البيانات:', error);

    // محاولة النسخ الاحتياطي في حالة الخطأ
    try {
      const backupKey = 'vlan_backup_' + new Date().toISOString().split('T')[0];
      localStorage.setItem(backupKey, JSON.stringify(networks));
      console.log(`🔄 تم إنشاء نسخة احتياطية تحت مفتاح: ${backupKey}`);
    } catch (backupError) {
      console.error('❌ فشل في إنشاء النسخة الاحتياطية:', backupError);
    }

    return false;
  }
}

/**
 * تحميل البيانات من localStorage
 */
function loadFromStorage() {
  try {
    const savedNetworks = localStorage.getItem(STORAGE_KEYS.NETWORKS);
    const savedCurrent = localStorage.getItem(STORAGE_KEYS.CURRENT_NETWORK);
    const savedAlerts = localStorage.getItem(STORAGE_KEYS.ALERT_HISTORY);

    // إعادة تعيين الشبكات إلى النسختين الأساسيتين فقط
    networks = {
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

    // إذا كانت هناك بيانات محفوظة، ندمجها مع الشبكتين الأساسيتين
    if (savedNetworks) {
      const parsed = JSON.parse(savedNetworks);

      // دمج بيانات R1 القديمة
      const oldR1 = Object.values(parsed).find(net => net.name === 'R1');
      if (oldR1) {
        networks['network_1'].vlanData = oldR1.vlanData || {};
        networks['network_1'].dailyReports = oldR1.dailyReports || {};
        networks['network_1'].dates = oldR1.dates || [];
        networks['network_1'].created = oldR1.created || new Date().toISOString();
        networks['network_1'].lastModified = oldR1.lastModified || new Date().toISOString();
        console.log('✅ تم دمج بيانات R1 القديمة');
      }

      // دمج بيانات R2 القديمة
      const oldR2 = Object.values(parsed).find(net => net.name === 'R2');
      if (oldR2) {
        networks['network_2'].vlanData = oldR2.vlanData || {};
        networks['network_2'].dailyReports = oldR2.dailyReports || {};
        networks['network_2'].dates = oldR2.dates || [];
        networks['network_2'].created = oldR2.created || new Date().toISOString();
        networks['network_2'].lastModified = oldR2.lastModified || new Date().toISOString();
        console.log('✅ تم دمج بيانات R2 القديمة');
      }

      // تجاهل أي شبكات أخرى غير R1 و R2
      const otherNetworks = Object.values(parsed).filter(net =>
        net.name !== 'R1' && net.name !== 'R2'
      );

      if (otherNetworks.length > 0) {
        console.log(`⚠️ تم تجاهل ${otherNetworks.length} شبكة أخرى غير R1/R2`);
      }
    }

    // تحديد الشبكة الحالية
    if (savedCurrent && networks[savedCurrent]) {
      currentNetworkId = savedCurrent;
    } else {
      currentNetworkId = "network_1";
    }

    // تحميل سجل التنبيهات
    if (savedAlerts) {
      alertHistory = JSON.parse(savedAlerts);
    }

    console.log(`📊 الشبكات المحملة: R1 (${Object.keys(networks['network_1'].vlanData).length} فيلان), R2 (${Object.keys(networks['network_2'].vlanData).length} فيلان)`);

    // تحديث تبويبات الشبكة
    updateNetworkTabs();

  } catch (error) {
    console.error('❌ خطأ في تحميل البيانات:', error);

    // في حالة الخطأ، استخدم البيانات الأساسية فقط
    networks = {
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
    currentNetworkId = "network_1";

    updateUI();
  }
}

/**
 * تحديث تبويبات الشبكة في الواجهة
 */
function updateNetworkTabs() {
  const tabsContainer = document.getElementById('networkTabs');
  if (!tabsContainer) return;

  tabsContainer.innerHTML = '';

  // إضافة تبويب R1
  const tab1 = document.createElement('button');
  tab1.className = 'network-tab' + ('network_1' === currentNetworkId ? ' active' : '');
  tab1.textContent = 'R1';
  tab1.onclick = () => switchNetwork('network_1');
  tabsContainer.appendChild(tab1);

  // إضافة تبويب R2
  const tab2 = document.createElement('button');
  tab2.className = 'network-tab' + ('network_2' === currentNetworkId ? ' active' : '');
  tab2.textContent = 'R2';
  tab2.onclick = () => switchNetwork('network_2');
  tabsContainer.appendChild(tab2);

  // تحديث عرض اسم الشبكة الحالية
  const currentNetNameEl = document.getElementById('currentNetName');
  const onlineNetSelect = document.getElementById('onlineNetSelect');
  
  if (currentNetNameEl) {
    currentNetNameEl.textContent = networks[currentNetworkId].name;
  }
  if (onlineNetSelect) {
    onlineNetSelect.value = networks[currentNetworkId].name;
  }
}

/**
 * تصدير نسخة احتياطية
 */
function exportBackup() {
  const backupData = {
    networks: networks,
    currentNetworkId: currentNetworkId,
    alertHistory: alertHistory,
    exportDate: new Date().toISOString()
  };

  const json = JSON.stringify(backupData, null, 2);
  const dateStr = new Date().toISOString().split('T')[0];
  const fileName = `backup_vlan_tracker_${dateStr}.json`;

  // محاولة الإرسال للأندرويد
  if (window.Android && window.Android.saveBackup) {
    window.Android.saveBackup(json, fileName);
  } else {
    // خطة بديلة للمتصفح العادي
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    showNotification('✅ تم التصدير', 'تم تحميل النسخة الاحتياطية', new Date().toLocaleTimeString('ar-SA'));
  }
}

/**
 * استيراد نسخة احتياطية
 */
function importBackup() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json';
  input.onchange = function(e) {
    const file = e.target.files[0];
    const reader = new FileReader();
    
    reader.onload = function(event) {
      try {
        const data = JSON.parse(event.target.result);
        
        // التحقق من صحة البيانات
        if (!data.networks) {
          throw new Error('الملف لا يحتوي على بيانات صالحة');
        }

        // استعادة البيانات
        networks = data.networks;
        if (data.currentNetworkId && networks[data.currentNetworkId]) {
          currentNetworkId = data.currentNetworkId;
        }
        if (data.alertHistory) {
          alertHistory = data.alertHistory;
        }

        // حفظ في التخزين المحلي
        saveToStorage();
        
        // تحديث الواجهة
        updateNetworkTabs();
        updateUI();

        showNotification('✅ تم الاستيراد', 'تم استعادة البيانات بنجاح', new Date().toLocaleTimeString('ar-SA'));
        
        console.log('✅ تم استيراد النسخة الاحتياطية بنجاح');
      } catch (err) {
        console.error('❌ خطأ في استيراد النسخة:', err);
        showNotification('❌ فشل الاستيراد', err.message, new Date().toLocaleTimeString('ar-SA'), true);
      }
    };
    
    reader.readAsText(file);
  };
  
  input.click();
}

/**
 * تحديث حالة النسخ الاحتياطي في الواجهة
 */
function updateBackupStatus() {
  const totalNetworks = Object.keys(networks).length;
  const totalVlans = Object.values(networks).reduce((sum, net) => sum + Object.keys(net.vlanData).length, 0);
  const totalDays = Object.values(networks).reduce((sum, net) => sum + net.dates.length, 0);

  const backupNetworksEl = document.getElementById('backup-networks');
  const backupTotalEl = document.getElementById('backup-total');
  const backupDaysEl = document.getElementById('backup-days');
  const backupLastEl = document.getElementById('backup-last');

  if (backupNetworksEl) backupNetworksEl.textContent = totalNetworks;
  if (backupTotalEl) backupTotalEl.textContent = totalVlans;
  if (backupDaysEl) backupDaysEl.textContent = totalDays;

  let lastModified = null;
  Object.values(networks).forEach(network => {
    if (!lastModified || new Date(network.lastModified) > new Date(lastModified)) {
      lastModified = network.lastModified;
    }
  });

  if (backupLastEl) {
    if (lastModified) {
      const date = new Date(lastModified);
      backupLastEl.textContent = date.toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });
    } else {
      backupLastEl.textContent = '-';
    }
  }
}

/**
 * تحميل الثيم المحفوظ
 */
function loadTheme() {
  const savedTheme = localStorage.getItem(STORAGE_KEYS.THEME) || 'light';
  document.documentElement.setAttribute('data-theme', savedTheme);
}

/**
 * تغيير الثيم
 * @param {string} themeName - اسم الثيم (light, dark, blue, green)
 */
function changeTheme(themeName) {
  document.documentElement.setAttribute('data-theme', themeName);
  localStorage.setItem(STORAGE_KEYS.THEME, themeName);

  // إغلاق القائمة إذا كانت مفتوحة
  const menu = document.querySelector('div[style*="position: fixed"]');
  if (menu) menu.remove();

  showNotification('✅ تم التغيير', `تم تغيير الثيم إلى: ${getThemeNameArabic(themeName)}`, new Date().toLocaleTimeString('ar-SA'));
}

/**
 * الحصول على اسم الثيم بالعربية
 */
function getThemeNameArabic(themeName) {
  const names = {
    'light': 'الوضع الفاتح',
    'dark': 'الوضع الليلي',
    'blue': 'الوضع الأزرق',
    'green': 'الوضع الأخضر'
  };
  return names[themeName] || themeName;
}

/**
 * الحصول على تاريخ اليوم
 * @returns {string} تاريخ اليوم بصيغة YYYY-MM-DD
 */
function getTodayDate() {
  return new Date().toISOString().split('T')[0];
}

/**
 * تنسيق التاريخ القصير
 * @param {string} dateStr 
 * @returns {string}
 */
function formatDateShort(dateStr) {
  const date = new Date(dateStr);
  const day = date.getDate();
  const month = date.getMonth() + 1;
  return `${day}/${month}`;
}

/**
 * تنسيق الوقت
 * @param {string} isoString 
 * @returns {string}
 */
function formatTime(isoString) {
  try {
    if (!isoString) return "غير معروف";
    const date = new Date(isoString);
    return date.toLocaleTimeString('ar-SA', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  } catch (error) {
    console.error("❌ خطأ في formatTime:", error);
    return "غير معروف";
  }
}

/**
 * تأخير (Promise)
 * @param {number} ms 
 * @returns {Promise}
 */
function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}
