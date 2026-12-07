// ==========================================================================
// Lindner Studio – główny skrypt
// ==========================================================================

const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// --------------------------------------------------------------------------
// Menu mobilne
// --------------------------------------------------------------------------
function initMobileMenu() {
  const button = document.getElementById("menuBtn");
  const menu = document.getElementById("mobileNav");
  if (!button || !menu) return;

  const overlay = document.getElementById("navOverlay");
  const pageContent = document.querySelectorAll("main, footer");
  const desktop = window.matchMedia("(min-width: 1024px)");

  const isOpen = () => button.getAttribute("aria-expanded") === "true";

  const setOpen = (open, { returnFocus = false } = {}) => {
    button.setAttribute("aria-expanded", String(open));
    button.setAttribute("aria-label", open ? "Zamknij menu" : "Otwórz menu");
    menu.classList.toggle("is-open", open);
    overlay?.classList.toggle("is-open", open);
    document.documentElement.classList.toggle("nav-open", open);

    // Zamknięte menu jest niedostępne z klawiatury; otwarte "wyłącza" resztę strony
    menu.inert = !open;
    pageContent.forEach((element) => (element.inert = open));

    if (open) {
      menu.querySelector("a")?.focus({ preventScroll: true });
    } else if (returnFocus) {
      button.focus();
    }
  };

  menu.inert = true;

  button.addEventListener("click", () => setOpen(!isOpen()));

  // Zamknij po kliknięciu w link, w przyciemnione tło albo klawiszem Esc
  menu.addEventListener("click", (event) => {
    if (event.target.closest("a")) setOpen(false);
  });
  overlay?.addEventListener("click", () => setOpen(false));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && isOpen()) setOpen(false, { returnFocus: true });
  });

  // Po poszerzeniu okna do wersji desktop (od 1024 px) menu się zamyka
  desktop.addEventListener("change", (event) => {
    if (event.matches && isOpen()) setOpen(false);
  });
}

// --------------------------------------------------------------------------
// Animacje sekcji przy przewijaniu
// --------------------------------------------------------------------------
function initScrollAnimations() {
  const items = document.querySelectorAll("[data-anim]");
  if (!items.length) return;

  const show = (element) => element.classList.add("is-visible");

  if (!("IntersectionObserver" in window)) {
    items.forEach(show);
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        show(entry.target);
        observer.unobserve(entry.target); // animacja odpala się tylko raz
      });
    },
   { threshold: 0, rootMargin: "0px 0px -10% 0px" }
  );

  items.forEach((item) => observer.observe(item));
}

// --------------------------------------------------------------------------
// FAQ (akordeon)
// --------------------------------------------------------------------------
function initFaq() {
  const list = document.getElementById("faqList");
  if (!list) return;

  const setPanel = (trigger, isOpen) => {
    trigger.setAttribute("aria-expanded", String(isOpen));
    const panel = document.getElementById(trigger.getAttribute("aria-controls"));
    if (panel) panel.dataset.open = String(isOpen);
  };

  list.addEventListener("click", (event) => {
    const trigger = event.target.closest("button[aria-controls]");
    if (!trigger) return;

    const willOpen = trigger.getAttribute("aria-expanded") !== "true";

    // Zamknij wszystkie, potem otwórz kliknięty (jeśli był zamknięty)
    list.querySelectorAll("button[aria-controls]").forEach((button) => setPanel(button, false));
    if (willOpen) setPanel(trigger, true);
  });
}

