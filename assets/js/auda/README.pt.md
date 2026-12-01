# Auda

[English](README.md)

Auda é uma linguagem pequena com um computador próprio. Ela roda no navegador, dentro de uma máquina simulada com memória, processador, cache, tela e teclado. Você digita uma linha e vê o que o computador faz com ela.

Esta página explica a linguagem, a máquina e o código. Também serve de curso. A [parte 6](#6-exercícios) tem exercícios com o resultado que deve aparecer.

**Experimente.** Abra o terminal em [augustodamasceno.org/pt](https://augustodamasceno.org/pt/) e digite `auda`.

1. [Primeiros passos](#1-primeiros-passos)
2. [A linguagem](#2-a-linguagem)
3. [Do texto às instruções](#3-do-texto-às-instruções)
4. [A memória](#4-a-memória)
5. [O hardware](#5-o-hardware)
6. [Exercícios](#6-exercícios)
7. [Diferenças para um computador real](#7-diferenças-para-um-computador-real)
8. [O código](#8-o-código)

## 1. Primeiros passos

Digite código depois do `>` e aperte Enter. O Auda mostra o valor de cada expressão.

```auda
> 2 * (3 + 4)
14
> x = 10
> x / 4
2.5
```

Uma linha com `{`, `(` ou `[` aberto continua na linha seguinte. Uma linha vazia cancela. Você também pode colar várias linhas de uma vez.

Estas palavras são comandos quando estão sozinhas na linha.

| Comando    | O que faz                                                      |
|------------|----------------------------------------------------------------|
| `help`     | Mostra exemplos                                                |
| `step`     | Liga e desliga o passo a passo. Enter roda uma instrução       |
| `hardware` | Liga e desliga a simulação de hardware                         |
| `save`     | Salva o estado da máquina em um arquivo JSON                   |
| `load`     | Carrega um estado de um arquivo JSON                           |
| `load apps` | Lista programas para carregar, do simples ao complexo         |
| `load snake` | Carrega um programa da lista pelo nome                       |
| `reset`    | Limpa a memória                                                |
| `clear`    | Limpa a tela                                                   |
| `exit`     | Fecha o Auda                                                   |

O lado direito da tela tem nove abas.

| Aba      | O que mostra                                                          |
|----------|-----------------------------------------------------------------------|
| Hardware | Memória de programa, pipeline, registradores, cache, RAM e ULA        |
| Pipeline | Cada instrução, ciclo a ciclo, e o previsor de desvio                 |
| Código   | Texto, tokens e instruções                                            |
| Bits     | Os 64 bits de uma célula da memória                                   |
| ULA      | Um somador de 8 bits feito de portas lógicas                          |
| Cache    | O formato da cache e o custo da mesma linha em outras                 |
| Páginas  | Memória virtual, faltas de página e a TLB                             |
| Tela     | 16 × 16 pixels, o teclado e as interrupções                           |
| Núcleos  | Dois programas ao mesmo tempo na mesma memória                        |

**Voltar um ciclo** desfaz o último ciclo da simulação de hardware. Funciona várias vezes seguidas.

### Apps

`load apps`, ou o menu **Apps** ao lado de **Carregar**, lista programas prontos. Eles vão do simples ao complexo. Carregar um limpa a memória, mostra o código dele e roda.

| App         | O que ensina                                             |
|-------------|----------------------------------------------------------|
| `hello`     | Texto e variáveis                                        |
| `table`     | Laço                                                     |
| `fizzbuzz`  | Condições                                                |
| `fibonacci` | Lista                                                    |
| `factorial` | Recursão e a stack                                       |
| `primes`    | Lista de bools e laços um dentro do outro                |
| `sort`      | Função que muda uma lista                                |
| `hanoi`     | Recursão dupla                                           |
| `colors`    | Pixels                                                   |
| `timer`     | Interrupção do relógio                                   |
| `ball`      | Movimento com `wait`                                     |
| `life`      | Duas listas que trocam de lugar                          |
| `snake`     | Um jogo com a interrupção da tecla, um anel e a tela como memória |

Para jogar `snake`, carregue e aperte espaço. As setas viram a cobra, e há botões abaixo da tela. **Parar** termina o jogo.

Os programas que usam a tela abrem a aba **Tela** e desligam o passo a passo e a simulação de hardware. Você pode ligar de novo no meio do programa.

## 2. A linguagem

### Valores

| Tipo       | Exemplos                        | Observações                                       |
|------------|---------------------------------|---------------------------------------------------|
| `number`   | `3`, `2.5`, `1e3`, `0xFF`, `0b101` | Ponto flutuante de 64 bits (IEEE 754). Não tem infinito nem NaN |
| `text`     | `"oi"`                          | UTF-8. Os escapes são `\n`, `\t`, `\"` e `\\`    |
| `bool`     | `true`, `false`                 |                                                   |
| `nil`      | `nil`                           | Nenhum valor. O Auda não mostra                   |
| `list`     | `[1, "a", [2, 3]]`              | Itens de qualquer tipo, contando do 0             |
| `function` | `f(x) = x + 1`                  | Um valor como os outros. Pode ser argumento       |

O `#` começa um comentário. Uma linha nova ou um `;` termina um comando.

### Operadores

Do primeiro a ser feito até o último.

| Operadores                       | Observações                                             |
|----------------------------------|---------------------------------------------------------|
| `f(x)`  `l[i]`                   | Chamada e índice                                        |
| `^`                              | Potência. Agrupa da direita, então `2 ^ 3 ^ 2` é 512    |
| `-x`                             | `-2 ^ 2` é -4                                           |
| `*`  `/`  `%`                    | `%` fica com o sinal do lado direito, então `-7 % 3` é 2 |
| `+`  `-`                         | `+` também junta dois textos                            |
| `==` `!=` `<` `<=` `>` `>=`      | Maior e menor só funcionam com números                  |
| `not`                            | `not 1 == 2` é verdadeiro                               |
| `and`                            | Não olha o lado direito quando o esquerdo é falso       |
| `or`                             | Não olha o lado direito quando o esquerdo é verdadeiro  |

O Auda nunca converte tipos sozinho. `"a" + 1` é um erro. `"a" + str(1)` é um texto. Condições precisam de `true` ou `false`, e um número não serve.

Dois textos são iguais quando têm os mesmos caracteres. Duas listas só são iguais quando são a mesma lista.

```auda
> "a" == "a"
true
> [1, 2] == [1, 2]
false
```

Uma variável não guarda a lista. Guarda um ponteiro para ela. Duas variáveis podem apontar para a mesma.

```auda
> a = [1, 2]
> b = a
> b[0] = 9
> a
[9, 2]
```

### Condições e laços

`if` com `then` e `else` é uma expressão. Ele tem um valor. `if` com `{ }` é um comando.

```auda
> x = 7
> y = if x > 5 then "grande" else "pequeno"
> y
"grande"
> if x % 2 == 0 { print("par") } else { print("ímpar") }
ímpar
```

`for` conta de um número até outro, incluindo os dois. O limite é calculado uma vez só. `break` sai do laço e `continue` vai para a próxima volta.

```auda
> for i = 1 to 3 { print(i * i) }
1
4
9
> n = 20
> while n > 2 { n = n / 2 }
> n
1.25
```

### Funções

O corpo é uma expressão ou um bloco. O bloco precisa de `return` para devolver um valor.

```auda
> f(x) = x ^ 2 + 1
> f(3)
10
> fat(n) = if n < 2 then 1 else n * fat(n - 1)
> fat(5)
120
> duas(f, x) = f(f(x))
> inc(x) = x + 1
> duas(inc, 5)
7
> soma(n) = {
…   s = 0
…   for i = 1 to n { s = s + i }
…   return s
… }
> soma(100)
5050
```

Um nome que recebe valor dentro da função é local dela. A função lê as variáveis de fora, mas não consegue mudar nenhuma. Para mudar algo de fora, use uma lista.

```auda
> c = [0]
> conta() = { c[0] = c[0] + 1 }
> conta()
> conta()
> c
[2]
```

Funções só podem ser criadas no nível de fora, nunca dentro de um bloco ou de outra função.

### Funções prontas

| Função | O que faz |
|---|---|
| `print(v)` | Mostra um valor |
| `len(v)` | Número de itens de uma lista ou de caracteres de um texto |
| `push(l, v)` | Põe um item no fim de uma lista |
| `str(v)`, `type(v)` | O valor como texto e o nome do tipo dele |
| `sqrt abs floor round ln exp sin cos` | Contas com um número |
| `min(a, b)`, `max(a, b)` | Contas com dois números. `pi` também vem pronto |
| `ieee754(x, 32)` | Os bits de um número, em 32 ou 64 bits |
| `memget(addr)` | Lê uma célula da memória |
| `memset(addr, v)` | Grava qualquer valor em qualquer célula da memória |
| `swap(addr, v)` | Grava um valor e devolve o antigo, em uma instrução só |
| `pixel(x, y, c)` | Pinta um pixel, com uma cor de 0 a 7 |
| `key()` | Código da tecla apertada, ou 0 |
| `wait(ms)` | Espera de 0 a 10000 milissegundos |
| `every(n, f)` | Chama `f` a cada `n` instruções. `every(0, nil)` para |
| `onkey(f)` | Chama `f` quando uma tecla é apertada. `onkey(nil)` para |
| `gc()` | Libera o que está sem uso na heap e devolve o número de bytes |

### Limites

Uma linha para depois de 1.000.000 de instruções ou de 500 linhas de saída. Sem a simulação de hardware, para também depois de 3 segundos. O `wait` recomeça as contagens de instruções e de tempo. Um erro nunca quebra a máquina. A linha para, a stack é esvaziada e as variáveis ficam com o que tinham.

## 3. Do texto às instruções

Um computador não executa texto. O Auda transforma o texto em etapas.

```text
texto → tokens → árvore → nomes → otimizador → instruções → bytes → carga → CPU
```

Veja `x = 2 * (3 + 4)`.

1. **Tokens.** O texto é cortado em pedaços. Aqui são `x` `=` `2` `*` `(` `3` `+` `4` `)`.
2. **Árvore.** O parser descobre a estrutura. Os parênteses somem, porque o formato da árvore já diz o que vem primeiro.

   ```text
        x =
         │
         *
        ╱ ╲
       2   +
          ╱ ╲
         3   4
   ```
3. **Instruções.** O gerador percorre a árvore de baixo para cima. Os operandos vêm antes da operação.

   ```text
   0  PUSH 2
   1  PUSH 3
   2  PUSH 4
   3  ADD
   4  MUL
   5  STORE x
   6  END
   ```

A aba **Código** tem um botão para cada etapa, do texto até a CPU. O número no botão diz o tamanho do que a etapa fez. A árvore fica abaixo, com o nó da instrução atual marcado. **Salvar imagem** salva a árvore em SVG, PNG, JPG, WebP ou PDF.

### Nomes e tipos

Antes de gerar as instruções, o Auda decide o que é cada nome. A etapa **Nomes** mostra uma tabela para `main` e uma para cada função.

| O que é | Onde fica |
|---|---|
| global, função | Memória estática, achada pelo nome quando a linha roda |
| argumento, local | Frame da chamada, a uma distância fixa do FP |
| constante | Dentro do código, como `pi` |
| pronta | Parte da máquina, como `print` |

Os tipos são conferidos só quando a linha roda. Nessa etapa a árvore mostra os tipos que já se conhecem. Em `1 + true` o Auda avisa que a linha vai parar com erro se rodar.

### Otimizador

O otimizador trabalha na árvore. Ele começa desligado. Marque **Otimizar as próximas linhas** na etapa **Otimizador** para usar. Ele faz três coisas.

- Calcula o que só tem constantes. `2 * (3 + 4)` vira `14`.
- Escolhe o lado de uma condição que nunca muda, como `1 < 2`.
- Tira o que nunca roda, como o que vem depois de um `return`.

O resultado do programa é o mesmo. O que daria erro continua como está, para o erro ser igual. `1 / 0` não é calculado antes.

### Bytes

O montador troca cada instrução por 8 bytes.

| Bytes | O que têm |
|---|---|
| 0 | Operação |
| 1 | Tipo do valor, ou número de argumentos |
| 2 e 3 | Sem uso |
| 4 a 7 | Operando, com o byte mais importante primeiro |

Um número com casas decimais não cabe no operando. Ele vai para uma tabela, e o operando diz a posição. Textos e nomes também ficam em tabelas.

O montador passa duas vezes pelo código. Na primeira acha o endereço de cada rótulo. Na segunda preenche os saltos. Um salto guarda a distância até o começo do código, então o código funciona em qualquer endereço.

A máquina guarda as instruções já decodificadas e não lê estes bytes. Eles mostram como a linha ficaria na memória.

### Carga

A linha vai para a memória de programa, em `0x10000`. Este é o ponto de entrada. Funções, textos e variáveis vão para a memória estática quando a instrução de cada um roda. A etapa **Carga** mostra o endereço de cada parte. Só existe um arquivo, então não há linker.

### Uma máquina de pilha

As instruções do Auda não citam registradores. Cada operação tira os operandos do topo da stack e deixa o resultado lá.

| Instrução   | Stack depois dela |
|-------------|-------------------|
| `PUSH 2`    | 2                 |
| `PUSH 3`    | 2 3               |
| `PUSH 4`    | 2 3 4             |
| `ADD`       | 2 7               |
| `MUL`       | 14                |
| `STORE x`   | vazia             |

A máquina virtual do Java, o WebAssembly e o CPython também funcionam assim.

### Todas as instruções

| Instrução | O que faz |
|---|---|
| `PUSH v`, `TEXT t` | Põe na stack um valor ou um ponteiro para um texto do código |
| `POP`, `DUP` | Tira o topo ou copia o topo |
| `LOAD x`, `STORE x` | Lê e grava uma variável global |
| `LOCAL x`, `SETLOCAL x` | Lê e grava um argumento ou uma variável local |
| `ADD SUB MUL DIV MOD POW` | Contas com os dois valores do topo |
| `EQ NE LT LE GT GE` | Comparações. Deixam `true` ou `false` |
| `NEG`, `NOT`, `BOOL` | Menos, negação e o teste de que um valor é bool |
| `JUMP n` | Vai para a instrução `n` |
| `JUMPF n` | Tira um valor. Se for falso, vai para `n` |
| `AND n`, `OR n` | Pulam o lado direito quando o esquerdo já decide |
| `LIST n`, `INDEX`, `SETIDX` | Cria uma lista de `n` itens, lê um item, grava um item |
| `DEF f` | Põe uma função na memória estática |
| `CALL n`, `RET` | Chama com `n` argumentos e volta |
| `ENTER n` | Abre espaço para `n` variáveis locais |
| `NATIVE f` | Roda uma função pronta |
| `SHOW` | Mostra o topo e tira da stack |
| `END` | Fim da linha |

Não existe instrução para `for`, `while` ou `if`. Eles viram saltos. Este é o `for i = 1 to 3 { i }`.

```text
 0  PUSH 1
 1  STORE i       i = 1
 2  PUSH 3        o limite fica na stack
 3  DUP
 4  LOAD i
 5  GE            limite >= i?
 6  JUMPF 14      se não, sai
 7  LOAD i
 8  SHOW          o corpo
 9  LOAD i
10  PUSH 1
11  ADD
12  STORE i       i = i + 1
13  JUMP 3
14  POP           tira o limite
15  END
```

## 4. A memória

A memória é feita de células de 8 bytes. Cada uma tem um endereço, sempre múltiplo de 8.

| Área           | De        | Até       | Tamanho | O que tem                                     |
|----------------|-----------|-----------|---------|-----------------------------------------------|
| Estática       | `0x1000`  | `0x3000`  | 8 KB    | Variáveis globais, textos do código e funções |
| Dispositivos   | `0x3000`  | `0x4000`  | 4 KB    | Tela, teclado e interrupções                  |
| Heap           | `0x4000`  | `0x8000`  | 16 KB   | Listas e textos criados durante a execução    |
| Stack          | `0x8000`  | `0x10000` | 32 KB   | Operandos e chamadas de função                |
| Linha que roda | `0x10000` |           |         | Instruções da linha atual                     |

Cada área termina logo antes do endereço em **Até**. Os exemplos com endereços começam com a memória vazia, então digite `reset` antes deles.

### Estática

Só cresce. Cada variável nova usa uma célula. Uma função usa uma célula de cabeçalho e uma para cada instrução. Um texto usa um cabeçalho com o tamanho e mais os bytes, 8 em cada célula. O mesmo texto no código é guardado uma vez só.

### Stack

Cresce para baixo, de `0xFFF8` para endereços menores. Uma chamada cria um **quadro**. Esta é a stack no momento mais fundo de `fat(3)`, com `fat(n) = if n < 2 then 1 else n * fat(n - 1)`.

| Endereço | O que é             | Valor                |
|----------|---------------------|----------------------|
| `0xFFF8` | chamada de fat      | → `0x1000`           |
| `0xFFF0` | argumento n         | 3                    |
| `0xFFE8` | ponto de retorno    | main, 3              |
| `0xFFE0` | quadro anterior     | main                 |
| `0xFFD8` | operando            | 3, espera o `*`      |
| `0xFFD0` | chamada de fat      | → `0x1000`           |
| `0xFFC8` | argumento n         | 2                    |
| `0xFFC0` | ponto de retorno    | fat, 12              |
| `0xFFB8` | quadro anterior     | `0xFFF0`             |
| `0xFFB0` | operando            | 2, espera o `*`      |
| `0xFFA8` | chamada de fat      | → `0x1000`           |
| `0xFFA0` | argumento n         | 1                    |
| `0xFF98` | ponto de retorno    | fat, 12              |
| `0xFF90` | quadro anterior     | `0xFFC8`             |
| `0xFF88` | operando            | 1                    |
| `0xFF80` | operando            | 2                    |

Cada chamada tem seu próprio `n`. Por isso a recursão funciona. As variáveis locais vêm depois do quadro anterior. Uma recursão sem fim enche os 32 KB.

```auda
> f(n) = f(n + 1)
> f(0)
! A stack está cheia.
```

### Heap

Uma lista tem dois blocos. Um tem o tamanho e um ponteiro, e o outro tem os itens. Quando falta espaço, o Auda cria um bloco de itens com o dobro do tamanho e copia o antigo. O bloco antigo continua na memória, sem uso.

```auda
> l = [1, 2, 3]
> push(l, 4)
> push(l, 5)
> gc()
32
```

O primeiro bloco tinha espaço para 4 itens. O quinto criou um bloco para 8, e `gc()` liberou os 32 bytes do antigo.

O **coletor de lixo** parte das globais e da stack e segue todos os ponteiros. O que ele não alcança está livre. Ele roda sozinho quando a heap não tem espaço. Ele não move blocos, então o espaço livre pode ficar dividido em pedaços pequenos demais.

### A memória não tem tipos

`memget` e `memset` chegam a qualquer endereço. Uma variável é só um nome para uma célula.

```auda
> x = 1
> memset(0x1000, 99)
> x
99
```

O `memset` também pode estragar coisas. Aqui ele grava por cima do `ADD` de uma função.

```auda
> k(x) = x + 1
> memset(0x1018, 5)
> k(1)
! A instrução em 0x1018 foi sobrescrita pelo memset.
```

O Auda só descobre o estrago quando usa a célula. Um processador real executaria o que estivesse lá, e muitos ataques funcionam assim. Os exercícios têm um com o ponto de retorno de uma função.

### Bits

Um número tem 64 bits em IEEE 754, com 1 de sinal, 11 de expoente e 52 de fração. A aba **Bits** mostra qualquer célula, e você pode trocar os bits de um número. `ieee754` mostra os bits como texto.

```auda
> ieee754(-2.5, 32)
"1 10000000 01000000000000000000000"
> 0.1 + 0.2
0.30000000000000004
> 0.1 + 0.2 == 0.3
false
```

0,1 não tem forma exata na base 2, do mesmo jeito que 1/3 não tem na base 10.

## 5. O hardware

Ligue a **Simulação de hardware**. Agora cada linha roda ciclo por ciclo.

### Pipeline

O processador tem três estágios. Enquanto uma instrução executa, a próxima é decodificada e a seguinte é buscada. Este é o `1 + 2`.

```text
ciclo     1234567890123456
PUSH 1    FDEEEEEE
PUSH 2     FDdddddE
ADD         FfffffDEEEE
SHOW              FDdddEE
END                FfffDdE
```

`F` é busca (fetch), `D` é decodificação e `E` é execução. Letra minúscula espera. A aba **Pipeline** desenha este gráfico.

A execução leva um ciclo para cada acesso à memória e para cada conta da ULA. O `ADD` leva 4, dois para ler os operandos, um para somar e um para gravar o resultado. O primeiro `PUSH` leva 6 por causa de um miss na cache.

| Registrador | O que tem                                       |
|-------------|-------------------------------------------------|
| `PC`        | Endereço da próxima instrução a buscar          |
| `IR`        | Instrução na decodificação                      |
| `SP`        | Endereço do topo da stack                       |
| `FP`        | Endereço dos argumentos da função atual         |
| `AR`        | Último endereço de memória                      |
| `A`, `B`    | Entradas da ULA                                 |
| `R`         | Resultado da ULA ou valor que veio da memória   |

### Previsão de desvio

Um salto é um problema para o pipeline. O processador busca a próxima instrução antes de saber qual é. Então ele aposta. Uma aposta errada joga fora o que foi buscado.

Cada `if`, laço, `and` e `or` tem um contador de 0 a 3. Com 2 ou 3, a aposta é que vai desviar. Cada resultado muda o contador em um. `for i = 1 to 10 { }` leva 231 ciclos com o previsor e 251 sem ele.

### Cache

A RAM é lenta. A cache guarda cópias das últimas linhas usadas. Ela começa com 8 linhas de 8 células, e cada linha da RAM só pode ficar em um lugar.

```text
lugar = (endereço / bytes de uma linha) % número de conjuntos
```

- **Hit.** A célula está lá. Leva 1 ciclo.
- **Miss.** A linha inteira vem da RAM. Com 8 células, é 1 ciclo do miss e 4 para trazer a linha.
- **Write back.** Uma gravação muda só a cache. A linha vai para a RAM quando sai, e isso leva mais 4 ciclos.
- **Vias.** Com 2 vias, uma linha tem dois lugares possíveis. Sai a que está há mais tempo sem uso.

Linhas de 4 células levam 3 ciclos e linhas de 16 levam 6. As instruções têm um caminho próprio, e os dispositivos nunca são copiados.

### Memória virtual

Ligue na aba **Páginas**. A memória é cortada em páginas de 1024 bytes, e só 6 cabem na RAM.

```text
página = endereço / 1024        deslocamento = endereço % 1024
```

A **TLB** guarda as 4 últimas traduções. Procurar uma página que não está nela custa 2 ciclos. Uma página fora da RAM é uma **falta de página** e custa mais 6. `x = 1` leva 16 ciclos sem memória virtual e 32 com ela, porque a stack e a memória estática causam uma falta de página cada.

### Dispositivos

Dispositivos são endereços de memória. Pintar é gravar, e ver o teclado é ler.

| Endereço             | O que é                                                |
|----------------------|--------------------------------------------------------|
| `0x3000` a `0x37F8`  | 256 pixels, linha por linha                            |
| `0x3800`             | Código da tecla apertada                               |
| `0x3808`             | Instruções entre duas interrupções do relógio          |
| `0x3810`             | Função da interrupção do relógio                       |
| `0x3818`             | Função da interrupção da tecla                         |
| `0x3820` a `0x3FF8`  | Livre. A trava dos dois núcleos usa `0x3F00`           |

O pixel `(x, y)` fica em `0x3000 + 8 * (16 * y + x)`.

```auda
> pixel(8, 8, 2)
> memget(0x3000 + 8 * (16 * 8 + 8))
2
```

### Interrupções

`key()` pergunta se há uma tecla. Isso é polling. Uma **interrupção** é o contrário. O dispositivo chama o programa. O processador guarda onde está, roda a função e volta. Um toque rápido espera a função dele, então `key()` ainda tem o código da tecla lá.

```auda
> c = [0]
> tique() = { c[0] = c[0] + 1 }
> every(100, tique)
> for i = 1 to 100 { }
> every(0, nil)
> c
[9]
```

O laço tem cerca de 900 instruções, então o relógio chama `tique` 9 vezes. Uma interrupção não interrompe outra. Uma função que falha tem a interrupção desligada.

### Dois núcleos

A aba **Núcleos** roda dois programas na mesma memória. Cada núcleo tem sua cache e metade da stack. Uma linha pode estar nas duas caches enquanto eles só leem. Antes de um núcleo gravar, o outro perde a cópia. Se a cópia tinha mudado, ela vai antes para a RAM.

| Exemplo               | O que acontece                                                             |
|-----------------------|----------------------------------------------------------------------------|
| Condição de corrida   | Cada núcleo soma 1 dez vezes. O total é 10, e devia ser 20. Os dois leem `n` antes de um deles gravar |
| Com trava             | `swap` lê e grava em uma instrução só. Só um núcleo entra. O total é 20    |
| Falso compartilhamento | Cada núcleo usa seu item, mas os dois ficam na mesma linha da cache. A linha vai e volta |

## 6. Exercícios

Digite `reset` antes de cada um. Os números são para a configuração inicial do Auda, uma cache de 8 linhas, 8 células e 1 via, sem memória virtual. Os ciclos aparecem na aba **Hardware**.

**1. A ordem das contas.** Ligue o passo a passo. Rode `2 + 3 * 4` e depois `(2 + 3) * 4`. As duas têm 7 instruções. Quais trocam de lugar?

**2. Ponteiros.** Rode `a = [1, 2]; b = a; c = [1, 2]`. Olhe a memória estática. Quais variáveis têm o mesmo valor? Diga antes de rodar quanto dão `a == b` e `a == c`.

**3. A stack de uma recursão.** Crie `fib(n) = if n < 2 then n else fib(n - 1) + fib(n - 2)`. Rode `fib(5)` no passo a passo e acompanhe os quadros. Depois compare o pico da stack em `fib(5)` e em `fib(10)`. Ele cresce pouco. O que cresce muito?

**4. Lixo.** Rode `t = ""` e `for i = 1 to 20 { t = t + "a" }`. Olhe a heap e conte os textos sem uso. Rode `gc()`. De onde eles vieram?

**5. O ponto de retorno.** Uma função pode destruir o próprio quadro.

```auda
> f(n) = { memset(0xFFF0, 42); return n }
> f(1)
42
> g(n) = { memset(0xFFE8, 1); return n }
> g(1)
! A memória em 0xFFE8 está corrompida.
```

Use a tabela da stack da parte 4 para descobrir o que cada `memset` sobrescreveu. Por que a primeira devolve 42?

**6. Ponto flutuante.** Rode `x = 1`. Clique no endereço dela e troque bits na aba **Bits** até chegar em 2, 0,5 e -1. Depois explique por que `0.5 + 0.25 == 0.75` é verdadeiro e `0.1 + 0.2 == 0.3` é falso.

**7. Um desvio cruel.** Rode estas linhas com a simulação de hardware e olhe o previsor.

| Linha                                            | Apostas certas |
|--------------------------------------------------|----------------|
| `for i = 1 to 40 { if i > 20 { } else { } }`     | 77 de 81       |
| `for i = 1 to 40 { if i % 4 == 0 { } else { } }` | 69 de 81       |
| `for i = 1 to 40 { if i % 2 == 0 { } else { } }` | 40 de 81       |

Na última, o `if` troca de lado a cada volta. Acompanhe o contador dele e explique por que erra as 40 vezes.

**8. O custo de um miss.** Rode `l = []; for i = 1 to 128 { push(l, i) }; s = 0` sem o hardware. Ligue a simulação e rode as linhas abaixo. Teste 1 e 4 vias na aba **Cache**. Desligue e ligue a simulação antes de cada linha, para a cache começar vazia.

| Linha                                                          | 1 via       | 4 vias     |
|----------------------------------------------------------------|-------------|------------|
| `for i = 0 to 63 { s = s + l[i] }`                             | 160 misses  | 12 misses  |
| `for r = 0 to 7 { for c = 0 to 15 { s = s + l[r * 16 + c] } }` | 318 misses  | 20 misses  |
| `for c = 0 to 15 { for r = 0 to 7 { s = s + l[r * 16 + c] } }` | 402 misses  | 131 misses |

As duas últimas somam os mesmos 128 números. Uma vai por linhas e a outra por colunas. Por que a ordem importa tanto? E por que uma via erra tanto em todas?

**9. A TLB.** Ligue a memória virtual e rode `for i = 1 to 10 { }`. Leva 247 ciclos contra 231. Por que só 16 a mais, se são 170 acessos à memória?

**10. O somador.** Na aba **ULA**, some 1 a 255. Acompanhe o vai um. Depois subtraia e veja como B invertido e um vai um de 1 fazem uma subtração.

**11. Condição de corrida.** Na aba **Núcleos**, rode a corrida com a velocidade em 1 por segundo. Ache o momento em que os dois núcleos têm o mesmo `n`.

**12. Falso compartilhamento.** Na aba **Núcleos**, escreva isto em **Antes**.

```text
l = [0, 0, 0, 0, 0, 0, 0, 0, 0]
inc(at) = { for i = 1 to 20 { l[at] = l[at] + 1 } }
```

Rode `inc(0)` no núcleo 1. No núcleo 2, rode `inc(1)` e depois `inc(8)`. Os dois programas fazem o mesmo trabalho, mas o primeiro par termina no ciclo 1997 e o segundo no ciclo 1773. Que distância dois itens precisam ter para sair da mesma linha?

**13. Teclado.** Rode isto, selecione a tela na aba **Tela** e aperte teclas. Espaço termina.

```auda
> p = [0]
> anda() = {
…   pixel(p[0], 8, 0)
…   p[0] = (p[0] + 1) % 16
…   pixel(p[0], 8, 2)
… }
> onkey(anda)
```

```text
while key() != 32 { wait(20) }
```

Mude `anda` para as setas escolherem a direção. Os códigos são 37 para a esquerda e 39 para a direita.

**14. A cobrinha.** Rode `load snake` e leia o código. Ache onde o jogo olha os pixels para saber no que a cobra bateu. Depois faça a cobra atravessar as paredes em vez de morrer. Só precisa mudar `ahead`. Cole a nova depois de **Parar**, rode `play()` e selecione a tela.

## 7. Diferenças para um computador real

- Uma célula guarda o tipo do valor. Uma memória real só tem bits, e o programa decide o que eles significam.
- Toda conta da ULA leva 1 ciclo. Em um processador real, uma divisão leva bem mais que uma soma.
- O coletor de lixo conta como 1 ciclo.
- São 3 estágios. Os processadores de hoje têm de 10 a 20, rodam várias instruções ao mesmo tempo e mudam a ordem delas.
- Há um nível de cache. Os computadores costumam ter três.
- A RAM está a 4 ciclos. Em um computador real, está a centenas.
- A memória virtual só conta o tempo. Os valores não saem do lugar.
- As instruções nunca dão miss. Elas têm um caminho próprio, sempre pronto.

## 8. O código

Módulos de JavaScript puro, sem bibliotecas e sem etapa de build.

| Arquivo | O que faz |
|---|---|
| [compiler.js](compiler.js) | Tokens, parser e gerador de instruções |
| [machine.js](machine.js) | Memória, instruções, coletor de lixo, dispositivos e interrupções |
| [cpu.js](cpu.js) | Pipeline. Transforma o trabalho de cada instrução em ciclos |
| [cache.js](cache.js) | Cache de dados e as regras para dois núcleos |
| [predictor.js](predictor.js) | Previsor de desvio |
| [mmu.js](mmu.js) | Páginas, quadros e TLB |
| [timeline.js](timeline.js) | Voltar um ciclo |
| [state.js](state.js) | Salva e carrega a máquina como JSON |
| [ui.js](ui.js) | Console, tabelas da memória e botões |
| [apps.js](apps.js) | Programas do `load apps` |
| [tabs.js](tabs.js), [menu.js](menu.js), [dom.js](dom.js) | Abas, o menu de apps e funções para criar elementos |
| [hardware.js](hardware.js), [chart.js](chart.js), [source.js](source.js), [tree.js](tree.js) | Abas Hardware, Pipeline e Código, e a árvore |
| [nodes.js](nodes.js) | Funções comuns para andar pela árvore |
| [names.js](names.js) | Nomes, escopos e tipos conhecidos |
| [optimizer.js](optimizer.js) | Otimizador da árvore |
| [assembler.js](assembler.js) | Instruções para bytes |
| [picture.js](picture.js) | Imagem da árvore em cada formato |
| [bits.js](bits.js), [adder.js](adder.js), [caches.js](caches.js) | Abas Bits, ULA e Cache |
| [pages.js](pages.js), [devices.js](devices.js), [cores.js](cores.js) | Abas Páginas, Tela e Núcleos |

O HTML está em [`_includes/auda.html`](../../../_includes/auda.html), o estilo em [`home.css`](../../css/pages/home.css) e os textos em [`i18n.yml`](../../../_data/i18n.yml).

Leia nesta ordem. `compiler.js` e `machine.js` são a linguagem inteira. `cpu.js` e `cache.js` acrescentam o tempo. Os outros arquivos mostram o que esses quatro fazem.

Três ideias explicam quase todo o código.

- **A máquina não conhece o hardware.** Ela roda uma instrução em `step()`. Quando `trace` é uma lista, a máquina anota nela cada acesso à memória e cada conta da ULA. O processador lê a lista e dá um ciclo a cada item.
- **Voltar é rodar de novo.** A linha do tempo guarda cópias do mundo de tempos em tempos. Para voltar um ciclo, ela pega a cópia anterior e repete os ciclos, com as mesmas teclas.
- **O arquivo salvo tem código-fonte, sem instruções.** Ao carregar, o Auda compila de novo e confere cada ponteiro. Um arquivo alterado à mão não consegue deixar a máquina em um estado impossível.

A máquina funciona sem a tela. Abra o console do navegador no site e teste isto.

```js
const { Machine } = await import('/assets/js/auda/machine.js');
const m = new Machine();
m.load('for i = 1 to 3 { i * i }');
m.run();
m.output;    // ['1', '4', '9']
```

## Licença

[BSD-2-Clause](../../LICENSE).
