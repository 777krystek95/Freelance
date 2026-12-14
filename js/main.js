// ==========================================================================
// Krystian Łyżwiński – główny skrypt strony
// Wczytywany jako moduł ES (<script type="module">): działa w trybie ścisłym,
// nie zaśmieca zakresu globalnego i uruchamia się po wczytaniu całego HTML.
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
    status.classList.toggle("is-error", isError);
    status.textContent = message;
  };

  // Sukces: okno z potwierdzeniem (natywny <dialog> – Esc i przycisk "Zamknij" działają same).
  // Gdyby przeglądarka nie obsługiwała <dialog>, zostaje komunikat pod formularzem.
  const successDialog = document.getElementById("formSuccess");
  const showSuccess = (message) => {
    if (successDialog?.showModal) {
      showStatus("", false);
      successDialog.showModal();
    } else {
      showStatus(message, false);
    }
  };

  // Kliknięcie w przyciemnione tło poza oknem też je zamyka
  successDialog?.addEventListener("click", (event) => {
    if (event.target === successDialog) successDialog.close();
  });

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
    { field: "name", isValid: (v) => v.length >= 2, message: "Podaj swoje imię (co najmniej 2 litery)." },
    { field: "email", isValid: (v) => EMAIL_PATTERN.test(v), message: "Podaj poprawny adres e-mail." },
    { field: "phone", isValid: isValidPhone, message: "Podaj poprawny numer telefonu (np. +48 600 000 000) lub zostaw pole puste." },
    { field: "message", isValid: (v) => v.length >= 10, message: "Napisz kilka słów o projekcie (co najmniej 10 znaków)." },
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

    const SEND_ERROR = "Nie udało się wysłać wiadomości. Spróbuj ponownie za chwilę.";

    try {
      // Skrypt PHP (kontakt.php) wysyła e-mail i odpowiada JSON-em: { ok, message }
      const response = await fetch(form.action, {
        method: "POST",
        headers: { Accept: "application/json" },
        body: data,
      });
      const result = await response.json().catch(() => ({}));

      if (response.ok && result.ok) {
        form.reset();
        showSuccess(result.message);
      } else {
        // Komunikat z serwera (np. błąd walidacji) albo ogólny
        showStatus(result.message || SEND_ERROR, true);
      }
    } catch {
      showStatus(SEND_ERROR, true); // brak połączenia z serwerem
    } finally {
      submitButton.disabled = false;
    }
  });

  // Wysyłka bez JavaScriptu: skrypt PHP wraca na stronę z ?kontakt=wyslano lub ?kontakt=blad
  const result = new URLSearchParams(window.location.search).get("kontakt");
  if (result === "wyslano") showSuccess("Dziękuję! Odpowiem w ciągu 12 godzin.");
  if (result === "blad") showStatus("Nie udało się wysłać wiadomości. Sprawdź pola formularza i spróbuj ponownie.", true);
  // Usuń ?kontakt=… z adresu, żeby odświeżenie strony nie pokazało komunikatu ponownie
  if (result) history.replaceState(null, "", window.location.pathname + window.location.hash);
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

  const FRAME_MS = 1000 / 24; // ok. 24 klatki/s – efektowi wystarczy, a to 2,5x mniej pracy niż 60 kl./s

  let drops = [];
  let width = 0;
  let height = 0;
  let frameId = null;
  let lastFrame = 0;
  let isVisible = true;
  let isReady = false; // animacja rusza dopiero po wczytaniu strony

  // Rozmiar czytamy tylko tutaj (nie w każdej klatce) – bez wymuszania przeliczeń układu.
  // Rozdzielczość 1:1 zamiast pełnej gęstości ekranu: dla rozmytego tła różnicy nie widać,
  // a na telefonie to 3–4x mniej pikseli do zamalowania w każdej klatce.
  const resize = (newWidth, newHeight) => {
    width = Math.round(newWidth);
    height = Math.round(newHeight);
    if (!width || !height) return;

    canvas.width = width;
    canvas.height = height;
    ctx.fillStyle = BACKGROUND;
    ctx.fillRect(0, 0, width, height);
    ctx.font = `${FONT_SIZE}px "JetBrains Mono", monospace`;

    // Krople rozłożone na całą wysokość – już pierwsza klatka wygląda jak "deszcz w trakcie"
    const rows = height / FONT_SIZE;
    drops = Array.from({ length: Math.ceil(width / FONT_SIZE) }, () => Math.random() * (rows + 10) - 10);
  };

  const draw = () => {
    ctx.fillStyle = FADE;
    ctx.fillRect(0, 0, width, height);

    for (let column = 0; column < drops.length; column++) {
      const y = drops[column];
      ctx.fillStyle = Math.random() > 0.975 ? "#d9ffe6" : "#22c55e";
      ctx.fillText(CHARS[(Math.random() * CHARS.length) | 0], column * FONT_SIZE, y * FONT_SIZE);
      drops[column] = y * FONT_SIZE > height && Math.random() > 0.975 ? 0 : y + 0.5;
    }
  };

  const loop = (time) => {
    frameId = requestAnimationFrame(loop);
    if (time - lastFrame < FRAME_MS) return;
    lastFrame = time;
    draw();
  };

  const update = () => {
    const shouldRun = isReady && isVisible && !document.hidden;
    if (shouldRun && frameId === null) {
      frameId = requestAnimationFrame(loop);
    } else if (!shouldRun && frameId !== null) {
      cancelAnimationFrame(frameId);
      frameId = null;
    }
  };

  // Nieruchomy "deszcz" w jednym przejściu: tło raz + krótki, zanikający ślad znaków w każdej kolumnie.
  // (Zamiast wielu pełnych klatek – zamalowanie całego canvasa to najdroższa część rysowania.)
  const TRAIL = 14;
  const drawStatic = () => {
    ctx.fillStyle = BACKGROUND;
    ctx.fillRect(0, 0, width, height);
    for (let column = 0; column < drops.length; column++) {
      const head = drops[column];
      for (let k = 0; k < TRAIL; k++) {
        const y = head - k;
        if (y < 0) break;
        ctx.globalAlpha = k === 0 ? 1 : 0.8 * (1 - k / TRAIL);
        ctx.fillStyle = k === 0 && Math.random() > 0.7 ? "#d9ffe6" : "#22c55e";
        ctx.fillText(CHARS[(Math.random() * CHARS.length) | 0], column * FONT_SIZE, y * FONT_SIZE);
      }
    }
    ctx.globalAlpha = 1;
  };

  // Rozmiar canvasa podaje ResizeObserver – już po naturalnym przeliczeniu układu strony,
  // więc skrypt nie wymusza dodatkowego przeliczenia całej strony przy starcie.
  // Reaguje tylko na faktyczną zmianę rozmiaru (nie na chowanie paska adresu na telefonie).
  // Sam canvas (pamięć + zamalowanie tła) przygotowujemy dopiero po wczytaniu strony ("arm") –
  // do tego czasu widać ciemne tło sekcji hero, które ma ten sam kolor.
  let armed = false;
  let pendingSize = null;
  const handleSize = (w, h) => {
    if (Math.round(w) === width && Math.round(h) === height) return;
    resize(w, h);
  };
  const onResize = (w, h) => (armed ? handleSize(w, h) : (pendingSize = [w, h]));
  if ("ResizeObserver" in window) {
    new ResizeObserver(([entry]) => onResize(entry.contentRect.width, entry.contentRect.height)).observe(canvas);
  }
  const arm = () => {
    armed = true;
    if (pendingSize) {
      handleSize(...pendingSize);
    } else {
      const rect = canvas.getBoundingClientRect(); // po wczytaniu strony układ jest już policzony
      handleSize(rect.width, rect.height);
    }
  };

  // Cała praca z canvasem (pamięć, rysowanie) rusza dopiero przy pierwszym ruchu użytkownika:
  // ruch myszą, przewinięcie, dotyk lub klawisz. Do tego czasu widać ciemne tło sekcji hero.
  // Dzięki temu wczytywanie strony nie konkuruje z ozdobnym efektem, a bezczynny telefon nie zużywa baterii.
  const INTERACTIONS = ["pointermove", "pointerdown", "scroll", "keydown", "touchstart", "wheel"];

  const begin = () => {
    INTERACTIONS.forEach((type) => window.removeEventListener(type, begin));
    arm();
    drawStatic();
    // Przy ograniczonym ruchu zostaje sam nieruchomy obraz
    if (prefersReducedMotion) return;
    isReady = true;
    update();
  };

  // Animuj tylko, gdy hero jest widoczne i karta jest aktywna (oszczędza baterię)
  if (!prefersReducedMotion) {
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(([entry]) => {
        isVisible = entry.isIntersecting;
        update();
      }).observe(canvas);
    }
    document.addEventListener("visibilitychange", update);
  }

  INTERACTIONS.forEach((type) => window.addEventListener(type, begin, { once: true, passive: true }));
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
    // Na nieaktywnej karcie nie piszemy – wracamy, gdy użytkownik do niej wróci
    if (document.hidden) {
      document.addEventListener("visibilitychange", tick, { once: true });
      return;
    }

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

    // Strzałki, Home i End przełączają zakładki (wzorzec dostępności dla tablist)
    tab.addEventListener("keydown", (event) => {
      const targets = {
        ArrowRight: (index + 1) % tabs.length,
        ArrowLeft: (index - 1 + tabs.length) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      };
      if (!(event.key in targets)) return;
      event.preventDefault();
      const next = tabs[targets[event.key]];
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
    '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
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
  requestAnimationFrame(update); // pierwsze sprawdzenie w następnej klatce – bez wymuszania przeliczenia układu przy starcie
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
  const BAR_COLORS = { light: "#ecf2ee", dark: "#0f1511" }; // pasek przeglądarki na telefonie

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
// WhatsApp: numer nie jest widoczny na stronie ani zapisany w HTML w czytelnej
// postaci (data-n to cyfry od końca). Link do czatu składamy dopiero tutaj.
// --------------------------------------------------------------------------
function initWhatsAppLinks() {
  const MESSAGE = "Dzień dobry, piszę w sprawie strony internetowej.";

  document.querySelectorAll(".js-whatsapp[data-cc][data-n]").forEach((link) => {
    const number = link.dataset.cc + [...link.dataset.n].reverse().join("");
    link.href = `https://wa.me/${number}?text=${encodeURIComponent(MESSAGE)}`;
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
initTyping();
initStackPicker();
initScrollTop();
initThemeToggle();
initClearSiteData();
initEmailLinks();
initWhatsAppLinks();
