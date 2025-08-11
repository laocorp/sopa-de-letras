# Sopa de Letras 🧠

¡Bienvenido a Sopa de Letras! Un juego de sopa de letras moderno, interactivo y competitivo, desarrollado con un stack de tecnologías web en tiempo real. Este proyecto combina una experiencia de juego clásica con funcionalidades online, perfecto tanto para partidas casuales en solitario como para desafíos contra amigos.

---

## ✨ Características Principales

Este proyecto no es una simple sopa de letras. Incluye un conjunto completo de características diseñadas para una experiencia de usuario moderna y rejugable:

* **Contenido Infinito con Wikipedia:**
    * **Un Jugador:** Crea desafíos personalizados sobre cualquier tema que imagines. Escribe "Dinosaurios", "Inteligencia Artificial" o "Ecuador" y el juego generará una sopa de letras única al instante.
    * **Multijugador:** Cada partida competitiva se genera a partir de un **artículo aleatorio de Wikipedia**, asegurando que cada enfrentamiento sea una nueva y sorprendente prueba de conocimiento y velocidad.

* **Modo Un Jugador:**
    * **Sistema de Niveles:** La dificultad aumenta progresivamente (tableros más grandes, más palabras, palabras en reverso) a medida que el jugador avanza.
    * **Modos de Juego:** Elige entre un relajante **Modo Zen** sin presión o un desafiante **Modo Contrarreloj**.
    * **Progreso Guardado:** El nivel del jugador se guarda en el navegador usando `localStorage`.

* **Modo Multijugador Competitivo:**
    * **Salas Privadas:** Crea una sala de juego y comparte un código único para que tus amigos se unan.
    * **Competición en Tiempo Real:** Todos los jugadores en una sala reciben el mismo tablero y compiten para encontrar las palabras primero.
    * **Tablero de Puntuaciones:** Un marcador en tiempo real muestra las puntuaciones de cada jugador, otorgando puntos por cada palabra encontrada y bonificaciones especiales.

* **Interfaz y Experiencia de Usuario:**
    * **Diseño Moderno y Minimalista:** Construido con **Tailwind CSS** para una apariencia limpia y profesional.
    * **Temas Personalizables:** Incluye un modo claro y oscuro, además de múltiples temas de color de acento.
    * **Animaciones y Efectos:** Transiciones fluidas, animaciones de entrada y efectos de confeti que hacen la experiencia satisfactoria y divertida.
    * **Soporte Táctil Completo:** Funciona perfectamente en dispositivos móviles.

---

## 🛠️ Tecnologías Utilizadas

* **Frontend:** HTML5, CSS3, **JavaScript (ES6+)**, Tailwind CSS (vía CDN), Socket.IO Client, canvas-confetti.
* **Backend:** **Node.js**, **Express.js**, **Socket.IO**, **node-fetch** para la comunicación con la API de Wikipedia.

---
## ⚙️ Cómo Empezar

Para ejecutar este proyecto en tu máquina local, sigue estos sencillos pasos:

1.  **Clona el repositorio:**
    ```bash
    git clone https://github.com/laocorp/sopa-de-letras.git
    cd sopa-de-letras
    ```

2.  **Instala las dependencias del servidor:**
    ```bash
    npm install
    ```

3.  **Inicia el servidor:**
    ```bash
    npm start
    ```
npm install node-fetch@2

4.  **¡A jugar!** Abre tu navegador y ve a `http://localhost:2409`.

---

## 📄 Créditos

Este proyecto fue desarrollado con ❤️ por **LAOCORP**.
