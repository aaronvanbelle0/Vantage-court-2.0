/* North West Athletic Courts - lead attribution capture
 *
 * Records how a visitor arrived and carries it through to the contact form,
 * so a lead in the CRM can be tied back to the campaign that paid for it.
 *
 * First-touch, per session: the first set of attribution params seen wins and
 * is kept in sessionStorage. That matters because someone can land on
 * /resurfacing.html from an ad and only reach the form on the home page two
 * clicks later - without this the query string is long gone by then.
 *
 * Requires the Google Ads final-URL suffix to carry the campaign id:
 *   utm_source=google&utm_medium=cpc&utm_campaign={campaignid}
 *   &utm_content={adgroupid}&utm_term={keyword}
 * ({campaignid} resolves to the numeric id the CRM joins ad spend on.
 *  gclid is appended automatically by auto-tagging.)
 */
(function () {
  var KEY = 'nwsc_attr';
  var PARAMS = ['gclid', 'wbraid', 'gbraid', 'msclkid',
                'utm_source', 'utm_medium', 'utm_campaign',
                'utm_term', 'utm_content'];

  function read() {
    try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); }
    catch (e) { return null; }
  }

  function save(o) {
    try { sessionStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {}
  }

  function capture() {
    var stored = read();
    if (stored) return stored;          // first touch already recorded

    var q, found = {}, any = false;
    try { q = new URLSearchParams(window.location.search); } catch (e) { return null; }

    PARAMS.forEach(function (p) {
      var v = q.get(p);
      if (v) { found[p] = v.slice(0, 300); any = true; }
    });

    var ext = document.referrer &&
              document.referrer.indexOf(window.location.host) === -1;

    // record paid/tagged arrivals, and also plain organic/referral first touches
    if (!any && !ext) return null;

    found.landing_page = (window.location.pathname + window.location.search).slice(0, 300);
    found.referrer = (document.referrer || '').slice(0, 300);
    var ai = aiSource(found.referrer, found.utm_source);
    if (ai) {
      found.ai_source = ai;
      if (typeof gtag === 'function') {
        gtag('event', 'ai_referral', { ai_source: ai, landing_page: found.landing_page });
      }
    }
    save(found);
    return found;
  }

  /* AI assistant referrals.
   *
   * Visitors sent by ChatGPT, Perplexity, Copilot, Gemini, Claude and similar
   * tools are tagged as ai_source on the lead (hidden form field) and as an
   * `ai_referral` GA4 event, so the monthly SEO / AI visibility report can show
   * how many visits and leads AI answers produce. ChatGPT also appends
   * utm_source=chatgpt.com to links it cites, so the utm value is checked too.
   */
  var AI_HOSTS = [
    ['chatgpt.com', 'ChatGPT'], ['chat.openai.com', 'ChatGPT'], ['openai.com', 'ChatGPT'],
    ['perplexity.ai', 'Perplexity'], ['copilot.microsoft.com', 'Copilot'],
    ['gemini.google.com', 'Gemini'], ['bard.google.com', 'Gemini'],
    ['claude.ai', 'Claude'], ['you.com', 'You.com'], ['phind.com', 'Phind'],
    ['meta.ai', 'Meta AI'], ['grok.com', 'Grok'], ['deepseek.com', 'DeepSeek']
  ];

  function aiSource(referrer, utmSource) {
    var hay = [];
    try { if (referrer) hay.push(new URL(referrer).hostname.toLowerCase()); } catch (e) {}
    if (utmSource) hay.push(String(utmSource).toLowerCase());
    for (var i = 0; i < hay.length; i++) {
      for (var j = 0; j < AI_HOSTS.length; j++) {
        var h = AI_HOSTS[j][0];
        if (hay[i] === h || hay[i].slice(-(h.length + 1)) === '.' + h) return AI_HOSTS[j][1];
      }
    }
    return '';
  }

  // Every form that should carry attribution is marked `data-attribution`.
  // There is more than one now (the hero form and the full contact form, plus
  // the calculator's "email me this estimate" capture), so fill them all —
  // targeting a single #contact-form id would silently drop the others.
  function fill(attr) {
    if (!attr) return;
    var forms = document.querySelectorAll('form[data-attribution]');
    Array.prototype.forEach.call(forms, function (form) {
      Object.keys(attr).forEach(function (k) {
        var el = form.querySelector('input[name="' + k + '"]');
        if (el && !el.value) el.value = attr[k];
      });
    });
  }

  var attr = capture();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { fill(read() || attr); });
  } else {
    fill(read() || attr);
  }

  /* Click-to-call tracking.
   *
   * Google Ads already counts "Calls from ads" — but that only fires when
   * someone taps the call asset in the ad itself. Anyone who clicks through to
   * the site and then dials the number on the page is invisible, and that is
   * how most of our phone leads actually arrive (8 of 17 in the last 30 days
   * came by phone while Ads recorded 2). Smart Bidding cannot optimise toward
   * outcomes it never sees, so those calls need to reach it as an event.
   *
   * Fires on every tel: link on every page — the header, the hero, the sticky
   * mobile bar, the footer, and the calculator panel.
   */
  function trackCalls() {
    var links = document.querySelectorAll('a[href^="tel:"]');
    Array.prototype.forEach.call(links, function (a) {
      a.addEventListener('click', function () {
        if (typeof gtag !== 'function') return;
        gtag('event', 'phone_call_click', {
          event_category: 'Contact',
          event_label: location.pathname
        });
        gtag('event', 'conversion', { send_to: 'AW-18189266712' });
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', trackCalls);
  } else {
    trackCalls();
  }
})();
