/* game-state.js */
// Gerencia o estado central do jogo, instância do Chess.js e histórico

import { criarTabuleiro, atualizarInfo, atualizarEstadoJogo, mostrarMensagemTemporaria, setCasaSelecionada, atualizarAvaliacao, mostrarCor } from './ui.js';
import { jogadaIA, avaliarJogadaAtual } from './stockfish-manager.js';

// Variáveis de estado do jogo
let jogo = new window.Chess(); 
let historicoJogadas = []; 
let indiceAtual = 0; 
let corUsuario = 'w'; 
let modoJogo = "humano-ia"; 
let nomeJogador1 = ""; 
let nomeJogador2 = ""; 
let partidaIniciada = false; 

// Destaques visuais
let ultimaCasaIA = null;
let origemCasaIA = null;
let ultimaCasaHumano = null;

// Pontuação e capturas
let scoreAtual = 0;
let capturedPieces = {
    w: {},
    b: {}
};

export function fazerJogadaIA() {
    const gameState = getGameState();
    if (gameState.modoJogo === "humano-ia" && !jogo.game_over() && jogo.turn() !== gameState.corUsuario) {
         mostrarMensagemTemporaria(`IA (${mostrarCor(jogo.turn())}) a jogar...`, 2000);
         setTimeout(jogadaIA, 500);
    }
}

export function iniciarNovoJogo(modo, cor, nome1, nome2) {
    console.log(`iniciarNovoJogo() chamado. Modo: ${modo}, Cor: ${cor}`);
    
    try {
        jogo = new window.Chess();
    } catch (e) {
        console.error("iniciarNovoJogo(): Falha ao criar nova instância de Chess.js:", e);
        mostrarMensagemTemporaria("Erro interno ao iniciar jogo.");
        return;
    }

    historicoJogadas = [];
    indiceAtual = 0;
    corUsuario = cor;
    modoJogo = modo;
    nomeJogador1 = nome1 || "Jogador 1";
    nomeJogador2 = nome2 || "Jogador 2";
    partidaIniciada = true;
    ultimaCasaIA = null;
    origemCasaIA = null;
    ultimaCasaHumano = null;
    scoreAtual = 0;
    capturedPieces = { w: {}, b: {} };

    historicoJogadas.push({ fen: jogo.fen(), score: scoreAtual, captured: JSON.parse(JSON.stringify(capturedPieces)) });
    indiceAtual = 1;

    criarTabuleiro();
    atualizarInfo();
    atualizarEstadoJogo();
    atualizarAvaliacao();

    if (modo === "humano-ia" && jogo.turn() !== corUsuario) {
        mostrarMensagemTemporaria(`IA (${mostrarCor(jogo.turn())}) a jogar...`, 2000);
        setTimeout(jogadaIA, 500);
    } else if (modo === "humano-humano") {
         mostrarMensagemTemporaria(`Partida Humano vs Humano iniciada.`, 3000);
    } else {
         mostrarMensagemTemporaria(`Partida Humano vs IA iniciada.`, 3000);
    }
}

