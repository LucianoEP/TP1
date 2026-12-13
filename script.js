/* ==========================================================
   ¿Dónde está Toby? — sonido y piezas audiovisuales
   La historia (dibujos, textos y decisiones) está en index.html.
   Este archivo suma el sonido sintetizado con Web Audio,
   los controles de las 3 piezas audiovisuales y la libreta de pistas.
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

  // Sonidos de las viñetas que el texto menciona
  const SONIDO_NODO = {
    3: () => { SFX.escoba(0.3); SFX.escoba(1.2); SFX.escoba(2.1); },
    7: () => { SFX.silbido(0.4); SFX.silbido(1.8); },
    9: () => { SFX.ladridoLejano(0.5); SFX.ladridoLejano(1.7); },
    10: () => { SFX.gemido(1.6); },
    12: () => { SFX.ladridoFeliz(0.4, 0.16); SFX.melodia(0.9); }
  };

  /* ---------------------------------------------------------
     2. NAVEGACIÓN
     La historia está escrita en index.html: cada nodo es una
     <section id="nodoN"> y los enlaces #nodoN la muestran (CSS :target).
     Este script solo suma sonido, piezas audiovisuales y la libreta.
     --------------------------------------------------------- */
  const $ = (sel, raiz = document) => raiz.querySelector(sel);
  const visitados = new Set();
  const pistas = new Set();
  const PASO = 0.05; // 50 ms

  // Estado de la pieza audiovisual en curso
  const pieza = { seccion: null, key: null, t: 0, timer: null, playing: false, terminada: false };
  const fmt = (s) => '00:' + String(Math.min(99, Math.floor(s))).padStart(2, '0');

  function partes() {
    const s = pieza.seccion;
    return { svg: $('.video-area svg', s), barra: $('.timeline-progress', s), reloj: $('.timer', s), boton: $('.play-btn', s), area: $('.video-area', s) };
  }
  function pintarTiempo() {
    const p = PIEZAS[pieza.key], el = partes();
    el.barra.style.width = Math.min(100, (pieza.t / p.dur) * 100) + '%';
    el.reloj.textContent = `${fmt(pieza.t)} / ${fmt(p.dur)}`;
  }
  function pausarAnimaciones(si) {
    const el = partes();
    el.area.classList.toggle('pausado', si);
    if (el.svg && el.svg.pauseAnimations) { si ? el.svg.pauseAnimations() : el.svg.unpauseAnimations(); }
  }
  function detenerPieza() {
    clearInterval(pieza.timer);
    pieza.timer = null;
    pieza.playing = false;
    detenerLoop();
  }
  function iniciarPieza(seccion) {
    detenerPieza();
    pieza.seccion = seccion;
    pieza.key = seccion.dataset.video;
    pieza.t = 0;
    pieza.terminada = false;
    const viejo = partes().svg;              // se reemplaza por una copia: las animaciones arrancan de cero
    viejo.replaceWith(viejo.cloneNode(true));
    reproducir();
  }
  function reproducir() {
    const p = PIEZAS[pieza.key];
    pieza.playing = true;
    partes().boton.textContent = '⏸ Pausa';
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
    partes().boton.textContent = '▶ Seguir';
    pausarAnimaciones(true);
  }
  function terminar() {
    detenerPieza();
    pieza.terminada = true;
    pausarAnimaciones(true);
    partes().boton.textContent = '↻ Repetir';
  }

  // Se llama cada vez que cambia el nodo visible
  function entrar() {
    const id = decodeURIComponent(location.hash.slice(1));
    const destino = id ? document.getElementById(id) : null;
    const seccion = destino && destino.classList.contains('nodo') ? destino : null;
    nuevoBus();
    detenerPieza();
    pieza.seccion = null;
    if (!seccion) return;
    const n = parseInt(seccion.dataset.nodo, 10);
    visitados.add(n);
    window.scrollTo(0, 0);
    seccion.querySelectorAll('.pista[open]').forEach((d) => { d.open = false; });
    if (seccion.dataset.video) iniciarPieza(seccion);
    else if (SONIDO_NODO[n]) SONIDO_NODO[n]();
    document.querySelectorAll('.node-pill').forEach((li) => {
      const k = parseInt(li.dataset.nodo, 10);
      li.classList.toggle('current', k === n);
      li.classList.toggle('visited', k !== n && visitados.has(k));
    });
  }

  /* ---------------------------------------------------------
     3. PISTAS (la lupa es un <details> del HTML)
     --------------------------------------------------------- */
  function anotarPista(d) {
    const texto = $('p', d).textContent.replace(/^Pista:\s*/, '');
    d.classList.add('vista');
    if (pistas.has(texto)) return;
    pistas.add(texto);
    SFX.pista();
    $('#clueBadge').textContent = pistas.size;
    $('#cluesListUl').innerHTML = Array.from(pistas).map((c) => `<li>✎ ${c}</li>`).join('');
  }
  function reiniciar() {
    visitados.clear();
    pistas.clear();
    $('#clueBadge').textContent = '0';
    $('#cluesListUl').innerHTML = '<li>Aún no anotaste pistas. Buscá la lupa roja 🔍 en la escena.</li>';
    document.querySelectorAll('.pista.vista').forEach((d) => d.classList.remove('vista'));
  }

  /* ---------------------------------------------------------
     4. INICIO
     --------------------------------------------------------- */
  document.documentElement.classList.add('js');
  document.addEventListener('DOMContentLoaded', () => {
    // Cualquier toque habilita el sonido del navegador
    document.addEventListener('pointerdown', iniciarAudio, true);
    document.addEventListener('keydown', iniciarAudio, true);

    document.addEventListener('click', (e) => {
      const op = e.target.closest('.choice-btn');
      if (op) {
        iniciarAudio();
        SFX.paso();
        if (op.hasAttribute('data-reiniciar')) reiniciar();
      }
      const play = e.target.closest('.play-btn');
      if (play && pieza.seccion) {
        iniciarAudio();
        if (pieza.terminada) iniciarPieza(pieza.seccion);
        else if (pieza.playing) pausar();
        else reproducir();
      }
    });
    document.querySelectorAll('.pista').forEach((d) => d.addEventListener('toggle', () => { if (d.open) anotarPista(d); }));
    $('#audioBtn').addEventListener('click', () => { iniciarAudio(); setSound(!soundOn); });

    window.addEventListener('hashchange', entrar);
    entrar();
  });

  // Para pruebas desde la consola
  window.irANodo = (n) => { location.hash = '#nodo' + n; };
})();
