/* Navigation, progressive motion and manual portrait controls. No dependencies. */
(() => {
  'use strict';
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const desktop = matchMedia('(min-width: 1181px)');
  const menu = document.querySelector('#mobile-menu');
  const trigger = document.querySelector('.menu-toggle');
  if (menu && trigger && typeof menu.showModal === 'function') {
    document.documentElement.classList.add('has-menu');
    trigger.hidden = false;
    const close = () => {
      menu.close();
      document.body.classList.remove('menu-open');
      trigger.setAttribute('aria-expanded', 'false');
    };
    trigger.addEventListener('click', () => {
      menu.showModal();
      document.body.classList.add('menu-open');
      trigger.setAttribute('aria-expanded', 'true');
    });
    menu.querySelector('.menu-close').addEventListener('click', close);
    menu.addEventListener('cancel', event => { event.preventDefault(); close(); });
    menu.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return;
      const focusable = [...menu.querySelectorAll('button:not(:disabled), a[href], [tabindex="0"]')]
        .filter(element => element.getClientRects().length);
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault(); first.focus();
      }
    });
    menu.addEventListener('close', () => {
      if (menu.open) return;
      document.body.classList.remove('menu-open');
      trigger.setAttribute('aria-expanded', 'false');
    });
    menu.addEventListener('click', event => {
      if (event.target === menu) {
        const rect = menu.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close();
      }
    });
    menu.querySelectorAll('a').forEach(link => link.addEventListener('click', event => {
      const url = new URL(link.href, location.href);
      const isHome = pathname => pathname === '/' || pathname.endsWith('/index.html');
      if (url.hash && url.origin === location.origin && (url.pathname === location.pathname || (isHome(url.pathname) && isHome(location.pathname)))) {
        const target = document.getElementById(decodeURIComponent(url.hash.slice(1)));
        if (target) {
          event.preventDefault(); close();
          history.pushState(null, '', url.hash);
          target.scrollIntoView({behavior: reducedMotion.matches ? 'auto' : 'smooth'});
          target.setAttribute('tabindex', '-1'); target.focus({preventScroll: true});
          return;
        }
      }
      close();
    }));
    desktop.addEventListener('change', () => { if (desktop.matches && menu.open) close(); });
  }
  const currentIsContact = location.pathname.endsWith('/contact.html');
  document.querySelectorAll('.desktop-nav a, .mobile-menu nav a').forEach(link => {
    const url = new URL(link.href, location.href);
    if (!url.hash && (currentIsContact === url.pathname.endsWith('/contact.html'))) link.setAttribute('aria-current', 'page');
  });

  const header = document.querySelector('.site-header');
  const backToTop = document.querySelector('.back-to-top');
  let scheduled = false;
  function updateScroll() {
    header?.classList.toggle('is-scrolled', scrollY > 20);
    if (backToTop) backToTop.hidden = scrollY < 700;
    scheduled = false;
  }
  addEventListener('scroll', () => {
    if (!scheduled) { scheduled = true; requestAnimationFrame(updateScroll); }
  }, {passive: true});
  updateScroll();

  if ('IntersectionObserver' in window && !reducedMotion.matches) {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) { entry.target.classList.add('is-visible'); observer.unobserve(entry.target); }
      });
    }, {threshold: .05, rootMargin: '0px 0px 40px 0px'});
    document.querySelectorAll('[data-reveal]').forEach(element => {
      if (element.getBoundingClientRect().top > innerHeight) {
        element.classList.add('will-reveal'); observer.observe(element);
      }
    });
    document.addEventListener('focusin', event => event.target.closest('.will-reveal')?.classList.add('is-visible'));
  }

  const slider = document.querySelector('#founderSlider');
  if (slider) {
    const slides = [...slider.children];
    const dots = [...document.querySelectorAll('[data-slide-to]')];
    let active = 0, startX = 0;
    const select = index => {
      active = (index + slides.length) % slides.length;
      slider.style.transform = `translateX(-${active * 100}%)`;
      slides.forEach((slide, i) => slide.setAttribute('aria-hidden', String(i !== active)));
      dots.forEach((dot, i) => { dot.classList.toggle('active', i === active); dot.setAttribute('aria-pressed', String(i === active)); });
    };
    dots.forEach(dot => dot.addEventListener('click', () => select(Number(dot.dataset.slideTo))));
    document.querySelectorAll('[data-slide]').forEach(button => button.addEventListener('click', () => select(active + (button.dataset.slide === 'next' ? 1 : -1))));
    slider.addEventListener('touchstart', event => { startX = event.changedTouches[0].clientX; }, {passive: true});
    slider.addEventListener('touchend', event => {
      const distance = event.changedTouches[0].clientX - startX;
      if (Math.abs(distance) > 50) select(active + (distance < 0 ? 1 : -1));
    }, {passive: true});
    select(0);
  }
})();
