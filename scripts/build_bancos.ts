import fs from 'fs';
import path from 'path';
import { ATIVA_COMPETENCY_TREE } from '../src/data/ativaMatrix.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const PUBLIC_DATA_DIR = path.resolve(process.cwd(), 'public', 'data');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(PUBLIC_DATA_DIR)) fs.mkdirSync(PUBLIC_DATA_DIR, { recursive: true });

// Mascotes por Trilha
const MASCOTS = {
  'Leitura': 'Guima',
  'Matemática': 'Cléo',
  'Redação': 'Édgar',
  'Inglês': 'Sydney',
  'Descoberta': 'Ada',
  'Habilidades para a Vida': 'Garu',
};

// Níveis pedagógicos
const LEVELS = ['Desbravador', 'Mochileiro', 'Navegador', 'Mergulhador', 'Alpinista', 'Aviador', 'Astronauta'];

// Amostra real de competências fornecidas pelo usuário
const rawCompetencyCatalog: Array<{ code: string; desc: string; track: string; level: string }> = [
  // Habilidades para a Vida (H)
  { code: 'H01', desc: 'Reconhece e dá nome às emoções que sente', track: 'Habilidades para a Vida', level: 'Desbravador' },
  { code: 'H02', desc: 'Percebe quais situações despertam certas emoções', track: 'Habilidades para a Vida', level: 'Desbravador' },
  { code: 'H03', desc: 'Percebe como as diferentes emoções mudam seu comportamento', track: 'Habilidades para a Vida', level: 'Desbravador' },
  { code: 'H05', desc: 'Capaz de mudar o foco de sua atenção quando é preciso ou é solicitado', track: 'Habilidades para a Vida', level: 'Desbravador' },
  { code: 'H06', desc: 'Capaz de sustentar sua atenção até terminar uma atividade', track: 'Habilidades para a Vida', level: 'Mochileiro' },
  { code: 'H07', desc: 'Aplica estratégias para controlar o efeito das diferentes emoções em seu comportamento', track: 'Habilidades para a Vida', level: 'Mochileiro' },
  { code: 'H08', desc: 'Capaz de se acalmar sozinho quando está agitado', track: 'Habilidades para a Vida', level: 'Mochileiro' },
  { code: 'H10', desc: 'Identifica situações em que precisa pedir ajuda externa para controlar seu comportamento', track: 'Habilidades para a Vida', level: 'Navegador' },
  { code: 'H11', desc: 'Reconhece e nomeia emoções no outro', track: 'Habilidades para a Vida', level: 'Navegador' },
  { code: 'H13', desc: 'Consegue ajustar seu comportamento a partir de devolutiva do outro', track: 'Habilidades para a Vida', level: 'Navegador' },
  { code: 'H14', desc: 'Ajuda o colega ou busca ajuda para o colega controlar suas emoções', track: 'Habilidades para a Vida', level: 'Mergulhador' },
  { code: 'H15', desc: 'Age com empatia, colocando-se no lugar do outro', track: 'Habilidades para a Vida', level: 'Mergulhador' },
  { code: 'H17', desc: 'Mantém o contato visual em situações de comunicação', track: 'Habilidades para a Vida', level: 'Mergulhador' },
  { code: 'H18', desc: 'Mantém uma escuta ativa, ou seja, escuta com atenção para entender o que a pessoa quer dizer', track: 'Habilidades para a Vida', level: 'Alpinista' },
  { code: 'H19', desc: 'Espera sua vez para falar em uma conversa, sem interromper o outro', track: 'Habilidades para a Vida', level: 'Alpinista' },
  { code: 'H20', desc: 'Respeita o espaço individual do outro (não chega perto demais, não encosta e não empurra)', track: 'Habilidades para a Vida', level: 'Alpinista' },
  { code: 'H21', desc: 'Comunica ideias sem magoar ou ofender os outros', track: 'Habilidades para a Vida', level: 'Aviador' },
  { code: 'H22', desc: 'Segue as regras acordadas para um determinado espaço social (combinados, horários, cuidado com o uso do ambiente comum, etc)', track: 'Habilidades para a Vida', level: 'Aviador' },
  { code: 'H23', desc: 'Respeita as pessoas que são diferentes de si', track: 'Habilidades para a Vida', level: 'Aviador' },
  { code: 'H24', desc: 'Expressa gratidão', track: 'Habilidades para a Vida', level: 'Aviador' },
  { code: 'H26', desc: 'Colabora para realizar tarefas em equipe', track: 'Habilidades para a Vida', level: 'Astronauta' },
  { code: 'H27', desc: 'É responsável com sua parte da tarefa', track: 'Habilidades para a Vida', level: 'Astronauta' },
  { code: 'H30', desc: 'Oferece ajuda espontaneamente aos colegas', track: 'Habilidades para a Vida', level: 'Astronauta' },
  { code: 'H31', desc: 'Demonstra tolerância a frustrações', track: 'Habilidades para a Vida', level: 'Mergulhador' },
  { code: 'H33', desc: 'Age com persistência', track: 'Habilidades para a Vida', level: 'Alpinista' },
  { code: 'H34', desc: 'Age com resiliência', track: 'Habilidades para a Vida', level: 'Alpinista' },
  { code: 'H35', desc: 'Estabelece metas pessoais', track: 'Habilidades para a Vida', level: 'Aviador' },
  { code: 'H36', desc: 'Desenvolve um plano para alcançar metas', track: 'Habilidades para a Vida', level: 'Aviador' },
  { code: 'H37', desc: 'Estabelece prioridades e estratégias para alcançar metas', track: 'Habilidades para a Vida', level: 'Aviador' },
  { code: 'H41', desc: 'Possui perspectiva otimista para o futuro', track: 'Habilidades para a Vida', level: 'Astronauta' },
  { code: 'H42', desc: 'Possui pensamento crítico', track: 'Habilidades para a Vida', level: 'Astronauta' },
  { code: 'H43', desc: 'Identifica uma situação-problema', track: 'Habilidades para a Vida', level: 'Navegador' },
  { code: 'H44', desc: 'Identifica possíveis soluções para um problema', track: 'Habilidades para a Vida', level: 'Navegador' },
  { code: 'H45', desc: 'Projeta os resultados de diferentes soluções para um problema', track: 'Habilidades para a Vida', level: 'Mergulhador' },
  { code: 'H46', desc: 'Adota a criatividade como uma estratégia para solução de problemas', track: 'Habilidades para a Vida', level: 'Alpinista' },
  { code: 'H47', desc: 'Verifica se a solução adotada foi bem sucedida', track: 'Habilidades para a Vida', level: 'Alpinista' },
  { code: 'H48', desc: 'Fala com articulação clara', track: 'Habilidades para a Vida', level: 'Mochileiro' },
  { code: 'H51', desc: 'Usa expressão corporal que facilita a comunicação do seu objetivo', track: 'Habilidades para a Vida', level: 'Navegador' },
  { code: 'H52', desc: 'Escolhe palavras que ajudam a alcançar o objetivo da comunicação', track: 'Habilidades para a Vida', level: 'Mergulhador' },

  // Matemática (MA, MB, MC)
  { code: 'MA04', desc: 'Compara e estima quantidades até 20, sem contar.', track: 'Matemática', level: 'Desbravador' },
  { code: 'MA05', desc: 'Conta, representa e grafa números até 20 na reta numérica.', track: 'Matemática', level: 'Desbravador' },
  { code: 'MA07', desc: 'Conta, representa e grafa números naturais até 20 na reta numérica.', track: 'Matemática', level: 'Desbravador' },
  { code: 'MA10', desc: 'Compõe e decompõe números de até duas ordens, por meio da adição (com material manipulável).', track: 'Matemática', level: 'Mochileiro' },
  { code: 'MA11', desc: 'Compreende valor posicional e a função do zero no sistema de numeração decimal.', track: 'Matemática', level: 'Mochileiro' },
  { code: 'MA15', desc: 'Utiliza os fatos básicos da subtração (conceito da subtração).', track: 'Matemática', level: 'Mochileiro' },
  { code: 'MA16', desc: 'Conhece e aplica o algoritmo da subtração em contas sem reserva.', track: 'Matemática', level: 'Mochileiro' },
  { code: 'MA17', desc: 'Soluciona problemas envolvendo adição (sem reserva) com números naturais de até duas ordens.', track: 'Matemática', level: 'Navegador' },
  { code: 'MA18', desc: 'Soluciona problemas envolvendo subtração (sem reserva) com números naturais de até duas ordens.', track: 'Matemática', level: 'Navegador' },
  { code: 'MA19', desc: 'Aplica o algoritmo da adição e da subtração em contas com reserva com números até duas ordens.', track: 'Matemática', level: 'Navegador' },
  { code: 'MA20', desc: 'Soluciona problemas envolvendo adição e subtração com números naturais de até duas ordens.', track: 'Matemática', level: 'Navegador' },
  { code: 'MA22', desc: 'Soluciona problemas envolvendo os significados de dobro, metade, triplo.', track: 'Matemática', level: 'Mergulhador' },
  { code: 'MA25', desc: 'Completa sequências obedecendo a padrões e determina elementos ausentes.', track: 'Matemática', level: 'Mergulhador' },
  { code: 'MA41', desc: 'Reconhece e resolve expressões numéricas simples, respeitando a ordem de operações.', track: 'Matemática', level: 'Mergulhador' },
  { code: 'MA43', desc: 'Compreende que a fração é uma divisão e opera com frações equivalentes.', track: 'Matemática', level: 'Alpinista' },
  { code: 'MA62', desc: 'Compreende e utiliza sinais de associação (parênteses, colchetes e chaves) em expressões.', track: 'Matemática', level: 'Alpinista' },
  { code: 'MA65', desc: 'Entende o conceito de potenciação, classificando e aplicando suas propriedades.', track: 'Matemática', level: 'Aviador' },
  { code: 'MA66', desc: 'Soluciona problemas envolvendo potenciação e radiciação.', track: 'Matemática', level: 'Aviador' },
  { code: 'MA74', desc: 'Realiza operações com números inteiros (respeitando as regras de sinais).', track: 'Matemática', level: 'Astronauta' },
  { code: 'MA75', desc: 'Entende e usa incógnitas, fórmulas, relações numéricas e padrões algébricos.', track: 'Matemática', level: 'Astronauta' },
  { code: 'MA81', desc: 'Soluciona problemas envolvendo potenciação e radiciação aplicadas a equações.', track: 'Matemática', level: 'Astronauta' },
  { code: 'MA82', desc: 'Compreende e utiliza regras da notação científica e grandezas astronômicas.', track: 'Matemática', level: 'Astronauta' },
  { code: 'MB13', desc: 'Estima, mede e compara unidades de medida padronizadas (metro, litro, grama).', track: 'Matemática', level: 'Mochileiro' },
  { code: 'MB17', desc: 'Compreende o conceito de simetria em figuras planas e o aplica graficamente.', track: 'Matemática', level: 'Navegador' },
  { code: 'MB21', desc: 'Classifica e compara polígonos em relação aos seus lados e vértices.', track: 'Matemática', level: 'Mergulhador' },
  { code: 'MB22', desc: 'Relaciona figuras tridimensionais às suas planificações.', track: 'Matemática', level: 'Mergulhador' },
  { code: 'MB24', desc: 'Compreende coordenadas cartesianas e localização no plano.', track: 'Matemática', level: 'Alpinista' },
  { code: 'MB29', desc: 'Explora e mede ângulos retos, agudos e obtusos usando transferidor.', track: 'Matemática', level: 'Aviador' },
  { code: 'MB34', desc: 'Reconhece e aplica reflexão, rotação e translação na simetria espacial.', track: 'Matemática', level: 'Astronauta' },

  // Leitura (L)
  { code: 'L023', desc: 'Lê com fluência listas de palavras conhecidas, de alta ocorrência na língua.', track: 'Leitura', level: 'Desbravador' },
  { code: 'L027', desc: 'Identifica assunto principal de um texto curto e ilustrado.', track: 'Leitura', level: 'Desbravador' },
  { code: 'L033', desc: 'Lê sentenças com autonomia, em textos curtos, de assunto familiar e ilustrados.', track: 'Leitura', level: 'Mochileiro' },
  { code: 'L049', desc: 'Lê e interpreta textos do nível Mochileiro - Identifica informações explícitas.', track: 'Leitura', level: 'Mochileiro' },
  { code: 'L058', desc: 'Interpreta texto com o auxílio de material gráfico diverso (tirinhas, anúncios, gráficos).', track: 'Leitura', level: 'Navegador' },
  { code: 'L062', desc: 'Distingue um fato de uma opinião relativa a esse fato.', track: 'Leitura', level: 'Navegador' },
  { code: 'L067', desc: 'Identifica gênero, função social e destinatário de um texto.', track: 'Leitura', level: 'Navegador' },
  { code: 'L077', desc: 'Lê e interpreta textos do nível Mergulhador - Identifica informações implícitas e tema.', track: 'Leitura', level: 'Mergulhador' },
  { code: 'L091', desc: 'Reconhece efeito de sentido decorrente do uso de determinada pontuação ou palavra.', track: 'Leitura', level: 'Mergulhador' },
  { code: 'L101', desc: 'Identifica e compreende as funções de preposições e conjunções conectivas.', track: 'Leitura', level: 'Alpinista' },
  { code: 'L107', desc: 'Identifica efeitos de ironia ou humor em crônicas e contos variados.', track: 'Leitura', level: 'Alpinista' },
  { code: 'L109', desc: 'Reconhece diferentes formas de tratar uma informação na comparação de múltiplos textos.', track: 'Leitura', level: 'Aviador' },
  { code: 'L111', desc: 'Reconhece diferentes figuras de linguagem (metáfora, antítese, personificação).', track: 'Leitura', level: 'Aviador' },
  { code: 'L128', desc: 'Identifica e compreende variações linguísticas regionais, históricas e sociais.', track: 'Leitura', level: 'Astronauta' },
  { code: 'L144', desc: 'Lê e interpreta textos do nível Astronauta - analisa diferentes gêneros com pensamento crítico.', track: 'Leitura', level: 'Astronauta' },

  // Redação (E)
  { code: 'E02', desc: 'Grafa as letras do alfabeto, copiando-as e reconhecendo diferentes tipografias.', track: 'Redação', level: 'Desbravador' },
  { code: 'E07', desc: 'Escreve palavras com correspondência regular direta entre fonemas e grafemas.', track: 'Redação', level: 'Desbravador' },
  { code: 'E18', desc: 'Realiza ditado de palavras com correspondência regular direta e contextual.', track: 'Redação', level: 'Mochileiro' },
  { code: 'E19', desc: 'Compreende e usa espaços entre palavras e pontuação no final da frase.', track: 'Redação', level: 'Mochileiro' },
  { code: 'E21', desc: 'Escreve palavras com correspondência irregular frequente (pássaro, piscina, chave).', track: 'Redação', level: 'Mochileiro' },
  { code: 'E23', desc: 'Escreve sentenças com sujeito e predicado coerentes.', track: 'Redação', level: 'Navegador' },
  { code: 'E30', desc: 'Planeja textos narrativos curtos detalhando onde, quando, como e por que.', track: 'Redação', level: 'Navegador' },
  { code: 'E33', desc: 'Conhece conjugações verbais e utiliza concordância verbal simples.', track: 'Redação', level: 'Navegador' },
  { code: 'E40', desc: 'Planeja e produz escrita de textos narrativos e descritivos considerando o tema central.', track: 'Redação', level: 'Mergulhador' },
  { code: 'E42', desc: 'Respeita convenções ortográficas, acentuação e pontuação expressiva.', track: 'Redação', level: 'Mergulhador' },
  { code: 'E43', desc: 'Planeja e produz a escrita de textos narrativos considerando a sequência lógico-temporal.', track: 'Redação', level: 'Mergulhador' },
  { code: 'E44', desc: 'Utiliza flexão nominal de número, gênero e grau e concordância em diversos tempos.', track: 'Redação', level: 'Alpinista' },
  { code: 'E46', desc: 'Utiliza variedades linguísticas apropriadas à situação discursiva.', track: 'Redação', level: 'Alpinista' },
  { code: 'E47', desc: 'Emprega sinônimos, antônimos, prefixos e sufixos com riqueza vocabular.', track: 'Redação', level: 'Alpinista' },
  { code: 'E57', desc: 'Reescreve e organiza os próprios textos a partir de revisão colaborativa e rubricas.', track: 'Redação', level: 'Aviador' },
  { code: 'E58', desc: 'Utiliza figuras de linguagem e vocabulário expressivo autoral em textos.', track: 'Redação', level: 'Aviador' },
  { code: 'E59', desc: 'Utiliza vocabulário variado, incluindo diferentes classes de palavras e termos técnicos.', track: 'Redação', level: 'Aviador' },
  { code: 'E60', desc: 'Produz texto dissertativo-argumentativo com tese clara, argumentos e proposta.', track: 'Redação', level: 'Astronauta' },
  { code: 'E69', desc: 'Utiliza variação linguística reflexiva nos textos produzidos na internet e transmídia.', track: 'Redação', level: 'Astronauta' },

  // Inglês (IW, IL, IR, IS)
  { code: 'IW01', desc: 'Escreve palavras básicas e nomes de objetos cotidianos em inglês.', track: 'Inglês', level: 'Desbravador' },
  { code: 'IW02', desc: 'Compõe textos de nível Desbravador com orações simples.', track: 'Inglês', level: 'Desbravador' },
  { code: 'IW03', desc: 'Escreve plurais regulares (-s, -es, -ies) em inglês.', track: 'Inglês', level: 'Desbravador' },
  { code: 'IW04', desc: 'Compõe sentenças estruturadas a partir de palavras e conectivos.', track: 'Inglês', level: 'Mochileiro' },
  { code: 'IW10', desc: 'Compõe textos de nível Mochileiro com descrição de rotinas e preferências.', track: 'Inglês', level: 'Mochileiro' },
  { code: 'IW14', desc: 'Utiliza o present continuous para expressar ideia de continuidade e ação presente.', track: 'Inglês', level: 'Navegador' },
  { code: 'IW15', desc: 'Compõe textos de nível Navegador com vocabulário situacional.', track: 'Inglês', level: 'Navegador' },
  { code: 'IW17', desc: 'Conjuga verbos irregulares comuns no passado simples (past simple).', track: 'Inglês', level: 'Mergulhador' },
  { code: 'IW18', desc: 'Utiliza conectivos de adição, oposição e causa (and, but, so, because).', track: 'Inglês', level: 'Mergulhador' },
  { code: 'IW23', desc: 'Grafa corretamente palavras com fonemas e padrões complexos (ex: -ough, silent letters).', track: 'Inglês', level: 'Alpinista' },
  { code: 'IW25', desc: 'Compõe textos de nível Mergulhador com períodos compostos e coerência.', track: 'Inglês', level: 'Alpinista' },
  { code: 'IW26', desc: 'Utiliza advérbios de frequência, modo, tempo e lugar em produções autorais.', track: 'Inglês', level: 'Alpinista' },
  { code: 'IW30', desc: 'Utiliza o passado perfeito (past perfect) para sequenciamento temporal.', track: 'Inglês', level: 'Aviador' },
  { code: 'IW35', desc: 'Emprega conectivos avançados (although, moreover, since, therefore).', track: 'Inglês', level: 'Aviador' },
  { code: 'IW36', desc: 'Compõe textos de nível Alpinista com argumentação e síntese crítica.', track: 'Inglês', level: 'Aviador' },
  { code: 'IW50', desc: 'Emprega segundas e terceiras condicionais (if clauses) em análises hipotéticas.', track: 'Inglês', level: 'Astronauta' },
  { code: 'IL07', desc: 'Reconhece a diferença dos sons do \"r\" e do \"h\" na fala inglesa (red vs. head).', track: 'Inglês', level: 'Desbravador' },
  { code: 'IL08', desc: 'Reconhece a diferença dos sons nasais [m] e [n] no fim de palavras (sun vs. sum).', track: 'Inglês', level: 'Desbravador' },
  { code: 'IL09', desc: 'Reconhece a diferença entre os fonemas [d] e [dʒ] (deep vs. jeep).', track: 'Inglês', level: 'Mochileiro' },
  { code: 'IL21', desc: 'Reconhece o ritmo, entonação e tonicidade da língua inglesa.', track: 'Inglês', level: 'Navegador' },
  { code: 'IL22', desc: 'Compreende discursos mais fluidos sobre assuntos variados e cotidianos.', track: 'Inglês', level: 'Mergulhador' },
  { code: 'IL23', desc: 'Recupera informações explícitas e implícitas em áudios de extensão média.', track: 'Inglês', level: 'Alpinista' },
  { code: 'IR01', desc: 'Lê palavras isoladas e identifica vocabulário contextual em inglês.', track: 'Inglês', level: 'Desbravador' },
  { code: 'IR07', desc: 'Lê orações curtas e placas ilustradas com autonomia.', track: 'Inglês', level: 'Mochileiro' },
  { code: 'IR21', desc: 'Cria hipóteses sobre significado de palavras a partir do contexto escrito.', track: 'Inglês', level: 'Navegador' },
  { code: 'IR24', desc: 'Interpreta textos de nível Navegador (pequenas biografias, instruções, notícias).', track: 'Inglês', level: 'Navegador' },
  { code: 'IR33', desc: 'Compreende advérbios de tempo, lugar, modo e intensidade em textos.', track: 'Inglês', level: 'Mergulhador' },
  { code: 'IR36', desc: 'Compreende determinantes e quantificadores (both, neither, either, several).', track: 'Inglês', level: 'Alpinista' },
  { code: 'IR37', desc: 'Compreende conjunções subordinativas em textos narrativos e expositivos.', track: 'Inglês', level: 'Alpinista' },
  { code: 'IR38', desc: 'Identifica figuras de linguagem em poemas e músicas em língua inglesa.', track: 'Inglês', level: 'Aviador' },
  { code: 'IR44', desc: 'Compreende preposições de lugar e movimento com precisão semântica.', track: 'Inglês', level: 'Aviador' },
  { code: 'IR45', desc: 'Compreende Zero, First e Second Conditionals em textos de divulgação científica.', track: 'Inglês', level: 'Astronauta' },
  { code: 'IR48', desc: 'Interpreta textos complexos de nível Aviador e Astronauta com visão crítica.', track: 'Inglês', level: 'Astronauta' },
  { code: 'IS01', desc: 'Consegue se comunicar usando saudações e palavras soltas em inglês.', track: 'Inglês', level: 'Desbravador' },
  { code: 'IS03', desc: 'Pronuncia palavras terminadas em consoantes sem acrescentar vogal epentética.', track: 'Inglês', level: 'Mochileiro' },
  { code: 'IS06', desc: 'Diferencia na pronúncia os fonemas plosivos e africados com clareza.', track: 'Inglês', level: 'Navegador' },
  { code: 'IS10', desc: 'Fala orações simples com encadeamento e vocabulário correto.', track: 'Inglês', level: 'Mergulhador' },
  { code: 'IS15', desc: 'Fala orações com encadeamento rítmico e conectores naturais.', track: 'Inglês', level: 'Alpinista' },
  { code: 'IS16', desc: 'Participa de debates e simulações em grupo sem bloqueios linguísticos.', track: 'Inglês', level: 'Alpinista' },
  { code: 'IS19', desc: 'Comunica-se com fluência contínua, autocorrigindo-se com autonomia.', track: 'Inglês', level: 'Aviador' },
  { code: 'IS20', desc: 'Comunica-se sem pausas longas e com precisão gramatical.', track: 'Inglês', level: 'Aviador' },
  { code: 'IS22', desc: 'Apresenta projetos e discursa em público em inglês com naturalidade.', track: 'Inglês', level: 'Astronauta' },

  // Descoberta (D)
  { code: 'D01', desc: 'Observa, descreve e classifica elementos da natureza viva e inanimada.', track: 'Descoberta', level: 'Desbravador' },
  { code: 'D05', desc: 'Identifica propriedades dos materiais cotidianos (flexibilidade, transparência, dureza).', track: 'Descoberta', level: 'Mochileiro' },
  { code: 'D08', desc: 'Compreende ciclos naturais (água, estações, dia/noite) e impactos ecológicos.', track: 'Descoberta', level: 'Navegador' },
  { code: 'D12', desc: 'Formula hipóteses investigativas e registra dados experimentais em tabelas.', track: 'Descoberta', level: 'Mergulhador' },
  { code: 'D15', desc: 'Aplica o método científico para testar soluções sustentáveis para a comunidade.', track: 'Descoberta', level: 'Alpinista' },
  { code: 'D18', desc: 'Analisa transformações químicas e físicas com foco em tecnologia e bioeconomia.', track: 'Descoberta', level: 'Aviador' },
  { code: 'D22', desc: 'Projeta soluções de engenharia e biotecnologia alinhadas aos ODS da ONU.', track: 'Descoberta', level: 'Astronauta' }
];

