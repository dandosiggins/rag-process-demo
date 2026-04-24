const dimensions = [
  { key: "leave", label: "Annual leave" },
  { key: "tenure", label: "Years of service" },
  { key: "employment", label: "Employment status" },
  { key: "carryover", label: "Carryover rules" },
  { key: "sick", label: "Sick leave" },
  { key: "approval", label: "Manager approval" },
];

const lexicon = {
  leave: ["annual", "leave", "vacation", "pto", "holiday", "entitlement", "days", "balance"],
  tenure: ["year", "years", "service", "anniversary", "tenure", "hire", "employed"],
  employment: ["full-time", "full", "part-time", "part", "fte", "employee", "staff", "permanent", "casual"],
  carryover: ["carry", "carryover", "unused", "bank", "roll", "next", "year-end", "expire", "expires"],
  sick: ["sick", "illness", "medical", "bereavement", "disability", "absence"],
  approval: ["approval", "approve", "manager", "supervisor", "request", "booking", "schedule", "blackout"],
};

const chunks = [
  {
    id: "hr-annual-01",
    source: "People Policy 4.2",
    title: "Annual leave entitlement",
    text:
      "Full-time employees receive 15 days of annual leave per calendar year during their first four years of service. Employees receive 20 days per year after completing five years of service, and 25 days per year after completing ten years of service.",
    vector: { leave: 0.95, tenure: 0.35, employment: 0.55, carryover: 0.18, sick: 0.02, approval: 0.08 },
    answerFacts: ["Full-time employees receive 15 days annually in years 1-4.", "Entitlement increases at five and ten years of service."],
  },
  {
    id: "hr-parttime-02",
    source: "People Policy 4.3",
    title: "Part-time vacation accrual",
    text:
      "Part-time employees accrue annual leave on a pro-rated basis according to their full-time equivalent status. For example, a 0.6 FTE employee receives 60% of the full-time annual leave entitlement.",
    vector: { leave: 0.82, tenure: 0.22, employment: 0.96, carryover: 0.08, sick: 0.02, approval: 0.04 },
    answerFacts: ["Part-time annual leave is pro-rated by FTE."],
  },
  {
    id: "hr-carry-03",
    source: "Benefits FAQ",
    title: "Unused annual leave carryover",
    text:
      "Employees may carry forward up to five unused annual leave days into the next calendar year. Carried days must normally be used by March 31 unless an exception is approved by Human Resources.",
    vector: { leave: 0.74, tenure: 0.04, employment: 0.32, carryover: 0.98, sick: 0.03, approval: 0.34 },
    answerFacts: ["Up to five unused annual leave days may be carried into the next calendar year.", "Carried days are normally used by March 31."],
  },
  {
    id: "hr-sick-04",
    source: "Absence Standard 2.1",
    title: "Sick leave is separate",
    text:
      "Sick leave is tracked separately from annual leave. Approved sick leave does not reduce an employee's annual leave entitlement or vacation balance.",
    vector: { leave: 0.42, tenure: 0.02, employment: 0.35, carryover: 0.02, sick: 0.98, approval: 0.22 },
    answerFacts: ["Approved sick leave does not reduce annual leave."],
  },
  {
    id: "hr-approval-05",
    source: "Manager Guide 7.0",
    title: "Vacation request approval",
    text:
      "Annual leave requests should be submitted at least two weeks before the requested start date. Managers approve requests based on staffing levels, service needs, and previously approved absences.",
    vector: { leave: 0.66, tenure: 0.02, employment: 0.28, carryover: 0.08, sick: 0.18, approval: 0.94 },
    answerFacts: ["Annual leave requests should be submitted two weeks in advance.", "Managers approve requests based on staffing and service needs."],
  },
  {
    id: "hr-training-06",
    source: "Learning Policy 3.4",
    title: "Professional development days",
    text:
      "Professional development days are allocated separately from annual leave and are intended for approved training, conferences, certification study, or role-specific education.",
    vector: { leave: 0.28, tenure: 0.02, employment: 0.22, carryover: 0.02, sick: 0.02, approval: 0.54 },
    answerFacts: ["Professional development days are separate from annual leave."],
  },
];

const queryInput = document.querySelector("#query-input");
const queryForm = document.querySelector("#query-form");
const embeddingBars = document.querySelector("#embedding-bars");
const searchResults = document.querySelector("#search-results");
const retrievedChunks = document.querySelector("#retrieved-chunks");
const generatedAnswer = document.querySelector("#generated-answer");
const runStatus = document.querySelector("#run-status");
const chunkCount = document.querySelector("#chunk-count");
const topKLabel = document.querySelector("#top-k");
const vectorSummary = document.querySelector("#vector-summary");
const sampleButtons = document.querySelectorAll(".sample-query");
const themeToggle = document.querySelector("[data-theme-toggle]");
const runButton = document.querySelector('[data-testid="button-run"]');

