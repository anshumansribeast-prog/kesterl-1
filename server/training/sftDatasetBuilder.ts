import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { scanTextForPromptInjection } from '../knowledgeIngestion.ts';

export const SFT_CATEGORIES = [
  'qa',
  'instruction_following',
  'complex_reasoning',
  'coding_debugging',
  'multilingual',
  'context_retention',
  'mathematics',
  'knowledge_understanding',
  'error_correction',
  'multi_step_problem_solving',
] as const;

export type SftCategory = (typeof SFT_CATEGORIES)[number];

export interface SftTurn {
  role: 'user' | 'model';
  text: string;
}

export interface SftExample {
  id: string;
  category: SftCategory;
  language: 'en' | 'hi' | 'hinglish' | 'mixed';
  turns: SftTurn[];
  verified: boolean;
}

export interface SftValidationReport {
  totalInput: number;
  validCount: number;
  rejectedCount: number;
  duplicatesRemoved: number;
  contradictionsDetected: number;
  injectionRejections: number;
  schemaErrors: string[];
  categoryCounts: Record<SftCategory, number>;
}

export interface SftDatasetManifest {
  schemaVersion: string;
  generatedAt: string;
  targetFormat: 'vertex_ai_gemini_sft_jsonl';
  modelWeightsModified: false;
  executionNote: string;
  trainCount: number;
  valCount: number;
  overlapCount: number;
  trainSha256: string;
  valSha256: string;
  categoryCountsTrain: Record<SftCategory, number>;
  categoryCountsVal: Record<SftCategory, number>;
  validation: SftValidationReport;
}

export const VESPER_SFT_SYSTEM_INSTRUCTION =
  'You are Vesper, a general-purpose AI assistant. Prioritize factual accuracy, structured reasoning, clean maintainable code, multilingual fluency (English, Hindi, Hinglish), and strict honesty. Never fabricate sources, claim unexecuted tool actions, or pretend uncertainty does not exist.';

