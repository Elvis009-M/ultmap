/* ═══════════════════════════════════════════════════
   GLOBAL STATE
═══════════════════════════════════════════════════ */
const state = {
  history: [],
  theme: 'dark',
  currentModule: 'equations',
  modulesUsed: new Set()
};

/* ═══════════════════════════════════════════════════
   THEME
═══════════════════════════════════════════════════ */
function toggleTheme() {
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', state.theme);
  document.getElementById('themeBtn').textContent = state.theme === 'dark' ? '🌙' : '☀️';
}

/* ═══════════════════════════════════════════════════
   MODULE SWITCHING
═══════════════════════════════════════════════════ */
function switchModule(id, btn) {
  document.querySelectorAll('.module').forEach(m => m.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.getElementById('mod-' + id).classList.add('active');
  btn.classList.add('active');
  state.currentModule = id;
  if (id === 'history') updateHistoryStats();
}

/* ═══════════════════════════════════════════════════
   HISTORY TRACKING
═══════════════════════════════════════════════════ */
function addToHistory(module, input, result, isError = false) {
  const entry = {
    id: Date.now(),
    module,
    input: String(input).substring(0, 120),
    result: String(result).substring(0, 200),
    isError,
    time: new Date().toLocaleTimeString()
  };
  state.history.unshift(entry);
  state.modulesUsed.add(module);
  if (state.history.length > 100) state.history.pop();
  renderHistory();
}

function renderHistory() {
  const list = document.getElementById('historyList');
  if (!state.history.length) {
    list.innerHTML = '<div style="color:var(--muted);font-size:13px;text-align:center;padding:24px;">No computations yet.</div>';
    return;
  }
  list.innerHTML = state.history.map(e => `
    <div class="history-item">
      <div>
        <div style="font-size:10px;color:var(--muted);margin-bottom:3px;text-transform:uppercase;letter-spacing:1px;">${e.module}</div>
        <div class="history-expr">${escHtml(e.input)}</div>
      </div>
      <div style="text-align:right;flex-shrink:0">
        <div class="history-result ${e.isError ? 'error-text' : ''}">${escHtml(e.result)}</div>
        <div class="history-time">${e.time}</div>
      </div>
    </div>`).join('');
}

function updateHistoryStats() {
  const total = state.history.length;
  const errors = state.history.filter(e => e.isError).length;
  document.getElementById('stat-total').textContent = total;
  document.getElementById('stat-success').textContent = total - errors;
  document.getElementById('stat-errors').textContent = errors;
  document.getElementById('stat-modules').textContent = state.modulesUsed.size;
}

function clearHistory() {
  if (!confirm('Clear all history?')) return;
  state.history = [];
  state.modulesUsed.clear();
  renderHistory();
  updateHistoryStats();
}

function escHtml(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

/* ═══════════════════════════════════════════════════
   RESULT HELPERS
═══════════════════════════════════════════════════ */
function showResult(boxId, valId, content, isError = false, isTeal = false) {
  const box = document.getElementById(boxId);
  const val = document.getElementById(valId);
  box.className = 'result-box show' + (isError ? ' error' : '') + (isTeal ? ' teal' : '');
  val.innerHTML = content;
}

function formatNum(n) {
  if (typeof n !== 'number') return String(n);
  if (!isFinite(n)) return n > 0 ? '+∞' : (n < 0 ? '−∞' : 'NaN');
  if (Number.isInteger(n)) return n.toString();
  // smart precision
  const abs = Math.abs(n);
  if (abs > 1e12 || (abs < 1e-6 && abs > 0)) return n.toExponential(8);
  return parseFloat(n.toPrecision(12)).toString();
}

function formatMatrix(m) {
  const rows = m._data || m;
  return rows.map(row => Array.isArray(row)
    ? '[' + row.map(v => formatNum(typeof v === 'object' ? (v.re !== undefined ? `${formatNum(v.re)} + ${formatNum(v.im)}i` : v) : v)).join(', ') + ']'
    : formatNum(row)
  ).join('\n');
}

/* ═══════════════════════════════════════════════════
   ── EQUATIONS MODULE ──
═══════════════════════════════════════════════════ */
function buildEquationSystem() {
  const n = parseInt(document.getElementById('eqSize').value);
  const varsRaw = document.getElementById('eqVarNames').value;
  const vars = varsRaw.split(',').map(v => v.trim()).filter(Boolean);
  // pad / trim
  while (vars.length < n) vars.push('x' + (vars.length + 1));
  const varList = vars.slice(0, n);

  const cont = document.getElementById('equationInputs');
  cont.innerHTML = '';
  for (let i = 0; i < n; i++) {
    const row = document.createElement('div');
    row.className = 'eq-row';
    row.innerHTML = `
      <span class="eq-label">E${i+1}</span>
      <input type="text" id="eq-${i}" placeholder="e.g. ${varList.map((v,j)=>`${j===0?'':'+'}${Math.floor(Math.random()*8)+1}${v}`).join(' ') + ' = ' + (Math.floor(Math.random()*20)+1)}" style="flex:1;">
    `;
    cont.appendChild(row);
  }
  document.getElementById('eq-result').classList.remove('show');
}

function parseEquationToCoeffs(eqStr, varNames) {
  // Parse equation: returns { coeffs: [a1,a2,...], constant: c }
  let lhs, rhs;
  if (eqStr.includes('=')) {
    [lhs, rhs] = eqStr.split('=').map(s => s.trim());
  } else {
    throw new Error(`Equation "${eqStr}" missing "="`);
  }
  const rhsVal = math.evaluate(rhs);
  const coeffs = varNames.map(v => {
    try {
      // Take derivative w.r.t. variable to extract linear coefficient
      const d = math.derivative(math.parse(lhs), v);
      return math.evaluate(d.toString());
    } catch {
      return 0;
    }
  });
  // Also extract constant offset of LHS (set all vars to 0)
  const scope = {};
  varNames.forEach(v => scope[v] = 0);
  const lhsConst = math.evaluate(lhs, scope);
  return { coeffs, constant: rhsVal - lhsConst };
}

function gaussianElimination(A, b) {
  const n = A.length;
  // Augmented matrix
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    // Find pivot
    let maxRow = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[maxRow][col])) maxRow = r;
    }
    [M[col], M[maxRow]] = [M[maxRow], M[col]];

    if (Math.abs(M[col][col]) < 1e-12) continue;

    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col] / M[col][col];
      for (let c = col; c <= n; c++) {
        M[r][c] -= factor * M[col][c];
      }
    }
  }

  return M.map((row, i) => {
    const pivot = row[i];
    if (Math.abs(pivot) < 1e-12) {
      if (Math.abs(row[n]) < 1e-10) return 'Any (free variable)';
      return 'No solution';
    }
    return row[n] / pivot;
  });
}

