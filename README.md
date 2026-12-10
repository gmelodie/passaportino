# passaportino

Extensão não oficial para Chrome/Edge que ajuda a agendar **o seu** primeiro passaporte italiano no Prenot@mi.
Sem vínculo com o consulado. Versão 0.2: testada contra um portal simulado que reproduz o que vimos em três segundas reais (23/11, 30/11 e 07/12/2026) e em dois ensaios na renovação.

## Instalar
1. Clone este repositório numa pasta que você não vá apagar.
2. Abra `chrome://extensions`, ligue o **Modo do desenvolvedor** e clique em **Carregar sem compactação**.
3. Escolha a pasta `passaportino`. A página **Meus dados** abre sozinha: preencha e salve.

## No dia
1. Às 15:30, faça login. O login cai em poucas horas, então não entre mais cedo.
2. No e-mail, deixe aberta a busca `in:anywhere "OTP Code"` e arquive os códigos antigos. A caixa de entrada com abas pode esconder o e-mail novo.
3. Deixe **uma aba só** no Prenot@mi, na lista **Prenota**. Com 4 abas, em 07/12, só uma recebeu o formulário e o pedido de código travou.
4. A contagem vai até 16:00:03. Antes disso o site responde "lotado". Na hora, clique em **Abrir o formulário** no painel. É o mesmo pedido do botão Prenota, sem recarregar a lista, que leva minutos para carregar no pico.
5. Se der "lotado", o botão libera de novo depois de 4 s (12 s depois das 16:04). Com mais pressa, a sessão cai.
6. No formulário, clique em **Envie um novo código**: o site só manda o código quando você pede. O que ficou laranja é com você.
7. Clique em Avançar e depois em OK no aviso do navegador. No calendário, a extensão destaca a seta do mês, o dia e o horário com mais vagas. Em São Paulo o sistema não permite cancelar.

## O que o site faz no pico
- O servidor chega a levar 2 a 3 minutos para mandar o formulário. Espere: um pedido novo provavelmente entra na mesma fila.
- O jQuery do site às vezes não carrega. Sem ele as listas ficam vazias e o botão do código não faz nada. A extensão carrega o jQuery do próprio site de novo.
- As listas (tipo de reserva, estado civil, cor dos olhos) chegam segundos depois, e o site apaga a escolha quando elas chegam. A extensão preenche de novo. Se a lista não chegar em 6 s, ela usa os códigos que o site usou em 01/12.
- A sessão cai no meio do pico. A extensão avisa; faça login de novo e volte pelo botão.
- O formulário de São Paulo tem um anexo só: salve em Meus dados um PDF com identidade e comprovante de residência, até 1 MB.
- No calendário, o primeiro horário da lista é onde todos clicam. Se aparecer "Erro!", outra pessoa pegou o horário: a extensão destaca outro.

Só quer mapear as telas? Deixe o gravador ligado, abra o formulário e **não envie**.

## O que ela não faz, de propósito
Não clica, não envia, não recarrega, não tenta de novo sozinha, não consulta vagas, não pede o código, não resolve captcha,
não lê o e-mail, não guarda a senha e não disfarça automação. Preencher por script ainda pode ser detectado: o risco de bloqueio é menor, não zero.
Para só ter a contagem e os destaques, desligue o preenchimento em **Meus dados**.

## Código
| Arquivo | Função |
|---|---|
| `src/dom.js` | seletores e leitura do portal (mexa aqui se o site mudar) |
| `src/match.js` | pergunta → resposta, pelo texto |
| `src/schedule.js` | cálculo da próxima abertura |
| `src/recorder.js` | grava a estrutura das telas, com dados ocultados |
| `src/content.js` | painel, preenchimento e destaques |
| `src/page.js` | roda no mundo da página e carrega de novo o jQuery do site, se faltar |
| `src/background.js` | avisos antes da abertura |
| `src/options.*` | página Meus dados |

Testes: `pip install playwright && playwright install chromium && python test/test_extension.py`

Os seletores vieram da leitura de projetos públicos (tito, botPrenotami, prenotami-booker, SlotRadar) e das gravações das tentativas reais. Nenhum código foi copiado.
