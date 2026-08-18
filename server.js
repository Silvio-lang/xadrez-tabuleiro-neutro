// Importação das bibliotecas necessárias
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const fs = require('fs');

// Inicialização do aplicativo Express e do servidor HTTP
const app = express();
const server = http.createServer(app);

// Debug de estrutura de arquivos
console.log("--- DEBUG DE ESTRUTURA DE ARQUIVOS ---");
console.log("Diretório atual (__dirname):", __dirname);
try {
    const files = fs.readdirSync(__dirname);
    console.log("Conteúdo da raiz:", files);
    
    const publicPath = path.join(__dirname, 'public');
    if (fs.existsSync(publicPath)) {
        console.log("Conteúdo da pasta public:", fs.readdirSync(publicPath));
    } else {
        console.log("ERRO: Pasta 'public' não encontrada em:", publicPath);
    }
} catch (err) {
    console.log("Erro ao listar diretórios:", err.message);
}
console.log("---------------------------------------");

// Configuração do Socket.io permitindo conexões de qualquer origem (CORS)
const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

// Serve os arquivos estáticos de dentro da pasta 'public'
app.use(express.static(path.resolve(__dirname, 'public')));

// Rota principal: entrega o index.html unificado
app.get('/', (req, res) => {
    res.sendFile(path.resolve(__dirname, 'public', 'index.html'));
});

// Gerenciador de conexões do barramento Socket.io
let jogadorEsperando = null;

io.on('connection', (socket) => {
    console.log('Novo jogador conectado ao servidor:', socket.id);

    // Escuta o pedido de entrada em uma sala específica
socket.on('entrarNaSala', (dados) => {
        const salaId = dados.sala;
        
        // Memoriza o nome do jogador no próprio socket (o "crachá" dele)
        socket.nomeJogador = dados.nome || "Desconhecido";
        
        // Verifica quantas conexões já existem nesta sala
        const clientesNaSala = io.sockets.adapter.rooms.get(salaId);
        const numClientes = clientesNaSala ? clientesNaSala.size : 0;

        if (numClientes === 0) {
            // Primeira máquina a conectar assume a barra principal (Brancas)
            socket.join(salaId);
            socket.cor = 'w';
            socket.emit('statusPareamento', { mensagem: `Sala ${salaId} criada! Aguardando oponente...` });
        } else if (numClientes === 1) {
            // Segunda máquina a conectar assume a barra secundária (Pretas)
            socket.join(salaId);
            socket.cor = 'b';

            // Identifica quem é o Jogador 1 (que já estava na sala esperando)
            let idJogador1;
            for (const clientId of clientesNaSala) {
                idJogador1 = clientId; 
                break; // Pega o primeiro ID do conjunto
            }
            const socketJogador1 = io.sockets.sockets.get(idJogador1);
            
            // Cruzamento dos nomes
            const nomeJ1 = socketJogador1.nomeJogador;
            const nomeJ2 = socket.nomeJogador;

            // Envia o sinal de partida para a máquina 1, informando o nome da máquina 2
            socket.to(salaId).emit('inicioPartida', { 
                cor: 'w', 
                sala: salaId, 
                mensagem: 'Oponente conectado! Você joga com as Brancas.',
                nomeOponente: nomeJ2 
            });
            
            // Envia o sinal de partida para a máquina 2, informando o nome da máquina 1
            socket.emit('inicioPartida', { 
                cor: 'b', 
                sala: salaId, 
                mensagem: 'Conectado! Você joga com as Pretas.',
                nomeOponente: nomeJ1 
            });
        } else {
            socket.emit('erroSala', { mensagem: 'Esta sala já está cheia!' });
        }
    });

    // Recebe a jogada de um jogador e envia para o oponente na mesma sala
    socket.on('jogadaOponente', (dadosJogada) => {
        console.log(`DEBUG [Servidor Central]: Jogada retransmitida na sala [${socket.sala}]:`, dadosJogada);
        if (socket.sala) {
            socket.to(socket.sala).emit('jogadaOponente', dadosJogada);
        }
    });

    // Tratamento de desconexão
    socket.on('disconnect', () => {
        console.log('Jogador desconectou:', socket.id);
        if (jogadorEsperando === socket) {
            jogadorEsperando = null;
        } else if (socket.sala) {
            socket.to(socket.sala).emit('oponenteDesconectou', { mensagem: 'O seu oponente se desconectou.' });
        }
    });

// Retransmite o nome do jogador para o oponente conectado na mesma sala
    socket.on('trocarNome', (dados) => {
        if (socket.sala) {
            socket.to(socket.sala).emit('trocarNome', dados);
        }
    });
});

// Definição da porta do servidor (ajustável pelo ambiente de hospedagem Render)
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Servidor de Xadrez rodando na porta ${PORT}`);
});