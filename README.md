# منصة البحث العلمي - طلاب كلية الاقتصاد | جامعة غازي عنتاب

منصة بحث علمي متكاملة مدعومة بالذكاء الاصطناعي، تشمل:
- إنشاء بحوث علمية أكاديمية عميقة
- جمع البيانات الزمنية تلقائياً
- التحليل الإحصائي المتقدم (ارتباط، t-test، ANOVA، χ²)
- تحليل الاستبيانات والمقابلات (دراسات الحالة)
- تكامل مباشر مع KoboToolbox

## التشغيل المحلي

```bash
# 1. تثبيت الحزم
npm install

# 2. تشغيل الخادم
npm start

# الموقع سيعمل على
# http://localhost:3000
```

## متغيرات البيئة (اختيارية)

يمكنك تعيين مفتاح افتراضي للذكاء الاصطناعي عبر متغيرات البيئة، أو تركها فارغة وسيُدخل المستخدم مفتاحه من الواجهة:

```bash
export OPENAI_API_KEY="sk-..."           # أو gsk_ لـ Groq
export OPENAI_API_BASE="https://api.groq.com/openai/v1"
export OPENAI_API_MODEL="llama-3.3-70b-versatile"
export PORT=3000
```

## مزودو الذكاء الاصطناعي المدعومون

- **Groq** (مجاني): `https://api.groq.com/openai/v1`
- **OpenAI**: `https://api.openai.com/v1`
- **OpenRouter**: `https://openrouter.ai/api/v1`
- **DeepSeek**: `https://api.deepseek.com/v1`
- أي خدمة متوافقة مع OpenAI API

## بنية المشروع

```
gau_eco_research/
├── server.js              # خادم Node.js + Express
├── package.json           # الحزم
├── public/
│   ├── index.html         # الواجهة الرئيسية
│   └── static/
│       ├── css/           # ملفات CSS
│       ├── js/            # ملفات JavaScript
│       └── images/        # الصور (شعار الجامعة، صور المطورين)
└── README.md
```

## نقاط الـ API

| Endpoint | الغرض |
|----------|-------|
| `POST /api/test-key` | اختبار مفتاح الذكاء الاصطناعي |
| `POST /api/research` | توليد بحث علمي |
| `POST /api/collect-data` | جمع البيانات الزمنية |
| `POST /api/analyze` | التحليل الإحصائي الأساسي |
| `POST /api/advanced-stats` | اختبارات إحصائية متقدمة |
| `POST /api/survey-analyze` | تحليل الاستبيانات |
| `POST /api/kobo/fetch` | جلب البيانات من KoboToolbox |
