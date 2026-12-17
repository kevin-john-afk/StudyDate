/* ===================== storage helpers ===================== */
/* Uses Claude's built-in storage when this page is running inside a Claude
   artifact. When opened as a plain downloaded file (no window.storage),
   it falls back to the browser's own localStorage so the app still works. */
const hasCloudStorage = (typeof window.storage !== 'undefined');

async function storeGet(key){
  if(hasCloudStorage){
    try{ const r = await window.storage.get(key); return r ? JSON.parse(r.value) : null; }
    catch(e){ return null; }
  }
  try{ const v = localStorage.getItem('sd_'+key); return v ? JSON.parse(v) : null; }
  catch(e){ return null; }
}
async function storeSet(key, value){
  if(hasCloudStorage){
    try{ await window.storage.set(key, JSON.stringify(value)); }catch(e){ console.error('storage set failed', e); }
    return;
  }
  try{ localStorage.setItem('sd_'+key, JSON.stringify(value)); }catch(e){ console.error('storage set failed', e); }
}
async function storeDelete(key){
  if(hasCloudStorage){ try{ await window.storage.delete(key); }catch(e){} return; }
  try{ localStorage.removeItem('sd_'+key); }catch(e){}
}

/* ===================== app state ===================== */
const SWEET_MESSAGES = [
  "Nice one, baby! 💕",
  "Good job, baby! 🌟",
  "I'm proud of you, baby 🥹",
  "Yissss, galing! 🔥",
  "I love you, baby 💗"
];
const PRESET_COLORS = ["#C6407A","#5B5BD6","#2F8F7A","#C98A2E","#3F7A4E","#C1473F","#E0895F","#4C9BB0","#8A5FD6","#D6558C"];
const GRADIENT_PRESETS = [
  {fill:"linear-gradient(135deg,#FF8A65,#C6407A)", solid:"#C6407A", soft:"#fbe1dd"},
  {fill:"linear-gradient(135deg,#36D1DC,#5B5BD6)", solid:"#5B5BD6", soft:"#dde6f7"},
  {fill:"linear-gradient(135deg,#43E97B,#2F8F7A)", solid:"#2F8F7A", soft:"#d7f2e8"},
  {fill:"linear-gradient(135deg,#FDC830,#F37335)", solid:"#C98A2E", soft:"#fbe9d1"},
  {fill:"linear-gradient(135deg,#8E2DE2,#C6407A)", solid:"#8E2DE2", soft:"#ecdcf7"},
  {fill:"linear-gradient(135deg,#F953C6,#C1473F)", solid:"#C1473F", soft:"#f9dcd8"},
  {fill:"linear-gradient(135deg,#A18CD1,#FBC2EB)", solid:"#8A5FD6", soft:"#ece2f9"},
  {fill:"linear-gradient(135deg,#84FAB0,#4C9BB0)", solid:"#4C9BB0", soft:"#dcf1ee"},
  {fill:"linear-gradient(135deg,#FFDDE1,#E0895F)", solid:"#E0895F", soft:"#fbe7dc"},
];
const BG_PRESETS = ["#F3EFE6","#EFF3F0","#F0F0F5","#FBEEE6","#EAF2F6","#F6E9F2","#E8F0EC"];

/* subject auto-categorization for uploaded lectures */
const SUBJECT_KEYWORDS = {
  "Psychology": ["psycholog","cognitive","behavior","behaviour","personality","therapy","mental health","neuroscience","perception","emotion","motivation","conditioning","freud","piaget"],
  "Statistics": ["statistic","regression","variance","standard deviation","probability","hypothesis test","p-value","correlation","anova","sample size","confidence interval","distribution"],
  "Research": ["research method","methodology","qualitative","quantitative","survey design","literature review","research design","sampling method","data collection","case study","research question","validity","reliability"],
  "Biology": ["biolog","organism","dna","gene","genetic","ecosystem","evolution","photosynthesis","enzyme","mitosis","anatomy","physiolog","cell membrane"],
  "Chemistry": ["chemistr","chemical","molecule","reaction","compound","acid","base ","atom","bond","periodic table","stoichiometry"],
  "Physics": ["physics","force","velocity","acceleration","kinetic energy","momentum","quantum","electromagnetic","thermodynamics","newton"],
  "Mathematics": ["algebra","calculus","geometry","equation","theorem","integral","derivative","matrix","trigonometry"],
  "Computer Science": ["algorithm","programming","software","database","computer science","data structure","source code","variable","machine learning","artificial intelligence"],
  "Business": ["marketing","management","business plan","supply chain","strategy","entrepreneur","stakeholder","revenue model"],
  "Economics": ["economics","economy","market equilibrium","inflation","gdp","demand curve","supply curve","fiscal policy","monetary policy"],
  "Sociology": ["sociolog","society","social structure","socialization","inequality","community"],
  "History": ["historical","century","world war","revolution","empire","ancient civilization","dynasty","colonial"],
  "Literature": ["literature","novel","poem","poetry","literary","narrative structure","protagonist","theme analysis"],
  "Nursing / Health": ["nursing","patient care","clinical","diagnosis","medical","health care","disease","treatment plan","symptom","vital signs"],
  "Education": ["pedagogy","curriculum","classroom","teaching method","learning outcomes","lesson plan"],
  "Philosophy": ["philosoph","ethics","metaphysics","epistemology","moral reasoning"],
  "Law": ["legal","statute","constitution","contract law","litigation","jurisdiction"]
};
function detectSubjectCategory(text, name){
  const hay = ((name||"")+" "+(text||"")).toLowerCase().slice(0, 8000);
  let best = "General", bestScore = 0;
  for(const subject in SUBJECT_KEYWORDS){
    let score = 0;
    for(const kw of SUBJECT_KEYWORDS[subject]){
      let idx = 0, count = 0;
      while((idx = hay.indexOf(kw, idx)) !== -1){ count++; idx += kw.length; }
      score += count;
    }
    if((name||"").toLowerCase().includes(subject.toLowerCase())) score += 5;
    if(score > bestScore){ bestScore = score; best = subject; }
  }
  return bestScore>0 ? best : "General";
}
function formatDuration(totalSeconds){
  const s = Math.max(0, totalSeconds||0);
  const h = Math.floor(s/3600), m = Math.floor((s%3600)/60);
  if(h>0) return `${h}h ${m}m`;
  if(m>0) return `${m}m`;
  return `${s}s`;
}

let state = {
  screen:"loading",
  profile:null,
  categories:[],
  stats:{streak:0,bestStreak:0,totalAnswered:0,totalCorrect:0,messageIndex:0,quizzesCompleted:0,highestScore:0,totalStudySeconds:0},
  quiz:null,        // {categoryId, name, questions, index, selected, answered, timeLeft}
  toast:null,
  modal:null,        // 'upload' step object
  celebrate:null,
  wordOfDay:null,
  favoriteWords:[],
  searchQuery:"",
  searchResults:[],
  loadingLabel:null,
};

function setState(patch){ state = {...state, ...patch}; render(); }

function toast(msg){
  setState({toast:msg});
  setTimeout(()=>{ if(state.toast===msg) setState({toast:null}); }, 2600);
}

/* ===================== delight: click hearts & floating stars ===================== */
function spawnHeart(x, y){
  const heart = document.createElement('div');
  heart.className = 'click-heart';
  heart.textContent = Math.random() > 0.5 ? '💗' : '💕';
  heart.style.left = x + 'px';
  heart.style.top = y + 'px';
  heart.style.setProperty('--dx', (Math.random()*36 - 18).toFixed(0) + 'px');
  document.body.appendChild(heart);
  setTimeout(()=> heart.remove(), 900);
}
document.addEventListener('click', (e)=> spawnHeart(e.clientX, e.clientY));

function burstHearts(el){
  const rect = el.getBoundingClientRect();
  const cx = rect.left + rect.width/2;
  const cy = rect.top + rect.height/2;
  for(let i=0;i<8;i++){
    setTimeout(()=> spawnHeart(cx + (Math.random()*70-35), cy + (Math.random()*14-7)), i*45);
  }
}

function initFloatingStars(){
  const container = document.getElementById('floating-stars');
  if(!container) return;
  const symbols = ['✦','⭐','✧'];
  for(let i=0;i<14;i++){
    const star = document.createElement('span');
    star.className = 'floating-star';
    star.textContent = symbols[Math.floor(Math.random()*symbols.length)];
    star.style.left = Math.random()*100 + '%';
    star.style.fontSize = (10 + Math.random()*10) + 'px';
    star.style.animationDuration = (14 + Math.random()*14) + 's';
    star.style.animationDelay = (Math.random()*14) + 's';
    container.appendChild(star);
  }
}

/* ===================== init ===================== */
async function init(){
  initFloatingStars();
  const profile = await storeGet('profile');
  const stats = await storeGet('stats');
  const categories = (await storeGet('categories')) || [];
  const favoriteWords = (await storeGet('favoriteWords')) || [];
  state.profile = profile;
  state.stats = stats || state.stats;
  state.categories = categories;
  state.favoriteWords = favoriteWords;
  applyTheme(profile && profile.darkMode);
  if(profile && profile.loggedIn){
    document.documentElement.style.setProperty('--accent', profile.themeColor || "#C6407A");
    document.documentElement.style.setProperty('--accent-fill', profile.themeFill || profile.themeColor || "#C6407A");
    document.documentElement.style.setProperty('--accent-soft', profile.themeSoft || "#f2d6e3");
    if(!profile.darkMode) document.documentElement.style.setProperty('--bg', profile.bgColor || "#F3EFE6");
    setState({screen:'home', justLoggedIn:true});
  } else {
    setState({screen:'login'});
  }
}