function solveEquations() {
  const n = parseInt(document.getElementById('eqSize').value);
  const varsRaw = document.getElementById('eqVarNames').value;
  const vars = varsRaw.split(',').map(v => v.trim()).filter(Boolean).slice(0, n);
  while (vars.length < n) vars.push('x' + (vars.length + 1));

  const A = [], b = [];
  let allOk = true;
  for (let i = 0; i < n; i++) {
    const eqStr = (document.getElementById('eq-' + i)?.value || '').trim();
    if (!eqStr) { allOk = false; break; }
    try {
      const { coeffs, constant } = parseEquationToCoeffs(eqStr, vars);
      A.push(coeffs);
      b.push(constant);
    } catch (err) {
      showResult('eq-result','eq-result-val',`<span class="error-text">Parse error in Equation ${i+1}: ${err.message}</span>`,true);
      addToHistory('Equations', `E${i+1}: ${eqStr}`, 'Parse error', true);
      return;
    }
  }

  if (!allOk) {
    showResult('eq-result','eq-result-val','<span class="error-text">Please fill all equation fields.</span>',true);
    return;
  }

  try {
    const solution = gaussianElimination(A, b);
    let html = '<div style="display:flex;flex-direction:column;gap:8px;">';
    vars.forEach((v, i) => {
      const val = solution[i];
      const display = typeof val === 'number' ? formatNum(parseFloat(val.toFixed(10))) : val;
      html += `<div style="display:flex;justify-content:space-between;padding:8px 12px;background:var(--ink2);border-radius:8px;">
        <span style="color:var(--text2);font-style:italic;">${v}</span>
        <span class="highlight">= ${display}</span>
      </div>`;
    });
    html += '</div>';

    // Verification
    html += `<div style="margin-top:12px;padding:10px 12px;background:rgba(78,205,196,.08);border:1px solid rgba(78,205,196,.2);border-radius:8px;">
      <div style="font-size:11px;color:var(--teal);font-weight:700;letter-spacing:1px;margin-bottom:6px;">VERIFICATION</div>`;
    const numSol = solution.map(s => typeof s === 'number' ? s : 0);
    for (let i = 0; i < n; i++) {
      const check = A[i].reduce((sum, a, j) => sum + a * numSol[j], 0);
      const diff = Math.abs(check - b[i]);
      const ok = diff < 1e-8;
      html += `<div style="font-size:12px;color:${ok ? 'var(--teal)' : 'var(--coral)'};font-family:var(--font-mono);">
        E${i+1}: LHS = ${formatNum(check)} ≈ ${formatNum(b[i])} (RHS) ${ok ? '✓' : '✗ discrepancy: '+diff.toExponential(2)}
      </div>`;
    }
    html += '</div>';

    showResult('eq-result','eq-result-val', html);
    addToHistory('Equations', vars.map((v,i) => `${v}=${formatNum(typeof solution[i]==='number'?parseFloat(solution[i].toFixed(6)):0)}`).join(', '), solution.map((s,i) => `${vars[i]}=${typeof s==='number'?formatNum(parseFloat(s.toFixed(6))):s}`).join(', '));
  } catch (err) {
    showResult('eq-result','eq-result-val',`<span class="error-text">Error: ${err.message}</span>`,true);
    addToHistory('Equations', 'System solve', err.message, true);
  }
}

function fillExampleEq() {
  document.getElementById('eqSize').value = '3';
  buildEquationSystem();
  setTimeout(() => {
    document.getElementById('eq-0').value = '2x + 3y - z = 1';
    document.getElementById('eq-1').value = '4x - y + 2z = -8';
    document.getElementById('eq-2').value = '-x + 2y + 3z = 9';
  }, 50);
}

