(() => {
  const track = document.querySelector('.robot-track');
  const movie = window.robotScene?.scrub;
  if (!track || !movie) return;

  const find = selector => track.querySelector(selector);
  const clamp = value => Math.min(1, Math.max(0, value));
  const ease = value => value * value * (3 - 2 * value);
  const grid = find('.tour-grid');
  const pin = find('.tour-pin');
  const art = find('.tour-art');
  const rail = find('.tour-rail');
  const plate = find('.scene-plate');
  const light = find('.stage-light');
  const greeting = find('.live-hello');
  const canvas = find('.live-pose');
  const still = find('.quiet-pose');
  const sceneLink = find('.scene-destination');
  const context = canvas.getContext('2d');
  canvas.width = movie.width;
  canvas.height = movie.height;

  const beats = Array.from(track.querySelectorAll('.tour-beat'));
  const choices = Array.from(rail.querySelectorAll('.rail-choice'));
  const photos = beats.map(beat => beat.querySelector('.inline-scene img'));
  const keys = beats.map(beat => beat.dataset.key);
  const poses = beats.map(beat => Number(beat.dataset.frame));
  const layers = keys.map((key, i) => {
    const layer = i ? document.createElement('div') : find('.color-wash');
    layer.className = 'color-wash color-' + key;
    if (i) plate.insertBefore(layer, light);
    return layer;
  });

  // The extra stop is the bird's takeoff as the client work enters the page.
  const marks = [0, .21, .38, .55, .72, .87, 1];
  const time = [0,.015,.187,.21,.234,.356,.38,.404,.522,.55,.574,.695,.72,.745,.846,.87,.894,1];
  const path = [0,0,23,24,25,39,40,41,55,58,60,75,76,77,88,89,90,104];
  const endPose = path.at(-1);
  function interpolate(value, xs, ys) {
    let i = 1;
    while (i < xs.length - 1 && value > xs[i]) i++;
    const t = clamp((value - xs[i - 1]) / (xs[i] - xs[i - 1] || 1));
    return ys[i - 1] + (ys[i] - ys[i - 1]) * t;
  }
  function chapter(pose) {
    let i = 0;
    while (i < poses.length - 1 && pose > (poses[i] + poses[i + 1]) / 2) i++;
    return i;
  }

  const wide = matchMedia('(min-width:861px) and (min-height:540px) and (min-aspect-ratio:1/1), (min-width:600px) and (max-height:539px) and (min-aspect-ratio:17/9)');
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  // A plain local preview opens the full design, including after a trip to a subpage.
  const localPreview = location.protocol === 'file:' ||
    ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const override = new URLSearchParams(location.search).get('motion');
  let quiet, compact;
  let start = 0, end = 1, offsets = [], ticks = [];
  let viewportWidth = 0, viewportHeight = 0;
  let active = -1, shown = -1, goal = 0, playhead = 0, lastTime = 0, job = 0;
  let presentedPose = NaN;
  let failed = !context;
  function queue() {
    if (!job) job = requestAnimationFrame(paint);
  }

  const capacity = movie.columns * movie.rows;
  // Bound decoded image memory as tile resolution changes.
  const maxSheets = Math.max(3, Math.floor((96 * 1024 * 1024) / (capacity * movie.width * movie.height * 4)));
  const cache = new Map();
  let loading = 0;
  function requestSheet(i) {
    if (i < 0 || i >= movie.sheets.length || cache.has(i) || loading >= 3) return;
    const image = new Image();
    const sheet = {image, ready:false};
    cache.set(i, sheet);
    loading++;
    image.src = 'character/scrub/' + movie.sheets[i];
    image.decode().then(() => { sheet.ready = true; }).catch(() => {
      failed = true;
      measure();
    }).finally(() => { loading--; queue(); });
  }
  function prepare(frame) {
    const center = Math.floor(frame / capacity);
    const target = Math.floor(goal / capacity);
    const direction = goal >= shown ? 1 : -1;
    for (const i of [center, target, center + direction, center - direction, center + 2 * direction]) requestSheet(i);
    if (cache.size <= maxSheets) return;
    const candidates = [...cache.keys()].filter(i => i !== center && i !== target && cache.get(i).ready);
    candidates.sort((a, b) => Math.abs(b - center) - Math.abs(a - center));
    for (const i of candidates.slice(0, cache.size - maxSheets)) cache.delete(i);
  }
  function draw(frame) {
    // Keep the last complete image if decoding lags a fast scroll or a reversal.
    const step = frame > shown ? -1 : 1;
    while (frame !== shown) {
      const sheet = cache.get(Math.floor(frame / capacity));
      if (sheet?.ready) {
        const tile = frame % capacity;
        const x = (tile % movie.columns) * movie.width;
        const y = Math.floor(tile / movie.columns) * movie.height;
        context.clearRect(0, 0, movie.width, movie.height);
        context.drawImage(sheet.image, x, y, movie.width, movie.height, 0, 0, movie.width, movie.height);
        shown = frame;
        canvas.dataset.frame = String(frame);
        break;
      }
      if (shown < 0) break;
      frame += step;
    }
  }

  function present(pose) {
    const i = chapter(pose);
    const position = quiet ? poses[i] : pose;
    if (position === presentedPose) return;
    presentedPose = position;
    if (active !== i) {
      active = i;
      beats.forEach((beat, n) => { beat.hidden = !compact && n !== i; });
      choices.forEach((item, n) => {
        if (n === i) item.setAttribute('aria-current', 'step');
        else item.removeAttribute('aria-current');
      });
      track.dataset.chapter = keys[i];
      canvas.setAttribute('aria-label', photos[i].alt);
      const destination = beats[i].querySelector('.tour-destination');
      sceneLink.hidden = !destination;
      if (destination) {
        sceneLink.href = destination.href;
        sceneLink.setAttribute('aria-label', destination.textContent);
        sceneLink.title = destination.textContent;
      }
      if (quiet && i > 0) {
        still.src = photos[i].getAttribute('src');
        still.alt = photos[i].alt;
      }
    }
    const isHello = quiet ? i === 0 : pose === 0;
    greeting.hidden = !isHello;
    canvas.hidden = isHello || quiet;
    still.hidden = isHello || !quiet;
    for (let n = 1; n < layers.length; n++) {
      const middle = (poses[n - 1] + poses[n]) / 2;
      layers[n].style.opacity = ease(clamp((position - middle + 5) / 10));
    }
    const zoom = ease(clamp((position - 5) / 18)) * ease(clamp((endPose - position) / 13));
    light.style.transform = 'translate(' + (position / endPose * 8 - 4) + '%, ' + (-2 * zoom) + '%)';
  }
  function progress() {
    return compact ? interpolate(scrollY, offsets, marks) : clamp((scrollY - start) / (end - start));
  }
  function paint(now) {
    job = 0;
    const p = progress();
    const pose = interpolate(p, time, path);
    if (quiet) {
      present(pose);
      rail.style.setProperty('--progress', interpolate(p, marks, ticks));
      return;
    }
    goal = Math.round(pose * movie.step);
    const elapsed = Math.min(64, Math.max(1, now - lastTime));
    if (!lastTime || scrollY < start - 2 || scrollY > end + 2) playhead = goal;
    else playhead += (goal - playhead) * (1 - Math.exp(-elapsed / 48));
    if (Math.abs(goal - playhead) < .33) playhead = goal;
    lastTime = now;
    const desired = Math.round(playhead);
    prepare(desired);
    draw(desired);
    const visiblePose = Math.max(0, shown) / movie.step;
    present(visiblePose);
    rail.style.setProperty('--progress', interpolate(visiblePose, [...poses, endPose], ticks));
    if (playhead !== goal) queue();
  }

  function measure() {
    presentedPose = NaN;
    const previousCompact = compact;
    const previous = viewportWidth && scrollY >= start && scrollY <= end ? progress() : null;
    const widthChanged = Math.abs(innerWidth - viewportWidth) > 8;
    const nextQuiet = failed || override === 'off' ||
      (!localPreview && override !== 'on' && reduced.matches);
    const nextCompact = !wide.matches;
    if (compact !== nextCompact || quiet !== nextQuiet) {
      compact = nextCompact;
      quiet = nextQuiet;
      track.classList.add('tour-live');
      track.classList.toggle('tour-compact', compact);
      track.classList.toggle('tour-quiet', quiet);
      art.hidden = rail.hidden = false;
      (compact ? grid : pin).append(rail);
      for (const source of track.querySelectorAll('picture source')) source.media = quiet ? 'all' : 'not all';
      beats.forEach((beat, i) => { beat.hidden = !compact && i !== Math.max(active, 0); });
      active = -1;
      lastTime = 0;
    }
    viewportWidth = innerWidth;
    viewportHeight = innerHeight;
    const mast = document.querySelector('.mast').getBoundingClientRect().height;
    start = scrollY + track.getBoundingClientRect().top - mast;
    if (compact) {
      const top = mast + art.offsetHeight + rail.offsetHeight;
      offsets = beats.map(beat => scrollY + beat.getBoundingClientRect().top - top);
      end = Math.max(offsets.at(-1) + 1, scrollY + grid.getBoundingClientRect().bottom - top);
      offsets.push(end);
    } else {
      end = start + Math.max(1, track.offsetHeight - pin.offsetHeight);
    }
    const bounds = rail.querySelector('.rail-choices').getBoundingClientRect();
    ticks = choices.map(a => clamp((a.getBoundingClientRect().left - bounds.left) / (bounds.width || 1))).concat(1);
    if (previous !== null && (previousCompact !== compact || (compact && widthChanged))) {
      window.scrollTo({top: compact ? interpolate(previous, marks, offsets) : start + previous * (end - start), behavior:'instant'});
    }
    queue();
  }
  function jump(key, animate) {
    const i = keys.indexOf(key === 'parts' ? 'antenna' : key);
    if (i < 0) return;
    const top = compact ? offsets[i] : start + marks[i] * (end - start);
    window.scrollTo({top: Math.max(0, top), behavior: animate && !quiet ? 'smooth' : 'instant'});
  }
  function fromHash() {
    if (location.hash.startsWith('#tour-')) jump(location.hash.slice(6), false);
  }
  track.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a');
    if (!link) return;
    if (link.matches('.tour-destination,.scene-destination,.skip-robot') && link.hash === '#work') {
      event.preventDefault();
      if (location.hash !== '#work') history.pushState(null, '', '#work');
      document.querySelector('#work').scrollIntoView({block:'start', behavior: quiet ? 'instant' : 'smooth'});
      document.querySelector('#medica-heading').focus({preventScroll:true});
    } else if (link.classList.contains('rail-choice')) {
      event.preventDefault();
      if (location.hash !== link.hash) history.pushState(null, '', link.hash);
      jump(link.dataset.stop, true);
    }
  });
  window.addEventListener('scroll', queue, {passive:true});
  window.addEventListener('resize', () => {
    if (innerWidth !== viewportWidth || innerHeight !== viewportHeight) measure();
  });
  window.addEventListener('hashchange', fromHash);
  window.addEventListener('pageshow', event => { measure(); if (!event.persisted) fromHash(); });
  wide.addEventListener('change', measure);
  reduced.addEventListener('change', measure);
  document.fonts?.ready.then(measure);
  measure();
  fromHash();
})();
