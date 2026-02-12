/**
 * firebase.js - إدارة الاتصال بـ Firebase
 * =====================================
 */

// إعدادات Firebase
const FIREBASE_CONFIG = {
  databaseURL: "https://eskandernet-default-rtdb.firebaseio.com/"
};

// ألوان التقارير
const REPORT_COLORS = ['purple', 'green', 'orange', 'red'];

// رموز الألوان
const COLOR_SYMBOLS = {
  'purple': '🟣',
  'green': '🟢',
  'orange': '🟠',
  'red': '❌'
};

// أسماء الألوان
const COLOR_NAMES = {
  'purple': 'Purple',
  'green': 'Green',
  'orange': 'Orange',
  'red': 'Red'
};

/**
 * تهيئة Firebase (تُستدعى تلقائياً عند تحميل الموديول)
 */
let firebaseApp = null;
let firebaseDB = null;

async function initFirebase() {
  try {
    const { initializeApp } = await import("https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js");
    const { getDatabase } = await import("https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js");
    
    firebaseApp = initializeApp(FIREBASE_CONFIG);
    firebaseDB = getDatabase(firebaseApp);
    
    console.log('✅ Firebase initialized successfully');
    return true;
  } catch (error) {
    console.error('❌ Firebase initialization failed:', error);
    return false;
  }
}

/**
 * جلب البيانات من Firebase لشبكة معينة
 * @param {string} network - اسم الشبكة (R1 أو R2)
 * @param {boolean} isSequential - هل هذا جزء من الحفظ التلقائي المتسلسل؟
 * @returns {Promise<Object>} نتيجة العملية
 */
async function fetchOnlineData(network, isSequential = false) {
  const statusEl = document.getElementById('onlineStatus');
  const btnEl = document.getElementById('btn' + network);

  if (btnEl) btnEl.disabled = true;
  if (statusEl) statusEl.textContent = `جاري جلب ${network}...`;

  try {
    let finalPayload = "";

    for (const col of REPORT_COLORS) {
      try {
        const response = await fetch(`https://eskandernet-default-rtdb.firebaseio.com/${network}/messages/${col}/message.json`);
        const data = await response.json();

        if (data && typeof data === 'string' &&
            !data.includes("لا يوجد تقرير") &&
            !data.includes("جاري التحميل")) {

          let cleanText = data.trim();

          if (cleanText.includes('Router:') && cleanText.includes('Time:')) {
            const colorName = COLOR_NAMES[col];
            const regex = new RegExp(`${colorName}\\s*\\(\\d+\\)\\s*\\|\\s*([\\s\\S]+?)(?=(?:\\s*\\|\\s*(?:Green|Orange|Red|Purple|$)))`, 'i');
            const match = cleanText.match(regex);

            if (match && match[1]) {
              const vlanPart = match[1].trim();
              const vlanLines = vlanPart.split(/\s*\|\s*(?=V\d+:)/i)
                .filter(v => v.trim())
                .map(v => {
                  const vlanMatch = v.trim().match(/V(\d+)[:\s]+(\d+)\s*MB\s*[-\s]+([\s\S]+)/i);
                  if (vlanMatch) {
                    const symbol = COLOR_SYMBOLS[col];
                    return `${symbol} V${vlanMatch[1]}: ${vlanMatch[2]} MB - ${vlanMatch[3].trim()}`;
                  }
                  return '';
                })
                .filter(v => v)
                .join('\n');

              if (vlanLines) {
                finalPayload += vlanLines + "\n";
              }
            }
          }
        }
      } catch (colError) {
        console.warn(`خطأ في جلب ${col}:`, colError);
      }
    }

    if (finalPayload.trim() !== "") {
      const cleanedPayload = finalPayload.split('\n')
        .filter(line => line.trim().length > 0 && line.includes('V'))
        .map(line => line.trim())
        .join('\n');

      // للعرض فقط
      const fullReportEl = document.getElementById('fullReport');
      if (fullReportEl) fullReportEl.value = cleanedPayload;

      // الحفظ التلقائي
      if (isSequential) {
        const saveResult = await saveTodayAuto(network, cleanedPayload);

        if (saveResult.success) {
          if (statusEl) statusEl.textContent = `✅ تم حفظ ${saveResult.count} فيلان في ${network}`;
          if (btnEl) btnEl.disabled = false;
          return { success: true, count: saveResult.count, network: network };
        }
      }

      if (statusEl) statusEl.textContent = `✅ تم جلب ${network}`;
      if (btnEl) btnEl.disabled = false;

      const result = parseReport(cleanedPayload);
      return { success: true, count: result.stats.count, network: network };
    } else {
      throw new Error('لا توجد بيانات');
    }
  } catch (error) {
    console.error(`خطأ في جلب ${network}:`, error);
    if (statusEl) statusEl.textContent = `❌ فشل جلب ${network}`;
    if (btnEl) btnEl.disabled = false;
    return { success: false, count: 0, error: error.message, network: network };
  }
}