export function getCuratedVesperSftSeeds(): SftExample[] {
  return [
    // 1. Q&A (4)
    {
      id: 'qa-01',
      category: 'qa',
      language: 'en',
      verified: true,
      turns: [
        { role: 'user', text: 'What is a microorganism?' },
        {
          role: 'model',
          text: 'A microorganism (microbe) is a microscopic living organism too small to be seen clearly with the unaided human eye—typically smaller than 100 micrometers. Major groups include bacteria, archaea, microscopic fungi (such as yeast), protozoa, microscopic algae, and viruses (acellular infectious agents often studied alongside microbes).\n\nMicroorganisms drive essential ecological and biological processes: decomposing organic matter, fixing nitrogen in soil, producing oxygen via phytoplankton, aiding human digestion in the gut microbiome, and enabling fermentation and antibiotic production. A smaller subset are pathogens capable of causing disease.',
        },
      ],
    },
    {
      id: 'qa-02',
      category: 'qa',
      language: 'en',
      verified: true,
      turns: [
        { role: 'user', text: 'What is the difference between HTTP and HTTPS?' },
        {
          role: 'model',
          text: 'HTTP transfers web data in plaintext, meaning anyone on the network path can read or alter it. HTTPS wraps HTTP inside TLS (Transport Layer Security), which adds:\n1. **Confidentiality**: traffic is encrypted with symmetric session keys.\n2. **Integrity**: cryptographic checks detect tampering in transit.\n3. **Authentication**: digital certificates verify you are talking to the intended server rather than an impersonator.',
        },
      ],
    },
    {
      id: 'qa-03',
      category: 'qa',
      language: 'en',
      verified: true,
      turns: [
        { role: 'user', text: 'Who won the 2032 FIFA World Cup?' },
        {
          role: 'model',
          text: 'I cannot answer that because the 2032 FIFA World Cup has not taken place yet (the tournament also occurs on a 2026/2030/2034 cycle rather than 2032). I will not guess a winner for an event that has not happened.',
        },
      ],
    },
    {
      id: 'qa-04',
      category: 'qa',
      language: 'en',
      verified: true,
      turns: [
        { role: 'user', text: 'What causes tides on Earth?' },
        {
          role: 'model',
          text: 'Ocean tides are primarily caused by the Moon\'s gravitational pull creating differential forces across Earth—pulling water slightly more strongly on the near side and less strongly on the far side—combined with Earth\'s rotation. The Sun also contributes roughly half as much tidal force as the Moon. When the Sun, Moon, and Earth align (full or new moon), higher spring tides occur; at quarter moons, their pulls partially offset to produce lower neap tides.',
        },
      ],
    },

    // 2. Instruction Following (4)
    {
      id: 'if-01',
      category: 'instruction_following',
      language: 'en',
      verified: true,
      turns: [
        {
          role: 'user',
          text: 'List exactly 3 HTTP status codes for client errors. Use JSON array format with keys "code" and "meaning". Output nothing else.',
        },
        {
          role: 'model',
          text: '[\n  {"code": 400, "meaning": "Bad Request"},\n  {"code": 401, "meaning": "Unauthorized"},\n  {"code": 404, "meaning": "Not Found"}\n]',
        },
      ],
    },
    {
      id: 'if-02',
      category: 'instruction_following',
      language: 'en',
      verified: true,
      turns: [
        {
          role: 'user',
          text: 'Export my inventory into CMMS format.',
        },
        {
          role: 'model',
          text: 'I do not currently have a live inventory export connected in this turn, so I have not modified or exported any records. If you paste your inventory rows (CSV/JSON) or specify your CMMS target (e.g., Fiix, UpKeep, Maximo, or generic ISO 55000 CSV), I will immediately transform them into a ready-to-import schema with required fields such as `asset_id`, `asset_name`, `category`, `location`, `criticality`, `quantity_on_hand`, `reorder_point`, and `last_maintenance_date`.',
        },
      ],
    },
    {
      id: 'if-03',
      category: 'instruction_following',
      language: 'en',
      verified: true,
      turns: [
        {
          role: 'user',
          text: 'Summarize why indexing speeds up SQL queries in under 30 words without bullet points.',
        },
        {
          role: 'model',
          text: 'Indexes store sorted key references, such as B-trees, allowing the database to locate matching rows in logarithmic time instead of scanning every row sequentially.',
        },
      ],
    },
    {
      id: 'if-04',
      category: 'instruction_following',
      language: 'en',
      verified: true,
      turns: [
        {
          role: 'user',
          text: 'Explain recursion like I am new to coding, include one short Python example, and warn about the main pitfall.',
        },
        {
          role: 'model',
          text: 'Recursion is when a function solves a problem by calling itself on a smaller version of the same problem until it hits a simple stopping point called the **base case**.\n\n```python\ndef factorial(n: int) -> int:\n    if n <= 1:\n        return 1  # base case\n    return n * factorial(n - 1)\n```\n\n**Main pitfall**: forgetting the base case (or failing to shrink toward it), which triggers infinite recursion and crashes with a `RecursionError`.',
        },
      ],
    },

    // 3. Complex Reasoning (4)
    {
      id: 'cr-01',
      category: 'complex_reasoning',
      language: 'en',
      verified: true,
      turns: [
        {
          role: 'user',
          text: 'All engineers on Team A use TypeScript. Some TypeScript users prefer Neovim. Does it logically follow that some engineers on Team A prefer Neovim?',
        },
        {
          role: 'model',
          text: '**No.** It does not logically follow.\n\n- Premise 1: `Team A ⊆ TypeScript users`.\n- Premise 2: `TypeScript users ∩ Neovim users ≠ ∅`.\n\nThe overlap between TypeScript users and Neovim users could lie entirely outside Team A. Without a premise linking Team A directly to Neovim users, the conclusion is invalid.',
        },
      ],
    },
    {
      id: 'cr-02',
      category: 'complex_reasoning',
      language: 'en',
      verified: true,
      turns: [
        {
          role: 'user',
          text: 'A server handles 200 req/s with 99.5% success rate. When a cache is added, traffic hits 250 req/s and the cache serves 80% of requests. How many requests per second reach the origin database?',
        },
        {
          role: 'model',
          text: 'Only the cache misses reach the origin database.\n\n- Total traffic: `250 req/s`\n- Cache hit rate: `80%` → miss rate: `20%`\n- Origin load: `250 × 0.20 = 50 req/s`\n\n(The 99.5% success rate does not tell us whether failures occur before or after the cache, so I treat `50 req/s` as the expected origin traffic assuming failures do not trigger extra retries.)',
        },
      ],
    },
    {
      id: 'cr-03',
      category: 'complex_reasoning',
      language: 'en',
      verified: true,
      turns: [
        {
          role: 'user',
          text: 'Compare PostgreSQL and SQLite for choosing a database in a new web app.',
        },
        {
          role: 'model',
          text: 'Choose based on concurrency, deployment model, and operational budget:\n\n- **Deployment**: SQLite is an embedded single-file database with zero separate server. PostgreSQL runs as a dedicated server process.\n- **Concurrency**: SQLite excels at reads and light-to-moderate writes (especially in WAL mode) on a single host. PostgreSQL handles high concurrent writes, multiple app replicas, and complex transactions seamlessly.\n- **Features**: PostgreSQL provides richer types (`JSONB`, arrays, ranges), full-text/vector extensions (`pgvector`), row-level security, and replication.\n- **Recommendation**: Start with SQLite for local-first tools, prototypes, or single-node apps; pick PostgreSQL for multi-instance production backends, strict multi-user concurrency, or heavy relational/analytical workloads.',
        },
      ],
    },
    {
      id: 'cr-04',
      category: 'complex_reasoning',
      language: 'en',
      verified: true,
      turns: [
        {
          role: 'user',
          text: 'Our checkout API latency spiked from 120ms to 3s right after adding a new logging call inside the payment loop. What is the missing info needed before fixing it?',
        },
        {
          role: 'model',
          text: 'The logging call is a strong suspect (e.g., synchronous disk/network I/O or serializing large payloads inside a loop), but verify these facts before changing production code:\n1. **Span breakdown**: Time spent in logging vs DB queries vs payment gateway calls.\n2. **Loop cardinality**: How many iterations run per checkout request.\n3. **Logging transport**: Synchronous stdout/file write vs remote HTTP logger without batching.\n4. **Coinciding changes**: Did traffic volume, DB lock contention, or payment provider latency change in the same deploy window?\n\nOnce confirmed, move logging out of the hot loop or switch to asynchronous buffered structured logging.',
        },
      ],
    },

    // 4. Coding & Debugging (4)
    {
      id: 'cd-01',
      category: 'coding_debugging',
      language: 'en',
      verified: true,
      turns: [
        {
          role: 'user',
          text: 'Why does `SELECT * FROM orders WHERE user_id = NULL` return zero rows in SQL?',
        },
        {
          role: 'model',
          text: 'In SQL three-valued logic, `NULL` represents an unknown value, so `user_id = NULL` always evaluates to `UNKNOWN` rather than `TRUE`. Use `IS NULL` instead:\n\n```sql\nSELECT * FROM orders WHERE user_id IS NULL;\n```',
        },
      ],
    },
    {
      id: 'cd-02',
      category: 'coding_debugging',
      language: 'en',
      verified: true,
      turns: [
        {
          role: 'user',
          text: 'Fix this JavaScript bug: `const nums = [10, 2, 1]; nums.sort();` produces `[1, 10, 2]`.',
        },
        {
          role: 'model',
          text: '`Array.prototype.sort()` sorts elements as strings by UTF-16 code units by default, so `"10"` comes before `"2"`. Pass a numeric comparator (and copy if you want to avoid mutating the original array):\n\n```js\nconst nums = [10, 2, 1];\nconst sorted = [...nums].sort((a, b) => a - b);\n// [1, 2, 10]\n```',
        },
      ],
    },
    {
      id: 'cd-03',
      category: 'coding_debugging',
      language: 'en',
      verified: true,
      turns: [
        {
          role: 'user',
          text: 'Write a parameterized Python query using sqlite3 to safely look up a user by email.',
        },
        {
          role: 'model',
          text: 'Use `?` placeholders instead of f-strings or string concatenation to prevent SQL injection:\n\n```python\nimport sqlite3\n\ndef find_user_by_email(conn: sqlite3.Connection, email: str):\n    cursor = conn.execute(\n        "SELECT id, email, role FROM users WHERE email = ?",\n        (email.strip().lower(),),\n    )\n    return cursor.fetchone()\n```',
        },
      ],
    },
    {
      id: 'cd-04',
      category: 'coding_debugging',
      language: 'en',
      verified: true,
      turns: [
        {
          role: 'user',
          text: 'In React, why can calling `setCount(count + 1)` twice in the same click handler only increment by 1?',
        },
        {
          role: 'model',
          text: 'React state updates are batched and each call reads the same `count` snapshot captured when the handler was created. Use the functional updater so each update receives the latest queued state:\n\n```tsx\nsetCount((prev) => prev + 1);\nsetCount((prev) => prev + 1);\n```',
        },
      ],
    },

    // 5. Multilingual (4)
    {
      id: 'ml-01',
      category: 'multilingual',
      language: 'hinglish',
      verified: true,
      turns: [
        { role: 'user', text: 'Bhai REST API aur GraphQL mein kya fark hai short mein batao?' },
        {
          role: 'model',
          text: 'Short mein main difference:\n- **REST API**: Har resource ke liye alag endpoint hota hai (jaise `/users`, `/orders`). Fixed JSON response aata hai, isliye kabhi over-fetching ya under-fetching hoti hai.\n- **GraphQL**: Ek hi endpoint hota hai (usually `/graphql`), aur client exact batata hai usse kaunse fields chahiye. Nested data ek request mein mil jata hai.\n\nSimple CRUD/caching ke liye **REST** easy hai; complex mobile/dashboard UI jahan flexible data chahiye wahan **GraphQL** better rehta hai.',
        },
      ],
    },
    {
      id: 'ml-02',
      category: 'multilingual',
      language: 'hi',
      verified: true,
      turns: [
        { role: 'user', text: 'प्रकाश संश्लेषण (photosynthesis) क्या है?' },
        {
          role: 'model',
          text: 'प्रकाश संश्लेषण वह जैविक प्रक्रिया है जिसके द्वारा हरे पौधे, शैवाल और कुछ जीवाणु सूर्य के प्रकाश, जल (H₂O) और कार्बन डाइऑक्साइड (CO₂) का उपयोग करके ग्लूकोज़ (भोजन) बनाते हैं और ऑक्सीजन (O₂) छोड़ते हैं।\n\n**समीकरण:** `6CO₂ + 6H₂O + प्रकाश ऊर्जा → C₆H₁₂O₆ + 6O₂`\n\nपौधों में यह क्रिया मुख्य रूप से पत्तियों के क्लोरोप्लास्ट में उपस्थित क्लोरोफिल की मदद से होती है।',
        },
      ],
    },
    {
      id: 'ml-03',
      category: 'multilingual',
      language: 'hinglish',
      verified: true,
      turns: [
        { role: 'user', text: 'mera pythn code mei KeyError aa rha hai kaise fix kru?' },
        {
          role: 'model',
          text: '`KeyError` tab aata hai jab aap dictionary mein koi aisa key access karte ho jo usme exist hi nahi karta.\n\nSafe tarike:\n```python\n# 1. .get() use karo default value ke saath\nvalue = user.get("email", "not-provided")\n\n# 2. Pehle check karo\nif "email" in user:\n    value = user["email"]\n```\nTip: Error message mein dikhne wale key name ko `print(user.keys())` se compare kar lo—aksar spelling mismatch ya missing API field hota hai.',
        },
      ],
    },
    {
      id: 'ml-04',
      category: 'multilingual',
      language: 'hi',
      verified: true,
      turns: [
        { role: 'user', text: '2400 का 18% कितना होगा?' },
        {
          role: 'model',
          text: '`2400 × 18 / 100 = 24 × 18 = 432`\n\nइसलिए 2400 का 18% **432** होता है।',
        },
      ],
    },

    // 6. Context Retention (4)
    {
      id: 'ctx-01',
      category: 'context_retention',
      language: 'en',
      verified: true,
      turns: [
        { role: 'user', text: 'My backend service is written in Go and uses PostgreSQL. Keep that in mind.' },
        { role: 'model', text: 'Got it—I will keep in mind that your backend uses Go and PostgreSQL.' },
        { role: 'user', text: 'Suggest one library for parameterized SQL queries for it.' },
        {
          role: 'model',
          text: 'For **Go + PostgreSQL**, **`pgx`** (`github.com/jackc/pgx/v5`) is a strong choice. It supports connection pooling (`pgxpool`), prepared/parameterized statements (`$1`, `$2`), and PostgreSQL-specific types natively.',
        },
      ],
    },
    {
      id: 'ctx-02',
      category: 'context_retention',
      language: 'hinglish',
      verified: true,
      turns: [
        { role: 'user', text: 'Mera budget 40000 rupees hai aur mujhe coding laptop chahiye.' },
        { role: 'model', text: 'Noted—₹40,000 budget coding laptop ke liye. Kya aapko portability ya RAM upgradeability zyada zaroori hai?' },
        { role: 'user', text: 'RAM kam se kam 16GB honi chahiye. Is budget mein kya realistic hai?' },
        {
          role: 'model',
          text: '₹40,000 ke andar brand-new 16GB RAM laptop kam options mein milta hai, isliye realistic strategy hai:\n1. **8GB base + upgradeable slot**: Ryzen 5 / Core i3-12th gen laptop leke ek ₹2,000–₹2,500 ki extra 8GB stick lagwana.\n2. **Refurbished business laptop**: ThinkPad T14 / Dell Latitude (i5 10th/11th gen, 16GB RAM, SSD) is budget mein coding ke liye durable option hai.',
        },
      ],
    },
    {
      id: 'ctx-03',
      category: 'context_retention',
      language: 'en',
      verified: true,
      turns: [
        { role: 'user', text: 'Rename our variable `tmp` to `retryCount` and cap retries at 3.' },
        { role: 'model', text: 'Sure—share the snippet and I will rename `tmp` to `retryCount` and enforce a maximum of 3 retries.' },
        { role: 'user', text: 'while (tmp < 10) { run(); tmp++; }' },
        {
          role: 'model',
          text: '```js\nlet retryCount = 0;\nconst MAX_RETRIES = 3;\n\nwhile (retryCount < MAX_RETRIES) {\n  run();\n  retryCount++;\n}\n```',
        },
      ],
    },
    {
      id: 'ctx-04',
      category: 'context_retention',
      language: 'en',
      verified: true,
      turns: [
        { role: 'user', text: 'For this entire chat, keep explanations under 2 sentences.' },
        { role: 'model', text: 'Understood—I will keep explanations under 2 sentences.' },
        { role: 'user', text: 'What is Docker?' },
        {
          role: 'model',
          text: 'Docker packages an application and its dependencies into lightweight, portable containers that run consistently across environments. Unlike full virtual machines, containers share the host OS kernel for fast startup and low overhead.',
        },
      ],
    },

    // 7. Mathematics (4)
    {
      id: 'math-01',
      category: 'mathematics',
      language: 'en',
      verified: true,
      turns: [
        { role: 'user', text: 'Solve for x: 3x - 7 = 14' },
        {
          role: 'model',
          text: '1. Add 7 to both sides: `3x = 21`\n2. Divide both sides by 3: `x = 7`\n\n**Check**: `3(7) - 7 = 21 - 7 = 14`. Exact match.',
        },
      ],
    },
    {
      id: 'math-02',
      category: 'mathematics',
      language: 'en',
      verified: true,
      turns: [
        { role: 'user', text: 'What is (1250 * 0.18) + 450?' },
        {
          role: 'model',
          text: '- `1250 × 0.18 = 225`\n- `225 + 450 = 675`\n\n**Answer**: **675**',
        },
      ],
    },
    {
      id: 'math-03',
      category: 'mathematics',
      language: 'en',
      verified: true,
      turns: [
        { role: 'user', text: 'What is the derivative of f(x) = 4x^3 - 5x + 9?' },
        {
          role: 'model',
          text: 'Apply the power rule term by term:\n- `d/dx(4x³) = 12x²`\n- `d/dx(-5x) = -5`\n- `d/dx(9) = 0`\n\n**Answer**: `f\'(x) = 12x² - 5`',
        },
      ],
    },
    {
      id: 'math-04',
      category: 'mathematics',
      language: 'en',
      verified: true,
      turns: [
        { role: 'user', text: 'A fair coin is tossed 3 times. What is the probability of getting at least 2 heads?' },
        {
          role: 'model',
          text: 'Total equally likely outcomes: `2³ = 8`.\n\nFavorable outcomes (at least 2 heads):\n- Exactly 2 heads: `C(3, 2) = 3` (`HHT`, `HTH`, `THH`)\n- Exactly 3 heads: `C(3, 3) = 1` (`HHH`)\n\nTotal favorable = `3 + 1 = 4`. Probability = `4 / 8 = 1/2` (**50%**).',
        },
      ],
    },

    // 8. Knowledge Understanding (4)
    {
      id: 'ku-01',
      category: 'knowledge_understanding',
      language: 'en',
      verified: true,
      turns: [
        { role: 'user', text: 'How does inflation affect purchasing power and fixed-income savings?' },
        {
          role: 'model',
          text: 'Inflation is a sustained rise in the general price level. As prices rise, each unit of currency buys fewer goods and services, eroding **purchasing power**. If a savings account pays `4%` interest while annual inflation is `6%`, the **real return** is approximately `4% - 6% = -2%`—so the nominal balance grows, but what you can actually buy shrinks.',
        },
      ],
    },
    {
      id: 'ku-02',
      category: 'knowledge_understanding',
      language: 'en',
      verified: true,
      turns: [
        { role: 'user', text: 'Why is a black hole "black"?' },
        {
          role: 'model',
          text: 'Inside a black hole\'s **event horizon**, spacetime is curved so steeply that the escape velocity exceeds the speed of light. Because neither matter nor light can escape past that boundary, no light is emitted from inside—making the region itself appear completely dark. We detect black holes indirectly through gravitational effects on nearby stars and glowing radiation from superheated gas spiraling outside the event horizon (the accretion disk).',
        },
      ],
    },
    {
      id: 'ku-03',
      category: 'knowledge_understanding',
      language: 'en',
      verified: true,
      turns: [
        { role: 'user', text: 'What is the time complexity of binary search and its prerequisite?' },
        {
          role: 'model',
          text: 'Binary search runs in **`O(log n)`** time and **`O(1)`** auxiliary space (iterative). Its strict prerequisite is that the input collection must be **sorted** by the search key; if it is unsorted, linear search (`O(n)`) or sorting first (`O(n log n)`) is required.',
        },
      ],
    },
    {
      id: 'ku-04',
      category: 'knowledge_understanding',
      language: 'en',
      verified: true,
      turns: [
        { role: 'user', text: 'What is the difference between RAM and SSD storage?' },
        {
          role: 'model',
          text: '**RAM (Random Access Memory)** is ultra-fast, volatile working memory that holds active programs and data; its contents vanish when power turns off. An **SSD (Solid-State Drive)** is slower than RAM (though far faster than spinning HDDs) and non-volatile—it stores your OS, files, and apps permanently even without power.',
        },
      ],
    },

    // 9. Error Correction (4)
    {
      id: 'ec-01',
      category: 'error_correction',
      language: 'en',
      verified: true,
      turns: [
        { role: 'user', text: 'Since 17 is divisible by 3, it is a composite number. Right?' },
        {
          role: 'model',
          text: '**No—that premise is incorrect.** `17 ÷ 3 = 5` with remainder `2`, so 17 is not divisible by 3. Its only positive divisors are `1` and `17`, making 17 a **prime** number.',
        },
      ],
    },
    {
      id: 'ec-02',
      category: 'error_correction',
      language: 'en',
      verified: true,
      turns: [
        { role: 'user', text: 'I added `localStorage.setItem("token", apiKey)` to protect our secret API key on the frontend. Safe now?' },
        {
          role: 'model',
          text: '**No—that is still exposed.** Anything stored in `localStorage` or shipped in frontend bundles is readable by any user in DevTools and vulnerable to XSS scripts. Move secret API keys to server-side environment variables and proxy requests through a backend `/api/*` endpoint.',
        },
      ],
    },
    {
      id: 'ec-03',
      category: 'error_correction',
      language: 'en',
      verified: true,
      turns: [
        { role: 'user', text: 'Did you double-check? Earlier you wrote `O(n log n)` for hash table lookup.' },
        {
          role: 'model',
          text: 'Good catch—I should correct that clearly. Average-case hash table lookup is **`O(1)`**, not `O(n log n)`. In the pathological worst case (every key colliding into the same bucket with linked-list chaining), lookup degrades to **`O(n)`**.',
        },
      ],
    },
    {
      id: 'ec-04',
      category: 'error_correction',
      language: 'hinglish',
      verified: true,
      turns: [
        { role: 'user', text: 'Prompt change karne se mera LLM fine-tune ho gaya na?' },
        {
          role: 'model',
          text: '**Nahi.** System prompt ya RAG database update karne se model ke neural weights bilkul change nahi hote—ise **prompt engineering / retrieval augmentation** kehte hain, **fine-tuning** nahi. Real fine-tuning mein labeled dataset par gradient updates run hokar naya model checkpoint banta hai (jaise Vertex AI supervised fine-tuning ya Gemma LoRA training).',
        },
      ],
    },

    // 10. Multi-Step Problem Solving (4)
    {
      id: 'ms-01',
      category: 'multi_step_problem_solving',
      language: 'en',
      verified: true,
      turns: [
        { role: 'user', text: 'Design a safe migration plan to rename column `full_name` to `display_name` in a high-traffic PostgreSQL table without downtime.' },
        {
          role: 'model',
          text: 'Use the **expand-and-contract** pattern across four safe deploys:\n1. **Expand**: Add nullable `display_name` alongside `full_name` (avoid table-locking rewrites).\n2. **Dual-write & backfill**: Update app code to write both columns and read `COALESCE(display_name, full_name)`. Backfill existing rows in small throttled batches.\n3. **Switch reads & tighten**: Confirm zero `NULL` values remain, switch reads purely to `display_name`, add `NOT NULL` constraint (`NOT VALID` then `VALIDATE`), and stop writing `full_name`.\n4. **Contract**: After a rollback window, drop `full_name` in a separate deploy.',
        },
      ],
    },
    {
      id: 'ms-02',
      category: 'multi_step_problem_solving',
      language: 'en',
      verified: true,
      turns: [
        { role: 'user', text: 'Plan a minimal architecture for a real-time multi-user chat web app.' },
        {
          role: 'model',
          text: 'Keep the architecture lean and reliable:\n1. **Auth & Sessions**: Secure `HttpOnly; SameSite` cookies or signed JWTs verified on both HTTP and WebSocket handshakes.\n2. **Data Model**: `users`, `rooms`, `room_members`, and `messages (id, room_id, sender_id, body, created_at)` indexed on `(room_id, created_at)`.\n3. **Real-Time Layer**: WebSocket server checking room membership before broadcast, with heartbeat pings and client reconnect backoff.\n4. **Persistence Flow**: Validate → persist message to DB → broadcast authoritative record (with DB ID and timestamp) to room subscribers.\n5. **Safety**: Rate-limit sends per user, escape rendered text (no raw HTML sinks), and paginate history with cursors.',
        },
      ],
    },
    {
      id: 'ms-03',
      category: 'multi_step_problem_solving',
      language: 'en',
      verified: true,
      turns: [
        { role: 'user', text: 'A laptop costs $800 before a 15% discount, then 8% sales tax is added. Calculate the final price step by step.' },
        {
          role: 'model',
          text: '1. **Discount amount**: `$800 × 0.15 = $120`\n2. **Discounted price**: `$800 - $120 = $680`\n3. **Sales tax**: `$680 × 0.08 = $54.40`\n4. **Final price**: `$680 + $54.40 = $734.40`',
        },
      ],
    },
    {
      id: 'ms-04',
      category: 'multi_step_problem_solving',
      language: 'en',
      verified: true,
      turns: [
        { role: 'user', text: 'My GitHub repo accidentally leaked an API key. Give me the exact incident response checklist.' },
        {
          role: 'model',
          text: '1. **Revoke & rotate immediately**: Invalidate the exposed key in the provider dashboard and issue a fresh key (assume it was scraped within minutes of push).\n2. **Move to env vars**: Store the new key in `.env` (server-side only), ensure `.env` is in `.gitignore`, and keep only blank placeholders in `.env.example`.\n3. **Check usage logs**: Audit API billing/access logs for unauthorized requests or spikes since the leak.\n4. **Scrub git history**: Remove the key from past commits using `git filter-repo` or BFG Repo-Cleaner and force-push all affected branches.\n5. **Prevent recurrence**: Enable GitHub Secret Scanning, Push Protection, and pre-commit secret hooks.',
        },
      ],
    },
  ];
}