export function moverPeca(source, target, promotion = 'q') {
    const jogo = getJogoInstance();
    let gameState = getGameState();

    if (!gameState.partidaIniciada || jogo.game_over() || jogo.turn() !== gameState.corUsuario) {
        console.log("moverPeca(): Movimento não permitido. Não é seu turno ou suas peças.");
        setCasaSelecionada(null); 
        criarTabuleiro(); 
        return;
    }

    const jogada = jogo.move({
        from: source,
        to: target,
        promotion: promotion 
    });

    if (jogada) {
        console.log(`moverPeca(): Jogada válida feita: ${jogada.from}${jogada.to}`);

        if (jogada.captured) {
            const capturerColor = jogada.color; 
            const capturedPieceType = jogada.captured;
            const capturedPieceColor = capturerColor === 'w' ? 'b' : 'w'; 

            if (!gameState.capturedPieces[capturedPieceColor][capturedPieceType]) {
                gameState.capturedPieces[capturedPieceColor][capturedPieceType] = 0;
            }
            gameState.capturedPieces[capturedPieceColor][capturedPieceType]++;
        }

        gameState.ultimaCasaHumano = jogada.to; 
        
        gameState.historicoJogadas = gameState.historicoJogadas.slice(0, gameState.indiceAtual);
        gameState.historicoJogadas.push({ 
            fen: jogo.fen(), 
            score: gameState.scoreAtual, 
            captured: JSON.parse(JSON.stringify(gameState.capturedPieces)) 
        });
        gameState.indiceAtual = gameState.historicoJogadas.length; 

        criarTabuleiro(); 
        atualizarInfo();
        atualizarEstadoJogo(); 

        // Transmissão via Socket para partida Online
        const socketAtivo = typeof socket !== 'undefined' ? socket : (typeof window !== 'undefined' ? window.socket : null);
        
        if (socketAtivo) {
            console.log("DEBUG [Cliente Emissor]: Enviando jogada via Socket...", jogada);
            socketAtivo.emit('jogadaOponente', {
                from: jogada.from,
                to: jogada.to,
                promotion: jogada.promotion
            });
        }

        if (jogo.game_over()) {
            gameState.partidaIniciada = false;
            setGameState(gameState);
            atualizarEstadoJogo(); 
        } else {
            atualizarInfo();
            if (gameState.modoJogo === "humano-ia" && typeof avaliarJogadaAtual === 'function') {
                avaliarJogadaAtual(); 
            }
        }

    } else {
        mostrarMensagemTemporaria("Jogada inválida!", 2000); 
        setCasaSelecionada(null); 
        criarTabuleiro(); 
    }
}

function carregarPosicaoHistorico(position) {
    const loadResult = jogo.load(position.fen);
    if (loadResult === false) {
        console.error("Carregamento de FEN inválido no histórico:", position.fen);
        mostrarMensagemTemporaria("Erro: Histórico de jogo corrompido.", 5000);
        return false;
    }

    let newState = getGameState();
    newState.scoreAtual = position.score || 0;
    newState.capturedPieces = JSON.parse(JSON.stringify(position.captured || { w: {}, b: {} }));
    newState.indiceAtual = indiceAtual; 

    newState.ultimaCasaIA = null;
    newState.origemCasaIA = null;
    newState.ultimaCasaHumano = null;
    newState.casaSelecionada = null;
    setCasaSelecionada(null); 

    setGameState(newState, true);
    return true;
}

export function voltarJogada() {
    const gameState = getGameState();

    if (gameState.indiceAtual > 1) {
        indiceAtual--;
        const previousPosition = historicoJogadas[indiceAtual - 1];

        if (carregarPosicaoHistorico(previousPosition)) {
             mostrarMensagemTemporaria(`Voltando para a jogada ${Math.floor((indiceAtual - 1) / 2)}.`, 1500);
        } else {
            indiceAtual++;
        }
    } else {
        mostrarMensagemTemporaria("Já na primeira jogada.", 1500);
    }
}

export function avancarJogada() {
    if (indiceAtual < historicoJogadas.length) {
        indiceAtual++;
        const nextPosition = historicoJogadas[indiceAtual - 1];

        if (carregarPosicaoHistorico(nextPosition)) {
            mostrarMensagemTemporaria(`Avançando para a jogada ${Math.floor((indiceAtual - 1) / 2)}.`, 1500);
        } else {
            indiceAtual--;
        }
    } else {
        mostrarMensagemTemporaria("Já na última jogada.", 1500);
    }
}

