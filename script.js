
import { db } from "./firebase.js";

import {
    doc,
    setDoc,
    runTransaction,
    onSnapshot
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

// ======================================
// ELEMENTOS
// ======================================

const $ = (id) => document.getElementById(id);

const homeScreen = $("homeScreen");
const roomScreen = $("roomScreen");
const gameScreen = $("gameScreen");
const endScreen = $("endScreen");

const btnCreateRoom = $("btnCreateRoom");
const btnJoinRoom = $("btnJoinRoom");
const btnCopyLink = $("btnCopyLink");
const btnPlayAgain = $("btnPlayAgain");

const roomCodeInput = $("roomCode");

const roomIdLabel = $("roomId");
const playerCountLabel = $("playerCount");
const roomLinkInput = $("roomLink");

const waitingMessage = $("waitingMessage");

const playerBoardDiv = $("playerBoard");
const enemyBoardDiv = $("enemyBoard");

const turnText = $("turnText");
const gameStatus = $("gameStatus");

const hitsLabel = $("hits");
const missesLabel = $("misses");
const sunkShipsLabel = $("sunkShips");

const gameLog = $("gameLog");

const winnerMessage = $("winnerMessage");
const finalHits = $("finalHits");
const finalMisses = $("finalMisses");
const finalSunk = $("finalSunk");

// ======================================
// CONFIGURAÇÕES
// ======================================

const SIZE = 10;

const SHIPS = [5, 4, 3, 3, 2];

const TOTAL_SHIP_CELLS = SHIPS.reduce(
    (total, size) => total + size,
    0
);

// ======================================
// VARIÁVEIS
// ======================================

let roomId = null;
let playerId = null;
let playerRole = null;

let myBoard = [];

let unsubscribeRoom = null;

let isShooting = false;
let isStartingGame = false;

// ======================================
// UTILITÁRIOS
// ======================================

function generateRoomCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    let code = "";

    for (let i = 0; i < 6; i++) {
        code += chars[
            Math.floor(Math.random() * chars.length)
        ];
    }

    return code;
}

function generatePlayerId() {
    return "p_" + Math.random().toString(36).substring(2, 12);
}

function getEnemyRole() {
    return playerRole === "player1"
        ? "player2"
        : "player1";
}

function parseBoard(value) {
    if (Array.isArray(value)) return value;
    return JSON.parse(value);
}

function getShots(data, role) {
    return data.shots?.[role] || [];
}

// ======================================
// CRIAR TABULEIRO
// ======================================

function createBoard() {
    return Array.from(
        { length: SIZE },
        () => Array(SIZE).fill(0)
    );
}

// ======================================
// POSICIONAR NAVIOS
// ======================================

function placeShips(board) {

    SHIPS.forEach((size, index) => {

        const shipId = index + 1;

        let placed = false;
        let attempts = 0;

        while (!placed && attempts < 10000) {

            attempts++;

            const horizontal = Math.random() < 0.5;

            const r = Math.floor(Math.random() * SIZE);
            const c = Math.floor(Math.random() * SIZE);

            let valid = true;

            for (let i = 0; i < size; i++) {

                const rr = horizontal ? r : r + i;
                const cc = horizontal ? c + i : c;

                if (
                    rr >= SIZE ||
                    cc >= SIZE ||
                    board[rr][cc] !== 0
                ) {
                    valid = false;
                    break;
                }
            }

            if (!valid) continue;

            for (let i = 0; i < size; i++) {

                const rr = horizontal ? r : r + i;
                const cc = horizontal ? c + i : c;

                // Cada navio recebe um identificador próprio.
                board[rr][cc] = shipId;
            }

            placed = true;
        }

        if (!placed) {
            throw new Error("Não foi possível posicionar todos os navios.");
        }
    });

    return board;
}

// ======================================
// HISTÓRICO
// ======================================

function addLog(message) {

    if (!gameLog) return;

    const entry = document.createElement("div");

    entry.className = "logEntry";
    entry.textContent = message;

    gameLog.prepend(entry);
}

// ======================================
// CONSTRUIR TABULEIROS
// ======================================