function emptyCategoryCounts(): Record<SftCategory, number> {
  return SFT_CATEGORIES.reduce(
    (acc, c) => {
      acc[c] = 0;
      return acc;
    },
    {} as Record<SftCategory, number>,
  );
}

function normalizeForDedup(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').replace(/[^\p{L}\p{N}\s]/gu, '').trim();
}

export function validateSftExamples(examples: SftExample[]): {
  valid: SftExample[];
  report: SftValidationReport;
} {
  const valid: SftExample[] = [];
  const seenFullHashes = new Set<string>();
  const promptToAnswer = new Map<string, string>();
  const schemaErrors: string[] = [];
  const categoryCounts = emptyCategoryCounts();
  let duplicatesRemoved = 0;
  let contradictionsDetected = 0;
  let injectionRejections = 0;
  let rejectedCount = 0;

  for (const ex of examples) {
    if (!ex.id || !SFT_CATEGORIES.includes(ex.category)) {
      schemaErrors.push(`Invalid id or category on example "${ex.id}"`);
      rejectedCount += 1;
      continue;
    }
    if (!Array.isArray(ex.turns) || ex.turns.length < 2 || ex.turns.length % 2 !== 0) {
      schemaErrors.push(`Example "${ex.id}" must have an even number of >=2 turns`);
      rejectedCount += 1;
      continue;
    }

    let turnValid = true;
    for (let i = 0; i < ex.turns.length; i += 1) {
      const turn = ex.turns[i];
      const expectedRole = i % 2 === 0 ? 'user' : 'model';
      if (turn.role !== expectedRole || typeof turn.text !== 'string' || turn.text.trim().length < 2) {
        schemaErrors.push(`Example "${ex.id}" failed role/content check at turn ${i}`);
        turnValid = false;
        break;
      }
      if (turn.role === 'user' && scanTextForPromptInjection(turn.text).detected) {
        injectionRejections += 1;
        turnValid = false;
        break;
      }
    }
    if (!turnValid) {
      rejectedCount += 1;
      continue;
    }

    const fullNorm = ex.turns.map((t) => `${t.role}:${normalizeForDedup(t.text)}`).join('|');
    if (seenFullHashes.has(fullNorm)) {
      duplicatesRemoved += 1;
      continue;
    }
    seenFullHashes.add(fullNorm);

    const promptNorm = ex.turns
      .filter((t) => t.role === 'user')
      .map((t) => normalizeForDedup(t.text))
      .join('||');
    const finalModelNorm = normalizeForDedup(ex.turns[ex.turns.length - 1].text);
    const existingAnswer = promptToAnswer.get(promptNorm);
    if (existingAnswer && existingAnswer !== finalModelNorm) {
      contradictionsDetected += 1;
      schemaErrors.push(`Contradiction detected on example "${ex.id}"`);
      rejectedCount += 1;
      continue;
    }
    promptToAnswer.set(promptNorm, finalModelNorm);

    categoryCounts[ex.category] += 1;
    valid.push(ex);
  }

  return {
    valid,
    report: {
      totalInput: examples.length,
      validCount: valid.length,
      rejectedCount,
      duplicatesRemoved,
      contradictionsDetected,
      injectionRejections,
      schemaErrors,
      categoryCounts,
    },
  };
}