export function continuarAPartirDaqui() {
    const gameState = getGameState();
    const jogo = getJogoInstance();

    if (gameState.partidaIniciada && indiceAtual < historicoJogadas.length) {
        historicoJogadas = historicoJogadas.slice(0, indiceAtual);
        indiceAtual = historicoJogadas.length;

        ultimaCasaIA = null;
        origemCasaIA = null;
        ultimaCasaHumano = null;

        const newState = getGameState();
        setGameState(newState);
        mostrarMensagemTemporaria("Continuando a partir desta posição.", 2000);

        if (gameState.modoJogo === "humano-ia" && jogo.turn() !== gameState.corUsuario && !jogo.game_over()) {
             mostrarMensagemTemporaria(`IA (${mostrarCor(jogo.turn())}) a jogar...`, 2000);
             setTimeout(jogadaIA, 500);
        }
    } else if (!gameState.partidaIniciada) {
         mostrarMensagemTemporaria("Nenhuma partida iniciada.", 2000);
    } else {
         mostrarMensagemTemporaria("Já na última jogada.", 2000);
    }
}

export function getGameState() {
    return {
        jogo: jogo.fen(),
        historicoJogadas: historicoJogadas,
        indiceAtual: indiceAtual,
        corUsuario: corUsuario,
        modoJogo: modoJogo,
        nomeJogador1: nomeJogador1,
        nomeJogador2: nomeJogador2,
        partidaIniciada: partidaIniciada,
        ultimaCasaIA: ultimaCasaIA,
        origemCasaIA: origemCasaIA,
        ultimaCasaHumano: ultimaCasaHumano,
        scoreAtual: scoreAtual,
        capturedPieces: JSON.parse(JSON.stringify(capturedPieces))
    };
}

export function setGameState(state, skipFenLoad = false) {
    if (!jogo) {
        try {
            jogo = new window.Chess(); 
        } catch (e) {
            mostrarMensagemTemporaria("Erro interno: Não foi possível inicializar o tabuleiro.", 5000);
            return;
        }
    }

    if (!skipFenLoad && state && typeof state.jogo === 'string' && state.jogo !== '') {
        const loadResult = jogo.load(state.jogo);
        if (loadResult === false) {
             mostrarMensagemTemporaria("Erro: Posição de jogo inválida.", 5000);
        }
    }

    historicoJogadas = Array.isArray(state.historicoJogadas) ? state.historicoJogadas : [];
    indiceAtual = typeof state.indiceAtual === 'number' ? state.indiceAtual : 0;
    corUsuario = typeof state.corUsuario === 'string' ? state.corUsuario : 'w';
    modoJogo = typeof state.modoJogo === 'string' ? state.modoJogo : "humano-ia";
    nomeJogador1 = typeof state.nomeJogador1 === 'string' ? state.nomeJogador1 : "";
    nomeJogador2 = typeof state.nomeJogador2 === 'string' ? state.nomeJogador2 : "";
    partidaIniciada = typeof state.partidaIniciada === 'boolean' ? state.partidaIniciada : false;
    
    ultimaCasaIA = typeof state.ultimaCasaIA === 'string' || state.ultimaCasaIA === null ? state.ultimaCasaIA : null;
    origemCasaIA = typeof state.origemCasaIA === 'string' || state.origemCasaIA === null ? state.origemCasaIA : null;
    ultimaCasaHumano = typeof state.ultimaCasaHumano === 'string' || state.ultimaCasaHumano === null ? state.ultimaCasaHumano : null;
    
    scoreAtual = typeof state.scoreAtual === 'number' ? state.scoreAtual : 0;
    
    capturedPieces = (state.capturedPieces && typeof state.capturedPieces === 'object' && state.capturedPieces !== null)
        ? JSON.parse(JSON.stringify(state.capturedPieces))
        : { w: {}, b: {} };

    if (jogo) {
        criarTabuleiro();
        atualizarInfo(); 
        atualizarEstadoJogo(); 
        atualizarAvaliacao(); 
    }
}

export function getJogoInstance() {
    return jogo;
}

export function setScoreAtual(score) {
    scoreAtual = score;
}

export function getCapturedPieces() {
    return capturedPieces;
}