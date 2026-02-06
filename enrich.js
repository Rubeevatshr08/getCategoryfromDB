import fs from 'fs';
import csv from 'csv-parser';
import fetch from 'node-fetch';
import dotenv from 'dotenv';

dotenv.config();

/* ================= CONFIG ================= */

const INPUT_CSV = 'input.csv';
const OUTPUT_CSV = 'output.csv';

const ALLOWED_CATEGORIES = [
  'fun',
  'startups',
  'ideas',
  'designs',
  'games',
  'fashion_and_beauty',
  'portfolios',
  'information',
  'others'
];

/* ============== EXA DESCRIPTION ============== */

async function summarizeWebsiteWithExa(url) {
  const res = await fetch('https://api.exa.ai/contents', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': process.env.EXA_API_KEY,
    },
    body: JSON.stringify({
      urls: [url],
      text: { max_characters: 1000 },
      summary: { query: url },
    }),
  });

  if (!res.ok) {
    throw new Error(await res.text());
  }

  const data = await res.json();
  const result = data.results?.[0];

  return {
    summary: result?.summary || result?.text || '',
    title: result?.title || '',
  };
}

/* ============== GROQ TAGS (DIRECT) ============== */

async function generateMetaTagsWithLLM(summary, title) {
  const prompt = `Analyze this website and select 5-10 relevant tags from the ALLOWED LIST.

Title: ${title || 'N/A'}
Summary: ${summary}

ALLOWED LIST:
${ALLOWED_CATEGORIES.join(', ')}

Return ONLY comma-separated values.`;

  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile',
      temperature: 0.3,
      messages: [
        { role: 'system', content: 'You are a website categorization assistant.' },
        { role: 'user', content: prompt },
      ],
    }),
  });

  if (!res.ok) {
    throw new Error(await res.text());
  }

  const data = await res.json();
  const raw = data.choices?.[0]?.message?.content || '';

  const tags = raw
    .split(',')
    .map(t => t.trim().toLowerCase())
    .filter(t => ALLOWED_CATEGORIES.includes(t));

  return tags.join(', ');
}

/* ============== MAIN PIPELINE ============== */

async function run() {
  const rows = [];

  fs.createReadStream(INPUT_CSV)
    .pipe(csv())
    .on('data', row => rows.push(row))
    .on('end', async () => {
      const out = fs.createWriteStream(OUTPUT_CSV);
      out.write('url,description,tags\n');

      for (const row of rows) {
        const url = row.url;
        let description = row.description || '';
        let tags = row.tags || '';

        let title = '';

        // SCENARIO HANDLING (MIN COST)
        if (!description) {
          const exa = await summarizeWebsiteWithExa(url);
          description = exa.summary;
          title = exa.title;
        }

        if (!tags && description) {
          tags = await generateMetaTagsWithLLM(description, title);
        }

        out.write(
          `"${url}","${description.replace(/"/g, '""')}","${tags}"\n`
        );

        console.log(`✔ Processed: ${url}`);
      }

      out.end();
      console.log('✅ CSV ENRICHMENT COMPLETE');
    });
}

async function testSingleUrl() {
  const TEST_URL = 'https://weirdorconfusing.com/'; // 👈 change this

  console.log('🔍 Testing URL:', TEST_URL);

  try {
    // 1️⃣ Description via EXA
    const { summary, title } = await summarizeWebsiteWithExa(TEST_URL);

    console.log('\n📄 TITLE:\n', title);
    console.log('\n📝 DESCRIPTION:\n', summary);

    // 2️⃣ Tags via GROQ
    const tags = await generateMetaTagsWithLLM(summary, title);

    console.log('\n🏷️ TAGS:\n', tags);

    console.log('\n✅ SINGLE URL TEST COMPLETED');
  } catch (err) {
    console.error('❌ TEST FAILED:', err.message);
  }
}
testSingleUrl();