// --------------------------------------------------------------------------
// Formularz kontaktowy (walidacja po stronie klienta)
// --------------------------------------------------------------------------
function initContactForm() {
  const form = document.getElementById("contactForm");
  const status = document.getElementById("formStatus");
  if (!form || !status) return;

  const submitButton = form.querySelector('button[type="submit"]');
  const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  // Dozwolone: cyfry, spacje, myślniki, nawiasy i "+" na początku
  const PHONE_CHARS = /^\+?[\d\s()-]+$/;

  const showStatus = (message, isError) => {
    status.style.color = isError ? "var(--danger)" : "var(--brand)";
    status.textContent = message;
  };

  // Telefon jest opcjonalny: puste pole jest OK, wypełnione musi mieć 9–15 cyfr
  const isValidPhone = (value) => {
    if (!value) return true;
    const digits = value.replace(/\D/g, "").length;
    return PHONE_CHARS.test(value) && digits >= 9 && digits <= 15;
  };

  // Checkbox: "tak", gdy zaznaczony, pusty tekst, gdy nie
  const getValue = (fieldName) => {
    const field = form.elements[fieldName];
    if (field.type === "checkbox") return field.checked ? field.value : "";
    return field.value.trim();
  };

  // Reguły walidacji w kolejności pól w formularzu
  const RULES = [
    { field: "name", isValid: (v) => v.length > 0, message: "Podaj swoje imię." },
    { field: "email", isValid: (v) => EMAIL_PATTERN.test(v), message: "Podaj poprawny adres e-mail." },
    { field: "phone", isValid: isValidPhone, message: "Podaj poprawny numer telefonu (np. +48 600 000 000) lub zostaw pole puste." },
    { field: "message", isValid: (v) => v.length > 0, message: "Napisz kilka słów o projekcie." },
    { field: "privacy", isValid: (v) => v.length > 0, message: "Potwierdź, że zapoznałeś(-aś) się z polityką prywatności." },
  ];

  const setInvalid = (fieldName, isInvalid) => {
    const field = form.elements[fieldName];
    if (isInvalid) {
      field.setAttribute("aria-invalid", "true");
      field.setAttribute("aria-describedby", status.id);
    } else {
      field.removeAttribute("aria-invalid");
      field.removeAttribute("aria-describedby");
    }
  };

  // Po poprawieniu pola zdejmujemy z niego czerwone obramowanie
  form.addEventListener("input", (event) => {
    const rule = RULES.find((r) => r.field === event.target.name);
    if (rule && rule.isValid(getValue(rule.field))) setInvalid(rule.field, false);
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const data = new FormData(form);

    // Wypełniona pułapka = bot. Udajemy sukces i nic nie wysyłamy.
    if (data.get("bot-field")) {
      form.reset();
      return;
    }

    const errors = RULES.filter((rule) => !rule.isValid(getValue(rule.field)));
    RULES.forEach((rule) => setInvalid(rule.field, errors.includes(rule)));

    if (errors.length) {
      showStatus(errors[0].message, true);
      form.elements[errors[0].field].focus();
      return;
    }

    // Wysyłamy przycięte wartości (bez spacji na początku i końcu)
    RULES.forEach(({ field }) => data.set(field, getValue(field)));

    submitButton.disabled = true;
    showStatus("Wysyłanie…", false);

    try {
      const response = await fetch("/", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(data).toString(),
      });

      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      showStatus("Dziękuję! Odpowiem w ciągu jednego dnia roboczego.", false);
      form.reset();
    } catch {
      showStatus("Nie udało się wysłać wiadomości. Spróbuj ponownie za chwilę.", true);
    } finally {
      submitButton.disabled = false;
    }
  });
}

