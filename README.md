# FRESH MART v2.0

[English](#english) · [العربية](#العربية)

A complete 3D supermarket simulator built with **Three.js + Vite**. The original procedural geometry/textures remain as fallbacks; Blender-exported GLB models in `public/models/` enhance the store, props, characters and products. Sound effects are generated procedurally — no external audio assets.

## English

### Run

```bash
npm install
npm run dev
```

Open the URL printed by Vite (default `http://localhost:5173`).

Production build and checks:

```bash
npm run build          # production bundle
npm run preview        # serve dist locally
npm test               # unit tests (node --test)
npm run lint           # ESLint
npm run format:check   # Prettier
npm run test:e2e       # Playwright (run npx playwright install chromium once)
```

`.github/workflows/ci.yml` runs lint, formatting, unit tests, production build and E2E tests on pushes and pull requests.

### Controls

| Input          | Action                                                            |
| -------------- | ----------------------------------------------------------------- |
| WASD / Arrows  | Move                                                              |
| Shift          | Sprint                                                            |
| Mouse          | Look around                                                       |
| E              | Interact (pick up box, stock shelf, checkout, terminal, dumpster) |
| Q              | Drop the box you are carrying                                     |
| L              | Retry mouse lock after a denied/expired Pointer Lock request      |
| Esc            | Pause / settings                                                  |
| B              | Toggle the build bar                                              |
| R / F / G / X  | Rotate / remove / move / cancel while placing furniture           |
| M              | Toggle the city HUD                                               |
| Touch joystick | Move (mobile/tablet)                                              |
| Drag on screen | Look around (mobile/tablet)                                       |
| Touch buttons  | Interact / Drop / Sprint (mobile/tablet)                          |

Movement is relative to the camera yaw (W always goes where you look). Movement keys are normalized on the physical `event.code`, so layouts and modifiers do not drop movement input, and held keys are cleared on focus loss. The game pauses when the window loses focus or the page is hidden. Releasing the mouse lock while the window still has focus does **not** pause the game: WASD keeps working and clicking the canvas recaptures mouse look. On touch devices the Pointer Lock UI is replaced by on-screen controls automatically.

### Gameplay loop

1. Pick up delivery boxes outside (glowing beacon marks new deliveries).
2. Carry a box to a shelf with the matching product and press **E** to restock.
3. Empty boxes become flattened trash — carry them to the dumpster for a recycling bonus.
4. Customers take items and queue at the register. Press **E** at the register to check out:
   - **Card:** enter the exact total.
   - **Cash:** click bill/coin denominations to give exact change.
   - A hired **cashier** checks out customers automatically.
5. Use the **Store Terminal** to:
   - **📦 Order Stock** — buy wholesale boxes (prices fluctuate daily).
   - **💲 Pricing** — set each product's shelf price (±$0.10, reset). You cannot sell below the current wholesale cost; the margin and margin % are shown.
   - **📜 Licenses** — unlock new product lines.
   - **🔨 Build / Furniture** — the in-game build bar (**B**) places shelves ($150), refrigerators ($280) and freezers ($360) anywhere on the unlocked floor, with a product picker for shelf stock. The store starts with 12 shelf spots; each expansion adds a room, a doorway and 4 more spots (levels 1–7, 36 spots total).
   - **👥 Staff** — hire a restocker and/or cashier (wages charged daily).
   - **🎨 Customize** — rename the 3D store sign.
   - **📊 Analytics** — lifetime totals, average net profit, best day, satisfaction rate and a last-7-days profit chart.
   - **🏆 Achievements** — seven persistent milestones with unlock status.
6. The day runs 8:00 AM → 9:00 PM. At closing, review the daily report (revenue, stock costs, wages, rent & utilities, recycling, objective bonus, new achievements) and start the next day with fresh prices and deliveries.

### Systems

- **Reputation (⭐ 0–5)** — happy customers raise it, angry ones (empty shelves, long queues, wrong change) lower it. It scales how often new customers arrive (0 → 0.5×, 5 → 1.5×) and is shown in the top HUD.
- **Daily objective (🎯)** — one rotating goal per day (serve N happy customers / earn $N / recycle N boxes). Completing it pays a bonus at closing; progress is shown in the terminal's Pricing tab and the daily report.
- **Analytics (📊)** — each closed day is stored in `state.history` (last 60 days); the terminal shows lifetime totals, average net, best day, satisfaction rate and a 7-day profit chart. Today's runtime stats are included in the dashboard before closing.
- **Achievements (🏆)** — seven persistent milestones (first day, $1,000 cash, 5 stars, 50 happy customers, 20 recycled boxes, 4 licenses, flawless day). They unlock at day close, during autosave, or when an old save is loaded; new unlocks appear as a toast and in the daily report.
- **Customer reviews** — the daily report ends with up to three reviews generated from the day's queues, empty shelves, prices and tips.
- **Customer types, preferences & patience** — quick stops (1–2 items), family runs (3–6) and weekly shops (5–8) each have their own queue patience. Shoppers prefer a product category and browse those shelves first; finding it earns a tip at checkout. Price-sensitive types skip shelves priced above their tolerance, so raising prices costs sales.
- **Operating costs** — rent ($80/day) plus utilities per refrigerator ($6/day) are deducted at closing.
- **Dynamic pricing** — wholesale prices move daily; your shelf price is independent and clamped between cost and 4× the default markup.
- **Checkout math** — the displayed bill, required change and card validation all come from `checkoutMath.js`, so what the UI says and what the game accepts cannot drift apart.
- **Settings** — pause menu offers mouse sensitivity, master **volume** and **graphics** (low/medium/high: shadows + pixel ratio).
- **WebGL safety** — a small probe runs before Three.js creates a renderer. Unsupported browsers get a readable error overlay instead of a blank canvas; `webglcontextlost` pauses the game, and `webglcontextrestored` hides the overlay and resumes cleanly.
- **Rendering budget** — static city buildings, shop interiors, fixture GLB models and shop staff are merged by material (`mergeStaticMeshes`), repeated street markings and façade windows use `InstancedMesh`, shelf products skip individual shadow casting, and the city shadow pass refreshes every third frame. Pedestrian A\* searches are queued and cached instead of running several times per frame.

Progress auto-saves to `localStorage` (save schema v4, older saves migrate automatically and corrupt values fall back to safe defaults). Schema v4 adds validated `fixtures` and `businesses` data and expands the shelf layout to 36 physical spots across seven store levels. Every expansion unlocks a real room with a doorway, floor, ceiling and rebuilt wall colliders; shelves and fixtures are placed through the build bar, and saving/loading preserves the store level. The five neighbouring businesses — Sunrise Bakery, Corner Café, Green Cross Pharmacy, Thread & Co. and Volt Electronics — each have an interactable counter, daily-limited offers and an optional paid shift. Gameplay saves are debounced into a single write and flushed on page hide; manual saves and day transitions write immediately. Use the pause menu to save manually or reset progress.

### 3D assets (Blender → GLB)

`public/models/` contains the Blender 5.2 → glTF 2.0 asset set: the store shell, display stands, checkout counter, player, cashier, car, street kit, house, one model per product, and **twelve fully rigged supermarket customers** in `public/models/customers/` (6 male, 6 female across six age tiers from children to seniors, including middle-aged shoppers). Each customer has a 22-bone humanoid rig, 18 baked actions (idle, walk, basket/cart walk, turns, pick/place, checkout, look-around and more) and ~20k triangles. `src/utils/AssetLoader.js` caches them and clones rigs with `SkeletonUtils.clone`; `src/entities/Customer.js` picks characters by weight and drives their animation state, and `CustomerProps.js` adds the hand basket or shopping cart. The full character pipeline is documented in [`assets/characters/README.md`](assets/characters/README.md). If a model is missing, the original procedural mesh is kept, so the game still runs.

### Project structure

```text
src/
  main.js                 bootstrap + WebGL guard wiring
  style.css               HUD + overlays
  core/                   Game loop, input, audio, save system, WebGL guard
  world/                  Store world, lighting, shelf factory (shared asset cache)
  entities/               Player, customer AI/model, staff
  systems/                Interaction, delivery, checkout + checkout math, economy,
                          pricing, reputation, objectives, analytics,
                          achievements
  ui/                     HUD/terminal/pause/checkout/summary UI
  data/                   Products, licenses, layout constants, build catalog, businesses, tuning
  utils/                  Math, canvas textures, mesh helpers, GLB loader
public/
  models/                 Blender-exported GLBs (store, props, products, 12 rigged customers)
assets/characters/        Blender sources, GLB exports, metadata, renders and pipeline docs
tests/
  *.test.js               unit suites for controls, camera, city, store, build, interaction,
                          checkout, save, progression, customers, shop activities, static
                          merging and WebGL (node:test)
e2e/
  game.spec.js            Playwright boot, terminal tabs, ordering, day close
.github/
  workflows/ci.yml        lint, format, unit, build and E2E checks
```

`npm test` runs all 103 unit tests with zero test dependencies (`node --test`). `npm run test:e2e` runs twelve Playwright journeys against a production build.

---

## العربية

محاكي سوبرماركت ثلاثي الأبعاد متكامل مبني بـ **Three.js + Vite**. تبقى الأشكال والنسيجات الإجرائية الأصلية كبدائل احتياطية، بينما تُحسّن نماذج GLB المصدَّرة من Blender في `public/models/` المتجر والديكورات والشخصيات والمنتجات. المؤثرات الصوتية تُولَّد إجرائيًا، دون أي ملفات صوت خارجية.

### التشغيل

```bash
npm install
npm run dev
```

افتح الرابط الذي يطبعه Vite (افتراضيًا `http://localhost:5173`).

بناء الإنتاج والفحوصات:

```bash
npm run build          # حزمة الإنتاج
npm run preview        # تقديم dist محليًا
npm test               # اختبارات الوحدة (node --test)
npm run lint           # ESLint
npm run format:check   # Prettier
npm run test:e2e       # Playwright (شغّل npx playwright install chromium مرة واحدة)
```

يشغّل `.github/workflows/ci.yml` فحص lint والتنسيق واختبارات الوحدة وبناء الإنتاج واختبارات E2E عند الدفع وطلبات الدمج.

### التحكم

| الإدخال          | الإجراء                                                         |
| ---------------- | --------------------------------------------------------------- |
| WASD / الأسهم    | الحركة                                                          |
| Shift            | الجري السريع                                                    |
| الفأرة           | النظر حولك                                                      |
| E                | التفاعل (التقاط صندوق، تعبئة رف، الدفع، الطرفية، حاوية القمامة) |
| Q                | إسقاط الصندوق الذي تحمله                                        |
| L                | إعادة محاولة قفل الفأرة بعد رفض/انتهاء طلب Pointer Lock         |
| Esc              | إيقاف مؤقت / الإعدادات                                          |
| B                | إظهار/إخفاء شريط البناء                                         |
| R / F / G / X    | تدوير / إزالة / نقل / إلغاء أثناء تثبيت الأثاث                  |
| M                | إظهار/إخفاء واجهة المدينة                                       |
| عصا اللمس        | الحركة (الهاتف/التابلت)                                         |
| السحب على الشاشة | النظر حولك (الهاتف/التابلت)                                     |
| أزرار اللمس      | تفاعل / إسقاط / جري (الهاتف/التابلت)                            |

الحركة نسبية إلى اتجاه الكاميرا (زر W يسير دائمًا حيث تنظر). تُطبَّع مفاتيح الحركة على `event.code` الفيزيائي، فلا تضيع مدخلات الحركة بسبب تخطيط لوحة المفاتيح أو المفاتيح المعدّلة، وتُمسح المفاتيح المضغوطة عند فقدان التركيز. تتوقف اللعبة عندما تفقد النافذة التركيز أو تصبح الصفحة مخفية. أما تحرير قفل الفأرة بينما النافذة ما زالت في التركيز فلا **يوقف** اللعبة: تستمر الحركة بـ WASD، والنقر على الساحة يعيد التقاط الفأرة. على أجهزة اللمس تُستبدل واجهة Pointer Lock تلقائيًا بعناصر تحكم على الشاشة.

### حلقة اللعب

1. التقط صناديق التوصيل في الخارج (تُشير علامة مضيئة إلى التوصيلات الجديدة).
2. احمل الصندوق إلى الرف الذي يحمل المنتج المطابق واضغط **E** لإعادة التعبئة.
3. تتحول الصناديق الفارغة إلى نفايات مسطّحة — احملها إلى حاوية القمامة للحصول على مكافأة إعادة تدوير.
4. يأخذ العملاء المنتجات ويصطفون عند الصندوق. اضغط **E** عند الصندوق لإتمام الدفع:
   - **البطاقة:** أدخل المبلغ الإجمالي بدقة.
   - **النقد:** انقر فئات الأوراق والعملات لإعطاء الباقي بدقة.
   - **أمين الصندوق** المُوظَّف يخدم العملاء تلقائيًا.
5. استخدم **طرفية المتجر** من أجل:
   - **📦 طلب المخزون** — شراء صناديق بالجملة (تتقلب الأسعار يوميًا).
   - **💲 التسعير** — حدّد سعر الرف لكل منتج (±0.10$، واستعادة الافتراضي). لا يمكنك البيع بأقل من سعر الجملة الحالي؛ ويُعرض هامش الربح ونسبته.
   - **📜 التراخيص** — افتح خطوط منتجات جديدة.
   - **🔨 البناء / الأثاث** — شريط البناء داخل اللعبة (**B**) يضع الأرفف (150$)، الثلاجات (280$) والمجمدات (360$) في أي مكان على الأرض المفتوحة، مع منتقي منتجات لمخزون الرف. يبدأ المتجر بـ 12 موضع رف؛ وكل توسعة تضيف غرفة ومدخلًا و4 مواضع إضافية (المستويات 1–7، 36 موضعًا إجمالًا).
   - **👥 الموظفون** — توظيف عامل تعبئة و/أو أمين صندوق (تُخصم الأجور يوميًا).
   - **🎨 التخصيص** — إعادة تسمية لافتة المتجر ثلاثية الأبعاد.
   - **📊 التحليلات** — الإجماليات التراكمية، متوسط صافي الربح، أفضل يوم، نسبة الرضا، ومخطط أرباح آخر 7 أيام.
   - **🏆 الإنجازات** — سبعة إنجازات دائمة مع حالة الفتح.
6. يمتد اليوم من 8:00 صباحًا حتى 9:00 مساءً. عند الإغلاق راجع التقرير اليومي (الإيرادات، تكاليف المخزون، الأجور، الإيجار والمرافق، إعادة التدوير، مكافأة الهدف، الإنجازات الجديدة) وابدأ اليوم التالي بأسعار وتوصيلات جديدة.

### الأنظمة

- **السمعة (⭐ 0–5)** — يرفعها العملاء السعداء، ويخفضها الغاضبون (رفوف فارغة، طوابير طويلة، باقٍ خاطئ). تحدد وتيرة وصول العملاء الجدد (0 → 0.5×، 5 → 1.5×) وتظهر في أعلى الواجهة.
- **الهدف اليومي (🎯)** — هدف متغيّر واحد كل يوم (خدمة N عميلًا سعيدًا / كسب N دولارًا / إعادة تدوير N صندوقًا). إتمامه يمنح مكافأة عند الإغلاق؛ ويظهر التقدم في تبويب التسعير بالطرفية وفي التقرير اليومي.
- **التحليلات (📊)** — يُخزَّن كل يوم مغلق في `state.history` (آخر 60 يومًا)؛ وتعرض الطرفية الإجماليات التراكمية ومتوسط الصافي وأفضل يوم ونسبة الرضا ومخطط أرباح 7 أيام. وتُضمَّن إحصاءات اليوم الجارية في اللوحة قبل الإغلاق.
- **الإنجازات (🏆)** — سبعة إنجازات دائمة (أول يوم، 1,000$ نقدًا، 5 نجوم، 50 عميلًا سعيدًا، 20 صندوقًا معاد تدويره، 4 تراخيص، يوم بلا أخطاء). تُفتح عند إغلاق اليوم أو أثناء الحفظ التلقائي أو عند تحميل حفظ قديم؛ وتظهر الإنجازات الجديدة كإشعار وفي التقرير اليومي.
- **مراجعات العملاء** — ينتهي التقرير اليومي بما يصل إلى ثلاث مراجعات مولّدة من طوابير اليوم والرفوف الفارغة والأسعار والبقشيش.
- **أنواع العملاء وتفضيلاتهم وصبرهم** — مرتاح سريع (1–2 منتجًا)، وتسوق عائلي (3–6)، وتسوق أسبوعي (5–8)، ولكل نوع صبر مختلف في طابور الدفع. يفضّل المتسوق فئة منتجات ويبدأ بها؛ ووجودها يمنحه بقشيشًا عند الدفع. ويتخطى النوع الحساس للسعر الرفوف التي يتجاوز سعرها حدّه، فرفع الأسعار يكلّفك مبيعات.
- **تكاليف التشغيل** — الإيجار (80$ يوميًا) إضافة إلى مرافق كل ثلاجة (6$ يوميًا) تُخصم عند الإغلاق.
- **التسعير الديناميكي** — تتحرك أسعار الجملة يوميًا؛ وسعر الرف مستقل ومقيّد بين التكلفة و4 أضعاف هامش الربح الافتراضي.
- **حسابات الدفع** — الفاتورة المعروضة والباقي المطلوب والتحقق من البطاقة تأتي كلها من `checkoutMath.js`، فلا يمكن أن يختلف ما تعرضه الواجهة عما تقبله اللعبة.
- **الإعدادات** — قائمة الإيقاف المؤقت توفر حساسية الفأرة، **مستوى الصوت**، و**الرسومات** (منخفض/متوسط/عالٍ: الظلال ودقة البكسل).
- **أمان WebGL** — يعمل فحص صغير قبل أن ينشئ Three.js المُصيّر. تحصل المتصفحات غير المدعومة على طبقة خطأ مقروءة بدلًا من ساحة فارغة؛ ويوقف `webglcontextlost` اللعبة، بينما يخفي `webglcontextrestored` الطبقة ويستأنف بسلاسة.
- **ميزانية العرض** — تُدمج مباني المدينة الثابتة وتصميمات المتجر ونماذج الديكورات وطاقم المتجر حسب المادة (`mergeStaticMeshes`)، وتُستخدم `InstancedMesh` لعلامات الشارع ونوافذ الواجهات المتكررة، وتتخطى منتجات الرف إسقاط الظلال الفردية، ويتجدد تمرير ظلال المدينة كل ثلاثة إطارات. تُصفّف عمليات بحث A\* للمارة وتُخزَّن مؤقتًا بدلًا من تشغيلها عدة مرات في الإطار.

يُحفظ التقدم تلقائيًا في `localStorage` (مخطط الحفظ v4، وترحّل الحفظات الأقدم تلقائيًا، والقيم التالفة تعود إلى افتراضيات آمنة). يضيف المخطط v4 بيانات `fixtures` و`businesses` المتحقَّق منها ويوسّع تخطيط الأرفف إلى 36 موضعًا فعليًا عبر سبعة مستويات. كل توسعة تفتح غرفة حقيقية بمدخل وأرضية وسقف ومصادمات جدران مُعاد بناؤها؛ وتُوضع الأرفف والديكورات عبر شريط البناء، ويحافظ الحفظ/التحميل على مستوى المتجر. الأعمال الخمسة المجاورة — Sunrise Bakery وCorner Café وGreen Cross Pharmacy وThread & Co. وVolt Electronics — لكل منها منصة تفاعل وعروض محدودة يوميًا ووردية مدفوعة اختيارية. تُجمَّع حفظات اللعب في كتابة واحدة مؤجلة وتُفرَّغ عند إخفاء الصفحة؛ أما الحفظ اليدوي وانتقالات الأيام فتُكتب فورًا. استخدم قائمة الإيقاف المؤقت للحفظ يدويًا أو لإعادة ضبط التقدم.

### الأصول ثلاثية الأبعاد (Blender → GLB)

يحتوي `public/models/` على مجموعة أصول Blender 5.2 → glTF 2.0: هيكل المتجر، منصات العرض، صندوق الدفع، اللاعب، أمين الصندوق، السيارة، مجموعة الشارع، المنزل، نموذج لكل منتج، و**اثنا عشر عميلًا مجهّزًا بالكامل بالهياكل العظمية** في `public/models/customers/` (6 ذكور و6 إناث عبر ست فئات عمرية من الأطفال إلى كبار السن، بما في ذلك المتسوقون في منتصف العمر). لكل عميل هيكل بشري من 22 عظمة، و18 حركة مُخبَزة (وقوف، مشي، مشي بالسلة/العربة، استدارة، التقاط/وضع، دفع، النظر حوله وغيرها)، وحوالي 20 ألف مثلث. يخزّنها `src/utils/AssetLoader.js` مؤقتًا وينسخ الهياكل بـ `SkeletonUtils.clone`؛ ويختار `src/entities/Customer.js` الشخصيات وفق أوزان ويقود حالة حركتها، بينما يضيف `CustomerProps.js` سلة اليد أو عربة التسوق. خط إنتاج الشخصيات الكامل موثق في [`assets/characters/README.md`](assets/characters/README.md). وإذا غاب أي نموذج، يُحتفظ بالشبكة الإجرائية الأصلية، فتعمل اللعبة رغم ذلك.

### بنية المشروع

```text
src/
  main.js                 الإقلاع + ربط حارس WebGL
  style.css               الواجهة والطبقات العلوية
  core/                   حلقة اللعبة، الإدخال، الصوت، نظام الحفظ، حارس WebGL
  world/                  عالم المتجر، الإضاءة، مصنع الأرفف (ذاكرة أصول مشتركة)
  entities/               اللاعب، ذكاء/نموذج العميل، الموظفون
  systems/                التفاعل، التوصيل، الدفع + حسابات الدفع، الاقتصاد،
                          التسعير، السمعة، الأهداف، التحليلات، الإنجازات
  ui/                     واجهة HUD/الطرفية/الإيقاف/الدفع/الملخص
  data/                   المنتجات، التراخيص، ثوابت التخطيط، كتالوج البناء، الأعمال، الضبط
  utils/                  الرياضيات، نسيج Canvas، مساعدات الشبكات، محمّل GLB
public/
  models/                 نماذج GLB من Blender (المتجر، الديكورات، المنتجات، 12 عميلًا مجهّزًا)
assets/characters/        مصادر Blender، صادرات GLB، البيانات الوصفية، الصور وتوثيق خط الإنتاج
tests/
  *.test.js               مجموعات وحدة للتحكم، الكاميرا، المدينة، المتجر، البناء،
                          التفاعل، الدفع، الحفظ، التقدم، العملاء، أنشطة المتجر،
                          دمج الشبكات الثابتة وWebGL (node:test)
e2e/
  game.spec.js            إقلاع Playwright، تبويبات الطرفية، الطلب، إغلاق اليوم
.github/
  workflows/ci.yml        فحوصات lint والتنسيق والوحدة والبناء وE2E
```

يشغّل `npm test` جميع اختبارات الوحدة البالغ عددها 103 دون أي تبعيات اختبار (`node --test`). ويشغّل `npm run test:e2e` اثنتي عشرة رحلة Playwright ضد بناء الإنتاج.