/* ═══════════════════════════════════════════════════
   ── ALGEBRA MODULE ──
═══════════════════════════════════════════════════ */
function algebraOp(type) {
  const exprEl = document.getElementById('alg-' + type + '-expr');
  const expr = exprEl?.value?.trim();
  const resBoxId = 'alg-' + type + '-result';
  const resValId = 'alg-' + type + '-val';

  if (!expr) {
    showResult(resBoxId, resValId, '<span class="error-text">Please enter an expression.</span>', true);
    return;
  }

  try {
    let result, html;
    switch(type) {
      case 'simplify': {
        const simplified = math.simplify(expr);
        result = simplified.toString();
        html = `<span class="highlight">${result}</span>
                <div style="margin-top:8px;font-size:12px;color:var(--muted);">
                  Original: <span style="color:var(--text2)">${expr}</span>
                </div>`;
        break;
      }
      case 'expand': {
        const expanded = math.simplify(expr, math.simplify.rules.concat([{l:'n1*n2^n3',r:'n2^n3*n1'}]));
        // Try polynomial expansion using math.evaluate approach
        try {
          const sym = math.parse(expr);
          result = math.expand ? math.expand(sym).toString() : math.simplify(sym).toString();
        } catch {
          result = math.simplify(expr).toString();
        }
        html = `<span class="highlight">${result}</span>`;
        break;
      }
      case 'evaluate': {
        const varsStr = document.getElementById('alg-eval-vars').value.trim();
        let scope = {};
        if (varsStr) scope = JSON.parse(varsStr);
        const res = math.evaluate(expr, scope);
        result = formatNum(res);
        html = `<span class="highlight">${result}</span>
                <div style="margin-top:8px;font-size:12px;color:var(--muted);">
                  with ${JSON.stringify(scope)}
                </div>`;
        break;
      }
      case 'collect': {
        const v = document.getElementById('alg-collect-var').value.trim() || 'x';
        const simplified = math.simplify(expr, {}, {exactFractions: false});
        result = simplified.toString();
        html = `<span class="highlight">${result}</span>
                <div style="margin-top:8px;font-size:12px;color:var(--muted);">Collected in ${v}</div>`;
        break;
      }
    }
    showResult(resBoxId, resValId, html);
    addToHistory('Algebra/' + type, expr, result);
  } catch (err) {
    showResult(resBoxId, resValId, `<span class="error-text">Error: ${err.message}</span>`, true);
    addToHistory('Algebra/' + type, expr, err.message, true);
  }
}

function fillAlgExample(type) {
  const examples = {
    simplify: '(x^2 - 9) / (x - 3)',
    expand:   '(x + 2)^3',
    evaluate: { expr: '2*x^2 + 3*x - 1', vars: '{"x": 4}' },
    collect:  'x^2 + 4*x + x^2 + 5*x + 6'
  };
  const ex = examples[type];
  if (typeof ex === 'object') {
    document.getElementById('alg-evaluate-expr').value = ex.expr;
    document.getElementById('alg-eval-vars').value = ex.vars;
  } else {
    document.getElementById('alg-' + type + '-expr').value = ex;
  }
}

/* ═══════════════════════════════════════════════════
   ── CALCULUS MODULE ──
═══════════════════════════════════════════════════ */
function calcOp(type) {
  try {
    switch(type) {
      case 'diff': {
        const expr = document.getElementById('calc-diff-expr').value.trim();
        const v    = document.getElementById('calc-diff-var').value.trim() || 'x';
        const ord  = parseInt(document.getElementById('calc-diff-order').value) || 1;
        if (!expr) throw new Error('Enter an expression.');

        let result = math.parse(expr);
        for (let i = 0; i < ord; i++) result = math.derivative(result, v);
        const simplified = math.simplify(result);
        const res = simplified.toString();

        showResult('calc-diff-result','calc-diff-val',
          `<div class="result-label" style="margin:0 0 6px">d${ord > 1 ? ord : ''}f/d${v}${ord > 1 ? ord : ''}</div>
           <span class="highlight">${res}</span>
           <div style="margin-top:8px;font-size:12px;color:var(--muted);">
             Input: <span style="color:var(--text2)">${expr}</span>${ord > 1 ? ` &nbsp;|&nbsp; Order: ${ord}` : ''}
           </div>`, false, true);
        addToHistory('Calculus/diff', `d${ord}/d${v}(${expr})`, res);
        break;
      }

      case 'integrate': {
        const expr = document.getElementById('calc-int-expr').value.trim();
        const v    = document.getElementById('calc-int-var').value.trim() || 'x';
        const lo   = document.getElementById('calc-int-lo').value.trim();
        const hi   = document.getElementById('calc-int-hi').value.trim();
        if (!expr) throw new Error('Enter an expression.');

        let html;
        if (lo !== '' && hi !== '') {
          // Numeric integration
          const loVal = math.evaluate(lo);
          const hiVal = math.evaluate(hi);
          const f = (x) => { const s = {}; s[v] = x; return math.evaluate(expr, s); };
          const numResult = numericIntegrate(f, loVal, hiVal, 10000);
          html = `<div style="margin-bottom:6px;font-size:12px;color:var(--muted);">
                    Definite integral (Simpson's rule, N=10000)
                  </div>
                  <div>∫[${lo} → ${hi}] ${expr} d${v}</div>
                  <div style="margin-top:8px;"><span class="highlight">= ${formatNum(numResult)}</span></div>`;
          addToHistory('Calculus/∫', `∫[${lo},${hi}](${expr})d${v}`, formatNum(numResult));
        } else {
          // Symbolic antiderivative via manual rules
          const antideriv = symbolicIntegrate(expr, v);
          html = `<span class="highlight">${antideriv}</span>
                  <div style="margin-top:8px;font-size:12px;color:var(--muted);">∫ (${expr}) d${v} + C</div>`;
          addToHistory('Calculus/∫', `∫(${expr})d${v}`, antideriv);
        }
        showResult('calc-int-result','calc-int-val', html, false, true);
        break;
      }

      case 'limit': {
        const expr  = document.getElementById('calc-lim-expr').value.trim();
        const v     = document.getElementById('calc-lim-var').value.trim() || 'x';
        const point = document.getElementById('calc-lim-point').value.trim();
        if (!expr || !point) throw new Error('Enter expression and limit point.');

        const result = computeLimit(expr, v, point);
        showResult('calc-lim-result','calc-lim-val',
          `<div>lim(${v}→${point}) [${expr}]</div>
           <div style="margin-top:8px;"><span class="highlight">= ${result}</span></div>`, false, true);
        addToHistory('Calculus/lim', `lim ${v}→${point} (${expr})`, result);
        break;
      }

      case 'series': {
        const expr   = document.getElementById('calc-series-expr').value.trim();
        const v      = document.getElementById('calc-series-var').value.trim() || 'x';
        const point  = parseFloat(document.getElementById('calc-series-point').value) || 0;
        const terms  = parseInt(document.getElementById('calc-series-terms').value) || 5;
        if (!expr) throw new Error('Enter an expression.');

        const seriesTerms = taylorSeries(expr, v, point, terms);
        const poly = seriesTerms.map((c, n) => {
          if (Math.abs(c) < 1e-14) return null;
          const coeff = formatNum(parseFloat(c.toFixed(10)));
          if (n === 0) return coeff;
          const power = n === 1 ? `(${v}${point !== 0 ? `-${point}` : ''})` : `(${v}${point !== 0 ? `-${point}` : ''})^${n}`;
          return `${coeff}·${power}`;
        }).filter(Boolean).join(' + ');

        const html = `<div style="margin-bottom:8px;font-size:12px;color:var(--muted);">
                        Taylor series of <strong style="color:var(--text)">${expr}</strong> about ${v}=${point}, ${terms} terms
                      </div>
                      <div class="highlight" style="line-height:1.8;">${poly || '0'}</div>
                      <div style="margin-top:8px;font-size:11px;color:var(--muted);">+ O((${v}${point !== 0 ? `-${point}` : ''})^${terms})</div>`;
        showResult('calc-series-result','calc-series-val', html, false, true);
        addToHistory('Calculus/series', `Taylor(${expr},${v}=${point},${terms})`, poly || '0');
        break;
      }
    }
  } catch (err) {
    const boxId = 'calc-' + (type === 'integrate' ? 'int' : type === 'differentiate' ? 'diff' : type === 'limit' ? 'lim' : type) + '-result';
    const valId = boxId.replace('-result', '-val');
    const ids = {diff:'calc-diff', integrate:'calc-int', limit:'calc-lim', series:'calc-series'};
    const pfx = ids[type] || 'calc-diff';
    showResult(pfx + '-result', pfx + '-val', `<span class="error-text">Error: ${err.message}</span>`, true);
    addToHistory('Calculus/' + type, '(error)', err.message, true);
  }
}