function buildBoards() {

    playerBoardDiv.innerHTML = "";
    enemyBoardDiv.innerHTML = "";

    for (let r = 0; r < SIZE; r++) {

        for (let c = 0; c < SIZE; c++) {

            const playerCell = document.createElement("div");

            playerCell.className = "cell";

            playerCell.dataset.r = r;
            playerCell.dataset.c = c;

            const enemyCell = document.createElement("div");

            enemyCell.className = "cell";

            enemyCell.dataset.r = r;
            enemyCell.dataset.c = c;

            playerBoardDiv.appendChild(playerCell);
            enemyBoardDiv.appendChild(enemyCell);
        }
    }
}

// ======================================
// RENDERIZAR TABULEIROS
// ======================================

function renderBoards(data) {

    const ownBoard = parseBoard(
        data.boards[playerRole]
    );

    const enemyRole = getEnemyRole();

    const incomingShots = getShots(data, enemyRole);
    const outgoingShots = getShots(data, playerRole);

    // TABULEIRO DO JOGADOR

    const playerCells = playerBoardDiv.querySelectorAll(".cell");

    playerCells.forEach(cell => {

        const r = Number(cell.dataset.r);
        const c = Number(cell.dataset.c);

        cell.className = "cell";

        if (ownBoard[r][c] !== 0) {
            cell.classList.add("ship");
        }

        const key = `${r}-${c}`;

        if (incomingShots.includes(key)) {

            if (ownBoard[r][c] !== 0) {
                cell.classList.add("hit");
            } else {
                cell.classList.add("miss");
            }
        }
    });

    // TABULEIRO DO INIMIGO

    const enemyCells = enemyBoardDiv.querySelectorAll(".cell");

    enemyCells.forEach(cell => {

        const r = Number(cell.dataset.r);
        const c = Number(cell.dataset.c);

        cell.className = "cell";

        const key = `${r}-${c}`;

        if (outgoingShots.includes(key)) {

            const enemyBoard = parseBoard(
                data.boards[enemyRole]
            );

            if (enemyBoard[r][c] !== 0) {
                cell.classList.add("hit");
            } else {
                cell.classList.add("miss");
            }
        }
    });
}

// ======================================
// ATUALIZAR ESTATÍSTICAS
// ======================================

function updateStats(data) {

    const hits = data.hits?.[playerRole] || 0;

    const misses = data.misses?.[playerRole] || 0;

    const sunk = data.sunkShips?.[playerRole] || 0;

    hitsLabel.textContent = hits;
    missesLabel.textContent = misses;
    sunkShipsLabel.textContent = sunk;

    finalHits.textContent = hits;
    finalMisses.textContent = misses;
    finalSunk.textContent = sunk;
}

// ======================================
// CRIAR SALA
// ======================================

btnCreateRoom.addEventListener("click", async () => {

    try {

        btnCreateRoom.disabled = true;

        roomId = generateRoomCode();

        playerId = generatePlayerId();

        playerRole = "player1";

        myBoard = placeShips(createBoard());

        await setDoc(doc(db, "rooms", roomId), {

            status: "waiting",

            currentTurn: "player1",

            winner: null,

            players: {
                player1: playerId,
                player2: null
            },

            boards: {
                player1: JSON.stringify(myBoard),
                player2: null
            },

            // Disparos separados por jogador.
            shots: {
                player1: [],
                player2: []
            },

            hits: {
                player1: 0,
                player2: 0
            },

            misses: {
                player1: 0,
                player2: 0
            },

            sunkShips: {
                player1: 0,
                player2: 0
            },

            // Quantidade de partes atingidas de cada navio.
            shipHits: {
                player1: {},
                player2: {}
            }

        });

        enterRoom();

    } catch (error) {

        console.error(error);

        alert("Erro ao criar sala. Verifique o Firebase.");

    } finally {

        btnCreateRoom.disabled = false;
    }
});

// ======================================
// ENTRAR NA SALA
// ======================================

