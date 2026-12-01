(() => {
  const panel = document.createElement('section');
  panel.id = 'trust';
  panel.className = 'page hidden';
  panel.innerHTML = `
    <div class="card">
      <div class="row between"><h2>Evidence Studio</h2><span class="tag">Supplied evidence</span></div>
      <p class="sub">Inspect answer claims, citations and disagreement. Add source excerpts and declared metadata to an evidence packet.</p>
      <div class="row section">
        <button type="button" class="button secondary" id="trustExample">Load synthetic example</button>
        <label class="mini" for="trustFile">Import packet JSON</label><input id="trustFile" type="file" accept=".json,application/json" style="max-width:260px">
      </div>
      <details class="section"><summary>Edit evidence packet</summary>
        <label for="trustEditor">Question, answer, exact claim spans and source metadata</label>
        <textarea id="trustEditor" rows="16" spellcheck="false"></textarea>
        <p class="hint">Source quality ranges from 0 to 1 and is caller-declared. Citation assessments are supplied judgments. URLs are checked for syntax. Excerpts are not fetched automatically.</p>
      </details>
      <div class="row section"><button class="button" id="trustAnalyze">Analyze packet</button>
        <button class="button secondary" id="trustExport" disabled>Export report</button>
        <button class="button secondary" id="trustSave" disabled>Save snapshot on this device</button></div>
      <p class="hint">Saved snapshots include supplied text and reviews. Save only data appropriate for this device. The API does not retain packets.</p>
      <p id="trustStatus" role="status" aria-live="polite"></p>
    </div>
    <div class="row section" id="trustTabs" role="group" aria-label="Evidence Studio views"></div>
    <div id="trustOutput"></div>`;
  document.querySelector('main .foot').before(panel);
  pages.trust = ['Evidence Studio', 'Inspect the basis for an answer', 'Review trust dimensions, source lineage, disagreements and changes over time.'];
  const nav = document.createElement('button');
  nav.dataset.tab = 'trust';
  nav.textContent = 'Evidence Studio';
  document.querySelector('.nav').append(nav);
  const el = id => document.getElementById(id);
  const output = el('trustOutput');
  const status = el('trustStatus');
  const editor = el('trustEditor');
  const historyKey = 'et_trust_snapshots_v1';
  const profilesKey = 'et_trust_reviewers_v1';
  const badge = document.querySelector('.pill.demo');
  const footer = document.querySelector('.sidebar-footer');
  const footnote = document.querySelector('main .foot');
  const originalFooter = footer.innerHTML;
  const originalFootnote = footnote.textContent;
  let packet;
  let analysis;
  let currentView = 'Trust score';
  let receipts = [];
  const previousAgentRuns = [];
  let receiptPacket = '';
  let controller;
  let running = false;
  let activePacketText = '';
  let imported = false;
  function updateMode(tab) {
    if (tab === 'trust') {
      badge.textContent = packet?.origin === 'live' ? 'MODEL ASSISTED EVIDENCE'
        : packet?.origin === 'user_supplied' ? 'USER SUPPLIED EVIDENCE' : 'SYNTHETIC EXAMPLE';
      footer.textContent = 'Evidence review workspace. Source verification and reviewer credentials remain explicit in each report.';
      footnote.textContent = 'EpistemicTrust AI · Evidence index and supplied-source review · Inspect coverage and verification status before using results.';
    } else if (tab === 'arena') {
      badge.textContent = 'LIVE EVALUATION';
      footer.textContent = 'Model Arena. Configured providers and authenticated live runs. Results include any partial failures.';
      footnote.textContent = 'EpistemicTrust AI · Live Model Arena · Keep model outputs and reference labels available for review.';
    } else {
      badge.textContent = 'SYNTHETIC DEMO DATA';
      footer.innerHTML = originalFooter;
      footnote.textContent = originalFootnote;
    }
  }
  const baseGo = go;
  go = tab => { baseGo(tab); updateMode(tab); };
  const readLocal = key => {
    try {
      const rows = JSON.parse(localStorage.getItem(key) ?? '[]');
      return Array.isArray(rows) ? rows : [];
    } catch { return []; }
  };
  const views = ['Trust score', 'Knowledge graph', 'Provenance timeline', 'Bias analysis',
    'Process replay', 'Counterfactuals', 'Specialist agents', 'Expert review', 'Monitoring'];
  const buttons = new Map();
  for (const name of views) {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'button secondary'; button.textContent = name;
    button.addEventListener('click', () => { currentView = name; render(); });
    buttons.set(name, button);
    el('trustTabs').append(button);
  }
  function text(parent, tag, content, className = '') {
    const node = document.createElement(tag); node.textContent = content;
    node.className = className; parent.append(node); return node;
  }
  function card(title) {
    const node = document.createElement('div'); node.className = 'card section';
    text(node, 'h2', title); output.append(node); return node;
  }
  function table(parent, headers, rows) {
    const wrap = document.createElement('div'); wrap.className = 'table-wrap';
    const node = document.createElement('table');
    const head = node.createTHead().insertRow();
    for (const label of headers) {
      const cell = document.createElement('th'); cell.scope = 'col'; cell.textContent = label; head.append(cell);
    }
    const body = node.createTBody();
    for (const values of rows) {
      const row = body.insertRow();
      for (const value of values) row.insertCell().textContent = String(value ?? 'Unavailable');
    }
    wrap.append(node); parent.append(wrap); return node;
  }
  function list(parent, values) {
    if (!values.length) { text(parent, 'p', 'None recorded.', 'muted'); return; }
    const node = document.createElement('ul');
    for (const value of values) text(node, 'li', value);
    parent.append(node);
  }
  const scoreText = score => score === null ? 'Unavailable' : score.toFixed(1);
  const cleanPacket = () => JSON.parse(editor.value);
  const snapshot = () => ({ packet, analysis, agents: receipts, previousAgentRuns });
  function markDirty() {
    el('trustExport').disabled = true;
    el('trustSave').disabled = true;
    if (analysis) status.textContent = 'Packet changed. Analyze again before exporting or saving.';
  }
  editor.addEventListener('input', markDirty);
  async function example() {
    const response = await fetch('/trust-example.json');
    if (!response.ok) throw new Error('Example unavailable.');
    editor.value = JSON.stringify(await response.json(), null, 2);
    markDirty();
  }
  nav.addEventListener('click', async () => {
    go('trust');
    if (!editor.value && !imported) {
      try { await example(); } catch { status.textContent = 'Unable to load example.'; }
    }
  });
  el('trustExample').onclick = () => example().catch(() => { status.textContent = 'Unable to load example.'; });
  el('trustFile').addEventListener('change', async event => {
    const file = event.target.files[0];
    if (!file) return;
    if (file.size > 65536) { status.textContent = 'Packet limit is 64 KiB.'; return; }
    try {
      const value = JSON.parse(await file.text());
      editor.value = JSON.stringify(value.packet ?? value, null, 2);
      imported = true; markDirty(); status.textContent = 'Packet imported. Analyze to validate it.';
    } catch { status.textContent = 'Unable to read JSON packet.'; }
    event.target.value = '';
  });
  async function analyze() {
    if (running) { status.textContent = 'Finish or cancel the live run before changing the packet.'; return; }
    const parsed = cleanPacket();
    const response = await fetch('/api/trust/analyze', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(parsed),
    });
    const body = await response.json();
    if (!response.ok) {
      const details = body.issues?.map(issue => issue.path.join('.') + ' ' + issue.message).join(' · ');
      throw new Error(details || body.error || 'Analysis failed.');
    }
    const { packet: normalized, ...result } = body;
    if (receiptPacket !== JSON.stringify(normalized)) {
      if (receipts.length) previousAgentRuns.push({ packet: structuredClone(packet), reports: structuredClone(receipts) });
      if (previousAgentRuns.length > 10) previousAgentRuns.shift();
      receipts = [];
    }
    packet = normalized; analysis = result; activePacketText = editor.value;
    updateMode('trust');
    el('trustExport').disabled = false; el('trustSave').disabled = false;
    status.textContent = 'Analysis complete · ' + packet.origin + ' · ' + result.counts.claims + ' claims.';
    render();
  }
  el('trustAnalyze').onclick = async () => {
    el('trustAnalyze').disabled = true;
    try { await analyze(); } catch (error) { status.textContent = error.message; }
    finally { el('trustAnalyze').disabled = false; }
  };
  el('trustExport').onclick = () => {
    if (editor.value !== activePacketText) { markDirty(); return; }
    download('epistemictrust-evidence-' + analysis.id + '.json', 'application/json', JSON.stringify(snapshot(), null, 2));
  };
  el('trustSave').onclick = () => {
    if (editor.value !== activePacketText) { markDirty(); return; }
    try {
      const history = readLocal(historyKey);
      if (history.some(row => row.analysis?.id === analysis.id)) { status.textContent = 'This snapshot is already saved.'; return; }
      history.push(snapshot()); localStorage.setItem(historyKey, JSON.stringify(history.slice(-50)));
      status.textContent = 'Snapshot saved on this device. Retained until cleared, up to 50 records.';
      render();
    } catch { status.textContent = 'Unable to save. Device storage may be full.'; }
  };
  function renderScore() {
    const summary = card(analysis.label);
    text(summary, 'div', scoreText(analysis.score) + ' / 100', 'big-number');
    text(summary, 'p', 'Dimension coverage ' + analysis.coverage + '% · Heuristic evidence index, not a probability of correctness.');
    text(summary, 'p', 'Before grounding penalty ' + scoreText(analysis.rawIndex) + ' · Penalty ' + analysis.penalty.toFixed(1));
    table(summary, ['Dimension', 'Weight', 'Supplied assessment'], Object.entries(analysis.weights).map(([name, weight]) =>
      [name.replace(/([A-Z])/g, ' $1'), weight + '%', analysis.dimensions[name] === null ? 'Missing' : (100 * analysis.dimensions[name]).toFixed(1) + ' / 100']));
    list(summary, analysis.warnings);
    const findings = card('Grounding and hallucination flags');
    text(findings, 'p', analysis.counts.unsupportedClaims + ' statements lack supplied supporting assessments. Flags require investigation.');
    table(findings, ['Claim', 'Finding', 'Detail'], analysis.findings.map(row => [row.claimId, row.code, row.detail]));
  }
  function renderGraph() {
    const parent = card('Claims and source relationships');
    text(parent, 'p', 'Select a node or use Tab and Enter to inspect its record. Connections describe supplied relationships and do not establish causality.');
    const wrap = document.createElement('div'); wrap.style.overflowX = 'auto'; parent.append(wrap);
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    const graph = analysis.graph;
    const types = ['source', 'claim', 'answer', 'review'];
    const height = Math.max(250, ...types.map(type => graph.nodes.filter(node => node.type === type).length * 75 + 40));
    svg.setAttribute('viewBox', '0 0 1100 ' + height); svg.style.minWidth = '880px'; svg.style.width = '100%';
    svg.setAttribute('role', 'group'); svg.setAttribute('aria-label', 'Interactive evidence graph');
    const locations = new Map();
    const inspect = document.createElement('pre'); inspect.textContent = 'Select a node to inspect its record.';
    const describe = node => {
      if (node.type === 'source') return analysis.sources.find(source => 'source:' + source.id === node.id);
      if (node.type === 'claim') return packet.claims.find(claim => 'claim:' + claim.id === node.id);
      if (node.type === 'review') return packet.reviews.find(review => 'review:' + review.id === node.id);
      return { question: packet.question, answer: packet.answer };
    };
    for (const [column, type] of types.entries()) {
      graph.nodes.filter(node => node.type === type).forEach((node, index) => {
        locations.set(node.id, { x: 15 + column * 275, y: 25 + index * 75 });
      });
    }
    for (const edge of graph.edges) {
      const from = locations.get(edge.from), to = locations.get(edge.to);
      if (!from || !to) continue;
      const line = document.createElementNS(svgNS, 'line');
      for (const [key, value] of Object.entries({ x1: from.x + 120, y1: from.y + 22, x2: to.x + 120, y2: to.y + 22 })) line.setAttribute(key, value);
      line.setAttribute('stroke', edge.relation === 'contradicts' || edge.relation === 'disagree' ? '#cf4b5a' : '#9aabbf');
      if (edge.relation === 'declared_lineage') line.setAttribute('stroke-dasharray', '5 4');
      const title = document.createElementNS(svgNS, 'title'); title.textContent = edge.from + ' → ' + edge.to + ' · ' + edge.relation;
      line.append(title); svg.append(line);
    }
    for (const node of graph.nodes) {
      const { x, y } = locations.get(node.id);
      const group = document.createElementNS(svgNS, 'g');
      group.setAttribute('tabindex', '0'); group.setAttribute('role', 'button'); group.setAttribute('aria-label', node.type + ' ' + node.label);
      const rect = document.createElementNS(svgNS, 'rect');
      for (const [key, value] of Object.entries({ x, y, width: 245, height: 45, rx: 8, fill: '#eef3ff', stroke: '#3158e7' })) rect.setAttribute(key, value);
      const label = document.createElementNS(svgNS, 'text');
      label.setAttribute('x', x + 10); label.setAttribute('y', y + 27); label.setAttribute('font-size', '12');
      label.textContent = node.label.length > 32 ? node.label.slice(0, 31) + '…' : node.label;
      const show = () => { inspect.textContent = JSON.stringify(describe(node), null, 2); };
      group.addEventListener('click', show);
      group.addEventListener('keydown', event => { if (['Enter', ' '].includes(event.key)) { event.preventDefault(); show(); } });
      group.append(rect, label); svg.append(group);
    }
    wrap.append(svg); parent.append(inspect);
    table(parent, ['From', 'To', 'Relationship'], graph.edges.map(edge => [edge.from, edge.to, edge.relation]));
  }
  function renderTimeline() {
    const parent = card('Source provenance timeline');
    text(parent, 'p', 'Dates and lineage are supplied metadata. Excerpt hashes identify the submitted content.');
    table(parent, ['Time', 'Source', 'Recorded event'], analysis.timeline.map(event => [event.at, event.sourceId, event.type]));
    for (const source of analysis.sources) {
      const detail = document.createElement('details');
      text(detail, 'summary', source.title + ' · ' + source.verificationStatus);
      text(detail, 'p', 'Publisher ' + source.publisher + ' · URL ' + source.urlStatus);
      if (source.url) {
        const a = document.createElement('a'); a.href = source.url; a.textContent = 'Open supplied source'; a.target = '_blank'; a.rel = 'noopener noreferrer'; detail.append(a);
      }
      text(detail, 'p', source.excerpt || 'No excerpt supplied.');
      text(detail, 'p', 'SHA-256 ' + source.fingerprint, 'mini');
      text(detail, 'p', 'Declared parent documents ' + (source.derivedFrom.join(', ') || 'None'));
      parent.append(detail);
    }
  }
  function renderBias() {
    const parent = card('Evidence distribution and bias indicators');
    for (const [key, label] of [['geographic', 'Geographic distribution'], ['publishers', 'Publisher concentration'], ['perspectives', 'Declared perspectives']]) {
      text(parent, 'h3', label);
      table(parent, ['Group', 'Distinct documents', 'Share'], analysis.bias[key].map(row => [row.label, row.count, row.percentage.toFixed(1) + '%']));
    }
    text(parent, 'p', 'Dated sources ' + analysis.bias.recency.dated + ' / ' + analysis.bias.recency.total);
    text(parent, 'p', 'Political and publication bias remain unmeasured without independent coding and a documented search universe. Concentration can suggest a sampling gap but does not prove bias.');
  }
  function renderReplay() {
    const parent = card('Process replay');
    text(parent, 'p', 'Recorded operations and audit summaries. No private model reasoning is exposed.');
    const range = document.createElement('input'); range.type = 'range'; range.min = '0'; range.max = String(analysis.replay.length - 1); range.value = '0';
    const label = document.createElement('label'); label.textContent = 'Replay stage'; range.id = 'trustReplay'; label.htmlFor = range.id;
    const heading = document.createElement('h3'), detail = document.createElement('p');
    const show = () => { const event = analysis.replay[Number(range.value)]; heading.textContent = event.stage; detail.textContent = event.detail; };
    range.addEventListener('input', show); parent.append(label, range, heading, detail); show();
    if (receipts.length) table(parent, ['Agent stage', 'Completed', 'Model'], receipts.map(row => [row.role, row.timestamp, row.model]));
  }
  function renderCounterfactual() {
    const parent = card('Source removal sensitivity');
    text(parent, 'p', 'Current evidence index ' + scoreText(analysis.score) + '. Each scenario removes one source and recomputes the same formula. These index changes do not estimate causal effects or changes in calibrated confidence.');
    table(parent, ['Remove', 'Recomputed index', 'Change', 'Coverage', 'Unsupported claims'], analysis.counterfactuals.map(row =>
      [row.removedSourceId, scoreText(row.score), row.caveat ? 'Coverage changed' : row.delta?.toFixed(1), row.coverage + '%', row.unsupportedClaims]));
    text(parent, 'p', 'To test new evidence, edit or import a revised packet and analyze again. The synthesis agent can describe what evidence would change its judgment.');
  }
  function renderAgents() {
    const parent = card('Specialist adjudication');
    text(parent, 'p', 'Evidence, Verification, Counterargument and Bias agents assess the same packet independently. Final Synthesis consumes their signed reports. This is a role-based review using the configured model. Five successful calls use five rate-limit slots.');
    const label = document.createElement('label'); label.htmlFor = 'trustToken'; label.textContent = 'Evaluation bearer token';
    const token = document.createElement('input'); token.id = 'trustToken'; token.type = 'password'; token.autocomplete = 'off';
    const run = document.createElement('button'); run.className = 'button section'; run.textContent = 'Run or resume five agents'; run.disabled = running;
    const cancel = document.createElement('button'); cancel.className = 'button secondary section'; cancel.textContent = 'Cancel agent run'; cancel.disabled = !running;
    cancel.onclick = () => controller?.abort();
    parent.append(label, token, run, cancel);
    const runStatus = text(parent, 'p', '', 'mini'); runStatus.setAttribute('role', 'status');
    run.onclick = async () => {
      if (editor.value !== activePacketText) { status.textContent = 'Analyze the current packet before running agents.'; return; }
      const auth = token.value.trim(); token.value = '';
      if (!auth) { runStatus.textContent = 'Enter the evaluation bearer token.'; return; }
      running = true; run.disabled = true; cancel.disabled = false;
      controller = new AbortController();
      const packetText = JSON.stringify(packet);
      if (receiptPacket !== packetText) receipts = [];
      receiptPacket = packetText;
      const roles = ['evidence', 'verification', 'counterargument', 'bias', 'synthesis'];
      try {
        for (const role of roles) {
          if (receipts.some(row => row.role === role)) continue;
          runStatus.textContent = 'Running ' + role + ' agent…';
          const response = await fetch('/api/trust/adjudicate', {
            method: 'POST', signal: controller.signal,
            headers: { 'content-type': 'application/json', authorization: 'Bearer ' + auth },
            body: JSON.stringify({ packet, role, previous: role === 'synthesis' ? receipts.filter(row => row.role !== 'synthesis') : [] }),
          });
          const result = await response.json();
          if (!response.ok) throw new Error(result.error ?? 'Agent unavailable.');
          receipts.push(result);
        }
        status.textContent = 'Five agent reports completed.';
      } catch (error) {
        status.textContent = controller.signal.aborted
          ? 'Agent request cancelled. Completed reports are retained in this session. A submitted call may still be billed.'
          : error.message + ' Completed reports are retained. Resume after configuration or rate-limit recovery.';
      } finally { running = false; controller = undefined; render(); }
    };
    for (const receipt of receipts) {
      const detail = document.createElement('details'); detail.open = receipt.role === 'synthesis';
      text(detail, 'summary', receipt.role + ' · ' + receipt.model);
      text(detail, 'p', receipt.result.summary);
      table(detail, ['Claim', 'Assessment', 'Sources', 'Audit summary'], receipt.result.claims.map(row => [row.claimId, row.status, row.sourceIds.join(', '), row.rationale]));
      for (const key of ['agreements', 'disagreements', 'uncertainty', 'assumptions', 'whatWouldChange']) {
        text(detail, 'h3', key.replace(/([A-Z])/g, ' $1')); list(detail, receipt.result[key]);
      }
      parent.append(detail);
    }
    if (receipts.length > 1) {
      table(parent, ['Claim', ...receipts.map(row => row.role)], packet.claims.map(claim =>
        [claim.id, ...receipts.map(row => row.result.claims.find(item => item.claimId === claim.id)?.status ?? 'No assessment')]));
      text(parent, 'p', 'Role agreement below describes the four specialist judgments. All roles use the same configured model.');
      table(parent, ['Claim', 'Largest matching group', 'Uncertain or unverified roles'], packet.claims.map(claim => {
        const votes = receipts.filter(row => row.role !== 'synthesis').map(row => row.result.claims.find(item => item.claimId === claim.id)?.status);
        const counts = votes.reduce((groups, vote) => groups.set(vote, (groups.get(vote) ?? 0) + 1), new Map());
        return [claim.id, Math.max(0, ...counts.values()) + ' / ' + votes.length,
          votes.filter(vote => ['insufficient', 'unverified', undefined].includes(vote)).length];
      }));
    }
    const synthesis = receipts.find(row => row.role === 'synthesis');
    if (synthesis) {
      const apply = document.createElement('button'); apply.className = 'button secondary section';
      apply.textContent = 'Use synthesis as model assessments';
      apply.onclick = async () => {
        if (editor.value !== activePacketText) { status.textContent = 'Analyze the edited packet first.'; return; }
        const next = structuredClone(packet);
        next.origin = 'live'; next.model = synthesis.provider + '/' + synthesis.model;
        next.claims = next.claims.map(claim => {
          const judgment = synthesis.result.claims.find(row => row.claimId === claim.id);
          const relation = judgment.status === 'supported' ? 'supports' : judgment.status === 'contradicted' ? 'contradicts' : 'insufficient';
          return { ...claim, explanation: judgment.rationale, citations: judgment.sourceIds,
            assessments: judgment.sourceIds.map(sourceId => ({ sourceId, relation })) };
        });
        editor.value = JSON.stringify(next, null, 2);
        try { await analyze(); status.textContent = 'Recalculated using model-assisted assessments. Source verification remains unverified.'; }
        catch (error) { status.textContent = error.message; }
      };
      parent.append(apply);
    }
  }
  function renderReview() {
    const parent = card('Reviewer register and audit trail');
    text(parent, 'p', 'Profiles are self-declared and stored on this device. Credentials and endorsements are unverified. Each new decision appends a record instead of replacing earlier reviews.');
    const form = document.createElement('form'); form.className = 'form';
    const fields = {};
    for (const [key, label, options] of [
      ['reviewer', 'Reviewer name', null], ['specialty', 'Specialty', null],
      ['claimId', 'Claim', packet.claims.map(claim => [claim.id, claim.id])],
      ['decision', 'Decision', [['endorse', 'Endorse'], ['disagree', 'Disagree'], ['needs_review', 'Needs review']]],
      ['note', 'Review rationale', null],
    ]) {
      const wrap = document.createElement('div'), labelEl = document.createElement('label');
      labelEl.htmlFor = 'trustReview-' + key; labelEl.textContent = label;
      const input = document.createElement(options ? 'select' : key === 'note' ? 'textarea' : 'input');
      input.id = labelEl.htmlFor; input.required = true;
      if (options) for (const [value, name] of options) input.add(new Option(name, value));
      else input.maxLength = key === 'note' ? 2000 : 120;
      fields[key] = input; wrap.append(labelEl, input); form.append(wrap);
    }
    const submit = document.createElement('button'); submit.className = 'button'; submit.textContent = 'Append review and recalculate';
    form.append(submit); parent.append(form);
    form.onsubmit = async event => {
      event.preventDefault();
      if (running) { status.textContent = 'Finish or cancel the live run first.'; return; }
      if (editor.value !== activePacketText) { status.textContent = 'Analyze the edited packet first.'; return; }
      const review = Object.fromEntries(Object.entries(fields).map(([key, field]) => [key, field.value.trim()]));
      const next = structuredClone(packet); next.reviews.push({ ...review, id: crypto.randomUUID(), recordedAt: new Date().toISOString() });
      editor.value = JSON.stringify(next, null, 2);
      try {
        await analyze();
        const profiles = readLocal(profilesKey);
        if (!profiles.some(profile => profile.name === review.reviewer && profile.specialty === review.specialty)) {
          profiles.push({ name: review.reviewer, specialty: review.specialty, verification: 'unverified' });
          localStorage.setItem(profilesKey, JSON.stringify(profiles.slice(-100)));
        }
        status.textContent = 'Review appended to the packet. Save a snapshot to retain the review trail.';
        render();
      } catch (error) { status.textContent = error.message; }
    };
    table(parent, ['Reviewer', 'Specialty', 'Profile status'], readLocal(profilesKey).map(row => [row.name, row.specialty, 'Unverified']));
    table(parent, ['Time', 'Reviewer', 'Claim', 'Decision', 'Rationale'], packet.reviews.map(row => [row.recordedAt, row.reviewer, row.claimId, row.decision, row.note]));
    const clear = document.createElement('button'); clear.className = 'button secondary'; clear.textContent = 'Delete local reviewer profiles';
    clear.onclick = () => { localStorage.removeItem(profilesKey); render(); };
    parent.append(clear);
  }
  function renderMonitoring() {
    const parent = card('Saved trust snapshots');
    text(parent, 'p', 'Last 30 days, filtered to this exact question, model, data origin and method. Changes reflect supplied packets. Calibration and statistical performance drift require outcome-labelled evaluation data.');
    const history = readLocal(historyKey).filter(row => row.packet?.question === packet.question
      && row.packet?.model === packet.model && row.packet?.origin === packet.origin
      && row.analysis?.methodVersion === analysis.methodVersion
      && Date.parse(row.analysis.timestamp) >= Date.now() - 30 * 86400000
      && Date.parse(row.analysis.timestamp) <= Date.now()).sort((a, b) => a.analysis.timestamp.localeCompare(b.analysis.timestamp));
    table(parent, ['Time', 'Index', 'Coverage', 'Unsupported claims', 'Source quality', 'Accuracy', 'Brier'], history.map(({ analysis: result }) =>
      [result.timestamp, scoreText(result.score), result.coverage + '%', result.counts.unsupportedClaims,
        result.dimensions.sourceQuality === null ? 'Unavailable' : (result.dimensions.sourceQuality * 100).toFixed(1),
        result.referenceMetrics ? (result.referenceMetrics.accuracy * 100).toFixed(1) + '%' : 'No outcome labels',
        result.referenceMetrics ? result.referenceMetrics.brierScore.toFixed(3) : 'No outcome labels']));
    if (history.length > 1) {
      const first = history[0].analysis, last = history.at(-1).analysis;
      if (first.coverage === last.coverage && first.score !== null && last.score !== null && last.score < first.score) {
        text(parent, 'p', 'Recorded deterioration of ' + (first.score - last.score).toFixed(1) + ' index points. Inspect changed evidence and unsupported claim counts. Statistical significance has not been established.', 'alert');
      }
      text(parent, 'p', first.coverage === last.coverage
        ? 'Recorded index ' + scoreText(first.score) + ' → ' + scoreText(last.score)
          + ' · Unsupported claims ' + first.counts.unsupportedClaims + ' → ' + last.counts.unsupportedClaims
        : 'Coverage changed between snapshots. Index differences are not directly comparable.');
      const chart = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      chart.setAttribute('viewBox', '0 0 600 180'); chart.setAttribute('role', 'img'); chart.setAttribute('aria-label', 'Saved evidence index over time');
      const line = document.createElementNS(chart.namespaceURI, 'polyline');
      line.setAttribute('points', history.map(({ analysis: row }, i) => (25 + i / (history.length - 1) * 550) + ',' + (155 - (row.score ?? 0) * 1.3)).join(' '));
      line.setAttribute('fill', 'none'); line.setAttribute('stroke', '#3158e7'); line.setAttribute('stroke-width', '3');
      chart.append(line); parent.append(chart);
    }
    const clear = document.createElement('button'); clear.className = 'button secondary'; clear.textContent = 'Delete all saved trust snapshots';
    clear.onclick = () => { localStorage.removeItem(historyKey); status.textContent = 'Saved trust snapshots deleted.'; render(); }; parent.append(clear);
  }
  function render() {
    if (running) return;
    output.replaceChildren();
    for (const [name, button] of buttons) {
      button.setAttribute('aria-pressed', String(currentView === name));
      button.className = currentView === name ? 'button' : 'button secondary';
    }
    if (!analysis) { text(output, 'p', 'Load or import a packet and analyze it to open the evidence views.', 'hint'); return; }
    const renders = { 'Trust score': renderScore, 'Knowledge graph': renderGraph, 'Provenance timeline': renderTimeline,
      'Bias analysis': renderBias, 'Process replay': renderReplay, 'Counterfactuals': renderCounterfactual,
      'Specialist agents': renderAgents, 'Expert review': renderReview, Monitoring: renderMonitoring };
    renders[currentView]();
  }
  window.openEvidenceTutorial = async (value, view = 'Trust score') => {
    if (running) throw new Error('Finish or cancel the live agent run before opening a lesson.');
    if (!views.includes(view)) throw new Error('Unknown evidence view.');
    if (value) {
      editor.value = JSON.stringify(value, null, 2);
      imported = true;
    } else if (!editor.value) {
      await example();
    }
    currentView = view;
    go('trust');
    try { await analyze(); }
    catch (error) { status.textContent = error.message; throw error; }
  };
  render();
})();