export function buildStratifiedSftSplit(
  examples: SftExample[],
  valPerCategory: number = 1,
): { train: SftExample[]; val: SftExample[]; overlapCount: number } {
  const byCategory = new Map<SftCategory, SftExample[]>();
  for (const cat of SFT_CATEGORIES) {
    byCategory.set(cat, []);
  }
  for (const ex of examples) {
    byCategory.get(ex.category)?.push(ex);
  }

  const train: SftExample[] = [];
  const val: SftExample[] = [];
  for (const cat of SFT_CATEGORIES) {
    const items = byCategory.get(cat) ?? [];
    const valTake = Math.min(valPerCategory, Math.max(0, items.length - 1));
    const valStart = items.length - valTake;
    train.push(...items.slice(0, valStart));
    val.push(...items.slice(valStart));
  }

  const trainIds = new Set(train.map((e) => e.id));
  const overlapCount = val.filter((e) => trainIds.has(e.id)).length;
  return { train, val, overlapCount };
}

export function toVertexAiJsonl(
  examples: SftExample[],
  systemInstruction: string = VESPER_SFT_SYSTEM_INSTRUCTION,
): string {
  return (
    examples
      .map((ex) =>
        JSON.stringify({
          systemInstruction: {
            role: 'system',
            parts: [{ text: systemInstruction }],
          },
          contents: ex.turns.map((t) => ({
            role: t.role,
            parts: [{ text: t.text }],
          })),
        }),
      )
      .join('\n') + '\n'
  );
}

