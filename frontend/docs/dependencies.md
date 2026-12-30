# Dependencies (كل ما يضاف يُسجَّل هنا)
| الحزمة | لماذا | الحجم |
|---|---|---|
| @angular/* 20.3 | الإطار (standalone + signals + zone.js) | ضمن الميزانية |
| primeng 20.4 + @primeuix/themes 3.1 | مكونات المكتب الخلفي بمظهر من الألوان الثمانية | ~90KB |
| chart.js 4.6 | الرسوم (تحميل كسول على مساراتها) | lazy |
| gsap 3.15 | حركات مركّبة عند الحاجة (لم تُستخدم بعد) | lazy |
| @ngx-translate 18.1 | ar.json واحدة | صغير |
| نمط Zad UI (نسخة مجمّدة، ليس حزمة npm) | الواجهة الكاملة: الهيكل، طقم الصفحة، العناصر، الأيقونات، الخط — نسخة حرفية في `src/styles/zad/` و`src/assets/zad/` لا تُعدَّل | خط Rubik المتغيّر 110KB + PrimeIcons 35KB |

قرارات مسجّلة:
- **الأيقونات**: PrimeIcons 7.0 (MIT، PrimeTek) — مجموعة النمط نفسه؛ كل مفهوم رمز واحد في `shared/ui/icon/icon-map.ts` و`check:icons` يرفض رمزًا ليس في الخط. لم يعد هناك sprite ولا `@tabler/icons`.
- **الخط**: Rubik المتغيّر (OFL) بوزناته 300–700 للنص والأرقام معًا؛ لا خط آخر. أُسقطت IBM Plex Sans Arabic وCairo مع `@fontsource`.
- نمط الواجهة أُعيد تلوينه بلوحة المؤسسة فقط (`05-zad/_remap.scss`)؛ هندسته وأنصاعه وأحجامه كما هي.
