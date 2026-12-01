// FIX ROUND / W10 — run once (from frontend/): the translation file gets PrimeNG's strings in Arabic
// (`primeng`), Western digits where Arabic-Indic ones stood, and Arabic for the values still English.
//   node e2e/audit/fix/w10-i18n.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const file = 'src/assets/i18n/ar.json';
let text = readFileSync(file, 'utf8');
if (text.includes('"primeng": {')) {
  console.log('already');
  process.exit(0);
}
const rep = (from, to) => {
  if (text.split(from).length !== 2) throw new Error(`found ${text.split(from).length - 1} times: ${from}`);
  text = text.replace(from, to);
};

// Western digits where the number is read by the eye next to app-pipe numbers
rep('"expenses_by_day": "المصروفات آخر ٧ أيام",', '"expenses_by_day": "المصروفات آخر 7 أيام",');
rep('"7d": "آخر ٧ أيام",', '"7d": "آخر 7 أيام",');
rep('"30d": "آخر ٣٠ يوم",', '"30d": "آخر 30 يوم",');
rep('"income_expenses": "الإيرادات مقابل المصروفات (٦ أشهر)",', '"income_expenses": "الإيرادات مقابل المصروفات (6 أشهر)",');
// the values that were still English
rep('    "muted": "muted"\n', '    "muted": "الإشعارات مكتومة"\n');
rep('    "density": "density",\n', '    "density": "كثافة الصفوف",\n');
rep('    "collapsed": "collapsed"\n', '    "collapsed": "القائمة الجانبية مطوية"\n');
rep('    "js": "js",\n', '    "js": "الرسوم البيانية",\n');
rep('        "cases": "cases",\n        "expenses_by_day": "المصروفات آخر 7 أيام",', '        "cases": "حالات اجتماعية",\n        "expenses_by_day": "المصروفات آخر 7 أيام",');