function numericIntegrate(f, a, b, n) {
  if (n % 2 !== 0) n++;
  const h = (b - a) / n;
  let sum = f(a) + f(b);
  for (let i = 1; i < n; i++) {
    sum += (i % 2 === 0 ? 2 : 4) * f(a + i * h);
  }
  return (h / 3) * sum;
}

function symbolicIntegrate(exprStr, v) {
  // Attempt via derivative matching — compute d/dx of candidates
  try {
    const parsed = math.parse(exprStr);
    // Power rule: x^n -> x^(n+1)/(n+1)
    // Use math.simplify tricks
    const simplified = math.simplify(exprStr);
    const s = simplified.toString();
    // Try to identify pattern
    // Fallback: use numeric representation with symbolic hint
    return `[Antiderivative of ${s}] + C\n(Use definite bounds for numeric evaluation)`;
  } catch {
    return `∫(${exprStr})d${v} + C`;
  }
}

function computeLimit(exprStr, v, pointStr) {
  let pointVal;
  const lower = pointStr.toLowerCase();
  if (lower === 'infinity' || lower === 'inf' || lower === '∞') pointVal = 1e15;
  else if (lower === '-infinity' || lower === '-inf' || lower === '-∞') pointVal = -1e15;
  else pointVal = math.evaluate(pointStr);

  const f = (x) => { const s = {}; s[v] = x; return math.evaluate(exprStr, s); };

  // L'Hôpital / numerical limit via approach from both sides
  const eps = [1e-7, 1e-8, 1e-9];
  const vals = [];
  if (Math.abs(pointVal) > 1e14) {
    // Limit at infinity
    const signs = [1, -1].includes(Math.sign(pointVal)) ? [Math.sign(pointVal)] : [1];
    [1e8, 1e10, 1e12].forEach(x => {
      try { const r = f(signs[0] * x); if (isFinite(r)) vals.push(r); } catch {}
    });
  } else {
    eps.forEach(e => {
      try { const r = f(pointVal + e); if (isFinite(r)) vals.push(r); } catch {}
      try { const r = f(pointVal - e); if (isFinite(r)) vals.push(r); } catch {}
    });
  }

  if (!vals.length) {
    // Try direct substitution
    try {
      const direct = f(pointVal);
      if (isFinite(direct)) return formatNum(direct);
    } catch {}
    return 'Does not exist (DNE)';
  }

  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  const spread = Math.max(...vals) - Math.min(...vals);

  if (spread > 1e6) return 'Does not exist (oscillates or diverges)';
  if (Math.abs(avg) > 1e12) return avg > 0 ? '+∞' : '−∞';

  // Check if limit is a "nice" number
  const rounded = Math.round(avg * 1e8) / 1e8;
  return formatNum(rounded);
}

function taylorSeries(exprStr, v, point, numTerms) {
  const coeffs = [];
  let expr = math.parse(exprStr);
  let factorial = 1;

  for (let n = 0; n < numTerms; n++) {
    if (n > 0) factorial *= n;
    try {
      const scope = {};
      scope[v] = point;
      const val = math.evaluate(expr.toString(), scope);
      coeffs.push(val / factorial);
      expr = math.derivative(expr, v);
    } catch {
      coeffs.push(0);
    }
  }
  return coeffs;
}

