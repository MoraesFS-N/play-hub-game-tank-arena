# Tank Arena

Combate 3D todos contra todos para duas a seis pessoas. Vence quem fizer dez abates, liderar após cinco minutos ou for o último participante restante. Se houver empate na liderança ao fim do tempo, o primeiro lugar é compartilhado. O treino independente tem cinco bots e roda localmente.

Com Node 22.13+ e Git, inicialize o SDK com `git submodule update --init`, rode `npm ci` e `npm run dev`. Abra a URL local em um navegador com WebGL 2.

## Partida online

O portal abre a partida em um iframe da mesma origem. O handshake v1 do SDK entrega o ID da partida, o índice do jogador e o ingresso. No ambiente local, o portal também pode abrir o treino com `playerId: practice`. O portal controla a tela cheia e a saída de jogos incorporados.

O jogo solicita um token descartável via `POST /api/tank-arena/game/{matchId}/socket-ticket` com o cabeçalho `X-Game-Ticket` e o token CSRF da sessão. Envia o token descartável como primeira mensagem WebSocket. Em seguida, envia direção, mira e disparo com uma sequência crescente, a 20 Hz. A API calcula a simulação, transmite o estado autorizado a 30 Hz e fornece somente os campos de placar dos adversários ocultos.

Ao perder o foco, o navegador cancela a entrada. Em caso de desconexão, o relógio continua e o jogo tenta obter um novo token para retomar do estado atual. A API elimina o participante após 20 segundos de desconexão. Ao fim, o cliente exibe a posição, os abates e as mortes. Use **Voltar à sala** para organizar a revanche.

## Controles

WASD ou setas dirigem, mouse aponta e clique ou espaço dispara. Na tela de toque, arraste à esquerda para dirigir e à direita para mirar e atirar. P pausa o treino. Modelos e terreno são gerados no código com Three.js.

O placar pode ser recolhido. A barra marca os 1,5 s de recarga. Um tanque destruído reaparece após quatro segundos com dois segundos de proteção, interrompida pelo disparo. Poeira, recuo, clarão e fumaça são efeitos de apresentação.

## Verificações

Execute `npm run lint`, `npm run format:check`, `npm test` e `npm run build`. O workflow de build na main precisa do secret `SDK_READ_TOKEN` de leitura do SDK.

Na arena, o clique direito e o botão central não acionam comandos do navegador. Perder o foco ou alternar a tela cheia limpa os controles. Solte e pressione a tecla novamente para retomar o movimento.

## Apresentação da Serraria

A câmera aérea acompanha a velocidade, com orientação fixa. A suspensão visual usa a variação de velocidade para inclinar o casco e a torre, mantendo a mira independente do giro do casco. A simulação e as colisões continuam no plano original. A preferência de movimento reduzido do sistema desativa a inclinação, a antecipação da câmera e as faíscas, além de reduzir recuo e poeira.

O solo gera cor, relevo e rugosidade na inicialização a partir de sementes fixas. As pilhas de madeira ocupam o espaço das coberturas existentes. As faíscas usam um lote de até 96 instâncias. A resolução interna é limitada a 2,6 milhões de pixels.

### Clima, controles e desempenho

Escolha céu limpo, chuva ou neblina antes de iniciar o treino. No multiplayer o identificador da partida determina o mesmo clima para todos, inclusive após reconexão. Chuva e gelo também afetam a tração. Os testes de colisão e de linha de visão continuam independentes dele.

O botão de alto-falante controla motores, disparos e explosões. O navegador precisa da primeira interação para liberar o áudio. Só os veículos e eventos disponíveis ao cliente produzem sons. O modo de movimento reduzido também desliga vento e gotas animadas.

As esteiras consideram deslocamento e giro do casco. A destruição usa camadas de fumaça e fragmentos com gravidade. Sob carga persistente, o jogo reduz a resolução interna e a quantidade de gotas e partículas. A recuperação exige uma janela mais longa de quadros rápidos.

No treino, os bots procuram caminhos curtos até pontos fora da linha de tiro durante a recarga e voltam ao confronto quando podem disparar.

### Terreno e materiais

A malha tem amostras a cada 0,5 unidade. A mira, o apoio do casco, os rastros e os marcadores usam os mesmos triângulos do terreno. O relevo inicial afeta a velocidade nas subidas. As bases das coberturas permanecem planas e as ondulações não bloqueiam projéteis. A câmera de apresentação só aparece antes do treino.