// PrimeNG's own strings (the keys of its Translation interface), read by FE/core/primeng/primeng-i18n.ts
const primeng = `  },
  "primeng": {
    "startsWith": "يبدأ بـ",
    "contains": "يحتوي على",
    "notContains": "لا يحتوي على",
    "endsWith": "ينتهي بـ",
    "equals": "يساوي",
    "completed": "مكتمل",
    "notEquals": "لا يساوي",
    "noFilter": "بدون تصفية",
    "lt": "أقل من",
    "lte": "أقل من أو يساوي",
    "gt": "أكبر من",
    "gte": "أكبر من أو يساوي",
    "is": "هو",
    "isNot": "ليس",
    "before": "قبل",
    "after": "بعد",
    "dateIs": "التاريخ هو",
    "dateIsNot": "التاريخ ليس",
    "dateBefore": "قبل التاريخ",
    "dateAfter": "بعد التاريخ",
    "clear": "مسح",
    "apply": "تطبيق",
    "matchAll": "مطابقة الكل",
    "matchAny": "مطابقة أي شرط",
    "addRule": "إضافة قاعدة",
    "removeRule": "حذف القاعدة",
    "accept": "قبول",
    "reject": "رفض",
    "choose": "اختر",
    "upload": "رفع",
    "cancel": "إلغاء",
    "fileSizeTypes": ["بايت", "كيلوبايت", "ميجابايت", "جيجابايت"],
    "dayNames": ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"],
    "dayNamesShort": ["أحد", "اثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"],
    "dayNamesMin": ["أ", "ن", "ث", "ر", "خ", "ج", "س"],
    "monthNames": ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"],
    "monthNamesShort": ["ينا", "فبر", "مار", "أبر", "ماي", "يون", "يول", "أغس", "سبت", "أكت", "نوف", "ديس"],
    "dateFormat": "dd/mm/yy",
    "firstDayOfWeek": 6,
    "today": "اليوم",
    "weekHeader": "الأسبوع",
    "weak": "ضعيفة",
    "medium": "متوسطة",
    "strong": "قوية",
    "passwordPrompt": "أدخل كلمة المرور",
    "emptyMessage": "لا توجد نتائج",
    "emptyFilterMessage": "لا توجد نتائج",
    "fileChosenMessage": "{0} ملفات",
    "noFileChosenMessage": "لم يُختر ملف",
    "pending": "قيد الانتظار",
    "chooseYear": "اختر السنة",
    "chooseMonth": "اختر الشهر",
    "chooseDate": "اختر التاريخ",
    "prevDecade": "العقد السابق",
    "nextDecade": "العقد التالي",
    "prevYear": "السنة السابقة",
    "nextYear": "السنة التالية",
    "prevMonth": "الشهر السابق",
    "nextMonth": "الشهر التالي",
    "prevHour": "الساعة السابقة",
    "nextHour": "الساعة التالية",
    "prevMinute": "الدقيقة السابقة",
    "nextMinute": "الدقيقة التالية",
    "prevSecond": "الثانية السابقة",
    "nextSecond": "الثانية التالية",
    "am": "صباحاً",
    "pm": "مساءً",
    "searchMessage": "لا توجد نتائج",
    "selectionMessage": "{0} عنصر محدد",
    "emptySelectionMessage": "لا يوجد عنصر محدد",
    "emptySearchMessage": "لا توجد نتائج",
    "dropdownTrigger": "فتح القائمة",
    "aria": {
      "trueLabel": "نعم",
      "falseLabel": "لا",
      "nullLabel": "غير محدد",
      "star": "نجمة واحدة",
      "stars": "{star} نجوم",
      "selectAll": "تحديد الكل",
      "unselectAll": "إلغاء تحديد الكل",
      "close": "إغلاق",
      "previous": "السابق",
      "next": "التالي",
      "navigation": "التنقل",
      "scrollTop": "الانتقال إلى الأعلى",
      "moveTop": "نقل إلى الأعلى",
      "moveUp": "نقل لأعلى",
      "moveDown": "نقل لأسفل",
      "moveBottom": "نقل إلى الأسفل",
      "moveToTarget": "نقل إلى المحدد",
      "moveToSource": "نقل إلى المتاح",
      "moveAllToTarget": "نقل الكل إلى المحدد",
      "moveAllToSource": "نقل الكل إلى المتاح",
      "pageLabel": "صفحة {page}",
      "firstPageLabel": "الصفحة الأولى",
      "lastPageLabel": "الصفحة الأخيرة",
      "nextPageLabel": "الصفحة التالية",
      "prevPageLabel": "الصفحة السابقة",
      "rowsPerPageLabel": "عدد الصفوف في الصفحة",
      "previousPageLabel": "الصفحة السابقة",
      "jumpToPageDropdownLabel": "الانتقال إلى صفحة عبر القائمة",
      "jumpToPageInputLabel": "الانتقال إلى صفحة بالرقم",
      "selectRow": "تحديد الصف",
      "unselectRow": "إلغاء تحديد الصف",
      "expandRow": "توسيع الصف",
      "collapseRow": "طي الصف",
      "showFilterMenu": "إظهار قائمة التصفية",
      "hideFilterMenu": "إخفاء قائمة التصفية",
      "filterOperator": "عامل التصفية",
      "filterConstraint": "شرط التصفية",
      "editRow": "تعديل الصف",
      "saveEdit": "حفظ التعديل",
      "cancelEdit": "إلغاء التعديل",
      "listView": "عرض القائمة",
      "gridView": "عرض الشبكة",
      "slide": "شريحة",
      "slideNumber": "شريحة {slideNumber}",
      "zoomImage": "تكبير الصورة",
      "zoomIn": "تكبير",
      "zoomOut": "تصغير",
      "rotateRight": "تدوير لليمين",
      "rotateLeft": "تدوير لليسار",
      "listLabel": "قائمة الخيارات",
      "selectColor": "اختيار اللون",
      "removeLabel": "إزالة",
      "browseFiles": "استعراض الملفات",
      "maximizeLabel": "تكبير",
      "minimizeLabel": "تصغير"
    }
  }
}
`;
const tail = '    "employee_id": "الموظف"\n  }\n}\n';
if (!text.endsWith(tail)) throw new Error('the file does not end where expected');
text = text.slice(0, text.length - tail.length) + `    "employee_id": "الموظف"\n${primeng}`;
JSON.parse(text);
writeFileSync(file, text);
console.log('patched', file);
