/* ==========================================================
   ¿Dónde está Toby? — ficción interactiva
   Escenas en SVG, sonido sintetizado con Web Audio y
   navegación por nodos.
   ========================================================== */
(function () {
  'use strict';

  /* ---------------------------------------------------------
     1. SONIDO
     Todo se sintetiza en el navegador: no hay archivos de audio.
     --------------------------------------------------------- */
  let ctx = null;          // AudioContext (se crea con el primer toque)
  let master = null;       // volumen general
  let bus = null;          // salida de la escena actual (se corta al cambiar de nodo)
  let ruidoBuf = null;     // ruido blanco para viento, pasos, jadeos
  let loopActual = null;   // sonido continuo de una pieza audiovisual
  let soundOn = true;

  function iniciarAudio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!ctx) {
      ctx = new AC();
      const comp = ctx.createDynamicsCompressor();
      master = ctx.createGain();
      master.gain.value = soundOn ? 0.9 : 0;
      master.connect(comp);
      comp.connect(ctx.destination);
      ruidoBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = ruidoBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      nuevoBus();
    }
    if (ctx.state === 'suspended') ctx.resume();
  }

  function nuevoBus() {
    if (!ctx) return;
    if (bus) {
      const viejo = bus;
      viejo.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
      setTimeout(() => { try { viejo.disconnect(); } catch (e) { /* ya desconectado */ } }, 400);
    }
    bus = ctx.createGain();
    bus.gain.value = 1;
    bus.connect(master);
  }

  const puedeSonar = () => !!(ctx && bus);

  // Tono con envolvente (opcionalmente con barrido de frecuencia y filtro)
  function tono({ f = 440, f2 = null, dur = 0.2, tipo = 'sine', vol = 0.2, t = 0, ataque = 0.01, filtro = null, salida = null }) {
    if (!puedeSonar()) return;
    const t0 = ctx.currentTime + t;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = tipo;
    o.frequency.setValueAtTime(f, t0);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + ataque);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let nodo = o;
    if (filtro) {
      const fl = ctx.createBiquadFilter();
      fl.type = filtro.tipo || 'bandpass';
      fl.frequency.value = filtro.f || 1000;
      fl.Q.value = filtro.q || 1;
      o.connect(fl);
      nodo = fl;
    }
    nodo.connect(g);
    g.connect(salida || bus);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  // Ráfaga de ruido filtrado
  function ruido({ dur = 0.2, vol = 0.2, tipo = 'bandpass', f = 1000, q = 1, t = 0, ataque = 0.01, salida = null }) {
    if (!puedeSonar()) return;
    const t0 = ctx.currentTime + t;
    const s = ctx.createBufferSource();
    s.buffer = ruidoBuf;
    const fl = ctx.createBiquadFilter();
    fl.type = tipo;
    fl.frequency.value = f;
    fl.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + ataque);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(fl);
    fl.connect(g);
    g.connect(salida || bus);
    s.start(t0, Math.random() * 1.5);
    s.stop(t0 + dur + 0.05);
  }

  // Biblioteca de efectos (t = segundos de demora)
  const SFX = {
    paso(t = 0) {
      tono({ f: 150, f2: 60, dur: 0.09, vol: 0.22, t, salida: master });
      ruido({ dur: 0.06, vol: 0.08, tipo: 'lowpass', f: 500, t, salida: master });
    },
    pista(t = 0) {
      tono({ f: 523, f2: 1046, dur: 0.25, vol: 0.14, t, salida: master });
      tono({ f: 784, f2: 1568, dur: 0.3, vol: 0.1, t: t + 0.09, salida: master });
    },
    ladrido(t = 0, vol = 0.28, alto = 1) {
      tono({ f: 560 * alto, f2: 190 * alto, dur: 0.16, tipo: 'sawtooth', vol, t, filtro: { tipo: 'bandpass', f: 950, q: 1.1 } });
      ruido({ dur: 0.05, vol: vol * 0.5, f: 1600, q: 0.8, t });
    },
    ladridoFeliz(t = 0, vol = 0.24) {
      tono({ f: 720, f2: 320, dur: 0.12, tipo: 'sawtooth', vol, t, filtro: { tipo: 'bandpass', f: 1300, q: 1.2 } });
      ruido({ dur: 0.04, vol: vol * 0.4, f: 2000, q: 0.8, t });
    },
    ladridoLejano(t = 0) {          // con eco, como si retumbara en la plaza
      SFX.ladrido(t, 0.13, 0.95);
      SFX.ladrido(t + 0.26, 0.055, 0.95);
      SFX.ladrido(t + 0.52, 0.025, 0.95);
    },
    golpe(t = 0) {                  // la pelota contra el suelo
      tono({ f: 150, f2: 55, dur: 0.13, vol: 0.32, t });
      ruido({ dur: 0.05, vol: 0.12, tipo: 'lowpass', f: 350, t });
    },
    tic(t = 0) {                    // reloj de pared
      ruido({ dur: 0.025, vol: 0.09, tipo: 'highpass', f: 3500, t });
      tono({ f: 1900, dur: 0.02, tipo: 'square', vol: 0.025, t });
    },
    crujido(t = 0) {                // la puerta abierta se mueve
      tono({ f: 105, f2: 78, dur: 0.75, tipo: 'sawtooth', vol: 0.09, t, ataque: 0.12, filtro: { tipo: 'bandpass', f: 720, q: 9 } });
      tono({ f: 140, f2: 118, dur: 0.5, tipo: 'sawtooth', vol: 0.05, t: t + 0.18, ataque: 0.08, filtro: { tipo: 'bandpass', f: 900, q: 10 } });
    },
    pajaro(t = 0) {
      tono({ f: 2500, f2: 3400, dur: 0.08, vol: 0.05, t });
      tono({ f: 3200, f2: 2300, dur: 0.09, vol: 0.045, t: t + 0.11 });
    },
    silbido(t = 0) {                // «To-by» silbado
      tono({ f: 1180, f2: 1210, dur: 0.3, vol: 0.11, t, ataque: 0.04 });
      tono({ f: 1500, f2: 1320, dur: 0.42, vol: 0.11, t: t + 0.36, ataque: 0.04 });
    },
    gemido(t = 0) {                 // gemido alegre detrás del árbol
      tono({ f: 680, f2: 1080, dur: 0.34, tipo: 'triangle', vol: 0.09, t, ataque: 0.05 });
      tono({ f: 1020, f2: 740, dur: 0.42, tipo: 'triangle', vol: 0.08, t: t + 0.4, ataque: 0.05 });
    },
    jadeo(t = 0) {
      ruido({ dur: 0.09, vol: 0.06, f: 1800, q: 0.7, t, ataque: 0.02 });
    },
    escoba(t = 0) {
      ruido({ dur: 0.28, vol: 0.06, f: 2600, q: 0.6, t, ataque: 0.12 });
    },
    melodia(t = 0) {                // pequeño motivo de alegría
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tono({ f, dur: 0.32, tipo: 'triangle', vol: 0.08, t: t + i * 0.15 }));
    }
  };

  // Sonidos continuos de las piezas: viento por la puerta abierta o brisa en la plaza
  function iniciarLoop(tipo) {
    detenerLoop();
    if (!puedeSonar() || !tipo) return;
    const s = ctx.createBufferSource();
    s.buffer = ruidoBuf;
    s.loop = true;
    const fl = ctx.createBiquadFilter();
    fl.type = 'lowpass';
    fl.frequency.value = tipo === 'viento' ? 420 : 900;
    const g = ctx.createGain();
    g.gain.value = 0.0001;
    g.gain.setTargetAtTime(tipo === 'viento' ? 0.11 : 0.035, ctx.currentTime, 0.4);
    const lfo = ctx.createOscillator();
    const lfoGan = ctx.createGain();
    lfo.frequency.value = tipo === 'viento' ? 0.25 : 0.4;
    lfoGan.gain.value = tipo === 'viento' ? 0.05 : 0.015;
    lfo.connect(lfoGan);
    lfoGan.connect(g.gain);
    s.connect(fl);
    fl.connect(g);
    g.connect(bus);
    s.start();
    lfo.start();
    loopActual = { s, lfo, g };
  }
  function detenerLoop() {
    if (!loopActual || !ctx) return;
    const { s, lfo, g } = loopActual;
    g.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
    setTimeout(() => { try { s.stop(); lfo.stop(); } catch (e) { /* ya detenido */ } }, 400);
    loopActual = null;
  }

  function setSound(on) {
    soundOn = on;
    const btn = document.getElementById('audioBtn');
    btn.textContent = on ? '✏️ Sonido: ON' : '🔇 Sonido: OFF';
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    if (master) master.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, 0.05);
  }

  /* ---------------------------------------------------------
     2. DIBUJOS
     --------------------------------------------------------- */

  // Matas de pasto alto (determinístico, para que siempre se vea igual)
  function pastoAlto(x0, x1, base, altoMin, altoMax, matas, semilla, colores) {
    let s = semilla;
    const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
    let out = '';
    const ancho = (x1 - x0) / matas;
    for (let m = 0; m < matas; m++) {
      const cx = x0 + ancho * m + ancho / 2;
      let hojas = '';
      for (let i = 0; i < 7; i++) {
        const x = cx + (rnd() - 0.5) * ancho * 0.9;
        const h = altoMin + rnd() * (altoMax - altoMin);
        const lean = (rnd() - 0.5) * 36;
        const c = colores[Math.floor(rnd() * colores.length)];
        hojas += `<path d="M ${(x - 4).toFixed(1)} ${base} Q ${(x + lean * 0.4).toFixed(1)} ${(base - h * 0.6).toFixed(1)} ${(x + lean).toFixed(1)} ${(base - h).toFixed(1)} Q ${(x + lean * 0.3 + 3).toFixed(1)} ${(base - h * 0.5).toFixed(1)} ${(x + 5).toFixed(1)} ${base} Z" fill="${c}" stroke="#23201e" stroke-width="1"/>`;
      }
      out += `<g class="breeze-leaf${m % 2 ? ' lento' : ''}">${hojas}</g>`;
    }
    return out;
  }

  // Huella de pata (los dedos apuntan hacia adelante = hacia arriba)
  const huella = (x, y, esc = 1, op = 1) =>
    `<g transform="translate(${x}, ${y}) scale(${esc})" opacity="${op}"><ellipse cx="20" cy="24" rx="14" ry="11"/><circle cx="8" cy="6" r="4.5"/><circle cx="19" cy="3" r="4.5"/><circle cx="31" cy="6" r="4.5"/><circle cx="39" cy="15" r="4"/></g>`;

  // Nubes que van y vienen despacio
  const nubes = (lista) => lista.map(([x, y, e, d], i) =>
    `<g class="nube" style="animation-duration:${d}s;animation-delay:-${(i * 5) % d}s"><path transform="translate(${x}, ${y}) scale(${e})" d="M 4 30 Q -10 30 -4 18 Q 0 4 18 8 Q 26 -8 46 0 Q 66 -8 74 10 Q 94 10 90 24 Q 92 30 84 30 Z" fill="#fff" fill-opacity="0.92" stroke="#23201e" stroke-width="1.6"/></g>`).join('');

  // Bandada que cruza el cielo de izquierda a derecha
  const pajaros = (y, dur, delay = 0) =>
    `<g class="vuelo" style="animation-duration:${dur}s;animation-delay:${delay}s"><g transform="translate(0, ${y})" fill="none" stroke="#23201e" stroke-width="2" stroke-linecap="round"><path class="aleteo" d="M 0 0 Q 7 -7 14 0 Q 21 -7 28 0"/><path class="aleteo a2" d="M 34 12 Q 40 6 46 12 Q 52 6 58 12"/><path class="aleteo" d="M 16 24 Q 21 19 26 24 Q 31 19 36 24"/></g></g>`;

  // Hojas que caen de los árboles
  const hojasCaen = (lista) => lista.map(([x, y, d, del, color]) =>
    `<g class="hoja-cae" style="animation-duration:${d}s;animation-delay:${del}s"><path transform="translate(${x}, ${y})" d="M 0 0 Q 8 -6 16 0 Q 8 6 0 0 Z" fill="${color}" stroke="#23201e" stroke-width="1"/></g>`).join('');

  // Viñeteado suave en los bordes, como un cuadro de historieta
  const vineta = (id) => `<defs><radialGradient id="${id}" cx="50%" cy="50%" r="75%"><stop offset="60%" stop-color="#23201e" stop-opacity="0"/><stop offset="100%" stop-color="#23201e" stop-opacity="0.22"/></radialGradient></defs><rect width="800" height="450" fill="url(#${id})" pointer-events="none"/>`;
  function conVineta(svg, id) {
    const i = svg.lastIndexOf('<text class="cartel"');
    const pos = i >= 0 ? i : svg.lastIndexOf('</svg>');
    return svg.slice(0, pos) + vineta(id) + svg.slice(pos);
  }

  // --- Las 3 piezas audiovisuales (duran 10 s) ---
  const videoScenes = {
    // PIEZA 1 (nodo 1): llegada a casa; la camita vacía y la puerta del patio abierta.
    video1: `
      <svg class="scene-svg" viewBox="0 0 800 450" role="img" aria-label="Living de la casa: la camita de Toby vacía, la puerta trasera abierta y el protagonista que llama a Toby">
        <defs>
          <linearGradient id="v1Pared" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#faedcd"/><stop offset="100%" stop-color="#e9edc9"/></linearGradient>
          <linearGradient id="v1Piso" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#cb997e"/><stop offset="100%" stop-color="#9a6245"/></linearGradient>
        </defs>
        <rect width="800" height="290" fill="url(#v1Pared)"/>
        <line x1="0" y1="290" x2="800" y2="290" stroke="#23201e" stroke-width="3"/>
        <rect y="278" width="800" height="12" fill="#6b4c35" stroke="#23201e" stroke-width="1.5"/>
        <rect y="290" width="800" height="160" fill="url(#v1Piso)"/>
        <line x1="0" y1="335" x2="800" y2="335" stroke="#6b4c35" stroke-width="1.2"/>
        <line x1="0" y1="380" x2="800" y2="380" stroke="#6b4c35" stroke-width="1.2"/>
        <line x1="0" y1="420" x2="800" y2="420" stroke="#6b4c35" stroke-width="1.2"/>

        <!-- Luz del patio que entra por la puerta abierta -->
        <polygon points="572,290 738,290 830,452 470,452" fill="#fff3c4" opacity="0.42"/>
        <g fill="#fffbe6">
          <circle class="polvo" cx="620" cy="370" r="2.4"/><circle class="polvo p2" cx="664" cy="336" r="2"/><circle class="polvo p3" cx="706" cy="396" r="2.2"/><circle class="polvo p2" cx="590" cy="414" r="1.8"/><circle class="polvo p3" cx="640" cy="420" r="2"/>
        </g>

        <!-- La correa de Toby quedó colgada: se fue sin ella -->
        <circle cx="244" cy="128" r="4" fill="#6b4c35" stroke="#23201e" stroke-width="1.5"/>
        <path d="M 244 132 Q 258 150 250 168 Q 244 176 238 166 Q 232 152 244 132" stroke="#c0392b" stroke-width="4" fill="none"/>
        <path d="M 246 168 Q 254 196 242 220 Q 236 234 244 246" stroke="#c0392b" stroke-width="4" fill="none" stroke-linecap="round"/>
        <rect x="239" y="244" width="11" height="13" rx="2" fill="#f4c430" stroke="#23201e" stroke-width="1.5"/>

        <!-- Cuadro de Toby cachorro -->
        <g transform="translate(110, 80)">
          <rect width="90" height="70" rx="3" fill="#dda15e" stroke="#23201e" stroke-width="3"/>
          <rect x="8" y="8" width="74" height="54" fill="#fffdfa"/>
          <ellipse cx="45" cy="40" rx="16" ry="11" fill="#bc6c25"/>
          <circle cx="56" cy="30" r="8" fill="#bc6c25"/>
          <rect x="49" y="32" width="4" height="8" fill="#c0392b"/>
        </g>

        <!-- Reloj de pared: el segundero marca el silencio de la casa -->
        <g transform="translate(300, 80)">
          <circle r="26" fill="#fffdf6" stroke="#23201e" stroke-width="3"/>
          <g stroke="#23201e" stroke-width="2"><line y1="-21" y2="-16"/><line x1="21" x2="16"/><line y1="21" y2="16"/><line x1="-21" x2="-16"/></g>
          <line x2="0" y2="-13" stroke="#23201e" stroke-width="3" stroke-linecap="round"/>
          <line x2="10" y2="4" stroke="#23201e" stroke-width="3" stroke-linecap="round"/>
          <line class="segundero" x2="0" y2="-19" stroke="#c0392b" stroke-width="1.6" stroke-linecap="round"/>
          <circle r="2.5" fill="#23201e"/>
        </g>

        <!-- Puerta trasera abierta de par en par hacia el patio -->
        <g transform="translate(560, 60)">
          <rect width="180" height="230" fill="#a7c957" stroke="#23201e" stroke-width="3.5"/>
          <rect x="8" y="8" width="164" height="214" fill="#a7c957"/>
          <circle cx="120" cy="80" r="35" fill="#f4a261" opacity="0.6"/>
          <polygon points="172,0 210,30 210,240 172,230" fill="#fefae0" stroke="#23201e" stroke-width="3"/>
          <circle cx="185" cy="130" r="4" fill="#d4af37"/>
          <path class="curtain-sway" d="M 0 0 Q 30 110 10 230 L 40 230 Q 55 110 30 0 Z" fill="rgba(255,255,255,0.7)" stroke="#23201e" stroke-width="1.2"/>
        </g>

        <!-- Camita vacía de Toby -->
        <g transform="translate(180, 310)">
          <ellipse cx="60" cy="30" rx="65" ry="24" fill="#bc6c25" stroke="#23201e" stroke-width="2.5"/>
          <ellipse cx="60" cy="27" rx="52" ry="17" fill="#dda15e"/>
          <path d="M 45 27 L 75 27" stroke="#f8edeb" stroke-width="5" stroke-linecap="round"/>
        </g>

        <!-- Silla con mochila -->
        <g transform="translate(50, 200)">
          <rect x="15" y="40" width="40" height="50" rx="3" fill="#6c584c" stroke="#23201e" stroke-width="2.5"/>
          <line x1="20" y1="90" x2="16" y2="140" stroke="#23201e" stroke-width="3"/><line x1="50" y1="90" x2="54" y2="140" stroke="#23201e" stroke-width="3"/>
          <path d="M 22 35 L 48 35 L 45 70 L 25 70 Z" fill="#2b4c7e" stroke="#23201e" stroke-width="2"/>
        </g>

        <!-- Protagonista con los pies en el piso -->
        <g class="hero-house-anim">
          <ellipse cx="25" cy="180" rx="34" ry="9" fill="rgba(0,0,0,0.25)"/>
          <ellipse cx="12" cy="178" rx="14" ry="6" fill="#c0392b" stroke="#23201e" stroke-width="2"/>
          <ellipse cx="38" cy="178" rx="14" ry="6" fill="#c0392b" stroke="#23201e" stroke-width="2"/>
          <path d="M 6 105 L 44 105 L 46 174 L 30 174 L 25 130 L 20 174 L 4 174 Z" fill="#2b4c7e" stroke="#23201e" stroke-width="2.5"/>
          <path d="M 0 45 Q 25 40 50 45 L 45 105 L 5 105 Z" fill="#2d6a4f" stroke="#23201e" stroke-width="2.5"/>
          <path d="M 2 50 L -16 75 L -6 95" stroke="#23201e" stroke-width="3.5" fill="none" stroke-linecap="round"/>
          <path d="M 48 50 L 68 75 L 58 95" stroke="#23201e" stroke-width="3.5" fill="none" stroke-linecap="round"/>
          <circle cx="25" cy="22" r="22" fill="#fcd5ce" stroke="#23201e" stroke-width="2.5"/>
          <path d="M 6 22 C 2 -3, 48 -3, 44 22 Z" fill="#6f4e37" stroke="#23201e" stroke-width="2"/>
          <ellipse cx="18" cy="21" rx="3" ry="4" fill="#23201e"/><ellipse cx="32" cy="21" rx="3" ry="4" fill="#23201e"/>
          <circle cx="19" cy="19" r="1" fill="#fff"/><circle cx="33" cy="19" r="1" fill="#fff"/>
          <ellipse cx="25" cy="32" rx="5" ry="4" fill="#c0392b" stroke="#23201e" stroke-width="1.5"/>
          <g class="burbuja-pop">
            <path d="M 35 2 L 45 -16 L 165 -16 Q 175 -16 175 -28 L 175 -60 Q 175 -72 165 -72 L -15 -72 Q -25 -72 -25 -60 L -25 -28 Q -25 -16 -15 -16 L 25 -16 Z" fill="#fff" stroke="#23201e" stroke-width="2.5"/>
            <text x="75" y="-38" text-anchor="middle" font-family="Caveat, cursive" font-size="23" fill="#c0392b" font-weight="bold">¡¿Toby?! ¿Dónde estás?</text>
          </g>
        </g>
      </svg>`,

    // PIEZA 2 (nodo 8): la pelota rebota entre el pasto alto; detrás del arbusto, ladridos.
    video2: `
      <svg class="scene-svg" viewBox="0 0 800 450" role="img" aria-label="La pelota roja de Toby rebota entre el pasto alto de la plaza mientras un arbusto se sacude con ladridos">
        <defs>
          <linearGradient id="v2Cielo" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#a0c4ff"/><stop offset="100%" stop-color="#fdf0d5"/></linearGradient>
          <linearGradient id="v2Pasto" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#95d5b2"/><stop offset="100%" stop-color="#40916c"/></linearGradient>
        </defs>
        <rect width="800" height="230" fill="url(#v2Cielo)"/>
        ${nubes([[220, 96, 0.9, 9], [430, 124, 0.65, 11]])}
        ${pajaros(112, 12, 0.5)}
        <ellipse cx="140" cy="222" rx="160" ry="60" fill="#74c69d" opacity="0.5"/><ellipse cx="700" cy="222" rx="150" ry="65" fill="#74c69d" opacity="0.5"/>

        <!-- Zona de juegos a lo lejos -->
        <g transform="translate(95, 150)" stroke="#23201e" stroke-width="2.2" fill="none">
          <line x1="0" y1="72" x2="10" y2="0"/><line x1="16" y1="72" x2="26" y2="0"/>
          <line x1="3" y1="56" x2="19" y2="56"/><line x1="5" y1="40" x2="21" y2="40"/><line x1="7" y1="24" x2="23" y2="24"/>
          <path d="M 26 2 Q 58 34 92 72" stroke="#e76f51" stroke-width="6" stroke-linecap="round"/>
          <path d="M 10 0 L 28 0" stroke-width="4"/>
          <line x1="122" y1="72" x2="132" y2="4"/><line x1="182" y1="72" x2="172" y2="4"/><line x1="128" y1="4" x2="176" y2="4" stroke-width="3"/>
          <line x1="142" y1="4" x2="142" y2="48"/><line x1="160" y1="4" x2="160" y2="48"/>
          <rect x="137" y="48" width="28" height="5" fill="#2c5282"/>
        </g>

        <path d="M 0 220 Q 200 175 450 220 Q 650 200 800 230 L 800 450 L 0 450 Z" fill="url(#v2Pasto)"/>
        <path d="M 0 220 Q 200 175 450 220 Q 650 200 800 230" stroke="#23201e" stroke-width="2.5" fill="none"/>

        <!-- Árbol -->
        <path d="M 640 360 Q 660 210 625 150 Q 595 210 580 360" fill="#7f4f24" stroke="#23201e" stroke-width="3"/>
        <circle cx="615" cy="130" r="105" fill="#2d6a4f" stroke="#23201e" stroke-width="3"/><circle cx="680" cy="160" r="75" fill="#40916c" stroke="#23201e" stroke-width="2.5"/>

        <!-- Arbusto: detrás se escuchan los ladridos -->
        <g class="arbusto-ladra">
          <path d="M 490 362 Q 540 282 600 362 Q 660 292 730 362 Z" fill="#1b4332" stroke="#23201e" stroke-width="3"/>
          <path d="M 520 362 Q 560 312 600 362" fill="none" stroke="#2d6a4f" stroke-width="3"/>
          <path d="M 615 362 Q 660 318 705 362" fill="none" stroke="#2d6a4f" stroke-width="3"/>
        </g>
        <g class="guau-burbuja">
          <path d="M 640 286 L 668 252 L 760 252 Q 772 252 772 240 L 772 206 Q 772 194 760 194 L 668 194 Q 656 194 656 206 L 656 240 Q 656 252 668 252 Z" fill="#fff" stroke="#23201e" stroke-width="2.5"/>
          <text x="714" y="232" text-anchor="middle" font-family="Caveat, cursive" font-size="30" fill="#c0392b" font-weight="bold">¡GUAU!</text>
        </g>

        <!-- Pelota roja mordida rebotando (ciclo de 5 s) -->
        <g>
          <animate attributeName="opacity" dur="5s" repeatCount="indefinite" values="0;1;1;0" keyTimes="0;0.06;0.9;1"/>
          <g>
            <animateTransform attributeName="transform" type="translate" dur="5s" repeatCount="indefinite"
              values="40,250; 190,345; 255,272; 400,345; 462,292; 560,345; 600,322; 640,345; 662,345"
              keyTimes="0; 0.22; 0.32; 0.52; 0.62; 0.78; 0.86; 0.94; 1"
              keySplines="0.4 0 1 1; 0 0 0.6 1; 0.4 0 1 1; 0 0 0.6 1; 0.4 0 1 1; 0 0 0.6 1; 0.4 0 1 1; 0 0 1 1"
              calcMode="spline"/>
            <g>
              <animateTransform attributeName="transform" type="rotate" dur="5s" repeatCount="indefinite" values="0; 240; 360; 600; 720; 900; 1000; 1080; 1100"/>
              <circle r="26" fill="#e63946" stroke="#23201e" stroke-width="3"/>
              <path d="M -20 -9 Q 0 0 20 -9" stroke="#fff" stroke-width="3.5" fill="none"/>
              <path d="M -20 9 Q 0 0 20 9" stroke="#fff" stroke-width="3.5" fill="none"/>
              <polygon points="-8,-6 -5,-2 -2,-6" fill="#fff"/>
              <circle cx="-6" cy="-8" r="4" fill="#fff" opacity="0.6"/>
            </g>
          </g>
        </g>

        <!-- Pasto alto en primer plano -->
        ${pastoAlto(-20, 820, 452, 60, 118, 16, 7, ['#52b788', '#40916c', '#74c69d', '#2d6a4f'])}

        <text class="cartel" x="400" y="62" text-anchor="middle" font-family="Caveat, cursive" font-size="36" fill="#23201e">La pelota de Toby rebota entre el pasto alto</text>
      </svg>`,

    // PIEZA 3 (nodo 11): el reencuentro; Toby salta hacia los brazos del protagonista.
    video3: `
      <svg class="scene-svg" viewBox="0 0 800 450" role="img" aria-label="Al atardecer, Toby salta de alegría hacia los brazos abiertos del protagonista">
        <defs>
          <linearGradient id="v3Atardecer" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f77f00"/><stop offset="100%" stop-color="#eae2b7"/></linearGradient>
          <linearGradient id="v3Suelo" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#84a98c"/><stop offset="100%" stop-color="#354f52"/></linearGradient>
        </defs>
        <rect width="800" height="240" fill="url(#v3Atardecer)"/>
        <circle cx="400" cy="180" r="85" fill="#f4a261" opacity="0.4"/>
        <rect y="240" width="800" height="210" fill="url(#v3Suelo)"/><line x1="0" y1="240" x2="800" y2="240" stroke="#23201e" stroke-width="3.5"/>

        <!-- Protagonista con los brazos abiertos hacia Toby -->
        <g transform="translate(260, 180)">
          <ellipse cx="40" cy="170" rx="35" ry="9" fill="rgba(0,0,0,0.2)"/>
          <path d="M 20 120 L -5 165 L 35 165 Z" fill="#2b4c7e" stroke="#23201e" stroke-width="3"/>
          <path d="M 45 120 L 70 165 L 100 165 Z" fill="#2b4c7e" stroke="#23201e" stroke-width="3"/>
          <path d="M 5 50 L 45 50 L 60 120 L 10 120 Z" fill="#2d6a4f" stroke="#23201e" stroke-width="3"/>
          <path d="M 40 65 L 90 90 L 125 75" stroke="#23201e" stroke-width="4.5" fill="none" stroke-linecap="round"/>
          <path d="M 10 65 L 65 105 L 105 100" stroke="#23201e" stroke-width="4.5" fill="none" stroke-linecap="round"/>
          <circle cx="25" cy="25" r="22" fill="#fcd5ce" stroke="#23201e" stroke-width="2.5"/>
          <path d="M 5 25 C 0 0, 48 0, 45 25 Z" fill="#6f4e37" stroke="#23201e" stroke-width="2"/>
          <path d="M 18 26 Q 22 21 26 26" stroke="#23201e" stroke-width="2.5" fill="none"/><path d="M 30 26 Q 34 21 38 26" stroke="#23201e" stroke-width="2.5" fill="none"/>
          <path d="M 22 36 Q 28 44 34 36" stroke="#c0392b" stroke-width="2.5" fill="none"/>
        </g>

        <!-- Toby, espejado para que mire y salte hacia el protagonista -->
        <g transform="translate(940, 0) scale(-1, 1)">
          <g class="toby-leap-smooth">
            <ellipse cx="480" cy="345" rx="48" ry="12" fill="rgba(0,0,0,0.2)"/>
            <ellipse cx="470" cy="245" rx="50" ry="32" fill="#dda15e" stroke="#23201e" stroke-width="3.5"/>
            <g class="toby-tail-fluid">
              <path d="M 425 240 C 390 215, 380 175, 400 140 C 412 165, 420 195, 435 230 Z" fill="#bc6c25" stroke="#23201e" stroke-width="3"/>
            </g>
            <line x1="445" y1="270" x2="425" y2="315" stroke="#23201e" stroke-width="4.5" stroke-linecap="round"/>
            <line x1="465" y1="270" x2="450" y2="320" stroke="#23201e" stroke-width="4.5" stroke-linecap="round"/>
            <line x1="495" y1="270" x2="515" y2="305" stroke="#23201e" stroke-width="4.5" stroke-linecap="round"/>
            <line x1="512" y1="265" x2="532" y2="295" stroke="#23201e" stroke-width="4.5" stroke-linecap="round"/>
            <rect x="495" y="210" width="12" height="26" rx="3" fill="#c0392b" stroke="#23201e" stroke-width="2.2"/><circle cx="501" cy="235" r="4.5" fill="#f4c430" stroke="#23201e" stroke-width="1.8"/>
            <circle cx="522" cy="200" r="26" fill="#dda15e" stroke="#23201e" stroke-width="3.5"/>
            <ellipse cx="505" cy="195" rx="10" ry="22" fill="#bc6c25" stroke="#23201e" stroke-width="3"/>
            <ellipse cx="542" cy="210" rx="16" ry="12" fill="#fcd5ce" stroke="#23201e" stroke-width="2.5"/><circle cx="550" cy="205" r="5" fill="#23201e"/>
            <path d="M 538 218 C 538 235, 552 235, 552 218 Z" fill="#e63946" stroke="#23201e" stroke-width="2"/>
            <path d="M 522 192 Q 528 184 534 192" stroke="#23201e" stroke-width="3.5" fill="none"/>
          </g>
        </g>
        <g fill="#fff7d6" stroke="#23201e" stroke-width="1.2">
          <path class="destello" d="M 330 140 l 5 -14 l 5 14 l 14 5 l -14 5 l -5 14 l -5 -14 l -14 -5 Z"/>
          <path class="destello d2" d="M 600 128 l 4 -11 l 4 11 l 11 4 l -11 4 l -4 11 l -4 -11 l -11 -4 Z"/>
          <path class="destello d3" d="M 640 250 l 4 -10 l 4 10 l 10 4 l -10 4 l -4 10 l -4 -10 l -10 -4 Z"/>
          <path class="destello d2" d="M 236 196 l 3 -9 l 3 9 l 9 3 l -9 3 l -3 9 l -3 -9 l -9 -3 Z"/>
        </g>
        <g class="hearts-floating" transform="translate(375, 205)"><text font-family="Caveat, cursive" font-size="44" fill="#c0392b">❤</text></g>
        <g class="hearts-floating h2" transform="translate(470, 150)"><text font-family="Caveat, cursive" font-size="30" fill="#e63946">❤</text></g>
        <text class="cartel" x="400" y="70" text-anchor="middle" font-family="Caveat, cursive" font-size="42" fill="#23201e">¡Toby saltó directo a mis brazos!</text>
      </svg>`
  };

  // Sonido de cada pieza: [segundo, efecto]
  const PIEZAS = {
    video1: {
      dur: 10, loop: 'viento',
      eventos: [[0.8, 'crujido'], [6.4, 'crujido']].concat([1, 2, 3, 4, 5, 6, 7, 8, 9].map(s => [s, 'tic']))
    },
    video2: {
      dur: 10, loop: 'brisa',
      eventos: [
        [1.1, 'golpe'], [2.6, 'golpe'], [3.9, 'golpe'], [4.7, 'golpe'],
        [6.1, 'golpe'], [7.6, 'golpe'], [8.9, 'golpe'], [9.7, 'golpe'],
        [1.65, 'ladrido'], [2.0, 'ladrido'], [6.65, 'ladrido'], [7.0, 'ladrido'],
        [0.4, 'pajaro'], [3.3, 'pajaro'], [5.6, 'pajaro'], [8.4, 'pajaro']
      ]
    },
    video3: {
      dur: 10, loop: null,
      eventos: [
        [0.05, 'melodia'], [0.7, 'ladridoFeliz'], [1.0, 'ladridoFeliz'], [3.2, 'ladridoFeliz'],
        [5.05, 'melodia'], [5.7, 'ladridoFeliz'], [6.0, 'ladridoFeliz'], [8.2, 'ladridoFeliz']
      ].concat([1.5, 1.8, 2.1, 2.4, 3.7, 4.0, 4.3, 6.5, 6.8, 7.1, 7.4, 8.7, 9.0, 9.3].map(s => [s, 'jadeo']))
    }
  };

  // --- Viñetas ilustradas ---
  const illustrationScenes = {
    // NODO 2: el patio, con las huellas que salen por el portón
    patio: `
      <svg class="scene-svg" viewBox="0 0 800 450" role="img" aria-label="Patio con la cucha de Toby, el bebedero volcado y huellas de barro que van hacia el portón abierto">
        <defs>
          <linearGradient id="p2Cielo" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffd194"/><stop offset="100%" stop-color="#d9ed92"/></linearGradient>
          <linearGradient id="p2Barro" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#b08968"/><stop offset="100%" stop-color="#58311e"/></linearGradient>
        </defs>
        <rect width="800" height="230" fill="url(#p2Cielo)"/>
        <circle cx="700" cy="62" r="38" fill="#f4a261" opacity="0.6"/>
        ${nubes([[300, 84, 0.75, 10], [500, 100, 0.55, 12]])}
        <!-- Medianera del fondo -->
        <rect x="220" y="140" width="408" height="90" fill="#c98b6b" stroke="#23201e" stroke-width="2.5"/>
        <g stroke="#23201e" stroke-width="1.2" opacity="0.35"><line x1="220" y1="170" x2="628" y2="170"/><line x1="220" y1="200" x2="628" y2="200"/></g>
        <!-- Flores al pie de la medianera -->
        <g class="breeze-leaf">
          <line x1="268" y1="232" x2="268" y2="206" stroke="#2d6a4f" stroke-width="3"/><ellipse cx="268" cy="202" rx="7" ry="9" fill="#e63946" stroke="#23201e" stroke-width="1.5"/>
          <line x1="290" y1="232" x2="292" y2="212" stroke="#2d6a4f" stroke-width="3"/><ellipse cx="292" cy="208" rx="6" ry="8" fill="#f4c430" stroke="#23201e" stroke-width="1.5"/>
        </g>
        <g class="breeze-leaf lento">
          <line x1="520" y1="232" x2="520" y2="204" stroke="#2d6a4f" stroke-width="3"/><ellipse cx="520" cy="200" rx="7" ry="9" fill="#f4c430" stroke="#23201e" stroke-width="1.5"/>
          <line x1="544" y1="232" x2="546" y2="210" stroke="#2d6a4f" stroke-width="3"/><ellipse cx="546" cy="206" rx="6" ry="8" fill="#e63946" stroke="#23201e" stroke-width="1.5"/>
        </g>
        <!-- Muro lateral con hiedra -->
        <rect x="0" y="60" width="220" height="170" fill="#bc6c47" stroke="#23201e" stroke-width="3"/>
        <g stroke="#23201e" stroke-width="1.5" opacity="0.5"><line x1="0" y1="100" x2="220" y2="100"/><line x1="0" y1="140" x2="220" y2="140"/><line x1="0" y1="180" x2="220" y2="180"/></g>
        <path class="breeze-leaf lento" d="M 20 230 Q 50 120 40 80 Q 80 140 100 230" fill="#2d6a4f" opacity="0.85"/>
        <!-- Pasto -->
        <rect y="230" width="800" height="220" fill="#606c38"/><line x1="0" y1="230" x2="642" y2="230" stroke="#23201e" stroke-width="3"/>
        <!-- Portón abierto: se ve la vereda -->
        <rect x="642" y="230" width="126" height="72" fill="#adb5bd"/>
        <line x1="642" y1="262" x2="768" y2="262" stroke="#23201e" stroke-width="1.5" opacity="0.5"/>
        <rect x="628" y="104" width="14" height="202" fill="#6b4c35" stroke="#23201e" stroke-width="2.5"/>
        <rect x="768" y="104" width="14" height="202" fill="#6b4c35" stroke="#23201e" stroke-width="2.5"/>
        <rect x="782" y="140" width="18" height="90" fill="#c98b6b" stroke="#23201e" stroke-width="2.5"/>
        <polygon points="642,122 586,148 586,324 642,302" fill="#a66a44" stroke="#23201e" stroke-width="3"/>
        <g stroke="#23201e" stroke-width="1.5" opacity="0.6"><line x1="605" y1="140" x2="605" y2="317"/><line x1="623" y1="131" x2="623" y2="310"/></g>
        <ellipse cx="190" cy="262" rx="58" ry="8" fill="rgba(0,0,0,0.22)"/>
        <!-- Cucha de Toby -->
        <g transform="translate(140, 140)">
          <polygon points="50,10 0,55 100,55" fill="#9b2226" stroke="#23201e" stroke-width="2.5"/>
          <rect x="10" y="55" width="80" height="65" fill="#dda15e" stroke="#23201e" stroke-width="2.5"/>
          <ellipse cx="50" cy="120" rx="20" ry="30" fill="#281d18"/>
          <rect x="30" y="62" width="40" height="14" rx="3" fill="#fefae0" stroke="#23201e" stroke-width="1.5"/>
          <text x="50" y="73" text-anchor="middle" font-family="Caveat, cursive" font-size="12" fill="#23201e" font-weight="bold">TOBY</text>
        </g>
        <!-- Cantero con huellas que siguen hasta el portón -->
        <ellipse cx="440" cy="335" rx="140" ry="55" fill="url(#p2Barro)" stroke="#23201e" stroke-width="2.5"/>
        <g fill="#2b1704">
          ${huella(340, 340)}${huella(420, 315)}${huella(500, 335)}
          ${huella(566, 302, 0.85, 0.85)}${huella(622, 286, 0.72, 0.7)}${huella(670, 268, 0.6, 0.55)}
        </g>
        <!-- Bebedero volcado -->
        <ellipse cx="285" cy="372" rx="44" ry="9" fill="#a8dadc" opacity="0.85"/>
        <g transform="translate(262, 352) rotate(-28)"><path d="M -26 -4 L 26 -4 L 18 14 L -18 14 Z" fill="#457b9d" stroke="#23201e" stroke-width="2"/></g>
        <!-- Mariposa -->
        <g class="mariposa"><g transform="translate(110, 190)">
          <ellipse class="ala" cx="-6" cy="0" rx="7" ry="10" fill="#f4a261" stroke="#23201e" stroke-width="1.2"/>
          <ellipse class="ala a2" cx="6" cy="0" rx="7" ry="10" fill="#f4a261" stroke="#23201e" stroke-width="1.2"/>
          <line x1="0" y1="-8" x2="0" y2="8" stroke="#23201e" stroke-width="2.5" stroke-linecap="round"/>
        </g></g>
        <text class="cartel" x="400" y="52" text-anchor="middle" font-family="Caveat, cursive" font-size="36" fill="#23201e">El patio: huellas de barro hacia el portón</text>
      </svg>`,

    // NODO 3: la calle; a lo lejos, los árboles de la plaza y una vecina que barre
    calle: `
      <svg class="scene-svg" viewBox="0 0 800 450" role="img" aria-label="Calle tranquila del barrio; a lo lejos se ven los árboles de la plaza y una vecina barriendo la vereda">
        <defs><linearGradient id="c3Cielo" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#bde0fe"/><stop offset="100%" stop-color="#ffeedb"/></linearGradient></defs>
        <rect width="800" height="290" fill="url(#c3Cielo)"/>
        ${nubes([[24, 104, 0.7, 12], [436, 96, 0.6, 10], [690, 120, 0.5, 13]])}
        ${pajaros(138, 15, 0)}
        <rect x="186" y="112" width="16" height="44" fill="#9b2226" stroke="#23201e" stroke-width="2"/>
        <polygon points="70,190 150,90 230,190" fill="#d90429" stroke="#23201e" stroke-width="2.5"/><rect x="85" y="190" width="130" height="95" fill="#fefae0" stroke="#23201e" stroke-width="2.5"/><rect x="135" y="225" width="30" height="60" fill="#6c584c" stroke="#23201e" stroke-width="1.5"/>
        <rect x="178" y="210" width="26" height="24" fill="#bde0fe" stroke="#23201e" stroke-width="1.5"/><line x1="191" y1="210" x2="191" y2="234" stroke="#23201e" stroke-width="1.2"/>
        <rect x="98" y="210" width="26" height="24" fill="#bde0fe" stroke="#23201e" stroke-width="1.5"/><line x1="111" y1="210" x2="111" y2="234" stroke="#23201e" stroke-width="1.2"/>
        <polygon points="250,190 330,105 410,190" fill="#f4a261" stroke="#23201e" stroke-width="2.5"/><rect x="265" y="190" width="130" height="95" fill="#e9edc9" stroke="#23201e" stroke-width="2.5"/><rect x="282" y="215" width="28" height="24" fill="#bde0fe" stroke="#23201e" stroke-width="1.5"/><rect x="346" y="232" width="28" height="53" fill="#99582a" stroke="#23201e" stroke-width="1.5"/><circle cx="368" cy="260" r="2" fill="#f4c430"/>
        <!-- Árboles de la plaza, a lo lejos -->
        <g opacity="0.85">
          <rect x="476" y="232" width="7" height="53" fill="#7f4f24"/><rect x="528" y="225" width="8" height="60" fill="#7f4f24"/><rect x="580" y="235" width="7" height="50" fill="#7f4f24"/>
          <circle cx="480" cy="215" r="32" fill="#52796f" stroke="#23201e" stroke-width="2"/>
          <circle cx="532" cy="198" r="42" fill="#354f52" stroke="#23201e" stroke-width="2"/>
          <circle cx="584" cy="220" r="30" fill="#52796f" stroke="#23201e" stroke-width="2"/>
          <g stroke="#23201e" stroke-width="1.5"><line x1="440" y1="285" x2="440" y2="268"/><line x1="460" y1="285" x2="460" y2="268"/><line x1="500" y1="285" x2="500" y2="268"/><line x1="560" y1="285" x2="560" y2="268"/><line x1="600" y1="285" x2="600" y2="268"/><line x1="436" y1="270" x2="604" y2="270"/></g>
        </g>
        <rect y="285" width="800" height="35" fill="#adb5bd"/><line x1="0" y1="285" x2="800" y2="285" stroke="#23201e" stroke-width="3"/>
        <rect y="320" width="800" height="130" fill="#2b2d42"/><line x1="0" y1="320" x2="800" y2="320" stroke="#23201e" stroke-width="3"/>
        <line x1="120" y1="380" x2="240" y2="380" stroke="#f4c430" stroke-width="5" stroke-dasharray="35 25"/>
        <line x1="380" y1="380" x2="500" y2="380" stroke="#f4c430" stroke-width="5" stroke-dasharray="35 25"/>
        <line x1="620" y1="70" x2="620" y2="285" stroke="#23201e" stroke-width="4.5"/><polygon points="610,70 630,70 625,45 615,45" fill="#ffe3a0" stroke="#23201e" stroke-width="2"/>
        <!-- Vecina barriendo la vereda -->
        <g transform="translate(686, 222) scale(1.2)">
          <ellipse cx="10" cy="76" rx="18" ry="4" fill="rgba(0,0,0,0.2)"/>
          <line x1="5" y1="60" x2="5" y2="74" stroke="#23201e" stroke-width="3"/><line x1="15" y1="60" x2="15" y2="74" stroke="#23201e" stroke-width="3"/>
          <path d="M 2 18 L 18 18 L 25 62 L -5 62 Z" fill="#9b5de5" stroke="#23201e" stroke-width="2"/>
          <rect x="4" y="28" width="12" height="26" fill="#fff" stroke="#23201e" stroke-width="1.2"/>
          <circle cx="10" cy="8" r="9" fill="#fcd5ce" stroke="#23201e" stroke-width="1.8"/>
          <path d="M 1 7 Q 10 -6 19 7" fill="#8d8d8d" stroke="#23201e" stroke-width="1.2"/><circle cx="18" cy="2" r="4" fill="#8d8d8d" stroke="#23201e" stroke-width="1.2"/>
          <g class="escoba">
            <line x1="12" y1="22" x2="-8" y2="72" stroke="#8d6e63" stroke-width="3" stroke-linecap="round"/>
            <polygon points="-18,70 2,70 -2,80 -16,80" fill="#e9c46a" stroke="#23201e" stroke-width="1.5"/>
          </g>
          <line x1="16" y1="26" x2="12" y2="22" stroke="#23201e" stroke-width="3" stroke-linecap="round"/>
        </g>
        <text class="cartel" x="400" y="55" text-anchor="middle" font-family="Caveat, cursive" font-size="34" fill="#23201e">La calle: a lo lejos, los árboles de la plaza</text>
      </svg>`,

    // NODO 4: las huellas cruzan el asfalto y entran a la plaza
    huellas: `
      <svg class="scene-svg" viewBox="0 0 800 450" role="img" aria-label="Huellas de barro que cruzan el asfalto de la calle y entran a la plaza">
        <defs>
          <linearGradient id="h4Barro" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#b08968"/><stop offset="100%" stop-color="#6f4e37"/></linearGradient>
          <linearGradient id="h4Cielo" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#cfe8ff"/><stop offset="100%" stop-color="#f6f1df"/></linearGradient>
        </defs>
        <rect width="800" height="150" fill="url(#h4Cielo)"/>
        ${nubes([[300, 76, 0.6, 10], [452, 88, 0.48, 12]])}
        <!-- La plaza, del otro lado de la calle -->
        <rect y="140" width="800" height="62" fill="#6a994e"/>
        <rect x="96" y="132" width="9" height="58" fill="#7f4f24"/><rect x="186" y="140" width="8" height="52" fill="#7f4f24"/><rect x="596" y="130" width="9" height="60" fill="#7f4f24"/><rect x="697" y="138" width="8" height="54" fill="#7f4f24"/>
        <circle cx="100" cy="112" r="46" fill="#2d6a4f" stroke="#23201e" stroke-width="2.5"/>
        <circle cx="190" cy="124" r="36" fill="#40916c" stroke="#23201e" stroke-width="2.5"/>
        <circle cx="600" cy="110" r="48" fill="#2d6a4f" stroke="#23201e" stroke-width="2.5"/>
        <circle cx="700" cy="122" r="38" fill="#40916c" stroke="#23201e" stroke-width="2.5"/>
        <!-- Calle -->
        <rect y="200" width="800" height="12" fill="#ced4da" stroke="#23201e" stroke-width="2"/>
        <rect y="212" width="800" height="78" fill="#495057"/>
        <line x1="0" y1="251" x2="800" y2="251" stroke="#f4c430" stroke-width="5" stroke-dasharray="40 30"/>
        <rect y="290" width="800" height="12" fill="#ced4da" stroke="#23201e" stroke-width="2"/>
        <!-- Tierra con barro -->
        <rect y="302" width="800" height="148" fill="url(#h4Barro)"/>
        <circle cx="200" cy="350" r="4" fill="#8d6e63"/><circle cx="560" cy="410" r="5" fill="#5d4037"/><circle cx="640" cy="340" r="3" fill="#5d4037"/>
        <path class="breeze-leaf" d="M 230 395 Q 245 375 260 390 Q 245 405 230 395" fill="#d97706" stroke="#23201e" stroke-width="1.5"/>
        <g fill="#2b1704">
          <g class="huella-seq">${huella(300, 382, 1.3)}</g>
          <g class="huella-seq" style="animation-delay:0.45s">${huella(342, 318, 1.0)}</g>
          <g class="huella-seq" style="animation-delay:0.9s">${huella(372, 258, 0.78, 0.7)}</g>
          <g class="huella-seq" style="animation-delay:1.35s">${huella(392, 218, 0.62, 0.55)}</g>
          <g class="huella-seq" style="animation-delay:1.8s">${huella(408, 160, 0.55, 0.75)}</g>
        </g>
        <text class="cartel" x="400" y="48" text-anchor="middle" font-family="Caveat, cursive" font-size="36" fill="#23201e">Las huellas cruzan la calle hacia la plaza</text>
      </svg>`,

    // NODO 5: la plaza, con senderos que se bifurcan y vecinos conversando
    plaza: `
      <svg class="scene-svg" viewBox="0 0 800 450" role="img" aria-label="Plaza del barrio: fuente central, senderos que se bifurcan, bancos y dos vecinos conversando">
        <defs>
          <linearGradient id="p5Cielo" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#90e0ef"/><stop offset="100%" stop-color="#caf0f8"/></linearGradient>
          <linearGradient id="p5Agua" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#00b4d8"/><stop offset="100%" stop-color="#0077b6"/></linearGradient>
        </defs>
        <rect width="800" height="230" fill="url(#p5Cielo)"/>
        ${nubes([[322, 80, 0.7, 11], [462, 96, 0.55, 9]])}
        ${pajaros(150, 16, 2)}
        <rect y="230" width="800" height="220" fill="#40916c"/><line x1="0" y1="230" x2="800" y2="230" stroke="#23201e" stroke-width="3"/>
        <!-- Senderos que se bifurcan -->
        <g fill="none" stroke-linecap="round">
          <path d="M 385 335 Q 260 300 105 248" stroke="#23201e" stroke-width="31"/>
          <path d="M 415 335 Q 540 300 695 248" stroke="#23201e" stroke-width="31"/>
          <path d="M 385 335 Q 260 300 105 248" stroke="#e6ccb2" stroke-width="26"/>
          <path d="M 415 335 Q 540 300 695 248" stroke="#e6ccb2" stroke-width="26"/>
        </g>
        <polygon points="360,452 440,452 422,330 378,330" fill="#e6ccb2" stroke="#23201e" stroke-width="2.5"/>
        <!-- Arboleda -->
        <circle cx="130" cy="140" r="85" fill="#1b4332" stroke="#23201e" stroke-width="3"/>
        <circle cx="170" cy="160" r="65" fill="#2d6a4f" stroke="#23201e" stroke-width="2.5"/>
        <circle cx="690" cy="130" r="95" fill="#1b4332" stroke="#23201e" stroke-width="3"/>
        <circle cx="650" cy="155" r="70" fill="#2d6a4f" stroke="#23201e" stroke-width="2.5"/>
        <!-- Farola -->
        <line x1="280" y1="120" x2="280" y2="262" stroke="#23201e" stroke-width="4"/>
        <circle cx="265" cy="115" r="8" fill="#ffe3a0" stroke="#23201e" stroke-width="1.5"/>
        <circle cx="295" cy="115" r="8" fill="#ffe3a0" stroke="#23201e" stroke-width="1.5"/>
        <!-- Fuente central -->
        <g transform="translate(400, 260)">
          <ellipse cx="0" cy="40" rx="90" ry="24" fill="#adb5bd" stroke="#23201e" stroke-width="3"/>
          <ellipse cx="0" cy="37" rx="78" ry="18" fill="url(#p5Agua)"/>
          <rect x="-16" y="10" width="32" height="30" fill="#6c757d" stroke="#23201e" stroke-width="2"/>
          <ellipse cx="0" cy="10" rx="35" ry="10" fill="#ced4da" stroke="#23201e" stroke-width="2.5"/>
          <path class="water-spray" d="M 0 10 Q -15 -25 0 -45 Q 15 -25 0 10" fill="#caf0f8" stroke="#0077b6" stroke-width="2"/>
          <g fill="#90e0ef" stroke="#0077b6" stroke-width="1">
            <circle class="gota izq" cx="0" cy="-42" r="3"/><circle class="gota der" cx="0" cy="-42" r="3"/>
            <circle class="gota izq g2" cx="0" cy="-42" r="2.5"/><circle class="gota der g2" cx="0" cy="-42" r="2.5"/>
          </g>
        </g>
        <!-- Palomas picoteando -->
        <g transform="translate(518, 372)">
          <ellipse cx="0" cy="0" rx="14" ry="9" fill="#adb5bd" stroke="#23201e" stroke-width="1.8"/>
          <path d="M -12 -2 L -22 -6 L -20 3 Z" fill="#6c757d" stroke="#23201e" stroke-width="1.2"/>
          <g class="picotea"><circle cx="12" cy="-8" r="6" fill="#868e96" stroke="#23201e" stroke-width="1.5"/><path d="M 17 -8 L 22 -6 L 17 -5 Z" fill="#f4a261"/><circle cx="13" cy="-9" r="1.2" fill="#23201e"/></g>
          <line x1="-3" y1="8" x2="-4" y2="14" stroke="#e76f51" stroke-width="2"/><line x1="3" y1="8" x2="4" y2="14" stroke="#e76f51" stroke-width="2"/>
        </g>
        <g transform="translate(566, 388) scale(-1, 1)">
          <ellipse cx="0" cy="0" rx="13" ry="8" fill="#ced4da" stroke="#23201e" stroke-width="1.8"/>
          <path d="M -11 -2 L -20 -6 L -18 3 Z" fill="#6c757d" stroke="#23201e" stroke-width="1.2"/>
          <g class="picotea p2"><circle cx="11" cy="-7" r="5.5" fill="#868e96" stroke="#23201e" stroke-width="1.5"/><path d="M 16 -7 L 21 -5 L 16 -4 Z" fill="#f4a261"/><circle cx="12" cy="-8" r="1.2" fill="#23201e"/></g>
          <line x1="-3" y1="7" x2="-4" y2="13" stroke="#e76f51" stroke-width="2"/><line x1="3" y1="7" x2="4" y2="13" stroke="#e76f51" stroke-width="2"/>
        </g>
        <!-- Cartel en la bifurcación -->
        <g transform="translate(288, 352)">
          <line x1="0" y1="0" x2="0" y2="74" stroke="#23201e" stroke-width="4"/>
          <polygon points="-82,4 -8,4 -8,24 -82,24 -94,14" fill="#fefae0" stroke="#23201e" stroke-width="2"/>
          <text x="-48" y="19" text-anchor="middle" font-family="'Patrick Hand', cursive" font-size="14" fill="#23201e">JUEGOS</text>
          <polygon points="8,30 74,30 86,40 74,50 8,50" fill="#fefae0" stroke="#23201e" stroke-width="2"/>
          <text x="44" y="45" text-anchor="middle" font-family="'Patrick Hand', cursive" font-size="14" fill="#23201e">SENDERO</text>
        </g>
        <!-- Banco derecho -->
        <g transform="translate(620, 270)">
          <rect x="0" y="20" width="100" height="12" rx="3" fill="#99582a" stroke="#23201e" stroke-width="2"/>
          <line x1="15" y1="32" x2="10" y2="60" stroke="#23201e" stroke-width="3"/><line x1="85" y1="32" x2="90" y2="60" stroke="#23201e" stroke-width="3"/>
        </g>
        <!-- Banco izquierdo con dos vecinos que conversan -->
        <g transform="translate(66, 272)">
          <rect x="0" y="-18" width="128" height="8" rx="2" fill="#99582a" stroke="#23201e" stroke-width="2"/>
          <!-- Señora con sombrero de paja -->
          <line x1="24" y1="30" x2="22" y2="56" stroke="#23201e" stroke-width="3"/><line x1="38" y1="30" x2="40" y2="56" stroke="#23201e" stroke-width="3"/>
          <path d="M 16 -14 L 44 -14 L 48 30 L 12 30 Z" fill="#9b5de5" stroke="#23201e" stroke-width="2"/>
          <circle cx="30" cy="-27" r="12" fill="#fcd5ce" stroke="#23201e" stroke-width="2"/>
          <ellipse cx="30" cy="-36" rx="20" ry="5" fill="#e9d8a6" stroke="#23201e" stroke-width="1.5"/><path d="M 20 -37 Q 30 -50 40 -37" fill="#ddb892" stroke="#23201e" stroke-width="1.5"/>
          <path d="M 26 -22 Q 30 -19 34 -22" stroke="#c0392b" stroke-width="1.5" fill="none"/>
          <!-- Señor con gorra -->
          <line x1="88" y1="30" x2="86" y2="56" stroke="#23201e" stroke-width="3"/><line x1="102" y1="30" x2="104" y2="56" stroke="#23201e" stroke-width="3"/>
          <path d="M 80 -14 L 108 -14 L 110 30 L 78 30 Z" fill="#457b9d" stroke="#23201e" stroke-width="2"/>
          <circle cx="94" cy="-27" r="12" fill="#e0b49a" stroke="#23201e" stroke-width="2"/>
          <path d="M 82 -30 Q 94 -44 106 -30 Z" fill="#6c584c" stroke="#23201e" stroke-width="1.5"/><path d="M 82 -30 L 72 -28" stroke="#23201e" stroke-width="3" stroke-linecap="round"/>
          <path d="M 90 -21 Q 94 -18 98 -21" stroke="#23201e" stroke-width="1.5" fill="none"/>
          <rect x="0" y="28" width="128" height="10" rx="3" fill="#99582a" stroke="#23201e" stroke-width="2"/>
          <line x1="12" y1="38" x2="8" y2="62" stroke="#23201e" stroke-width="3"/><line x1="116" y1="38" x2="120" y2="62" stroke="#23201e" stroke-width="3"/>
          <!-- Globitos de conversación -->
          <g class="charla-a"><ellipse cx="44" cy="-66" rx="22" ry="12" fill="#fff" stroke="#23201e" stroke-width="1.8"/><text x="44" y="-61" text-anchor="middle" font-size="16" fill="#23201e">…</text></g>
          <g class="charla-b"><ellipse cx="84" cy="-66" rx="22" ry="12" fill="#fff" stroke="#23201e" stroke-width="1.8"/><text x="84" y="-61" text-anchor="middle" font-size="16" fill="#23201e">…</text></g>
        </g>
        <text class="cartel" x="400" y="55" text-anchor="middle" font-family="Caveat, cursive" font-size="38" fill="#23201e">La plaza del barrio</text>
      </svg>`,

    // NODO 6: la señora de la plaza sonríe y señala la zona de juegos
    preguntar: `
      <svg class="scene-svg" viewBox="0 0 800 450" role="img" aria-label="En la plaza, una señora sonriente señala el cartel de la zona de juegos y cuenta que vio pasar a un perrito con collar rojo">
        <defs><linearGradient id="n6Cielo" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#cdebf7"/><stop offset="100%" stop-color="#f8edeb"/></linearGradient></defs>
        <rect width="800" height="250" fill="url(#n6Cielo)"/>
        ${nubes([[48, 70, 0.8, 12], [196, 40, 0.55, 10]])}
        <rect y="250" width="800" height="200" fill="#74a57f"/><line x1="0" y1="250" x2="800" y2="250" stroke="#23201e" stroke-width="3"/>
        <polygon points="470,250 510,250 600,452 400,452" fill="#e6ccb2" stroke="#23201e" stroke-width="2.5"/>
        <!-- Árbol y banco de la plaza -->
        <path d="M 735 330 Q 750 230 722 170 Q 700 230 690 330" fill="#7f4f24" stroke="#23201e" stroke-width="3"/>
        <circle cx="715" cy="140" r="80" fill="#2d6a4f" stroke="#23201e" stroke-width="3"/>
        <g transform="translate(600, 318)">
          <rect x="0" y="0" width="96" height="11" rx="3" fill="#99582a" stroke="#23201e" stroke-width="2"/>
          <line x1="12" y1="11" x2="8" y2="38" stroke="#23201e" stroke-width="3"/><line x1="84" y1="11" x2="88" y2="38" stroke="#23201e" stroke-width="3"/>
        </g>
        <!-- Cartel de la zona de juegos -->
        <g transform="translate(30, 196)">
          <line x1="70" y1="40" x2="70" y2="150" stroke="#23201e" stroke-width="4"/>
          <polygon points="18,0 140,0 140,40 18,40 0,20" fill="#fefae0" stroke="#23201e" stroke-width="2.5"/>
          <text x="78" y="27" text-anchor="middle" font-family="'Patrick Hand', cursive" font-size="17" fill="#23201e">ZONA DE JUEGOS</text>
        </g>
        <!-- Señora con sombrero de paja, delantal y bolsa -->
        <g transform="translate(240, 150)">
          <ellipse cx="30" cy="218" rx="40" ry="8" fill="rgba(0,0,0,0.2)"/>
          <line x1="18" y1="188" x2="18" y2="212" stroke="#23201e" stroke-width="4"/><line x1="42" y1="188" x2="42" y2="212" stroke="#23201e" stroke-width="4"/>
          <ellipse cx="14" cy="214" rx="9" ry="4" fill="#6c584c" stroke="#23201e" stroke-width="1.5"/><ellipse cx="46" cy="214" rx="9" ry="4" fill="#6c584c" stroke="#23201e" stroke-width="1.5"/>
          <path d="M 10 50 L 50 50 L 60 190 L 0 190 Z" fill="#9b5de5" stroke="#23201e" stroke-width="2.5"/>
          <rect x="15" y="75" width="30" height="85" fill="#fff" stroke="#23201e" stroke-width="1.8"/>
          <path d="M 48 62 L 62 108" stroke="#23201e" stroke-width="4" stroke-linecap="round"/>
          <rect x="54" y="106" width="20" height="24" rx="3" fill="#e9c46a" stroke="#23201e" stroke-width="2"/>
          <g class="senala">
            <path d="M 12 65 L -35 80 L -75 70" stroke="#23201e" stroke-width="4.5" fill="none" stroke-linecap="round"/>
            <circle cx="-76" cy="70" r="5" fill="#fcd5ce" stroke="#23201e" stroke-width="1.5"/>
          </g>
          <circle cx="30" cy="28" r="22" fill="#fcd5ce" stroke="#23201e" stroke-width="2.2"/>
          <path d="M 8 24 Q 30 4 52 24" fill="#6f4e37"/>
          <ellipse cx="30" cy="10" rx="36" ry="10" fill="#e9d8a6" stroke="#23201e" stroke-width="2"/>
          <path d="M 14 9 Q 30 -14 46 9" fill="#ddb892" stroke="#23201e" stroke-width="2"/>
          <ellipse cx="21" cy="28" rx="3" ry="4" fill="#23201e"/><ellipse cx="39" cy="28" rx="3" ry="4" fill="#23201e"/>
          <circle cx="15" cy="36" r="4" fill="#f4a3a3" opacity="0.7"/><circle cx="45" cy="36" r="4" fill="#f4a3a3" opacity="0.7"/>
          <path d="M 21 37 Q 30 46 39 37" stroke="#c0392b" stroke-width="2.5" fill="none" stroke-linecap="round"/>
        </g>
        <!-- Globo de diálogo -->
        <g class="burbuja-pop desde-izq">
        <path d="M 352 38 L 764 38 Q 784 38 784 58 L 784 176 Q 784 196 764 196 L 398 196 L 300 182 L 366 196 L 352 196 Q 332 196 332 176 L 332 58 Q 332 38 352 38 Z" fill="#fff3b0" stroke="#23201e" stroke-width="3"/>
        <text x="558" y="86" text-anchor="middle" font-family="'Patrick Hand', cursive" font-size="24" fill="#23201e">«¡Hola! Sí, vi pasar corriendo a un</text>
        <text x="558" y="118" text-anchor="middle" font-family="'Patrick Hand', cursive" font-size="24" fill="#23201e">perrito con collar rojo hacia el sur.</text>
        <text x="558" y="162" text-anchor="middle" font-family="Caveat, cursive" font-size="28" fill="#c0392b" font-weight="bold">¡Corrió directo a la zona de juegos!»</text>
        </g>
      </svg>`,

    // NODO 7: el sendero arbolado; silba su nombre y al fondo asoma algo rojo
    seguir: `
      <svg class="scene-svg" viewBox="0 0 800 450" role="img" aria-label="Sendero arbolado entre matorrales; el protagonista, de espaldas, silba y al fondo asoma algo rojo entre el pasto alto">
        <defs>
          <linearGradient id="s7Cielo" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#faedcd"/><stop offset="100%" stop-color="#ccd5ae"/></linearGradient>
          <linearGradient id="s7Tierra" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#d4a373"/><stop offset="100%" stop-color="#bc6c25"/></linearGradient>
        </defs>
        <rect width="800" height="200" fill="url(#s7Cielo)"/>
        <rect y="200" width="800" height="250" fill="#283618"/>
        <polygon class="rayo" points="120,0 200,0 350,300 250,300" fill="rgba(255,255,255,0.18)"/>
        <polygon class="rayo r2" points="680,0 600,0 450,300 520,300" fill="rgba(255,255,255,0.18)"/>
        <polygon points="400,200 420,200 680,450 140,450" fill="url(#s7Tierra)" stroke="#23201e" stroke-width="3"/>
        <!-- Algo rojo asoma entre el pasto alto, al final del sendero -->
        <circle cx="424" cy="210" r="11" fill="#e63946" stroke="#23201e" stroke-width="2.5"/><path d="M 416 205 Q 424 210 432 205" stroke="#fff" stroke-width="2" fill="none"/>
        ${pastoAlto(396, 452, 224, 10, 20, 3, 3, ['#606c38', '#7a8b46', '#90a955'])}
        <!-- Matorrales -->
        <g class="arbusto-mueve"><circle cx="200" cy="330" r="34" fill="#3a5a40" stroke="#23201e" stroke-width="2.5"/><circle cx="238" cy="338" r="28" fill="#4f772d" stroke="#23201e" stroke-width="2.5"/></g>
        <g class="arbusto-mueve"><circle cx="590" cy="332" r="30" fill="#4f772d" stroke="#23201e" stroke-width="2.5"/><circle cx="628" cy="324" r="36" fill="#3a5a40" stroke="#23201e" stroke-width="2.5"/></g>
        <g class="arbusto-mueve"><circle cx="96" cy="420" r="44" fill="#3a5a40" stroke="#23201e" stroke-width="2.5"/><circle cx="150" cy="430" r="34" fill="#4f772d" stroke="#23201e" stroke-width="2.5"/></g>
        <g class="arbusto-mueve"><circle cx="660" cy="428" r="36" fill="#4f772d" stroke="#23201e" stroke-width="2.5"/><circle cx="712" cy="418" r="44" fill="#3a5a40" stroke="#23201e" stroke-width="2.5"/></g>
        <!-- Árboles -->
        <path d="M 40 450 Q 90 280 60 160" stroke="#582f0e" stroke-width="12" fill="none"/>
        <circle cx="60" cy="120" r="85" fill="#2d6a4f" stroke="#23201e" stroke-width="3"/>
        <path d="M 760 450 Q 710 280 740 160" stroke="#582f0e" stroke-width="12" fill="none"/>
        <circle cx="740" cy="120" r="85" fill="#2d6a4f" stroke="#23201e" stroke-width="3"/>
        ${hojasCaen([[96, 170, 7, 0, '#d97706'], [690, 176, 8, 2.6, '#bc6c25'], [626, 130, 6.5, 4.2, '#e9c46a'], [150, 140, 7.5, 5.4, '#e9c46a']])}
        <!-- Protagonista de espaldas, silbando -->
        <g transform="translate(410, 300)">
          <ellipse cx="0" cy="112" rx="30" ry="7" fill="rgba(0,0,0,0.25)"/>
          <path d="M -16 62 L 16 62 L 18 108 L 4 108 L 0 80 L -4 108 L -18 108 Z" fill="#2b4c7e" stroke="#23201e" stroke-width="2.5"/>
          <ellipse cx="-11" cy="110" rx="9" ry="4" fill="#c0392b" stroke="#23201e" stroke-width="1.5"/><ellipse cx="11" cy="110" rx="9" ry="4" fill="#c0392b" stroke="#23201e" stroke-width="1.5"/>
          <path d="M -22 22 Q 0 17 22 22 L 18 64 L -18 64 Z" fill="#2d6a4f" stroke="#23201e" stroke-width="2.5"/>
          <path d="M -21 26 L -32 48 L -26 62" stroke="#23201e" stroke-width="3" fill="none" stroke-linecap="round"/>
          <path d="M 21 26 L 30 14 L 20 2" stroke="#23201e" stroke-width="3" fill="none" stroke-linecap="round"/>
          <circle cx="-17" cy="2" r="4" fill="#fcd5ce" stroke="#23201e" stroke-width="1.5"/><circle cx="17" cy="2" r="4" fill="#fcd5ce" stroke="#23201e" stroke-width="1.5"/>
          <circle cx="0" cy="0" r="17" fill="#6f4e37" stroke="#23201e" stroke-width="2.5"/>
          <text class="notas" x="22" y="-14" font-size="24" fill="#23201e">♪</text>
          <text class="notas n2" x="30" y="-6" font-size="22" fill="#23201e">♫</text>
        </g>
        <text class="cartel" x="400" y="55" text-anchor="middle" font-family="Caveat, cursive" font-size="38" fill="#23201e">Silbando su nombre por el sendero…</text>
      </svg>`,

    // NODO 9: corre entre ramas y bancos siguiendo los ladridos (el fondo pasa)
    correr: `
      <svg class="scene-svg" viewBox="0 0 800 450" role="img" aria-label="El protagonista corre por la plaza: pasan bancos, ramas y árboles mientras se oyen ladridos lejanos">
        <defs>
          <linearGradient id="c9Cielo" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#faedcd"/><stop offset="100%" stop-color="#fdf0d5"/></linearGradient>
          <linearGradient id="c9Camino" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#c9ada7"/><stop offset="100%" stop-color="#9a8c98"/></linearGradient>
        </defs>
        <rect width="800" height="260" fill="url(#c9Cielo)"/>
        ${nubes([[90, 150, 0.6, 9], [520, 140, 0.5, 11]])}
        <rect y="260" width="800" height="190" fill="#588157"/>
        <!-- Árboles lejanos que pasan despacio -->
        <g class="fondo-pasa">
          <circle cx="120" cy="222" r="55" fill="#2d6a4f" opacity="0.55"/><circle cx="420" cy="234" r="40" fill="#40916c" opacity="0.5"/><circle cx="680" cy="212" r="65" fill="#2d6a4f" opacity="0.55"/>
          <circle cx="920" cy="222" r="55" fill="#2d6a4f" opacity="0.55"/><circle cx="1220" cy="234" r="40" fill="#40916c" opacity="0.5"/><circle cx="1480" cy="212" r="65" fill="#2d6a4f" opacity="0.55"/>
        </g>
        <line x1="0" y1="260" x2="800" y2="260" stroke="#23201e" stroke-width="3"/>
        <polygon points="0,310 800,300 800,450 0,450" fill="url(#c9Camino)" stroke="#23201e" stroke-width="2.5"/>
        <!-- Ladridos lejanos que retumban -->
        <text x="726" y="284" text-anchor="middle" font-family="Caveat, cursive" font-size="28" font-weight="bold" fill="#c0392b">¡Guau!</text>
        <path class="eco" d="M 770 252 Q 784 270 770 290" stroke="#c0392b" stroke-width="2.5" fill="none"/>
        <path class="eco e2" d="M 782 242 Q 800 270 782 300" stroke="#c0392b" stroke-width="2.5" fill="none"/>
        <!-- Líneas de velocidad que corren hacia atrás -->
        <g stroke="#e63946" stroke-linecap="round">
          <line class="vel v1" x1="40" y1="120" x2="420" y2="120" stroke-width="5" stroke-dasharray="60 30"/>
          <line class="vel v2" x1="140" y1="182" x2="560" y2="182" stroke-width="6" stroke-dasharray="100 40"/>
          <line class="vel v3" x1="80" y1="242" x2="300" y2="242" stroke-width="4.5" stroke-dasharray="50 25"/>
        </g>
        <!-- Primer plano que pasa rápido: bancos y ramas que esquiva -->
        <g class="frente-pasa">
          <g transform="translate(60, 356)">
            <rect x="0" y="-26" width="124" height="9" rx="2" fill="#99582a" stroke="#23201e" stroke-width="2"/>
            <rect x="0" y="0" width="124" height="12" rx="3" fill="#99582a" stroke="#23201e" stroke-width="2"/>
            <line x1="12" y1="-17" x2="12" y2="0" stroke="#23201e" stroke-width="2.5"/><line x1="112" y1="-17" x2="112" y2="0" stroke="#23201e" stroke-width="2.5"/>
            <line x1="14" y1="12" x2="10" y2="40" stroke="#23201e" stroke-width="3"/><line x1="110" y1="12" x2="114" y2="40" stroke="#23201e" stroke-width="3"/>
          </g>
          <g transform="translate(860, 356)">
            <rect x="0" y="-26" width="124" height="9" rx="2" fill="#99582a" stroke="#23201e" stroke-width="2"/>
            <rect x="0" y="0" width="124" height="12" rx="3" fill="#99582a" stroke="#23201e" stroke-width="2"/>
            <line x1="12" y1="-17" x2="12" y2="0" stroke="#23201e" stroke-width="2.5"/><line x1="112" y1="-17" x2="112" y2="0" stroke="#23201e" stroke-width="2.5"/>
            <line x1="14" y1="12" x2="10" y2="40" stroke="#23201e" stroke-width="3"/><line x1="110" y1="12" x2="114" y2="40" stroke="#23201e" stroke-width="3"/>
          </g>
          <g>
            <path d="M 470 -6 Q 520 50 610 92" stroke="#582f0e" stroke-width="10" fill="none" stroke-linecap="round"/>
            <ellipse cx="540" cy="58" rx="16" ry="8" fill="#40916c" stroke="#23201e" stroke-width="1.5"/><ellipse cx="586" cy="84" rx="15" ry="7" fill="#2d6a4f" stroke="#23201e" stroke-width="1.5"/><ellipse cx="506" cy="30" rx="14" ry="7" fill="#40916c" stroke="#23201e" stroke-width="1.5"/>
          </g>
          <g>
            <path d="M 1270 -6 Q 1320 50 1410 92" stroke="#582f0e" stroke-width="10" fill="none" stroke-linecap="round"/>
            <ellipse cx="1340" cy="58" rx="16" ry="8" fill="#40916c" stroke="#23201e" stroke-width="1.5"/><ellipse cx="1386" cy="84" rx="15" ry="7" fill="#2d6a4f" stroke="#23201e" stroke-width="1.5"/><ellipse cx="1306" cy="30" rx="14" ry="7" fill="#40916c" stroke="#23201e" stroke-width="1.5"/>
          </g>
        </g>
        <!-- Polvo que levantan los pasos -->
        <g fill="#e9dcc9" stroke="#9a8c98" stroke-width="1.2">
          <circle class="puff" cx="322" cy="400" r="8"/><circle class="puff f2" cx="306" cy="404" r="6"/><circle class="puff f3" cx="314" cy="394" r="5"/>
        </g>
        <!-- Protagonista corriendo (las piernas alternan) -->
        <g class="runner-body">
          <ellipse cx="25" cy="182" rx="42" ry="9" fill="rgba(0,0,0,0.3)"/>
          <g class="zancada-a">
            <path d="M 30 52 L 8 80 L -14 72" stroke="#23201e" stroke-width="4" fill="none" stroke-linecap="round"/>
            <path d="M 35 115 L 65 150 L 88 180" stroke="#2b4c7e" stroke-width="6" fill="none" stroke-linecap="round"/>
            <ellipse cx="94" cy="182" rx="11" ry="5" fill="#c0392b" stroke="#23201e" stroke-width="1.5"/>
            <path d="M 15 115 L -10 142 L -25 180" stroke="#2b4c7e" stroke-width="6" fill="none" stroke-linecap="round"/>
            <ellipse cx="-28" cy="182" rx="11" ry="5" fill="#c0392b" stroke="#23201e" stroke-width="1.5"/>
          </g>
          <g class="zancada-b">
            <path d="M 30 52 L 14 72 L -4 58" stroke="#23201e" stroke-width="4" fill="none" stroke-linecap="round"/>
            <path d="M 30 115 L 42 150 L 36 181" stroke="#2b4c7e" stroke-width="6" fill="none" stroke-linecap="round"/>
            <ellipse cx="42" cy="183" rx="11" ry="5" fill="#c0392b" stroke="#23201e" stroke-width="1.5"/>
            <path d="M 20 115 L -2 140 L -28 132" stroke="#2b4c7e" stroke-width="6" fill="none" stroke-linecap="round"/>
            <ellipse cx="-32" cy="131" rx="10" ry="5" fill="#c0392b" stroke="#23201e" stroke-width="1.5" transform="rotate(-20 -32 131)"/>
          </g>
          <path d="M 20 55 L 60 45 L 45 115 L 10 120 Z" fill="#2d6a4f" stroke="#23201e" stroke-width="3"/>
          <g class="zancada-a"><path d="M 40 50 L 75 75 L 100 55" stroke="#23201e" stroke-width="4" fill="none" stroke-linecap="round"/></g>
          <g class="zancada-b"><path d="M 40 50 L 66 82 L 90 76" stroke="#23201e" stroke-width="4" fill="none" stroke-linecap="round"/></g>
          <circle cx="45" cy="30" r="22" fill="#fcd5ce" stroke="#23201e" stroke-width="2.5"/>
          <path d="M 25 30 C 20 5, 65 5, 65 30 Z" fill="#6f4e37" stroke="#23201e" stroke-width="2"/>
          <ellipse cx="56" cy="31" rx="2.6" ry="3.4" fill="#23201e"/>
          <path d="M 54 40 Q 59 43 63 39" stroke="#23201e" stroke-width="2" fill="none"/>
        </g>
        <rect x="100" y="22" width="600" height="60" rx="8" fill="#fbf6ec" stroke="#23201e" stroke-width="2.5" transform="rotate(-1 400 52)"/>
        <text class="cartel" x="400" y="65" text-anchor="middle" font-family="Caveat, cursive" font-size="46" font-weight="bold" fill="#c0392b">¡Corriendo a toda velocidad!</text>
      </svg>`,

    // NODO 10: silencio; un gemido alegre detrás de un gran árbol (atardecer temprano)
    esperar: `
      <svg class="scene-svg" viewBox="0 0 800 450" role="img" aria-label="Al caer la tarde, el protagonista escucha con la mano en la oreja un gemido alegre que sale de detrás de un gran árbol">
        <defs>
          <linearGradient id="e10Cielo" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f6bd60"/><stop offset="100%" stop-color="#fde4cf"/></linearGradient>
          <linearGradient id="e10Suelo" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#7f9c5c"/><stop offset="100%" stop-color="#4f6d3a"/></linearGradient>
        </defs>
        <rect width="800" height="240" fill="url(#e10Cielo)"/>
        <circle class="brillo" cx="190" cy="178" r="70" fill="#fff1c1" opacity="0.35"/>
        <circle cx="190" cy="178" r="48" fill="#fff1c1" opacity="0.8"/>
        <rect y="240" width="800" height="210" fill="url(#e10Suelo)"/><line x1="0" y1="240" x2="800" y2="240" stroke="#23201e" stroke-width="3"/>
        <!-- Árbol chico -->
        <rect x="104" y="200" width="14" height="60" fill="#7f4f24" stroke="#23201e" stroke-width="2"/>
        <circle cx="110" cy="176" r="56" fill="#386641" stroke="#23201e" stroke-width="2.5"/>
        <!-- Ondas del gemido (salen de detrás del árbol grande) -->
        <g fill="none" stroke-width="3">
          <circle class="onda" cx="668" cy="262" r="70" stroke="#e76f51" stroke-dasharray="7 7"/>
          <circle class="onda o2" cx="668" cy="262" r="108" stroke="#c0392b" stroke-dasharray="8 8"/>
          <circle class="onda o3" cx="668" cy="262" r="146" stroke="#c0392b" stroke-dasharray="9 9"/>
        </g>
        <!-- Árbol grande -->
        <path d="M 644 350 L 650 150 L 690 150 L 698 350 Z" fill="#7f4f24" stroke="#23201e" stroke-width="3"/>
        <path d="M 644 350 Q 630 356 620 360 M 698 350 Q 712 356 722 360" stroke="#23201e" stroke-width="3" fill="none"/>
        <circle cx="600" cy="150" r="62" fill="#40916c" stroke="#23201e" stroke-width="3"/>
        <circle cx="672" cy="104" r="100" fill="#2d6a4f" stroke="#23201e" stroke-width="3"/>
        ${hojasCaen([[600, 176, 6.5, 0, '#40916c'], [700, 196, 7.5, 2.2, '#e9c46a'], [560, 160, 7, 4, '#d97706']])}
        <text x="548" y="300" text-anchor="middle" font-family="Caveat, cursive" font-size="32" font-weight="bold" fill="#c0392b">¡Uii, uii!</text>
        <!-- Protagonista escuchando, con la mano en la oreja -->
        <g transform="translate(260, 165)">
          <ellipse cx="40" cy="186" rx="32" ry="8" fill="rgba(0,0,0,0.3)"/>
          <path d="M 24 110 L 56 110 L 58 180 L 44 180 L 40 140 L 36 180 L 22 180 Z" fill="#2b4c7e" stroke="#23201e" stroke-width="2.5"/>
          <ellipse cx="28" cy="182" rx="11" ry="5" fill="#c0392b" stroke="#23201e" stroke-width="1.5"/><ellipse cx="52" cy="182" rx="11" ry="5" fill="#c0392b" stroke="#23201e" stroke-width="1.5"/>
          <path d="M 18 50 Q 40 45 62 50 L 58 112 L 22 112 Z" fill="#2d6a4f" stroke="#23201e" stroke-width="2.5"/>
          <path d="M 20 56 L 10 84 L 18 104" stroke="#23201e" stroke-width="3.5" fill="none" stroke-linecap="round"/>
          <path d="M 60 56 L 76 42 L 62 26" stroke="#23201e" stroke-width="3.5" fill="none" stroke-linecap="round"/>
          <circle cx="40" cy="25" r="20" fill="#fcd5ce" stroke="#23201e" stroke-width="2.5"/>
          <path d="M 21 25 C 17 2, 63 2, 59 25 Z" fill="#6f4e37" stroke="#23201e" stroke-width="2"/>
          <circle cx="62" cy="26" r="5" fill="#fcd5ce" stroke="#23201e" stroke-width="1.5"/>
          <ellipse cx="44" cy="25" rx="2.6" ry="3.4" fill="#23201e"/><ellipse cx="54" cy="25" rx="2.6" ry="3.4" fill="#23201e"/>
          <path d="M 45 36 L 53 36" stroke="#23201e" stroke-width="2" stroke-linecap="round"/>
        </g>
        <text class="cartel" x="400" y="55" text-anchor="middle" font-family="Caveat, cursive" font-size="36" fill="#23201e">Silencio… aguzando el oído entre los árboles</text>
      </svg>`,

    // NODO 12: regreso a casa; caminan juntos hacia la casa, la correa va al collar de Toby
    final_seguir: `
      <svg class="scene-svg" viewBox="0 0 800 450" role="img" aria-label="Al ponerse el sol, el protagonista y Toby, con la correa puesta, caminan juntos hacia su casa, que se ve a lo lejos">
        <defs>
          <linearGradient id="f12Cielo" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f77f00"/><stop offset="100%" stop-color="#eae2b7"/></linearGradient>
          <linearGradient id="f12Suelo" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#84a98c"/><stop offset="100%" stop-color="#354f52"/></linearGradient>
        </defs>
        <rect width="800" height="250" fill="url(#f12Cielo)"/>
        <g class="sol-baja"><circle cx="400" cy="196" r="80" fill="#f4a261" opacity="0.45"/><circle cx="400" cy="196" r="52" fill="#ffd8a8" opacity="0.5"/></g>
        ${pajaros(120, 18, 1)}
        <!-- La casa, a lo lejos (el mismo techo rojo de la calle) -->
        <g transform="translate(646, 196)">
          <circle class="humo" cx="52" cy="-2" r="5" fill="#f1e3d3" opacity="0.8"/><circle class="humo h2" cx="52" cy="-2" r="6" fill="#f1e3d3" opacity="0.8"/><circle class="humo h3" cx="52" cy="-2" r="4.5" fill="#f1e3d3" opacity="0.8"/>
          <rect x="46" y="2" width="10" height="16" fill="#9b2226" stroke="#23201e" stroke-width="1.5"/>
          <polygon points="0,26 34,0 68,26" fill="#d90429" stroke="#23201e" stroke-width="2"/>
          <rect x="6" y="26" width="56" height="30" fill="#fefae0" stroke="#23201e" stroke-width="2"/>
          <rect x="28" y="38" width="11" height="18" fill="#6c584c" stroke="#23201e" stroke-width="1.2"/>
          <rect class="ventana-luz" x="12" y="33" width="11" height="10" fill="#ffd166" stroke="#23201e" stroke-width="1.2"/>
          <rect class="ventana-luz" x="45" y="33" width="11" height="10" fill="#ffd166" stroke="#23201e" stroke-width="1.2"/>
        </g>
        <rect y="250" width="800" height="200" fill="url(#f12Suelo)"/>
        <polygon points="230,452 470,452 692,252 668,252" fill="#c9ada7" opacity="0.55"/>
        <line x1="0" y1="250" x2="800" y2="250" stroke="#23201e" stroke-width="3.5"/>
        <!-- Dueño caminando -->
        <g transform="translate(260, 205)">
          <ellipse cx="40" cy="180" rx="35" ry="8" fill="rgba(0,0,0,0.25)"/>
          <g class="camina-bob">
            <g class="paso-a"><line x1="32" y1="115" x2="24" y2="175" stroke="#2b4c7e" stroke-width="5" stroke-linecap="round"/><line x1="48" y1="115" x2="56" y2="175" stroke="#2b4c7e" stroke-width="5" stroke-linecap="round"/></g>
            <g class="paso-b"><line x1="32" y1="115" x2="38" y2="175" stroke="#2b4c7e" stroke-width="5" stroke-linecap="round"/><line x1="48" y1="115" x2="44" y2="175" stroke="#2b4c7e" stroke-width="5" stroke-linecap="round"/></g>
            <path d="M 22 48 L 58 48 L 52 115 L 26 115 Z" fill="#2d6a4f" stroke="#23201e" stroke-width="2.5"/>
            <path d="M 26 58 L 18 90 L 24 108" stroke="#23201e" stroke-width="3.5" fill="none" stroke-linecap="round"/>
            <path d="M 52 65 L 85 85" stroke="#23201e" stroke-width="3.5" fill="none" stroke-linecap="round"/>
            <circle cx="40" cy="25" r="20" fill="#fcd5ce" stroke="#23201e" stroke-width="2.5"/>
            <path d="M 22 25 C 18 2, 60 2, 58 25 Z" fill="#6f4e37" stroke="#23201e" stroke-width="2"/>
            <ellipse cx="50" cy="26" rx="2.4" ry="3.2" fill="#23201e"/>
            <path d="M 44 33 Q 49 37 54 33" stroke="#c0392b" stroke-width="2" fill="none"/>
          </g>
        </g>
        <!-- Toby caminando al lado -->
        <g transform="translate(420, 260)">
          <ellipse cx="60" cy="125" rx="48" ry="10" fill="rgba(0,0,0,0.25)"/>
          <g class="camina-bob b2">
            <g class="toby-tail-wag-clean">
              <path d="M 15 45 C -15 30, -25 -5, -5 -25 C 5 -5, 12 25, 20 40 Z" fill="#bc6c25" stroke="#23201e" stroke-width="3"/>
            </g>
            <g class="paso-a" stroke="#23201e" stroke-width="4.5" stroke-linecap="round">
              <line x1="35" y1="75" x2="28" y2="122"/><line x1="55" y1="75" x2="60" y2="122"/><line x1="85" y1="75" x2="80" y2="122"/><line x1="100" y1="75" x2="107" y2="122"/>
            </g>
            <g class="paso-b" stroke="#23201e" stroke-width="4.5" stroke-linecap="round">
              <line x1="35" y1="75" x2="42" y2="122"/><line x1="55" y1="75" x2="48" y2="122"/><line x1="85" y1="75" x2="94" y2="122"/><line x1="100" y1="75" x2="93" y2="122"/>
            </g>
            <ellipse cx="60" cy="50" rx="52" ry="30" fill="#dda15e" stroke="#23201e" stroke-width="3.5"/>
            <rect x="85" y="15" width="12" height="26" rx="3" fill="#c0392b" stroke="#23201e" stroke-width="2.2"/>
            <circle cx="91" cy="40" r="4.5" fill="#f4c430" stroke="#23201e" stroke-width="1.8"/>
            <circle cx="112" cy="5" r="26" fill="#dda15e" stroke="#23201e" stroke-width="3.5"/>
            <ellipse cx="95" cy="0" rx="10" ry="22" fill="#bc6c25" stroke="#23201e" stroke-width="3"/>
            <ellipse cx="132" cy="15" rx="16" ry="12" fill="#fcd5ce" stroke="#23201e" stroke-width="2.5"/>
            <circle cx="140" cy="10" r="5" fill="#23201e"/>
            <path d="M 128 23 C 128 40, 142 40, 142 23 Z" fill="#e63946" stroke="#23201e" stroke-width="2"/>
            <path d="M 112 -3 Q 118 -11 124 -3" stroke="#23201e" stroke-width="3.5" fill="none"/>
          </g>
        </g>
        <!-- Correa: de la mano del dueño al collar de Toby -->
        <path d="M 345 290 Q 428 330 508 290" stroke="#c0392b" stroke-width="3.5" stroke-dasharray="6 3" fill="none" stroke-linecap="round"/>
        <circle cx="508" cy="290" r="3.5" fill="#f4c430" stroke="#23201e" stroke-width="1.5"/>
        <g class="hearts-floating" transform="translate(420, 180)"><text font-family="Caveat, cursive" font-size="44" fill="#c0392b">❤</text></g>
        <text class="cartel" x="400" y="65" text-anchor="middle" font-family="Caveat, cursive" font-size="42" fill="#23201e">¡Juntos otra vez de regreso a casa!</text>
      </svg>`
  };

  Object.keys(videoScenes).forEach((k) => { videoScenes[k] = conVineta(videoScenes[k], 'vin-' + k); });
  Object.keys(illustrationScenes).forEach((k) => { illustrationScenes[k] = conVineta(illustrationScenes[k], 'vin-' + k); });

  // Sonidos de las viñetas que el texto menciona
  const SONIDO_NODO = {
    3: () => { SFX.escoba(0.3); SFX.escoba(1.2); SFX.escoba(2.1); },
    7: () => { SFX.silbido(0.4); SFX.silbido(1.8); },
    9: () => { SFX.ladridoLejano(0.5); SFX.ladridoLejano(1.7); },
    10: () => { SFX.gemido(1.6); },
    12: () => { SFX.ladridoFeliz(0.4, 0.16); SFX.melodia(0.9); }
  };

  /* ---------------------------------------------------------
     3. NODOS (12 nodos y 3 piezas audiovisuales)
     --------------------------------------------------------- */
  const nodes = {
    1: {
      title: 'Nodo 1: La desaparición',
      depth: 'Nivel 1 de interacción',
      desc: 'Entras a tu casa y notas un silencio extraño. La camita de Toby está vacía y la puerta trasera que da al patio está abierta de par en par. ¡Toby no está por ningún lado!',
      isVideo: true,
      videoKey: 'video1',
      videoTitle: '🎬 Pieza audiovisual 1: llegada a casa y puerta abierta',
      hotspot: { top: '40%', left: '81%', text: 'La puerta trasera que conecta con el patio quedó sin traba y abierta.' },
      choices: [
        { text: 'Buscar en el patio', target: 2 },
        { text: 'Salir a la calle', target: 3 }
      ]
    },
    2: {
      title: 'Nodo 2: El patio',
      depth: 'Nivel 2 de interacción',
      desc: 'Sales al patio y revisas la cucha y los canteros. En la tierra húmeda distingues claramente unas huellas de patas que van directo hacia el portón exterior.',
      artKey: 'patio',
      hotspot: { top: '73%', left: '54%', text: 'Huellas de patas que salen del cantero y cruzan el portón hacia la vereda.' },
      choices: [
        { text: 'Seguir las huellas', target: 4 }
      ]
    },
    3: {
      title: 'Nodo 3: La calle',
      depth: 'Nivel 2 de interacción',
      desc: 'Sales a la vereda y miras a ambos lados. La cuadra está en calma y a lo lejos se divisan los árboles de la plaza del barrio.',
      artKey: 'calle',
      hotspot: { top: '45%', left: '90%', text: 'Una vecina barre la vereda a lo lejos, del lado de la plaza.' },
      choices: [
        { text: 'Caminar hacia la plaza', target: 5 }
      ]
    },
    4: {
      title: 'Nodo 4: Seguir las huellas',
      depth: 'Nivel 3 de interacción',
      desc: 'Bajas la mirada y sigues las marcas impresas en el barro. Las huellas cruzan el asfalto de la calle y entran de lleno a la plaza.',
      artKey: 'huellas',
      choices: [
        { text: 'Entrar a la plaza', target: 5 }
      ]
    },
    5: {
      title: 'Nodo 5: La plaza',
      depth: 'Nivel 3 de interacción',
      desc: 'Llegas a la plaza del barrio. Los senderos se bifurcan entre árboles y bancos, donde algunos vecinos conversan.',
      artKey: 'plaza',
      choices: [
        { text: 'Preguntar a una persona', target: 6 },
        { text: 'Seguir buscando solo', target: 7 }
      ]
    },
    6: {
      title: 'Nodo 6: Preguntar',
      depth: 'Nivel 4 de interacción',
      desc: 'Te acercas a una señora y le describes a Toby. Ella sonríe y señala hacia el sector sur, donde está la zona de juegos.',
      artKey: 'preguntar',
      hotspot: { top: '68%', left: '43%', text: 'Testimonio: «Un perrito con collar rojo pasó corriendo hacia los juegos infantiles».' },
      choices: [
        { text: 'Ir a ver esa pista', target: 8 }
      ]
    },
    7: {
      title: 'Nodo 7: Seguir',
      depth: 'Nivel 4 de interacción',
      desc: 'Decides internarte por tu cuenta en el sendero arbolado, mirando los matorrales y silbando su nombre. Al final del camino, algo rojo asoma entre el pasto alto.',
      artKey: 'seguir',
      hotspot: { top: '38%', left: '60%', text: 'Algo rojo asoma entre el pasto alto, al final del sendero.' },
      choices: [
        { text: 'Explorar la pista', target: 8 }
      ]
    },
    8: {
      title: 'Nodo 8: Pista',
      depth: 'Nivel 4 de interacción',
      desc: '¡Entre el pasto alto encuentras la pelota de goma roja favorita de Toby, que todavía rebota! Detrás de un arbusto se escuchan ladridos.',
      isVideo: true,
      videoKey: 'video2',
      videoTitle: '🎬 Pieza audiovisual 2: la pelota y los ladridos',
      hotspot: { top: '70%', left: '84%', text: 'La pelota roja favorita de Toby, mordida y todavía húmeda.' },
      choices: [
        { text: 'Correr hacia los ladridos', target: 9 },
        { text: 'Esperar y escuchar atentamente', target: 10 }
      ]
    },
    9: {
      title: 'Nodo 9: Correr',
      depth: 'Nivel 5 de interacción',
      desc: 'Echas a correr a toda velocidad, esquivando ramas y bancos, guiado por los ecos de los ladridos que retumban en la plaza.',
      artKey: 'correr',
      choices: [
        { text: 'Llegar al claro', target: 11 }
      ]
    },
    10: {
      title: 'Nodo 10: Esperar',
      depth: 'Nivel 5 de interacción',
      desc: 'Te detienes en silencio, conteniendo la respiración. Tras unos segundos, distingues un gemido alegre detrás de un gran árbol.',
      artKey: 'esperar',
      choices: [
        { text: 'Acercarte despacio', target: 11 }
      ]
    },
    11: {
      title: 'Nodo 11: ¡Encuentro!',
      depth: 'Nivel 5 de interacción',
      desc: '¡Ahí está Toby! Sano, salvo y saltando de alegría a tus brazos con la cola batiendo como hélice.',
      isVideo: true,
      videoKey: 'video3',
      videoTitle: '🎬 Pieza audiovisual 3: el reencuentro',
      choices: [
        { text: 'Llevar a Toby de regreso a casa', target: 12 }
      ]
    },
    12: {
      title: 'Nodo 12: Regreso seguro a casa',
      depth: 'Desenlace final',
      desc: 'Le abrochas la correa con tranquilidad. El sol se oculta y ambos caminan juntos de vuelta a casa.',
      artKey: 'final_seguir',
      choices: [
        { text: '🔄 Reiniciar historia interactiva', target: 1, reiniciar: true }
      ]
    }
  };

  /* ---------------------------------------------------------
     4. NAVEGACIÓN Y PIEZAS AUDIOVISUALES
     --------------------------------------------------------- */
  const $ = (id) => document.getElementById(id);
  let activeNodeId = 1;
  const visitedNodesSet = new Set();
  const cluesSet = new Set();

  // Estado de la pieza audiovisual en curso
  const pieza = { key: null, t: 0, timer: null, playing: false, terminada: false };
  const PASO = 0.05; // 50 ms

  const fmt = (s) => '00:' + String(Math.min(99, Math.floor(s))).padStart(2, '0');

  function pintarTiempo() {
    const p = PIEZAS[pieza.key];
    $('timeProgress').style.width = Math.min(100, (pieza.t / p.dur) * 100) + '%';
    $('timerText').textContent = `${fmt(pieza.t)} / ${fmt(p.dur)}`;
  }

  function pausarAnimaciones(si) {
    const area = $('videoAnimArea');
    area.classList.toggle('pausado', si);
    const svg = area.querySelector('svg');
    if (svg && svg.pauseAnimations) { si ? svg.pauseAnimations() : svg.unpauseAnimations(); }
  }

  function detenerPieza() {
    clearInterval(pieza.timer);
    pieza.timer = null;
    pieza.playing = false;
    detenerLoop();
  }

  function iniciarPieza(key) {
    detenerPieza();
    pieza.key = key;
    pieza.t = 0;
    pieza.terminada = false;
    $('videoAnimArea').innerHTML = videoScenes[key];   // reinserta el dibujo: las animaciones arrancan de cero
    pausarAnimaciones(false);
    reproducir();
  }

  function reproducir() {
    const p = PIEZAS[pieza.key];
    pieza.playing = true;
    $('playBtn').textContent = '⏸ Pausa';
    pausarAnimaciones(false);
    iniciarLoop(p.loop);
    pintarTiempo();
    pieza.timer = setInterval(() => {
      const antes = pieza.t;
      pieza.t = Math.min(p.dur, pieza.t + PASO);
      p.eventos.forEach(([s, efecto]) => { if (s >= antes && s < pieza.t) SFX[efecto](); });
      pintarTiempo();
      if (pieza.t >= p.dur) terminar();
    }, PASO * 1000);
  }

  function pausar() {
    detenerPieza();
    $('playBtn').textContent = '▶ Seguir';
    pausarAnimaciones(true);
  }

  function terminar() {
    detenerPieza();
    pieza.terminada = true;
    pausarAnimaciones(true);
    $('playBtn').textContent = '↻ Repetir';
  }

  function togglePlay() {
    iniciarAudio();
    if (pieza.terminada) iniciarPieza(pieza.key);
    else if (pieza.playing) pausar();
    else reproducir();
  }

  function renderNode(id) {
    activeNodeId = id;
    visitedNodesSet.add(id);
    const data = nodes[id];

    nuevoBus();
    detenerPieza();

    $('nodeTitleTxt').textContent = data.title;
    $('nodeDepthTxt').textContent = data.depth;
    $('nodeDescTxt').textContent = data.desc;
    $('optionsTitle').hidden = false;

    const artStage = $('artStage');
    const videoArea = $('videoAnimArea');
    const videoBar = $('videoBar');

    if (data.isVideo) {
      artStage.hidden = true;
      artStage.innerHTML = '';
      videoArea.hidden = false;
      videoBar.hidden = false;
      $('videoTitleBadge').textContent = data.videoTitle;
      iniciarPieza(data.videoKey);
    } else {
      videoArea.hidden = true;
      videoArea.innerHTML = '';
      videoBar.hidden = true;
      artStage.hidden = false;
      artStage.innerHTML = illustrationScenes[data.artKey] || '';
      if (SONIDO_NODO[id]) SONIDO_NODO[id]();
    }

    const hotspot = $('hotspotMarker');
    if (data.hotspot) {
      hotspot.hidden = false;
      hotspot.style.top = data.hotspot.top;
      hotspot.style.left = data.hotspot.left;
      const vista = cluesSet.has(data.hotspot.text);
      hotspot.classList.toggle('vista', vista);
      hotspot.textContent = vista ? '✔' : '🔍';
      hotspot.setAttribute('aria-label', vista ? 'Pista ya anotada' : 'Revisar esta pista');
    } else {
      hotspot.hidden = true;
    }

    const choicesGrid = $('choicesGrid');
    choicesGrid.innerHTML = '';
    data.choices.forEach((c) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'choice-btn';
      btn.innerHTML = `<span>${c.text}</span> <span aria-hidden="true">➔</span>`;
      btn.addEventListener('click', () => {
        iniciarAudio();
        SFX.paso();
        if (c.reiniciar) reiniciar();
        renderNode(c.target);
        $('stage').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
      choicesGrid.appendChild(btn);
    });

    renderMap();
  }

  function reiniciar() {
    visitedNodesSet.clear();
    cluesSet.clear();
    $('clueBadge').textContent = '0';
    updateCluesModal();
  }

  /* ---------------------------------------------------------
     5. PISTAS, MAPA Y VENTANAS
     --------------------------------------------------------- */
  let toastTimer = null;
  function mostrarToast(html) {
    const t = $('toast');
    t.innerHTML = html;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 4200);
  }

  function triggerHotspot() {
    const data = nodes[activeNodeId];
    if (!data.hotspot) return;
    iniciarAudio();
    const yaEstaba = cluesSet.has(data.hotspot.text);
    if (!yaEstaba) {
      SFX.pista();
      cluesSet.add(data.hotspot.text);
      $('clueBadge').textContent = cluesSet.size;
      updateCluesModal();
    }
    const h = $('hotspotMarker');
    h.classList.add('vista');
    h.textContent = '✔';
    h.setAttribute('aria-label', 'Pista ya anotada');
    mostrarToast(`<b>${yaEstaba ? 'Ya anotaste esta pista' : '🔍 Pista anotada en tu libreta'}:</b> ${data.hotspot.text}`);
  }

  function updateCluesModal() {
    const list = $('cluesListUl');
    list.innerHTML = cluesSet.size === 0
      ? '<li>Aún no anotaste pistas. Buscá la lupa roja 🔍 en la escena.</li>'
      : Array.from(cluesSet).map((c) => `<li>✎ ${c}</li>`).join('');
  }

  function renderMap() {
    const container = $('mapPills');
    container.innerHTML = '';
    Object.keys(nodes).forEach((key) => {
      const nId = parseInt(key, 10);
      const pill = document.createElement('div');
      pill.className = 'node-pill';
      if (nId === activeNodeId) pill.classList.add('current');
      else if (visitedNodesSet.has(nId)) pill.classList.add('visited');
      pill.textContent = (nodes[nId].isVideo ? '🎬 ' : '') + nodes[nId].title;
      container.appendChild(pill);
    });
  }

  let focoPrevio = null;
  function openModal(id) {
    focoPrevio = document.activeElement;
    const m = $(id);
    m.hidden = false;
    const btn = m.querySelector('[data-cerrar]');
    if (btn) btn.focus();
  }
  function closeModal(id) {
    $(id).hidden = true;
    if (focoPrevio && focoPrevio.focus) focoPrevio.focus();
  }

  /* ---------------------------------------------------------
     6. INICIO
     --------------------------------------------------------- */
  document.addEventListener('DOMContentLoaded', () => {
    $('startBtn').addEventListener('click', () => {
      iniciarAudio();
      $('portada').hidden = true;
      $('stage').classList.remove('con-portada');
      renderNode(1);
      const choice = document.querySelector('.choice-btn');
      if (choice) choice.focus({ preventScroll: true });
    });
    $('audioBtn').addEventListener('click', () => { iniciarAudio(); setSound(!soundOn); });
    $('mapBtn').addEventListener('click', () => openModal('mapModal'));
    $('cluesBtn').addEventListener('click', () => openModal('cluesModal'));
    $('playBtn').addEventListener('click', togglePlay);
    $('hotspotMarker').addEventListener('click', triggerHotspot);

    document.querySelectorAll('[data-cerrar]').forEach((b) => b.addEventListener('click', () => closeModal(b.dataset.cerrar)));
    document.querySelectorAll('.modal-overlay').forEach((m) => m.addEventListener('click', (e) => { if (e.target === m) closeModal(m.id); }));
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      document.querySelectorAll('.modal-overlay').forEach((m) => { if (!m.hidden) closeModal(m.id); });
    });

    renderMap();
  });

  // Para pruebas desde la consola
  window.renderNode = renderNode;
})();