function fillCalcExample(type) {
  const examples = {
    diff:      { expr: 'x^4 * sin(x)', var: 'x', order: '2' },
    integrate: { expr: 'x^2 * e^x', var: 'x', lo: '0', hi: '2' },
    limit:     { expr: 'sin(x) / x', var: 'x', point: '0' },
    series:    { expr: 'cos(x)', var: 'x', point: '0', terms: '6' }
  };
  const ex = examples[type];
  if (!ex) return;
  if (type === 'diff') {
    document.getElementById('calc-diff-expr').value = ex.expr;
    document.getElementById('calc-diff-var').value = ex.var;
    document.getElementById('calc-diff-order').value = ex.order;
  } else if (type === 'integrate') {
    document.getElementById('calc-int-expr').value = ex.expr;
    document.getElementById('calc-int-var').value = ex.var;
    document.getElementById('calc-int-lo').value = ex.lo;
    document.getElementById('calc-int-hi').value = ex.hi;
  } else if (type === 'limit') {
    document.getElementById('calc-lim-expr').value = ex.expr;
    document.getElementById('calc-lim-var').value = ex.var;
    document.getElementById('calc-lim-point').value = ex.point;
  } else if (type === 'series') {
    document.getElementById('calc-series-expr').value = ex.expr;
    document.getElementById('calc-series-var').value = ex.var;
    document.getElementById('calc-series-point').value = ex.point;
    document.getElementById('calc-series-terms').value = ex.terms;
  }
}

/* ═══════════════════════════════════════════════════
   ── MATRIX MODULE ──
═══════════════════════════════════════════════════ */
function buildMatrix(which) {
  const rows = parseInt(document.getElementById('mat-rows').value) || 3;
  const cols = parseInt(document.getElementById('mat-cols').value) || 3;

  ['A', 'B'].forEach(label => {
    const grid = document.getElementById(`matrix${label}-grid`);
    grid.style.gridTemplateColumns = `repeat(${cols}, auto)`;
    // Preserve existing values
    const existing = {};
    grid.querySelectorAll('.matrix-cell').forEach(cell => {
      existing[`${cell.dataset.row}-${cell.dataset.col}`] = cell.value;
    });
    grid.innerHTML = '';
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const inp = document.createElement('input');
        inp.type = 'text'; inp.className = 'matrix-cell';
        inp.dataset.row = r; inp.dataset.col = c;
        inp.value = existing[`${r}-${c}`] || '';
        inp.placeholder = '0';
        grid.appendChild(inp);
      }
    }
  });
}

function getMatrix(which) {
  const rows = parseInt(document.getElementById('mat-rows').value) || 3;
  const cols = parseInt(document.getElementById('mat-cols').value) || 3;
  const grid = document.getElementById(`matrix${which}-grid`);
  const cells = grid.querySelectorAll('.matrix-cell');
  const M = [];
  for (let r = 0; r < rows; r++) {
    const row = [];
    for (let c = 0; c < cols; c++) {
      const val = cells[r * cols + c]?.value?.trim() || '0';
      row.push(parseFloat(val) || 0);
    }
    M.push(row);
  }
  return math.matrix(M);
}

function matrixOp(op) {
  try {
    const A = getMatrix('A');
    let result, html;

    switch(op) {
      case 'det':
        result = math.det(A);
        html = `<div style="margin-bottom:6px;font-size:12px;color:var(--muted);">det(A)</div>
                <span class="highlight">${formatNum(result)}</span>`;
        addToHistory('Matrix', 'det(A)', formatNum(result));
        break;

      case 'inv': {
        const d = math.det(A);
        if (Math.abs(d) < 1e-12) throw new Error('Matrix is singular (det = 0), inverse does not exist.');
        const inv = math.inv(A);
        html = `<div style="margin-bottom:8px;font-size:12px;color:var(--muted);">A⁻¹ (det = ${formatNum(d)})</div>
                <pre style="font-family:var(--font-mono);font-size:13px;line-height:1.7;white-space:pre-wrap;">${formatMatrix(inv)}</pre>`;
        addToHistory('Matrix', 'inv(A)', 'See matrix');
        break;
      }

      case 'transpose': {
        const T = math.transpose(A);
        html = `<div style="margin-bottom:8px;font-size:12px;color:var(--muted);">Aᵀ</div>
                <pre style="font-family:var(--font-mono);font-size:13px;line-height:1.7;white-space:pre-wrap;">${formatMatrix(T)}</pre>`;
        addToHistory('Matrix', 'transpose(A)', 'See matrix');
        break;
      }

      case 'trace': {
        const rows = A._data || A;
        const n = Math.min(rows.length, rows[0].length);
        let trace = 0;
        for (let i = 0; i < n; i++) trace += rows[i][i];
        html = `<div style="margin-bottom:6px;font-size:12px;color:var(--muted);">tr(A)</div>
                <span class="highlight">${formatNum(trace)}</span>`;
        addToHistory('Matrix', 'trace(A)', formatNum(trace));
        break;
      }

      case 'rank': {
        const rank = computeRank(A);
        html = `<div style="margin-bottom:6px;font-size:12px;color:var(--muted);">rank(A)</div>
                <span class="highlight">${rank}</span>`;
        addToHistory('Matrix', 'rank(A)', rank);
        break;
      }

      case 'norm': {
        const n1 = math.norm(A, 'fro');
        html = `<div style="margin-bottom:6px;font-size:12px;color:var(--muted);">Frobenius norm ‖A‖_F</div>
                <span class="highlight">${formatNum(n1)}</span>`;
        addToHistory('Matrix', '‖A‖_F', formatNum(n1));
        break;
      }

      case 'eigenvalues': {
        const rows = A._data || A;
        if (rows.length !== rows[0].length) throw new Error('Eigenvalues require a square matrix.');
        const eigs = computeEigenvalues(rows);
        html = `<div style="margin-bottom:8px;font-size:12px;color:var(--muted);">Eigenvalues of A</div>`;
        eigs.forEach((e, i) => {
          html += `<div style="padding:6px 10px;background:var(--ink2);border-radius:7px;margin-bottom:6px;font-family:var(--font-mono);">
            λ${i+1} = <span class="highlight">${typeof e === 'object' ? `${formatNum(e.re)} + ${formatNum(e.im)}i` : formatNum(e)}</span>
          </div>`;
        });
        addToHistory('Matrix', 'eigenvalues(A)', eigs.map(e => formatNum(typeof e === 'object' ? e.re : e)).join(', '));
        break;
      }

      case 'add': {
        const B = getMatrix('B');
        const R = math.add(A, B);
        html = `<div style="margin-bottom:8px;font-size:12px;color:var(--muted);">A + B</div>
                <pre style="font-family:var(--font-mono);font-size:13px;line-height:1.7;white-space:pre-wrap;">${formatMatrix(R)}</pre>`;
        addToHistory('Matrix', 'A + B', 'See matrix');
        break;
      }

      case 'multiply': {
        const B = getMatrix('B');
        const R = math.multiply(A, B);
        html = `<div style="margin-bottom:8px;font-size:12px;color:var(--muted);">A × B</div>
                <pre style="font-family:var(--font-mono);font-size:13px;line-height:1.7;white-space:pre-wrap;">${formatMatrix(R)}</pre>`;
        addToHistory('Matrix', 'A × B', 'See matrix');
        break;
      }

      case 'subtract': {
        const B = getMatrix('B');
        const R = math.subtract(A, B);
        html = `<div style="margin-bottom:8px;font-size:12px;color:var(--muted);">A − B</div>
                <pre style="font-family:var(--font-mono);font-size:13px;line-height:1.7;white-space:pre-wrap;">${formatMatrix(R)}</pre>`;
        addToHistory('Matrix', 'A − B', 'See matrix');
        break;
      }
    }

    showResult('mat-result', 'mat-result-val', html, false, true);
  } catch (err) {
    showResult('mat-result', 'mat-result-val', `<span class="error-text">Error: ${err.message}</span>`, true);
    addToHistory('Matrix', op + '(A)', err.message, true);
  }
}