/**
 * جلب جميع الشبكات
 */
async function fetchAllNetworks() {
  const statusEl = document.getElementById('onlineStatus');
  if (statusEl) statusEl.textContent = 'جاري جلب R1 و R2...';

  const r1 = await fetchOnlineData('R1');
  await delay(3000);
  const r2 = await fetchOnlineData('R2');

  const total = (r1.success ? r1.count : 0) + (r2.success ? r2.count : 0);

  if (statusEl) {
    if (r1.success && r2.success) {
      statusEl.textContent = `✅ تم جلب ${total} فيلان من R1 و R2`;
      showNotification('✅ تم الجلب', `تم جلب ${total} فيلان بنجاح`, new Date().toLocaleTimeString('ar-SA'));
    } else {
      statusEl.textContent = '⚠️ اكتمل بأخطاء';
    }
  }

  updateUI();
}

/**
 * اختبار الاتصال بـ Firebase
 */
async function testFirebaseConnection() {
  const { getDatabase, ref, get } = await import("https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js");
  
  try {
    const db = getDatabase();
    const testRef = ref(db, 'R1/messages/purple/message');
    const snapshot = await get(testRef);

    if (snapshot.exists()) {
      showNotification('✅ الاتصال ناجح', 'Firebase متصل ويعمل بشكل صحيح', new Date().toLocaleTimeString('ar-SA'));
      return true;
    } else {
      showNotification('⚠️ تحذير', 'متصل لكن لا توجد بيانات', new Date().toLocaleTimeString('ar-SA'), true);
      return false;
    }
  } catch (error) {
    showNotification('❌ فشل الاتصال', error.message, new Date().toLocaleTimeString('ar-SA'), true);
    return false;
  }
}

/**
 * تحميل البيانات الأونلاين عند البدء
 * @param {string} netId 
 */
