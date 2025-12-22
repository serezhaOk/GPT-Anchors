(() => {
  const CONTAINER_ID = "chatgpt-anchor-nav-container";
  const ANCHOR_CLASS = "chatgpt-anchor-nav-item";
  const MAX_ANCHORS = 20;
  const MESSAGE_SELECTOR =
    '[data-message-author-role="user"], [data-message-author-role="system"][data-message-type="user"], .markdown.prose .whitespace-pre-wrap'; // основной таргет — атрибуты ChatGPT, плюс небольшой запас

  /** @type {WeakMap<Element, HTMLElement>} */
  const messageToAnchor = new WeakMap();

  /** @type {{ messageEl: HTMLElement; anchorEl: HTMLElement }[]} */
  const anchors = [];

  function detectTheme() {
    // Проверяем классы на html и body
    const html = document.documentElement;
    const body = document.body;
    
    // Проверяем классы, которые могут указывать на тему
    const htmlClasses = html.className.toLowerCase();
    const bodyClasses = body.className.toLowerCase();
    
    if (
      htmlClasses.includes('dark') ||
      bodyClasses.includes('dark') ||
      html.getAttribute('data-theme') === 'dark' ||
      body.getAttribute('data-theme') === 'dark'
    ) {
      return 'dark';
    }
    
    if (
      htmlClasses.includes('light') ||
      bodyClasses.includes('light') ||
      html.getAttribute('data-theme') === 'light' ||
      body.getAttribute('data-theme') === 'light'
    ) {
      return 'light';
    }
    
    // Альтернативный способ: проверяем computed style фона страницы
    try {
      const bgColor = window.getComputedStyle(body).backgroundColor;
      // Если фон светлый (например, белый или близкий к белому), это светлая тема
      const rgb = bgColor.match(/\d+/g);
      if (rgb && rgb.length >= 3) {
        const r = parseInt(rgb[0], 10);
        const g = parseInt(rgb[1], 10);
        const b = parseInt(rgb[2], 10);
        // Если средняя яркость > 200, считаем светлой темой
        const brightness = (r + g + b) / 3;
        if (brightness > 200) {
          return 'light';
        }
      }
    } catch (e) {
      // Игнорируем ошибки
    }
    
    // По умолчанию считаем тёмной темой (как было раньше)
    return 'dark';
  }

  function updateThemeClass() {
    const container = document.getElementById(CONTAINER_ID);
    if (!container) return;
    
    const theme = detectTheme();
    container.classList.remove('chatgpt-anchor-nav-container--dark', 'chatgpt-anchor-nav-container--light');
    container.classList.add(`chatgpt-anchor-nav-container--${theme}`);
  }

  function createContainer() {
    let container = document.getElementById(CONTAINER_ID);
    if (container) {
      updateThemeClass();
      return container;
    }

    container = document.createElement("div");
    container.id = CONTAINER_ID;
    document.body.appendChild(container);
    updateThemeClass();
    return container;
  }

  function clearAnchors() {
    const container = document.getElementById(CONTAINER_ID);
    if (!container) return;
    container.innerHTML = "";
    anchors.length = 0;
  }

  function applyAnchorLimit() {
    const container = document.getElementById(CONTAINER_ID);
    if (!container) return;

    while (anchors.length > MAX_ANCHORS) {
      const removed = anchors.shift();
      if (!removed) break;

      if (removed.anchorEl.parentElement === container) {
        container.removeChild(removed.anchorEl);
      }
      messageToAnchor.delete(removed.messageEl);

    }
  }

  function getLabelFromMessageEl(messageEl) {
    const text =
      (messageEl.innerText || messageEl.textContent || "").replace(/\s+/g, " ").trim();
    if (!text) return "Промпт";
    return text.length > 20 ? text.slice(0, 20) + "…" : text;
  }

  function addAnchorForMessage(messageEl) {
    if (!(messageEl instanceof HTMLElement)) return;
    if (messageToAnchor.has(messageEl)) return;

    const container = createContainer();
    const label = getLabelFromMessageEl(messageEl);

    const anchor = document.createElement("div");
    anchor.className = ANCHOR_CLASS;
    anchor.setAttribute("data-label", label);

    anchor.addEventListener("click", (e) => {
      e.stopPropagation();
      try {
        messageEl.scrollIntoView({ behavior: "smooth", block: "start" });
      } catch {
        messageEl.scrollIntoView(true);
      }
    });

    container.appendChild(anchor);
    messageToAnchor.set(messageEl, anchor);
    anchors.push({ messageEl, anchorEl: anchor });
    applyAnchorLimit();
  }

  function scanExistingMessages() {
    const nodes = document.querySelectorAll(MESSAGE_SELECTOR);
    nodes.forEach((node) => addAnchorForMessage(node));
  }

  const URL_CHECK_INTERVAL_MS = 800;
  let lastUrlKey = "";

  function getUrlKey() {
    return location.pathname + location.search + location.hash;
  }

  function handleUrlChange() {
    clearAnchors();
    scanExistingMessages();
  }

  function initUrlWatcher() {
    lastUrlKey = getUrlKey();
    setInterval(() => {
      const current = getUrlKey();
      if (current === lastUrlKey) return;
      lastUrlKey = current;
      handleUrlChange();
    }, URL_CHECK_INTERVAL_MS);
  }

  function handleMutations(mutations) {
    for (const mutation of mutations) {
      mutation.addedNodes.forEach((node) => {
        if (!(node instanceof HTMLElement)) return;

        if (node.matches && node.matches(MESSAGE_SELECTOR)) {
          addAnchorForMessage(node);
        }

        const nested = node.querySelectorAll
          ? node.querySelectorAll(MESSAGE_SELECTOR)
          : [];
        nested.forEach((el) => addAnchorForMessage(el));
      });
    }
  }

  function initObserver() {
    const observer = new MutationObserver(handleMutations);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });
  }

  function initThemeObserver() {
    const themeObserver = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (
          mutation.type === 'attributes' &&
          (mutation.attributeName === 'class' || mutation.attributeName === 'data-theme')
        ) {
          updateThemeClass();
          break;
        }
      }
    });

    // Отслеживаем изменения на html и body
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme'],
    });
    themeObserver.observe(document.body, {
      attributes: true,
      attributeFilter: ['class', 'data-theme'],
    });
  }

  function init() {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => {
        createContainer();
        scanExistingMessages();
        initObserver();
        initUrlWatcher();
        initThemeObserver();
      });
    } else {
      createContainer();
      scanExistingMessages();
      initObserver();
      initUrlWatcher();
      initThemeObserver();
    }
  }

  // небольшая защита от повторной инициализации
  if (!window.__chatgptAnchorsInitialized) {
    window.__chatgptAnchorsInitialized = true;
    init();
  }
})();