/* ===================== login ===================== */
function mockOAuth(provider){
  setState({screen:'login', loadingAuth:provider});
  render();
  setTimeout(async ()=>{
    const name = provider === 'google' ? 'Google friend' : 'Facebook friend';
    const prior = state.profile || {};
    const profile = { ...prior, username:name, avatar:prior.avatar||null, themeColor:prior.themeColor||"#C6407A", loggedIn:true, provider };
    await storeSet('profile', profile);
    state.profile = profile;
    document.documentElement.style.setProperty('--accent', profile.themeColor);
    setState({screen:'home', loadingAuth:null, justLoggedIn:true});
  }, 900);
}
async function guestLogin(name){
  if(!name || !name.trim()) { toast("Type a name first, baby"); return; }
  const prior = state.profile || {};
  const profile = { ...prior, username:name.trim(), avatar:prior.avatar||null, themeColor:prior.themeColor||"#C6407A", loggedIn:true, provider:'guest' };
  await storeSet('profile', profile);
  state.profile = profile;
  document.documentElement.style.setProperty('--accent', profile.themeColor);
  setState({screen:'home', justLoggedIn:true});
}
async function logout(){
  const p = {...state.profile, loggedIn:false};
  await storeSet('profile', p);
  setState({profile:p, screen:'login'});
}

/* ===================== dark mode ===================== */
function applyTheme(isDark){
  document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
}
async function toggleDarkMode(){
  const isDark = !(state.profile && state.profile.darkMode);
  applyTheme(isDark);
  if(isDark){
    document.documentElement.style.removeProperty('--bg');
  } else if(state.profile && state.profile.bgColor){
    document.documentElement.style.setProperty('--bg', state.profile.bgColor);
  }
  const profile = {...state.profile, darkMode:isDark};
  await storeSet('profile', profile);
  setState({profile});
}

/* ===================== file -> text extraction ===================== */
if(window.pdfjsLib){
  pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
}
async function extractTextFromFile(file){
  const ext = file.name.split('.').pop().toLowerCase();
  const buf = await file.arrayBuffer();
  if(ext === 'pdf'){
    const doc = await pdfjsLib.getDocument({data:buf}).promise;
    let text = "";
    for(let i=1;i<=Math.min(doc.numPages,40);i++){
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      text += content.items.map(it=>it.str).join(" ") + "\n";
    }
    return text;
  } else if(ext === 'docx'){
    const result = await mammoth.extractRawText({arrayBuffer:buf});
    return result.value;
  } else if(ext === 'txt'){
    return new TextDecoder().decode(buf);
  }
  throw new Error("Please upload a PDF, DOCX, or TXT file.");
}

/* ===================== quiz generation via Claude API ===================== */
async function callClaude(promptText){
  const apiKey = state.profile && state.profile.apiKey;
  const headers = {"Content-Type":"application/json"};
  // Inside a Claude artifact, calls to api.anthropic.com are authenticated
  // automatically. Outside Claude (a downloaded file), we need the person's
  // own key, sent with the header Anthropic requires for direct-from-browser calls.
  if(apiKey){
    headers["x-api-key"] = apiKey;
    headers["anthropic-version"] = "2023-06-01";
    headers["anthropic-dangerous-direct-browser-access"] = "true";
  }
  let response;
  try{
    response = await fetch("https://api.anthropic.com/v1/messages", {
      method:"POST",
      headers,
      body: JSON.stringify({
        model:"claude-sonnet-4-6",
        max_tokens:2000,
        messages:[{role:"user", content:promptText}]
      })
    });
  }catch(e){
    throw new Error(apiKey
      ? "Couldn't reach the API — double check your API key and internet connection."
      : "This needs an Anthropic API key to work outside Claude. Add yours under your profile → API key.");
  }
  if(!response.ok){
    const errBody = await response.json().catch(()=>({}));
    throw new Error(apiKey
      ? "API error: " + (errBody?.error?.message || response.status)
      : "This needs an Anthropic API key to work outside Claude. Add yours under your profile → API key.");
  }
  const data = await response.json();
  const textBlock = (data.content||[]).map(b=>b.text||"").join("\n");
  const cleaned = textBlock.replace(/```json|```/g,"").trim();
  return JSON.parse(cleaned);
}

async function generateQuizFromNotes(rawText, categoryName){
  const trimmed = rawText.slice(0, 14000);
  const prompt = `You are making study flashcards for someone's lecture notes on "${categoryName}".
Read the notes below and write 8 multiple-choice quiz questions that test understanding of the material.
Return ONLY a JSON array, nothing else, no markdown fences. Each item must look exactly like:
{"question":"...", "options":["...","...","...","..."], "correctIndex":0, "explanation":"one short sentence"}
Make the 4 options plausible and only one clearly correct. Vary which index is correct.

NOTES:
"""${trimmed}"""`;
  const qs = await callClaude(prompt);
  return qs.filter(q=>q && q.question && Array.isArray(q.options) && q.options.length>=2);
}

/* ---- fully offline fallback: no API, no key, works everywhere ----
   Builds fill-in-the-blank questions straight from the uploaded text
   by picking meaningful sentences and blanking out a key term. */
const STOPWORDS = new Set(["the","this","that","with","from","have","has","had","were","are","was","will","would","could","should","which","their","there","here","when","where","what","who","whom","whose","these","those","then","than","also","such","some","any","each","every","other","another","more","most","much","many","very","only","just","about","into","over","under","between","during","before","after","because","while","since","until","although","however","therefore","thus","hence","being","been","into","your","yours"]);

