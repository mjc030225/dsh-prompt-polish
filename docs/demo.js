/* Static demo of the plugin's interface: theme, UI language, and the three states. */
(function () {
  var SAMPLES = {
    en: {
      draft: 'make a page for my dsh plugin',
      labels: {
        idle: 'Polish',
        busy: 'Polishing…',
        done: 'Polished',
        variantsTitle: 'Pick a rewrite',
        questionsTitle: 'Answer these and the rewrite gets precise',
        other: 'Other…',
        continueLabel: 'Polish with these answers',
        placeholder: 'Type your own answer…'
      },
      variants: [
        'Build a static demo site for a DeepSeek Harness plugin. Produce three pages: an overview of what the button does, one page showing the multi-rewrite chooser, one showing the clarifying questions. Plain HTML and CSS, no build step, readable in light and dark themes.',
        'Create a single-page walkthrough for a DSH plugin: one screen that switches between the idle button, the rewrite chooser, and the clarifying questions. Self-contained HTML, CSS, and vanilla JS, no network requests.',
        'Write a three-page product demo for the Prompt polish DSH plugin aimed at people browsing the repository, not at plugin developers: what the button is, what the three outcomes look like, and how to install it.'
      ],
      questions: [
        {
          q: 'What should the demo page cover?',
          options: ['Every state on one page', 'One page per state', 'Overview only']
        },
        {
          q: 'Which stack should it use?',
          options: ['Plain HTML + CSS', 'React + Vite']
        }
      ]
    },
    zh: {
      draft: '给我这个 dsh 插件做个页面',
      labels: {
        idle: '润色',
        busy: '润色中…',
        done: '已润色',
        variantsTitle: '挑一条更合适的写法',
        questionsTitle: '回答这几个问题，改写才能更准',
        other: '其他…',
        continueLabel: '按这些回答重新润色',
        placeholder: '自己写一个答案…'
      },
      variants: [
        '为 DeepSeek Harness 插件做一个静态演示站：三页，一页说明按钮做什么，一页展示多条改写时如何挑选，一页展示反问时的选项卡片。用纯 HTML + CSS，不需要构建，明暗主题下都要能读。',
        '做一个单页走查：在同一屏里切换「待命按钮」「多条候选」「反问」三种状态，用自带依赖的 HTML、CSS 和原生 JS 实现，不发起任何网络请求。',
        '给 Prompt polish 插件写一组面向仓库访客的产品演示页：按钮是什么、三种结果长什么样、怎么安装。'
      ],
      questions: [
        {
          q: '演示页要覆盖到什么程度？',
          options: ['三种状态放一页', '每种状态一页', '只要总览']
        },
        {
          q: '用什么技术栈？',
          options: ['纯 HTML + CSS', 'React + Vite']
        }
      ]
    }
  };

  // ?theme=dark / ?lang=zh deep-links win, then the saved choice, then the OS.
  var params = new URLSearchParams(window.location.search);
  var forcedTheme = params.get('theme');
  var forcedLang = params.get('lang');
  var lang = forcedLang === 'zh' || forcedLang === 'en'
    ? forcedLang
    : localStorage.getItem('dpp-lang') === 'zh' ? 'zh' : 'en';
  var theme = forcedTheme === 'light' || forcedTheme === 'dark' ? forcedTheme : localStorage.getItem('dpp-theme');
  if (theme !== 'light' && theme !== 'dark') {
    theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (key) {
      if (key === 'text') node.textContent = attrs[key];
      else node.setAttribute(key, attrs[key]);
    });
    (children || []).forEach(function (child) { if (child) node.appendChild(child); });
    return node;
  }

  function applyTheme() {
    document.documentElement.dataset.theme = theme;
    document.querySelectorAll('[data-action="theme"]').forEach(function (button) {
      button.textContent = theme === 'dark' ? '☾' : '☀';
      button.setAttribute('aria-label', theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
    });
  }

  function applyLabels() {
    var labels = SAMPLES[lang].labels;
    document.querySelectorAll('[data-label]').forEach(function (node) {
      var key = node.getAttribute('data-label');
      if (labels[key] !== undefined) node.textContent = labels[key];
    });
    document.querySelectorAll('[data-draft]').forEach(function (node) {
      node.textContent = SAMPLES[lang].draft;
    });
    document.querySelectorAll('[data-action="lang"]').forEach(function (button) {
      button.setAttribute('aria-pressed', button.getAttribute('data-lang') === lang ? 'true' : 'false');
    });
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  }

  function buildVariants() {
    var list = el('ul', { class: 'rows' });
    SAMPLES[lang].variants.forEach(function (text, index) {
      list.appendChild(el('li', null, [
        el('button', { class: 'row', type: 'button', title: text }, [
          el('span', { class: 'idx', text: String(index + 1) }),
          el('span', { class: 'txt', text: text })
        ])
      ]));
    });
    return list;
  }

  function buildQuestions() {
    var labels = SAMPLES[lang].labels;
    var list = el('ul', { class: 'qs' });
    SAMPLES[lang].questions.forEach(function (entry) {
      var options = el('div', { class: 'opts' });
      entry.options.forEach(function (option, index) {
        options.appendChild(el('button', {
          class: 'chip',
          type: 'button',
          'aria-pressed': index === 0 ? 'true' : 'false',
          text: option
        }));
      });
      options.appendChild(el('button', { class: 'chip', type: 'button', 'aria-pressed': 'false', text: labels.other }));
      list.appendChild(el('li', null, [
        el('p', { class: 'q', text: entry.q }),
        options
      ]));
    });
    var actions = el('div', { class: 'actions' }, [
      el('button', { class: 'primary', type: 'button', text: labels.continueLabel })
    ]);
    return el('div', null, [list, actions]);
  }

  function renderCard(state) {
    var labels = SAMPLES[lang].labels;
    var card = document.querySelector('[data-card]');
    if (!card) return;
    if (state === 'idle') { card.hidden = true; card.replaceChildren(); return; }
    card.hidden = false;
    var title = state === 'variants' ? labels.variantsTitle : labels.questionsTitle;
    var close = el('button', { class: 'close', type: 'button', 'aria-label': 'Dismiss', text: '×' });
    var head = el('div', { class: 'card-head' }, [el('span', { class: 'card-title', text: title }), close]);
    card.replaceChildren(head, state === 'variants' ? buildVariants() : buildQuestions());
  }

  function applyState(state) {
    renderCard(state);
    document.querySelectorAll('[data-action="state"]').forEach(function (button) {
      button.setAttribute('aria-pressed', button.getAttribute('data-state') === state ? 'true' : 'false');
    });
  }

  function currentState() {
    var fixed = document.body.getAttribute('data-state');
    if (fixed) return fixed;
    var pressed = document.querySelector('[data-action="state"][aria-pressed="true"]');
    return pressed ? pressed.getAttribute('data-state') : 'idle';
  }

  function bind() {
    applyTheme();
    applyLabels();
    applyState(currentState());

    document.querySelectorAll('[data-action="theme"]').forEach(function (button) {
      button.addEventListener('click', function () {
        theme = theme === 'dark' ? 'light' : 'dark';
        localStorage.setItem('dpp-theme', theme);
        applyTheme();
      });
    });
    document.querySelectorAll('[data-action="lang"]').forEach(function (button) {
      button.addEventListener('click', function () {
        lang = button.getAttribute('data-lang') === 'zh' ? 'zh' : 'en';
        localStorage.setItem('dpp-lang', lang);
        applyLabels();
        applyState(currentState());
      });
    });
    document.querySelectorAll('[data-action="state"]').forEach(function (button) {
      button.addEventListener('click', function () {
        applyState(button.getAttribute('data-state'));
      });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();
})();