O solo e a pintura procedurais continuam disponíveis durante o carregamento dos mapas locais. Usamos [Grass Path 2](https://polyhaven.com/a/grass_path_2) para a cor e as normais do terreno e [Rusty Metal 02](https://polyhaven.com/a/rusty_metal_02) para as normais e a rugosidade da blindagem. Os quatro JPEGs de 1K em `public/textures` são [CC0 do Poly Haven](https://polyhaven.com/license). A fonte Barlow Condensed é distribuída com sua licença OFL em `public/barlow-license.txt`.

Uma luz pontual compartilhada ilumina superfícies próximas ao disparo ou impacto mais intenso. Fumaça, poeira e clarões reutilizam partículas. O modo de movimento reduzido desativa a luz de explosão e a oscilação da câmera de abertura.

### Mapas e marcas de combate

No treino, selecione o mapa antes de iniciar. No multiplayer, o servidor define o índice `field` no início e o envia em cada snapshot. Clientes atualizados usam a Serraria se o servidor antigo omitir esse campo. Atualize o portal antes da API para manter as coberturas sincronizadas.

| Índice | Mapa | Cobertura |
| --- | --- | --- |
| 0 | Serraria | Toras e contêineres |
| 1 | Zona Zero | Ruínas entre avenidas asfaltadas |
| 2 | Fronteira | Fortificações no deserto |
| 3 | Inverno Vermelho | Abrigos congelados, gelo e nevasca |

Os retângulos sólidos de `src/fields.json` usam centro x/z, largura w e profundidade d. A cópia da API é `src/main/resources/tank-fields.json`. Mantenha a ordem e as dimensões idênticas. Os destroços ficam fora da área de circulação.

Cada treino começa com a malha limpa. Esteiras compactam até 0,085 unidade e impactos deixam crateras e marcas de queimadura até o fim da sessão. A deformação usa a mesma superfície da suspensão. Os limites, tiros e colisões são planos. A sujeira varia com a distância e o mapa. Vegetação, pássaros, sombras e poeira são efeitos locais. No online só o próprio veículo deixa sulcos, e só os eventos recebidos geram crateras. Recarregar a página limpa o histórico visual.

### Garagem e combate

Alterne entre seis interpretações visuais de blindados antes do treino ou na contagem online. A preferência fica neste navegador e cada jogador vê sua própria personalização. Os modelos compartilham dimensões físicas e recarga por munição. A mira indica a fração recarregada e o painel destaca perda de blindagem e abates.

O impulso do canhão usa a direção de tiro e uma carga fixa. Subidas reduzem a velocidade em até 32%. Chuva e gelo reduzem a aceleração e a frenagem. A inclinação considera o relevo inicial. As rodas acompanham também as crateras visuais. Cada projétil pode ricochetear uma vez em uma face de cobertura com componente normal inferior a 0,4. Cercas leves internas, mudas e caixas são decoração destrutível local. O perímetro e as coberturas sólidas permanecem fixos.

### Combate tático

No treino, arraste a cena para girar a câmera e clique no modelo para comparar classes. Atlas e Lince são médios, Volga e Dragão leves, Kestrel e Neve pesados. O primeiro comando trava a classe. Os leves ganham 2 m/s e recebem 5 de dano extra por tiro. Os pesados perdem 2 m/s e recebem 5 a menos.

- Q ou botão de munição alterna entre normal (25 frontal, 35 lateral, 48 traseiro, recarga 1,5 s) e perfurante (42 em qualquer face, 2 s), antes do ajuste de classe.
- Frente, lado e traseira afetam respectivamente recarga, manobra e velocidade por 4 s. Os kits nos cantos recuperam até 40 pontos e removem avarias. Reaparecem após 25 s.
- E ou botão de fumaça cria cobertura visual por 5 s, com intervalo de 20 s. A fumaça permite disparos e visão a curta distância.
- O radar respeita visibilidade. A câmera acompanha o autor da eliminação quando visível. O painel registra sequências e estatísticas pessoais.

Fogo, lama, reflexos aproximados, painéis quebrados e torres projetadas são efeitos locais. O ciclo de luz e intensidade atmosférica preserva o clima base da partida.

Na partida, fumaça e clarões perdem opacidade sobre o próprio tanque vivo. A mira do mouse pisca ao receber um novo acerto confirmado. Para testar, dispare enquanto ativa a fumaça e confira a silhueta durante o recuo. Uma eliminação de terceiros não deve interromper a câmera de retorno.

### Camuflagem

Na garagem, escolha Original, Mata, Deserto, Ártica, Urbana ou Basalto. O navegador guarda a pintura em `tank-camo`, separada do modelo em `tank-paint`. Durante a contagem online a seleção também fica disponível. É uma preferência visual local, sem transmissão aos demais jogadores. Os seis conjuntos de placas e acessórios preservam a geometria de colisão.

O casco e o cenário usam o mesmo teste de profundidade. O cano encurta visualmente ao encostar em cobertura sólida. A câmera acompanha mais de perto os limites laterais em telas estreitas. No treino a câmera aérea mostra os veículos conforme a geometria do cenário, exceto quando ocultos por fumaça. No modo online a API decide quais adversários estão visíveis. Para conferir, percorra a borda sul da Serraria com o tanque vivo, ative a fumaça e verifique o retorno após uma eliminação.

### Acabamento dos blindados

O desgaste usa uma textura procedural compartilhada e fixa no veículo. O shader do jogador destaca arestas expostas sem marcar as diagonais internas das placas. As camuflagens Mata, Deserto e Ártica têm contornos irregulares. Urbana e Basalto mantêm o padrão digital. As bolsas acompanham o casco, enquanto a lona e os ramos da pintura Mata giram com a torre. Os acessórios são visuais e não participam das colisões.

### Visibilidade e efeitos

No treino, a visibilidade é decidida antes da interpolação. Um adversário oculto deixa de imprimir esteiras e o próximo trecho começa na posição em que reaparecer. Marcas anteriores desbotam em oito segundos. O casco local permanece ativo enquanto o jogador estiver vivo.

Elos, rede, antena, carga, fumaça de aceleração e amassados são visuais. Os faróis locais acompanham a iluminação. Vegetação, bandeiras, poças e ruínas compõem os cenários. Os reflexos aproximam a luz do céu. O efeito de refração prioriza um pulso por vez e respeita movimento reduzido. Até 160 fragmentos ficam em cena com substituição dos mais antigos.
Em renderização por software, a garagem redesenha sob interação e o jogo reduz a resolução e as sombras.

As esteiras usam sapatas instanciadas com pino, borracha e bordas metálicas. A máscara de impressão no solo é gerada localmente e descartada ao trocar de mapa.

### Acabamento dos veículos e do terreno

Cada lado da transmissão acumula o deslocamento da esteira e gira a roda dentada de acordo com o passo dos elos. As dez rodas usam molas amortecidas independentes. O cano recua no eixo local da torre. A placa traseira identifica o veículo por posição na partida, com letras de esquadrão decorativas. A partida continua individual.

Os sulcos e as marcas na estrada alteram as texturas de cor e relevo. A grama alta aparece fora das vias. Árvores pequenas caem conforme a velocidade do tanque ou o ângulo do disparo visível. A queda é local e não bloqueia projéteis. Serraria e Inverno Vermelho simulam feixes de luz com planos translúcidos alinhados ao sol na borda da mata.

### Bordas da tela e visibilidade

O marcador acompanha o centro da carcaça e fica dentro da janela enquanto o veículo cruza a borda. O radar de treino e a API consideram as laterais do círculo de colisão até 24 unidades, mantendo o bloqueio pela fumaça e pela cobertura completa. A distância maior preserva a linha de visão central.

Para validar, passe um adversário pelas quatro bordas em paisagem e retrato. Na Serraria, posicione o observador em (4.8, -9) e o alvo em (2.5, 9). Verifique a lateral exposta, a ocultação com fumaça em (4, 0) e o retorno após a dissipação. Em (-2, 9) o alvo sai do radar e da projeção online. No treino a câmera ainda pode mostrar a parte visível acima do obstáculo.

### Painel do blindado

O painel mostra velocidade em km/h, blindagem, tempo de recarga e abates. A silhueta sinaliza falha na esteira, no motor ou na torre. Em telas estreitas, o modelo dá lugar à velocidade. A confirmação de tiro usa o aumento dos contadores de acertos e dano do jogador. O valor representa a perda efetiva de vida entre duas atualizações. O aviso de impacto recebido tem seu próprio temporizador. Mensagens repetidas e o primeiro estado ao reconectar não geram novos acertos.
