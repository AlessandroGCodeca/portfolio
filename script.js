// ================================================================
// Alessandro Giovanni Codecà - Portfolio Scripts
// ================================================================

// ---------------------------------------------------------------- Theme
function applyTheme(theme) {
    document.body.setAttribute('data-theme', theme);
    const btn = document.getElementById('themeToggle');
    if (btn) btn.setAttribute('aria-pressed', String(theme === 'dark'));
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0F1722' : '#FFFFFF');
}

function toggleTheme() {
    const next = document.body.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try {
        localStorage.setItem('theme', next);
    } catch (e) { /* storage unavailable: theme still applies for this visit */ }
}

// ---------------------------------------------------------- Mobile menu
function setMobileMenu(open) {
    document.getElementById('navLinks').classList.toggle('is-open', open);
    document.getElementById('mobileMenuBtn').setAttribute('aria-expanded', String(open));
}

// ---------------------------------------------------------------- Toast
function showToast(message, isError = false) {
    const toast = document.getElementById('successToast');
    toast.querySelector('.toast-text').textContent = message;
    toast.classList.toggle('is-error', isError);
    toast.classList.add('show');
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => toast.classList.remove('show'), 5000);
}

/* ====================================================================
   SECURITY MODULE (OWASP Best Practices)

   Implements client-side security features for static sites:
   - Rate limiting with localStorage tracking
   - Schema-based input validation
   - Honeypot bot protection

   Note: This is defense-in-depth for static sites. Formspree also
   provides server-side spam protection. Messages are sent exactly as
   typed: escaping is the job of whatever displays them (Formspree's
   emails and dashboard), and escaping here would garble apostrophes,
   slashes and URLs in every message.
   ==================================================================== */
