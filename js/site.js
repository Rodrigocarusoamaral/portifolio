const $ = s => document.querySelector(s), calm = matchMedia('(prefers-reduced-motion: reduce)');

// Opening: a still of the court is always there; the live 3D court fades in over it when it can
const hero = $('.stage'), box = $('#court'), cv = $('#courtCanvas'), hint = $('#hint');
if (!calm.matches && !navigator.connection?.saveData) import('./court.js').then(({ mountCourt }) => {
  const court = mountCourt(cv, { onReady: () => requestAnimationFrame(() => box.classList.add('on')) });
  let seen = true;
  const sync = () => court.play(seen && !document.hidden && !calm.matches);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; sync(); }).observe(hero);
  document.addEventListener('visibilitychange', sync); calm.addEventListener('change', sync);
  addEventListener('scroll', () => court.scroll(Math.min(1, scrollY / innerHeight)), { passive: true });
  const at = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2]; };
  hero.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') court.point(...at(e)); }, { passive: true });
  box.addEventListener('click', e => { if (court.hit(...at(e))) hint.classList.add('gone'); });
  hint.hidden = false;
}).catch(() => {}); // no WebGL: the still stays

// Experience: the ball moves up the court with the role being read
const roles = [...document.querySelectorAll('#roles li')], spots = [[78, 229], [45, 206], [80, 177], [45, 131]], dot = $('#dot');
const follow = () => {
  let i = 0; roles.forEach((r, k) => { if (r.getBoundingClientRect().top < innerHeight * .55) i = k; });
  dot.style.transform = `translate(${spots[i][0]}px,${spots[i][1]}px)`;
};
addEventListener('scroll', follow, { passive: true }); addEventListener('resize', follow); follow();

// Films open in place; without script the links go to YouTube
const film = $('#film'), fbox = $('#filmBox');
document.addEventListener('click', e => {
  const a = e.target.closest('[data-vid]'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  const f = document.createElement('iframe');
  f.src = `https://www.youtube-nocookie.com/embed/${a.dataset.vid}?autoplay=1&rel=0`; f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true;
  f.referrerPolicy = 'strict-origin-when-cross-origin'; f.title = a.querySelector('strong').textContent;
  fbox.replaceChildren(f); film.showModal();
});
$('#filmClose').onclick = () => film.close();
film.addEventListener('click', e => { if (e.target === film) film.close(); });
film.addEventListener('close', () => fbox.replaceChildren());
