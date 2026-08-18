// Ponto de entrada do Módulo Humano vs Humano Online
import { bindUIEvents, mostrarMensagemTemporaria } from './ui.js';
import { iniciarNovoJogo } from './game-state.js';

// Conexão Socket.io
const socket = io(); 
window.socket = socket; 

let minhaCor = null;
function iniciarPartidaOnline() {
    console.log("Iniciando conexão da partida com o servidor...");
    
    // Limpa os dados do oponente da partida anterior para evitar nomes desatualizados
    localStorage.removeItem("nomeOponente");

    // Captura o nome digitado no campo de texto
    const campoNome = document.getElementById("nome-jogador");
    const meuNome = campoNome && campoNome.value.trim() ? campoNome.value.trim() : "Jogador";

    // Guarda o seu próprio nome no localStorage
    localStorage.setItem("meuNome", meuNome);

    mostrarMensagemTemporaria("Procurando oponente...", 2000);
    
    // Transmite o nome do jogador ao solicitar o pareamento
    socket.emit('solicitarPareamento', { nome: meuNome });
}

socket.on('inicioPartida', (dados) => {
    window.socket = socket; 
    console.log("Partida iniciada! Dados do servidor:", dados);
    minhaCor = dados.cor; // 'w' ou 'b'

    mostrarMensagemTemporaria(dados.mensagem || "Partida iniciada!", 2000);
    
    // Captura o seu nome lido do campo de texto
    const campoNome = document.getElementById("nome-jogador1");
    const meuNome = campoNome && campoNome.value.trim() ? campoNome.value.trim() : "Silvio";

    // O nome do adversário agora vem diretamente do pacote enviado pelo servidor
    const nomeOponente = dados.nomeOponente || "Oponente";

    // Determina a ordem dos nomes com base na cor recebida
    let nome1, nome2;
    if (minhaCor === 'w') {
        nome1 = meuNome;
        nome2 = nomeOponente;
    } else {
        nome1 = nomeOponente;
        nome2 = meuNome;
    }

    // Inicia a partida com os papéis perfeitamente alinhados
    iniciarNovoJogo("humano-humano", minhaCor, nome1, nome2);
});

// Ouvinte para garantir que, se o adversário enviar o nome logo em seguida, a tela se atualize sozinha
if (socket && !socket.hasListeners('atualizarNomeAdversario')) {
    socket.on('atualizarNomeAdversario', (dados) => {
        if (dados && dados.nome) {
            window.nomeAdversario = dados.nome;
            console.log("Nome do adversário recebido via rede:", dados.nome);
            // Se o jogo já estiver rolando, atualiza as informações da tela
            if (typeof atualizarInfo === 'function') {
                atualizarInfo();
            }
        }
    });
}

// Recebe o nome do oponente via rede e envia o próprio nome de volta para confirmação dupla
socket.on('trocarNome', (dados) => {
    if (dados && dados.nome) {
        console.log("Nome do oponente recebido via rede:", dados.nome);
        localStorage.setItem("nomeOponente", dados.nome);
        
        // Atualiza a variável local e redesenha a tela
        nomeJogador2 = dados.nome;
        atualizarInfo();

        // Responde ao oponente garantindo que ambos tenham os nomes atualizados
        if (!dados.ehResposta) {
            const meuNome = localStorage.getItem("meuNome") || "Silvio";
            socket.emit('trocarNome', { nome: meuNome, ehResposta: true });
        }
    }
});

socket.on('jogadaOponente', (dados) => {
    console.log("DEBUG [Cliente Receptor]: Aplicando jogada do oponente no tabuleiro...", dados);
    
    import('./game-state.js').then(({ getJogoInstance, getGameState, setGameState }) => {
        const jogo = getJogoInstance();
        const gameState = getGameState();
        
        // Flexibilidade para ler qualquer um dos dois formatos de transmissão
        const origem = dados.from || dados.origem;
        const destino = dados.to || dados.destino;
        const promocao = dados.promotion || dados.promocao || 'q';

        const jogadaValida = jogo.move({
            from: origem,
            to: destino,
            promotion: promocao
        });

        if (jogadaValida) {
            // Atualiza o registro de peças capturadas se houver captura
            if (jogadaValida.captured) {
                const capturerColor = jogadaValida.color; 
                const capturedPieceType = jogadaValida.captured;
                const capturedPieceColor = capturerColor === 'w' ? 'b' : 'w'; 

                if (!gameState.capturedPieces[capturedPieceColor][capturedPieceType]) {
                    gameState.capturedPieces[capturedPieceColor][capturedPieceType] = 0;
                }
                gameState.capturedPieces[capturedPieceColor][capturedPieceType]++;
            }

            // Registra a casa de destino para o destaque visual
            gameState.ultimaCasaIA = jogadaValida.to; 

            // Atualiza o histórico oficial de jogadas e o índice da partida
            gameState.historicoJogadas = gameState.historicoJogadas.slice(0, gameState.indiceAtual);
            gameState.historicoJogadas.push({ 
                fen: jogo.fen(), 
                score: gameState.scoreAtual, 
                captured: JSON.parse(JSON.stringify(gameState.capturedPieces)) 
            });
            gameState.indiceAtual = gameState.historicoJogadas.length;

            // Sincroniza o estado global sem sobrescrever a posição do FEN já carregada
            setGameState(gameState, true);

            // Redesenha o tabuleiro e atualiza as informações da tela
            import('./ui.js').then(({ criarTabuleiro, atualizarInfo, atualizarEstadoJogo, atualizarAvaliacao }) => {
                criarTabuleiro();
                atualizarInfo();
                atualizarEstadoJogo();
                if (typeof atualizarAvaliacao === 'function') {
                    atualizarAvaliacao();
                }
            });
        } else {
            console.log("Erro ao aplicar jogada recebida do oponente:", dados);
        }
    });
});

socket.on('oponenteDesconectou', (dados) => {
    mostrarMensagemTemporaria(dados.mensagem, 3000);
});

export function enviarJogadaRede(origem, destino, promocao = 'q') {
    if (socket) {
        socket.emit('fazerJogada', { origem, destino, promocao });
    }
}

function bindConfigEvents() {
    console.log("Ligando eventos de configuração do Tabuleiro Neutro...");
    
    const iniciarBtn = document.getElementById("btn-iniciar");
    if (iniciarBtn) {
        iniciarBtn.addEventListener('click', iniciarPartidaOnline);
    } else {
        console.error("Botão 'btn-iniciar' não encontrado no DOM!");
    }
}

document.addEventListener('DOMContentLoaded', () => {
    console.log("DOM pronto no Tabuleiro Neutro. Ligando fiação...");
    bindUIEvents(); 
    bindConfigEvents(); 
    console.log("Eventos de entrada amarrados. Aplicação pronta.");
});