const SecurityModule = {

    config: {
        // Rate limit: max submissions per time window
        maxSubmissions: 3,
        // Time window in milliseconds (5 minutes)
        timeWindow: 5 * 60 * 1000,
        // Storage key for rate limit data
        storageKey: 'formRateLimit',
        // Input validation schemas
        validation: {
            name: {
                minLength: 1,
                maxLength: 100,
                // Allow letters, spaces, hyphens, apostrophes, periods (international names)
                pattern: /^[\p{L}\s\-'.]+$/u,
                errorRequired: 'Enter your name.',
                errorInvalid: 'Use letters, spaces, hyphens, apostrophes or full stops in your name.',
                errorLength: 'Keep your name under 100 characters.'
            },
            email: {
                minLength: 5,
                maxLength: 254,
                // Simplified RFC 5322 email pattern
                pattern: /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/,
                errorRequired: 'Enter your email address.',
                errorInvalid: 'Enter an email address like name@example.com.',
                errorLength: 'Keep your email address under 254 characters.'
            },
            message: {
                minLength: 1,
                maxLength: 5000,
                pattern: null,
                errorRequired: 'Write a message.',
                errorLength: 'Keep your message under 5000 characters.'
            }
        }
    },

    // ---------------------------------------------------- Rate limiting
    getRateLimitData() {
        try {
            const data = localStorage.getItem(this.config.storageKey);
            return data ? JSON.parse(data) : { submissions: [] };
        } catch (e) {
            return { submissions: [] };
        }
    },

    setRateLimitData(data) {
        try {
            localStorage.setItem(this.config.storageKey, JSON.stringify(data));
        } catch (e) { /* storage unavailable: rate limiting is best-effort */ }
    },

    /** @returns {{limited: boolean, resetIn: number}} */
    checkRateLimit() {
        const now = Date.now();
        const recent = this.getRateLimitData().submissions.filter(
            timestamp => now - timestamp < this.config.timeWindow
        );
        this.setRateLimitData({ submissions: recent });

        if (recent.length >= this.config.maxSubmissions) {
            const resetIn = (Math.min(...recent) + this.config.timeWindow) - now;
            return { limited: true, resetIn: Math.max(0, resetIn) };
        }
        return { limited: false, resetIn: 0 };
    },

    recordSubmission() {
        const data = this.getRateLimitData();
        data.submissions.push(Date.now());
        this.setRateLimitData(data);
    },

    formatCountdown(ms) {
        const seconds = Math.ceil(ms / 1000);
        if (seconds < 60) return `${seconds} seconds`;
        const minutes = Math.ceil(seconds / 60);
        return `${minutes} minute${minutes !== 1 ? 's' : ''}`;
    },

    // ------------------------------------------------------- Validation
    cleanInput(str) {
        if (typeof str !== 'string') return '';
        return str.replace(/\0/g, '').trim();
    },

    /** @returns {{valid: boolean, error: string|null}} */
    validateField(fieldName, value) {
        const schema = this.config.validation[fieldName];
        if (!schema) return { valid: true, error: null };

        const cleaned = this.cleanInput(value);
        if (cleaned.length < schema.minLength) return { valid: false, error: schema.errorRequired };
        if (cleaned.length > schema.maxLength) return { valid: false, error: schema.errorLength };
        if (schema.pattern && !schema.pattern.test(cleaned)) return { valid: false, error: schema.errorInvalid };
        return { valid: true, error: null };
    },

    /** @returns {{valid: boolean, errors: Object<string, string>}} */
    validateForm(fields) {
        const errors = {};
        for (const [fieldName, value] of Object.entries(fields)) {
            const result = this.validateField(fieldName, value);
            if (!result.valid) errors[fieldName] = result.error;
        }
        return { valid: Object.keys(errors).length === 0, errors };
    },

    // --------------------------------------------------------- Honeypot
    checkHoneypot(honeypotValue) {
        return Boolean(honeypotValue && honeypotValue.trim().length > 0);
    }
};

// ================================================================
// CONTACT FORM
// ================================================================
function initContactForm() {
    const form = document.getElementById('contactForm');
    if (!form) return;

    const submitBtn = document.getElementById('submitBtn');
    const rateLimitWarning = document.getElementById('rateLimitWarning');
    const countdownEl = document.getElementById('rateLimitCountdown');
    const fields = ['name', 'email', 'message'];
    let countdownInterval = null;

    function showFieldError(fieldName, message) {
        document.getElementById(fieldName).closest('.form-group').classList.add('has-error');
        const errorEl = document.getElementById(`${fieldName}-error`);
        errorEl.textContent = message;
        errorEl.classList.add('show');
    }

    function clearFieldError(fieldName) {
        document.getElementById(fieldName).closest('.form-group').classList.remove('has-error');
        const errorEl = document.getElementById(`${fieldName}-error`);
        errorEl.textContent = '';
        errorEl.classList.remove('show');
    }

    function setLimited(limited, resetIn = 0) {
        rateLimitWarning.classList.toggle('show', limited);
        submitBtn.disabled = limited;
        if (countdownInterval) clearInterval(countdownInterval);
        if (!limited) return;

        const endTime = Date.now() + resetIn;
        countdownEl.textContent = SecurityModule.formatCountdown(resetIn);
        countdownInterval = setInterval(() => {
            const remaining = endTime - Date.now();
            if (remaining <= 0) {
                setLimited(false);
            } else {
                countdownEl.textContent = SecurityModule.formatCountdown(remaining);
            }
        }, 1000);
    }

    const initialCheck = SecurityModule.checkRateLimit();
    if (initialCheck.limited) setLimited(true, initialCheck.resetIn);

    // Validate on blur; clear the error as soon as the visitor edits the field
    fields.forEach(fieldName => {
        const input = document.getElementById(fieldName);
        input.addEventListener('blur', () => {
            const result = SecurityModule.validateField(fieldName, input.value);
            if (result.valid) clearFieldError(fieldName);
            else showFieldError(fieldName, result.error);
        });
        input.addEventListener('input', () => clearFieldError(fieldName));
    });

    form.addEventListener('submit', (e) => {
        e.preventDefault();
        fields.forEach(clearFieldError);

        // 1. Honeypot: bots get a fake success and nothing is sent
        if (SecurityModule.checkHoneypot(document.getElementById('website').value)) {
            showToast('Message sent.');
            form.reset();
            return;
        }

        // 2. Rate limit
        const rateCheck = SecurityModule.checkRateLimit();
        if (rateCheck.limited) {
            setLimited(true, rateCheck.resetIn);
            return;
        }

        // 3. Validate
        const formData = Object.fromEntries(fields.map(f => [f, document.getElementById(f).value]));
        const validation = SecurityModule.validateForm(formData);
        if (!validation.valid) {
            for (const [field, error] of Object.entries(validation.errors)) showFieldError(field, error);
            document.getElementById(Object.keys(validation.errors)[0]).focus();
            return;
        }

        // 4. Send to Formspree (values sent as typed, trimmed)
        SecurityModule.recordSubmission();
        const submitData = new FormData(form);
        for (const [field, value] of Object.entries(formData)) {
            submitData.set(field, SecurityModule.cleanInput(value));
        }

        submitBtn.disabled = true;
        submitBtn.textContent = 'Sending…';

        fetch(form.action, {
            method: 'POST',
            body: submitData,
            headers: { 'Accept': 'application/json' }
        })
            .then(response => {
                if (!response.ok) throw new Error(`Formspree responded ${response.status}`);
                showToast('Message sent.');
                form.reset();
            })
            .catch(error => {
                console.error('Form submission error:', error);
                showToast('Message not sent. Check your connection and try again, or email me directly.', true);
            })
            .finally(() => {
                submitBtn.disabled = false;
                submitBtn.textContent = 'Send message';
                const postCheck = SecurityModule.checkRateLimit();
                if (postCheck.limited) setLimited(true, postCheck.resetIn);
            });
    });
}

// ================================================================
// LONG ENTRIES
// Long content is folded behind a "Show more" toggle:
//  - bullet lists with more than two bullets show the first two
//  - project descriptions longer than two lines are cut after two lines
// Without JavaScript, and in print, everything is visible.
// ================================================================
function createMoreButton(controlsId, title) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'more-btn';
    btn.setAttribute('aria-controls', controlsId);
    // Several identical buttons on one page: the accessible name says which entry
    btn.dataset.title = title;
    setMoreButton(btn, false);
    return btn;
}