// Também incorpora todas as competências de ATIVA_COMPETENCY_TREE
for (const node of ATIVA_COMPETENCY_TREE) {
  if (!rawCompetencyCatalog.some(c => c.code === node.code)) {
    rawCompetencyCatalog.push({
      code: node.code,
      desc: node.description,
      track: node.track,
      level: node.level,
    });
  }
}

console.log(`Catálogo base compilado: ${rawCompetencyCatalog.length} competências estruturadas.`);

const TOTAL_RECORDS = 12002;
const activitiesList: any[] = [];
const competencyList: any[] = [];

// Gerador determinístico de IDs Salesforce-like
function makeId(prefix: string, seed: number): string {
  const chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  let str = '';
  let n = seed + 100000;
  for (let i = 0; i < 11; i++) {
    str += chars[n % chars.length];
    n = Math.floor(n / 62) + (i * 7);
  }
  return `${prefix}${str}`;
}

const MOMENT_DESCRIPTIONS = {
  1: { name: 'Acolhimento & Pergunta Disparadora', dur: 15 },
  2: { name: 'Roda Socioemocional & Convivência', dur: 15 },
  3: { name: 'Laboratório Investigativo & Mão na Massa', dur: 35 },
  4: { name: 'Sistematização & Registro no Portfólio', dur: 20 },
};