async function loadOnlineByNetwork(netId) {
  const currentNetNameEl = document.getElementById('currentNetName');
  const onlineCardsContainer = document.getElementById('onlineCardsContainer');
  
  if (currentNetNameEl) currentNetNameEl.innerText = netId;
  if (!onlineCardsContainer) return;

  onlineCardsContainer.innerHTML = "";

  REPORT_COLORS.forEach(col => {
    const card = document.createElement('div');
    card.className = 'online-card';
    
    const borderColors = {
      'purple': '#7c3aed',
      'green': '#10b981',
      'orange': '#f59e0b',
      'red': '#ef4444'
    };
    
    const symbols = {
      'purple': '🟣',
      'green': '🟢',
      'orange': '🟠',
      'red': '❌'
    };

    card.style.cssText = `background:var(--card-bg); border-radius:12px; padding:12px; margin-bottom:10px; border-right:6px solid ${borderColors[col]}; box-shadow: var(--shadow-sm);`;

    card.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <b style="color:${borderColors[col]};">${symbols[col]} ${col.toUpperCase()}</b>
        <span style="font-size:10px; color:var(--text-muted);">${netId}</span>
      </div>
      <div id="online-val-${col}" style="font-size:11px; color:var(--text); margin-top:5px; white-space: pre-wrap;">جاري التحميل...</div>
    `;
    
    onlineCardsContainer.appendChild(card);

    // الاستماع للتحديثات في الوقت الفعلي
    listenToOnlineData(netId, col);
  });
}

/**
 * الاستماع للبيانات في الوقت الفعلي
 * @param {string} netId 
 * @param {string} col 
 */
async function listenToOnlineData(netId, col) {
  try {
    const { getDatabase, ref, onValue } = await import("https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js");
    const db = getDatabase();
    const dbPath = ref(db, `${netId}/messages/${col}/message`);
    
    onValue(dbPath, (snapshot) => {
      const data = snapshot.val();
      const el = document.getElementById(`online-val-${col}`);
      if (el) {
        el.innerText = data || "لا يوجد تقرير حالياً";
      }
    });
  } catch (error) {
    console.error(`خطأ في الاستماع لـ ${netId}/${col}:`, error);
  }
}

/**
 * نسخ كل شيء إلى حقل الإدخال
 */
function copyEverythingToInput() {
  let finalPayload = "";
  const netName = document.getElementById('currentNetName').innerText;

  REPORT_COLORS.forEach(col => {
    const el = document.getElementById(`online-val-${col}`);
    const text = el ? el.innerText : '';

    if (text && text.trim() &&
      !text.includes("جاري التحميل") &&
      !text.includes("لا يوجد تقرير حالياً") &&
      !text.includes("لا يوجد تقرير")) {

      let cleanText = text.trim();

      // التعامل مع تقرير Firebase
      if (cleanText.includes('Router:') && cleanText.includes('Time:') && cleanText.includes('Date:')) {
        const colorName = col.charAt(0).toUpperCase() + col.slice(1);
        const regex = new RegExp(`${colorName}\\s*\\(\\d+\\)\\s*\\|\\s*([\\s\\S]+?)(?=(?:\\s*\\|\\s*(?:Green|Orange|Red|$)))`, 'i');
        const match = cleanText.match(regex);

        if (match && match[1]) {
          const vlanPart = match[1].trim();
          const vlanLines = vlanPart.split(/\s*\|\s*(?=V\d+:)/i)
            .filter(v => v.trim())
            .map(v => {
              const vlanMatch = v.trim().match(/V(\d+)[:\s]+(\d+)\s*MB\s*[-\s]+([\s\S]+)/i);
              if (vlanMatch) {
                const symbol = COLOR_SYMBOLS[col];
                return `${symbol} V${vlanMatch[1]}: ${vlanMatch[2]} MB - ${vlanMatch[3].trim()}`;
              }
              return '';
            })
            .filter(v => v)
            .join('\n');

          if (vlanLines) {
            finalPayload += vlanLines + "\n";
          }
        }
      }
      // التعامل مع تقرير عادي
      else {
        const lines = cleanText.split('\n');
        const filteredLines = lines.filter(line => {
          const trimmedLine = line.trim();
          return !trimmedLine.startsWith('**' + netName + '**') &&
            !trimmedLine.startsWith('Router:') &&
            !trimmedLine.startsWith('Time:') &&
            !trimmedLine.startsWith('Date:') &&
            !trimmedLine.startsWith('# ' + netName) &&
            !trimmedLine.startsWith('## ') &&
            trimmedLine.length > 0;
        });

        cleanText = filteredLines.join('\n');

        if (cleanText.length > 10) {
          let colorSymbol = COLOR_SYMBOLS[col];

          const vlanLines = cleanText.split('\n').map(l => {
            if (l.includes('V') && l.includes('MB') && !l.match(/^[🟢🔴🟡🟠⚫🟣🟤❌⚠️✅🟩🟧🟥🟣🟢🟠]/)) {
              return colorSymbol + ' ' + l;
            }
            return l;
          }).join('\n');

          finalPayload += vlanLines + "\n";
        }
      }
    }
  });

  if (finalPayload !== "") {
    const cleanedPayload = finalPayload.split('\n')
      .filter(line => line.trim().length > 0 && line.includes('V'))
      .map(line => line.trim())
      .join('\n');

    const fullReportEl = document.getElementById('fullReport');
    if (fullReportEl) fullReportEl.value = cleanedPayload;

    const result = parseReport(cleanedPayload);

    if (result.stats.success) {
      const purpleCount = result.vlans.filter(v => v.level === '🟣').length;
      const greenCount = result.vlans.filter(v => v.level === '🟢').length;
      const orangeCount = result.vlans.filter(v => v.level === '🟠').length;
      const redCount = result.vlans.filter(v => v.level === '❌').length;

      alert(`✅ تم سحب التقارير!\n\n📊 الإحصاءات:\n🟣 Purple: ${purpleCount}\n🟢 Green: ${greenCount}\n🟠 Orange: ${orangeCount}\n❌ Red: ${redCount}\n\nالمجموع: ${result.stats.count} فيلان`);
    } else {
      alert(`⚠️ تم سحب النصوص ولكن التحليل فشل!\nجرب زر "🔍 اختبار التحليل"`);
    }

    showTab('input');
  } else {
    alert("⚠️ لا توجد بيانات في أي من الألوان!");
  }
}

/**
 * تبديل عرض قسم الأونلاين
 */
function toggleOnlineSection() {
  const section = document.getElementById('online-section');
  const btn = document.getElementById('onlineBtn');
  const fab = document.getElementById('fabBtn');

  if (!isOnlineSectionVisible) {
    if (section) section.style.display = 'block';
    if (btn) btn.innerHTML = '<span>🔻</span> إخفاء البيانات المباشرة';
    if (fab) fab.innerHTML = '✅';
    isOnlineSectionVisible = true;
    
    if (typeof sequentialSaver !== 'undefined' && sequentialSaver) {
      sequentialSaver.updateLastAutoSaveInfo();
    }
  } else {
    if (section) section.style.display = 'none';
    if (btn) btn.innerHTML = '<span>📡</span> جلب البيانات المباشرة';
    if (fab) fab.innerHTML = '📡';
    isOnlineSectionVisible = false;
  }
}

// تهيئة Firebase عند تحميل الملف
initFirebase().then(success => {
  if (success) {
    console.log('🚀 Firebase جاهز للاستخدام');
  }
});