function setMoreButton(btn, expanded) {
    const label = expanded ? 'Show less' : 'Show more';
    btn.setAttribute('aria-expanded', String(expanded));
    btn.setAttribute('aria-label', `${label}: ${btn.dataset.title}`);
    btn.textContent = label;
}

// After folding an entry from far down the page, bring its title back into view
function keepEntryInView(el) {
    const entry = el.closest('.entry');
    if (entry && entry.getBoundingClientRect().top < 0) entry.scrollIntoView({ block: 'start' });
}

function initEntryToggles() {
    const VISIBLE = 2;

    document.querySelectorAll('.entry-points').forEach((list, i) => {
        const extra = [...list.children].slice(VISIBLE);
        if (extra.length === 0) return;

        list.id = list.id || `entry-points-${i}`;
        extra.forEach(li => { li.hidden = true; });

        const title = list.closest('.entry-body').querySelector('.entry-title').textContent;
        const btn = createMoreButton(list.id, title);
        btn.addEventListener('click', () => {
            const expanded = btn.getAttribute('aria-expanded') !== 'true';
            extra.forEach(li => { li.hidden = !expanded; });
            setMoreButton(btn, expanded);
            if (!expanded) keepEntryInView(list);
        });
        list.after(btn);
    });
}

function initProjectToggles() {
    const toggles = [];

    document.querySelectorAll('#projects .entry-body').forEach((body, i) => {
        const desc = body.querySelector(':scope > p:not(.entry-tech)');
        if (!desc) return;

        desc.id = desc.id || `project-desc-${i}`;
        desc.classList.add('is-clamped');

        const btn = createMoreButton(desc.id, body.querySelector('.entry-title').textContent);
        let expanded = false;

        btn.addEventListener('click', () => {
            expanded = !expanded;
            setMoreButton(btn, expanded);
            sync();
            if (!expanded) keepEntryInView(desc);
        });

        // Offer the toggle only when the text really runs past two lines at this width
        function sync() {
            desc.classList.toggle('is-clamped', !expanded);
            btn.hidden = !expanded && desc.scrollHeight <= desc.clientHeight + 1;
        }

        desc.after(btn);
        toggles.push(sync);
        sync();
    });

    const syncAll = () => toggles.forEach(sync => sync());
    window.addEventListener('resize', syncAll);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(syncAll);
}

// ================================================================
// ACTIVE NAVIGATION
// The active link is the last nav target whose top has passed a line
// 30% down the viewport; at the very bottom of the page the last wins.
// ================================================================
function initActiveNav() {
    const targets = [...document.querySelectorAll('.nav-link')]
        .map(link => ({ link, el: document.querySelector(link.getAttribute('href')) }))
        .filter(t => t.el);
    let current = null;

    function update() {
        const line = window.innerHeight * 0.3;
        const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
        let active = null;
        targets.forEach(t => {
            if (t.el.getBoundingClientRect().top <= line) active = t;
        });
        if (atBottom && targets.length) active = targets[targets.length - 1];

        const link = active ? active.link : null;
        if (link === current) return;
        if (current) {
            current.classList.remove('active');
            current.removeAttribute('aria-current');
        }
        if (link) {
            link.classList.add('active');
            link.setAttribute('aria-current', 'location');
        }
        current = link;
    }

    return update;
}

// ================================================================
// INITIALISATION
// ================================================================
document.addEventListener('DOMContentLoaded', () => {
    let savedTheme = 'light';
    try {
        savedTheme = localStorage.getItem('theme') || 'light';
    } catch (e) { /* storage unavailable */ }
    applyTheme(savedTheme);
    document.getElementById('themeToggle').addEventListener('click', toggleTheme);

    // Mobile menu: toggle, close on link click, close on Escape
    const menuBtn = document.getElementById('mobileMenuBtn');
    menuBtn.addEventListener('click', () => setMobileMenu(menuBtn.getAttribute('aria-expanded') !== 'true'));
    document.querySelectorAll('.nav-link, .nav-name').forEach(link => {
        link.addEventListener('click', () => setMobileMenu(false));
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && menuBtn.getAttribute('aria-expanded') === 'true') {
            setMobileMenu(false);
            menuBtn.focus();
        }
    });

    const backToTopBtn = document.getElementById('backToTopBtn');
    backToTopBtn.addEventListener('click', () => {
        const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
    });

    initContactForm();
    initEntryToggles();
    initProjectToggles();

    // Scroll-driven UI (active nav + back-to-top), batched per frame
    const updateNav = initActiveNav();
    let ticking = false;
    function onScroll() {
        updateNav();
        backToTopBtn.classList.toggle('visible', window.scrollY > 600);
        ticking = false;
    }
    window.addEventListener('scroll', () => {
        if (!ticking) {
            ticking = true;
            requestAnimationFrame(onScroll);
        }
    });
    window.addEventListener('resize', onScroll);
    onScroll();
});

// Local time in Prague (footer)
function updateTime() {
    const timeEl = document.getElementById('localTime');
    if (timeEl) {
        timeEl.textContent = new Date().toLocaleTimeString('en-GB', {
            hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Prague'
        });
    }
}
setInterval(updateTime, 1000);
updateTime();
