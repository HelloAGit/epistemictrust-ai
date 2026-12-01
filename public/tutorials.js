(() => {
  const panel = document.createElement('section');
  panel.id = 'tutorials'; panel.className = 'page hidden';
  panel.innerHTML = `
    <style>
      #tutorials .tutorial-grid { grid-template-columns: minmax(220px, .65fr) minmax(0, 1.35fr); }
      #tutorials #tutorialLesson li { margin-bottom: 7px; }
      @media (max-width: 950px) { #tutorials .tutorial-grid { grid-template-columns: 1fr; } }
    </style>
    <div class="card">
      <h2>Learn to evaluate an AI answer</h2>
      <p class="sub">Practice asking precise questions, inspecting evidence, and explaining uncertainty with fictional examples.</p>
      <p class="hint">Practice examples use deterministic analysis. Live model calls require the separate authenticated workflow.</p>
      <p id="tutorialProgress" role="status"></p>
      <button type="button" class="button secondary" id="tutorialReset">Clear tutorial progress</button>
    </div>
    <div class="grid tutorial-grid section">
      <div class="card"><h2>Lessons</h2><div id="tutorialCatalog" class="kpi-list" role="group" aria-label="Tutorial lessons"></div></div>
      <div class="card" id="tutorialLesson" aria-labelledby="tutorialTitle"></div>
    </div>
    <p id="tutorialStatus" role="status" aria-live="polite"></p>`;
  document.querySelector('main .foot').before(panel);
  pages.tutorials = ['Tutorials', 'Build your evidence review skills', 'Guided lessons for researchers, students, professionals and teams using AI.'];
  const nav = document.createElement('button'); nav.dataset.tab = 'tutorials'; nav.textContent = 'Tutorials';
  document.querySelector('.nav').append(nav);
  const el = id => document.getElementById(id);
  const lessonPanel = el('tutorialLesson');
  const status = el('tutorialStatus');
  const progressKey = 'et_tutorial_progress_v1';
  let activeId = 'question';
  let examples;
  let questionDraft = { topic: 'remote work', population: 'knowledge workers', outcome: 'completed tasks', period: '2020 to 2025' };
  const lessons = [
    {
      id: 'question', title: 'Ask a specific question',
      objective: 'Define the population, outcome and period before selecting evidence.',
      paragraphs: [
        'A question such as “Does remote work improve productivity?” leaves the outcome and setting open. A scoped question gives reviewers something they can test.',
        'Use the builder to draft a question. Bring a proposed answer, its exact factual claims and relevant passages to Evidence Studio.',
      ],
      steps: ['Choose a topic and the people or organisations it concerns.', 'State the outcome you want to measure and a time period.',
        'Ask for supporting evidence, counterarguments and limitations. Keep a record of how sources were selected.'],
      exercise: 'question',
      quiz: { question: 'Which question gives an evaluator a clearer task?',
        options: ['Is AI good?', 'How did an AI assistant affect median handling time for one retail support team during a specified quarter?'],
        answer: 1, feedback: 'The second question identifies a setting, a measurable outcome and a period.' },
    },
    {
      id: 'first', title: 'Review your first evidence packet',
      objective: 'Follow a question from supplied answer to the supporting and contradicting records.',
      paragraphs: [
        'Load the remote-work practice packet. Its reports and measurements are fictional. One claim describes a recorded observation and another generalises beyond the sample.',
        'An evidence packet contains the question, proposed answer, exact claim spans, source excerpts and supplied citation assessments. The Analyze packet action checks this material.',
      ],
      steps: ['Load the fictional practice packet using the button below.', 'Read the two claim spans and their source passages under Edit evidence packet.',
        'Inspect Grounding and hallucination flags. The example contains one unsupported generalisation.',
        'Return to Tutorials and open the next lesson.'],
      example: 'remote', view: 'Trust score',
      expected: 'Two claims, two source records and one claim flagged for lacking supplied support. Dimension coverage is 90% because review history is missing.',
      quiz: { question: 'What should you inspect before accepting the conclusion?',
        options: ['The evidence passages, counterevidence and limitations', 'Only the numerical score'],
        answer: 0, feedback: 'The case-level record explains the basis and gaps behind the number.' },
    },
    {
      id: 'score', title: 'Interpret scores and confidence',
      objective: 'Read the trust rubric alongside coverage, grounding and reference outcomes.',
      paragraphs: [
        'The index uses Source Quality 25%, Evidence Freshness 15%, Consensus 20%, Citation Density 15%, Explainability 15% and Validation History 10%. Quality ratings, citation assessments and reviewer identities are supplied metadata.',
        'Missing dimensions produce a provisional index with visible coverage. Unsupported claims incur a documented penalty. Compare scores only after checking coverage and how the evidence was assembled.',
        'An answer may describe confidence as high, medium or low. Check the evidence and uncertainty behind that wording. The evidence index itself is a heuristic. Assess the reliability of stated probabilities using labelled outcomes in Calibration Lab.',
      ],
      steps: ['Open Trust score and examine every dimension and its weight.', 'Read the before-penalty index and the unsupported-claim findings.',
        'Open Calibration Lab to inspect Brier score and calibration against outcomes.'],
      view: 'Trust score', module: 'calibration', moduleLabel: 'Open Calibration Lab',
      quiz: { question: 'What does an index of 82 establish?',
        options: ['The answer has an empirically verified 82% chance of being true', 'The supplied material scored 82 under the stated rubric and coverage'],
        answer: 1, feedback: 'A probability of correctness requires a separately validated calibration study.' },
    },
    {
      id: 'sources', title: 'Inspect sources and contradictions',
      objective: 'Trace each claim to its record and investigate gaps in the source collection.',
      paragraphs: [
        'The Knowledge graph connects claims, sources, reviews and the answer. Select a node, or use Tab and Enter, to read its original record. The edge table identifies support, contradiction and declared lineage.',
        'Provenance timeline shows supplied publication and retrieval dates and excerpt hashes. A syntactically valid URL still needs independent retrieval and checking.',
        'Bias analysis shows geographic, publisher and declared-perspective distributions. Source concentration is a reason to investigate the collection process. Political and publication bias need independent coding and a documented search universe.',
      ],
      steps: ['Open the graph and select the fictional critique.', 'Read its excerpt and compare it with the generalised claim.',
        'Inspect publication dates and declared lineage in Provenance timeline.', 'Use Bias analysis to identify underrepresented or unknown source groups.'],
      view: 'Knowledge graph',
      links: ['Provenance timeline', 'Bias analysis'],
      quiz: { question: 'How should you interpret a collection dominated by one region?',
        options: ['Investigate geographic coverage and relevance to the target population', 'Conclude automatically that every source is biased'],
        answer: 0, feedback: 'Distribution describes the collection. A bias judgment requires context and additional evidence.' },
    },
    {
      id: 'uncertainty', title: 'Explore what could change the answer',
      objective: 'Test source dependence and explain unresolved assumptions.',
      paragraphs: [
        'Counterfactuals remove one source at a time and recompute the index. Inspect unsupported claims and dimension coverage as well as the score change. Removing a critical source can make a rubric look more favourable while weakening the review.',
        'Process replay shows recorded analysis stages and concise audit summaries. The synthesis report can list assumptions and evidence that would change its judgment.',
      ],
      steps: ['Open Counterfactuals and compare the two source-removal scenarios.', 'Ask which claim loses its support and whether coverage changes.',
        'Edit or import a revised packet to test additional supplied evidence.', 'Open Process replay and move the stage slider.'],
      view: 'Counterfactuals', links: ['Process replay'],
      quiz: { question: 'What does a source-removal index change measure?',
        options: ['The causal effect of that source on the real world', 'Sensitivity of the stated rubric to the supplied evidence'],
        answer: 1, feedback: 'The scenario recalculates the evidence index under a changed input packet.' },
    },
    {
      id: 'applications', title: 'Practice in your field',
      objective: 'Use a fictional case to explore the limits of an observation or source record.',
      paragraphs: [
        'Researchers and students can examine association, causation and study limitations. Healthcare researchers can practice interpreting a small fictional trial and identifying what needs clinical review.',
        'Policy analysts and journalists can inspect geographic scope, alternative explanations and the lineage of a claim. Retail teams and data analysts can check order status, numerical statements and escalation decisions.',
        'Each practice packet identifies its synthetic origin. Apply the same review structure to authorised source material when evaluating a real claim.',
      ],
      steps: ['Choose a practice scenario and read its question and source excerpts.', 'Separate the recorded observation from the broader inference in the proposed answer.',
        'Explain which supporting evidence is missing.', 'Download a packet if you want to inspect or edit its structure.'],
      exercise: 'applications',
      quiz: { question: 'A small fictional study shows a change in its sample. What is the next review step?',
        options: ['Generalise the result to every population', 'Examine study design, uncertainty and evidence needed for generalisation'],
        answer: 1, feedback: 'Sample observations need a justified link to the population and decision of interest.' },
    },
    {
      id: 'agents', title: 'Understand the five agent roles',
      objective: 'Review specialist agreement and disagreement without losing source uncertainty.',
      paragraphs: [
        'Evidence, Verification, Counterargument and Bias agents assess the same packet independently by role. Final Synthesis consumes their signed reports. All roles currently use the configured provider and model.',
        'Specialist agents requires an evaluation bearer token. Provider API keys belong in server configuration. Five successful role calls consume five rate-limit slots. The protected Preview blocks billable calls.',
        'Run or resume five agents preserves successful reports when a later call fails. Cancel stops the browser request, while a provider call already submitted may still incur a charge.',
      ],
      steps: ['Open Specialist agents to inspect the available controls.', 'For an authorised live run, supply the operator evaluation token and check the call budget.',
        'Read each assessment, the disagreement table and unresolved uncertainty.', 'If appropriate, use synthesis as model assessments and inspect the recalculated index.'],
      view: 'Specialist agents',
      expected: 'Opening the view performs deterministic analysis only. A live run starts when you explicitly choose Run or resume five agents.',
      quiz: { question: 'What can agreement between the five roles establish?',
        options: ['The configured roles produced similar judgments on this packet', 'Five independent empirical studies proved the answer'],
        answer: 0, feedback: 'Role agreement is useful review information. The roles share a configured model and rely on the supplied record.' },
    },
    {
      id: 'review', title: 'Review and share responsibly',
      objective: 'Retain the evidence, review decisions and limitations when sharing a result.',
      paragraphs: [
        'Expert review records endorsements, disagreement and needs-review decisions with a name, specialty and rationale. Profiles are self-declared and remain unverified. Corrections append a new review.',
        'Export report downloads the packet, index, findings and any agent reports. Save snapshot on this device retains the supplied text locally. Monitoring compares saved records for the same question, model, method and origin.',
        'Final judgment belongs with the person or organisation using the result. Include the relevant evidence, conflicting findings, uncertainty and limitations when explaining a conclusion.',
      ],
      steps: ['Add a review with a specific rationale in Expert review.', 'Export the report and inspect its source-verification status.',
        'Save an appropriate snapshot to this device and inspect Monitoring.', 'Use the deletion controls when local records are no longer needed.'],
      view: 'Expert review', links: ['Monitoring'],
      quiz: { question: 'What belongs in a shared evaluation?',
        options: ['Only the most favourable score', 'Scope, source records, disagreements, uncertainty and the scoring method'],
        answer: 1, feedback: 'These details let the recipient assess whether the conclusion is supported for their own use.' },
    },
  ];
  const completed = new Set();
  try {
    const saved = JSON.parse(localStorage.getItem(progressKey) ?? '[]');
    if (Array.isArray(saved)) saved.filter(id => lessons.some(lesson => lesson.id === id)).forEach(id => completed.add(id));
  } catch {}
  const previousGo = go;
  go = tab => {
    previousGo(tab);
    if (tab === 'tutorials') {
      document.querySelector('.pill.demo').textContent = 'LEARNING WORKSPACE';
      document.querySelector('.sidebar-footer').textContent = 'Tutorials use fictional practice data. Completion is marked by you and saved on this device.';
      document.querySelector('main .foot').textContent = 'EpistemicTrust AI · Guided evidence review · Practice examples are synthetic.';
    }
  };
  nav.onclick = () => go('tutorials');
  function text(parent, tag, content, className = '') {
    const node = document.createElement(tag); node.textContent = content;
    node.className = className; parent.append(node); return node;
  }
  function button(parent, label, action, secondary = true) {
    const node = document.createElement('button'); node.type = 'button';
    node.className = secondary ? 'button secondary' : 'button';
    node.textContent = label;
    node.addEventListener('click', async () => {
      node.disabled = true;
      try { await action(); } catch (error) { status.textContent = error.message; }
      finally { node.disabled = false; }
    });
    parent.append(node); return node;
  }
  async function loadExamples() {
    if (examples) return examples;
    const response = await fetch('/tutorial-examples.json');
    if (!response.ok) throw new Error('Practice examples are unavailable. Try again.');
    examples = await response.json(); return examples;
  }
  async function openPractice(id, view = 'Trust score') {
    const records = await loadExamples();
    if (!records[id]) throw new Error('Unknown practice scenario.');
    await window.openEvidenceTutorial(records[id].packet, view);
  }
  function updateProgress() {
    el('tutorialProgress').textContent = completed.size + ' of ' + lessons.length + ' lessons marked complete on this device.';
    const catalog = el('tutorialCatalog'); catalog.replaceChildren();
    for (const lesson of lessons) {
      const item = button(catalog, lesson.title + (completed.has(lesson.id) ? ' · Complete' : ''), () => {
        activeId = lesson.id; render();
        lessonPanel.scrollIntoView({ block: 'start' });
        el('tutorialTitle').focus({ preventScroll: true });
      }, activeId !== lesson.id);
      item.style.textAlign = 'left'; item.style.marginBottom = '7px';
      item.setAttribute('aria-pressed', String(activeId === lesson.id));
    }
  }
  function saveProgress() {
    try { localStorage.setItem(progressKey, JSON.stringify([...completed])); }
    catch { status.textContent = 'Progress could not be saved in this browser.'; }
    updateProgress();
  }
  el('tutorialReset').onclick = () => {
    completed.clear();
    try { localStorage.removeItem(progressKey); } catch {}
    render();
  };
  function questionBuilder() {
    const fields = document.createElement('div'); fields.className = 'form section';
    const inputs = {};
    for (const [key, name] of [['topic', 'Topic'], ['population', 'Population or setting'], ['outcome', 'Measured outcome'], ['period', 'Time period']]) {
      const wrap = document.createElement('div'), label = document.createElement('label'), input = document.createElement('input');
      input.id = 'tutorialQuestion-' + key; input.maxLength = 180; input.value = questionDraft[key];
      label.htmlFor = input.id; label.textContent = name; inputs[key] = input;
      wrap.append(label, input); fields.append(wrap);
    }
    const label = document.createElement('label');
    label.textContent = 'Your scoped question';
    label.htmlFor = 'tutorialScopedQuestion';
    const result = document.createElement('textarea'); result.id = label.htmlFor; result.readOnly = true; result.rows = 4;
    lessonPanel.append(fields, label, result);
    const generate = () => {
      questionDraft = Object.fromEntries(Object.entries(inputs).map(([key, input]) => [key, input.value.trim()]));
      if (Object.values(questionDraft).some(value => !value)) { result.value = 'Complete all four fields to scope your question.'; return; }
      result.value = 'Evaluate the supplied evidence on how ' + questionDraft.topic + ' affects ' + questionDraft.outcome
        + ' for ' + questionDraft.population + ' during ' + questionDraft.period
        + '. Include supporting evidence, contradictory findings, alternative explanations and uncertainty.';
    };
    for (const input of Object.values(inputs)) input.addEventListener('input', generate);
    generate();
    button(lessonPanel, 'Copy scoped question', async () => {
      try { await navigator.clipboard.writeText(result.value); status.textContent = 'Scoped question copied.'; }
      catch { result.focus(); result.select(); status.textContent = 'Question selected. Use your device copy command.'; }
    });
  }
  function applications() {
    const label = text(lessonPanel, 'label', 'Practice scenario'); label.htmlFor = 'tutorialScenario';
    const select = document.createElement('select'); select.id = label.htmlFor;
    for (const [id, label] of [['remote', 'Business · remote work'], ['research', 'Research · association and causation'],
      ['healthcare', 'Healthcare · fictional trial'], ['policy', 'Policy · local traffic trial'], ['retail', 'Retail · order status']]) {
      select.add(new Option(label, id));
    }
    lessonPanel.append(select);
    const actions = document.createElement('div'); actions.className = 'row section'; lessonPanel.append(actions);
    button(actions, 'Load selected fictional case', () => openPractice(select.value));
    button(actions, 'Download selected packet', async () => {
      const records = await loadExamples();
      download('epistemictrust-tutorial-' + select.value + '.json', 'application/json', JSON.stringify(records[select.value].packet, null, 2));
      status.textContent = 'Fictional practice packet downloaded.';
    });
  }
  function knowledgeCheck(lesson) {
    text(lessonPanel, 'h3', 'Check your understanding');
    const label = text(lessonPanel, 'label', lesson.quiz.question);
    label.htmlFor = 'tutorialQuiz';
    const choices = document.createElement('select'); choices.id = label.htmlFor;
    choices.add(new Option('Choose an answer', ''));
    lesson.quiz.options.forEach((value, index) => choices.add(new Option(value, String(index))));
    lessonPanel.append(choices);
    const feedback = document.createElement('p'); feedback.setAttribute('role', 'status');
    feedback.id = 'tutorialQuizFeedback';
    button(lessonPanel, 'Check answer', () => {
      if (!choices.value) { feedback.textContent = 'Choose an answer first.'; return; }
      feedback.textContent = Number(choices.value) === lesson.quiz.answer
        ? 'Correct. ' + lesson.quiz.feedback
        : 'Revisit the lesson. ' + lesson.quiz.feedback;
    });
    lessonPanel.append(feedback);
  }
  function render() {
    updateProgress(); lessonPanel.replaceChildren(); status.textContent = '';
    const lesson = lessons.find(row => row.id === activeId);
    const title = text(lessonPanel, 'h2', lesson.title); title.id = 'tutorialTitle'; title.tabIndex = -1;
    text(lessonPanel, 'p', lesson.objective, 'muted');
    for (const paragraph of lesson.paragraphs) text(lessonPanel, 'p', paragraph);
    const steps = document.createElement('ol');
    for (const step of lesson.steps) text(steps, 'li', step);
    lessonPanel.append(steps);
    if (lesson.expected) text(lessonPanel, 'p', lesson.expected, 'panel-note');
    const actions = document.createElement('div'); actions.className = 'row section'; lessonPanel.append(actions);
    if (lesson.example) button(actions, 'Load fictional remote-work lesson', () => openPractice(lesson.example, lesson.view));
    else if (lesson.view) button(actions, 'Open ' + lesson.view, () => window.openEvidenceTutorial(null, lesson.view));
    for (const view of lesson.links ?? []) button(actions, 'Open ' + view, () => window.openEvidenceTutorial(null, view));
    if (lesson.module) button(actions, lesson.moduleLabel, () => go(lesson.module));
    if (lesson.exercise === 'question') questionBuilder();
    if (lesson.exercise === 'applications') applications();
    text(lessonPanel, 'div', '', 'divider');
    knowledgeCheck(lesson);
    const controls = document.createElement('div'); controls.className = 'row section'; lessonPanel.append(controls);
    button(controls, completed.has(lesson.id) ? 'Mark lesson incomplete' : 'Mark lesson complete', () => {
      if (completed.has(lesson.id)) completed.delete(lesson.id); else completed.add(lesson.id);
      saveProgress(); render();
    });
    const index = lessons.indexOf(lesson);
    if (index < lessons.length - 1) button(controls, 'Next lesson', () => {
      activeId = lessons[index + 1].id; render();
      lessonPanel.scrollIntoView({ block: 'start' });
    }, false);
  }
  render();
})();
