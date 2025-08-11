// ---------------------------------------------------
// -- SERVIDOR PARA SOPA DE LETRAS (Node.js + Express + Socket.IO + Wikipedia API) --
// ---------------------------------------------------

const express = require('express');
const path = require('path');
const http = require('http');
const { Server } = require("socket.io");
const fetch = require('node-fetch');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = 2409;
app.use(express.static(path.join(__dirname, 'public')));

// --- LÓGICA DE GENERACIÓN DE CONTENIDO (WIKIPEDIA) ---
const CONFIG_BASE_MP = { gridSize: 12, wordCount: 8, allowReverse: true };

/**
 * Obtiene el contenido de un artículo aleatorio de Wikipedia.
 * @returns {object} Un objeto con el título y el texto del artículo.
 */
async function fetchRandomWikipediaArticle() {
    const url = `https://es.wikipedia.org/w/api.php?action=query&format=json&list=random&rnnamespace=0&rnlimit=1&origin=*`;
    const response = await fetch(url);
    const data = await response.json();
    const randomTitle = data.query.random[0].title;
    
    const extractUrl = `https://es.wikipedia.org/w/api.php?action=query&prop=extracts&exintro&explaintext&format=json&origin=*&titles=${encodeURIComponent(randomTitle)}`;
    const extractResponse = await fetch(extractUrl);
    const extractData = await extractResponse.json();
    const pageId = Object.keys(extractData.query.pages)[0];
    const extractText = extractData.query.pages[pageId].extract;

    return { title: randomTitle, text: extractText };
}

/**
 * Procesa el texto de Wikipedia para extraer palabras clave válidas.
 * @param {string} texto - El texto del artículo.
 * @returns {string[]} Un array de palabras únicas.
 */
function limpiarTextoYExtraerPalabras(texto) {
    if (!texto) return [];
    const stopwords = new Set(["DE", "LA", "EL", "EN", "Y", "A", "LOS", "LAS", "UN", "UNA", "CON", "POR", "PARA", "SU", "QUE", "DEL", "AL", "COMO", "MAS", "ES", "SON", "FUE", "HAN"]);
    return [...new Set(texto.toUpperCase().replace(/[^A-Z\sÑ]/g, '').split(/\s+/).filter(p => p.length >= 4 && p.length <= 10 && !stopwords.has(p)))];
}

/**
 * Genera todos los datos para una partida multijugador usando un artículo aleatorio.
 */
async function generarDatosDePartida() {
    const config = CONFIG_BASE_MP;
    let palabras = [];
    let categoria = "Aleatorio";

    try {
        const articulo = await fetchRandomWikipediaArticle();
        categoria = articulo.title;
        palabras = limpiarTextoYExtraerPalabras(articulo.text);
        
        if (palabras.length < config.wordCount) {
            throw new Error("Artículo con pocas palabras, usando fallback.");
        }
        palabras = palabras.sort(() => 0.5 - Math.random()).slice(0, config.wordCount);

    } catch (error) {
        console.warn("ADVERTENCIA: Falló la API de Wikipedia, usando categorías locales.", error.message);
        const CATEGORIAS_LOCALES = { Paises: ["ECUADOR", "COLOMBIA", "ARGENTINA", "JAPON", "ITALIA"], Animales: ["TIGRILLO", "CONDOR", "JAGUAR", "BALLENA", "TUCAN"] };
        const nombresDeCategorias = Object.keys(CATEGORIAS_LOCALES);
        categoria = `Fallback: ${nombresDeCategorias[Math.floor(Math.random() * nombresDeCategorias.length)]}`;
        palabras = CATEGORIAS_LOCALES[categoria.split(': ')[1]].sort(() => 0.5 - Math.random()).slice(0, config.wordCount);
    }
    
    const grid = generarSopa(palabras, config);
    return { grid, palabras, categoria, gridSize: config.gridSize };
}

// --- LÓGICA DE SALAS Y PARTIDAS ---
const salas = {};