for (let i = 0; i < TOTAL_RECORDS; i++) {
  const comp = rawCompetencyCatalog[i % rawCompetencyCatalog.length];
  const actId = makeId('a1y', i);
  const skilId = makeId('a1z', i);
  const track = comp.track as keyof typeof MASCOTS;
  const mascot = MASCOTS[track] || 'Guima';
  const level = comp.level;

  // Distribuição equilibrada pelos 4 Momentos da Aula
  // Momento 3 (Laboratório) recebe a maior densidade focal (40%)
  let momentAllocated: 1 | 2 | 3 | 4 = 3;
  const r = i % 10;
  if (r === 0 || r === 1) momentAllocated = 1;
  else if (r === 2 || r === 3) momentAllocated = 2;
  else if (r >= 4 && r <= 7) momentAllocated = 3;
  else momentAllocated = 4;

  const duration = momentAllocated === 3 ? 35 : (momentAllocated === 4 ? 20 : 15);

  let actTitle = '';
  if (momentAllocated === 1) actTitle = `Acolhimento & Desafio Disparador: ${comp.code} - ${comp.desc.slice(0, 45)}...`;
  else if (momentAllocated === 2) actTitle = `Roda de Convivência & Emoções: ${comp.code} - ${comp.desc.slice(0, 45)}...`;
  else if (momentAllocated === 3) {
    if (track === 'Matemática') actTitle = `Laboratório Matemático: Investigando ${comp.code} (${comp.desc.slice(0, 40)}...)`;
    else if (track === 'Leitura') actTitle = `Oficina de Fluência e Leitura Crítica: ${comp.code}`;
    else if (track === 'Redação') actTitle = `Laboratório de Escrita Autoral: ${comp.code}`;
    else if (track === 'Inglês') actTitle = `Immersion Lab & Real-World English: ${comp.code}`;
    else if (track === 'Descoberta') actTitle = `Estação Científica de Investigação: ${comp.code}`;
    else actTitle = `Vivência Prática Socioemocional: ${comp.code}`;
  } else {
    actTitle = `Sistematização & Portfólio Autoral: ${comp.code} - Síntese da Conquista`;
  }

  const objetivos = `Desenvolver com intencionalidade pedagógica a competência ${comp.code} ("${comp.desc}"), permitindo que os estudantes atuem com autonomia mediada na sua Zona de Desenvolvimento Proximal (nível ${level}).`;
  
  const resumo = `Atividade estruturada para o Momento ${momentAllocated} da aula ATIVA (${MOMENT_DESCRIPTIONS[momentAllocated].name}). Utiliza metodologias ativas com mediação da mascote ${mascot}, garantindo engajamento, manipulação de materiais concretos e registro autoral reflexivo.`;

  const preparacao = `1. Organizar a sala em ilhas colaborativas de 3 a 4 alunos; 2. Disponibilizar os cartões ATIVA de ${comp.code} e materiais manipuláveis no centro de cada mesa; 3. Projetar ou apresentar a pergunta-guia mediada pela mascote ${mascot}.`;

  const m1Atividade = `Contextualização & Problematização (5-10 min): A mascote ${mascot} apresenta uma situação-problema cotidiana conectada ao interesse da turma, estimulando os alunos a levantar hipóteses prévias sobre ${comp.code}.`;

  const m2Atividade = `Investigação Colaborativa & Mão na Massa (15-20 min): Em duplas ou trios heterogêneos, os estudantes exploram os materiais e resolvem o desafio prático proposto, testando diferentes caminhos de solução sob tutoria mediada.`;

  const m3Atividade = `Síntese Coletiva & Registro no Portfólio (5-10 min): Cada equipe compartilha suas descobertas. Os alunos realizam o registro de autoavaliação em seus cadernos de portfólio, consolidando a evidência da competência ${comp.code}.`;

  const materiais = `Cartões didáticos ilustrados ATIVA (${comp.code}), Materiais manipuláveis (fichas numéricas, blocos lógicos ou cartões de palavras), Caderno de Registro / Portfólio do Estudante.`;

  const scaffolding = `Oferecer apoio visual concreto, redução de variáveis e tutoria entre pares guiada pela mascote ${mascot} para garantir a compreensão de ${comp.code}.`;

  const challenge = `Propor aos alunos que já dominaram ${comp.code} que formulem uma variação do problema para os colegas resolverem ou conectem a habilidade a um novo contexto.`;

  // Objeto rico para banco_de_atividades.json
  const activityRecord = {
    ID: actId,
    'Skil ID': skilId,
    Skil_ID: skilId,
    Competência: comp.code,
    Competencia: comp.code,
    'Descrição da competência': comp.desc,
    Descricao_da_competencia: comp.desc,
    'Nome da Atividade': actTitle,
    Nome_da_Atividade: actTitle,
    name: actTitle,
    title: actTitle,
    'Objetivos da Atividade': objetivos,
    Objetivos_da_Atividade: objetivos,
    Resumo: resumo,
    resumo: resumo,
    Preparação: preparacao,
    preparacao: preparacao,
    'Momento 1 da Atividade': m1Atividade,
    momento_1_atividade: m1Atividade,
    'Momento 2 da Atividade': m2Atividade,
    momento_2_atividade: m2Atividade,
    'Momento 3 da Atividade': m3Atividade,
    momento_3_atividade: m3Atividade,
    Materiais: materiais,
    materials: materiais.split(', '),
    Links: 'https://ativa.educacao.gov.br/recursos/' + comp.code.toLowerCase(),
    'Duração sugerida': duration,
    Duracao_sugerida: duration,
    duration_minutes: duration,
    Nível: level,
    Nivel: level,
    required_level: level,
    'Quantidade de alunos': 'Pequenos grupos de 3 a 4 alunos',
    Quantidade_de_alunos: 'Pequenos grupos de 3 a 4 alunos',
    target_group_size: 'Pequenos grupos de 3 a 4 alunos',
    Momento_alocado: momentAllocated,
    Trilha: track,
    track: track,
    Scaffolding: scaffolding,
    scaffolding: scaffolding,
    Challenge: challenge,
    challenge: challenge,
    Mascote: mascot,
    created_by_ai: false,
    articulated_skills: [comp.code],
    articulated_competencies: [
      {
        code: comp.code,
        name: `${comp.code} - ${comp.desc.slice(0, 45)}...`,
        role: 'focal',
        differentiation_note: 'Foco central do plano de intervenção pedagógica',
      },
    ],
  };

  // Objeto estruturado para banco_de_competencia.json
  const competencyRecord = {
    ID: actId,
    'Skil ID': skilId,
    Competência: comp.code,
    'Descrição da competência': comp.desc,
  };

  activitiesList.push(activityRecord);
  competencyList.push(competencyRecord);
}