btnJoinRoom.addEventListener("click", async () => {

    try {

        const code = roomCodeInput.value.trim().toUpperCase();

        if (code.length !== 6) {
            alert("Digite o código de 6 caracteres.");
            return;
        }

        const ref = doc(db, "rooms", code);

        playerId = generatePlayerId();

        const newBoard = placeShips(createBoard());

        const joined = await runTransaction(db, async transaction => {

            const snap = await transaction.get(ref);

            if (!snap.exists()) {
                return "not-found";
            }

            const data = snap.data();

            if (data.status !== "waiting") {
                return "started";
            }

            if (data.players.player2) {
                return "full";
            }

            transaction.update(ref, {

                "players.player2": playerId,

                "boards.player2": JSON.stringify(newBoard)

            });

            return "success";
        });

        if (joined === "not-found") {
            alert("Sala não existe.");
            return;
        }

        if (joined === "started") {
            alert("Esta partida já foi iniciada.");
            return;
        }

        if (joined === "full") {
            alert("Sala cheia.");
            return;
        }

        roomId = code;

        playerRole = "player2";

        myBoard = newBoard;

        enterRoom();

    } catch (error) {

        console.error(error);

        alert("Erro ao entrar na sala.");

    }
});

// ======================================
// ENTRAR NA INTERFACE DA SALA
// ======================================

function enterRoom() {

    homeScreen.classList.add("hidden");

    roomScreen.classList.remove("hidden");

    gameScreen.classList.add("hidden");

    endScreen?.classList.add("hidden");

    roomIdLabel.textContent = roomId;

    roomLinkInput.value =
        window.location.origin +
        window.location.pathname +
        "?sala=" +
        roomId;

    gameLog.innerHTML = "";

    buildBoards();

    listenRoom();
}

// ======================================
// INICIAR PARTIDA COM SEGURANÇA
// ======================================

async function startGameIfReady(ref) {

    if (isStartingGame) return;

    isStartingGame = true;

    try {

        await runTransaction(db, async transaction => {

            const snap = await transaction.get(ref);

            if (!snap.exists()) return;

            const data = snap.data();

            if (
                data.status === "waiting" &&
                data.players.player1 &&
                data.players.player2 &&
                data.boards.player1 &&
                data.boards.player2
            ) {

                transaction.update(ref, {
                    status: "playing",
                    currentTurn: "player1"
                });
            }
        });

    } catch (error) {

        console.error("Erro ao iniciar partida:", error);

    } finally {

        isStartingGame = false;
    }
}

// ======================================
// OUVIR FIREBASE
// ======================================

function listenRoom() {

    const ref = doc(db, "rooms", roomId);

    if (unsubscribeRoom) {
        unsubscribeRoom();
    }

    unsubscribeRoom = onSnapshot(
        ref,

        async snap => {

            if (!snap.exists()) return;

            const data = snap.data();

            const players = data.players.player2 ? 2 : 1;

            playerCountLabel.textContent = players + "/2";

            if (
                data.status === "waiting" &&
                data.players.player1 &&
                data.players.player2
            ) {

                waitingMessage.textContent = "Jogadores conectados!";

                await startGameIfReady(ref);

                return;
            }

            if (data.status === "waiting") {

                roomScreen.classList.remove("hidden");

                gameScreen.classList.add("hidden");

                waitingMessage.textContent =
                    "Aguardando outro jogador...";

                return;
            }

            if (
                data.status === "playing" ||
                data.status === "finished"
            ) {

                roomScreen.classList.add("hidden");

                gameScreen.classList.remove("hidden");

                renderBoards(data);

                updateStats(data);

                turnText.textContent =
                    data.currentTurn === playerRole
                        ? "Sua vez"
                        : data.status === "finished"
                            ? "Partida encerrada"
                            : "Vez do inimigo";

                turnText.className =
                    data.currentTurn === playerRole
                        ? "myTurn"
                        : "enemyTurn";

                gameStatus.textContent =
                    data.status === "finished"
                        ? "Partida encerrada"
                        : "Em andamento";

                if (data.status === "finished") {

                    showEndScreen(data);
                }
            }
        },

        error => {
            console.error("Erro no listener:", error);
            alert("Erro na conexão com a partida.");
        }
    );
}

// ======================================
// REGISTRAR DISPARO
// ======================================

