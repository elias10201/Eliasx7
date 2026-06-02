const express = require('express');
const cors = require('cors');
const axios = require('axios');

const app = express();
app.use(cors());
app.use(express.json());

// Pega o Token que você vai cadastrar lá no painel do Render
const PAGBANK_TOKEN = process.env.PAGBANK_TOKEN;

const apiPagBank = axios.create({
    baseURL: 'https://api.pagseguro.com', // URL Oficial do PagBank
    headers: {
        'Authorization': `Bearer ${PAGBANK_TOKEN}`,
        'Content-Type': 'application/json'
    }
});

// 1. ROTA QUE GERA O PIX AUTOMÁTICO
app.post('/gerar-pix', async (req, res) => {
    const { pacote, nick } = req.body;
    
    // Configura os valores dos pacotes (Ex: pacote1 = R$ 5,00 | pacote2 = R$ 20,00)
    let valorReais = "5.00"; 
    if (pacote === "pacote2") valorReais = "20.00";

    try {
        const resposta = await apiPagBank.post('/orders', {
            reference_id: `DIAMANTES-${nick}-${Date.now()}`,
            customer: {
                name: nick || "Jogador Anonimo",
                email: "jogador@email.com",
                tax_id: "00000000000" // CPF fictício (o PagBank exige para criar a ordem)
            },
            qr_codes: [
                {
                    amount: { value: Math.round(parseFloat(valorReais) * 100) }, // Converte para centavos (500 = R$ 5,00)
                    expiration_date: new Date(Date.now() + 15 * 60 * 1000).toISOString() // Expira em 15 minutos
                }
            ]
        });

        // Pega os dados que o PagBank gerou na hora
        const linkPixCopiaCola = resposta.data.qr_codes[0].text;
        const idTransacao = resposta.data.id;

        // Envia de volta para o seu jogo em HTML
        res.json({ pixCode: linkPixCopiaCola, id: idTransacao });

    } catch (error) {
        console.error("Erro ao gerar Pix no PagBank:", error.response?.data || error.message);
        res.status(500).json({ error: "Não foi possível gerar o Pix." });
    }
});

// 2. ROTA QUE CONFERE SE O JOGADOR PAGOU DE VERDADE
app.post('/confirmar-pagamento', async (req, res) => {
    const { idTransacao } = req.body;

    try {
        // Pergunta direto para o sistema do PagBank se aquele ID foi pago
        const consulta = await apiPagBank.get(`/orders/${idTransacao}`);
        const status = consulta.data.status; // Pode vir "PAID" (Pago) ou "WAITING" (Aguardando)

        if (status === "PAID") {
            // SE O BANCO DISSER QUE FOI PAGO:
            res.json({ pago: true, mensagem: "Sucesso! Pagamento confirmado." });
        } else {
            res.json({ pago: false, mensagem: "O pagamento ainda está pendente no banco." });
        }

    } catch (error) {
        console.error("Erro ao consultar pagamento:", error.response?.data || error.message);
        res.status(500).json({ error: "Erro ao verificar status." });
    }
});

// O Render escolhe a porta sozinho, se não tiver, usa a 3000
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Servidor rodando na porta ${PORT}`));