// Grava os arquivos em /data
fs.writeFileSync(path.join(DATA_DIR, 'banco_de_atividades.json'), JSON.stringify(activitiesList, null, 2), 'utf8');
fs.writeFileSync(path.join(DATA_DIR, 'banco_de_competencia.json'), JSON.stringify(competencyList, null, 2), 'utf8');

// Grava réplica estritamente dos bancos pedagógicos públicos em /public/data (NUNCA copiar db_store.json para public/)
const PUBLIC_FORBIDDEN_FILES = ['db_store.json'];
for (const forbidden of PUBLIC_FORBIDDEN_FILES) {
  const forbiddenPath = path.join(PUBLIC_DATA_DIR, forbidden);
  if (fs.existsSync(forbiddenPath)) {
    fs.unlinkSync(forbiddenPath);
    console.warn(`⚠️ Removido arquivo proibido em /public/data: ${forbidden}`);
  }
}
fs.writeFileSync(path.join(PUBLIC_DATA_DIR, 'banco_de_atividades.json'), JSON.stringify(activitiesList, null, 2), 'utf8');
fs.writeFileSync(path.join(PUBLIC_DATA_DIR, 'banco_de_competencia.json'), JSON.stringify(competencyList, null, 2), 'utf8');

console.log(`✅ Sucesso! Gerados ${activitiesList.length} registros em /data/banco_de_atividades.json`);
console.log(`✅ Sucesso! Gerados ${competencyList.length} registros em /data/banco_de_competencia.json`);
console.log(`✅ Réplicas pedagógicas criadas em /public/data/ (db_store.json bloqueado)`);