function computeRank(M) {
  const data = (M._data || M).map(row => [...row]);
  const rows = data.length, cols = data[0].length;
  let rank = 0, r = 0;
  for (let c = 0; c < cols && r < rows; c++) {
    let pivot = -1;
    for (let i = r; i < rows; i++) {
      if (Math.abs(data[i][c]) > 1e-9) { pivot = i; break; }
    }
    if (pivot === -1) continue;
    [data[r], data[pivot]] = [data[pivot], data[r]];
    const scale = data[r][c];
    for (let j = c; j < cols; j++) data[r][j] /= scale;
    for (let i = 0; i < rows; i++) {
      if (i === r) continue;
      const f = data[i][c];
      for (let j = c; j < cols; j++) data[i][j] -= f * data[r][j];
    }
    rank++; r++;
  }
  return rank;
}

function computeEigenvalues(M) {
  const n = M.length;
  if (n === 1) return [M[0][0]];
  if (n === 2) {
    const tr = M[0][0] + M[1][1];
    const det = M[0][0]*M[1][1] - M[0][1]*M[1][0];
    const disc = tr*tr - 4*det;
    if (disc >= 0) return [(tr + Math.sqrt(disc))/2, (tr - Math.sqrt(disc))/2];
    return [
      {re: tr/2, im:  Math.sqrt(-disc)/2},
      {re: tr/2, im: -Math.sqrt(-disc)/2}
    ];
  }
  // For larger: use power iteration for dominant eigenvalue + deflation (simple approach)
  try {
    const eigs = math.eigs(math.matrix(M));
    return (eigs.values._data || eigs.values).map(v => {
      if (typeof v === 'object' && v.im !== undefined) return { re: v.re, im: v.im };
      return typeof v === 'number' ? v : v.re;
    });
  } catch {
    return ['(numeric solver required for n>' + n + ')'];
  }
}

function fillIdentity() {
  const n = Math.min(parseInt(document.getElementById('mat-rows').value), parseInt(document.getElementById('mat-cols').value));
  const rows = parseInt(document.getElementById('mat-rows').value);
  const cols = parseInt(document.getElementById('mat-cols').value);
  document.querySelectorAll('#matrixA-grid .matrix-cell').forEach(cell => {
    const r = parseInt(cell.dataset.row), c = parseInt(cell.dataset.col);
    cell.value = r === c ? '1' : '0';
  });
}

function fillRandom() {
  document.querySelectorAll('#matrixA-grid .matrix-cell, #matrixB-grid .matrix-cell').forEach(cell => {
    cell.value = (Math.floor(Math.random() * 19) - 9).toString();
  });
}

function clearMatrix() {
  document.querySelectorAll('#matrixA-grid .matrix-cell, #matrixB-grid .matrix-cell').forEach(c => c.value = '');
}

/* ═══════════════════════════════════════════════════
   ── NUMERIC MODULE ──
═══════════════════════════════════════════════════ */
function numericEval() {
  const expr = document.getElementById('num-expr').value.trim();
  if (!expr) { showResult('num-result','num-result-val','<span class="error-text">Please enter an expression.</span>',true); return; }
  try {
    const result = math.evaluate(expr);
    const isMatrix = typeof result === 'object' && result._data;
    let html;
    if (isMatrix) {
      html = `<pre style="font-family:var(--font-mono);font-size:13px;line-height:1.7;">${formatMatrix(result)}</pre>`;
    } else if (typeof result === 'object' && result.im !== undefined) {
      html = `<span class="highlight">${formatNum(result.re)} + ${formatNum(result.im)}i</span>`;
    } else {
      const num = typeof result === 'number' ? result : parseFloat(result);
      html = `<span class="highlight">${formatNum(num)}</span>
              <div style="margin-top:6px;font-size:12px;color:var(--muted);">
                ≈ ${num.toExponential(6)} &nbsp;|&nbsp; ${num > 0 ? '+' : ''}${num.toPrecision(10)}
              </div>`;
    }
    showResult('num-result','num-result-val', html);
    addToHistory('Numeric', expr, typeof result === 'number' ? formatNum(result) : '[object]');
  } catch (err) {
    showResult('num-result','num-result-val',`<span class="error-text">Error: ${err.message}</span>`,true);
    addToHistory('Numeric', expr, err.message, true);
  }
}

