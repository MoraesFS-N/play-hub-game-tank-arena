# Tank Arena

Treino local 3D contra cinco bots. Vence quem fizer dez abates ou liderar após cinco minutos. O disparo remove a proteção inicial. Após uma destruição, o tanque retorna em quatro segundos. Não há persistência, salas online ou envio de resultados.

Com Node 22.13+ e Git, inicialize o SDK com `git submodule update --init`, rode `npm ci` e `npm run dev`. Abra a URL local em um navegador com WebGL 2. O manifesto v1 mantém dois participantes de plataforma por compatibilidade e os bots pertencem apenas à simulação local. No iframe local, a inicialização exige o handshake v1 da mesma origem com playerId practice. O portal controla a tela cheia e a saída. A simulação não usa credenciais da API.

WASD ou setas dirigem, mouse aponta, clique ou espaço dispara e P pausa. Na tela de toque, arraste à esquerda para dirigir e à direita para mirar e atirar. Tela cheia depende do navegador. Modelos e terreno são gerados no código com Three.js.

Execute `npm run lint`, `npm run format:check`, `npm test` e `npm run build`. O workflow de build na main precisa do secret SDK_READ_TOKEN de leitura do SDK.

O placar pode ser recolhido. Um abate vale um ponto e empates compartilham a posição. A barra marca os 1,5 s de recarga. Os tanques aceleram e freiam progressivamente, com velocidade máxima de 8 unidades/s para o jogador e 6 para bots.

A colisão do casco acompanha o giro das esteiras e considera as bordas das coberturas. As marcas no terreno duram até oito segundos. Poeira, recuo, clarão e fumaça são efeitos visuais locais.