// --------------------------------------------------------------------------
// Hero: deszcz kodu (canvas)
// --------------------------------------------------------------------------
function initCodeRain() {
  const canvas = document.getElementById("codeRain");
  if (!canvas) return;

  const ctx = canvas.getContext("2d");
  const CHARS = [..."{}[]()<>/;=+*#$01abcdefxyz"];
  const FONT_SIZE = 16;
  const BACKGROUND = "#06110a";
  const FADE = "rgba(6, 17, 10, 0.12)";

  let drops = [];
  let frameId = null;

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const { clientWidth: width, clientHeight: height } = canvas;

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = BACKGROUND;
    ctx.fillRect(0, 0, width, height);

    drops = Array.from({ length: Math.ceil(width / FONT_SIZE) }, () => Math.random() * -40);
  };

  const draw = () => {
    const { clientWidth: width, clientHeight: height } = canvas;

    ctx.fillStyle = FADE;
    ctx.fillRect(0, 0, width, height);
    ctx.font = `${FONT_SIZE}px "JetBrains Mono", monospace`;

    drops.forEach((y, column) => {
      const char = CHARS[Math.floor(Math.random() * CHARS.length)];
      ctx.fillStyle = Math.random() > 0.975 ? "#d9ffe6" : "#22c55e";
      ctx.fillText(char, column * FONT_SIZE, y * FONT_SIZE);

      drops[column] = y * FONT_SIZE > height && Math.random() > 0.975 ? 0 : y + 0.5;
    });
  };

  const loop = () => {
    draw();
    frameId = requestAnimationFrame(loop);
  };
  const start = () => {
    if (frameId === null && !prefersReducedMotion) loop();
  };
  const stop = () => {
    if (frameId === null) return;
    cancelAnimationFrame(frameId);
    frameId = null;
  };

  resize();
  window.addEventListener("resize", resize);

  // Przy ograniczonym ruchu rysujemy jeden statyczny obraz
  if (prefersReducedMotion) {
    for (let i = 0; i < 120; i++) draw();
    return;
  }

  // Animuj tylko, gdy hero jest widoczne (oszczędza baterię)
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => {
      entry.isIntersecting ? start() : stop();
    }).observe(canvas);
  } else {
    start();
  }
}

// --------------------------------------------------------------------------
// Hero: wideo w tle
// --------------------------------------------------------------------------
function initHeroVideo() {
  const video = document.getElementById("heroVideo");
  if (!video) return;

  const reveal = () => {
    video.classList.add("is-ready");
    if (prefersReducedMotion) video.pause();
  };

  // Jeśli plik nie istnieje, "canplay" nie wystąpi i zostaje deszcz kodu
  if (video.readyState >= 3) {
    reveal();
  } else {
    video.addEventListener("canplay", reveal, { once: true });
  }
}

// --------------------------------------------------------------------------
// Hero: efekt pisania w terminalu
// --------------------------------------------------------------------------
function initTyping() {
  const target = document.getElementById("typed");
  if (!target) return;

  const LINES = ["npm run build", "lighthouse --score=99", "git push origin launch"];
  const TYPE_DELAY = 70;
  const DELETE_DELAY = 35;
  const HOLD_DELAY = 1800;
  const PAUSE_DELAY = 400;

  if (prefersReducedMotion) {
    target.textContent = LINES[0];
    return;
  }

  let lineIndex = 0;
  let charCount = 0;
  let isDeleting = false;

  const tick = () => {
    const line = LINES[lineIndex];
    charCount += isDeleting ? -1 : 1;
    target.textContent = line.slice(0, charCount);

    let delay = isDeleting ? DELETE_DELAY : TYPE_DELAY;

    if (!isDeleting && charCount === line.length) {
      isDeleting = true;
      delay = HOLD_DELAY;
    } else if (isDeleting && charCount === 0) {
      isDeleting = false;
      lineIndex = (lineIndex + 1) % LINES.length;
      delay = PAUSE_DELAY;
    }

    setTimeout(tick, delay);
  };

  tick();
}


// --------------------------------------------------------------------------
// Zakładki: dobór technologii do projektu (podstrona Technologie)
// --------------------------------------------------------------------------
function initStackPicker() {
  const tabs = document.querySelectorAll("[data-stack-tab]");
  if (!tabs.length) return;

  const select = (selectedTab) => {
    tabs.forEach((tab) => {
      const isSelected = tab === selectedTab;
      tab.setAttribute("aria-selected", String(isSelected));
      tab.tabIndex = isSelected ? 0 : -1;
      document.getElementById(tab.getAttribute("aria-controls")).hidden = !isSelected;
    });
  };

  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => select(tab));

    // Strzałki przełączają zakładki (wzorzec dostępności dla tablist)
    tab.addEventListener("keydown", (event) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      const next = tabs[(index + step + tabs.length) % tabs.length];
      select(next);
      next.focus();
    });
  });
}