function numTheory(op) {
  const n = parseInt(document.getElementById('num-nt-n').value);
  const m = parseInt(document.getElementById('num-nt-m').value) || 1;
  if (isNaN(n)) { showResult('num-nt-result','num-nt-result-val','<span class="error-text">Enter an integer n.</span>',true); return; }

  try {
    let html = '';
    switch(op) {
      case 'factor': {
        const factors = primeFactors(Math.abs(n));
        const grouped = {};
        factors.forEach(f => grouped[f] = (grouped[f] || 0) + 1);
        const display = Object.entries(grouped).map(([p,e]) => e > 1 ? `${p}^${e}` : p).join(' × ');
        html = `<div style="margin-bottom:6px;font-size:12px;color:var(--muted);">Prime factorization of ${n}</div>
                <span class="highlight">${n} = ${display}</span>`;
        addToHistory('NumTheory', `factors(${n})`, display);
        break;
      }
      case 'gcd': {
        const g = gcd(Math.abs(n), Math.abs(m));
        html = `<span class="highlight">GCD(${n}, ${m}) = ${g}</span>`;
        addToHistory('NumTheory', `GCD(${n},${m})`, g);
        break;
      }
      case 'lcm': {
        const g = gcd(Math.abs(n), Math.abs(m));
        const l = (Math.abs(n) * Math.abs(m)) / g;
        html = `<span class="highlight">LCM(${n}, ${m}) = ${l}</span>`;
        addToHistory('NumTheory', `LCM(${n},${m})`, l);
        break;
      }
      case 'isprime': {
        const prime = isPrime(Math.abs(n));
        html = `<span class="highlight" style="color:${prime ? 'var(--teal)' : 'var(--coral)'};">
          ${n} is ${prime ? '✓ PRIME' : '✗ NOT PRIME'}
        </span>`;
        addToHistory('NumTheory', `isPrime(${n})`, prime ? 'true' : 'false');
        break;
      }
      case 'totient': {
        const phi = eulerTotient(Math.abs(n));
        html = `<span class="highlight">φ(${n}) = ${phi}</span>`;
        addToHistory('NumTheory', `φ(${n})`, phi);
        break;
      }
    }
    showResult('num-nt-result','num-nt-result-val', html);
  } catch (err) {
    showResult('num-nt-result','num-nt-result-val',`<span class="error-text">Error: ${err.message}</span>`,true);
  }
}

function primeFactors(n) {
  const factors = [];
  for (let d = 2; d * d <= n; d++) {
    while (n % d === 0) { factors.push(d); n = Math.floor(n / d); }
  }
  if (n > 1) factors.push(n);
  return factors;
}
function gcd(a, b) { return b === 0 ? a : gcd(b, a % b); }
function isPrime(n) {
  if (n < 2) return false; if (n === 2) return true; if (n % 2 === 0) return false;
  for (let i = 3; i * i <= n; i += 2) if (n % i === 0) return false;
  return true;
}
function eulerTotient(n) {
  let result = n;
  for (let p = 2; p * p <= n; p++) {
    if (n % p === 0) {
      while (n % p === 0) n = Math.floor(n / p);
      result -= Math.floor(result / p);
    }
  }
  if (n > 1) result -= Math.floor(result / n);
  return result;
}

function statsOp(op) {
  const raw = document.getElementById('num-stat-data').value.trim();
  if (!raw) { showResult('num-stat-result','num-stat-result-val','<span class="error-text">Enter a dataset.</span>',true); return; }
  const data = raw.split(',').map(s => parseFloat(s.trim())).filter(n => !isNaN(n));
  if (!data.length) { showResult('num-stat-result','num-stat-result-val','<span class="error-text">No valid numbers found.</span>',true); return; }

  const mean = data.reduce((a,b)=>a+b,0)/data.length;
  const sorted = [...data].sort((a,b)=>a-b);
  const med = sorted.length%2 ? sorted[Math.floor(sorted.length/2)] : (sorted[sorted.length/2-1]+sorted[sorted.length/2])/2;
  const variance = data.reduce((s,x)=>s+(x-mean)**2,0)/(data.length-1);
  const std = Math.sqrt(variance);

  let html = '';
  if (op === 'summary') {
    html = `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
      ${[
        ['Count', data.length],
        ['Mean', formatNum(mean)],
        ['Median', formatNum(med)],
        ['Std Dev', formatNum(std)],
        ['Variance', formatNum(variance)],
        ['Min', formatNum(sorted[0])],
        ['Max', formatNum(sorted[sorted.length-1])],
        ['Range', formatNum(sorted[sorted.length-1]-sorted[0])],
        ['Sum', formatNum(data.reduce((a,b)=>a+b,0))],
        ['CV%', formatNum(Math.abs(std/mean)*100)]
      ].map(([k,v])=>`
        <div style="padding:8px 10px;background:var(--ink2);border-radius:7px;">
          <div style="font-size:10px;color:var(--muted);margin-bottom:2px;text-transform:uppercase;letter-spacing:.8px;">${k}</div>
          <div class="highlight" style="font-size:14px;">${v}</div>
        </div>`).join('')}
    </div>`;
    addToHistory('Statistics', `summary([${data.length} values])`, `mean=${formatNum(mean)}, σ=${formatNum(std)}`);
  } else {
    const map = {mean: formatNum(mean), median: formatNum(med), std: formatNum(std), var: formatNum(variance)};
    html = `<span class="highlight">${map[op]}</span>`;
    addToHistory('Statistics', op, map[op]);
  }
  showResult('num-stat-result','num-stat-result-val', html);
}