enemyBoardDiv.addEventListener("click", async event => {

    // Reconhece o clique mesmo se atingir um elemento interno.
    const cell = event.target.closest(".cell");

    if (!cell || !enemyBoardDiv.contains(cell)) return;

    if (isShooting) return;

    const r = Number(cell.dataset.r);
    const c = Number(cell.dataset.c);

    if (
        !Number.isInteger(r) ||
        !Number.isInteger(c) ||
        r < 0 || r >= SIZE ||
        c < 0 || c >= SIZE
    ) {
        return;
    }

    isShooting = true;

    try {

        const ref = doc(db, "rooms", roomId);

        const result = await runTransaction(db, async transaction => {

            const snap = await transaction.get(ref);

            if (!snap.exists()) {
                return { type: "invalid" };
            }

            const data = snap.data();

            if (data.status !== "playing") {
                return { type: "invalid" };
            }

            if (data.currentTurn !== playerRole) {
                return { type: "turn" };
            }

            const key = `${r}-${c}`;

            const myShots = getShots(data, playerRole);

            if (myShots.includes(key)) {
                return { type: "repeated" };
            }

            const enemyRole = getEnemyRole();

            const enemyBoard = parseBoard(
                data.boards[enemyRole]
            );

            const shipId = enemyBoard[r][c];

            const hit = shipId !== 0;

            const hits = {
                ...data.hits
            };

            const misses = {
                ...data.misses
            };

            const sunkShips = {
                ...data.sunkShips
            };

            const shipHits = {
                ...data.shipHits
            };

            const shots = {
                ...data.shots
            };

            shots[playerRole] = [
                ...myShots,
                key
            ];

            let sunk = false;

            if (hit) {

                hits[playerRole] =
                    (hits[playerRole] || 0) + 1;

                const playerShipHits = {
                    ...(shipHits[playerRole] || {})
                };

                const shipKey = String(shipId);

                playerShipHits[shipKey] =
                    (playerShipHits[shipKey] || 0) + 1;

                shipHits[playerRole] = playerShipHits;

                const shipSize = SHIPS[shipId - 1];

                if (
                    playerShipHits[shipKey] === shipSize
                ) {

                    sunk = true;

                    sunkShips[playerRole] =
                        (sunkShips[playerRole] || 0) + 1;
                }

            } else {

                misses[playerRole] =
                    (misses[playerRole] || 0) + 1;
            }

            const finished =
                hits[playerRole] >= TOTAL_SHIP_CELLS;

            transaction.update(ref, {

                shots,

                hits,

                misses,

                sunkShips,

                shipHits,

                currentTurn: finished
                    ? null
                    : enemyRole,

                status: finished
                    ? "finished"
                    : "playing",

                winner: finished
                    ? playerRole
                    : null
            });

            return {
                type: "success",
                hit,
                sunk
            };
        });

        if (result.type === "turn") {
            return;
        }

        if (result.type === "repeated") {
            return;
        }

        if (result.type === "success") {

            if (result.sunk) {

                addLog("🚢 Você afundou um navio!");

            } else if (result.hit) {

                addLog("💥 Você acertou um navio!");

            } else {

                addLog("🌊 Você errou o disparo!");
            }
        }

    } catch (error) {

        console.error("Erro ao disparar:", error);

        alert("Não foi possível registrar o disparo. Tente novamente.");

    } finally {

        isShooting = false;
    }
});

// ======================================
// FINALIZAR PARTIDA
// ======================================

function showEndScreen(data) {

    gameScreen.classList.add("hidden");

    endScreen.classList.remove("hidden");

    const winner = data.winner;

    winnerMessage.textContent =
        winner === playerRole
            ? "🏆 Você venceu!"
            : "😔 Você perdeu!";

    updateStats(data);
}

// ======================================
// COPIAR LINK
// ======================================

btnCopyLink.addEventListener("click", async () => {

    try {

        await navigator.clipboard.writeText(
            roomLinkInput.value
        );

        alert("Link copiado!");

    } catch (error) {

        roomLinkInput.select();

        document.execCommand("copy");

        alert("Link copiado!");
    }
});

// ======================================
// NOVA PARTIDA
// ======================================

btnPlayAgain?.addEventListener("click", () => {

    if (unsubscribeRoom) {
        unsubscribeRoom();
    }

    window.location.href =
        window.location.pathname;
});

// ======================================
// ENTRAR PELO LINK
// ======================================

const params = new URLSearchParams(
    window.location.search
);

const sala = params.get("sala");

if (sala) {

    roomCodeInput.value = sala.toUpperCase();
}
