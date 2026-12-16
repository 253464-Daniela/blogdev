(function () {
  const cfg = window.MICH_BLOG_CONFIG;
  const avatars = window.MICH_AVATARS || {};
  const viewport = document.getElementById("app-viewport");
  const footerNote = document.getElementById("footer-note");

  const STORAGE_KEYS = {
    unlocked: "mich_camera_unlocked",
    pics: "mich_custom_pics_v1",
    guestbook: "mich_guestbook_entries_v2",
    visits: "mich_guestbook_visits_v2"
  };

  let state = {
    cameraUnlocked: sessionStorage.getItem(STORAGE_KEYS.unlocked) === "1",
    picFilter: "todas",
    quizIndex: 0,
    quizLives: 3,
    quizPoints: 0,
    quizSolved: false,
    quizFeedback: "",
    nowPlayingOpen: false,
    nowPlayingTrack: null
  };

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getStoredPics() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.pics) || "[]");
      return [...saved, ...cfg.starterPics];
    } catch {
      return [...cfg.starterPics];
    }
  }

  function saveUploadedPic(pic) {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.pics) || "[]");
      saved.unshift(pic);
      localStorage.setItem(STORAGE_KEYS.pics, JSON.stringify(saved));
    } catch {
      // Ignora si el almacenamiento está lleno
    }
  }

  function getLocalGuestbookEntries() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.guestbook) || "null");
      if (Array.isArray(saved) && saved.length) return saved;
    } catch {
      // Usa mensajes iniciales
    }
    return [...(cfg.starterGuestbook || [])];
  }

  function formatGuestbookDate(isoOrDate) {
    const d = isoOrDate ? new Date(isoOrDate) : new Date();
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString("es-MX") + " · " +
      d.toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" });
  }

  function isSupabaseConfigured() {
    return Boolean(cfg.supabase && cfg.supabase.url && cfg.supabase.anonKey);
  }

  function sanitizeWebsiteUrl(raw) {
    const val = (raw || "").trim();
    if (!val || val === "http://" || val === "https://") return "";
    if (/^https?:\/\//i.test(val)) return val;
    return "https://" + val;
  }

  function getSupabaseHeaders(extra = {}) {
    const headers = { apikey: cfg.supabase.anonKey, ...extra };
    if (cfg.supabase.anonKey && !cfg.supabase.anonKey.startsWith("sb_publishable_")) {
      headers.Authorization = `Bearer ${cfg.supabase.anonKey}`;
    }
    return headers;
  }

  async function fetchGuestbookEntries() {
    if (!isSupabaseConfigured()) return getLocalGuestbookEntries();
    const base = cfg.supabase.url.replace(/\/+$/, "");
    const res = await fetch(`${base}/rest/v1/guestbook?select=id,name,nickname,website,message,created_at&order=created_at.desc&limit=100`, {
      headers: getSupabaseHeaders()
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows = await res.json();
    return rows.map(row => ({
      id: String(row.id),
      name: row.name || "",
      nickname: row.nickname || "",
      website: row.website || "",
      date: formatGuestbookDate(row.created_at),
      message: row.message || ""
    }));
  }

  async function postGuestbookEntry(entry) {
    if (!isSupabaseConfigured()) {
      const updated = [
        { id: "gb-" + Date.now(), ...entry, date: formatGuestbookDate(new Date()) },
        ...getLocalGuestbookEntries()
      ];
      localStorage.setItem(STORAGE_KEYS.guestbook, JSON.stringify(updated));
      return updated;
    }
    const base = cfg.supabase.url.replace(/\/+$/, "");
    const res = await fetch(`${base}/rest/v1/guestbook`, {
      method: "POST",
      headers: getSupabaseHeaders({
        "Content-Type": "application/json",
        Prefer: "return=minimal"
      }),
      body: JSON.stringify({
        name: entry.name,
        nickname: entry.nickname || null,
        website: entry.website || null,
        message: entry.message
      })
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return fetchGuestbookEntries();
  }

  function formatPostDate(isoOrDate) {
    const d = isoOrDate ? new Date(isoOrDate) : new Date();
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString("es-MX");
  }

  function splitParagraphs(text) {
    return String(text || "")
      .split(/\n+/)
      .map(s => s.trim())
      .filter(Boolean);
  }

  async function fetchPosts() {
    const staticPosts = Array.isArray(cfg.posts) ? cfg.posts : [];
    if (!isSupabaseConfigured()) return staticPosts;
    const base = cfg.supabase.url.replace(/\/+$/, "");
    const res = await fetch(`${base}/rest/v1/posts?select=id,title,body,created_at&order=created_at.desc&limit=100`, {
      headers: getSupabaseHeaders()
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows = await res.json();
    const remotePosts = rows.map(row => ({
      id: String(row.id),
      remote: true,
      title: row.title || "sin título",
      date: formatPostDate(row.created_at),
      paragraphs: splitParagraphs(row.body)
    }));
    const remoteTitles = new Set(remotePosts.map(p => p.title.trim().toLowerCase()));
    const remainingStatic = staticPosts.filter(p => !remoteTitles.has((p.title || "").trim().toLowerCase()));
    return [...remotePosts, ...remainingStatic];
  }

  async function createRemotePost(adminKey, title, body) {
    const base = cfg.supabase.url.replace(/\/+$/, "");
    const res = await fetch(`${base}/rest/v1/rpc/create_post`, {
      method: "POST",
      headers: getSupabaseHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        admin_key: adminKey,
        p_title: title,
        p_body: body
      })
    });
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const err = await res.json();
        if (err && err.message) msg = err.message;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }
    return true;
  }

  async function deleteRemotePost(adminKey, id) {
    const base = cfg.supabase.url.replace(/\/+$/, "");
    const res = await fetch(`${base}/rest/v1/rpc/delete_post`, {
      method: "POST",
      headers: getSupabaseHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        admin_key: adminKey,
        p_id: Number(id)
      })
    });
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const err = await res.json();
        if (err && err.message) msg = err.message;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }
    return true;
  }

  function formatPicShortDate(isoOrDate) {
    const d = isoOrDate ? new Date(isoOrDate) : new Date();
    if (Number.isNaN(d.getTime())) return "";
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const yy = String(d.getFullYear()).slice(-2);
    return `${dd}.${mm}.${yy}`;
  }

  async function fetchPics() {
    const staticPics = Array.isArray(cfg.starterPics) ? cfg.starterPics : [];
    if (!isSupabaseConfigured()) return staticPics;
    const base = cfg.supabase.url.replace(/\/+$/, "");
    const res = await fetch(`${base}/rest/v1/pics?select=id,caption,category,image_data,created_at&order=created_at.desc&limit=100`, {
      headers: getSupabaseHeaders()
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows = await res.json();
    const remotePics = rows.map(row => ({
      id: "rpic-" + row.id,
      remoteId: row.id,
      remote: true,
      caption: row.caption || "mi foto ♡",
      category: row.category || "yo",
      date: formatPicShortDate(row.created_at),
      dataUrl: row.image_data || ""
    }));
    return [...remotePics, ...staticPics];
  }

  function compressImageFile(file, maxSide = 1000, quality = 0.82) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("read_error"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("img_error"));
        img.onload = () => {
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (w > maxSide || h > maxSide) {
            if (w >= h) {
              h = Math.round((h * maxSide) / w);
              w = maxSide;
            } else {
              w = Math.round((w * maxSide) / h);
              h = maxSide;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL("image/jpeg", quality));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function createRemotePic(adminKey, caption, category, imageData) {
    const base = cfg.supabase.url.replace(/\/+$/, "");
    const res = await fetch(`${base}/rest/v1/rpc/create_pic`, {
      method: "POST",
      headers: getSupabaseHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        admin_key: adminKey,
        p_caption: caption,
        p_category: category,
        p_image_data: imageData
      })
    });
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const err = await res.json();
        if (err && err.message) msg = err.message;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }
    return true;
  }

  async function deleteRemotePic(adminKey, id) {
    const base = cfg.supabase.url.replace(/\/+$/, "");
    const res = await fetch(`${base}/rest/v1/rpc/delete_pic`, {
      method: "POST",
      headers: getSupabaseHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        admin_key: adminKey,
        p_id: Number(id)
      })
    });
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const err = await res.json();
        if (err && err.message) msg = err.message;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }
    return true;
  }

  function bumpVisitCounter() {
    let visits = Number(localStorage.getItem(STORAGE_KEYS.visits) || "0");
    if (!sessionStorage.getItem("mich_visited")) {
      visits += 1;
      localStorage.setItem(STORAGE_KEYS.visits, String(visits));
      sessionStorage.setItem("mich_visited", "1");
    }
    return visits;
  }

  function getRoute() {
    const hash = window.location.hash.replace(/^#\/?/, "").trim().toLowerCase();
    return hash || "home";
  }

  function navigate(route) {
    window.location.hash = `#${route}`;
  }

  function renderSampleSceneSvg(scene, palette) {
    const [c1, c2] = palette || ["#f7c6d9", "#fbe9c8"];
    const icons = {
      sunset: `<circle cx="96" cy="54" r="20" fill="#FFF7DF" fill-opacity="0.85"/><path d="M0 105 Q46 82 96 98 T192 94 L192 140 L0 140 Z" fill="#C48BA3" fill-opacity="0.45"/>`,
      mirror: `<rect x="64" y="24" width="64" height="90" rx="32" fill="#FFF8FA" fill-opacity="0.7" stroke="#5C4048" stroke-opacity="0.45" stroke-width="1.5"/><circle cx="96" cy="58" r="11" fill="#BA9AA9" fill-opacity="0.55"/>`,
      coffee: `<rect x="70" y="54" width="52" height="54" rx="8" fill="#FFF7FA" fill-opacity="0.8" stroke="#5C4048" stroke-opacity="0.4" stroke-width="1.5"/><path d="M122 66 H134 C140 66 140 88 134 88 H122" stroke="#5C4048" stroke-opacity="0.4" stroke-width="2" fill="none"/>`,
      flowers: `<circle cx="96" cy="68" r="14" fill="#FFF7FA" fill-opacity="0.8"/><circle cx="76" cy="56" r="10" fill="#F2B8CD" fill-opacity="0.75"/><circle cx="116" cy="58" r="10" fill="#F2B8CD" fill-opacity="0.75"/><circle cx="96" cy="68" r="5" fill="#F7EEBE"/>`,
      film: `<rect x="52" y="44" width="88" height="56" rx="8" fill="#FFF7FA" fill-opacity="0.78" stroke="#5C4048" stroke-opacity="0.45" stroke-width="1.5"/><circle cx="96" cy="72" r="16" stroke="#5C4048" stroke-opacity="0.45" stroke-width="1.5" fill="none"/>`,
      clouds: `<path d="M48 82 C48 70 62 64 72 70 C78 56 104 56 112 70 C124 66 138 74 138 84 Z" fill="#FFF9FC" fill-opacity="0.85"/>`
    };
    return `<svg viewBox="0 0 192 140" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
      <defs><linearGradient id="g-${scene}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs>
      <rect width="192" height="140" fill="url(#g-${scene})"/>
      ${icons[scene] || icons.film}
    </svg>`;
  }

  // =========================================================
  // 01 · HOME
  // =========================================================
  function renderHome() {
    footerNote.textContent = "♡ bienvenido al blog personal de mich · '26 ♡";
    viewport.innerHTML = `
      <div class="home-stage">
        <div class="lace-ribbon lace-ribbon--top" aria-hidden="true"></div>
        <div class="lace-ribbon lace-ribbon--bottom" aria-hidden="true"></div>

        <div class="home-avatar-wrap">
          <img class="home-avatar-img" src="${avatars.home || ""}" alt="Avatar de Mich" />
        </div>

        <nav class="nav-menu-card" aria-label="Menú principal del blog">
          <span class="nav-menu-card__tape" aria-hidden="true"></span>
          <div class="nav-menu-card__header">
            <span class="nav-menu-card__pfp"><img src="${avatars.home || ""}" alt="" /></span>
            <span class="nav-menu-card__title">${escapeHtml(cfg.siteTitle)}</span>
          </div>
          <div class="nav-menu-card__links">
            <a class="nav-menu-card__link" href="#about">sobre mí</a>
            <a class="nav-menu-card__link" href="#posts">posts</a>
            <a class="nav-menu-card__link" href="#mycamera">pics</a>
            <a class="nav-menu-card__link" href="#guestbook">guestbook</a>
            <a class="nav-menu-card__link" href="#minibar">minibar</a>
          </div>
        </nav>

        <div class="home-pet-wrap">
          <div id="home-pet-bubble" class="home-pet-bubble" role="status" aria-live="polite">hola ♡</div>
          <button id="home-pet-btn" class="home-pet-btn" type="button" aria-label="Saludar al perrito dálmata">
            <img class="home-pet-img" src="img/dalmatian-pet.png" alt="Perrito dálmata" />
            <svg class="hotspot-cursor-hint home-pet-cursor" viewBox="0 0 24 28" fill="none" aria-hidden="true">
              <path d="M4 2 L4 22 L9.5 17 L13.5 25 L16.8 23.4 L12.8 15.4 L20 15.4 Z" fill="#FFFFFF" stroke="#432B33" stroke-width="1.8" stroke-linejoin="round"/>
            </svg>
          </button>
        </div>
      </div>
    `;

    const petBtn = document.getElementById("home-pet-btn");
    const petBubble = document.getElementById("home-pet-bubble");
    let petTimer = null;
    petBtn.addEventListener("click", () => {
      const showing = !petBubble.classList.contains("is-visible");
      petBubble.classList.toggle("is-visible", showing);
      petBtn.classList.remove("is-hopping");
      void petBtn.offsetWidth;
      petBtn.classList.add("is-hopping");
      clearTimeout(petTimer);
      if (showing) {
        petTimer = setTimeout(() => {
          petBubble.classList.remove("is-visible");
        }, 3500);
      }
    });
  }

  // =========================================================
  // 02 · SOBRE MÍ
  // =========================================================
  function renderAbout() {
    footerNote.textContent = "♡ presentación personal · mich '26 ♡";
    viewport.innerHTML = `
      <div class="subpage-stripes">
        <div class="mauve-panel">
          <div class="top-blush-banner">holaa! soy mich :)</div>
          <div class="subhead-meta">presentación personal · un poquito sobre mí ✿</div>

          <div class="about-card">
            <div class="about-portrait-col">
              <div class="cameo-box">
                <div class="cameo-box__img-wrap">
                  <img src="img/mich-foto.jpg" alt="Foto de Mich" />
                </div>
                <div class="cameo-box__caption">esa soy yo! ♪</div>
              </div>
              <div class="mini-tag-pill">📍 méxico</div>
              <div class="mini-tag-pill">📷 fotos & recuerdos</div>
              <div class="mini-tag-pill">🎧 probablemente escuchando canciones tristes</div>
            </div>

            <div class="about-bio-col">
              <h2>este es el hola mundo de mi blog ✿</h2>
              <div class="about-bio-scroll">
                <p>Hay algo extraño y encantador en tener 19. Eres lo suficientemente mayor como para sentir que deberías tener alguna idea de lo que estás haciendo, pero lo suficientemente joven como para darte cuenta de que, probablemente, no tienes ni la más mínima idea. Yo estoy en algún punto intermedio, resolviendo las cosas sobre la marcha, intentando disfrutar de la chica que soy mientras sueño en silencio con la mujer en la que me estoy convirtiendo.</p>
                <p>Últimamente la vida ha sido bastante rara. La uni, estar lejos de casa, entrenar, hacer pequeños planes en mi cabeza y, de vez en cuando, convencerme de que un martes completamente ordinario es en realidad una escena de película.</p>
                <p>No creo que alguna vez se me pase el deseo de recibir flores, notas escritas a mano, dar paseos largos tomados de la mano y vivir esa clase de amor que se siente como una película antigua. Sigo creyendo en todas esas cosas tontas y hermosas.</p>
                <p>Tengo tantas cosas que quiero hacer, lugares que quiero ver y versiones de mí misma que me gustaría conocer. A veces desearía poder adelantar unos cuantos años y echar un pequeño vistazo a dónde terminaré. Aunque, pensándolo bien, supongo que eso arruinaría toda la diversión del futuro no?</p>
                <p>Creo que hay cierta belleza en esta etapa particular de la vida, incluso cuando se siente un poco monótona. Los años intermedios. Los años en los que descubres qué te gusta, qué no vas a tolerar, quién quieres ser y con qué tipo de vida quieres despertar cada mañana. No hay grandes historias ocurriendo en este momento, ni giros de trama particularmente emocionantes. Solo pequeños instantes que probablemente no parecerán importantes hasta mucho después y tal vez eso sea suficiente para mí por ahora.</p>
                <p>He estado pensando mucho en la vida que quiero crear para mí. Más que nada, quiero una vida que se sienta mía. Una llena de personas que adoro, cosas que me inspiren, pequeñas aventuras, independencia financiera y mañanas a las que no me dé miedo despertar.</p>
                <p>Quiero tomar más fotos, escribir más, arreglarme sin ningún motivo y dejar de sentir que tengo que esperar a que pase algo emocionante para poder disfrutar de mi vida.</p>
                <p>Los 19 casi 20, se sienten como una edad tan peculiar. Todavía hay mucha inocencia en mí o al menos por el momento todavía btw, hace unos días sentí como que algo se apagó dentro de mí por razones externas a mi poder de hacer algo, pero ya pasó y pensar en eso no sirve de nada, pero ya x, pero también esta creciente conciencia de que la vida está pasando esté lista o no y eso me da ansiedad. Supongo que estoy intentando estar un poco más presente para vivirla.</p>
                <p>Así que, por ahora aquí estaré, escuchando mi música favorita, soñando despierta con el futuro y coleccionando pequeños momentos dondequiera que pueda encontrarlos.</p>
                <p>Quizás este no sea el capítulo más extraordinario de mi vida, pero tengo el presentimiento de que algún día lo voy a extrañar. Y creo que eso es bastante lindo.</p>
                <p>Al final, escribo y guardo todo esto con la ilusión de que, dentro de unos años, mis hijos puedan leerlo y conocer quién era su mamá antes de serlo. Y espero de todo corazón que, para cuando ese día llegue, haya cumplido ese sueño de casarme con el amor de mi vida.</p>
              </div>
            </div>
          </div>

          <div class="panel-bottom-bar panel-bottom-bar--end">
            <a class="back-home-btn" href="#home">✦ back to home ✦</a>
          </div>
        </div>
      </div>
    `;
  }

  // =========================================================
  // 03 · MY CAMERA (Password Blur Lock + Unlocked Pics)
  // =========================================================
  function renderMyCamera() {
    if (!state.cameraUnlocked) {
      footerNote.textContent = "";
      viewport.innerHTML = `
        <div class="camera-plaid-stage">
          <div class="camera-header">
            <h1 class="camera-title">my camera</h1>
            <form id="camera-pw-form" class="password-row">
              <label for="camera-pw-input">password:</label>
              <input id="camera-pw-input" class="password-input" type="password" placeholder="enter" autocomplete="off" />
              <button class="password-go-btn" type="submit">Go</button>
              <span id="pw-error" class="pw-error-msg"></span>
            </form>
            <div class="forgot-pw-row">
              <a class="retro-link camera-quiz-link" href="#quiz">¿no te la sabes? juega el quiz sobre mí para descubrirla →</a>
            </div>
          </div>

          <div class="camera-scene-row">
            <div class="retro-camera-body">
              <svg class="camera-shell-svg" viewBox="0 0 540 330" fill="none" preserveAspectRatio="none" aria-hidden="true">
                <defs>
                  <filter id="camWobble" x="-2%" y="-2%" width="104%" height="104%">
                    <feTurbulence type="fractalNoise" baseFrequency="0.025" numOctaves="2" seed="11" result="n"/>
                    <feDisplacementMap in="SourceGraphic" in2="n" scale="2.2" xChannelSelector="R" yChannelSelector="G"/>
                  </filter>
                  <filter id="camGrain" x="0" y="0" width="100%" height="100%">
                    <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="5" result="g"/>
                    <feColorMatrix in="g" type="matrix" values="0 0 0 0 0.25  0 0 0 0 0.14  0 0 0 0 0.12  0 0 0 0.45 -0.1"/>
                  </filter>
                  <linearGradient id="camBodyGrad" x1="0" y1="8" x2="0" y2="318" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stop-color="#f2c464"/>
                    <stop offset="8%" stop-color="#df9342"/>
                    <stop offset="52%" stop-color="#cb7532"/>
                    <stop offset="88%" stop-color="#b45d26"/>
                    <stop offset="100%" stop-color="#8c441c"/>
                  </linearGradient>
                  <linearGradient id="camTopRidge" x1="0" y1="0" x2="540" y2="0" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stop-color="#f8dc92" stop-opacity="0.75"/>
                    <stop offset="50%" stop-color="#fce8b2" stop-opacity="0.9"/>
                    <stop offset="100%" stop-color="#e4a455" stop-opacity="0.65"/>
                  </linearGradient>
                  <linearGradient id="camBezelGrad" x1="20" y1="24" x2="396" y2="296" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stop-color="#6b568e"/>
                    <stop offset="45%" stop-color="#534074"/>
                    <stop offset="100%" stop-color="#3e2f5b"/>
                  </linearGradient>
                  <linearGradient id="camWheelGrad" x1="418" y1="142" x2="494" y2="218" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stop-color="#f3c978"/>
                    <stop offset="50%" stop-color="#c98042"/>
                    <stop offset="100%" stop-color="#8b4d29"/>
                  </linearGradient>
                </defs>

                <g filter="url(#camWobble)">
                  <!-- Patitas inferiores de goma -->
                  <rect x="44" y="314" width="32" height="9" rx="4" fill="#6b3b24" stroke="#47261a" stroke-width="2"/>
                  <rect x="446" y="314" width="32" height="9" rx="4" fill="#6b3b24" stroke="#47261a" stroke-width="2"/>

                  <!-- Cuerpo principal de la cámara -->
                  <rect x="6" y="10" width="528" height="306" rx="18" fill="url(#camBodyGrad)" stroke="#4c2b1e" stroke-width="2.6"/>
                  <!-- Bisel superior dorado -->
                  <path d="M22 18 L518 18" stroke="url(#camTopRidge)" stroke-width="6" stroke-linecap="round"/>
                  <path d="M18 308 L522 308" stroke="#6f361a" stroke-opacity="0.55" stroke-width="4" stroke-linecap="round"/>

                  <!-- Detalle de relieve derecho -->
                  <path d="M408 26 C408 20, 414 18, 422 18 L512 18 C522 18, 526 24, 526 34 L526 292 C526 302, 520 308, 510 308 L422 308 C414 308, 408 304, 408 296 Z" fill="#b9672d" fill-opacity="0.32" stroke="#6a381e" stroke-opacity="0.45" stroke-width="1.4"/>

                  <!-- Marco morado / índigo de la pantalla LCD -->
                  <rect x="20" y="24" width="376" height="276" rx="14" fill="url(#camBezelGrad)" stroke="#3e2845" stroke-width="2.4"/>
                  <rect x="25" y="29" width="366" height="266" rx="11" fill="none" stroke="#8e77b2" stroke-opacity="0.45" stroke-width="1.5"/>

                  <!-- Logo FUJIFILM dentro del marco morado -->
                  <text x="38" y="287" font-family="Georgia, 'Times New Roman', serif" font-size="13.5" font-weight="700" letter-spacing="1.6" fill="#e8cf97" fill-opacity="0.92">FUJIFILM</text>

                  <!-- Botones derechos: zoom / playback / rueda D-pad / disp -->
                  <rect x="434" y="42" width="44" height="22" rx="11" fill="#8b6982" stroke="#47261a" stroke-width="1.8"/>
                  <circle cx="445" cy="53" r="5" fill="#d9a5b5" stroke="#47261a" stroke-width="1.1"/>
                  <circle cx="467" cy="53" r="5" fill="#d9a5b5" stroke="#47261a" stroke-width="1.1"/>

                  <circle cx="432" cy="96" r="11" fill="#7d5c78" stroke="#47261a" stroke-width="1.7"/>
                  <polygon points="429,92 429,100 436,96" fill="#f3d8b0"/>
                  <circle cx="468" cy="96" r="11" fill="#7d5c78" stroke="#47261a" stroke-width="1.7"/>
                  <circle cx="468" cy="96" r="3.5" fill="#e69a8d"/>

                  <!-- Rueda D-pad principal -->
                  <circle cx="456" cy="180" r="38" fill="#6b4b63" stroke="#47261a" stroke-width="2.2"/>
                  <circle cx="456" cy="180" r="32" fill="url(#camWheelGrad)" stroke="#47261a" stroke-width="1.8"/>
                  <circle cx="456" cy="180" r="13" fill="#8c6480" stroke="#47261a" stroke-width="1.7"/>
                  <circle cx="456" cy="180" r="5" fill="#f2d6a6" fill-opacity="0.75"/>
                  <!-- Indicadores direccionales -->
                  <polygon points="456,153 452,160 460,160" fill="#593224"/>
                  <polygon points="456,207 452,200 460,200" fill="#593224"/>
                  <polygon points="429,180 436,176 436,184" fill="#593224"/>
                  <polygon points="483,180 476,176 476,184" fill="#593224"/>

                  <!-- Botones inferiores -->
                  <circle cx="436" cy="248" r="10" fill="#8f6374" stroke="#47261a" stroke-width="1.6"/>
                  <circle cx="472" cy="248" r="10" fill="#8f6374" stroke="#47261a" stroke-width="1.6"/>
                  <!-- Pequeño LED verde/ámbar -->
                  <circle cx="422" cy="280" r="3.5" fill="#a8d48c" stroke="#47261a" stroke-width="1.1"/>
                </g>

                <!-- Textura sutil sobre la cámara -->
                <rect x="6" y="10" width="528" height="306" rx="18" filter="url(#camGrain)" opacity="0.45" style="mix-blend-mode:multiply"/>
              </svg>

              <div class="camera-lcd">
                <img class="camera-lcd-blur-img" src="img/camera-blur-preview.jpg" alt="Galería borrosa protegida con contraseña" />
                <div class="camera-lcd-glare" aria-hidden="true"></div>
              </div>
            </div>

            <div class="camera-avatar-wrap">
              <img class="camera-avatar-img" src="${avatars.camera || ""}" alt="Avatar de Mich con botas" />
            </div>
          </div>

          <div class="camera-bottom-home">
            <a class="back-home-btn" href="#home">✦ back to home ✦</a>
          </div>
        </div>
      `;

      const form = document.getElementById("camera-pw-form");
      const input = document.getElementById("camera-pw-input");
      const err = document.getElementById("pw-error");
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        if (input.value.trim().toLowerCase() === cfg.cameraPassword.toLowerCase()) {
          state.cameraUnlocked = true;
          sessionStorage.setItem(STORAGE_KEYS.unlocked, "1");
          renderMyCamera();
        } else {
          err.textContent = "nop, esa no es! intenta el quiz →";
          input.select();
        }
      });
      return;
    }

    // Unlocked Pics Gallery!
    footerNote.textContent = "♡ my camera desbloqueada · haz clic en una foto para verla en grande ♡";

    viewport.innerHTML = `
      <div class="subpage-stripes">
        <div class="mauve-panel">
          <div class="top-blush-banner">my camera roll · pics ✿</div>
          <div class="unlocked-gallery-wrap">
            <div class="gallery-toolbar">
              <div class="filter-chips">
                <button id="chip-todas" class="chip-btn ${state.picFilter === "todas" ? "is-active" : ""}" data-filter="todas">todas</button>
                <button class="chip-btn ${state.picFilter === "yo" ? "is-active" : ""}" data-filter="yo">yo</button>
                <button class="chip-btn ${state.picFilter === "camara" ? "is-active" : ""}" data-filter="camara">mi cámara</button>
                <button class="chip-btn ${state.picFilter === "cielo" ? "is-active" : ""}" data-filter="cielo">cielo</button>
              </div>
              <a class="upload-photo-btn" href="#admin-pics" style="text-decoration:none;">+ subir foto</a>
            </div>

            <div id="polaroid-grid" class="polaroid-grid">
              <p style="grid-column:1/-1;text-align:center;font-family:var(--font-mono);font-size:12px;color:var(--text-primary);margin:18px 0;">cargando fotos...</p>
            </div>
          </div>

          <div class="panel-bottom-bar">
            <button id="lock-camera-btn" class="retro-link" type="button" style="font-family:var(--font-mono);font-size:11.5px;">🔒 volver a bloquear cámara</button>
            <a class="back-home-btn" href="#home">✦ back to home ✦</a>
          </div>
        </div>
      </div>
    `;

    let loadedPics = [];
    const gridEl = document.getElementById("polaroid-grid");
    const chipTodas = document.getElementById("chip-todas");

    function paintGallery() {
      chipTodas.textContent = `todas (${loadedPics.length})`;
      const filtered = state.picFilter === "todas"
        ? loadedPics
        : loadedPics.filter(p => p.category === state.picFilter);

      if (!filtered.length) {
        gridEl.innerHTML = `<p style="grid-column:1/-1;text-align:center;font-family:var(--font-mono);font-size:12px;color:var(--text-primary);margin:18px 0;">aún no hay fotos en esta categoría ♡</p>`;
        return;
      }

      gridEl.innerHTML = filtered.map(p => `
        <article class="polaroid-card" data-pic-id="${escapeHtml(p.id)}">
          <div class="polaroid-slot">
            ${p.dataUrl
              ? `<img src="${p.dataUrl}" alt="${escapeHtml(p.caption)}" />`
              : renderSampleSceneSvg(p.scene, p.palette)}
          </div>
          <div class="polaroid-meta">
            <span class="polaroid-caption">${escapeHtml(p.caption)}</span>
            <span class="polaroid-date">${escapeHtml(p.date)}</span>
          </div>
        </article>
      `).join("");

      gridEl.querySelectorAll("[data-pic-id]").forEach(card => {
        card.addEventListener("click", () => {
          const pic = loadedPics.find(x => x.id === card.getAttribute("data-pic-id"));
          if (!pic) return;
          const lb = document.getElementById("pic-lightbox");
          const wrap = document.getElementById("lightbox-img-wrap");
          wrap.innerHTML = pic.dataUrl
            ? `<img src="${pic.dataUrl}" alt="${escapeHtml(pic.caption)}" />`
            : renderSampleSceneSvg(pic.scene, pic.palette);
          document.getElementById("lightbox-caption").textContent = pic.caption;
          document.getElementById("lightbox-date").textContent = pic.date;
          lb.classList.add("is-open");
        });
      });
    }

    fetchPics()
      .then(pics => {
        loadedPics = pics;
        paintGallery();
      })
      .catch(() => {
        loadedPics = getStoredPics();
        paintGallery();
      });

    viewport.querySelectorAll("[data-filter]").forEach(btn => {
      btn.addEventListener("click", () => {
        state.picFilter = btn.getAttribute("data-filter");
        viewport.querySelectorAll("[data-filter]").forEach(b => b.classList.toggle("is-active", b === btn));
        paintGallery();
      });
    });

    document.getElementById("lock-camera-btn").addEventListener("click", () => {
      state.cameraUnlocked = false;
      sessionStorage.removeItem(STORAGE_KEYS.unlocked);
      renderMyCamera();
    });
  }

  // =========================================================
  // 04 · QUIZ SOBRE MÍ (Trivia Game -> Reveals Password)
  // =========================================================
  function renderQuiz() {
    footerNote.textContent = "♡ responde las preguntas sobre mich para ganar la contraseña de my camera ♡";
    const questions = cfg.quizQuestions;
    const total = questions.length;
    const q = questions[state.quizIndex];
    const hearts = Array.from({ length: 3 }, (_, i) => (i < state.quizLives ? "♥" : "♡")).join(" ");

    viewport.innerHTML = `
      <div class="subpage-stripes">
        <div class="mauve-panel">
          <div class="quiz-hud">
            <span>pregunta ${Math.min(state.quizIndex + 1, total)} de ${total}</span>
            <span>vidas: <span style="color:#a82d4d;">${hearts}</span> &nbsp;|&nbsp; puntos: ${state.quizPoints}</span>
          </div>

          ${!state.quizSolved ? `
            <div class="quiz-card">
              <h3>${escapeHtml(q.question)}</h3>
              <div class="quiz-options">
                ${q.options.map((opt, idx) => `
                  <button class="quiz-opt-btn" type="button" data-opt-idx="${idx}">
                    <span>${String.fromCharCode(97 + idx)}) ${escapeHtml(opt)}</span>
                    <span class="opt-status"></span>
                  </button>
                `).join("")}
              </div>
              <div id="quiz-feedback" class="quiz-feedback">${escapeHtml(state.quizFeedback)}</div>
            </div>
          ` : `
            <div class="reward-box">
              <div class="reward-box__title">✿ ¡felicidades, ya me conoces súper bien! ✿</div>
              <div style="font-size:13px;color:var(--text-muted);">
                tu contraseña secreta para desbloquear <strong>my camera</strong> es:
              </div>
              <div class="reward-box__pw-row">
                <span class="pw-pill">${escapeHtml(cfg.cameraPassword)}</span>
                <button id="copy-go-cam" class="password-go-btn" type="button">copiar e ir a my camera →</button>
              </div>
            </div>
            <div style="text-align:center;">
              <button id="replay-quiz-btn" class="retro-link" type="button" style="font-family:var(--font-mono);font-size:11.5px;">↻ volver a jugar</button>
            </div>
          `}

          <div class="panel-bottom-bar">
            <a class="retro-link" href="#mycamera" style="font-family:var(--font-mono);font-size:11.5px;">← volver a my camera</a>
            <a class="back-home-btn" href="#home">✦ back to home ✦</a>
          </div>
        </div>
      </div>
    `;

    if (!state.quizSolved) {
      viewport.querySelectorAll("[data-opt-idx]").forEach(btn => {
        btn.addEventListener("click", () => {
          const picked = Number(btn.getAttribute("data-opt-idx"));
          if (picked === q.correctIndex) {
            btn.classList.add("is-correct");
            btn.querySelector(".opt-status").textContent = "✓ ¡correcto!";
            state.quizPoints += 100;
            state.quizFeedback = "¡siii! esa mero es ♡";
            setTimeout(() => {
              if (state.quizIndex + 1 < total) {
                state.quizIndex += 1;
                state.quizFeedback = "";
              } else {
                state.quizSolved = true;
              }
              renderQuiz();
            }, 650);
          } else {
            btn.classList.add("is-wrong");
            btn.disabled = true;
            state.quizLives = Math.max(0, state.quizLives - 1);
            if (state.quizLives === 0) {
              state.quizLives = 3;
              state.quizIndex = 0;
              state.quizPoints = 0;
              state.quizFeedback = "ups! se acabaron tus vidas, empezamos de nuevo :P";
              setTimeout(renderQuiz, 900);
            } else {
              document.getElementById("quiz-feedback").textContent = "casi! prueba otra opción :)";
            }
          }
        });
      });
    } else {
      document.getElementById("copy-go-cam").addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(cfg.cameraPassword);
        } catch {
          // Ignora si el navegador restringe clipboard en file://
        }
        navigate("mycamera");
      });
      document.getElementById("replay-quiz-btn").addEventListener("click", () => {
        state.quizIndex = 0;
        state.quizLives = 3;
        state.quizPoints = 0;
        state.quizSolved = false;
        state.quizFeedback = "";
        renderQuiz();
      });
    }
  }

  // =========================================================
  // 05 · GUESTBOOK
  // =========================================================
  function renderGuestbook() {
    footerNote.textContent = "♡ gracias por visitar mi blog · deja tu firma en el guestbook ♡";
    const visits = bumpVisitCounter();
    const useRemote = isSupabaseConfigured();

    viewport.innerHTML = `
      <div class="subpage-stripes">
        <div class="mauve-panel">
          <div class="top-blush-banner">hii! déjame un mensajito si quieres :P</div>
          <div id="gb-counter" class="gb-counter">
            <strong>Ver mensajes · Deja tu firma</strong><br />
            ${useRemote ? "Cargando mensajes..." : `Total ${visits} visitas en este guestbook.`}
          </div>

          <form id="gb-form" class="gb-form-card">
            <h3>Deja un nuevo mensaje</h3>
            <div class="gb-grid-2">
              <div class="gb-field">
                <label for="gb-name">Nombre</label>
                <input id="gb-name" type="text" required maxlength="60" placeholder="tu nombre..." />
              </div>
              <div class="gb-field">
                <label for="gb-nick">Nickname (opcional)</label>
                <input id="gb-nick" type="text" maxlength="40" placeholder="tu apodo o @usuario..." />
              </div>
            </div>
            <div class="gb-field">
              <label for="gb-web">Sitio web (opcional)</label>
              <input id="gb-web" type="text" maxlength="160" value="http://" />
            </div>
            <div class="gb-field">
              <label for="gb-msg">Mensaje</label>
              <textarea id="gb-msg" required maxlength="600" placeholder="escribe aquí tu saludito para mich..."></textarea>
            </div>
            <div class="gb-submit-row" style="align-items:center;gap:10px;">
              <span id="gb-status" class="pw-error-msg" aria-live="polite"></span>
              <button id="gb-submit-btn" class="gb-submit-btn" type="submit">publicar mensaje ♡</button>
            </div>
          </form>

          <div id="gb-entries-list" class="gb-entries-list" aria-label="Mensajes del guestbook"></div>

          <div class="panel-bottom-bar panel-bottom-bar--end">
            <a class="back-home-btn" href="#home">✦ back to home ✦</a>
          </div>
        </div>
      </div>
    `;

    const counterEl = document.getElementById("gb-counter");
    const listEl = document.getElementById("gb-entries-list");
    const statusEl = document.getElementById("gb-status");
    const submitBtn = document.getElementById("gb-submit-btn");

    function paintEntries(entries) {
      const lastDate = entries[0] ? entries[0].date : "";
      counterEl.innerHTML = `
        <strong>Ver mensajes · Deja tu firma</strong><br />
        Total ${visits} visitas y ${entries.length} mensajes en este guestbook.<br />
        ${lastDate ? `Último mensaje publicado el ${escapeHtml(lastDate)}.` : "Aún no hay mensajes, ¡sé la primera persona en firmar!"}
      `;
      listEl.innerHTML = entries.map(item => {
        const safeWeb = sanitizeWebsiteUrl(item.website);
        return `
          <article class="gb-entry">
            <div class="gb-entry__top">
              <span class="gb-entry__author">
                ${escapeHtml(item.name)}${item.nickname ? ` <span style="font-weight:400;color:var(--text-muted);font-size:12px;">(${escapeHtml(item.nickname)})</span>` : ""}
                ${safeWeb
                  ? ` · <a class="retro-link" style="font-size:11px;font-family:var(--font-mono);" href="${escapeHtml(safeWeb)}" target="_blank" rel="noopener">web ↗</a>`
                  : ""}
              </span>
              <span class="gb-entry__date">${escapeHtml(item.date)}</span>
            </div>
            <p class="gb-entry__msg">${escapeHtml(item.message)}</p>
          </article>
        `;
      }).join("");
    }

    fetchGuestbookEntries()
      .then(paintEntries)
      .catch(() => {
        paintEntries(getLocalGuestbookEntries());
        statusEl.textContent = "no se pudieron cargar los mensajes en línea";
      });

    document.getElementById("gb-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const nameEl = document.getElementById("gb-name");
      const nickEl = document.getElementById("gb-nick");
      const webEl = document.getElementById("gb-web");
      const msgEl = document.getElementById("gb-msg");

      const name = nameEl.value.trim();
      const nickname = nickEl.value.trim();
      const website = sanitizeWebsiteUrl(webEl.value);
      const message = msgEl.value.trim();
      if (!name || !message) return;

      statusEl.textContent = "";
      submitBtn.disabled = true;
      submitBtn.textContent = "publicando...";
      try {
        const updated = await postGuestbookEntry({ name, nickname, website, message });
        nameEl.value = "";
        nickEl.value = "";
        webEl.value = "http://";
        msgEl.value = "";
        paintEntries(updated);
      } catch {
        statusEl.textContent = "hubo un error al guardar tu mensaje, intenta de nuevo";
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = "publicar mensaje ♡";
      }
    });
  }

  // =========================================================
  // 06 · MINIBAR (Window -> YouTube + Boombox -> Apple Music/Last.fm)
  // =========================================================
  async function loadNowPlayingTrack() {
    const lfm = cfg.lastfm;
    if (lfm.username && lfm.apiKey) {
      try {
        const url = `https://ws.audioscrobbler.com/2.0/?method=user.getrecenttracks&user=${encodeURIComponent(lfm.username)}&api_key=${encodeURIComponent(lfm.apiKey)}&format=json&limit=1`;
        const res = await fetch(url);
        const data = await res.json();
        const track = data?.recenttracks?.track?.[0];
        if (track) {
          const images = track.image || [];
          const cover = (images.find(i => i.size === "large") || images[images.length - 1] || {})["#text"] || "";
          return {
            title: track.name,
            artist: track.artist?.["#text"] || "",
            cover,
            nowPlaying: track["@attr"]?.nowplaying === "true"
          };
        }
      } catch {
        // Si falla la red, usa fallback
      }
    }
    return lfm.fallbackTrack;
  }

  function renderMinibar() {
    footerNote.textContent = "";
    const track = state.nowPlayingTrack || cfg.lastfm.fallbackTrack;
    const appleSearchUrl = `https://music.apple.com/search?term=${encodeURIComponent(`${track.title} ${track.artist}`)}`;

    const playlistUrl = (cfg.applePlaylistUrl || "").trim();
    const playlistEmbed = /^https:\/\/(embed\.)?music\.apple\.com\//.test(playlistUrl)
      ? playlistUrl.replace("https://music.apple.com/", "https://embed.music.apple.com/")
      : "";

    const cursorSvg = `
      <svg class="hotspot-cursor-hint" viewBox="0 0 24 28" fill="none" aria-hidden="true">
        <path d="M4 2 L4 22 L9.5 17 L13.5 25 L16.8 23.4 L12.8 15.4 L20 15.4 Z" fill="#FFFFFF" stroke="#432B33" stroke-width="1.8" stroke-linejoin="round"/>
      </svg>
    `;

    viewport.innerHTML = `
      <div class="minibar-stage">
        <svg class="minibar-room-svg" viewBox="0 0 812 572" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <filter id="mbWobble" x="-2%" y="-2%" width="104%" height="104%">
              <feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="2" seed="7" result="n"/>
              <feDisplacementMap in="SourceGraphic" in2="n" scale="3.2" xChannelSelector="R" yChannelSelector="G"/>
            </filter>
            <filter id="mbGrain" x="0" y="0" width="100%" height="100%">
              <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" result="g"/>
              <feColorMatrix in="g" type="matrix" values="0 0 0 0 0.3  0 0 0 0 0.2  0 0 0 0 0.25  0 0 0 0.55 -0.12"/>
            </filter>
            <filter id="mbGlow" x="-80%" y="-80%" width="260%" height="260%">
              <feGaussianBlur stdDeviation="7"/>
            </filter>
            <pattern id="mbPlankDark" width="26" height="40" patternUnits="userSpaceOnUse">
              <rect width="26" height="40" fill="#7c5465"/>
              <rect width="3" height="40" fill="#5a3a4b" opacity="0.75"/>
              <rect x="9" width="1.5" height="40" fill="#8d6575" opacity="0.5"/>
              <rect x="17" y="6" width="1" height="14" fill="#66435a" opacity="0.5"/>
            </pattern>
            <pattern id="mbPlankCeil" width="30" height="30" patternUnits="userSpaceOnUse">
              <rect width="30" height="30" fill="#6c4a5c"/>
              <rect width="30" height="3" fill="#4f3345" opacity="0.8"/>
              <rect y="12" width="30" height="1" fill="#80586b" opacity="0.5"/>
            </pattern>
            <pattern id="mbPinkFlower" width="34" height="34" patternUnits="userSpaceOnUse">
              <rect width="34" height="34" fill="#e6c4d6"/>
              <circle cx="8" cy="9" r="2.2" fill="#d9a9c1" opacity="0.75"/>
              <circle cx="25" cy="24" r="2.2" fill="#d9a9c1" opacity="0.75"/>
              <circle cx="25" cy="7" r="1.2" fill="#f2d9e5"/>
              <circle cx="8" cy="26" r="1.2" fill="#f2d9e5"/>
            </pattern>
            <pattern id="mbCounter" width="20" height="40" patternUnits="userSpaceOnUse">
              <rect width="20" height="40" fill="#bd7451"/>
              <rect width="2.5" height="40" fill="#8f523a" opacity="0.85"/>
              <rect x="8" y="5" width="1" height="18" fill="#d28d68" opacity="0.6"/>
            </pattern>
            <pattern id="mbDoor" width="16" height="40" patternUnits="userSpaceOnUse">
              <rect width="16" height="40" fill="#c0713f"/>
              <rect width="2" height="40" fill="#8a4a2a" opacity="0.85"/>
              <rect x="7" y="8" width="1" height="16" fill="#da925c" opacity="0.6"/>
            </pattern>
            <pattern id="mbFloor" width="40" height="40" patternUnits="userSpaceOnUse">
              <rect width="40" height="40" fill="#5b3f55"/>
              <rect width="40" height="2" fill="#46304a" opacity="0.7"/>
            </pattern>
            <linearGradient id="winSky" x1="406" y1="118" x2="406" y2="280" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#8d86c4"/>
              <stop offset="55%" stop-color="#b9a6d2"/>
              <stop offset="100%" stop-color="#e8cfe0"/>
            </linearGradient>
            <clipPath id="winArchClip">
              <path d="M326 200 C326 146, 360 120, 406 120 C452 120, 486 146, 486 200 L486 276 L326 276 Z"/>
            </clipPath>
          </defs>

          <g filter="url(#mbWobble)" stroke-linejoin="round" stroke-linecap="round">
            <!-- Techo de tablones -->
            <polygon points="0,0 812,0 692,88 120,88" fill="url(#mbPlankCeil)" stroke="#3f2838" stroke-width="2.2"/>
            <line x1="130" y1="0" x2="210" y2="88" stroke="#3f2838" stroke-opacity="0.55" stroke-width="1.6"/>
            <line x1="270" y1="0" x2="310" y2="88" stroke="#3f2838" stroke-opacity="0.55" stroke-width="1.6"/>
            <line x1="406" y1="0" x2="406" y2="88" stroke="#3f2838" stroke-opacity="0.55" stroke-width="1.6"/>
            <line x1="542" y1="0" x2="502" y2="88" stroke="#3f2838" stroke-opacity="0.55" stroke-width="1.6"/>
            <line x1="682" y1="0" x2="602" y2="88" stroke="#3f2838" stroke-opacity="0.55" stroke-width="1.6"/>

            <!-- Pared trasera: madera arriba, papel rosa abajo -->
            <rect x="120" y="88" width="572" height="167" fill="url(#mbPlankDark)" stroke="#3f2838" stroke-width="2.2"/>
            <rect x="120" y="255" width="572" height="213" fill="url(#mbPinkFlower)" stroke="#3f2838" stroke-width="2.2"/>
            <rect x="120" y="248" width="572" height="9" fill="#a97a8d" stroke="#3f2838" stroke-width="1.6"/>

            <!-- Paredes laterales -->
            <polygon points="0,0 120,88 120,468 0,572" fill="url(#mbPlankDark)" stroke="#3f2838" stroke-width="2.2"/>
            <polygon points="0,262 120,255 120,468 0,572" fill="url(#mbPinkFlower)" stroke="#3f2838" stroke-width="2"/>
            <polygon points="0,254 120,248 120,257 0,266" fill="#a97a8d" stroke="#3f2838" stroke-width="1.5"/>
            <polygon points="812,0 692,88 692,468 812,572" fill="url(#mbPlankDark)" stroke="#3f2838" stroke-width="2.2"/>
            <polygon points="812,262 692,255 692,468 812,572" fill="url(#mbPinkFlower)" stroke="#3f2838" stroke-width="2"/>
            <polygon points="812,254 692,248 692,257 812,266" fill="#a97a8d" stroke="#3f2838" stroke-width="1.5"/>

            <!-- Piso -->
            <polygon points="0,572 120,468 692,468 812,572" fill="url(#mbFloor)" stroke="#3f2838" stroke-width="2.2"/>
            <line x1="215" y1="468" x2="145" y2="572" stroke="#2f1f33" stroke-opacity="0.45" stroke-width="1.4"/>
            <line x1="310" y1="468" x2="275" y2="572" stroke="#2f1f33" stroke-opacity="0.45" stroke-width="1.4"/>
            <line x1="406" y1="468" x2="406" y2="572" stroke="#2f1f33" stroke-opacity="0.45" stroke-width="1.4"/>
            <line x1="502" y1="468" x2="537" y2="572" stroke="#2f1f33" stroke-opacity="0.45" stroke-width="1.4"/>
            <line x1="597" y1="468" x2="667" y2="572" stroke="#2f1f33" stroke-opacity="0.45" stroke-width="1.4"/>

            <!-- Puerta de madera (izquierda) -->
            <polygon points="20,118 100,150 100,490 20,542" fill="url(#mbDoor)" stroke="#3f2838" stroke-width="2.4"/>
            <polygon points="30,140 90,164 90,300 30,290" fill="none" stroke="#6f3a20" stroke-width="1.8"/>
            <polygon points="30,312 90,318 90,466 30,508" fill="none" stroke="#6f3a20" stroke-width="1.8"/>
            <rect x="78" y="318" width="9" height="46" rx="3" fill="#8e9aa0" stroke="#3f2838" stroke-width="1.5"/>
            <rect x="70" y="316" width="22" height="6" rx="2" fill="#aebbc0" stroke="#3f2838" stroke-width="1.3"/>
            <!-- Interruptor y OPEN -->
            <rect x="106" y="226" width="9" height="16" rx="2" fill="#f1e3d0" stroke="#3f2838" stroke-width="1.3"/>
            <rect x="128" y="290" width="24" height="112" rx="2" fill="#fbf1e4" stroke="#3f2838" stroke-width="1.6"/>
            <text x="140" y="316" text-anchor="middle" font-family="Courier, monospace" font-size="15" font-weight="bold" fill="#d1425f">O</text>
            <text x="140" y="340" text-anchor="middle" font-family="Courier, monospace" font-size="15" font-weight="bold" fill="#d1425f">P</text>
            <text x="140" y="364" text-anchor="middle" font-family="Courier, monospace" font-size="15" font-weight="bold" fill="#d1425f">E</text>
            <text x="140" y="388" text-anchor="middle" font-family="Courier, monospace" font-size="15" font-weight="bold" fill="#d1425f">N</text>

            <!-- Nicho izquierdo con botellas -->
            <path d="M174 170 C174 136, 258 136, 258 170 L258 262 L174 262 Z" fill="#5d3b45" stroke="#3f2838" stroke-width="2.4"/>
            <path d="M184 172 C184 148, 248 148, 248 172 L248 258 L184 258 Z" fill="#6e4a52"/>
            <rect x="174" y="206" width="84" height="6" fill="#a8683e" stroke="#3f2838" stroke-width="1.4"/>
            <rect x="174" y="256" width="84" height="6" fill="#a8683e" stroke="#3f2838" stroke-width="1.4"/>
            <rect x="188" y="176" width="14" height="30" rx="4" fill="#a8d0cc" stroke="#3f2838" stroke-width="1.3"/>
            <rect x="192" y="168" width="6" height="9" fill="#e8d7b8" stroke="#3f2838" stroke-width="1"/>
            <rect x="206" y="170" width="14" height="36" rx="3" fill="#e996b3" stroke="#3f2838" stroke-width="1.3"/>
            <rect x="210" y="162" width="6" height="9" fill="#c06a86" stroke="#3f2838" stroke-width="1"/>
            <rect x="224" y="180" width="16" height="26" rx="3" fill="#f4dc92" stroke="#3f2838" stroke-width="1.3"/>
            <rect x="190" y="226" width="16" height="30" rx="5" fill="#f2cfe0" stroke="#3f2838" stroke-width="1.3"/>
            <rect x="210" y="222" width="18" height="34" rx="3" fill="#bddcaa" stroke="#3f2838" stroke-width="1.3"/>
            <rect x="232" y="232" width="15" height="24" rx="4" fill="#b9a7de" stroke="#3f2838" stroke-width="1.3"/>

            <!-- Nicho derecho con botellas -->
            <path d="M554 170 C554 136, 638 136, 638 170 L638 262 L554 262 Z" fill="#5d3b45" stroke="#3f2838" stroke-width="2.4"/>
            <path d="M564 172 C564 148, 628 148, 628 172 L628 258 L564 258 Z" fill="#6e4a52"/>
            <rect x="554" y="206" width="84" height="6" fill="#a8683e" stroke="#3f2838" stroke-width="1.4"/>
            <rect x="554" y="256" width="84" height="6" fill="#a8683e" stroke="#3f2838" stroke-width="1.4"/>
            <rect x="568" y="176" width="13" height="30" rx="3" fill="#e9a0b6" stroke="#3f2838" stroke-width="1.3"/>
            <rect x="585" y="166" width="14" height="40" rx="3" fill="#9fd0a2" stroke="#3f2838" stroke-width="1.3"/>
            <rect x="589" y="158" width="6" height="9" fill="#e8d7b8" stroke="#3f2838" stroke-width="1"/>
            <rect x="603" y="180" width="16" height="26" rx="3" fill="#cdb7e2" stroke="#3f2838" stroke-width="1.3"/>
            <rect x="570" y="228" width="15" height="28" rx="4" fill="#f5e9b2" stroke="#3f2838" stroke-width="1.3"/>
            <rect x="590" y="224" width="18" height="32" rx="5" fill="#9cbfe0" stroke="#3f2838" stroke-width="1.3"/>
            <rect x="612" y="234" width="14" height="22" rx="3" fill="#e8a0a0" stroke="#3f2838" stroke-width="1.3"/>

            <!-- Posters en la pared -->
            <g transform="rotate(4 664 298)">
              <rect x="646" y="268" width="38" height="52" fill="#f6efe2" stroke="#3f2838" stroke-width="1.5"/>
              <text x="665" y="305" text-anchor="middle" font-family="Georgia, serif" font-size="30" font-weight="bold" fill="#5a6fb0">N</text>
            </g>
            <g transform="rotate(-5 160 205)">
              <rect x="268" y="276" width="34" height="38" fill="#f6efe2" stroke="#3f2838" stroke-width="1.5" opacity="0"/>
            </g>

            <!-- Ventana arqueada (Hotspot YouTube) -->
            <path d="M314 202 C314 138, 354 108, 406 108 C458 108, 498 138, 498 202 L498 288 L314 288 Z" fill="#6b4331" stroke="#3f2838" stroke-width="2.6"/>
            <g clip-path="url(#winArchClip)">
              <rect x="326" y="120" width="160" height="160" fill="url(#winSky)"/>
              <path d="M372 152 C362 152, 356 160, 356 169 C356 178, 362 186, 372 186 C365 183, 362 176, 362 169 C362 162, 365 155, 372 152 Z" fill="#fffbe6"/>
              <circle cx="440" cy="150" r="1.8" fill="#fffbe6"/>
              <circle cx="460" cy="176" r="1.4" fill="#fffbe6"/>
              <circle cx="420" cy="136" r="1.2" fill="#fffbe6"/>
              <path d="M326 236 Q366 220 406 232 T486 228 L486 280 L326 280 Z" fill="#7e98c4"/>
              <path d="M326 248 Q376 236 430 248 T486 244 L486 280 L326 280 Z" fill="#8fae86"/>
              <circle cx="352" cy="242" r="12" fill="#5e82ae"/>
              <circle cx="372" cy="246" r="9" fill="#6b94b8"/>
              <circle cx="452" cy="240" r="13" fill="#5e82ae"/>
              <rect x="326" y="262" width="160" height="18" fill="#c9a96a"/>
            </g>
            <path d="M326 200 C326 146, 360 120, 406 120 C452 120, 486 146, 486 200 L486 276 L326 276 Z" fill="none" stroke="#5a3626" stroke-width="3"/>
            <line x1="406" y1="120" x2="406" y2="276" stroke="#5a3626" stroke-width="4"/>
            <line x1="326" y1="206" x2="486" y2="206" stroke="#5a3626" stroke-width="4"/>
            <rect x="308" y="286" width="196" height="10" rx="2" fill="#7e5039" stroke="#3f2838" stroke-width="2"/>

            <!-- Barra de madera -->
            <rect x="262" y="338" width="426" height="128" fill="url(#mbCounter)" stroke="#3f2838" stroke-width="2.4"/>
            <rect x="248" y="318" width="454" height="22" rx="3" fill="#dd9670" stroke="#3f2838" stroke-width="2.4"/>
            <line x1="258" y1="324" x2="690" y2="324" stroke="#f0b996" stroke-width="2" stroke-opacity="0.8"/>
            <rect x="262" y="338" width="426" height="8" fill="#7a432d" opacity="0.5"/>

            <!-- Copa en la barra -->
            <path d="M446 300 L474 300 L460 320 Z" fill="#ead8f0" stroke="#3f2838" stroke-width="1.5" opacity="0.95"/>
            <line x1="460" y1="320" x2="460" y2="330" stroke="#3f2838" stroke-width="1.8"/>
            <circle cx="462" cy="305" r="2.6" fill="#7aa86d" stroke="#3f2838" stroke-width="0.9"/>
            <ellipse cx="462" cy="332" rx="9" ry="2.6" fill="#ead8f0" stroke="#3f2838" stroke-width="1.3"/>
            <rect x="480" y="313" width="26" height="6" rx="2" fill="#f1e2c2" stroke="#3f2838" stroke-width="1.2"/>

            <!-- Bancos con asiento de paja -->
            <g transform="translate(336, 404)"><line x1="12" y1="14" x2="4" y2="108" stroke="#3a2630" stroke-width="5"/><line x1="44" y1="14" x2="52" y2="108" stroke="#3a2630" stroke-width="5"/><line x1="28" y1="14" x2="28" y2="100" stroke="#3a2630" stroke-width="4"/><line x1="8" y1="76" x2="48" y2="76" stroke="#3a2630" stroke-width="3.5"/><ellipse cx="28" cy="10" rx="30" ry="11" fill="#d9b268" stroke="#3a2630" stroke-width="2.2"/><ellipse cx="28" cy="10" rx="20" ry="6.5" fill="none" stroke="#a97f3e" stroke-width="1.5"/><ellipse cx="28" cy="10" rx="9" ry="3" fill="none" stroke="#a97f3e" stroke-width="1.2"/></g>
            <g transform="translate(464, 404)"><line x1="12" y1="14" x2="4" y2="108" stroke="#3a2630" stroke-width="5"/><line x1="44" y1="14" x2="52" y2="108" stroke="#3a2630" stroke-width="5"/><line x1="28" y1="14" x2="28" y2="100" stroke="#3a2630" stroke-width="4"/><line x1="8" y1="76" x2="48" y2="76" stroke="#3a2630" stroke-width="3.5"/><ellipse cx="28" cy="10" rx="30" ry="11" fill="#d9b268" stroke="#3a2630" stroke-width="2.2"/><ellipse cx="28" cy="10" rx="20" ry="6.5" fill="none" stroke="#a97f3e" stroke-width="1.5"/><ellipse cx="28" cy="10" rx="9" ry="3" fill="none" stroke="#a97f3e" stroke-width="1.2"/></g>
            <g transform="translate(592, 404)"><line x1="12" y1="14" x2="4" y2="108" stroke="#3a2630" stroke-width="5"/><line x1="44" y1="14" x2="52" y2="108" stroke="#3a2630" stroke-width="5"/><line x1="28" y1="14" x2="28" y2="100" stroke="#3a2630" stroke-width="4"/><line x1="8" y1="76" x2="48" y2="76" stroke="#3a2630" stroke-width="3.5"/><ellipse cx="28" cy="10" rx="30" ry="11" fill="#d9b268" stroke="#3a2630" stroke-width="2.2"/><ellipse cx="28" cy="10" rx="20" ry="6.5" fill="none" stroke="#a97f3e" stroke-width="1.5"/><ellipse cx="28" cy="10" rx="9" ry="3" fill="none" stroke="#a97f3e" stroke-width="1.2"/></g>

            <!-- Lámparas estrella -->
            <line x1="282" y1="14" x2="282" y2="138" stroke="#f8e8b8" stroke-width="2.2"/>
            <rect x="274" y="8" width="16" height="9" rx="2" fill="#a88a7a" stroke="#3f2838" stroke-width="1.3"/>
            <line x1="500" y1="14" x2="500" y2="160" stroke="#f8e8b8" stroke-width="2.2"/>
            <rect x="492" y="8" width="16" height="9" rx="2" fill="#a88a7a" stroke="#3f2838" stroke-width="1.3"/>
          </g>

          <!-- Brillo de las estrellas -->
          <circle cx="282" cy="150" r="30" fill="#fff0a0" opacity="0.55" filter="url(#mbGlow)"/>
          <circle cx="500" cy="172" r="30" fill="#fff0a0" opacity="0.55" filter="url(#mbGlow)"/>
          <g filter="url(#mbWobble)" stroke-linejoin="round">
            <polygon points="282,122 290,142 311,143 295,156 301,176 282,164 263,176 269,156 253,143 274,142" fill="#fff3b0" stroke="#7a5a44" stroke-width="1.6"/>
            <polygon points="500,144 508,164 529,165 513,178 519,198 500,186 481,198 487,178 471,165 492,164" fill="#fff3b0" stroke="#7a5a44" stroke-width="1.6"/>

            <!-- Boombox rosa (Hotspot Apple Music + Last.fm) -->
            <g transform="translate(534, 258)">
              <path d="M74 22 L74 8 L84 6 L84 20" fill="none" stroke="#3f2838" stroke-width="1.6"/>
              <circle cx="71.5" cy="22" r="2.6" fill="#3f2838"/>
              <circle cx="81.5" cy="20" r="2.6" fill="#3f2838"/>
              <path d="M58 18 L58 7 L64 6" fill="none" stroke="#3f2838" stroke-width="1.5"/>
              <circle cx="56" cy="18" r="2.2" fill="#3f2838"/>
              <path d="M26 36 C26 26, 62 26, 62 36" fill="none" stroke="#3f2838" stroke-width="3"/>
              <rect x="10" y="34" width="68" height="32" rx="12" fill="#e5557f" stroke="#3f2838" stroke-width="2"/>
              <rect x="14" y="38" width="60" height="6" rx="3" fill="#f58aa8" opacity="0.7"/>
              <circle cx="24" cy="50" r="9" fill="#c23b64" stroke="#3f2838" stroke-width="1.4"/>
              <circle cx="24" cy="50" r="4" fill="#f9a8bf"/>
              <circle cx="64" cy="50" r="9" fill="#c23b64" stroke="#3f2838" stroke-width="1.4"/>
              <circle cx="64" cy="50" r="4" fill="#f9a8bf"/>
              <rect x="37" y="42" width="14" height="14" rx="2" fill="#fbd0dc" stroke="#3f2838" stroke-width="1.3"/>
              <line x1="39" y1="49" x2="49" y2="49" stroke="#3f2838" stroke-width="1"/>
            </g>
          </g>

          <!-- Textura de papel -->
          <rect width="812" height="572" filter="url(#mbGrain)" opacity="0.5" style="mix-blend-mode:multiply"/>
        </svg>

        <!-- Avatar de Mich en el Minibar -->
        <div class="minibar-avatar-wrap">
          <img src="${avatars.minibar || ""}" alt="Avatar de Mich en el Minibar" />
        </div>

        <!-- HOTSPOT 1: Ventana -> YouTube -->
        <a class="minibar-hotspot minibar-hotspot--window" href="${escapeHtml(cfg.youtubeUrl)}" target="_blank" rel="noopener" aria-label="Abrir mi YouTube personal">
          ${cursorSvg}
        </a>
        <a class="yt-tooltip-card" href="${escapeHtml(cfg.youtubeUrl)}" target="_blank" rel="noopener">
          <svg width="26" height="20" viewBox="0 0 26 20" fill="none" aria-hidden="true">
            <rect x="1" y="1" width="24" height="18" rx="5" fill="#D26A84" stroke="#5C4048" stroke-width="1.3"/>
            <polygon points="10.5,6 10.5,14 17.5,10" fill="#FAF5E4"/>
          </svg>
          <span>
            <span class="yt-tooltip-card__title">mi youtube personal ↗</span>
            <span class="yt-tooltip-card__sub">${escapeHtml(cfg.youtubeHandle)}</span>
          </span>
        </a>

        <!-- HOTSPOT 2: Reproductor Musical -> Tarjeta Apple Music + Last.fm -->
        <button id="boombox-btn" class="minibar-hotspot minibar-hotspot--boombox" type="button" aria-label="Ver qué está escuchando Mich en Apple Music">
          ${cursorSvg}
        </button>

        <!-- HOTSPOT 3: Easter egg cartel N -->
        <button id="poster-n-btn" class="minibar-hotspot minibar-hotspot--poster" type="button" aria-label="Abrir notita secreta">
          ${cursorSvg}
        </button>

        <div id="secret-n-card" class="letter-overlay" role="dialog" aria-label="Cartita secreta">
          <div class="letter-modal">
            <button id="secret-n-close" class="now-playing-close-btn letter-modal__close" type="button" aria-label="Cerrar cartita">✕</button>
            <div class="envelope-stage">
              <div class="envelope-back"></div>
              <div class="envelope-letter">
                <svg class="secret-note-card__heart" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 20.6 C12 20.6 3.5 15.2 3.5 9.1 C3.5 6.2 5.7 4 8.4 4 C10 4 11.4 4.8 12 6.1 C12.6 4.8 14 4 15.6 4 C18.3 4 20.5 6.2 20.5 9.1 C20.5 15.2 12 20.6 12 20.6 Z" fill="#d96b8a" stroke="#5c4048" stroke-width="1.4" stroke-linejoin="round"/>
                </svg>
                <p class="secret-note-card__text">qué bueno que viniste</p>
              </div>
              <div class="envelope-pocket"></div>
              <div class="envelope-flap">
                <span class="envelope-seal" aria-hidden="true">♥</span>
              </div>
            </div>
          </div>
        </div>

        ${playlistEmbed ? `
        <div id="now-playing-card" class="now-playing-card now-playing-card--playlist ${state.nowPlayingOpen ? "is-open" : ""}">
          <div class="now-playing-card__head">
            <span>♪ mi playlist · apple music</span>
            <button id="now-playing-close" class="now-playing-close-btn" type="button" aria-label="Cerrar reproductor">✕</button>
          </div>
          <iframe class="now-playing-card__iframe" title="Mi playlist de Apple Music" src="${escapeHtml(playlistEmbed)}" allow="autoplay *; encrypted-media *; clipboard-write" sandbox="allow-forms allow-popups allow-same-origin allow-scripts allow-top-navigation-by-user-activation" loading="lazy"></iframe>
        </div>` : `
        <div id="now-playing-card" class="now-playing-card ${state.nowPlayingOpen ? "is-open" : ""}">
          <div class="now-playing-card__head">
            <span>♪ escuchando ahora · last.fm</span>
            <span style="display:flex;align-items:center;gap:6px;">
              <span class="live-pill"><span class="live-pill__dot"></span>${track.nowPlaying ? "LIVE" : "RECIENTE"}</span>
              <button id="now-playing-close" class="now-playing-close-btn" type="button" aria-label="Cerrar reproductor">✕</button>
            </span>
          </div>
          <div class="now-playing-card__body">
            <div class="album-art-box">
              ${track.cover
                ? `<img src="${escapeHtml(track.cover)}" alt="Portada del álbum" />`
                : `<svg width="36" height="36" viewBox="0 0 52 52" fill="none" aria-hidden="true"><circle cx="26" cy="26" r="18" fill="#432B33"/><circle cx="26" cy="26" r="11" stroke="#9D7188" stroke-width="1"/><circle cx="26" cy="26" r="5" fill="#FAE7EE"/><circle cx="26" cy="26" r="2" fill="#432B33"/></svg>`}
            </div>
            <div class="track-meta">
              <div class="track-meta__title">${escapeHtml(track.title)}</div>
              <div class="track-meta__artist">${escapeHtml(track.artist)}</div>
              <a class="track-meta__link" href="${appleSearchUrl}" target="_blank" rel="noopener">abrir en apple music ↗</a>
            </div>
          </div>
        </div>`}

        <a class="back-home-btn minibar-back-btn" href="#home">✦ back to home ✦</a>
      </div>
    `;

    const card = document.getElementById("now-playing-card");
    const secretCard = document.getElementById("secret-n-card");
    const closeCard = () => {
      state.nowPlayingOpen = false;
      card.classList.remove("is-open");
    };
    const closeSecret = () => {
      secretCard.classList.remove("is-open", "is-unfolded");
    };

    document.getElementById("now-playing-close").addEventListener("click", (e) => {
      e.stopPropagation();
      closeCard();
    });

    document.getElementById("secret-n-close").addEventListener("click", (e) => {
      e.stopPropagation();
      closeSecret();
    });

    secretCard.addEventListener("click", (e) => {
      if (e.target === secretCard) closeSecret();
    });

    document.getElementById("poster-n-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      closeCard();
      if (secretCard.classList.contains("is-open")) {
        closeSecret();
      } else {
        secretCard.classList.add("is-open");
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            secretCard.classList.add("is-unfolded");
          });
        });
      }
    });

    viewport.querySelector(".minibar-stage").addEventListener("click", (e) => {
      if (state.nowPlayingOpen && !card.contains(e.target) && !e.target.closest("#boombox-btn")) {
        closeCard();
      }
      if (secretCard.classList.contains("is-open") && !secretCard.contains(e.target) && !e.target.closest("#poster-n-btn")) {
        closeSecret();
      }
    });

    document.getElementById("boombox-btn").addEventListener("click", async (e) => {
      e.stopPropagation();
      closeSecret();
      state.nowPlayingOpen = !state.nowPlayingOpen;
      card.classList.toggle("is-open", state.nowPlayingOpen);
      if (state.nowPlayingOpen && !state.nowPlayingTrack && !playlistEmbed) {
        state.nowPlayingTrack = await loadNowPlayingTrack();
        renderMinibar();
      }
    });
  }
  // =========================================================
  // 02B · POSTS (Diario / Día a día)
  // =========================================================
  function renderPosts() {
    footerNote.textContent = "";

    viewport.innerHTML = `
      <div class="subpage-stripes">
        <div class="mauve-panel">
          <div class="top-blush-banner">mis posts · día a día ✿</div>

          <div id="posts-feed" class="posts-feed" aria-label="Entradas del blog">
            <div class="post-entry-card">
              <p style="margin:0;text-align:center;color:var(--text-muted);font-family:var(--font-mono);font-size:12px;">cargando posts...</p>
            </div>
          </div>

          <div class="panel-bottom-bar">
            <a class="posts-admin-dot" href="#admin" title="Publicar nuevo post">✎ escribir</a>
            <a class="back-home-btn" href="#home">✦ back to home ✦</a>
          </div>
        </div>
      </div>
    `;

    const feedEl = document.getElementById("posts-feed");
    function paintPosts(posts) {
      feedEl.innerHTML = posts.length ? posts.map(post => `
        <article class="post-entry-card">
          <header class="post-entry-card__head">
            <h2 class="post-entry-card__title">${escapeHtml(post.title || "sin título")}</h2>
            ${post.date ? `<span class="post-entry-card__date">${escapeHtml(post.date)}</span>` : ""}
          </header>
          <div class="post-entry-card__body">
            ${(post.paragraphs || []).map(p => `<p>${escapeHtml(p)}</p>`).join("")}
          </div>
        </article>
      `).join("") : `
        <div class="post-entry-card">
          <p style="margin:0;text-align:center;color:var(--text-muted);font-family:var(--font-mono);font-size:12px;">aún no hay posts publicados ♡</p>
        </div>
      `;
    }

    fetchPosts()
      .then(paintPosts)
      .catch(() => paintPosts(Array.isArray(cfg.posts) ? cfg.posts : []));
  }

  // =========================================================
  // 02C · ADMIN POSTS (Panel privado de Mich para publicar)
  // =========================================================
  function renderAdminPosts() {
    footerNote.textContent = "";
    const savedKey = sessionStorage.getItem("mich_admin_post_key") || "";

    viewport.innerHTML = `
      <div class="subpage-stripes">
        <div class="mauve-panel">
          <div class="top-blush-banner">✎ panel de mich · publicar</div>

          <div class="admin-tabs">
            <a class="chip-btn is-active" href="#admin" style="text-decoration:none;">✎ nuevo post</a>
            <a class="chip-btn" href="#admin-pics" style="text-decoration:none;">📷 subir foto</a>
          </div>

          <div class="posts-feed">
            <form id="admin-post-form" class="gb-form-card">
              <h3>Nuevo post del día a día</h3>
              <div class="gb-grid-2">
                <div class="gb-field">
                  <label for="post-admin-key">Clave secreta</label>
                  <input id="post-admin-key" type="password" required placeholder="tu clave de admin..." value="${escapeHtml(savedKey)}" autocomplete="off" />
                </div>
                <div class="gb-field">
                  <label for="post-title">Título del post</label>
                  <input id="post-title" type="text" required maxlength="120" placeholder="ej. pensamientos de hoy ♡" />
                </div>
              </div>
              <div class="gb-field">
                <label for="post-body">Texto del post</label>
                <textarea id="post-body" required rows="7" placeholder="escribe aquí tu texto... cada salto de línea será un párrafo nuevo"></textarea>
              </div>
              <div class="gb-submit-row" style="align-items:center;gap:10px;">
                <span id="admin-post-status" class="pw-error-msg" aria-live="polite"></span>
                <button id="admin-post-submit" class="gb-submit-btn" type="submit">publicar post ♡</button>
              </div>
            </form>

            <div id="admin-posts-manage" class="admin-posts-manage"></div>
          </div>

          <div class="panel-bottom-bar">
            <a class="retro-link" href="#posts" style="font-family:var(--font-mono);font-size:11.5px;">← ver mis posts</a>
            <a class="back-home-btn" href="#home">✦ back to home ✦</a>
          </div>
        </div>
      </div>
    `;

    const statusEl = document.getElementById("admin-post-status");
    const submitBtn = document.getElementById("admin-post-submit");
    const manageEl = document.getElementById("admin-posts-manage");
    const keyInput = document.getElementById("post-admin-key");

    async function refreshManageList() {
      try {
        const all = await fetchPosts();
        const remote = all.filter(p => p.remote);
        if (!remote.length) {
          manageEl.innerHTML = "";
          return;
        }
        manageEl.innerHTML = `
          <div class="admin-manage-title">posts publicados en línea (${remote.length})</div>
          ${remote.map(p => `
            <div class="admin-post-row">
              <span class="admin-post-row__info">
                <strong>${escapeHtml(p.title)}</strong>
                <span>${escapeHtml(p.date)}</span>
              </span>
              <button class="admin-delete-btn" type="button" data-del-id="${escapeHtml(p.id)}">eliminar</button>
            </div>
          `).join("")}
        `;
        manageEl.querySelectorAll("[data-del-id]").forEach(btn => {
          btn.addEventListener("click", async () => {
            const adminKey = keyInput.value.trim();
            if (!adminKey) {
              statusEl.textContent = "escribe tu clave secreta arriba para eliminar";
              keyInput.focus();
              return;
            }
            if (!confirm("¿Seguro que quieres eliminar este post?")) return;
            statusEl.textContent = "";
            btn.disabled = true;
            try {
              await deleteRemotePost(adminKey, btn.getAttribute("data-del-id"));
              sessionStorage.setItem("mich_admin_post_key", adminKey);
              statusEl.style.color = "#4b7a58";
              statusEl.textContent = "post eliminado ✓";
              refreshManageList();
            } catch (err) {
              statusEl.style.color = "#a82848";
              statusEl.textContent = err.message.includes("invalid_key")
                ? "clave secreta incorrecta"
                : "no se pudo eliminar el post";
              btn.disabled = false;
            }
          });
        });
      } catch {
        manageEl.innerHTML = "";
      }
    }

    refreshManageList();

    document.getElementById("admin-post-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const adminKey = keyInput.value.trim();
      const titleEl = document.getElementById("post-title");
      const bodyEl = document.getElementById("post-body");
      const title = titleEl.value.trim();
      const body = bodyEl.value.trim();
      if (!adminKey || !title || !body) return;

      statusEl.textContent = "";
      submitBtn.disabled = true;
      submitBtn.textContent = "publicando...";
      try {
        await createRemotePost(adminKey, title, body);
        sessionStorage.setItem("mich_admin_post_key", adminKey);
        titleEl.value = "";
        bodyEl.value = "";
        statusEl.style.color = "#4b7a58";
        statusEl.textContent = "¡post publicado! ya está visible en #posts ♡";
        refreshManageList();
      } catch (err) {
        statusEl.style.color = "#a82848";
        statusEl.textContent = err.message.includes("invalid_key")
          ? "clave secreta incorrecta"
          : "error al publicar (revisa que la tabla posts exista en Supabase)";
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = "publicar post ♡";
      }
    });
  }

  // =========================================================
  // 02D · ADMIN PICS (Panel privado de Mich para subir fotos)
  // =========================================================
  function renderAdminPics() {
    footerNote.textContent = "";
    const savedKey = sessionStorage.getItem("mich_admin_post_key") || "";

    viewport.innerHTML = `
      <div class="subpage-stripes">
        <div class="mauve-panel">
          <div class="top-blush-banner">📷 panel de mich · subir foto</div>

          <div class="admin-tabs">
            <a class="chip-btn" href="#admin" style="text-decoration:none;">✎ nuevo post</a>
            <a class="chip-btn is-active" href="#admin-pics" style="text-decoration:none;">📷 subir foto</a>
          </div>

          <div class="posts-feed">
            <form id="admin-pic-form" class="gb-form-card">
              <h3>Nueva foto para my camera</h3>
              <div class="gb-grid-2">
                <div class="gb-field">
                  <label for="pic-admin-key">Clave secreta</label>
                  <input id="pic-admin-key" type="password" required placeholder="tu clave de admin..." value="${escapeHtml(savedKey)}" autocomplete="off" />
                </div>
                <div class="gb-field">
                  <label for="pic-category">Categoría</label>
                  <select id="pic-category" class="admin-select">
                    <option value="yo">yo</option>
                    <option value="camara">mi cámara</option>
                    <option value="cielo">cielo</option>
                  </select>
                </div>
              </div>
              <div class="gb-field">
                <label for="pic-caption">Subtítulo de la foto</label>
                <input id="pic-caption" type="text" required maxlength="120" placeholder="ej. tarde bonita con mis amigos ♡" />
              </div>
              <div class="gb-field">
                <label for="pic-file">Seleccionar foto</label>
                <input id="pic-file" type="file" accept="image/*" required class="admin-file-input" />
              </div>
              <div id="pic-preview-box" class="admin-pic-preview" style="display:none;">
                <img id="pic-preview-img" src="" alt="Vista previa" />
              </div>
              <div class="gb-submit-row" style="align-items:center;gap:10px;">
                <span id="admin-pic-status" class="pw-error-msg" aria-live="polite"></span>
                <button id="admin-pic-submit" class="gb-submit-btn" type="submit">subir foto ♡</button>
              </div>
            </form>

            <div id="admin-pics-manage" class="admin-posts-manage"></div>
          </div>

          <div class="panel-bottom-bar">
            <a class="retro-link" href="#mycamera" style="font-family:var(--font-mono);font-size:11.5px;">← ver my camera</a>
            <a class="back-home-btn" href="#home">✦ back to home ✦</a>
          </div>
        </div>
      </div>
    `;

    const keyInput = document.getElementById("pic-admin-key");
    const fileInput = document.getElementById("pic-file");
    const previewBox = document.getElementById("pic-preview-box");
    const previewImg = document.getElementById("pic-preview-img");
    const statusEl = document.getElementById("admin-pic-status");
    const submitBtn = document.getElementById("admin-pic-submit");
    const manageEl = document.getElementById("admin-pics-manage");
    let compressedDataUrl = "";

    fileInput.addEventListener("change", async () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) {
        compressedDataUrl = "";
        previewBox.style.display = "none";
        return;
      }
      statusEl.style.color = "var(--text-muted)";
      statusEl.textContent = "preparando foto...";
      try {
        compressedDataUrl = await compressImageFile(file);
        previewImg.src = compressedDataUrl;
        previewBox.style.display = "flex";
        statusEl.textContent = "";
      } catch {
        compressedDataUrl = "";
        previewBox.style.display = "none";
        statusEl.style.color = "#a82848";
        statusEl.textContent = "no se pudo leer esa imagen, prueba con JPG o PNG";
      }
    });

    async function refreshPicsList() {
      try {
        const all = await fetchPics();
        const remote = all.filter(p => p.remote);
        if (!remote.length) {
          manageEl.innerHTML = "";
          return;
        }
        manageEl.innerHTML = `
          <div class="admin-manage-title">fotos subidas en línea (${remote.length})</div>
          ${remote.map(p => `
            <div class="admin-post-row">
              <span class="admin-pic-row__left">
                <img class="admin-pic-thumb" src="${p.dataUrl}" alt="" />
                <span class="admin-post-row__info">
                  <strong>${escapeHtml(p.caption)}</strong>
                  <span>${escapeHtml(p.category)} · ${escapeHtml(p.date)}</span>
                </span>
              </span>
              <button class="admin-delete-btn" type="button" data-del-pic-id="${escapeHtml(String(p.remoteId))}">eliminar</button>
            </div>
          `).join("")}
        `;
        manageEl.querySelectorAll("[data-del-pic-id]").forEach(btn => {
          btn.addEventListener("click", async () => {
            const adminKey = keyInput.value.trim();
            if (!adminKey) {
              statusEl.style.color = "#a82848";
              statusEl.textContent = "escribe tu clave secreta arriba para eliminar";
              keyInput.focus();
              return;
            }
            if (!confirm("¿Seguro que quieres eliminar esta foto?")) return;
            statusEl.textContent = "";
            btn.disabled = true;
            try {
              await deleteRemotePic(adminKey, btn.getAttribute("data-del-pic-id"));
              sessionStorage.setItem("mich_admin_post_key", adminKey);
              statusEl.style.color = "#4b7a58";
              statusEl.textContent = "foto eliminada ✓";
              refreshPicsList();
            } catch (err) {
              statusEl.style.color = "#a82848";
              statusEl.textContent = err.message.includes("invalid_key")
                ? "clave secreta incorrecta"
                : "no se pudo eliminar la foto";
              btn.disabled = false;
            }
          });
        });
      } catch {
        manageEl.innerHTML = "";
      }
    }

    refreshPicsList();

    document.getElementById("admin-pic-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const adminKey = keyInput.value.trim();
      const captionEl = document.getElementById("pic-caption");
      const categoryEl = document.getElementById("pic-category");
      const caption = captionEl.value.trim();
      const category = categoryEl.value;
      if (!adminKey || !caption || !compressedDataUrl) {
        statusEl.style.color = "#a82848";
        statusEl.textContent = "elige una foto y escribe su subtítulo";
        return;
      }

      statusEl.textContent = "";
      submitBtn.disabled = true;
      submitBtn.textContent = "subiendo...";
      try {
        await createRemotePic(adminKey, caption, category, compressedDataUrl);
        sessionStorage.setItem("mich_admin_post_key", adminKey);
        captionEl.value = "";
        fileInput.value = "";
        compressedDataUrl = "";
        previewBox.style.display = "none";
        statusEl.style.color = "#4b7a58";
        statusEl.textContent = "¡foto subida! ya aparece en my camera ♡";
        refreshPicsList();
      } catch (err) {
        statusEl.style.color = "#a82848";
        statusEl.textContent = err.message.includes("invalid_key")
          ? "clave secreta incorrecta"
          : "error al subir (revisa que la tabla pics exista en Supabase)";
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = "subir foto ♡";
      }
    });
  }

  function renderCurrentRoute() {
    const route = getRoute();
    if (route === "about") return renderAbout();
    if (route === "posts") return renderPosts();
    if (route === "admin" || route === "nuevo-post") return renderAdminPosts();
    if (route === "admin-pics" || route === "subir-foto") return renderAdminPics();
    if (route === "mycamera" || route === "pics") return renderMyCamera();
    if (route === "quiz") return renderQuiz();
    if (route === "guestbook") return renderGuestbook();
    if (route === "minibar") return renderMinibar();
    return renderHome();
  }

  // Lightbox close handlers
  const lb = document.getElementById("pic-lightbox");
  document.getElementById("lightbox-close").addEventListener("click", () => lb.classList.remove("is-open"));
  lb.addEventListener("click", (e) => {
    if (e.target === lb) lb.classList.remove("is-open");
  });

  window.addEventListener("hashchange", renderCurrentRoute);
  renderCurrentRoute();
})();