let activeRunId = 0;

let currentTheme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
document.documentElement.setAttribute("data-theme", currentTheme);
themeToggle.setAttribute("aria-label", `Switch to ${currentTheme === "dark" ? "light" : "dark"} mode`);

themeToggle.addEventListener("click", () => {
  currentTheme = currentTheme === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", currentTheme);
  themeToggle.setAttribute("aria-label", `Switch to ${currentTheme === "dark" ? "light" : "dark"} mode`);
});

function tokenize(text) {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function embed(text) {
  const tokens = tokenize(text);
  const vector = {};

  dimensions.forEach(({ key }) => {
    const words = lexicon[key];
    const hits = tokens.reduce((total, token) => total + (words.some((word) => token.includes(word)) ? 1 : 0), 0);
    vector[key] = Math.min(1, hits / 3);
  });

  if (tokens.includes("how") || tokens.includes("much")) {
    vector.leave = Math.min(1, vector.leave + 0.25);
  }

  if (tokens.includes("have") || tokens.includes("my")) {
    vector.employment = Math.min(1, vector.employment + 0.12);
  }

  if (tokens.some((token) => ["sick", "illness", "medical"].includes(token))) {
    vector.sick = Math.min(1, vector.sick + 0.75);
  }

  if (tokens.some((token) => ["carryover", "carry", "unused", "expire"].includes(token))) {
    vector.carryover = Math.min(1, vector.carryover + 0.75);
  }

  if (tokens.some((token) => ["part-time", "part", "fte"].includes(token))) {
    vector.employment = Math.min(1, vector.employment + 0.65);
  }

  if (tokens.some((token) => ["approval", "approve", "manager", "request"].includes(token))) {
    vector.approval = Math.min(1, vector.approval + 0.65);
  }

  const maxValue = Math.max(...Object.values(vector), 0.01);
  dimensions.forEach(({ key }) => {
    vector[key] = Number((vector[key] / maxValue).toFixed(2));
  });

  return vector;
}

function cosineSimilarity(queryVector, docVector) {
  const dot = dimensions.reduce((total, { key }) => total + queryVector[key] * docVector[key], 0);
  const queryMagnitude = Math.sqrt(dimensions.reduce((total, { key }) => total + queryVector[key] ** 2, 0));
  const docMagnitude = Math.sqrt(dimensions.reduce((total, { key }) => total + docVector[key] ** 2, 0));
  return docMagnitude && queryMagnitude ? dot / (queryMagnitude * docMagnitude) : 0;
}

function search(queryVector) {
  return chunks
    .map((chunk) => ({
      ...chunk,
      score: cosineSimilarity(queryVector, chunk.vector),
    }))
    .sort((a, b) => b.score - a.score);
}

function updateStages(activeStage) {
  document.querySelectorAll(".stage").forEach((stage) => {
    const stageNumber = Number(stage.dataset.stage);
    stage.classList.toggle("active", stageNumber === activeStage);
    stage.classList.toggle("complete", stageNumber < activeStage);
  });
}

function renderEmbedding(vector) {
  embeddingBars.innerHTML = "";
  dimensions.forEach(({ key, label }, index) => {
    const row = document.createElement("div");
    row.className = "dimension";
    row.style.animationDelay = `${index * 45}ms`;
    row.innerHTML = `
      <span class="dimension-label">${label}</span>
      <span class="track" aria-hidden="true"><span class="bar" style="width: 0%"></span></span>
      <span class="dimension-value">${vector[key].toFixed(2)}</span>
    `;
    embeddingBars.append(row);
    requestAnimationFrame(() => {
      row.querySelector(".bar").style.width = `${vector[key] * 100}%`;
    });
  });
  vectorSummary.textContent = `[${dimensions.map(({ key }) => vector[key].toFixed(2)).join(", ")}]`;
}

function renderSearchResults(results) {
  searchResults.innerHTML = "";
  results.slice(0, 5).forEach((result, index) => {
    const row = document.createElement("article");
    row.className = "result-row";
    row.style.animationDelay = `${index * 60}ms`;
    row.innerHTML = `
      <span class="rank">${index + 1}</span>
      <span class="result-title">
        <strong>${result.title}</strong>
        <span>${result.source}</span>
      </span>
      <span class="score" aria-label="Similarity score">${(result.score * 100).toFixed(0)}%</span>
    `;
    searchResults.append(row);
  });
}

function importantTerms(query) {
  const tokens = new Set(tokenize(query));
  const selected = new Set();
  dimensions.forEach(({ key }) => {
    lexicon[key].forEach((word) => {
      if ([...tokens].some((token) => token.includes(word) || word.includes(token))) {
        selected.add(word);
      }
    });
  });
  ["annual", "leave", "full-time", "part-time", "sick", "carry", "unused", "manager"].forEach((fallback) => {
    if ([...tokens].some((token) => fallback.includes(token) || token.includes(fallback))) {
      selected.add(fallback);
    }
  });
  return [...selected].filter((term) => term.length > 2);
}

function highlightText(text, terms) {
  let highlighted = text;
  const safeTerms = [...new Set(terms)].sort((a, b) => b.length - a.length);
  safeTerms.forEach((term) => {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    highlighted = highlighted.replace(new RegExp(`\\b(${escaped})\\b`, "gi"), "<mark>$1</mark>");
  });
  return highlighted;
}

function renderChunks(results, query) {
  const topChunks = results.filter((result) => result.score >= 0.08).slice(0, 3);
  const terms = importantTerms(query);
  retrievedChunks.innerHTML = "";
  if (!topChunks.length) {
    retrievedChunks.innerHTML = `
      <p class="empty-note">No document chunks crossed the retrieval threshold. A production RAG system should avoid answering from unsupported context.</p>
    `;
    chunkCount.textContent = "0 chunks";
    topKLabel.textContent = "Top 0";
    return topChunks;
  }
  topChunks.forEach((chunk, index) => {
    const article = document.createElement("article");
    article.className = "chunk";
    article.style.animationDelay = `${index * 70}ms`;
    article.innerHTML = `
      <div class="chunk-meta">
        <span class="source-badge">${chunk.source}</span>
        <span class="score-label">similarity ${(chunk.score * 100).toFixed(0)}%</span>
      </div>
      <p>${highlightText(chunk.text, terms)}</p>
    `;
    retrievedChunks.append(article);
  });
  chunkCount.textContent = `${topChunks.length} chunks`;
  topKLabel.textContent = "Top 5";
  return topChunks;
}

function inferIntent(query) {
  const q = query.toLowerCase();
  if (q.includes("carry") || q.includes("unused") || q.includes("next year")) return "carryover";
  if (q.includes("sick") || q.includes("illness") || q.includes("medical")) return "sick";
  if (q.includes("part-time") || q.includes("part time") || q.includes("fte")) return "parttime";
  if (q.includes("approve") || q.includes("request") || q.includes("manager")) return "approval";
  return "entitlement";
}

function buildAnswer(query, retrieved) {
  if (!retrieved.length || retrieved[0].score < 0.2) {
    return `
      <p class="answer-lead">I do not have enough relevant retrieved context to answer this question safely.</p>
      <ul class="answer-list">
        <li>The vector search did not find a policy chunk above the confidence threshold.</li>
        <li>In a real RAG workflow, the assistant should ask for clarification or search a broader knowledge base instead of inventing an answer.</li>
      </ul>
    `;
  }

  const intent = inferIntent(query);
  const byId = Object.fromEntries(retrieved.map((chunk) => [chunk.id, chunk]));
  const cite = (chunk) => `<span class="citation">${chunk.source}</span>`;

  if (intent === "carryover") {
    const carry = byId["hr-carry-03"] || retrieved[0];
    return `
      <p class="answer-lead">You can usually carry forward up to five unused annual leave days into the next calendar year.</p>
      <ul class="answer-list">
        <li>Those carried days normally need to be used by March 31.</li>
        <li>Exceptions require Human Resources approval.</li>
      </ul>
      <div class="citation-row" aria-label="Sources">${cite(carry)}</div>
    `;
  }

  if (intent === "sick") {
    const sick = byId["hr-sick-04"] || retrieved[0];
    const leave = byId["hr-annual-01"] || retrieved.find((chunk) => chunk.id.includes("annual")) || retrieved[1] || retrieved[0];
    return `
      <p class="answer-lead">No. Approved sick leave is tracked separately and does not reduce your annual leave entitlement.</p>
      <ul class="answer-list">
        <li>Your annual leave balance is governed by the annual leave policy.</li>
        <li>Sick leave affects the sick-leave record, not vacation entitlement.</li>
      </ul>
      <div class="citation-row" aria-label="Sources">${cite(sick)} ${cite(leave)}</div>
    `;
  }

  if (intent === "parttime") {
    const part = byId["hr-parttime-02"] || retrieved[0];
    const annual = byId["hr-annual-01"] || retrieved[1] || retrieved[0];
    return `
      <p class="answer-lead">Part-time annual leave is calculated pro rata based on your FTE.</p>
      <ul class="answer-list">
        <li>For example, 0.6 FTE receives 60% of the full-time entitlement.</li>
        <li>The full-time baseline is 15 days in the first four years, 20 days after five years, and 25 days after ten years.</li>
      </ul>
      <div class="citation-row" aria-label="Sources">${cite(part)} ${cite(annual)}</div>
    `;
  }

  if (intent === "approval") {
    const approval = byId["hr-approval-05"] || retrieved[0];
    return `
      <p class="answer-lead">Annual leave requests should generally be submitted at least two weeks before the requested start date.</p>
      <ul class="answer-list">
        <li>Your manager considers staffing levels, service needs, and other approved absences.</li>
      </ul>
      <div class="citation-row" aria-label="Sources">${cite(approval)}</div>
    `;
  }

  const annual = byId["hr-annual-01"] || retrieved[0];
  const part = byId["hr-parttime-02"];
  return `
    <p class="answer-lead">If you are a full-time employee, the sample policy gives you 15 annual leave days per calendar year during your first four years of service.</p>
    <ul class="answer-list">
      <li>After completing five years of service, the entitlement increases to 20 days per year.</li>
      <li>After completing ten years of service, it increases to 25 days per year.</li>
      ${part ? "<li>Part-time employees receive a pro-rated entitlement based on FTE.</li>" : ""}
    </ul>
    <div class="citation-row" aria-label="Sources">${cite(annual)} ${part ? cite(part) : ""}</div>
  `;
}

function setStatus(text) {
  runStatus.textContent = text;
}

function setRunButtonBusy(isBusy) {
  runButton.disabled = isBusy;
  runButton.textContent = isBusy ? "Running pipeline..." : "Run RAG pipeline";
  runButton.setAttribute("aria-busy", String(isBusy));
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runPipeline(query) {
  const runId = ++activeRunId;
  const cleanQuery = query.trim();
  if (!cleanQuery) {
    setStatus("Enter a query");
    updateStages(1);
    renderEmbedding(Object.fromEntries(dimensions.map(({ key }) => [key, 0])));
    searchResults.innerHTML = `<p class="empty-note">Enter a query to search the vector index.</p>`;
    retrievedChunks.innerHTML = `<p class="empty-note">Retrieved chunks will appear here after similarity search.</p>`;
    generatedAnswer.innerHTML = `<p class="empty-note">Type a policy question to start the simulation.</p>`;
    chunkCount.textContent = "0 chunks";
    topKLabel.textContent = "Top 5";
    return;
  }

  setRunButtonBusy(true);
  setStatus("Embedding query");
  updateStages(1);
  const queryVector = embed(cleanQuery);
  renderEmbedding(queryVector);
  searchResults.innerHTML = `<p class="empty-note">Waiting for query vector...</p>`;
  retrievedChunks.innerHTML = `<p class="empty-note">Retrieved chunks will appear here.</p>`;
  generatedAnswer.innerHTML = `<p class="empty-note">Generated answer will appear after retrieval.</p>`;
  chunkCount.textContent = "0 chunks";
  topKLabel.textContent = "Top 5";
  await delay(350);
  if (runId !== activeRunId) return;

  setStatus("Searching vector index");
  updateStages(2);
  const results = search(queryVector);
  renderSearchResults(results);
  await delay(420);
  if (runId !== activeRunId) return;

  setStatus("Retrieving context");
  updateStages(3);
  const retrieved = renderChunks(results, cleanQuery);
  await delay(420);
  if (runId !== activeRunId) return;

  setStatus("Generating cited answer");
  updateStages(4);
  generatedAnswer.innerHTML = buildAnswer(cleanQuery, retrieved);
  await delay(180);
  if (runId !== activeRunId) return;

  setStatus("Complete");
  document.querySelectorAll(".stage").forEach((stage) => stage.classList.add("complete"));
  setRunButtonBusy(false);
}

queryForm.addEventListener("submit", (event) => {
  event.preventDefault();
  runPipeline(queryInput.value);
});

sampleButtons.forEach((button) => {
  button.addEventListener("click", () => {
    queryInput.value = button.dataset.query;
    runPipeline(queryInput.value);
  });
});

function initializeDemo() {
  setStatus("Ready");
  setRunButtonBusy(false);
  updateStages(1);
  renderEmbedding(Object.fromEntries(dimensions.map(({ key }) => [key, 0])));
  searchResults.innerHTML = `<p class="empty-note">Click “Run RAG pipeline” to search the sample document index.</p>`;
  retrievedChunks.innerHTML = `<p class="empty-note">The top retrieved policy chunks will appear here.</p>`;
  generatedAnswer.innerHTML = `<p class="empty-note">The generated answer will appear here with cited sources.</p>`;
  chunkCount.textContent = "0 chunks";
  topKLabel.textContent = "Top 5";
}

initializeDemo();
