/* ============================================================================
 * منصة البحث العلمي لطلاب كلية الاقتصاد - جامعة غازي عنتاب
 * Backend Server (Node.js + Express)
 * ============================================================================
 */
const express     = require('express');
const cors        = require('cors');
const bodyParser  = require('body-parser');
const path        = require('path');
const fetch       = require('node-fetch');

const app  = express();
const PORT = process.env.PORT || 3000;

/* ----------- middleware ----------- */
app.use(cors());
app.use(bodyParser.json({ limit: '20mb' }));
app.use(bodyParser.urlencoded({ extended: true, limit: '20mb' }));
app.use(express.static(path.join(__dirname, 'public')));

/* ----------- helpers ----------- */
function getApiCfg(req) {
  const key   = req.headers['x-user-api-key']   || process.env.OPENAI_API_KEY  || '';
  const base  = req.headers['x-user-api-base']  || process.env.OPENAI_API_BASE || 'https://api.groq.com/openai/v1';
  const model = req.headers['x-user-api-model'] || process.env.OPENAI_API_MODEL|| 'llama-3.3-70b-versatile';
  return { key, base, model };
}

async function callLLM({ key, base, model }, messages, { temperature = 0.4, max_tokens = 4096 } = {}) {
  if (!key) throw new Error('لم يتم تكوين مفتاح الذكاء الاصطناعي. الرجاء إضافته من زر المفتاح في الأعلى.');
  const url = base.replace(/\/$/, '') + '/chat/completions';
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${key}`,
    },
    body: JSON.stringify({ model, messages, temperature, max_tokens }),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`AI provider error ${res.status}: ${txt.slice(0, 400)}`);
  }
  const json = await res.json();
  return json.choices?.[0]?.message?.content || '';
}

/* ----------- statistics utilities ----------- */
function mean(a)   { return a.reduce((s, x) => s + x, 0) / a.length; }
function variance(a){ const m = mean(a); return a.reduce((s, x) => s + (x - m) ** 2, 0) / a.length; }
function stddev(a) { return Math.sqrt(variance(a)); }
function median(a) { const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m-1] + s[m]) / 2; }
function sum(a)    { return a.reduce((s, x) => s + x, 0); }

function pearsonCorr(x, y) {
  const n = Math.min(x.length, y.length);
  const mx = mean(x.slice(0, n)), my = mean(y.slice(0, n));
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < n; i++) {
    const a = x[i] - mx, b = y[i] - my;
    num += a * b; dx += a * a; dy += b * b;
  }
  const r = num / Math.sqrt(dx * dy || 1);
  return { r, n };
}

function tTestIndependent(x, y) {
  const mx = mean(x), my = mean(y);
  const vx = variance(x), vy = variance(y);
  const nx = x.length, ny = y.length;
  const sp = ((nx - 1) * vx + (ny - 1) * vy) / (nx + ny - 2);
  const t  = (mx - my) / Math.sqrt(sp * (1 / nx + 1 / ny) || 1);
  const df = nx + ny - 2;
  return { t, df, mx, my, sx: Math.sqrt(vx), sy: Math.sqrt(vy) };
}

function anovaOneWay(groups) {
  const k = groups.length;
  const ns = groups.map(g => g.length);
  const N = sum(ns);
  const grandMean = sum(groups.map(g => sum(g))) / N;
  let ssBetween = 0, ssWithin = 0;
  groups.forEach(g => {
    const m = mean(g);
    ssBetween += g.length * (m - grandMean) ** 2;
    g.forEach(v => ssWithin += (v - m) ** 2);
  });
  const dfB = k - 1, dfW = N - k;
  const msB = ssBetween / dfB, msW = ssWithin / dfW;
  const F = msB / (msW || 1);
  return { F, dfB, dfW, ssBetween, ssWithin, msB, msW, grandMean };
}

function chiSquare(observed) {
  const rows = observed.length, cols = observed[0].length;
  const rowSums = observed.map(r => sum(r));
  const colSums = observed[0].map((_, j) => sum(observed.map(r => r[j])));
  const total = sum(rowSums);
  let chi2 = 0;
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const exp = (rowSums[i] * colSums[j]) / total;
      if (exp > 0) chi2 += ((observed[i][j] - exp) ** 2) / exp;
    }
  }
  const df = (rows - 1) * (cols - 1);
  return { chi2, df, total };
}

/* ----------- /api/test-key ----------- */
app.post('/api/test-key', async (req, res) => {
  try {
    const cfg = getApiCfg(req);
    const txt = await callLLM(cfg,
      [{ role: 'user', content: 'قل "اتصال ناجح" فقط بكلمتين.' }],
      { max_tokens: 20 });
    res.json({ success: true, message: txt, model: cfg.model });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

/* ----------- /api/research ----------- */
app.post('/api/research', async (req, res) => {
  try {
    const cfg = getApiCfg(req);
    const {
      topic, questions, hypotheses, objectives, methodology,
      depth = 'standard', style = 'academic', language = 'ar',
      references = 15, timeframe, geo, citationStyle = 'APA',
      extras = [],
    } = req.body || {};

    if (!topic) return res.status(400).json({ success: false, error: 'موضوع البحث مطلوب' });

    const sysMsg = `أنت باحث أكاديمي في كلية الاقتصاد بجامعة غازي عنتاب. اكتب بحوثاً علمية رصينة بأسلوب أكاديمي عربي راقٍ.
يجب أن يكون البحث:
- منظماً بأقسام واضحة (مقدمة، مراجعة أدبيات، منهجية، تحليل، نتائج، استنتاجات، توصيات، مراجع).
- يحتوي على نتائج محددة واستنتاجات وإجابة صريحة لأسئلة البحث.
- مدعوماً بمراجع علمية (${references} مرجعاً) بنمط ${citationStyle}.
- مكتوباً بـ Markdown مع عناوين # و ## و ### وقوائم وجداول حيث يلزم.
- اللغة: ${language === 'en' ? 'English' : 'العربية الفصحى الأكاديمية'}.`;

    const extrasTxt = Array.isArray(extras) && extras.length ? `\nأقسام إضافية مطلوبة: ${extras.join(', ')}.` : '';
    const userMsg = `موضوع البحث: ${topic}
${questions   ? 'أسئلة البحث: ' + questions   : ''}
${hypotheses  ? 'الفرضيات: '   + hypotheses  : ''}
${objectives  ? 'الأهداف: '    + objectives  : ''}
${methodology ? 'المنهجية: '   + methodology : ''}
${timeframe   ? 'الإطار الزمني: ' + timeframe : ''}
${geo         ? 'الإطار الجغرافي: ' + geo : ''}
عمق البحث: ${depth} | أسلوب الكتابة: ${style}${extrasTxt}

اكتب البحث الكامل الآن بلغة ${language === 'en' ? 'الإنجليزية' : 'العربية'} مع جميع الأقسام، النتائج، والاستنتاجات، وإجابة صريحة لكل سؤال من أسئلة البحث، وقائمة المراجع.`;

    const max_tokens = depth === 'deep' ? 7000 : depth === 'comprehensive' ? 8000 : 4500;
    const content = await callLLM(cfg,
      [{ role: 'system', content: sysMsg }, { role: 'user', content: userMsg }],
      { temperature: 0.5, max_tokens });

    res.json({ success: true, content, meta: { topic, depth, language, references, model: cfg.model } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/* ----------- /api/collect-data ----------- */
app.post('/api/collect-data', async (req, res) => {
  try {
    const cfg = getApiCfg(req);
    const { context, startYear, endYear, unit = '' } = req.body || {};
    if (!context || !startYear || !endYear) {
      return res.status(400).json({ success: false, error: 'السياق والسنوات مطلوبة' });
    }
    const sysMsg = `أنت محلل بيانات اقتصادية. مهمتك جمع بيانات زمنية حقيقية ودقيقة من المصادر الرسمية (البنك الدولي، IMF، البنوك المركزية، Karam Shaar Advisory للسلسلة السورية).
أعد البيانات بصيغة JSON صارمة بلا أي نص خارجي. هيكل JSON:
{
  "title": "عنوان موجز",
  "unit": "الوحدة",
  "source": "المصدر/المصادر",
  "series": [{"year": 2011, "value": 12.5, "note": "ملاحظة قصيرة اختيارية"}, ...],
  "summary": "ملخص قصير عن دلالة البيانات"
}
البيانات يجب أن تغطي كل سنة بين ${startYear} و ${endYear} شاملة.`;
    const userMsg = `اجمع البيانات لـ: ${context}\nالنطاق: ${startYear}-${endYear}\n${unit ? 'الوحدة: ' + unit : ''}\nأعد JSON فقط بلا أي شرح خارجي.`;

    const raw = await callLLM(cfg,
      [{ role: 'system', content: sysMsg }, { role: 'user', content: userMsg }],
      { temperature: 0.2, max_tokens: 3000 });

    // Extract JSON
    let parsed = null;
    const m = raw.match(/\{[\s\S]*\}/);
    if (m) {
      try { parsed = JSON.parse(m[0]); } catch (e) {}
    }
    if (!parsed || !Array.isArray(parsed.series)) {
      throw new Error('فشل تحليل بيانات JSON من النموذج. حاول مرة أخرى.');
    }
    res.json({ success: true, data: parsed, raw, model: cfg.model });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/* ----------- /api/analyze ----------- */
app.post('/api/analyze', async (req, res) => {
  try {
    const cfg = getApiCfg(req);
    const { values = [], labels = [], contextDescription = '' } = req.body || {};
    const nums = values.map(Number).filter(v => !isNaN(v));
    if (nums.length < 2) return res.status(400).json({ success: false, error: 'أدخل قيمتين رقميتين على الأقل' });

    const m = mean(nums), md = median(nums), sd = stddev(nums), v = variance(nums);
    const min = Math.min(...nums), max = Math.max(...nums);
    const range = max - min;
    const cv = (sd / m) * 100;

    const rows = nums.map((val, i) => {
      const dev = val - m;
      const z = sd ? dev / sd : 0;
      const pct = i > 0 ? ((val - nums[i-1]) / nums[i-1]) * 100 : 0;
      let status = 'طبيعي';
      if (Math.abs(z) > 2) status = 'شاذ جداً';
      else if (Math.abs(z) > 1) status = 'مرتفع/منخفض';
      return {
        index: i + 1,
        label: labels[i] || `قيمة ${i + 1}`,
        value: val,
        deviation: dev,
        zScore: z,
        pctChange: pct,
        status,
      };
    });

    // AI interpretation
    let interpretation = '';
    try {
      const prompt = `بيانات: ${JSON.stringify(nums)}\nالسياق: ${contextDescription || 'غير محدد'}\nالمتوسط=${m.toFixed(3)}، الانحراف=${sd.toFixed(3)}، CV=${cv.toFixed(2)}%، المدى=${range.toFixed(2)}.\nقدّم تفسيراً علمياً مختصراً (5-8 جمل) بالعربية مع التوصيات.`;
      interpretation = await callLLM(cfg,
        [
          { role: 'system', content: 'أنت محلل إحصائي خبير. اكتب تفسيرات علمية موجزة بالعربية.' },
          { role: 'user', content: prompt },
        ],
        { temperature: 0.4, max_tokens: 700 });
    } catch (e) { interpretation = 'تعذّر توليد التفسير الذكي: ' + e.message; }

    res.json({
      success: true,
      stats: { mean: m, median: md, stddev: sd, variance: v, min, max, range, cv, n: nums.length, sum: sum(nums) },
      rows,
      interpretation,
      model: cfg.model,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/* ----------- /api/advanced-stats ----------- */
app.post('/api/advanced-stats', async (req, res) => {
  try {
    const cfg = getApiCfg(req);
    const { test, x = [], y = [], groups = [], observed = [], context = {} } = req.body || {};
    let result = {};

    if (test === 'correlation' || test === 'pearson') {
      const xs = x.map(Number).filter(v => !isNaN(v));
      const ys = y.map(Number).filter(v => !isNaN(v));
      const c = pearsonCorr(xs, ys);
      result = { test: 'Pearson Correlation', ...c, strength:
        Math.abs(c.r) >= 0.7 ? 'قوية' :
        Math.abs(c.r) >= 0.4 ? 'متوسطة' :
        Math.abs(c.r) >= 0.2 ? 'ضعيفة' : 'مهملة',
        direction: c.r >= 0 ? 'طردية' : 'عكسية' };
    } else if (test === 't-test' || test === 'ttest') {
      const xs = x.map(Number).filter(v => !isNaN(v));
      const ys = y.map(Number).filter(v => !isNaN(v));
      result = { test: 'Independent t-Test', ...tTestIndependent(xs, ys) };
    } else if (test === 'anova') {
      const gs = groups.map(g => g.map(Number).filter(v => !isNaN(v))).filter(g => g.length);
      result = { test: 'One-Way ANOVA', ...anovaOneWay(gs) };
    } else if (test === 'chi-square' || test === 'chisquare') {
      result = { test: 'Chi-Square', ...chiSquare(observed) };
    } else {
      return res.status(400).json({ success: false, error: 'نوع الاختبار غير مدعوم' });
    }

    let interpretation = '';
    try {
      const prompt = `اختبار إحصائي: ${result.test}\nالنتائج: ${JSON.stringify(result)}\nالسياق: ${context.xName || ''} | ${context.yName || ''}\nقدّم تفسيراً علمياً مفصلاً (8-12 جملة) بالعربية، اذكر الدلالة الإحصائية والمعنى التطبيقي والتوصيات.`;
      interpretation = await callLLM(cfg,
        [
          { role: 'system', content: 'أنت إحصائي أكاديمي خبير. اكتب تفسيرات دقيقة بالعربية الأكاديمية.' },
          { role: 'user', content: prompt },
        ],
        { temperature: 0.4, max_tokens: 900 });
    } catch (e) { interpretation = 'تعذّر توليد التفسير: ' + e.message; }

    res.json({ success: true, result, interpretation, model: cfg.model });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/* ----------- /api/survey-analyze ----------- */
app.post('/api/survey-analyze', async (req, res) => {
  try {
    const cfg = getApiCfg(req);
    const { questions = [], responses = [], interviews = [], caseContext = '' } = req.body || {};

    // Quick quantitative summary per question
    const quant = questions.map((q, qi) => {
      const vals = responses.map(r => r[qi]).filter(v => v !== undefined && v !== null && v !== '');
      const numeric = vals.map(Number).filter(v => !isNaN(v));
      const isNum = numeric.length === vals.length && vals.length > 0;
      const out = { question: q.text || q.label || `سؤال ${qi + 1}`, type: q.type || 'text', n: vals.length };
      if (isNum && numeric.length) {
        out.mean   = mean(numeric);
        out.median = median(numeric);
        out.stddev = stddev(numeric);
        out.min    = Math.min(...numeric);
        out.max    = Math.max(...numeric);
      } else {
        const freq = {};
        vals.forEach(v => { const k = String(v); freq[k] = (freq[k] || 0) + 1; });
        out.frequencies = freq;
      }
      return out;
    });

    const sysMsg = `أنت باحث متخصص في تحليل دراسات الحالة (Mixed Methods). اكتب تقريراً متكاملاً يشمل:
1. ملخص تنفيذي.
2. الإطار المنهجي ودراسة الحالة.
3. التحليل الكمي (مع المؤشرات).
4. التحليل النوعي للمقابلات (المحاور والاقتباسات).
5. تثليث البيانات (Triangulation).
6. النتائج الرئيسية.
7. الاستنتاجات والتوصيات.
استخدم Markdown وعناوين واضحة وبالعربية الأكاديمية.`;
    const userMsg = `سياق دراسة الحالة: ${caseContext || 'غير محدد'}
عدد الأسئلة: ${questions.length} | عدد الردود: ${responses.length} | عدد المقابلات: ${interviews.length}
ملخص كمي تلقائي: ${JSON.stringify(quant).slice(0, 4000)}
نصوص المقابلات: ${JSON.stringify(interviews).slice(0, 4000)}

اكتب التقرير الكامل الآن.`;

    const content = await callLLM(cfg,
      [{ role: 'system', content: sysMsg }, { role: 'user', content: userMsg }],
      { temperature: 0.45, max_tokens: 5500 });

    res.json({ success: true, content, quantitative: quant, model: cfg.model });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/* ----------- /api/kobo/fetch ----------- */
app.post('/api/kobo/fetch', async (req, res) => {
  try {
    const { koboBase, koboToken, assetUid, limit = 1000 } = req.body || {};
    if (!koboBase || !koboToken || !assetUid) {
      return res.status(400).json({ success: false, error: 'يرجى إدخال خادم Kobo + التوكن + معرف النموذج' });
    }
    const base = koboBase.replace(/\/$/, '');
    const headers = { 'Authorization': `Token ${koboToken}`, 'Accept': 'application/json' };

    const formRes = await fetch(`${base}/api/v2/assets/${assetUid}/?format=json`, { headers });
    if (!formRes.ok) throw new Error(`فشل جلب النموذج (${formRes.status})`);
    const form = await formRes.json();

    const dataRes = await fetch(`${base}/api/v2/assets/${assetUid}/data/?format=json&limit=${limit}`, { headers });
    if (!dataRes.ok) throw new Error(`فشل جلب الردود (${dataRes.status})`);
    const data = await dataRes.json();
    const responses = data.results || [];

    // Extract questions from form content
    const survey = form.content?.survey || [];
    const questions = survey
      .filter(s => s.type && !['begin_group', 'end_group', 'begin_repeat', 'end_repeat', 'note'].includes(s.type))
      .map(s => ({
        name: s.name || s.$autoname,
        text: (s.label && (Array.isArray(s.label) ? s.label[0] : s.label)) || s.name,
        type: s.type,
      }));

    res.json({
      success: true,
      form: { name: form.name, uid: assetUid },
      questionCount: questions.length,
      responseCount: responses.length,
      questions,
      responses,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/* ----------- root + health ----------- */
app.get('/health', (req, res) => res.json({ ok: true, ts: Date.now() }));
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

/* ----------- start ----------- */
app.listen(PORT, '0.0.0.0', () => {
  console.log(`✅ GAU Eco Research server running on http://0.0.0.0:${PORT}`);
});