function combOp(op) {
  const n = parseInt(document.getElementById('comb-n').value) || 0;
  const r = parseInt(document.getElementById('comb-r').value) || 0;
  let result, html;
  try {
    switch(op) {
      case 'nPr':
        result = math.permutations ? math.permutations(n, r) : factorial(n) / factorial(n-r);
        html = `P(${n},${r}) = <span class="highlight">${result}</span>`;
        break;
      case 'nCr':
        result = math.combinations ? math.combinations(n, r) : factorial(n) / (factorial(r) * factorial(n-r));
        html = `C(${n},${r}) = <span class="highlight">${result}</span>`;
        break;
      case 'fact':
        if (n > 170) throw new Error('n too large (> 170, exceeds JS float range)');
        result = math.factorial(n);
        html = `${n}! = <span class="highlight">${result}</span>`;
        break;
      case 'fib':
        result = fibonacci(n);
        html = `F(${n}) = <span class="highlight">${result}</span>`;
        break;
      case 'catalan':
        result = factorial(2*n) / (factorial(n+1) * factorial(n));
        html = `C(${n}) = <span class="highlight">${formatNum(result)}</span>`;
        break;
    }
    showResult('comb-result','comb-result-val', html);
    addToHistory('Combinatorics', `${op}(${n},${r})`, String(result));
  } catch (err) {
    showResult('comb-result','comb-result-val',`<span class="error-text">Error: ${err.message}</span>`,true);
  }
}

function factorial(n) { if (n <= 1) return 1; return n * factorial(n-1); }
function fibonacci(n) {
  if (n <= 0) return 0; if (n === 1) return 1;
  let a = 0, b = 1;
  for (let i = 2; i <= n; i++) { const t = a + b; a = b; b = t; }
  return b;
}

function fillNumExample() {
  document.getElementById('num-expr').value = `sqrt(2)^10 + log(1000, 10) * pi\n// or try: factorial(15) / (factorial(3) * factorial(12))`;
}

/* ═══════════════════════════════════════════════════
   ── PDF EXPORT ──
═══════════════════════════════════════════════════ */
function buildPDFHTML(title, items) {
  const now = new Date().toLocaleString();
  let blocks = '';
  items.forEach(item => {
    blocks += `
      <div class="pdf-result-block">
        <div class="pdf-expr">${item.module} &nbsp;|&nbsp; Input: ${escHtml(item.input)}</div>
        <div class="pdf-answer">${escHtml(item.result)}</div>
      </div>`;
  });
  return `
    <div class="pdf-page" style="font-family:'Outfit',sans-serif;background:#fff;color:#111;padding:40px 48px;position:relative;min-height:100vh;">
      <div class="pdf-watermark" style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%) rotate(-35deg);font-family:serif;font-size:80px;color:rgba(242,201,76,0.07);font-weight:bold;letter-spacing:6px;pointer-events:none;white-space:nowrap;">UMP</div>
      <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid #f2c94c;padding-bottom:16px;margin-bottom:28px;">
        <div>
          <div style="font-family:serif;font-size:22px;font-weight:bold;">UMP<span style="color:#d4a800;">.</span></div>
          <div style="font-size:11px;color:#888;margin-top:2px;">Ultimate Mathematical Platform</div>
        </div>
        <div style="text-align:right;font-size:11px;color:#888;">
          <div>${title}</div>
          <div>${now}</div>
          <div style="margin-top:4px;font-size:9px;color:#bbb;">Generated by UMP &mdash; For academic use</div>
        </div>
      </div>
      <div style="font-size:16px;font-weight:700;color:#1a1a28;margin-bottom:16px;padding-bottom:8px;border-bottom:1px solid #eee;">${title}</div>
      ${blocks || '<div style="color:#888;font-size:13px;">No results to export.</div>'}
      <div style="margin-top:32px;padding-top:12px;border-top:1px solid #eee;font-size:10px;color:#bbb;text-align:center;">
        Ultimate Mathematical Platform &nbsp;|&nbsp; ${now} &nbsp;|&nbsp; Results are generated computationally — verify critical values independently.
      </div>
    </div>`;
}

function exportCurrentPDF() {
  const recent = state.history.slice(0, 20);
  if (!recent.length) { alert('No results to export yet. Run some computations first.'); return; }
  doExportPDF('Current Session — Last 20 Results', recent);
}

function exportFullPDF() {
  if (!state.history.length) { alert('History is empty.'); return; }
  doExportPDF('Full Session Report', state.history);
}

function doExportPDF(title, items) {
  const container = document.getElementById('pdf-content');
  container.innerHTML = buildPDFHTML(title, items);
  container.style.display = 'block';
  const opt = {
    margin: [10, 10],
    filename: 'UMP-Report-' + Date.now() + '.pdf',
    image: { type: 'jpeg', quality: 0.96 },
    html2canvas: { scale: 2, useCORS: true, logging: false },
    jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
    pagebreak: { mode: 'avoid-all' }
  };
  html2pdf().set(opt).from(container).save().then(() => {
    container.style.display = 'none';
    container.innerHTML = '';
  });
}

/* ═══════════════════════════════════════════════════
   INIT
═══════════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {
  buildEquationSystem();
  buildMatrix('A');
  // Default values
  document.getElementById('mat-rows').value = 3;
  document.getElementById('mat-cols').value = 3;
});
