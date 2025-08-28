document.addEventListener('DOMContentLoaded', () => {
    // --- MÓDULO DE SONIDO ---
    const SFX = {
        synth: null,
        isReady: false,
        init() {
            document.body.addEventListener('click', () => {
                if (!this.isReady && typeof Tone !== 'undefined') {
                    this.synth = new Tone.FMSynth({
                        harmonicity: 3,
                        modulationIndex: 10,
                        envelope: { attack: 0.01, decay: 0.2, sustain: 0.1, release: 0.5 }
                    }).toDestination();
                    this.isReady = true;
                }
            }, { once: true });
        },
        click: () => SFX.isReady && SFX.synth.triggerAttackRelease("C4", "16n", Tone.now()),
        select: () => SFX.isReady && SFX.synth.triggerAttackRelease("A3", "32n", Tone.now() + 0.01),
        found: () => SFX.isReady && SFX.synth.triggerAttackRelease("C5", "8n", Tone.now()),
        win: () => {
            if (!SFX.isReady) return;
            const now = Tone.now();
            SFX.synth.triggerAttackRelease("C5", "16n", now);
            SFX.synth.triggerAttackRelease("E5", "16n", now + 0.1);
            SFX.synth.triggerAttackRelease("G5", "8n", now + 0.2);
        }
    };

    // --- APLICACIÓN PRINCIPAL DEL JUEGO ---
    const GameApp = {
        socket: io(),
        DOM: {},
        CATEGORIAS: {
            Paises: ["ECUADOR", "COLOMBIA", "ARGENTINA", "JAPON", "ITALIA", "CANADA", "EGIPTO", "SUECIA"],
            Animales: ["TIGRILLO", "CONDOR", "JAGUAR", "BALLENA", "TUCAN", "IGUANA", "DELFIN", "ARMADILLO"],
            "Cultura Pop": ["MATRIX", "AVATAR", "MARVEL", "PIXAR", "NINTENDO", "STARWARS", "POKEMON", "ZELDA"],
        },
        CONFIG_NIVEL: [
            { gridSize: 10, wordCount: 6, allowReverse: false }, { gridSize: 12, wordCount: 7, allowReverse: false },
            { gridSize: 14, wordCount: 8, allowReverse: true }, { gridSize: 15, wordCount: 9, allowReverse: true }
        ],
        estado: {},

        init() {
            this.cacheDOM();
            this.bindEvents();
            this.UI.cargarTema();
            this.resetEstado();
            SFX.init();
        },

        cacheDOM() {
            this.DOM = {
                views: { menu: document.getElementById('view-menu'), lobby: document.getElementById('view-lobby'), juego: document.getElementById('view-juego') },
                tablero: document.getElementById('tablero-juego'), listaPalabras: document.getElementById('lista-palabras'), categoria: document.getElementById('categoria-actual'), nivel: document.getElementById('nivel-jugador'), temporizador: document.getElementById('temporizador'),
                puntuaciones: { el: document.getElementById('tablero-puntuaciones'), lista: document.getElementById('lista-puntuaciones') },
                modal: { el: document.getElementById('modal-fin-partida'), titulo: document.getElementById('modal-titulo'), subtitulo: document.getElementById('modal-subtitulo'), puntuaciones: document.getElementById('modal-puntuaciones'), boton: document.getElementById('modal-nueva-partida-btn') },
                botonesModo: document.querySelectorAll('.modo-btn'),
                multiplayer: { crearSalaBtn: document.getElementById('crear-sala-btn'), unirseSalaBtn: document.getElementById('unirse-sala-btn'), codigoSalaInput: document.getElementById('codigo-sala-input'), codigoSalaDisplay: document.getElementById('codigo-sala-display'), listaJugadores: document.getElementById('lista-jugadores'), empezarPartidaBtn: document.getElementById('empezar-partida-btn') },
                theme: { toggleBtn: document.getElementById('theme-toggle-btn'), sunIcon: document.getElementById('theme-icon-sun'), moonIcon: document.getElementById('theme-icon-moon'), htmlEl: document.documentElement, colorBtns: document.querySelectorAll('.theme-color-btn') }
            };
        },

        bindEvents() {
            this.DOM.theme.toggleBtn.addEventListener('click', () => this.UI.toggleTheme());
            this.DOM.theme.colorBtns.forEach(btn => btn.addEventListener('click', (e) => this.UI.cambiarTemaColor(e)));
            this.DOM.modal.boton.addEventListener('click', () => this.UI.mostrarVista('menu'));
            this.DOM.botonesModo.forEach(btn => btn.addEventListener('click', (e) => this.iniciarJuegoSinglePlayer(e.target.dataset.modo)));
            this.DOM.multiplayer.crearSalaBtn.addEventListener('click', () => this.socket.emit('crearSala'));
            this.DOM.multiplayer.unirseSalaBtn.addEventListener('click', () => { const codigo = this.DOM.multiplayer.codigoSalaInput.value.trim().toUpperCase(); if (codigo) this.socket.emit('unirseSala', codigo); });
            this.DOM.multiplayer.empezarPartidaBtn.addEventListener('click', () => this.socket.emit('empezarPartida', this.estado.codigoSala));
            this.DOM.tablero.addEventListener('mousedown', (e) => this.Interaction.handleSelectionStart(e));
            this.DOM.tablero.addEventListener('mouseover', (e) => this.Interaction.handleSelectionMove(e));
            document.addEventListener('mouseup', () => this.Interaction.handleSelectionEnd());
            this.DOM.tablero.addEventListener('touchstart', (e) => this.Interaction.handleTouchStart(e), { passive: false });
            this.DOM.tablero.addEventListener('touchmove', (e) => this.Interaction.handleTouchMove(e), { passive: false });
            this.DOM.tablero.addEventListener('touchend', () => this.Interaction.handleSelectionEnd());
            this.socket.on('salaCreada', (datos) => { this.resetEstado(true); this.UI.mostrarVista('lobby', datos); });
            this.socket.on('actualizarSala', (datos) => this.UI.actualizarListaJugadores(datos.jugadores));
            this.socket.on('errorSala', (mensaje) => alert(mensaje));
            this.socket.on('partidaIniciada', (datos) => this.UI.renderizarJuego(datos));
            this.socket.on('actualizarPuntuaciones', (jugadores) => this.UI.actualizarPuntuaciones(jugadores));
            this.socket.on('oponenteEncontroPalabra', ({ palabra, jugadorId }) => { if (this.socket.id !== jugadorId) document.getElementById(`palabra-${palabra}`).classList.add('palabra-oponente'); });
            this.socket.on('partidaTerminada', (jugadores) => this.UI.mostrarModalFinPartida(jugadores));
        },

        resetEstado(esMultijugador = false) {
            this.estado = {
                nivel: 1, activo: false, grid: [], palabrasActuales: [], palabrasEncontradas: new Set(),
                isSelecting: false, selection: [], modo: 'zen', tiempoRestante: 0, timerId: null,
                codigoSala: null, esMultijugador
            };
        },

        GameLogic: {
            cargarProgreso() { const nivelGuardado = localStorage.getItem('sopaDeLetrasNivel'); GameApp.estado.nivel = nivelGuardado ? parseInt(nivelGuardado, 10) : 1; },
            guardarProgreso() { localStorage.setItem('sopaDeLetrasNivel', GameApp.estado.nivel); },
            subirDeNivel() { GameApp.estado.nivel++; this.guardarProgreso(); },
            getConfiguracionActual() { const nivel = GameApp.estado.nivel; if (nivel <= 3) return GameApp.CONFIG_NIVEL[0]; if (nivel <= 7) return GameApp.CONFIG_NIVEL[1]; if (nivel <= 12) return GameApp.CONFIG_NIVEL[2]; return GameApp.CONFIG_NIVEL[3]; },
            generarSopa(words, config) { const { gridSize, allowReverse } = config; let grid = Array(gridSize).fill(null).map(() => Array(gridSize).fill('')); let directions = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 1, y: -1 }]; if (allowReverse) directions.push({ x: -1, y: 0 }, { x: 0, y: -1 }, { x: -1, y: -1 }, { x: -1, y: 1 }); words.forEach(word => { let placed = false; const positions = []; for (let y = 0; y < gridSize; y++) for (let x = 0; x < gridSize; x++) positions.push({ x, y }); const shuffledPositions = positions.sort(() => 0.5 - Math.random()); const shuffledDirections = directions.sort(() => 0.5 - Math.random()); for (const pos of shuffledPositions) { for (const dir of shuffledDirections) { if (this.canPlaceWord(word, pos.x, pos.y, dir, gridSize, grid)) { this.placeWord(word, pos.x, pos.y, dir, gridSize, grid); placed = true; break; } } if (placed) break; } }); this.fillEmptySpaces(gridSize, grid); return grid; },
            canPlaceWord(word, startX, startY, dir, gridSize, grid) { for (let i = 0; i < word.length; i++) { const x = startX + i * dir.x, y = startY + i * dir.y; if (x < 0 || x >= gridSize || y < 0 || y >= gridSize) return false; if (grid[y][x] !== '' && grid[y][x] !== word[i]) return false; } return true; },
            placeWord(word, startX, startY, dir, gridSize, grid) { for (let i = 0; i < word.length; i++) { const x = startX + i * dir.x, y = startY + i * dir.y; grid[y][x] = word[i]; } },
            fillEmptySpaces(gridSize, grid) { const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"; for (let y = 0; y < gridSize; y++) { for (let x = 0; x < gridSize; x++) { if (grid[y][x] === '') { grid[y][x] = alphabet[Math.floor(Math.random() * alphabet.length)]; } } } }
        },

        UI: {
            mostrarVista(vista, datos = null) { Object.values(GameApp.DOM.views).forEach(v => v.classList.add('hidden')); GameApp.DOM.views[vista].classList.remove('hidden'); if (vista === 'lobby' && datos) { GameApp.estado.codigoSala = datos.codigoSala; GameApp.DOM.multiplayer.codigoSalaDisplay.textContent = datos.codigoSala; this.actualizarListaJugadores(datos.jugadores); } },
            cargarTema() { if (localStorage.getItem('theme') === 'light') { GameApp.DOM.theme.htmlEl.classList.add('light'); GameApp.DOM.theme.sunIcon.classList.add('hidden'); GameApp.DOM.theme.moonIcon.classList.remove('hidden'); } else { GameApp.DOM.theme.htmlEl.classList.remove('light'); GameApp.DOM.theme.sunIcon.classList.remove('hidden'); GameApp.DOM.theme.moonIcon.classList.add('hidden'); } const temaColorGuardado = localStorage.getItem('colorTheme') || 'cyan'; GameApp.DOM.theme.htmlEl.setAttribute('data-theme', temaColorGuardado); },
            toggleTheme() { GameApp.DOM.theme.htmlEl.classList.toggle('light'); const isLight = GameApp.DOM.theme.htmlEl.classList.contains('light'); localStorage.setItem('theme', isLight ? 'light' : 'dark'); GameApp.DOM.theme.sunIcon.classList.toggle('hidden', isLight); GameApp.DOM.theme.moonIcon.classList.toggle('hidden', !isLight); SFX.click(); },
            cambiarTemaColor(e) { const tema = e.target.dataset.theme; GameApp.DOM.theme.htmlEl.setAttribute('data-theme', tema); localStorage.setItem('colorTheme', tema); SFX.click(); },
            actualizarListaJugadores(jugadores) { GameApp.DOM.multiplayer.listaJugadores.innerHTML = ''; jugadores.forEach(jugador => { const li = document.createElement('li'); li.textContent = `${jugador.nombre} ${jugador.id === GameApp.socket.id ? '(Tú)' : ''}`; li.className = "bg-slate-700/50 p-2 rounded-md border border-slate-600"; GameApp.DOM.multiplayer.listaJugadores.appendChild(li); }); const esAnfitrion = jugadores.length > 0 && jugadores[0].id === GameApp.socket.id; GameApp.DOM.multiplayer.empezarPartidaBtn.classList.toggle('hidden', !esAnfitrion); GameApp.DOM.multiplayer.empezarPartidaBtn.disabled = jugadores.length < 2; },
            renderizarJuego(datosPartida) { const { grid, palabras, categoria, gridSize } = datosPartida; GameApp.estado.grid = grid; GameApp.estado.palabrasActuales = palabras; GameApp.estado.palabrasEncontradas.clear(); GameApp.estado.activo = true; this.mostrarVista('juego'); GameApp.DOM.puntuaciones.el.classList.toggle('hidden', !GameApp.estado.esMultijugador); GameApp.DOM.tablero.innerHTML = ''; GameApp.DOM.listaPalabras.innerHTML = ''; GameApp.DOM.tablero.style.gridTemplateColumns = `repeat(${gridSize}, minmax(0, 1fr))`; GameApp.estado.grid.forEach((row, y) => { row.forEach((letter, x) => { const cell = document.createElement('div'); cell.textContent = letter; cell.className = 'celda w-8 h-8 flex items-center justify-center font-bold text-lg rounded-md select-none cursor-pointer'; cell.style.animationDelay = `${y * 30 + x * 15}ms`; cell.dataset.x = x; cell.dataset.y = y; GameApp.DOM.tablero.appendChild(cell); }); }); GameApp.estado.palabrasActuales.forEach(word => { const wordEl = document.createElement('span'); wordEl.textContent = word; wordEl.id = `palabra-${word}`; wordEl.className = 'text-slate-400 font-medium p-2'; GameApp.DOM.listaPalabras.appendChild(wordEl); }); GameApp.DOM.categoria.textContent = `Categoría: ${categoria}`; GameApp.DOM.nivel.textContent = GameApp.estado.esMultijugador ? 'Partida Online' : `Nivel ${GameApp.estado.nivel}`; },
            actualizarPuntuaciones(jugadores) { GameApp.DOM.puntuaciones.lista.innerHTML = ''; jugadores.sort((a, b) => b.puntuacion - a.puntuacion).forEach(jugador => { const li = document.createElement('li'); li.innerHTML = `<span>${jugador.nombre}:</span> <span class="font-bold">${jugador.puntuacion}</span>`; if (jugador.id === GameApp.socket.id) li.classList.add('text-[var(--accent-color)]'); GameApp.DOM.puntuaciones.lista.appendChild(li); }); },
            
            // **NUEVAS FUNCIONES CORREGIDAS**
            iniciarTimer() { if (GameApp.estado.modo !== 'contrarreloj') { GameApp.DOM.temporizador.classList.add('hidden'); return; } GameApp.estado.tiempoRestante = 90; GameApp.DOM.temporizador.classList.remove('hidden'); GameApp.estado.timerId = setInterval(() => { GameApp.estado.tiempoRestante--; const min = Math.floor(GameApp.estado.tiempoRestante / 60).toString().padStart(2, '0'); const sec = (GameApp.estado.tiempoRestante % 60).toString().padStart(2, '0'); GameApp.DOM.temporizador.textContent = `${min}:${sec}`; if (GameApp.estado.tiempoRestante <= 0) this.finalizarPartidaSinglePlayer(false); }, 1000); },
            detenerTimer() { clearInterval(GameApp.estado.timerId); },
            finalizarPartidaSinglePlayer(haGanado) { GameApp.estado.activo = false; this.detenerTimer(); GameApp.DOM.modal.titulo.textContent = haGanado ? `¡Nivel ${GameApp.estado.nivel} Superado!` : "¡Se acabó el tiempo!"; GameApp.DOM.modal.subtitulo.textContent = haGanado ? "¡Prepárate para el siguiente desafío!" : "¡Mejor suerte la próxima vez!"; GameApp.DOM.modal.puntuaciones.innerHTML = ''; if (haGanado) GameApp.GameLogic.subirDeNivel(); GameApp.DOM.modal.el.classList.remove('hidden'); SFX.win(); },
            mostrarModalFinPartida(jugadores) { GameApp.estado.activo = false; GameApp.DOM.modal.titulo.textContent = "¡Partida Terminada!"; GameApp.DOM.modal.subtitulo.textContent = `${jugadores[0].nombre} es el ganador!`; GameApp.DOM.modal.puntuaciones.innerHTML = ''; jugadores.forEach((jugador, index) => { const p = document.createElement('p'); p.innerHTML = `${index + 1}. ${jugador.nombre}: <span class="font-bold">${jugador.puntuacion}</span>`; if (jugador.id === GameApp.socket.id) p.classList.add('text-[var(--accent-color)]'); GameApp.DOM.modal.puntuaciones.appendChild(p); }); GameApp.DOM.modal.el.classList.remove('hidden'); SFX.win(); }
        },

        Interaction: {
            handleSelectionStart(e) { if (!GameApp.estado.activo || !e.target.classList.contains('celda')) return; GameApp.estado.isSelecting = true; GameApp.estado.selection = [e.target]; e.target.classList.add('seleccionada'); SFX.select(); },
            handleSelectionMove(e) { if (!GameApp.estado.isSelecting || !e.target.classList.contains('celda')) return; if (!GameApp.estado.selection.includes(e.target)) { GameApp.estado.selection.push(e.target); e.target.classList.add('seleccionada'); SFX.select(); } },
            handleSelectionEnd() { if (!GameApp.estado.isSelecting) return; GameApp.estado.isSelecting = false; const selectedWord = GameApp.estado.selection.map(cell => cell.textContent).join(''); const reversedSelectedWord = [...selectedWord].reverse().join(''); const palabraCorrecta = GameApp.estado.palabrasActuales.find(p => (p === selectedWord || p === reversedSelectedWord) && !GameApp.estado.palabrasEncontradas.has(p)); if (palabraCorrecta) { this.marcarPalabraComoEncontrada(palabraCorrecta, GameApp.estado.selection); } else { GameApp.estado.selection.forEach(cell => cell.classList.remove('seleccionada')); } },
            
            // **FUNCIÓN CORREGIDA**
            marcarPalabraComoEncontrada(word, cells) {
                if (!GameApp.estado.activo) return;

                // La actualización visual es inmediata para todos
                cells.forEach(cell => cell.classList.add('encontrada'));
                document.getElementById(`palabra-${word}`).classList.add('palabra-encontrada');
                confetti({ particleCount: 50, spread: 70, origin: { x: 0.5, y: 0.7 } });
                SFX.found();

                if (GameApp.estado.esMultijugador) {
                    GameApp.socket.emit('palabraEncontrada', { codigoSala: GameApp.estado.codigoSala, palabra: word });
                } else {
                    GameApp.estado.palabrasEncontradas.add(word);
                    if (GameApp.estado.palabrasEncontradas.size === GameApp.estado.palabrasActuales.length) {
                        GameApp.UI.finalizarPartidaSinglePlayer(true);
                    }
                }
            },
            handleTouchStart(e) { e.preventDefault(); const touch = e.touches[0]; const target = document.elementFromPoint(touch.clientX, touch.clientY); if (target && target.classList.contains('celda')) { this.handleSelectionStart({ target }); } },
            handleTouchMove(e) { e.preventDefault(); const touch = e.touches[0]; const target = document.elementFromPoint(touch.clientX, touch.clientY); if (target && target.classList.contains('celda')) { this.handleSelectionMove({ target }); } },
            handleTouchEnd() { this.handleSelectionEnd(); }
        },

        iniciarJuegoSinglePlayer(modo) {
            this.resetEstado();
            this.GameLogic.cargarProgreso();
            this.estado.modo = modo;
            const config = this.GameLogic.getConfiguracionActual();
            const nombresDeCategorias = Object.keys(this.CATEGORIAS);
            const categoriaJuego = nombresDeCategorias[Math.floor(Math.random() * nombresDeCategorias.length)];
            const palabras = this.CATEGORIAS[categoriaJuego].sort(() => 0.5 - Math.random()).slice(0, config.wordCount);
            const grid = this.GameLogic.generarSopa(palabras, config);
            this.UI.renderizarJuego({ grid, palabras, categoria: categoriaJuego, gridSize: config.gridSize });
            this.UI.iniciarTimer(); // **LLAMADA CORREGIDA**
        },
    };

    GameApp.init();
});