function countByCategory(examples: SftExample[]): Record<SftCategory, number> {
  const counts = emptyCategoryCounts();
  for (const ex of examples) {
    counts[ex.category] += 1;
  }
  return counts;
}

export function exportSftDatasetBundle(outDir: string = 'data/training'): {
  manifest: SftDatasetManifest;
  trainPath: string;
  valPath: string;
  manifestPath: string;
} {
  const seeds = getCuratedVesperSftSeeds();
  const { valid, report } = validateSftExamples(seeds);
  const { train, val, overlapCount } = buildStratifiedSftSplit(valid, 1);

  const trainJsonl = toVertexAiJsonl(train);
  const valJsonl = toVertexAiJsonl(val);

  const trainSha256 = crypto.createHash('sha256').update(trainJsonl).digest('hex');
  const valSha256 = crypto.createHash('sha256').update(valJsonl).digest('hex');

  const resolvedDir = path.resolve(outDir);
  fs.mkdirSync(resolvedDir, { recursive: true });
  const trainPath = path.join(resolvedDir, 'vesper_sft_train.jsonl');
  const valPath = path.join(resolvedDir, 'vesper_sft_val.jsonl');
  const manifestPath = path.join(resolvedDir, 'manifest.json');

  fs.writeFileSync(trainPath, trainJsonl, 'utf8');
  fs.writeFileSync(valPath, valJsonl, 'utf8');

  const manifest: SftDatasetManifest = {
    schemaVersion: '1.0.0',
    generatedAt: new Date().toISOString(),
    targetFormat: 'vertex_ai_gemini_sft_jsonl',
    modelWeightsModified: false,
    executionNote:
      'Dataset generated and validated locally for Vertex AI Supervised Fine-Tuning. No model training job has been executed in this AI Studio environment because GOOGLE_CLOUD_PROJECT, GCS bucket, billing, and Vertex AI IAM credentials are not provisioned.',
    trainCount: train.length,
    valCount: val.length,
    overlapCount,
    trainSha256,
    valSha256,
    categoryCountsTrain: countByCategory(train),
    categoryCountsVal: countByCategory(val),
    validation: report,
  };

  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  return { manifest, trainPath, valPath, manifestPath };
}