function extractCandidateTerm(sentence){
  const words = sentence.split(/\s+/).map(w=>w.replace(/[^A-Za-z0-9\-']/g,''));
  let best=null;
  for(let i=1;i<words.length;i++){
    const w = words[i];
    if(!w || w.length<5) continue;
    if(STOPWORDS.has(w.toLowerCase())) continue;
    if(!best || w.length>best.length) best=w;
  }
  if(!best && words[0] && words[0].length>=5 && !STOPWORDS.has(words[0].toLowerCase())) best = words[0];
  return best;
}

function generateLocalQuiz(rawText, categoryName, count=8){
  const clean = rawText.replace(/\s+/g,' ').trim();
  const rawSentences = clean.split(/(?<=[.!?])\s+(?=[A-Z0-9])/);
  const sentences = rawSentences.map(s=>s.trim())
    .filter(s=> s.length>=45 && s.length<=220 && s.split(' ').length>=7);

  const items = [];
  const poolSet = new Set();
  sentences.forEach(s=>{
    const term = extractCandidateTerm(s);
    if(term){ items.push({sentence:s, term}); poolSet.add(term); }
  });
  const pool = Array.from(poolSet);
  if(items.length < 2 || pool.length < 4) return [];

  const shuffled = items.sort(()=>Math.random()-0.5);
  const used = new Set();
  const chosen = [];
  for(const it of shuffled){
    const key = it.term.toLowerCase();
    if(used.has(key)) continue;
    used.add(key);
    chosen.push(it);
    if(chosen.length>=count) break;
  }

  return chosen.map(({sentence, term})=>{
    const blanked = sentence.replace(term, '_____');
    let candidates = pool.filter(t=>t.toLowerCase()!==term.toLowerCase());
    candidates.sort((a,b)=> Math.abs(a.length-term.length) - Math.abs(b.length-term.length));
    const distractors = [];
    for(const c of candidates){
      if(distractors.length>=3) break;
      if(!distractors.some(d=>d.toLowerCase()===c.toLowerCase())) distractors.push(c);
    }
    const options = [term, ...distractors];
    for(let i=options.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [options[i],options[j]]=[options[j],options[i]]; }
    const correctIndex = options.findIndex(o=>o===term);
    return { question: `Fill in the blank: "${blanked}"`, options, correctIndex, explanation: sentence };
  }).filter(q=>q.options.length===4);
}

async function generateQuizForCategory(rawText, categoryName){
  const canUseAI = hasCloudStorage || (state.profile && state.profile.apiKey);
  if(canUseAI){
    try{
      const qs = await generateQuizFromNotes(rawText, categoryName);
      if(qs && qs.length) return {questions:qs, mode:'ai'};
    }catch(e){
      console.warn('AI quiz generation failed, falling back to offline mode:', e);
    }
  }
  return {questions: generateLocalQuiz(rawText, categoryName), mode:'offline'};
}

/* ---- true/false questions built from a lecture's own notes ---- */
async function generateTrueFalseFromNotes(rawText, categoryName){
  const trimmed = rawText.slice(0, 14000);
  const prompt = `You are making study flashcards for someone's lecture notes on "${categoryName}".
Read the notes below and write 8 true-or-false statements testing understanding of the material.
About half the statements should be TRUE — paraphrased directly from the notes. The other half should be FALSE — plausible-sounding statements that contradict or misstate something specific in the notes (e.g. swap a number, a name, or a key term).
Return ONLY a JSON array, nothing else, no markdown fences. Each item must look exactly like:
{"question":"...", "options":["True","False"], "correctIndex":0, "explanation":"if the statement is false, state the correct fact from the notes; if true, briefly confirm why, quoting the relevant idea from the notes"}
Use correctIndex 0 when the statement is True and 1 when it is False.

NOTES:
"""${trimmed}"""`;
  const qs = await callClaude(prompt);
  return qs.filter(q=>q && q.question && Array.isArray(q.options) && q.options.length===2);
}

/* ---- fully offline fallback for lecture true/false: build true statements
   straight from real sentences, and false ones by swapping in another
   sentence's key term. ---- */
function generateLocalTrueFalse(rawText, categoryName, count=8){
  const clean = rawText.replace(/\s+/g,' ').trim();
  const rawSentences = clean.split(/(?<=[.!?])\s+(?=[A-Z0-9])/);
  const sentences = rawSentences.map(s=>s.trim())
    .filter(s=> s.length>=45 && s.length<=220 && s.split(' ').length>=7);
  if(sentences.length < 4) return [];

  const shuffled = [...sentences].sort(()=>Math.random()-0.5).slice(0, count);
  return shuffled.map((s, i)=>{
    const makeFalse = i % 2 === 1;
    if(!makeFalse){
      return { question: s, options:["True","False"], correctIndex:0, explanation:"That's straight from your notes." };
    }
    const term = extractCandidateTerm(s);
    let falseStatement = null;
    if(term){
      const otherTerms = sentences.filter(o=>o!==s).map(extractCandidateTerm).filter(Boolean);
      const distractor = otherTerms.find(t=>t && t.toLowerCase()!==term.toLowerCase());
      if(distractor) falseStatement = s.replace(term, distractor);
    }
    if(!falseStatement) falseStatement = "It is NOT true that " + s.charAt(0).toLowerCase() + s.slice(1);
    return { question: falseStatement, options:["True","False"], correctIndex:1, explanation: `Actually, your notes say: "${s}"` };
  });
}

async function generateTrueFalseForCategory(rawText, categoryName){
  const canUseAI = hasCloudStorage || (state.profile && state.profile.apiKey);
  if(canUseAI){
    try{
      const qs = await generateTrueFalseFromNotes(rawText, categoryName);
      if(qs && qs.length) return {questions:qs, mode:'ai'};
    }catch(e){
      console.warn('AI true/false generation failed, falling back to offline mode:', e);
    }
  }
  return {questions: generateLocalTrueFalse(rawText, categoryName), mode:'offline'};
}

async function generateDailyTrivia(){
  const today = new Date().toISOString().slice(0,10);
  const cached = await storeGet('daily:'+today);
  if(cached) return cached;
  const topics = ["general knowledge","science","history","pop culture","geography","random fun facts"];
  const topic = topics[Math.floor(Math.random()*topics.length)];
  const prompt = `Write 8 fun, easy-to-medium multiple choice trivia questions about ${topic}.
Return ONLY a JSON array, no markdown fences, each item exactly:
{"question":"...", "options":["...","...","...","..."], "correctIndex":0, "explanation":"one short fun fact sentence"}`;
  try{
    const qs = await callClaude(prompt);
    await storeSet('daily:'+today, qs);
    return qs;
  }catch(e){
    return FALLBACK_TRIVIA;
  }
}

const FALLBACK_TRIVIA = [
  {question:"What planet is known as the Red Planet?", options:["Venus","Mars","Jupiter","Mercury"], correctIndex:1, explanation:"Mars looks reddish because of iron oxide (rust) on its surface."},
  {question:"How many continents are there?", options:["5","6","7","8"], correctIndex:2, explanation:"There are 7 widely recognized continents."},
  {question:"What is the capital of Japan?", options:["Kyoto","Seoul","Tokyo","Osaka"], correctIndex:2, explanation:"Tokyo has been Japan's capital since 1868."},
  {question:"What gas do plants absorb from the air?", options:["Oxygen","Carbon dioxide","Nitrogen","Helium"], correctIndex:1, explanation:"Plants use CO2 for photosynthesis."},
  {question:"Who painted the Mona Lisa?", options:["Michelangelo","Raphael","Da Vinci","Donatello"], correctIndex:2, explanation:"Leonardo da Vinci painted it in the early 1500s."}
];

/* ---- true/false trivia (daily) ---- */
async function generateDailyTrueFalse(){
  const today = new Date().toISOString().slice(0,10);
  const cached = await storeGet('tf:'+today);
  if(cached) return cached;
  const prompt = `Write 8 true-or-false study questions, a fun mix of general knowledge, science, and history, including a few common myths that are actually false.
Return ONLY a JSON array, no markdown fences, each item exactly:
{"question":"...", "options":["True","False"], "correctIndex":0, "explanation":"one short sentence explaining the fact"}
Use correctIndex 0 when the statement is True and 1 when it is False. Mix it up so not all answers are the same.`;
  try{
    const qs = await callClaude(prompt);
    await storeSet('tf:'+today, qs);
    return qs;
  }catch(e){
    return FALLBACK_TRUEFALSE;
  }
}
const FALLBACK_TRUEFALSE = [
  {question:"The Great Wall of China is visible from space with the naked eye.", options:["True","False"], correctIndex:1, explanation:"This is a popular myth — the wall is too narrow to be seen without aid from orbit."},
  {question:"Honey never spoils if it's stored properly.", options:["True","False"], correctIndex:0, explanation:"Honey's low moisture and acidity make it naturally resistant to spoiling for centuries."},
  {question:"Sharks are mammals.", options:["True","False"], correctIndex:1, explanation:"Sharks are fish — they breathe through gills and don't nurse their young."},
  {question:"An adult human body has 206 bones.", options:["True","False"], correctIndex:0, explanation:"Babies are born with about 300 bones, many of which fuse together by adulthood."},
  {question:"Lightning never strikes the same place twice.", options:["True","False"], correctIndex:1, explanation:"Tall structures, like the Empire State Building, are struck by lightning many times a year."},
  {question:"Bananas are botanically classified as berries.", options:["True","False"], correctIndex:0, explanation:"Botanically, bananas qualify as berries, while strawberries do not."},
  {question:"Goldfish only have a memory span of a few seconds.", options:["True","False"], correctIndex:1, explanation:"Studies show goldfish can remember things for months."},
  {question:"The Eiffel Tower can grow taller in the summer heat.", options:["True","False"], correctIndex:0, explanation:"Thermal expansion of the iron can add up to about 15 cm to its height."}
];

/* ---- vocabulary quiz (daily) ---- */
async function generateDailyVocab(){
  const today = new Date().toISOString().slice(0,10);
  const cached = await storeGet('vocab:'+today);
  if(cached) return cached;
  const prompt = `Write 8 vocabulary multiple-choice questions testing knowledge of interesting English words (a mix of everyday and moderately advanced words), with clear dictionary-style definitions similar to Merriam-Webster.
Each question should ask something like "What does '<word>' mean?" and give 4 answer options where only one is the correct definition and the other three are plausible but wrong.
Return ONLY a JSON array, no markdown fences, each item exactly:
{"question":"What does '...' mean?", "options":["...","...","...","..."], "correctIndex":0, "explanation":"the correct definition plus one short example sentence using the word"}`;
  try{
    const qs = await callClaude(prompt);
    await storeSet('vocab:'+today, qs);
    return qs;
  }catch(e){
    return FALLBACK_VOCAB;
  }
}
const FALLBACK_VOCAB = [
  {question:"What does 'ephemeral' mean?", options:["Lasting a very short time","Extremely heavy","Full of energy","Difficult to understand"], correctIndex:0, explanation:"Ephemeral means lasting for a very short time. Example: \"The cherry blossoms are ephemeral, lasting only about a week.\""},
  {question:"What does 'ubiquitous' mean?", options:["Rare and valuable","Present everywhere","Extremely loud","Old-fashioned"], correctIndex:1, explanation:"Ubiquitous means seeming to be everywhere at once. Example: \"Smartphones have become ubiquitous.\""},
  {question:"What does 'cogent' mean?", options:["Clear and convincing","Confusing","Angry","Secretive"], correctIndex:0, explanation:"Cogent describes an argument that is clear, logical, and convincing. Example: \"She made a cogent case for the new policy.\""},
  {question:"What does 'mitigate' mean?", options:["To make worse","To make less severe","To celebrate","To copy exactly"], correctIndex:1, explanation:"Mitigate means to make something less severe or serious. Example: \"They planted trees to mitigate flooding.\""},
  {question:"What does 'candid' mean?", options:["Truthful and straightforward","Overly formal","Very quiet","Easily frightened"], correctIndex:0, explanation:"Candid means truthful and straightforward, often frank. Example: \"He gave a candid answer about his mistakes.\""},
  {question:"What does 'resilient' mean?", options:["Fragile","Able to recover quickly from difficulty","Extremely slow","Unwilling to change"], correctIndex:1, explanation:"Resilient means able to recover quickly from difficulties. Example: \"Kids are often remarkably resilient.\""},
  {question:"What does 'ambiguous' mean?", options:["Open to more than one interpretation","Perfectly clear","Very expensive","Brand new"], correctIndex:0, explanation:"Ambiguous means unclear or open to more than one meaning. Example: \"His answer was ambiguous, so we weren't sure what he meant.\""},
  {question:"What does 'meticulous' mean?", options:["Careless","Showing great attention to detail","Very tall","Impossible to find"], correctIndex:1, explanation:"Meticulous means showing extreme care and attention to detail. Example: \"She's meticulous about keeping her notes organized.\""}
];

/* ---- word of the day (Merriam-Webster style) ---- */
async function getWordOfDay(){
  const today = new Date().toISOString().slice(0,10);
  const cached = await storeGet('wotd:'+today);
  if(cached) return cached;
  const prompt = `Give me an English "word of the day" in the style of Merriam-Webster's Word of the Day feature.
Return ONLY JSON, no markdown fences, exactly in this shape:
{"word":"...", "pronunciation":"...", "partOfSpeech":"...", "definition":"...", "example":"a natural example sentence using the word", "didYouKnow":"one or two sentence fun fact or note on the word's origin/etymology"}
Pick an interesting, moderately advanced real English word that most people don't use every day. The pronunciation should look like a simple phonetic respelling, e.g. "uh-BAWL-ish".`;
  try{
    const w = await callClaude(prompt);
    await storeSet('wotd:'+today, w);
    return w;
  }catch(e){
    const idx = Math.floor(Math.random()*FALLBACK_WORDS.length);
    return FALLBACK_WORDS[idx];
  }
}
const FALLBACK_WORDS = [
  {word:"Serendipity", pronunciation:"sair-uhn-DIP-ih-tee", partOfSpeech:"noun", definition:"The occurrence of finding pleasant or valuable things without looking for them; a happy accident.", example:"Meeting her old college roommate on a trip to Tokyo felt like pure serendipity.", didYouKnow:"The word was coined in 1754 by writer Horace Walpole, based on a Persian fairy tale called 'The Three Princes of Serendip,' whose heroes were always making lucky discoveries."},
  {word:"Ebullient", pronunciation:"ih-BULL-yint", partOfSpeech:"adjective", definition:"Cheerful and full of energy; overflowing with enthusiasm.", example:"The coach was ebullient after the team's come-from-behind win.", didYouKnow:"Ebullient comes from the Latin 'ebullire,' meaning 'to boil over' — the same root gives us 'ebullition,' the bubbling of a liquid."},
  {word:"Perspicacious", pronunciation:"pur-spih-KAY-shus", partOfSpeech:"adjective", definition:"Having keen insight or good judgment; mentally sharp.", example:"Her perspicacious reading of the contract caught an error everyone else had missed.", didYouKnow:"It traces back to the Latin 'perspicax,' meaning 'sharp-sighted,' from 'perspicere,' to see through."},
  {word:"Quixotic", pronunciation:"kwik-SOT-ik", partOfSpeech:"adjective", definition:"Extremely idealistic and unrealistic, often in an impractical or romantic way.", example:"His quixotic plan to sail around the world with no experience worried his family.", didYouKnow:"The word comes directly from Don Quixote, Cervantes' idealistic knight who tilted at windmills."},
  {word:"Laconic", pronunciation:"luh-KAH-nik", partOfSpeech:"adjective", definition:"Using very few words; terse and concise in speech or writing.", example:"His laconic reply — just \"maybe\" — left us guessing.", didYouKnow:"It comes from Laconia, the region of ancient Greece surrounding Sparta, whose people were famous for blunt, economical speech."},
  {word:"Ineffable", pronunciation:"in-EF-uh-bul", partOfSpeech:"adjective", definition:"Too great or extreme to be expressed or described in words.", example:"There was an ineffable sense of peace standing at the summit at sunrise.", didYouKnow:"It derives from Latin 'ineffabilis' — 'in-' (not) plus 'effari' (to speak out), literally 'unspeakable.'"},
  {word:"Assiduous", pronunciation:"uh-SID-yoo-us", partOfSpeech:"adjective", definition:"Showing great care, thoroughness, and persistent effort.", example:"Through assiduous practice, she mastered the violin in three years.", didYouKnow:"It comes from Latin 'assiduus,' meaning 'sitting down to' a task — implying diligence and staying with something."}
];

/* ===================== category / quiz storage ===================== */
async function saveCategory(cat, questions, tfQuestions, rawText){
  const categories = [...state.categories, cat];
  await storeSet('categories', categories);
  await storeSet('quiz:'+cat.id, questions);
  await storeSet('tf:cat:'+cat.id, tfQuestions||[]);
  await storeSet('text:'+cat.id, rawText||"");
  state.categories = categories;
}
async function deleteCategory(id){
  const categories = state.categories.filter(c=>c.id!==id);
  await storeSet('categories', categories);
  await storeDelete('quiz:'+id);
  await storeDelete('tf:cat:'+id);
  await storeDelete('text:'+id);
  setState({categories});
}
async function loadQuestions(categoryId){
  return (await storeGet('quiz:'+categoryId)) || [];
}
async function loadTFQuestions(categoryId){
  return (await storeGet('tf:cat:'+categoryId)) || [];
}

/* ===================== search your lectures ===================== */
async function searchLectures(query){
  const q = query.trim().toLowerCase();
  if(!q) return [];
  const results = [];
  for(const cat of state.categories){
    const text = (await storeGet('text:'+cat.id)) || "";
    const lower = text.toLowerCase();
    const idx = lower.indexOf(q);
    if(idx !== -1){
      const start = Math.max(0, idx-60);
      const end = Math.min(text.length, idx+q.length+60);
      let snippet = text.slice(start, end).trim();
      if(start>0) snippet = "…"+snippet;
      if(end<text.length) snippet = snippet+"…";
      results.push({catId:cat.id, catName:cat.name, snippet});
    }
    const mcq = (await storeGet('quiz:'+cat.id)) || [];
    mcq.forEach(item=>{
      const hay = (item.question+' '+(item.explanation||'')).toLowerCase();
      if(hay.includes(q)) results.push({catId:cat.id, catName:cat.name, snippet:item.question});
    });
    const tf = (await storeGet('tf:cat:'+cat.id)) || [];
    tf.forEach(item=>{
      const hay = (item.question+' '+(item.explanation||'')).toLowerCase();
      if(hay.includes(q)) results.push({catId:cat.id, catName:cat.name, snippet:item.question});
    });
  }
  return results.slice(0, 20);
}

/* ===================== voice (text-to-speech) ===================== */
function speak(text){
  if(!text || !('speechSynthesis' in window)) return;
  try{
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 0.95;
    window.speechSynthesis.speak(utter);
  }catch(e){ console.warn('speech synthesis failed', e); }
}
function stopSpeaking(){ if('speechSynthesis' in window){ try{ window.speechSynthesis.cancel(); }catch(e){} } }
function speakQuestion(item){
  if(!item) return;
  const optsText = item.options.map((o,i)=>`Option ${i+1}: ${o}.`).join(' ');
  speak(item.question + '. ' + optsText);
}
function voiceOn(){ return !!(state.profile && state.profile.voiceEnabled); }
function timerOn(){ return !!(state.profile && state.profile.timerEnabled); }

/* ===================== per-question timer ===================== */
const TIMER_SECONDS = 20;
let quizTimerId = null;
function clearQuizTimer(){ if(quizTimerId){ clearInterval(quizTimerId); quizTimerId = null; } }
function startQuizTimerIfNeeded(){
  clearQuizTimer();
  if(!timerOn() || !state.quiz) return;
  state.quiz.timeLeft = TIMER_SECONDS;
  quizTimerId = setInterval(()=>{
    if(!state.quiz || state.quiz.answered){ clearQuizTimer(); return; }
    state.quiz.timeLeft -= 1;
    if(state.quiz.timeLeft <= 0){
      clearQuizTimer();
      timeUp();
    } else {
      render();
    }
  }, 1000);
}
async function timeUp(){
  const q = state.quiz;
  if(!q || q.answered) return;
  q.selected = -1; q.answered = true;
  const stats = {...state.stats};
  stats.totalAnswered++;
  stats.streak = 0;
  await storeSet('stats', stats);
  setState({quiz:{...q}, stats});
  if(voiceOn()){
    const item = q.questions[q.index];
    speak(`Time's up! The correct answer is ${item.options[item.correctIndex]}. ${item.explanation||""}`);
  }
}

/* ===================== quiz flow ===================== */
async function startQuiz(categoryId, name, isTrueFalse){
  let questions;
  if(categoryId === 'daily'){
    setState({screen:'loading-quiz', loadingLabel:"Whipping up today's trivia…"});
    questions = await generateDailyTrivia();
  } else if(categoryId === 'truefalse'){
    setState({screen:'loading-quiz', loadingLabel:"Cooking up true-or-false…"});
    questions = await generateDailyTrueFalse();
  } else if(categoryId === 'vocab'){
    setState({screen:'loading-quiz', loadingLabel:"Pulling up today's vocab words…"});
    questions = await generateDailyVocab();
  } else if(isTrueFalse){
    questions = await loadTFQuestions(categoryId);
  } else {
    questions = await loadQuestions(categoryId);
  }
  if(!questions || questions.length===0){ toast("Couldn't load questions for this one"); setState({screen:'home'}); return; }
  const displayName = isTrueFalse ? name + " — True/False" : name;
  setState({screen:'quiz', quiz:{categoryId, name:displayName, questions, index:0, selected:null, answered:false, startedAt:Date.now(), sessionCorrect:0}});
  startQuizTimerIfNeeded();
  if(voiceOn()) speakQuestion(questions[0]);
}

async function openWordOfDay(){
  setState({screen:'loading-word'});
  const word = await getWordOfDay();
  setState({screen:'word-of-day', wordOfDay:word});
}

async function answerOption(i){
  const q = state.quiz;
  if(q.answered) return;
  clearQuizTimer();
  const item = q.questions[q.index];
  const correct = i === item.correctIndex;
  q.selected = i; q.answered = true;
  const stats = {...state.stats};
  stats.totalAnswered++;
  if(correct){
    stats.totalCorrect++;
    stats.streak++;
    stats.bestStreak = Math.max(stats.bestStreak, stats.streak);
    q.sessionCorrect = (q.sessionCorrect||0)+1;
  } else {
    stats.streak = 0;
  }
  await storeSet('stats', stats);
  setState({quiz:{...q}, stats});

  if(voiceOn()){
    const msg = correct
      ? `Correct! ${item.explanation||""}`
      : `Not quite. The correct answer is ${item.options[item.correctIndex]}. ${item.explanation||""}`;
    speak(msg);
  }

  if(correct && stats.streak>0 && stats.streak % 5 === 0){
    const msg = SWEET_MESSAGES[stats.messageIndex % SWEET_MESSAGES.length];
    const newStats = {...stats, messageIndex: stats.messageIndex+1};
    await storeSet('stats', newStats);
    setTimeout(()=> setState({celebrate:msg, stats:newStats}), 500);
  }
}

function finishQuizSession(q, completed){
  if(!q || !q.startedAt) return;
  const elapsedSec = Math.max(1, Math.round((Date.now()-q.startedAt)/1000));
  const stats = {...state.stats};
  stats.totalStudySeconds = (stats.totalStudySeconds||0) + elapsedSec;
  if(completed){
    stats.quizzesCompleted = (stats.quizzesCompleted||0) + 1;
    const total = q.questions.length;
    const correct = q.sessionCorrect||0;
    const pct = total ? Math.round((correct/total)*100) : 0;
    stats.highestScore = Math.max(stats.highestScore||0, pct);
  }
  storeSet('stats', stats);
  state.stats = stats;
}

function nextQuestion(){
  const q = state.quiz;
  clearQuizTimer();
  if(q.index+1 >= q.questions.length){
    stopSpeaking();
    finishQuizSession(q, true);
    setState({screen:'quiz-results', lastQuiz:q, quiz:null});
    return;
  }
  setState({quiz:{...q, index:q.index+1, selected:null, answered:false}});
  startQuizTimerIfNeeded();
  if(voiceOn()) speakQuestion(q.questions[q.index+1]);
}

/* ===================== profile ===================== */
function resizeImageToDataUrl(file){
  return new Promise((resolve,reject)=>{
    const reader = new FileReader();
    reader.onload = ()=>{
      const img = new Image();
      img.onload = ()=>{
        const size = 160;
        const canvas = document.createElement('canvas');
        canvas.width = size; canvas.height = size;
        const ctx = canvas.getContext('2d');
        const scale = Math.max(size/img.width, size/img.height);
        const w = img.width*scale, h = img.height*scale;
        ctx.drawImage(img, (size-w)/2, (size-h)/2, w, h);
        resolve(canvas.toDataURL('image/jpeg',0.85));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
async function updateProfile(patch){
  const profile = {...state.profile, ...patch};
  if(patch.themeColor) document.documentElement.style.setProperty('--accent', patch.themeColor);
  if(patch.themeFill) document.documentElement.style.setProperty('--accent-fill', patch.themeFill);
  if(patch.themeSoft) document.documentElement.style.setProperty('--accent-soft', patch.themeSoft);
  if(patch.bgColor) document.documentElement.style.setProperty('--bg', patch.bgColor);
  await storeSet('profile', profile);
  setState({profile});
}

/* ===================== favorite words ===================== */
async function toggleFavoriteWord(word){
  if(!word || !word.word) return;
  const favs = state.favoriteWords || [];
  const exists = favs.some(w=> w.word && w.word.toLowerCase()===word.word.toLowerCase());
  let updated;
  if(exists){
    updated = favs.filter(w=> !(w.word && w.word.toLowerCase()===word.word.toLowerCase()));
    toast("Removed from saved words");
  } else {
    updated = [...favs, word];
    toast("Saved! Find it under Saved Words ⭐");
  }
  await storeSet('favoriteWords', updated);
  setState({favoriteWords: updated});
}
async function updateWordNote(word, note){
  const favs = state.favoriteWords || [];
  const updated = favs.map(w=> (w.word && w.word.toLowerCase()===word.toLowerCase()) ? {...w, note} : w);
  state.favoriteWords = updated;
  await storeSet('favoriteWords', updated);
}

/* ===================== render ===================== */
function render(){
  const app = document.getElementById('app');
  const active = document.activeElement;
  const activeId = active && active.id;
  const activeSelStart = (active && typeof active.selectionStart === 'number') ? active.selectionStart : null;
  let html = "";
  if(state.screen === 'loading'){
    html = `<div class="login-wrap"><div class="spinner"></div></div>`;
  } else if(state.screen === 'login'){
    html = renderLogin();
  } else {
    const zoomClass = state.justLoggedIn ? ' zoom-in-enter' : '';
    html = renderTopNav() + `<div class="${zoomClass.trim()}">` + (
      state.screen==='home' ? renderHome() :
      state.screen==='profile' ? renderProfile() :
      state.screen==='lecture-category' ? renderLectureCategory() :
      state.screen==='loading-quiz' ? `<div class="screen"><div class="loading-row"><div class="spinner"></div><span>${escapeHtml(state.loadingLabel||"Whipping up today's questions…")}</span></div></div>` :
      state.screen==='loading-word' ? `<div class="screen"><div class="loading-row"><div class="spinner"></div><span>Looking up today's word…</span></div></div>` :
      state.screen==='word-of-day' ? renderWordOfDay() :
      state.screen==='saved-words' ? renderSavedWords() :
      state.screen==='quiz' ? renderQuiz() :
      state.screen==='quiz-results' ? renderQuizResults() : ""
    ) + `</div>`;
    if(state.justLoggedIn) state.justLoggedIn = false;
  }
  if(state.modal) html += renderModal();
  if(state.celebrate) html += renderCelebrate();
  if(state.toast) html += `<div class="toast">${escapeHtml(state.toast)}</div>`;
  app.innerHTML = html;
  attachHandlers();
  if(activeId){
    const el = document.getElementById(activeId);
    if(el && el.focus){
      el.focus();
      if(activeSelStart!==null && el.setSelectionRange){
        try{ el.setSelectionRange(activeSelStart, activeSelStart); }catch(e){}
      }
    }
  }
}

function escapeHtml(s){ return (s||"").replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function initials(name){ return (name||"?").trim().slice(0,1).toUpperCase(); }

function renderTopNav(){
  const p = state.profile || {};
  const isDark = !!p.darkMode;
  return `
  <div class="top-nav">
    <button data-nav="home" class="brand" style="border:none;background:none;padding:0;">
      <div class="brand-mark">S</div><div class="brand-name">StudyDate</div>
    </button>
    <div class="top-nav-right">
      <button class="theme-toggle-btn" data-toggle-theme="1" title="${isDark?'Switch to light mode':'Switch to dark mode'}">${isDark?'☀️':'🌙'}</button>
      <button data-nav="profile" style="border:none;background:none;padding:0;">
        ${p.avatar ? `<img class="avatar" src="${p.avatar}"/>` : `<div class="avatar-fallback">${initials(p.username)}</div>`}
      </button>
    </div>
  </div>`;
}

function renderLogin(){
  const loading = state.loadingAuth;
  return `
  <div class="login-wrap">
    <div class="brand-mark">S</div>
    <h1 class="login-title">StudyDate</h1>
    <p class="login-sub muted">Turn your lecture notes into a quiz you actually want to finish.</p>
    <div class="card login-card">
      <button class="oauth-btn" data-auth="google" ${loading?'disabled':''}>
        <span class="oauth-icon" style="background:#4285F4;">G</span>
        ${loading==='google' ? 'Connecting…' : 'Continue with Google'}
      </button>
      <button class="oauth-btn" data-auth="facebook" ${loading?'disabled':''}>
        <span class="oauth-icon" style="background:#1877F2;">f</span>
        ${loading==='facebook' ? 'Connecting…' : 'Continue with Facebook'}
      </button>
      <div class="demo-tag">Demo sign-in — this is a UI preview, not a real account connection.</div>
      <div class="divider">or</div>
      <div class="guest-row">
        <input id="guest-name" type="text" placeholder="Your name" maxlength="24"/>
        <button class="btn" data-guest="1">Go</button>
      </div>
    </div>
  </div>`;
}

function renderHome(){
  const s = state.stats;
  const cats = state.categories;
  return `
  <div class="screen">
    <h1 style="font-size:26px;">Hey ${escapeHtml((state.profile&&state.profile.username)||'')} 👋</h1>
    <p class="muted" style="margin-top:4px;">Pick a card to quiz yourself, or turn a lecture into a new one.</p>
    ${(state.profile && state.profile.quote) ? `<p class="home-quote">“${escapeHtml(state.profile.quote)}”</p>` : ""}
    <div class="stats-strip">
      <div class="stat-pill"><b>${s.streak}</b><span>current streak</span></div>
      <div class="stat-pill"><b>${s.bestStreak}</b><span>best streak</span></div>
      <div class="stat-pill"><b>${s.totalCorrect}</b><span>correct answers</span></div>
    </div>
    <div class="search-wrap">
      <input type="text" id="lecture-search" placeholder="🔍 Search your lectures…" value="${escapeHtml(state.searchQuery||"")}"/>
    </div>
    ${state.searchQuery ? renderSearchResults() : ""}
    <div class="board-grid">
      <div class="note-card" data-start="daily" data-name="Daily Trivia">
        <div class="pin"></div>
        <div>
          <h3>Daily Trivia ✦</h3>
          <p class="muted">A fresh mix of questions, new every day.</p>
        </div>
        <div class="note-meta"><span class="note-count">always ready</span><span></span></div>
      </div>
      <div class="note-card" data-start="truefalse" data-name="True or False">
        <div class="pin"></div>
        <div>
          <h3>True or False ✓✗</h3>
          <p class="muted">Quick facts and myths — decide which is which.</p>
        </div>
        <div class="note-meta"><span class="note-count">new daily</span><span></span></div>
      </div>
      <div class="note-card" data-start="vocab" data-name="Vocabulary Quiz">
        <div class="pin"></div>
        <div>
          <h3>Vocabulary Quiz 🔤</h3>
          <p class="muted">Test yourself on words worth knowing.</p>
        </div>
        <div class="note-meta"><span class="note-count">new daily</span><span></span></div>
      </div>
      <div class="note-card" data-word-of-day="1">
        <div class="pin"></div>
        <div>
          <h3>Word of the Day 📖</h3>
          <p class="muted">A new word, dictionary-style, every day.</p>
        </div>
        <div class="note-meta"><span class="note-count">updates daily</span><span></span></div>
      </div>
      <div class="note-card" data-view-saved-words="1">
        <div class="pin"></div>
        <div>
          <h3>Saved Words ⭐ <span style="font-size:13px; font-weight:400;" title="Jot a personal note on any saved word">📝</span></h3>
          <p class="muted">Words bookmarked from Word of the Day.</p>
        </div>
        <div class="note-meta"><span class="note-count">${(state.favoriteWords||[]).length} saved</span><span></span></div>
      </div>
    </div>
    <div class="section-heading">
      <h2>📚 Lectures</h2>
      <span>${cats.length} added</span>
    </div>
    <div class="board-grid">
      ${groupCategoriesBySubject(cats).map(f=>`
        <div class="note-card folder-card" data-open-category="${escapeHtml(f.subject)}">
          <div class="pin"></div>
          <div class="folder-icon">${subjectIcon(f.subject)}</div>
          <h3>${escapeHtml(f.subject)}</h3>
          <p class="muted" style="margin:0;">${f.items.length} lecture${f.items.length!==1?'s':''}</p>
        </div>
      `).join("")}
      <button class="add-card" data-open-upload="1">
        <span class="plus">+</span>
        <span>Add a lecture (PDF / Word / TXT)</span>
      </button>
    </div>
  </div>`;
}

function subjectIcon(s){ return SUBJECT_ICONS[s] || "📁"; }
const SUBJECT_ICONS = {
  "Psychology":"🧠","Statistics":"📊","Research":"🔎","Biology":"🧬","Chemistry":"🧪","Physics":"⚛️",
  "Mathematics":"➗","Computer Science":"💻","Business":"💼","Economics":"📈","Sociology":"👥",
  "History":"🏛️","Literature":"📖","Nursing / Health":"🩺","Education":"🎓","Philosophy":"🦉","Law":"⚖️","General":"📁"
};
function groupCategoriesBySubject(cats){
  const map = {};
  cats.forEach(c=>{
    const subj = c.subject || "General";
    if(!map[subj]) map[subj] = [];
    map[subj].push(c);
  });
  return Object.keys(map).sort().map(subj=>({subject:subj, items:map[subj]}));
}

function renderLectureCategory(){
  const subject = state.activeCategorySubject;
  const cats = state.categories.filter(c=>(c.subject||"General")===subject);
  return `
  <div class="screen">
    <button class="back-link" data-back-home="1">← Lectures</button>
    <h1 style="font-size:24px; margin-top:10px;">${subjectIcon(subject)} ${escapeHtml(subject||"")}</h1>
    <p class="muted" style="margin-top:4px;">${cats.length} lecture${cats.length!==1?'s':''} in this category.</p>
    <div class="board" style="margin-top:16px;">
      ${cats.length===0 ? `<p class="muted">No lectures left in this category.</p>` : cats.map(c=>`
        <div class="note-card">
          <div class="pin"></div>
          <h3>${escapeHtml(c.name)}</h3>
          <p class="muted" style="margin:0;">From your uploaded notes.</p>
          <div class="note-meta">
            <span class="note-count">${c.count} questions${c.tfCount?` · ${c.tfCount} true/false`:""}</span>
            <button class="note-del" data-del="${c.id}">remove</button>
          </div>
          <div style="display:flex; gap:8px; margin-top:12px;">
            <button class="btn secondary" style="flex:1; font-size:13.5px; padding:10px;" data-start="${c.id}" data-name="${escapeHtml(c.name)}">Quiz</button>
            ${c.tfCount ? `<button class="btn secondary" style="flex:1; font-size:13.5px; padding:10px;" data-start-tf="${c.id}" data-name="${escapeHtml(c.name)}">True/False</button>` : ""}
          </div>
        </div>
      `).join("")}
    </div>
  </div>`;
}

function renderSearchResults(){
  const results = state.searchResults || [];
  if(!results.length) return `<p class="muted" style="margin:2px 0 18px;">No matches found in your lectures yet.</p>`;
  return `<div class="search-results">
    ${results.map(r=>`
      <button class="search-result" data-open-search-result="${r.catId}">
        <span class="sr-cat">${escapeHtml(r.catName)}</span>
        <span class="sr-snippet">${escapeHtml(r.snippet)}</span>
      </button>
    `).join("")}
  </div>`;
}

function renderSavedWords(){
  const favs = state.favoriteWords || [];
  return `
  <div class="screen">
    <h2 style="font-size:24px; margin-bottom:16px;">⭐ Saved Words</h2>
    ${favs.length===0 ? `<p class="muted">No saved words yet — open Word of the Day and tap the star to save one.</p>` : favs.map(w=>`
      <div class="card" style="padding:18px 18px 16px; margin-bottom:12px;">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px;">
          <div>
            <h3 style="font-size:20px;">${escapeHtml(w.word||"")}</h3>
            <p class="muted" style="margin:2px 0 8px;">${escapeHtml(w.pronunciation||"")}${w.partOfSpeech?` · <em>${escapeHtml(w.partOfSpeech)}</em>`:""}</p>
          </div>
          <button class="note-del" data-unsave-word="${escapeHtml(w.word||"")}">remove</button>
        </div>
        <p style="font-size:14.5px; margin:0 0 10px; line-height:1.5;">${escapeHtml(w.definition||"")}</p>
        <label class="muted" style="font-size:11.5px; font-weight:600; display:block; margin-bottom:4px;">📝 Your note</label>
        <input type="text" class="word-note-input" data-word-note="${escapeHtml(w.word||"")}" value="${escapeHtml(w.note||"")}" placeholder="Add a personal note about this word…" style="width:100%; border-radius:10px; border:1.5px solid var(--line); padding:9px 12px; font-size:13.5px; background:var(--bg);"/>
      </div>
    `).join("")}
    <button class="btn secondary block" data-back-home="1" style="margin-top:8px;">Back to board</button>
  </div>`;
}

function isTrueFalseItem(item){
  return item && Array.isArray(item.options) && item.options.length===2 &&
    item.options.every(o=> o==='True' || o==='False');
}

function renderQuiz(){
  const q = state.quiz;
  const item = q.questions[q.index];
  const pct = Math.round(((q.index)/q.questions.length)*100);
  const isCorrect = q.answered && q.selected===item.correctIndex;
  return `
  <div class="screen">
    <div class="quiz-progress"><div style="width:${pct}%"></div></div>
    <div class="card quiz-card">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px;">
        <div class="quiz-cat">${escapeHtml(q.name)} · card ${q.index+1} of ${q.questions.length}</div>
        <div style="display:flex; gap:6px; align-items:center; flex-shrink:0;">
          ${(timerOn() && !q.answered) ? `<span class="timer-badge">⏱ ${q.timeLeft!=null?q.timeLeft:TIMER_SECONDS}s</span>` : ""}
          <button class="voice-btn" data-speak-question="1" title="Read this question aloud">🔊</button>
        </div>
      </div>
      <div class="quiz-q">${escapeHtml(item.question)}</div>
    </div>
    <div class="options">
      ${item.options.map((opt,i)=>{
        let cls = "opt";
        if(q.answered){
          if(i===item.correctIndex) cls += " correct";
          else if(i===q.selected) cls += " wrong";
        }
        return `<button class="${cls}" data-answer="${i}" ${q.answered?'disabled':''}>${escapeHtml(opt)}</button>`;
      }).join("")}
    </div>
    ${q.answered ? `<div class="explain">
      ${isTrueFalseItem(item) ? `<strong>Correct answer: ${escapeHtml(item.options[item.correctIndex])}.</strong> ` : ""}
      ${escapeHtml(item.explanation||"")}
    </div>` : ""}
    ${q.answered ? `<div class="feedback-badge">${isCorrect ? '✅' : '❌'}</div>` : ""}
    <div class="quiz-footer">
      <div class="streak-hint">🔥 streak: ${state.stats.streak}</div>
      ${q.answered ? `<button class="btn" data-next="1">${q.index+1>=q.questions.length?'Finish':'Next'}</button>` : ""}
    </div>
  </div>`;
}

function renderQuizResults(){
  const q = state.lastQuiz;
  if(!q) return `<div class="screen"><button class="btn block" data-back-home="1">Back to board</button></div>`;
  const total = q.questions.length;
  const correct = q.sessionCorrect||0;
  const pct = total ? Math.round((correct/total)*100) : 0;
  return `
  <div class="screen results-fadein">
    <h2 style="font-size:24px; margin-bottom:4px;">✅ Correct answers</h2>
    <p class="muted" style="margin-top:0;">${escapeHtml(q.name)} — here's every correct answer from that round.</p>
    <div class="card results-score">
      <b>${correct}/${total}</b>
      <span class="muted">${pct}% correct</span>
    </div>
    ${q.questions.map((item,i)=>`
      <div class="result-row">
        <div class="result-q">${i+1}. ${escapeHtml(item.question)}</div>
        <div class="result-a">✓ ${escapeHtml(item.options[item.correctIndex])}</div>
      </div>
    `).join("")}
    <button class="btn block" data-back-home="1" style="margin-top:14px;">Back to board</button>
  </div>`;
}

function renderWordOfDay(){
  const w = state.wordOfDay || {};
  const isSaved = (state.favoriteWords||[]).some(f=> f.word && w.word && f.word.toLowerCase()===w.word.toLowerCase());
  return `
  <div class="screen">
    <div class="card" style="padding:28px 22px;">
      <div style="display:flex; justify-content:space-between; align-items:flex-start;">
        <div class="quiz-cat">WORD OF THE DAY</div>
        <button class="star-btn" data-save-word="1" title="${isSaved?'Remove from saved words':'Save this word'}">${isSaved ? '★' : '☆'}</button>
      </div>
      <h2 style="font-size:32px; margin-bottom:2px;">${escapeHtml(w.word||"")}</h2>
      <p class="muted" style="margin:0 0 14px;">${escapeHtml(w.pronunciation||"")}${w.partOfSpeech?` · <em>${escapeHtml(w.partOfSpeech)}</em>`:""}</p>
      <p style="font-size:16px; line-height:1.5; margin:0 0 14px;"><strong>Meaning:</strong> ${escapeHtml(w.definition||"")}</p>
      ${w.example ? `<div class="explain" style="margin-bottom:12px;"><strong>Example:</strong> ${escapeHtml(w.example)}</div>` : ""}
      ${w.didYouKnow ? `<p class="muted" style="font-size:13.5px; line-height:1.5;"><strong>Did you know?</strong> ${escapeHtml(w.didYouKnow)}</p>` : ""}
      <button class="icon-btn" data-speak-word="1">🔊 Read aloud</button>
    </div>
    <button class="btn block" data-back-home="1" style="margin-top:18px;">Back to board</button>
  </div>`;
}

function renderProfile(){
  const p = state.profile || {};
  return `
  <div class="screen">
    <h2 style="font-size:24px; margin-bottom:18px;">Your profile</h2>
    <div class="profile-avatar-wrap">
      <div class="profile-avatar-ring">
        ${p.avatar ? `<img class="profile-avatar" src="${p.avatar}"/>` : `<div class="profile-avatar-fallback">${initials(p.username)}</div>`}
      </div>
      <label class="btn secondary" style="font-size:13px; padding:8px 16px;">
        Change photo
        <input type="file" accept="image/*" id="avatar-input" style="display:none;"/>
      </label>
    </div>
    ${p.quote ? `<p class="profile-quote">"${escapeHtml(p.quote)}"</p>` : ""}

    <div class="field">
      <label>Personal quote <span class="muted" style="font-size:11.5px;">(shown on your home screen)</span></label>
      <input type="text" id="quote-input" value="${escapeHtml(p.quote||"")}" maxlength="80" placeholder="Add a little motivation…"/>
    </div>

    <div class="field">
      <label>Quiz Statistics</label>
      <div class="quiz-stats-grid">
        <div class="qstat-card"><div class="qstat-icon">📝</div><b>${state.stats.quizzesCompleted||0}</b><span>Quizzes completed</span></div>
        <div class="qstat-card"><div class="qstat-icon">🎯</div><b>${state.stats.totalAnswered ? Math.round((state.stats.totalCorrect/state.stats.totalAnswered)*100) : 0}%</b><span>Average score</span></div>
        <div class="qstat-card"><div class="qstat-icon">🏆</div><b>${state.stats.highestScore||0}%</b><span>Highest score</span></div>
        <div class="qstat-card"><div class="qstat-icon">⏱️</div><b>${formatDuration(state.stats.totalStudySeconds)}</b><span>Total study time</span></div>
        <div class="qstat-card"><div class="qstat-icon">🔥</div><b>${state.stats.streak||0}</b><span>Current streak</span></div>
      </div>
    </div>

    <div class="field">
      <label>Username</label>
      <input type="text" id="username-input" value="${escapeHtml(p.username||"")}" maxlength="24"/>
    </div>
    <div class="field">
      <label>Theme color</label>
      <div class="swatch-label">Solid</div>
      <div class="swatches">
        ${PRESET_COLORS.map(c=>`<div class="swatch accent-swatch ${p.themeFill===c?'active':''}" style="background:${c};" data-solid="${c}" data-fill="${c}" data-soft="${c}22"></div>`).join("")}
        <input type="color" class="color-input" id="custom-color" value="${p.themeColor||'#C6407A'}"/>
      </div>
      <div class="swatch-label">Gradients</div>
      <div class="swatches">
        ${GRADIENT_PRESETS.map(g=>`<div class="swatch accent-swatch ${p.themeFill===g.fill?'active':''}" style="background:${g.fill};" data-solid="${g.solid}" data-fill="${g.fill}" data-soft="${g.soft}"></div>`).join("")}
      </div>
    </div>
    <div class="field">
      <label>Background color</label>
      <div class="swatches">
        ${BG_PRESETS.map(b=>`<div class="bg-swatch ${((p.bgColor||'#F3EFE6')===b)?'active':''}" style="background:${b};" data-bg="${b}"></div>`).join("")}
      </div>
      <p class="demo-tag">Or flip on Dark mode below for a full dark theme instead of a single swatch.</p>
    </div>
    <div class="field">
      <div class="toggle-row">
        <label style="margin-bottom:0;">Dark mode 🌙</label>
        <label class="toggle-switch">
          <input type="checkbox" id="dark-mode-toggle-input" ${p.darkMode? 'checked':''}/>
          <span class="toggle-slider"></span>
        </label>
      </div>
      <p class="demo-tag">Switches the whole app — background, cards, and text — to a matching dark palette.</p>
    </div>
    <div class="field">
      <div class="toggle-row">
        <label style="margin-bottom:0;">Read questions aloud 🔊</label>
        <label class="toggle-switch">
          <input type="checkbox" id="voice-toggle-input" ${p.voiceEnabled? 'checked':''}/>
          <span class="toggle-slider"></span>
        </label>
      </div>
      <p class="demo-tag">Great for studying hands-free — StudyDate reads each question, the options, and the answer out loud.</p>
    </div>
    <div class="field">
      <div class="toggle-row">
        <label style="margin-bottom:0;">Question timer ⏱</label>
        <label class="toggle-switch">
          <input type="checkbox" id="timer-toggle-input" ${p.timerEnabled? 'checked':''}/>
          <span class="toggle-slider"></span>
        </label>
      </div>
      <p class="demo-tag">Adds a 20-second countdown per question for an extra challenge.</p>
    </div>
    <div class="field">
      <label>Anthropic API key <span class="muted" style="font-size:11.5px;">(optional — makes quiz questions smarter)</span></label>
      <input type="password" id="apikey-input" value="${escapeHtml(p.apiKey||"")}" placeholder="sk-ant-..."/>
      <p class="demo-tag">Not required — StudyDate can always build quizzes for free, offline. Add a key only if you want AI-written questions when running the file outside Claude. Get one at <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener" style="color:var(--accent);">console.anthropic.com</a>.</p>
    </div>
    <button class="btn block" data-save-profile="1" style="margin-top:8px;">Save changes</button>
    <button class="btn secondary block" data-logout="1" style="margin-top:12px;">Log out</button>
  </div>`;
}

function renderModal(){
  const m = state.modal;
  if(m.step === 'pick'){
    return `<div class="overlay" data-close-modal="1">
      <div class="sheet" onclick="event.stopPropagation()">
        <h3>Add a lecture</h3>
        <p class="muted">Upload a PDF, Word (.docx), or .txt export of your notes.</p>
        <div class="file-drop">
          <input type="file" id="file-input" accept=".pdf,.docx,.txt"/>
        </div>
        <button class="btn secondary block" data-close-modal="1">Cancel</button>
      </div>
    </div>`;
  }
  if(m.step === 'reading'){
    return `<div class="overlay"><div class="sheet"><div class="loading-row"><div class="spinner"></div><span>Reading your notes…</span></div></div></div>`;
  }
  if(m.step === 'name'){
    return `<div class="overlay" data-close-modal="1">
      <div class="sheet" onclick="event.stopPropagation()">
        <h3>Name this topic</h3>
        <p class="muted">This becomes a category on your board.</p>
        <input type="text" id="cat-name-input" value="${escapeHtml(m.suggestedName||"")}" maxlength="30"/>
        <button class="btn block" data-confirm-name="1" style="margin-top:14px;">Generate quiz</button>
      </div>
    </div>`;
  }
  if(m.step === 'generating'){
    return `<div class="overlay"><div class="sheet"><div class="loading-row"><div class="spinner"></div><span>Writing quiz questions from your notes…</span></div></div></div>`;
  }
  return "";
}

function renderCelebrate(){
  return `<div class="celebrate" data-close-celebrate="1">
    <div class="heart">💗</div>
    <h2>${escapeHtml(state.celebrate)}</h2>
    <p>5 in a row — tap anywhere to keep going.</p>
  </div>`;
}

/* ===================== event handlers ===================== */
function attachHandlers(){
  const app = document.getElementById('app');

  app.querySelectorAll('[data-auth]').forEach(b=> b.onclick = ()=> mockOAuth(b.dataset.auth));
  const guestBtn = app.querySelector('[data-guest]');
  if(guestBtn) guestBtn.onclick = ()=> guestLogin(app.querySelector('#guest-name').value);

  const navHome = app.querySelector('[data-nav="home"]');
  if(navHome) navHome.onclick = ()=>{
    if(state.screen==='quiz' && state.quiz) finishQuizSession(state.quiz, false);
    clearQuizTimer(); stopSpeaking(); setState({screen:'home', quiz:null, modal:null});
  };

  const themeToggleBtn = app.querySelector('[data-toggle-theme]');
  if(themeToggleBtn) themeToggleBtn.onclick = toggleDarkMode;

  const navProfile = app.querySelector('[data-nav="profile"]');
  if(navProfile) navProfile.onclick = ()=>{ clearQuizTimer(); stopSpeaking(); setState({screen:'profile'}); };

  app.querySelectorAll('[data-start]').forEach(c=>{
    c.onclick = (e)=>{
      if(e.target.closest('[data-del]')) return;
      startQuiz(c.dataset.start, c.dataset.name);
    };
  });
  app.querySelectorAll('[data-start-tf]').forEach(c=>{
    c.onclick = (e)=>{
      if(e.target.closest('[data-del]')) return;
      startQuiz(c.dataset.startTf, c.dataset.name, true);
    };
  });
  app.querySelectorAll('[data-del]').forEach(b=>{
    b.onclick = (e)=>{ e.stopPropagation(); deleteCategory(b.dataset.del); };
  });
  app.querySelectorAll('[data-open-category]').forEach(c=>{
    c.onclick = ()=> setState({screen:'lecture-category', activeCategorySubject:c.dataset.openCategory});
  });

  app.querySelectorAll('[data-word-of-day]').forEach(c=> c.onclick = openWordOfDay);
  app.querySelectorAll('[data-back-home]').forEach(b=> b.onclick = ()=>{ stopSpeaking(); setState({screen:'home'}); });
  app.querySelectorAll('[data-view-saved-words]').forEach(c=> c.onclick = ()=> setState({screen:'saved-words'}));
  app.querySelectorAll('[data-save-word]').forEach(b=> b.onclick = ()=> toggleFavoriteWord(state.wordOfDay));
  app.querySelectorAll('[data-unsave-word]').forEach(b=> b.onclick = ()=> toggleFavoriteWord({word:b.dataset.unsaveWord}));
  app.querySelectorAll('[data-word-note]').forEach(inp=> inp.onchange = ()=> updateWordNote(inp.dataset.wordNote, inp.value));
  app.querySelectorAll('[data-speak-word]').forEach(b=> b.onclick = ()=>{
    const w = state.wordOfDay; if(!w) return;
    speak(`${w.word}. ${w.partOfSpeech||""}. ${w.definition||""}. Example: ${w.example||""}`);
  });
  app.querySelectorAll('[data-speak-question]').forEach(b=> b.onclick = ()=>{
    const q = state.quiz; if(!q) return;
    speakQuestion(q.questions[q.index]);
  });

  const searchInput = app.querySelector('#lecture-search');
  if(searchInput){
    searchInput.oninput = (e)=>{
      const val = e.target.value;
      clearTimeout(searchInput._debounce);
      searchInput._debounce = setTimeout(async ()=>{
        const results = await searchLectures(val);
        setState({searchQuery: val, searchResults: results});
      }, 300);
    };
  }
  app.querySelectorAll('[data-open-search-result]').forEach(b=>{
    b.onclick = ()=>{
      const catId = b.dataset.openSearchResult;
      const cat = state.categories.find(c=>c.id===catId);
      startQuiz(catId, cat ? cat.name : "Lecture");
    };
  });

  const openUpload = app.querySelector('[data-open-upload]');
  if(openUpload) openUpload.onclick = ()=> setState({modal:{step:'pick'}});
  app.querySelectorAll('[data-close-modal]').forEach(b=> b.onclick = ()=> setState({modal:null}));

  const fileInput = app.querySelector('#file-input');
  if(fileInput) fileInput.onchange = async (e)=>{
    const file = e.target.files[0];
    if(!file) return;
    setState({modal:{step:'reading'}});
    try{
      const text = await extractTextFromFile(file);
      if(!text || text.trim().length < 30){ toast("Couldn't find enough text in that file."); setState({modal:null}); return; }
      const suggested = file.name.replace(/\.[^/.]+$/, "");
      setState({modal:{step:'name', suggestedName:suggested, extractedText:text}});
    }catch(err){
      console.error(err);
      toast(err.message || "Couldn't read that file.");
      setState({modal:null});
    }
  };

  const confirmName = app.querySelector('[data-confirm-name]');
  if(confirmName) confirmName.onclick = async ()=>{
    const name = app.querySelector('#cat-name-input').value.trim() || "My Notes";
    const text = state.modal.extractedText;
    setState({modal:{step:'generating'}});
    try{
      const {questions, mode} = await generateQuizForCategory(text, name);
      if(!questions.length){ toast("Couldn't build questions from that file — try a longer document."); setState({modal:null}); return; }
      let tfQuestions = [];
      try{
        const tfResult = await generateTrueFalseForCategory(text, name);
        tfQuestions = tfResult.questions || [];
      }catch(e){ console.warn('true/false generation failed', e); }
      const subject = detectSubjectCategory(text, name);
      const cat = {id:'cat_'+Date.now(), name, count:questions.length, tfCount:tfQuestions.length, subject};
      await saveCategory(cat, questions, tfQuestions, text);
      setState({modal:null});
      toast(`✅ "${name}" uploaded successfully! ` + (mode==='ai' ? "Quiz ready — tap the card to play." : "Quiz ready (offline mode)."));
    }catch(err){
      console.error(err);
      toast(err.message || "Something went wrong generating the quiz.");
      setState({modal:null});
    }
  };

  app.querySelectorAll('[data-answer]').forEach(b=> b.onclick = ()=> answerOption(parseInt(b.dataset.answer)));
  const nextBtn = app.querySelector('[data-next]');
  if(nextBtn) nextBtn.onclick = nextQuestion;

  const closeCelebrate = app.querySelector('[data-close-celebrate]');
  if(closeCelebrate) closeCelebrate.onclick = ()=> setState({celebrate:null});

  const avatarInput = app.querySelector('#avatar-input');
  if(avatarInput) avatarInput.onchange = async (e)=>{
    const file = e.target.files[0];
    if(!file) return;
    const dataUrl = await resizeImageToDataUrl(file);
    updateProfile({avatar:dataUrl});
  };
  app.querySelectorAll('.accent-swatch').forEach(sw=> sw.onclick = ()=>{
    updateProfile({themeColor:sw.dataset.solid, themeFill:sw.dataset.fill, themeSoft:sw.dataset.soft});
  });
  app.querySelectorAll('.bg-swatch').forEach(sw=> sw.onclick = ()=>{
    updateProfile({bgColor:sw.dataset.bg});
  });
  const customColor = app.querySelector('#custom-color');
  if(customColor) customColor.oninput = ()=>{
    document.documentElement.style.setProperty('--accent', customColor.value);
    document.documentElement.style.setProperty('--accent-fill', customColor.value);
    state.profile = {...state.profile, themeColor:customColor.value, themeFill:customColor.value};
  };
  const voiceToggle = app.querySelector('#voice-toggle-input');
  if(voiceToggle) voiceToggle.onchange = ()=>{
    updateProfile({voiceEnabled: voiceToggle.checked});
    if(!voiceToggle.checked) stopSpeaking();
  };
  const timerToggle = app.querySelector('#timer-toggle-input');
  if(timerToggle) timerToggle.onchange = ()=> updateProfile({timerEnabled: timerToggle.checked});
  const darkModeToggle = app.querySelector('#dark-mode-toggle-input');
  if(darkModeToggle) darkModeToggle.onchange = toggleDarkMode;
  const saveProfileBtn = app.querySelector('[data-save-profile]');
  if(saveProfileBtn) saveProfileBtn.onclick = ()=>{
    const username = app.querySelector('#username-input').value.trim() || state.profile.username;
    const color = app.querySelector('#custom-color') ? app.querySelector('#custom-color').value : state.profile.themeColor;
    const fill = state.profile.themeFill || color;
    const apiKeyInput = app.querySelector('#apikey-input');
    const apiKey = apiKeyInput ? apiKeyInput.value.trim() : state.profile.apiKey;
    const quoteInput = app.querySelector('#quote-input');
    const quote = quoteInput ? quoteInput.value.trim() : state.profile.quote;
    updateProfile({username, themeColor:color, themeFill:fill, apiKey, quote});
    burstHearts(saveProfileBtn);
    toast("💗 Profile saved!");
  };
  const logoutBtn = app.querySelector('[data-logout]');
  if(logoutBtn) logoutBtn.onclick = logout;
}

init();