// --------------------------------------------------------------------------
// Przycisk "do góry" (tylko mobile – widoczność sterowana w CSS)
// Tworzony z JS, więc działa na każdej stronie, która wczytuje ten skrypt.
// --------------------------------------------------------------------------
function initScrollTop() {
  const SHOW_AFTER = 300; // px przewinięcia, po których pojawia się przycisk

  const button = document.createElement("button");
  button.type = "button";
  button.className = "scroll-top";
  button.setAttribute("aria-label", "Przewiń na górę strony");
  button.innerHTML =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
  document.body.appendChild(button);

  button.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: prefersReducedMotion ? "auto" : "smooth" });
  });

  let ticking = false;
  const update = () => {
    const isVisible = window.scrollY > SHOW_AFTER;
    button.classList.toggle("is-visible", isVisible);
    button.tabIndex = isVisible ? 0 : -1;
    ticking = false;
  };

  window.addEventListener(
    "scroll",
    () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    },
    { passive: true }
  );
  update();
}

// --------------------------------------------------------------------------
// Przełącznik motywu jasny / ciemny
// Domyślnie ciemny. Kliknięcie zapisuje wybór w localStorage
// (wczytuje go skrypt w <head>, przed CSS).
// --------------------------------------------------------------------------
function initThemeToggle() {
  const button = document.getElementById("themeToggle");
  if (!button) return;

  const root = document.documentElement;
  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  const BAR_COLORS = { light: "#f3f6f3", dark: "#0f1511" }; // pasek przeglądarki na telefonie

  const currentTheme = () => (root.dataset.theme === "light" ? "light" : "dark");

  const updateUi = () => {
    const theme = currentTheme();
    button.setAttribute("aria-label", theme === "dark" ? "Włącz jasny motyw" : "Włącz ciemny motyw");
    themeColorMeta?.setAttribute("content", BAR_COLORS[theme]);
  };

  button.addEventListener("click", () => {
    const next = currentTheme() === "dark" ? "light" : "dark";

    // Płynne przejście kolorów tylko na czas zmiany motywu
    if (!prefersReducedMotion) {
      root.classList.add("theme-transition");
      setTimeout(() => root.classList.remove("theme-transition"), 400);
    }

    root.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch {
      // np. tryb prywatny – motyw działa, tylko się nie zapamięta
    }
    updateUi();
  });

  // Reset z polityki prywatności ("Usuń zapisane ustawienia")
  document.addEventListener("theme:reset", updateUi);
  updateUi();
}

// --------------------------------------------------------------------------
// Polityka prywatności: usunięcie danych zapisanych w przeglądarce
// --------------------------------------------------------------------------
function initClearSiteData() {
  const button = document.getElementById("clearSiteData");
  const status = document.getElementById("clearSiteDataStatus");
  if (!button || !status) return;

  button.addEventListener("click", () => {
    try {
      localStorage.removeItem("theme");
    } catch {
      // brak dostępu do localStorage – i tak nic nie było zapisane
    }
    delete document.documentElement.dataset.theme;
    document.dispatchEvent(new CustomEvent("theme:reset"));

    status.style.color = "var(--brand)";
    status.textContent = "Gotowe – zapisane ustawienia zostały usunięte.";
  });
}

// --------------------------------------------------------------------------
// Adres e-mail chroniony przed botami: w HTML jest "user [at] domena",
// a klikalny link mailto: składamy dopiero w przeglądarce.
// --------------------------------------------------------------------------
function initEmailLinks() {
  document.querySelectorAll(".js-email[data-user][data-domain]").forEach((link) => {
    const address = `${link.dataset.user}@${link.dataset.domain}`;
    link.href = `mailto:${address}`;
    link.textContent = address;
  });
}

// --------------------------------------------------------------------------
// Start
// --------------------------------------------------------------------------
initMobileMenu();
initScrollAnimations();
initFaq();
initContactForm();
initCodeRain();
initHeroVideo();
initTyping();
initStackPicker();
initScrollTop();
initThemeToggle();
initClearSiteData();
initEmailLinks();