io.on('connection', (socket) => {
    console.log(`✅ Jugador conectado: ${socket.id}`);

    socket.on('crearSala', () => {
        const codigoSala = Math.random().toString(36).substring(2, 7).toUpperCase();
        socket.join(codigoSala);
        salas[codigoSala] = {
            jugadores: [{ id: socket.id, nombre: `Anfitrión`, puntuacion: 0 }],
            partidaIniciada: false,
            palabrasEncontradas: new Set()
        };
        socket.emit('salaCreada', { codigoSala, jugadores: salas[codigoSala].jugadores });
    });

    socket.on('unirseSala', (codigoSala) => {
        const sala = salas[codigoSala];
        if (sala && !sala.partidaIniciada) {
            if (sala.jugadores.length < 4) {
                socket.join(codigoSala);
                const nuevoJugador = { id: socket.id, nombre: `Jugador ${sala.jugadores.length + 1}`, puntuacion: 0 };
                sala.jugadores.push(nuevoJugador);
                io.to(codigoSala).emit('actualizarSala', { jugadores: sala.jugadores });
            } else { socket.emit('errorSala', 'La sala está llena.'); }
        } else { socket.emit('errorSala', 'La sala no existe o la partida ya empezó.'); }
    });

    socket.on('empezarPartida', async (codigoSala) => {
        const sala = salas[codigoSala];
        if (sala && sala.jugadores[0].id === socket.id && !sala.partidaIniciada) {
            sala.partidaIniciada = true;
            const datosPartida = await generarDatosDePartida();
            sala.datosPartida = datosPartida;
            io.to(codigoSala).emit('partidaIniciada', datosPartida);
        }
    });

    socket.on('palabraEncontrada', ({ codigoSala, palabra }) => {
        const sala = salas[codigoSala];
        if (!sala || !sala.partidaIniciada) return;
        const jugador = sala.jugadores.find(j => j.id === socket.id);
        if (jugador && sala.datosPartida.palabras.includes(palabra) && !sala.palabrasEncontradas.has(palabra)) {
            jugador.puntuacion += 100;
            if (sala.palabrasEncontradas.size === 0) jugador.puntuacion += 50;
            sala.palabrasEncontradas.add(palabra);
            io.to(codigoSala).emit('actualizarPuntuaciones', sala.jugadores);
            io.to(codigoSala).emit('oponenteEncontroPalabra', { palabra, jugadorId: socket.id });
            if (sala.palabrasEncontradas.size === sala.datosPartida.palabras.length) {
                jugador.puntuacion += 200;
                io.to(codigoSala).emit('partidaTerminada', sala.jugadores.sort((a, b) => b.puntuacion - a.puntuacion));
            }
        }
    });

    socket.on('disconnect', () => {
        console.log(`❌ Jugador desconectado: ${socket.id}`);
        for (const codigoSala in salas) {
            const sala = salas[codigoSala];
            const indiceJugador = sala.jugadores.findIndex(j => j.id === socket.id);
            if (indiceJugador !== -1) {
                sala.jugadores.splice(indiceJugador, 1);
                if (sala.jugadores.length === 0) {
                    delete salas[codigoSala];
                } else {
                    io.to(codigoSala).emit('actualizarSala', { jugadores: sala.jugadores });
                }
                break;
            }
        }
    });
});

server.listen(PORT, () => { console.log(`🚀 Servidor iniciado en http://localhost:${PORT}`); });

// --- ALGORITMO DE GENERACIÓN DE SOPA ---
function generarSopa(words, config) { const { gridSize, allowReverse } = config; let grid = Array(gridSize).fill(null).map(() => Array(gridSize).fill('')); let directions = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 1, y: -1 }]; if (allowReverse) directions.push({ x: -1, y: 0 }, { x: 0, y: -1 }, { x: -1, y: -1 }, { x: -1, y: 1 }); words.forEach(word => { let placed = false; const positions = []; for (let y = 0; y < gridSize; y++) for (let x = 0; x < gridSize; x++) positions.push({ x, y }); const shuffledPositions = positions.sort(() => 0.5 - Math.random()); const shuffledDirections = directions.sort(() => 0.5 - Math.random()); for (const pos of shuffledPositions) { for (const dir of shuffledDirections) { if (canPlaceWord(word, pos.x, pos.y, dir, gridSize, grid)) { placeWord(word, pos.x, pos.y, dir, gridSize, grid); placed = true; break; } } if (placed) break; } }); fillEmptySpaces(gridSize, grid); return grid; }
function canPlaceWord(word, startX, startY, dir, gridSize, grid) { for (let i = 0; i < word.length; i++) { const x = startX + i * dir.x, y = startY + i * dir.y; if (x < 0 || x >= gridSize || y < 0 || y >= gridSize) return false; if (grid[y][x] !== '' && grid[y][x] !== word[i]) return false; } return true; }
function placeWord(word, startX, startY, dir, gridSize, grid) { for (let i = 0; i < word.length; i++) { const x = startX + i * dir.x, y = startY + i * dir.y; grid[y][x] = word[i]; } }
function fillEmptySpaces(gridSize, grid) { const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"; for (let y = 0; y < gridSize; y++) { for (let x = 0; x < gridSize; x++) { if (grid[y][x] === '') { grid[y][x] = alphabet[Math.floor(Math.random() * alphabet.length)]; } } } }
