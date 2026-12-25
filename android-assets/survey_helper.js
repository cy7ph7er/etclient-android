/**
 * Unofficial EtLab — Strictly Local Survey Helper Script
 * Runs ONLY inside the isolated Android SurveyActivity WebView.
 * Never transmits any data, ratings, or page content anywhere.
 */
(function () {
  if (window.__etClientSurveyHelperInstalled) {
    if (window.__etClientSurveyHelper && typeof window.__etClientSurveyHelper.scan === 'function') {
      window.__etClientSurveyHelper.scan();
    }
    return;
  }
  window.__etClientSurveyHelperInstalled = true;

  var STYLE_ID = 'etclient-survey-responsive-css';
  var NEGATIVE_RE =
    /\b(not|never|hardly|rarely|seldom|poor|worst|least|lack|lacks|lacking|difficult|difficulty|dissatisf|disagree|unfair|confusing|confused|slow|delay|delayed|absent|skip|skipping|unable|fail|failed|too\s+fast|too\s+slow|too\s+much|too\s+little|boring|ineffective|irrelevant|inadequate|bias|biased|partial|strict\s+unfair|harsh|rude|late|irregular|unprepared|disorganized|unclear|unhelpful)\b/i;

  var SKIPPED_CLASS = 'etclient-amber-warn';

  function injectResponsiveCss() {
    if (document.getElementById(STYLE_ID)) return;
    var style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = [
      'html, body { max-width: 100vw !important; overflow-x: hidden !important; -webkit-text-size-adjust: 100%; }',
      'body { box-sizing: border-box !important; }',
      '*, *::before, *::after { box-sizing: border-box; }',
      'form, .container, .content, .wrapper, .survey-container, main { max-width: 100% !important; width: auto !important; }',
      'table { max-width: 100% !important; font-size: 13px !important; }',
      '.etclient-table-scroll { width: 100% !important; overflow-x: auto !important; -webkit-overflow-scrolling: touch; margin: 6px 0; border-radius: 10px; }',
      'input[type="radio"], input[type="checkbox"] { min-width: 20px; min-height: 20px; transform: scale(1.12); margin: 4px 6px 4px 2px; vertical-align: middle; accent-color: #737373; }',
      'select, textarea, input[type="text"] { max-width: 100% !important; min-height: 40px; font-size: 15px !important; }',
      'textarea { width: 100% !important; min-height: 76px; padding: 8px !important; border-radius: 10px !important; }',
      'button, input[type="submit"], input[type="button"] { min-height: 40px; touch-action: manipulation; }',
      '.' + SKIPPED_CLASS + ' { outline: 2px solid #d97706 !important; background-color: rgba(245, 158, 11, 0.16) !important; border-radius: 10px !important; scroll-margin-top: 84px; }',
      '.etclient-amber-tag { display: inline-block; margin: 4px 0 2px; padding: 3px 8px; border-radius: 999px; font-size: 11px; font-weight: 700; color: #92400e; background: rgba(245, 158, 11, 0.28); border: 1px solid rgba(217, 119, 6, 0.45); }',
    ].join('\n');
    (document.head || document.documentElement).appendChild(style);
  }

  function wrapWideTables() {
    var tables = document.querySelectorAll('table');
    for (var i = 0; i < tables.length; i++) {
      var t = tables[i];
      if (t.parentElement && t.parentElement.classList.contains('etclient-table-scroll')) continue;
      if (t.scrollWidth > window.innerWidth - 24 || t.rows.length > 0 && t.rows[0].cells.length >= 4) {
        var wrapper = document.createElement('div');
        wrapper.className = 'etclient-table-scroll';
        if (t.parentNode) {
          t.parentNode.insertBefore(wrapper, t);
          wrapper.appendChild(t);
        }
      }
    }
  }

  function cleanText(s) {
    return String(s || '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function getOptionLabel(input) {
    if (!input) return '';
    if (input.id) {
      var lbl = document.querySelector('label[for="' + CSS.escape(input.id) + '"]');
      if (lbl && cleanText(lbl.textContent)) return cleanText(lbl.textContent);
    }
    var parentLabel = input.closest('label');
    if (parentLabel && cleanText(parentLabel.textContent)) return cleanText(parentLabel.textContent);

    var parentTd = input.closest('td, th, li, div');
    if (parentTd) {
      var txt = cleanText(parentTd.textContent);
      if (txt && txt.length <= 64) return txt;
      // Check classic table header alignment (column index -> thead/first tr th)
      if (parentTd.tagName === 'TD' && parentTd.parentElement) {
        var cellIdx = Array.prototype.indexOf.call(parentTd.parentElement.children, parentTd);
        var tbl = parentTd.closest('table');
        if (tbl && cellIdx >= 0) {
          var headerRow = tbl.querySelector('thead tr') || tbl.querySelector('tr');
          if (headerRow && headerRow.children[cellIdx]) {
            var hTxt = cleanText(headerRow.children[cellIdx].textContent);
            if (hTxt && hTxt.length <= 48) return hTxt;
          }
        }
      }
    }
    return cleanText(input.getAttribute('aria-label') || input.value || '');
  }

  function getQuestionText(groupEl) {
    if (!groupEl) return '';
    var row = groupEl.closest('tr, fieldset, .question, .form-group, li, [role="radiogroup"]') || groupEl.parentElement;
    if (!row) return '';
    if (row.tagName === 'TR') {
      var tds = row.querySelectorAll('td, th');
      var best = '';
      for (var i = 0; i < tds.length; i++) {
        if (tds[i].querySelector('input[type="radio"], select, textarea')) continue;
        var t = cleanText(tds[i].textContent);
        if (t.length > best.length) best = t;
      }
      if (best) return best;
    }
    var legend = row.querySelector('legend, label.question, .question-text, h3, h4, p');
    if (legend && cleanText(legend.textContent)) return cleanText(legend.textContent);
    return cleanText(row.textContent).slice(0, 220);
  }

  function isReversedQuestion(text) {
    return NEGATIVE_RE.test(cleanText(text));
  }

  function clearAmberWarnings() {
    var old = document.querySelectorAll('.' + SKIPPED_CLASS);
    for (var i = 0; i < old.length; i++) old[i].classList.remove(SKIPPED_CLASS);
    var tags = document.querySelectorAll('.etclient-amber-tag');
    for (var j = 0; j < tags.length; j++) tags[j].remove();
  }

  function flagAmber(el, msg) {
    if (!el) return;
    el.classList.add(SKIPPED_CLASS);
    var existing = el.querySelector('.etclient-amber-tag');
    if (!existing) {
      var tag = document.createElement('div');
      tag.className = 'etclient-amber-tag';
      tag.textContent = msg;
      el.insertBefore(tag, el.firstChild);
    }
  }

  function discoverGroups() {
    var groups = [];
    var seenNames = {};

    // 1. Standard radio groups
    var radios = document.querySelectorAll('input[type="radio"]');
    for (var i = 0; i < radios.length; i++) {
      var r = radios[i];
      if (r.disabled) continue;
      var name = r.name || ('__unnamed_' + i);
      if (!seenNames[name]) {
        seenNames[name] = [];
        groups.push({ kind: 'radio', name: name, items: seenNames[name] });
      }
      seenNames[name].push(r);
    }

    // 2. Classic <select> dropdowns
    var selects = document.querySelectorAll('select');
    for (var j = 0; j < selects.length; j++) {
      var sel = selects[j];
      if (sel.disabled) continue;
      var opts = [];
      for (var k = 0; k < sel.options.length; k++) {
        var o = sel.options[k];
        if (!o.value && /select|choose/i.test(cleanText(o.text))) continue;
        if (cleanText(o.text)) opts.push(cleanText(o.text));
      }
      if (opts.length >= 2) {
        groups.push({ kind: 'select', el: sel, optionLabels: opts });
      }
    }

    // 3. SPA ARIA radiogroups (button/div role="radio")
    var roleGroups = document.querySelectorAll('[role="radiogroup"]');
    for (var m = 0; m < roleGroups.length; m++) {
      var rg = roleGroups[m];
      var btns = rg.querySelectorAll('[role="radio"]');
      if (btns.length >= 2) {
        groups.push({ kind: 'aria', el: rg, items: Array.prototype.slice.call(btns) });
      }
    }

    return groups;
  }

  function scan() {
    injectResponsiveCss();
    wrapWideTables();

    var groups = discoverGroups();
    var optionSet = [];
    var seenLabels = {};

    for (var i = 0; i < groups.length; i++) {
      var g = groups[i];
      var labels = [];
      if (g.kind === 'radio') {
        for (var r = 0; r < g.items.length; r++) {
          labels.push(getOptionLabel(g.items[r]));
        }
      } else if (g.kind === 'select') {
        labels = g.optionLabels;
      } else if (g.kind === 'aria') {
        for (var b = 0; b < g.items.length; b++) {
          labels.push(cleanText(g.items[b].getAttribute('aria-label') || g.items[b].textContent));
        }
      }
      for (var l = 0; l < labels.length; l++) {
        var lbl = cleanText(labels[l]);
        if (!lbl || lbl.length > 48) continue;
        var key = lbl.toLowerCase();
        if (!seenLabels[key]) {
          seenLabels[key] = true;
          optionSet.push(lbl);
        }
      }
    }

    var textareas = document.querySelectorAll('textarea');
    var requiredTextareas = 0;
    for (var t = 0; t < textareas.length; t++) {
      if (textareas[t].required || textareas[t].getAttribute('aria-required') === 'true') {
        requiredTextareas++;
      }
    }

    var headingEl = document.querySelector('h1, h2, h3, .teacher-name, .faculty-name, [data-teacher]');
    var teacherHint = headingEl ? cleanText(headingEl.textContent).slice(0, 80) : '';

    var payload = {
      type: 'scan',
      questionCount: groups.length,
      options: optionSet,
      requiredTextareas: requiredTextareas,
      teacherHint: teacherHint,
      url: location.href,
    };
    if (window.EtClientBridge && window.EtClientBridge.onHelperEvent) {
      window.EtClientBridge.onHelperEvent(JSON.stringify(payload));
    }
    return payload;
  }

  function applyQuickFill(chosenLabel) {
    injectResponsiveCss();
    wrapWideTables();
    clearAmberWarnings();

    var target = cleanText(chosenLabel).toLowerCase();
    var groups = discoverGroups();
    var filledCount = 0;
    var skippedCount = 0;
    var emptyReqComments = 0;

    for (var i = 0; i < groups.length; i++) {
      var g = groups[i];
      var container =
        g.kind === 'radio'
          ? (g.items[0].closest('tr, fieldset, .question, .form-group, li') || g.items[0].parentElement)
          : (g.el.closest('tr, fieldset, .question, .form-group, li') || g.el);
      var qText = getQuestionText(g.kind === 'radio' ? g.items[0] : g.el);

      if (isReversedQuestion(qText)) {
        flagAmber(container, 'Skipped (reversed/negative wording) — answer manually');
        skippedCount++;
        continue;
      }

      var matched = false;
      if (g.kind === 'radio') {
        for (var r = 0; r < g.items.length; r++) {
          var lbl = getOptionLabel(g.items[r]).toLowerCase();
          if (lbl && (lbl === target || lbl.indexOf(target) !== -1 || target.indexOf(lbl) !== -1)) {
            g.items[r].checked = true;
            g.items[r].dispatchEvent(new Event('input', { bubbles: true }));
            g.items[r].dispatchEvent(new Event('change', { bubbles: true }));
            g.items[r].click();
            matched = true;
            break;
          }
        }
      } else if (g.kind === 'select') {
        for (var s = 0; s < g.el.options.length; s++) {
          var optTxt = cleanText(g.el.options[s].text).toLowerCase();
          if (optTxt && (optTxt === target || optTxt.indexOf(target) !== -1 || target.indexOf(optTxt) !== -1)) {
            g.el.selectedIndex = s;
            g.el.dispatchEvent(new Event('input', { bubbles: true }));
            g.el.dispatchEvent(new Event('change', { bubbles: true }));
            matched = true;
            break;
          }
        }
      } else if (g.kind === 'aria') {
        for (var a = 0; a < g.items.length; a++) {
          var aTxt = cleanText(g.items[a].getAttribute('aria-label') || g.items[a].textContent).toLowerCase();
          if (aTxt && (aTxt === target || aTxt.indexOf(target) !== -1 || target.indexOf(aTxt) !== -1)) {
            g.items[a].click();
            matched = true;
            break;
          }
        }
      }

      if (matched) {
        filledCount++;
      } else {
        flagAmber(container, 'No matching option — answer manually');
        skippedCount++;
      }
    }

    // Check required empty comment boxes
    var textareas = document.querySelectorAll('textarea');
    for (var t = 0; t < textareas.length; t++) {
      var ta = textareas[t];
      var isReq = ta.required || ta.getAttribute('aria-required') === 'true' || /\*/.test((ta.closest('label, .form-group, tr') || {}).textContent || '');
      if (isReq && !cleanText(ta.value)) {
        flagAmber(ta.parentElement || ta, 'Required comment empty — please write your feedback');
        emptyReqComments++;
      }
    }

    var firstWarn = document.querySelector('.' + SKIPPED_CLASS);
    if (firstWarn && typeof firstWarn.scrollIntoView === 'function') {
      firstWarn.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    var res = {
      type: 'filled',
      filledCount: filledCount,
      skippedCount: skippedCount,
      emptyRequiredComments: emptyReqComments,
      chosenLabel: chosenLabel,
    };
    if (window.EtClientBridge && window.EtClientBridge.onHelperEvent) {
      window.EtClientBridge.onHelperEvent(JSON.stringify(res));
    }
    return res;
  }

  function clickSubmit() {
    var btns = document.querySelectorAll('button[type="submit"], input[type="submit"], button');
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i];
      if (b.disabled) continue;
      var txt = cleanText(b.value || b.textContent || b.getAttribute('aria-label') || '');
      if (/\b(pay|checkout|fee|buy)\b/i.test(txt)) continue;
      if (b.type === 'submit' || /\b(submit|save\s*&\s*next|save\s+survey|complete|finish)\b/i.test(txt)) {
        b.click();
        if (window.EtClientBridge && window.EtClientBridge.onHelperEvent) {
          window.EtClientBridge.onHelperEvent(JSON.stringify({ type: 'submitted', label: txt || 'Submit' }));
        }
        return true;
      }
    }
    if (window.EtClientBridge && window.EtClientBridge.onHelperEvent) {
      window.EtClientBridge.onHelperEvent(JSON.stringify({ type: 'submit_not_found' }));
    }
    return false;
  }

  // Intercept accidental payment-related link clicks inside survey WebView too
  document.addEventListener(
    'click',
    function (ev) {
      var target = ev.target && ev.target.closest ? ev.target.closest('a, button, input[type="submit"]') : null;
      if (!target) return;
      var href = target.getAttribute && (target.getAttribute('href') || '');
      var label = cleanText(target.textContent || target.value || '');
      if (/\b(pay\s*now|proceed\s*to\s*pay|pay\s*online|checkout|razorpay|billdesk|ccavenue|easebuzz|paytm|cashfree|upi:\/\/)\b/i.test(href + ' ' + label)) {
        ev.preventDefault();
        ev.stopPropagation();
        if (window.EtClientBridge && window.EtClientBridge.onPaymentBlocked) {
          window.EtClientBridge.onPaymentBlocked(href || label);
        }
      }
    },
    true
  );

  // Observe dynamic SPA renders
  var debounce = null;
  var mo = new MutationObserver(function () {
    if (debounce) clearTimeout(debounce);
    debounce = setTimeout(function () {
      injectResponsiveCss();
      wrapWideTables();
      scan();
    }, 650);
  });
  if (document.body) {
    mo.observe(document.body, { childList: true, subtree: true });
  }

  window.__etClientSurveyHelper = {
    scan: scan,
    applyQuickFill: applyQuickFill,
    clearWarnings: clearAmberWarnings,
    clickSubmit: clickSubmit,
  };

  injectResponsiveCss();
  wrapWideTables();
  setTimeout(scan, 400);
})();
