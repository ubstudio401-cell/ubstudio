/* ub Studio: shared site engine
 * - draws the header and footer on every page
 * - applies admin edits (text / images / links) from Supabase to elements marked with data-edit*
 * - draws portfolio tiles and testimonials from the database
 * - saves contact form submissions as leads
 * If Supabase is not reachable, the defaults written in the HTML / defaults.js are shown.
 */
(function () {
    'use strict';

    var CFG = window.UB_CONFIG || {};
    var DEF = window.UB_DEFAULTS || { portfolio: [], testimonials: [] };
    var ACCENT = 'text-accent font-serif italic font-normal';
    var CACHE_KEY = 'ub_cache_v1';

    var configured = !!(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY &&
        CFG.SUPABASE_URL.indexOf('YOUR-PROJECT') < 0 && CFG.SUPABASE_ANON_KEY.indexOf('YOUR-') < 0);

    /* ---------- helpers ---------- */
    // Legacy anon keys are JWTs (eyJ...) and go in both headers. New publishable keys (sb_publishable_...) go in apikey only.
    function apiHeaders(extra) {
        var h = { apikey: CFG.SUPABASE_ANON_KEY };
        if (String(CFG.SUPABASE_ANON_KEY).indexOf('eyJ') === 0) h.Authorization = 'Bearer ' + CFG.SUPABASE_ANON_KEY;
        for (var k in (extra || {})) h[k] = extra[k];
        return h;
    }
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function safeUrl(u) {
        u = String(u == null ? '' : u).trim();
        if (!u) return '#';
        if (/^\s*(javascript|data|vbscript):/i.test(u)) return '#';
        return u;
    }
    function digits(s) { return String(s || '').replace(/\D/g, ''); }

    // DOM -> editable text. <br> becomes a new line, accent spans become [[like this]]
    function richText(el) {
        var out = '';
        (function walk(node) {
            node.childNodes.forEach(function (n) {
                if (n.nodeType === 3) out += n.textContent.replace(/\s+/g, ' ');
                else if (n.nodeName === 'BR') out += '\n';
                else if (n.nodeType === 1 && n.hasAttribute('data-accent')) out += '[[' + n.textContent.replace(/\s+/g, ' ').trim() + ']]';
                else if (n.nodeType === 1) walk(n);
            });
        })(el);
        return out.split('\n').map(function (l) { return l.trim(); }).join('\n').trim();
    }

    // editable text -> DOM (no innerHTML, so nothing typed in the admin can inject code)
    function setRich(el, text) {
        var cls = el.getAttribute('data-accent-class') || ACCENT;
        el.textContent = '';
        String(text).split('\n').forEach(function (line, i) {
            if (i > 0) el.appendChild(document.createElement('br'));
            var re = /\[\[(.+?)\]\]/g, last = 0, m;
            while ((m = re.exec(line))) {
                if (m.index > last) el.appendChild(document.createTextNode(line.slice(last, m.index)));
                var sp = document.createElement('span');
                sp.className = cls;
                sp.setAttribute('data-accent', '');
                sp.textContent = m[1];
                el.appendChild(sp);
                last = m.index + m[0].length;
            }
            if (last < line.length) el.appendChild(document.createTextNode(line.slice(last)));
        });
    }

    /* ---------- site-wide editable fields (also listed in the admin panel) ---------- */
    var MENU_DEFAULT = [
        '# Branding | Strategy for Designing',
        'Logo Design | #', 'Color Palette Design | #', 'Photography & Image | #',
        'Brochure, Flyer & Catalog Design | #', 'Social Media Kit Design | #', 'Brand Story & Mission | #',
        '# Building Site | Get Found on Google',
        'Website Development | #', 'Google Business Profile Setup | #', 'Facebook Page Setup | #',
        'Instagram Page Setup | #', 'LinkedIn Profile Setup | #', 'Other Social Media Setup | #',
        '# Marketing | Your brand in front of the right buyers.',
        'Meta Ads | #', 'Google Ads | #', 'SEO, AEO & GEO | #',
        'Social Media Management | #', 'Email Marketing | #', 'Lead Management | #'
    ].join('\n');

    var G1 = 'Site-wide: Logo & header', G2 = 'Site-wide: Contact & social', G3 = 'Site-wide: Footer';
    var SHARED = [
        { key: 'brand.a', label: 'Logo text (first word)', def: 'ub', group: G1 },
        { key: 'brand.b', label: 'Logo text (orange word)', def: 'Studio', group: G1 },
        { key: 'nav.cta_text', label: 'Header button text', def: 'Book Free Consultation', group: G1 },
        { key: 'nav.cta_link', label: 'Header button link', def: 'index.html#contact', kind: 'link', group: G1 },
        { key: 'nav.services_menu', label: 'Services menu', def: MENU_DEFAULT, kind: 'menu', group: G1,
          hint: 'Har column "# Title | tagline" se shuru hota hai. Us ke neeche har line "Item name | link". Link khali ya # ho to sirf text dikhega.' },
        { key: 'nav.promo_title', label: 'Menu promo title', def: 'Start with the brand', group: G1 },
        { key: 'nav.promo_text', label: 'Menu promo text', def: 'Every system we build starts from your brand.', kind: 'area', group: G1 },
        { key: 'nav.promo_btn_text', label: 'Menu promo button text', def: 'Contact us', group: G1 },
        { key: 'nav.promo_btn_link', label: 'Menu promo button link', def: 'index.html#contact', kind: 'link', group: G1 },

        { key: 'contact.whatsapp', label: 'WhatsApp number (country code ke saath, sirf digits)', def: '923279655620', group: G2,
          hint: 'Example: 923279655620. Hero button, footer aur contact form isi se WhatsApp link banate hain.' },
        { key: 'contact.whatsapp_display', label: 'WhatsApp number (jaisa screen par dikhana hai)', def: '0327 9655620', group: G2 },
        { key: 'contact.email', label: 'Email', def: 'ubstudio104@gmail.com', group: G2 },
        { key: 'contact.location', label: 'Location', def: 'City Housing Jhelum, Punjab', group: G2 },
        { key: 'social.instagram', label: 'Instagram link', def: '', kind: 'link', group: G2, hint: 'Khali chorein to footer mein yeh button nahi dikhega.' },
        { key: 'social.facebook', label: 'Facebook link', def: '', kind: 'link', group: G2 },
        { key: 'social.linkedin', label: 'LinkedIn link', def: '', kind: 'link', group: G2 },

        { key: 'footer.tagline', label: 'Footer tagline', def: 'Personal brands for professionals who want to be the obvious choice.', kind: 'area', group: G3 },
        { key: 'footer.copyright', label: 'Copyright line', def: '© 2026 ub Studio. All rights reserved.', group: G3 },
        { key: 'footer.privacy_link', label: 'Privacy Policy link', def: '#', kind: 'link', group: G3 }
    ];
    var SHARED_DEF = {};
    SHARED.forEach(function (f) { SHARED_DEF[f.key] = f.def; });

    /* ---------- state ---------- */
    var state = { content: {}, portfolio: null, testimonials: null };
    var lastChromeSig = null, lastPortfolioSig = null, lastTestimonialSig = null;

    function val(k) {
        return Object.prototype.hasOwnProperty.call(state.content, k) && state.content[k] != null ? state.content[k] : SHARED_DEF[k];
    }

    function parseMenu(text) {
        var cols = [], cur = null;
        String(text || '').split('\n').forEach(function (raw) {
            var line = raw.trim();
            if (!line) return;
            var parts;
            if (line.charAt(0) === '#') {
                parts = line.replace(/^#\s*/, '').split('|');
                cur = { title: (parts[0] || '').trim(), tag: (parts[1] || '').trim(), items: [] };
                cols.push(cur);
            } else {
                if (!cur) { cur = { title: '', tag: '', items: [] }; cols.push(cur); }
                var i = line.lastIndexOf('|');
                var label = i >= 0 ? line.slice(0, i).trim() : line;
                var href = i >= 0 ? line.slice(i + 1).trim() : '';
                cur.items.push({ label: label, href: href });
            }
        });
        return cols;
    }

    /* ---------- header + footer ---------- */
    var arrowSvg = '<svg class="w-3 h-3 transition-transform group-hover:rotate-180" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg>';

    function headerHtml(page) {
        var cols = parseMenu(val('nav.services_menu'));
        var cta = esc(safeUrl(val('nav.cta_link')));
        var ctaText = esc(val('nav.cta_text'));
        var cls = 'hover:text-accent transition duration-300';
        var active = 'text-accent transition duration-300';
        var colsHtml = cols.map(function (c) {
            return '<div class="flex flex-col min-w-0">' +
                '<h3 class="text-white font-serif italic text-2xl mb-1">' + esc(c.title) + '</h3>' +
                '<p class="text-textMuted text-xs mb-4 pb-4 border-b border-borderSubtle">' + esc(c.tag) + '</p>' +
                '<ul class="space-y-1">' + c.items.map(function (it) {
                    var linked = it.href && it.href !== '#';
                    return '<li>' + (linked
                        ? '<a href="' + esc(safeUrl(it.href)) + '" class="block py-1.5 text-sm text-textMuted hover:text-accent transition duration-200">' + esc(it.label) + '</a>'
                        : '<span class="block py-1.5 text-sm text-textMuted">' + esc(it.label) + '</span>') + '</li>';
                }).join('') + '</ul></div>';
        }).join('');

        return '' +
        '<nav class="fixed top-6 left-1/2 -translate-x-1/2 w-[95%] max-w-6xl z-50" aria-label="Main">' +
          '<div class="relative bg-cardBg/80 backdrop-blur-md border border-borderSubtle rounded-full px-6 py-3 flex justify-between items-center shadow-lg">' +
            '<a href="index.html" class="font-serif italic text-2xl font-semibold tracking-wide text-white shrink-0">' + esc(val('brand.a')) + ' <span class="text-accent">' + esc(val('brand.b')) + '</span></a>' +
            '<div class="hidden md:flex absolute left-1/2 -translate-x-1/2 items-center space-x-8 text-sm font-medium text-textMuted h-full">' +
              '<a href="index.html" class="' + (page === 'home' ? active : cls) + '">Home</a>' +
              '<div class="group py-4 cursor-pointer">' +
                '<button type="button" aria-haspopup="true" class="' + cls + ' flex items-center gap-1">Services ' + arrowSvg + '</button>' +
                '<div class="mega-menu absolute left-1/2 -translate-x-1/2 top-full mt-2 w-[900px] max-w-[94vw] opacity-0 invisible transition-all duration-300 ease-out z-50">' +
                  '<div class="bg-cardBg border border-borderSubtle rounded-2xl p-8 grid gap-8 shadow-[0_20px_50px_rgba(0,0,0,0.7)] text-left cursor-default" style="grid-template-columns:repeat(' + Math.max(cols.length, 1) + ',minmax(0,1fr)) minmax(0,1.15fr)">' +
                    colsHtml +
                    '<div class="flex flex-col pl-6 border-l border-borderSubtle justify-start pt-2">' +
                      '<h3 class="text-white font-serif italic text-3xl mb-4 leading-tight">' + esc(val('nav.promo_title')) + '</h3>' +
                      '<p class="text-textMuted text-sm mb-8 leading-relaxed">' + esc(val('nav.promo_text')) + '</p>' +
                      '<a href="' + esc(safeUrl(val('nav.promo_btn_link'))) + '" class="inline-block self-start bg-white hover:bg-gray-200 text-black font-semibold px-6 py-3 rounded-md transition duration-300 text-sm text-center">' + esc(val('nav.promo_btn_text')) + '</a>' +
                    '</div>' +
                  '</div>' +
                '</div>' +
              '</div>' +
              '<a href="about.html" class="' + (page === 'about' ? active : cls) + '">About Us</a>' +
              '<a href="index.html#portfolio" class="' + cls + '">Portfolio</a>' +
              '<a href="index.html#contact" class="' + cls + '">Contact</a>' +
            '</div>' +
            '<div class="flex items-center gap-4 shrink-0">' +
              '<a href="' + cta + '" class="hidden sm:inline-block bg-accent hover:bg-orange-600 text-white text-sm font-medium px-6 py-2.5 rounded-full transition duration-300 shadow-[0_0_15px_rgba(238,98,11,0.3)] hover:shadow-[0_0_20px_rgba(238,98,11,0.5)]">' + ctaText + '</a>' +
              '<button type="button" data-ub-menu-btn class="md:hidden text-textMain focus:outline-none" aria-label="Open menu" aria-controls="ub-mobile-menu" aria-expanded="false">' +
                '<svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16"></path></svg>' +
              '</button>' +
            '</div>' +
          '</div>' +
        '</nav>' +
        '<div id="ub-mobile-menu" class="fixed inset-x-0 top-24 z-40 mx-auto w-[95%] max-w-6xl md:hidden hidden" aria-hidden="true">' +
          '<div class="bg-cardBg/95 backdrop-blur-md border border-borderSubtle rounded-3xl p-6 shadow-lg">' +
            '<nav aria-label="Mobile" class="flex flex-col gap-1 text-lg text-textMain">' +
              '<a href="index.html" class="py-3 border-b border-borderSubtle hover:text-accent' + (page === 'home' ? ' text-accent' : '') + '">Home</a>' +
              '<a href="about.html" class="py-3 border-b border-borderSubtle hover:text-accent' + (page === 'about' ? ' text-accent' : '') + '">About Us</a>' +
              '<a href="index.html#portfolio" class="py-3 border-b border-borderSubtle hover:text-accent">Portfolio</a>' +
              '<a href="index.html#contact" class="py-3 hover:text-accent">Contact</a>' +
            '</nav>' +
            '<a href="' + cta + '" class="mt-6 block text-center bg-accent hover:bg-orange-600 text-white font-medium px-6 py-3.5 rounded-full transition duration-300 shadow-[0_0_20px_rgba(238,98,11,0.3)]">' + ctaText + '</a>' +
          '</div>' +
        '</div>';
    }

    function footerHtml() {
        var pill = 'px-4 py-2 border border-borderSubtle rounded-full text-sm text-textMuted hover:text-accent hover:border-accent transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent';
        var link = 'hover:text-white transition rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent';
        var wa = digits(val('contact.whatsapp'));
        var socials = [];
        [['Instagram', 'social.instagram'], ['Facebook', 'social.facebook'], ['LinkedIn', 'social.linkedin']].forEach(function (s) {
            var u = (val(s[1]) || '').trim();
            if (u) socials.push({ name: s[0], href: safeUrl(u) });
        });
        if (wa) socials.push({ name: 'WhatsApp', href: 'https://wa.me/' + wa });
        var cols = parseMenu(val('nav.services_menu'));

        return '' +
        '<footer class="relative bg-darkBg border-t border-borderSubtle overflow-hidden">' +
          '<span aria-hidden="true" class="pointer-events-none select-none absolute z-0 left-1/2 bottom-0 -translate-x-1/2 translate-y-[38%] whitespace-nowrap font-serif italic leading-none text-textMain/[0.05] text-[20vw]">' + esc(val('brand.a')) + ' ' + esc(val('brand.b')) + '</span>' +
          '<div class="relative z-10 max-w-[90rem] mx-auto px-6 pt-16 md:pt-20">' +
            '<div class="grid gap-12 md:grid-cols-2 lg:grid-cols-5 lg:gap-16">' +
              '<div class="lg:col-span-2">' +
                '<a href="index.html" class="font-serif italic text-5xl md:text-6xl text-textMain rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">' + esc(val('brand.a')) + ' <span class="text-accent">' + esc(val('brand.b')) + '</span></a>' +
                '<p class="mt-6 text-textMuted max-w-sm leading-relaxed">' + esc(val('footer.tagline')) + '</p>' +
                '<div class="mt-8 flex flex-wrap gap-3">' + socials.map(function (s) {
                    return '<a href="' + esc(s.href) + '" target="_blank" rel="noopener" class="' + pill + '">' + esc(s.name) + '</a>';
                }).join('') + '</div>' +
              '</div>' +
              '<nav aria-label="Services"><h3 class="text-accent text-xs uppercase tracking-widest font-bold mb-6">Services</h3><ul class="space-y-3 text-textMuted">' +
                cols.map(function (c) { return '<li>' + esc(c.title) + '</li>'; }).join('') +
              '</ul></nav>' +
              '<nav aria-label="Company"><h3 class="text-accent text-xs uppercase tracking-widest font-bold mb-6">Company</h3><ul class="space-y-3 text-textMuted">' +
                '<li><a href="about.html" class="' + link + '">About</a></li>' +
                '<li><a href="index.html#portfolio" class="' + link + '">Portfolio</a></li>' +
                '<li><a href="index.html#contact" class="' + link + '">Contact</a></li>' +
              '</ul></nav>' +
              '<nav aria-label="Social"><h3 class="text-accent text-xs uppercase tracking-widest font-bold mb-6">Social</h3><ul class="space-y-3 text-textMuted">' +
                socials.map(function (s) { return '<li><a href="' + esc(s.href) + '" target="_blank" rel="noopener" class="' + link + '">' + esc(s.name) + '</a></li>'; }).join('') +
              '</ul></nav>' +
            '</div>' +
            '<div class="mt-24 md:mt-32 pt-8 pb-10 border-t border-borderSubtle flex flex-col sm:flex-row justify-between gap-4 text-sm text-textMuted">' +
              '<p>' + esc(val('footer.copyright')) + '</p>' +
              '<a href="' + esc(safeUrl(val('footer.privacy_link'))) + '" class="' + link + '">Privacy Policy</a>' +
            '</div>' +
          '</div>' +
        '</footer>';
    }

    function renderChrome() {
        var page = document.body.getAttribute('data-page') || '';
        var sig = SHARED.map(function (f) { return val(f.key); }).join('\u0001') + page;
        if (sig === lastChromeSig) return;
        lastChromeSig = sig;
        var h = document.getElementById('site-header'), f = document.getElementById('site-footer');
        if (h) h.innerHTML = headerHtml(page);
        if (f) f.innerHTML = footerHtml();
    }

    /* ---------- editable elements on the page ---------- */
    var originals = new WeakMap();
    function remember(el, kind, getter) {
        var o = originals.get(el) || {};
        if (!(kind in o)) { o[kind] = getter(); originals.set(el, o); }
        return o[kind];
    }
    function has(k) { return Object.prototype.hasOwnProperty.call(state.content, k) && state.content[k] != null; }

    function applyEditable() {
        document.querySelectorAll('[data-edit]').forEach(function (el) {
            var k = el.getAttribute('data-edit');
            var orig = remember(el, 'html', function () { return el.innerHTML; });
            var v = has(k) ? state.content[k] : (k in SHARED_DEF ? SHARED_DEF[k] : null);
            if (v == null) { if (el.innerHTML !== orig) el.innerHTML = orig; }
            else setRich(el, v);
        });
        document.querySelectorAll('[data-edit-img]').forEach(function (el) {
            var k = el.getAttribute('data-edit-img');
            var orig = remember(el, 'src', function () { return el.getAttribute('src'); });
            var v = has(k) && String(state.content[k]).trim() ? safeUrl(state.content[k]) : orig;
            if (el.getAttribute('src') !== v) el.setAttribute('src', v);
        });
        document.querySelectorAll('[data-edit-href]').forEach(function (el) {
            var k = el.getAttribute('data-edit-href');
            var orig = remember(el, 'href', function () { return el.getAttribute('href'); });
            var v = has(k) ? safeUrl(state.content[k]) : orig;
            el.setAttribute('href', v);
        });
        var wa = digits(val('contact.whatsapp'));
        document.querySelectorAll('[data-wa]').forEach(function (el) {
            var t = el.getAttribute('data-wa');
            el.setAttribute('href', 'https://wa.me/' + wa + (t ? '?text=' + encodeURIComponent(t) : ''));
        });
        document.querySelectorAll('[data-mailto]').forEach(function (el) {
            el.setAttribute('href', 'mailto:' + (val('contact.email') || ''));
        });
    }

    /* ---------- portfolio ---------- */
    function tileHtml(p) {
        var hl = !!p.highlight;
        var brand = String(p.brand_label || '');
        var small = brand.length > 12;
        var brandCls = (p.brand_style === 'sans'
            ? 'font-sans font-black tracking-tighter uppercase '
            : 'font-serif italic font-bold tracking-tight ') +
            (small ? 'text-lg md:text-xl leading-tight ' : 'text-2xl md:text-3xl ') +
            (hl ? 'text-accent' : 'text-white') + ' drop-shadow-md';
        var meta = '';
        if (p.client || p.tag) {
            meta = '<div class="flex justify-between items-center text-[10px] text-textMuted tracking-wider uppercase border-t border-white/10 pt-2 font-mono">' +
                '<span>' + (p.client ? 'Client<br><strong class="text-white">' + esc(p.client) + '</strong>' : '') + '</span>' +
                '<span class="text-right">' + (p.tag ? 'Type<br><strong class="text-accent">' + esc(p.tag) + '</strong>' : '') + '</span></div>';
        }
        var alt = [p.brand_label, p.line1, p.line2].filter(Boolean).join(' - ');
        var img = p.image_url
            ? '<img src="' + esc(safeUrl(p.image_url)) + '" alt="' + esc(alt) + '" loading="lazy" class="w-full h-full object-cover transition-all duration-700 group-hover:scale-105">'
            : '<div class="w-full h-full bg-cardBg"></div>';
        return img +
            '<div class="absolute top-3 left-3 right-3 flex justify-between items-start pointer-events-none z-10"><span class="' + brandCls + '">' + esc(brand) + '</span></div>' +
            '<div class="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/40 flex flex-col justify-end p-4 text-center z-10">' +
              '<h3 class="' + (hl ? 'text-accent' : 'text-white') + ' font-extrabold text-sm md:text-base tracking-widest uppercase ' + (meta ? 'mb-6' : 'mb-2') + ' leading-tight drop-shadow-lg">' +
                esc(p.line1 || '') + (p.line2 ? '<br><span class="' + (hl ? 'text-white' : 'text-white/90') + '">' + esc(p.line2) + '</span>' : '') +
              '</h3>' + meta +
            '</div>';
    }

    function renderPortfolio() {
        var grid = document.getElementById('portfolio-grid');
        if (!grid) return;
        var items = state.portfolio || DEF.portfolio || [];
        var sig = JSON.stringify(items);
        if (sig === lastPortfolioSig) return;
        lastPortfolioSig = sig;
        var section = document.getElementById('portfolio');
        if (section) section.style.display = items.length ? '' : 'none';
        grid.textContent = '';
        items.forEach(function (p) {
            var linked = p.link_url && String(p.link_url).trim();
            var t = document.createElement(linked ? 'a' : 'div');
            t.className = 'group relative block overflow-hidden border border-borderSubtle aspect-[4/5] reveal' + (linked ? ' cursor-pointer' : '');
            if (linked) {
                t.setAttribute('href', safeUrl(p.link_url));
                if (/^https?:/i.test(p.link_url)) { t.setAttribute('target', '_blank'); t.setAttribute('rel', 'noopener'); }
            }
            t.innerHTML = tileHtml(p);
            grid.appendChild(t);
        });
        observeReveals();
    }

    /* ---------- testimonials ---------- */
    var rotateTimer = null;
    function renderTestimonials() {
        var box = document.getElementById('testimonial-box');
        if (!box) return;
        var items = state.testimonials || DEF.testimonials || [];
        var sig = JSON.stringify(items);
        if (sig === lastTestimonialSig) return;
        lastTestimonialSig = sig;
        clearInterval(rotateTimer);
        var wrap = document.getElementById('testimonial-wrap');
        if (wrap) wrap.style.display = items.length ? '' : 'none';
        if (!items.length) { box.textContent = ''; return; }
        var idx = 0;
        function show(i) {
            idx = i;
            var t = items[i];
            box.innerHTML =
                '<p class="relative z-10 text-2xl md:text-4xl font-serif italic text-white leading-relaxed mb-8">“' + esc(t.quote) + '”</p>' +
                '<div class="flex flex-col items-center gap-1"><span class="text-white font-bold tracking-wide">' + esc(t.author) + '</span>' +
                '<span class="text-textMuted text-sm">' + esc(t.role || '') + '</span></div>' +
                (items.length > 1 ? '<div class="flex justify-center gap-2 mt-8">' + items.map(function (_, n) {
                    return '<button type="button" data-ub-t="' + n + '" aria-label="Testimonial ' + (n + 1) + '" class="w-2.5 h-2.5 rounded-full ' + (n === i ? 'bg-accent' : 'bg-white/20 hover:bg-white/40') + '"></button>';
                }).join('') + '</div>' : '');
        }
        show(0);
        if (items.length > 1) {
            rotateTimer = setInterval(function () { show((idx + 1) % items.length); }, 8000);
            box.onclick = function (e) {
                var b = e.target.closest('[data-ub-t]');
                if (b) { show(parseInt(b.getAttribute('data-ub-t'), 10)); clearInterval(rotateTimer); }
            };
        }
    }

    /* ---------- scroll reveal ---------- */
    var io = null;
    function observeReveals() {
        var els = document.querySelectorAll('.reveal:not([data-ro])');
        if (!('IntersectionObserver' in window)) {
            els.forEach(function (e) { e.classList.add('is-visible'); });
            return;
        }
        if (!io) {
            io = new IntersectionObserver(function (entries) {
                entries.forEach(function (en) {
                    if (en.isIntersecting) { en.target.classList.add('is-visible'); io.unobserve(en.target); }
                });
            }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
        }
        els.forEach(function (e) { e.setAttribute('data-ro', '1'); io.observe(e); });
    }

    /* ---------- mobile menu (works even though the header is re-drawn) ---------- */
    function setupMenu() {
        function setOpen(open) {
            var menu = document.getElementById('ub-mobile-menu'), btn = document.querySelector('[data-ub-menu-btn]');
            if (!menu || !btn) return;
            menu.classList.toggle('hidden', !open);
            menu.setAttribute('aria-hidden', String(!open));
            btn.setAttribute('aria-expanded', String(open));
            btn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
        }
        document.addEventListener('click', function (e) {
            var btn = e.target.closest('[data-ub-menu-btn]');
            if (btn) { var m = document.getElementById('ub-mobile-menu'); setOpen(m && m.classList.contains('hidden')); return; }
            if (e.target.closest('#ub-mobile-menu a')) setOpen(false);
        });
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setOpen(false); });
    }

    /* ---------- contact form -> leads table ---------- */
    function initForm() {
        var form = document.getElementById('contactForm');
        if (!form) return;
        form.addEventListener('submit', function (e) {
            e.preventDefault();
            var btn = form.querySelector('button[type="submit"]');
            var label = btn.textContent;
            var data = {
                name: form.name.value.trim(),
                email: form.email.value.trim(),
                phone: form.phone.value.trim(),
                profession: form.profession.value,
                message: form.message.value.trim(),
                source: 'website'
            };
            if (form.website && form.website.value) return; // honeypot: bots fill this, people never see it
            btn.disabled = true; btn.textContent = 'Sending...';

            var msg = 'Hello ub Studio!\n\nNew website lead:\nName: ' + data.name + '\nEmail: ' + data.email +
                '\nPhone: ' + data.phone + '\nProfession: ' + data.profession + '\nMessage: ' + data.message;
            var waHref = 'https://wa.me/' + digits(val('contact.whatsapp')) + '?text=' + encodeURIComponent(msg);

            function done(ok) {
                var box = document.getElementById('contact-result');
                form.classList.add('hidden');
                box.classList.remove('hidden');
                box.innerHTML = '<div class="text-center py-10 space-y-5">' +
                    '<p class="font-serif italic text-3xl text-white">' + (ok ? 'Thank you!' : 'Almost there') + '</p>' +
                    '<p class="text-textMuted">' + (ok
                        ? 'We received your request and will get back to you within 24 hours.'
                        : 'We could not save the form just now. Please send it to us on WhatsApp instead.') + '</p>' +
                    '<a href="' + esc(waHref) + '" target="_blank" rel="noopener" class="inline-block bg-accent hover:bg-orange-600 text-white font-medium px-8 py-3 rounded-full transition duration-300">' +
                    (ok ? 'Also message us on WhatsApp' : 'Send on WhatsApp') + '</a></div>';
            }

            if (!configured) { done(false); return; }
            var ctl = ('AbortController' in window) ? new AbortController() : null;
            var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 10000);
            fetch(CFG.SUPABASE_URL + '/rest/v1/leads', {
                method: 'POST',
                headers: apiHeaders({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
                body: JSON.stringify(data),
                signal: ctl ? ctl.signal : undefined
            }).then(function (r) { clearTimeout(timer); done(r.ok); })
              .catch(function () { clearTimeout(timer); done(false); });
        });
    }

    /* ---------- fetching ---------- */
    function rest(path) {
        var ctl = ('AbortController' in window) ? new AbortController() : null;
        var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 8000);
        return fetch(CFG.SUPABASE_URL + '/rest/v1/' + path, {
            headers: apiHeaders(),
            signal: ctl ? ctl.signal : undefined
        }).then(function (r) {
            clearTimeout(timer);
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.json();
        });
    }

    function loadCache() {
        try {
            var c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
            if (c && c.content) { state.content = c.content; state.portfolio = c.portfolio; state.testimonials = c.testimonials; }
        } catch (e) { /* private mode etc: ignore */ }
    }
    function saveCache() {
        try { localStorage.setItem(CACHE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
    }

    function applyAll() {
        renderChrome();
        applyEditable();
        renderPortfolio();
        renderTestimonials();
        observeReveals();
    }

    function refresh() {
        if (!configured) return;
        Promise.all([
            rest('site_content?select=key,value'),
            rest('portfolio?select=*&is_visible=eq.true&order=sort_order.asc,id.asc'),
            rest('testimonials?select=*&is_visible=eq.true&order=sort_order.asc,id.asc')
        ]).then(function (r) {
            var c = {};
            r[0].forEach(function (row) { c[row.key] = row.value; });
            state.content = c; state.portfolio = r[1]; state.testimonials = r[2];
            saveCache();
            applyAll();
        }).catch(function (err) {
            if (window.console) console.warn('ub Studio: showing default content (' + err.message + ')');
        });
    }

    function init() {
        loadCache();
        applyAll();
        setupMenu();
        initForm();
        refresh();
    }

    window.UB = { SHARED: SHARED, esc: esc, safeUrl: safeUrl, richText: richText, parseMenu: parseMenu, digits: digits, configured: configured };

    if (!window.UB_ADMIN) {
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
        else init();
    }
})();
