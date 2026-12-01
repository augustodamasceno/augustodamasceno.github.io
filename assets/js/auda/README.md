# Auda

[Português](README.pt.md)

Auda is a small language with its own computer. It runs in the browser, inside a simulated machine with memory, a processor, a cache, a screen and a keyboard. You type a line and watch what the computer does with it.

This page explains the language, the machine and the code. It also works as a course. [Part 6](#6-exercises) has exercises with the results you should see.

**Try it.** Open the terminal on [augustodamasceno.org](https://augustodamasceno.org/) and type `auda`.

1. [First steps](#1-first-steps)
2. [The language](#2-the-language)
3. [From text to instructions](#3-from-text-to-instructions)
4. [The memory](#4-the-memory)
5. [The hardware](#5-the-hardware)
6. [Exercises](#6-exercises)
7. [Where it differs from a real computer](#7-where-it-differs-from-a-real-computer)
8. [The code](#8-the-code)

## 1. First steps

Type code after `>` and press Enter. Auda shows the value of each expression.

```auda
> 2 * (3 + 4)
14
> x = 10
> x / 4
2.5
```

A line with an open `{`, `(` or `[` goes on in the next line. An empty line cancels it. You can also paste many lines at once.

These words are commands when they are alone in a line.

| Command    | What it does                                             |
|------------|----------------------------------------------------------|
| `help`     | Shows examples                                           |
| `step`     | Turns step by step on and off. Enter runs one instruction |
| `hardware` | Turns the hardware simulation on and off                 |
| `save`     | Saves the state of the machine in a JSON file            |
| `load`     | Loads a state from a JSON file                           |
| `load apps` | Lists programs to load, from simple to complex          |
| `load snake` | Loads a program of the list by name                    |
| `reset`    | Clears the memory                                        |
| `clear`    | Clears the screen                                        |
| `exit`     | Closes Auda                                              |

The right side of the screen has nine tabs.

| Tab      | What it shows                                                     |
|----------|-------------------------------------------------------------------|
| Hardware | Program memory, pipeline, registers, cache, RAM and ALU           |
| Pipeline | Each instruction, cycle by cycle, and the branch predictor        |
| Code     | Text, tokens and instructions                                     |
| Bits     | The 64 bits of one memory cell                                    |
| ALU      | An 8-bit adder made of logic gates                                |
| Cache    | The shape of the cache and the cost of the same line in other ones |
| Pages    | Virtual memory, page faults and the TLB                           |
| Screen   | 16 × 16 pixels, the keyboard and the interrupts                   |
| Cores    | Two programs at the same time on the same memory                  |

**Back one cycle** undoes the last cycle of the hardware simulation. It works many times in a row.

### Apps

`load apps`, or the **Apps** menu next to **Load**, lists programs ready to run. They go from simple to complex. Loading one clears the memory, shows its code and runs it.

| App         | What it teaches                                          |
|-------------|----------------------------------------------------------|
| `hello`     | Text and variables                                       |
| `table`     | Loop                                                     |
| `fizzbuzz`  | Conditions                                               |
| `fibonacci` | List                                                     |
| `factorial` | Recursion and the stack                                  |
| `primes`    | List of bools and nested loops                           |
| `sort`      | Function that changes a list                             |
| `hanoi`     | Double recursion                                         |
| `colors`    | Pixels                                                   |
| `timer`     | Clock interrupt                                          |
| `ball`      | Movement with `wait`                                     |
| `life`      | Two lists that change places                             |
| `snake`     | A game with the key interrupt, a ring and the screen as memory |

To play `snake`, load it and press Space. The arrows turn the snake, and there are buttons below the screen. **Stop** ends the game.

The programs that use the screen open the **Screen** tab and turn off step by step and the hardware simulation. You can turn them on again in the middle of the program.

## 2. The language

### Values

| Type       | Examples                        | Notes                                             |
|------------|---------------------------------|---------------------------------------------------|
| `number`   | `3`, `2.5`, `1e3`, `0xFF`, `0b101` | 64-bit floating point (IEEE 754). No infinity, no NaN |
| `text`     | `"hello"`                       | UTF-8. Escapes are `\n`, `\t`, `\"` and `\\`     |
| `bool`     | `true`, `false`                 |                                                   |
| `nil`      | `nil`                           | No value. Auda does not show it                   |
| `list`     | `[1, "a", [2, 3]]`              | Items of any type, counting from 0                |
| `function` | `f(x) = x + 1`                  | A value like the others. It can be an argument    |

A `#` starts a comment. A new line or a `;` ends a statement.

### Operators

From the first to be done to the last.

| Operators                        | Notes                                                |
|----------------------------------|------------------------------------------------------|
| `f(x)`  `l[i]`                   | Call and index                                       |
| `^`                              | Power. Groups from the right, so `2 ^ 3 ^ 2` is 512  |
| `-x`                             | `-2 ^ 2` is -4                                       |
| `*`  `/`  `%`                    | `%` takes the sign of the right side, so `-7 % 3` is 2 |
| `+`  `-`                         | `+` also joins two texts                             |
| `==` `!=` `<` `<=` `>` `>=`      | Order only works with numbers                        |
| `not`                            | `not 1 == 2` is true                                 |
| `and`                            | Does not look at the right side when the left is false |
| `or`                             | Does not look at the right side when the left is true |

Auda never converts types by itself. `"a" + 1` is an error. `"a" + str(1)` is a text. Conditions need `true` or `false`, not a number.

Two texts are equal when they have the same characters. Two lists are equal only when they are the same list.

```auda
> "a" == "a"
true
> [1, 2] == [1, 2]
false
```

A variable does not hold a list. It holds a pointer to it. Two variables may point to the same one.

```auda
> a = [1, 2]
> b = a
> b[0] = 9
> a
[9, 2]
```

### Conditions and loops

`if` with `then` and `else` is an expression. It has a value. `if` with `{ }` is a statement.

```auda
> x = 7
> y = if x > 5 then "big" else "small"
> y
"big"
> if x % 2 == 0 { print("even") } else { print("odd") }
odd
```

`for` counts from one number to another, with both included. It computes the limit only once. `break` leaves a loop and `continue` goes to the next turn.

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

### Functions

The body is an expression or a block. A block needs `return` to give a value back.

```auda
> f(x) = x ^ 2 + 1
> f(3)
10
> fat(n) = if n < 2 then 1 else n * fat(n - 1)
> fat(5)
120
> twice(f, x) = f(f(x))
> inc(x) = x + 1
> twice(inc, 5)
7
> sum(n) = {
…   s = 0
…   for i = 1 to n { s = s + i }
…   return s
… }
> sum(100)
5050
```

A name that gets a value inside a function is local to it. The function can read outside variables, but cannot change them. To change something outside, use a list.

```auda
> c = [0]
> count() = { c[0] = c[0] + 1 }
> count()
> count()
> c
[2]
```

Functions are made only at the top, never inside a block or another function.

### Ready-made functions

| Function | What it does |
|---|---|
| `print(v)` | Shows a value |
| `len(v)` | Number of items of a list or characters of a text |
| `push(l, v)` | Adds an item to the end of a list |
| `str(v)`, `type(v)` | A value as text, and the name of its type |
| `sqrt abs floor round ln exp sin cos` | Math with one number |
| `min(a, b)`, `max(a, b)` | Math with two numbers. `pi` is ready too |
| `ieee754(x, 32)` | The bits of a number, in 32 or 64 bits |
| `memget(addr)` | Reads a memory cell |
| `memset(addr, v)` | Writes any value in any memory cell |
| `swap(addr, v)` | Writes a value and returns the old one, in a single instruction |
| `pixel(x, y, c)` | Paints a pixel, with a color from 0 to 7 |
| `key()` | Code of the key that is down, or 0 |
| `wait(ms)` | Waits from 0 to 10000 milliseconds |
| `every(n, f)` | Calls `f` every `n` instructions. `every(0, nil)` stops |
| `onkey(f)` | Calls `f` when a key is pressed. `onkey(nil)` stops |
| `gc()` | Frees what is not in use in the heap and returns the number of bytes |

### Limits

A line stops after 1,000,000 instructions or 500 lines of output. Without the hardware simulation it also stops after 3 seconds. `wait` starts both counts of instructions and time again. A mistake never breaks the machine. The line stops, the stack is emptied, and variables keep what they had.

## 3. From text to instructions

A computer does not run text. Auda changes it in stages.

```text
text → tokens → tree → names → optimizer → instructions → bytes → loading → CPU
```

Take `x = 2 * (3 + 4)`.

1. **Tokens.** The tokenizer cuts the text into pieces. Here they are `x` `=` `2` `*` `(` `3` `+` `4` `)`.
2. **Tree.** The parser finds the structure. The parentheses are gone, because the shape of the tree says what comes first.

   ```text
        x =
         │
         *
        ╱ ╲
       2   +
          ╱ ╲
         3   4
   ```
3. **Instructions.** The generator walks the tree from the bottom to the top. The operands come before the operation.

   ```text
   0  PUSH 2
   1  PUSH 3
   2  PUSH 4
   3  ADD
   4  MUL
   5  STORE x
   6  END
   ```

The **Code** tab has a button for each stage, from the text to the CPU. The number in the button is the size of what the stage made. The tree is below, and the node of the current instruction is marked. **Save image** saves the tree in SVG, PNG, JPG, WebP or PDF.

### Names and types

Before it makes the instructions, Auda decides what each name is. The **Names** stage shows a table for `main` and one for each function.

| What it is | Where it stays |
|---|---|
| global, function | Static memory, found by name when the line runs |
| argument, local | Frame of the call, at a fixed distance from FP |
| constant | Inside the code, like `pi` |
| ready-made | Part of the machine, like `print` |

Types are checked only when the line runs. In this stage the tree shows the types that are already known. In `1 + true` Auda tells that the line stops with an error if it runs.

### Optimizer

The optimizer works on the tree. It starts off. Check **Optimize the next lines** in the **Optimizer** stage to use it. It does three things.

- It calculates what has only constants. `2 * (3 + 4)` becomes `14`.
- It picks the side of a condition that never changes, like `1 < 2`.
- It removes what never runs, like what comes after a `return`.

The result of the program is the same. What would be an error stays as it is, so the error is the same. `1 / 0` is not calculated before.

### Bytes

The assembler turns each instruction into 8 bytes.

| Bytes | What they have |
|---|---|
| 0 | Operation |
| 1 | Type of the value, or number of arguments |
| 2 and 3 | Not used |
| 4 to 7 | Operand, with the most significant byte first |

A number with a fraction does not fit in the operand. It goes to a table, and the operand says its place. Texts and names are in tables too.

The assembler goes over the code twice. First it finds the address of each label. Then it fills in the jumps. A jump has the distance from the start of the code, so the code works at any address.

The machine keeps the instructions already decoded and does not read these bytes. They show how the line would be in memory.

### Loading

The line goes to the program memory, at `0x10000`. This is the entry point. Functions, texts and variables go to the static memory when their instruction runs. The **Loading** stage shows the address of each part. There is only one file, so there is no linker.

### A stack machine

Auda has no registers to name in the instructions. Each operation takes its operands from the top of the stack and leaves the result there.

| Instruction | Stack after it |
|-------------|----------------|
| `PUSH 2`    | 2              |
| `PUSH 3`    | 2 3            |
| `PUSH 4`    | 2 3 4          |
| `ADD`       | 2 7            |
| `MUL`       | 14             |
| `STORE x`   | empty          |

The Java virtual machine, WebAssembly and CPython work in this way too.

### All the instructions

| Instruction | What it does |
|---|---|
| `PUSH v`, `TEXT t` | Puts a value, or a pointer to a text of the code, on the stack |
| `POP`, `DUP` | Removes the top, or copies it |
| `LOAD x`, `STORE x` | Reads and writes a global variable |
| `LOCAL x`, `SETLOCAL x` | Reads and writes an argument or a local variable |
| `ADD SUB MUL DIV MOD POW` | Math with the two values on top |
| `EQ NE LT LE GT GE` | Comparison. Leaves `true` or `false` |
| `NEG`, `NOT`, `BOOL` | Minus, negation, and the test that a value is a bool |
| `JUMP n` | Goes to instruction `n` |
| `JUMPF n` | Takes a value. Goes to `n` if it is false |
| `AND n`, `OR n` | Jumps over the right side when the left already decides |
| `LIST n`, `INDEX`, `SETIDX` | Makes a list of `n` items, reads an item, writes an item |
| `DEF f` | Puts a function in the static memory |
| `CALL n`, `RET` | Calls with `n` arguments, and returns |
| `ENTER n` | Makes room for `n` local variables |
| `NATIVE f` | Runs a ready-made function |
| `SHOW` | Shows the top and removes it |
| `END` | End of the line |

There is no instruction for `for`, `while` or `if`. They become jumps. This is `for i = 1 to 3 { i }`.

```text
 0  PUSH 1
 1  STORE i       i = 1
 2  PUSH 3        the limit stays on the stack
 3  DUP
 4  LOAD i
 5  GE            limit >= i?
 6  JUMPF 14      if not, leave
 7  LOAD i
 8  SHOW          the body
 9  LOAD i
10  PUSH 1
11  ADD
12  STORE i       i = i + 1
13  JUMP 3
14  POP           removes the limit
15  END
```

## 4. The memory

The memory is made of cells of 8 bytes. Each one has an address, always a multiple of 8.

| Area         | From      | To        | Size  | What is in it                                  |
|--------------|-----------|-----------|-------|------------------------------------------------|
| Static       | `0x1000`  | `0x3000`  | 8 KB  | Global variables, texts of the code, functions |
| Devices      | `0x3000`  | `0x4000`  | 4 KB  | Screen, keyboard and interrupts                |
| Heap         | `0x4000`  | `0x8000`  | 16 KB | Lists and texts made while running             |
| Stack        | `0x8000`  | `0x10000` | 32 KB | Operands and function calls                    |
| Line running | `0x10000` |           |       | Instructions of the current line               |

Each area ends right before the address in **To**. The examples with addresses start with an empty memory, so type `reset` before them.

### Static

It only grows. Every new variable takes a cell. A function takes one cell of header and one for each instruction. A text takes a header with its size and the bytes, 8 in each cell. The same text in the code is kept only once.

### Stack

It grows down, from `0xFFF8` to lower addresses. A call makes a **frame**. This is the stack in the deepest moment of `fat(3)`, with `fat(n) = if n < 2 then 1 else n * fat(n - 1)`.

| Address  | What it is          | Value          |
|----------|---------------------|----------------|
| `0xFFF8` | call of fat         | → `0x1000`     |
| `0xFFF0` | argument n          | 3              |
| `0xFFE8` | return point        | main, 3        |
| `0xFFE0` | previous frame      | main           |
| `0xFFD8` | operand             | 3, waits for the `*` |
| `0xFFD0` | call of fat         | → `0x1000`     |
| `0xFFC8` | argument n          | 2              |
| `0xFFC0` | return point        | fat, 12        |
| `0xFFB8` | previous frame      | `0xFFF0`       |
| `0xFFB0` | operand             | 2, waits for the `*` |
| `0xFFA8` | call of fat         | → `0x1000`     |
| `0xFFA0` | argument n          | 1              |
| `0xFF98` | return point        | fat, 12        |
| `0xFF90` | previous frame      | `0xFFC8`       |
| `0xFF88` | operand             | 1              |
| `0xFF80` | operand             | 2              |

Each call has its own `n`. That is why recursion works. Local variables come after the previous frame. A recursion without an end fills the 32 KB.

```auda
> f(n) = f(n + 1)
> f(0)
! The stack is full.
```

### Heap

A list has two blocks. One has the size and a pointer, and the other has the items. When there is no more room, Auda makes a block of items twice as big and copies the old one. The old block stays in the memory, not in use.

```auda
> l = [1, 2, 3]
> push(l, 4)
> push(l, 5)
> gc()
32
```

The first block had room for 4 items. The fifth one made a block for 8, and `gc()` freed the 32 bytes of the old one.

The **garbage collector** starts from the globals and from the stack and follows every pointer. What it does not reach is free. It runs by itself when the heap has no room. It does not move blocks, so the free space may be split in pieces that are too small.

### Memory has no types

`memget` and `memset` reach any address. A variable is only a name for a cell.

```auda
> x = 1
> memset(0x1000, 99)
> x
99
```

`memset` can also break things. Here it writes over the `ADD` of a function.

```auda
> k(x) = x + 1
> memset(0x1018, 5)
> k(1)
! The instruction at 0x1018 was overwritten by memset.
```

Auda finds the damage only when it uses the cell. A real processor would run whatever is there, and this is how many attacks work. The exercises have one with the return point of a function.

### Bits

A number is 64 bits in IEEE 754, with 1 of sign, 11 of exponent and 52 of fraction. The **Bits** tab shows any cell, and you can change the bits of a number. `ieee754` shows them as text.

```auda
> ieee754(-2.5, 32)
"1 10000000 01000000000000000000000"
> 0.1 + 0.2
0.30000000000000004
> 0.1 + 0.2 == 0.3
false
```

0.1 has no exact form in base 2, just as 1/3 has none in base 10.

## 5. The hardware

Turn on **Hardware simulation**. Now each line runs cycle by cycle.

### Pipeline

The processor has three stages. While one instruction runs, the next is decoded and the one after is fetched. This is `1 + 2`.

```text
cycle     1234567890123456
PUSH 1    FDEEEEEE
PUSH 2     FDdddddE
ADD         FfffffDEEEE
SHOW              FDdddEE
END                FfffDdE
```

`F` is fetch, `D` is decode and `E` is execute. A small letter waits. The **Pipeline** tab draws this chart.

Execute takes one cycle for each memory access and each ALU operation. `ADD` takes 4, two to read the operands, one to add and one to write the result. The first `PUSH` takes 6 because of a cache miss.

| Register  | What it has                                      |
|-----------|--------------------------------------------------|
| `PC`      | Address of the next instruction to fetch         |
| `IR`      | Instruction in decode                            |
| `SP`      | Address of the top of the stack                  |
| `FP`      | Address of the arguments of the current function |
| `AR`      | Last memory address                              |
| `A`, `B`  | Inputs of the ALU                                |
| `R`       | Result of the ALU or value that came from memory |

### Branch prediction

A jump is a problem for the pipeline. The processor fetches the next instruction before it knows which one it is. So it bets. A wrong bet throws away what was fetched.

Each `if`, loop, `and` and `or` has a counter from 0 to 3. With 2 or 3 it bets on the jump. Each result moves the counter by one. `for i = 1 to 10 { }` takes 231 cycles with the predictor and 251 without it.

### Cache

The RAM is slow. The cache keeps copies of the last lines used. It starts with 8 lines of 8 cells, with one possible place for each line.

```text
place = (address / bytes of a line) % number of sets
```

- **Hit.** The cell is there. It takes 1 cycle.
- **Miss.** The whole line comes from the RAM. With 8 cells it takes 1 cycle to miss and 4 to bring the line.
- **Write back.** A write changes only the cache. The line goes to the RAM when it leaves, and that takes 4 more cycles.
- **Ways.** With 2 ways, a line has two possible places. The one used longest ago leaves.

Lines of 4 cells take 3 cycles and lines of 16 take 6. Instructions have their own path, and the devices are never copied.

### Virtual memory

Turn it on in the **Pages** tab. The memory is cut into pages of 1024 bytes, and only 6 fit in the RAM.

```text
page = address / 1024        offset = address % 1024
```

The **TLB** keeps the last 4 translations. A page that is not in it costs 2 cycles to look up. A page out of the RAM is a **page fault** and costs 6 more. `x = 1` takes 16 cycles without virtual memory and 32 with it, because the stack and the static memory are each a page fault.

### Devices

Devices are memory addresses. To paint is to write, and to read the keyboard is to read.

| Address            | What it is                                                         |
|--------------------|--------------------------------------------------------------------|
| `0x3000` to `0x37F8` | 256 pixels, row by row                                           |
| `0x3800`           | Code of the key that is down                                       |
| `0x3808`           | Instructions between two clock interrupts                          |
| `0x3810`           | Function of the clock interrupt                                    |
| `0x3818`           | Function of the key interrupt                                      |
| `0x3820` to `0x3FF8` | Free. The lock of the two cores uses `0x3F00`                    |

Pixel `(x, y)` is at `0x3000 + 8 * (16 * y + x)`.

```auda
> pixel(8, 8, 2)
> memget(0x3000 + 8 * (16 * 8 + 8))
2
```

### Interrupts

`key()` asks if there is a key. That is polling. An **interrupt** is the other way around. The device calls the program. The processor saves where it is, runs the function and comes back. A quick tap waits for its function, so `key()` still has the code of the key there.

```auda
> c = [0]
> tick() = { c[0] = c[0] + 1 }
> every(100, tick)
> for i = 1 to 100 { }
> every(0, nil)
> c
[9]
```

The loop has about 900 instructions, so the clock calls `tick` 9 times. One interrupt does not stop another. A function that fails has its interrupt turned off.

### Two cores

The **Cores** tab runs two programs on the same memory. Each core has its own cache and half of the stack. A line may be in both caches while they only read. Before a core writes, the other loses its copy. If the copy was changed, it goes to the RAM first.

| Example       | What happens                                                                      |
|---------------|-----------------------------------------------------------------------------------|
| Race condition | Each core adds 1 ten times. The total is 10, not 20, because both read `n` before either writes it |
| With a lock   | `swap` reads and writes in one instruction. Only one core gets in. The total is 20 |
| False sharing | Each core uses its own item, but both are in the same cache line. The line goes back and forth |

## 6. Exercises

Type `reset` before each one. The numbers are for the settings Auda starts with, a cache of 8 lines, 8 cells and 1 way, with no virtual memory. Cycles are in the **Hardware** tab.

**1. The order of the operations.** Turn on step by step. Run `2 + 3 * 4` and then `(2 + 3) * 4`. Both have 7 instructions. Which ones change places?

**2. Pointers.** Run `a = [1, 2]; b = a; c = [1, 2]`. Look at the static memory. Which variables have the same value? Predict `a == b` and `a == c`.

**3. The stack of a recursion.** Make `fib(n) = if n < 2 then n else fib(n - 1) + fib(n - 2)`. Run `fib(5)` step by step and watch the frames. Then compare the peak of the stack in `fib(5)` and `fib(10)`. It grows little. What grows a lot?

**4. Garbage.** Run `t = ""` and `for i = 1 to 20 { t = t + "a" }`. Look at the heap and count the texts that are not in use. Run `gc()`. Where did they come from?

**5. The return point.** A function can destroy its own frame.

```auda
> f(n) = { memset(0xFFF0, 42); return n }
> f(1)
42
> g(n) = { memset(0xFFE8, 1); return n }
> g(1)
! The memory at 0xFFE8 is corrupted.
```

Use the table of the stack in part 4 to find what each `memset` wrote over. Why does the first one return 42?

**6. Floating point.** Run `x = 1`. Select its address and change bits in the **Bits** tab until you get 2, 0.5 and -1. Then show why `0.5 + 0.25 == 0.75` is true and `0.1 + 0.2 == 0.3` is false.

**7. A mean branch.** Run these with the hardware simulation and look at the predictor.

| Line                                             | Bets that were right |
|--------------------------------------------------|----------------------|
| `for i = 1 to 40 { if i > 20 { } else { } }`     | 77 of 81             |
| `for i = 1 to 40 { if i % 4 == 0 { } else { } }` | 69 of 81             |
| `for i = 1 to 40 { if i % 2 == 0 { } else { } }` | 40 of 81             |

In the last one, the `if` changes sides on every turn. Follow its counter and explain why it misses all 40 times.

**8. The cost of a miss.** Run `l = []; for i = 1 to 128 { push(l, i) }; s = 0` without the hardware. Turn it on and run the lines below. Try 1 and 4 ways in the **Cache** tab. Turn the simulation off and on before each line, so the cache starts empty.

| Line                                                           | 1 way       | 4 ways     |
|----------------------------------------------------------------|-------------|------------|
| `for i = 0 to 63 { s = s + l[i] }`                             | 160 misses  | 12 misses  |
| `for r = 0 to 7 { for c = 0 to 15 { s = s + l[r * 16 + c] } }` | 318 misses  | 20 misses  |
| `for c = 0 to 15 { for r = 0 to 7 { s = s + l[r * 16 + c] } }` | 402 misses  | 131 misses |

The last two add the same 128 numbers. One goes by rows and the other by columns. Why is the order so important? And why does one way miss so much in all of them?

**9. The TLB.** Turn on virtual memory and run `for i = 1 to 10 { }`. It takes 247 cycles against 231. Why only 16 more, if there are 170 memory accesses?

**10. The adder.** In the **ALU** tab, add 1 to 255. Follow the carry. Then subtract and see how B inverted and a carry of 1 make a subtraction.

**11. Race condition.** In the **Cores** tab, run the race with the speed at 1 per second. Find the moment when both cores have the same `n`.

**12. False sharing.** In the **Cores** tab, write this in **First**.

```text
l = [0, 0, 0, 0, 0, 0, 0, 0, 0]
inc(at) = { for i = 1 to 20 { l[at] = l[at] + 1 } }
```

Run `inc(0)` in core 1. Run `inc(1)` in core 2, and then `inc(8)`. The two programs do the same work, but the first pair ends in cycle 1997 and the second in cycle 1773. How far apart must two items be to leave the same line?

**13. Keyboard.** Run this, select the screen in the **Screen** tab and press keys. Space ends it.

```auda
> p = [0]
> move() = {
…   pixel(p[0], 8, 0)
…   p[0] = (p[0] + 1) % 16
…   pixel(p[0], 8, 2)
… }
> onkey(move)
```

```text
while key() != 32 { wait(20) }
```

Change `move` so that the arrows choose the direction. The codes are 37 for left and 39 for right.

**14. The snake.** Run `load snake` and read its code. Find where the game looks at the pixels to know what the snake hit. Then make the snake go through the walls instead of dying. You only need to change `ahead`. Paste the new one after **Stop**, run `play()` and select the screen.

## 7. Where it differs from a real computer

- A cell keeps the type of its value. A real memory has only bits, and the program decides what they mean.
- Every ALU operation takes 1 cycle. In a real processor a division takes many more than an addition.
- The garbage collector counts as 1 cycle.
- There are 3 stages. Processors of today have 10 to 20, run many instructions at once and change their order.
- There is one level of cache. Computers usually have three.
- The RAM is 4 cycles away. In a real computer it is hundreds.
- Virtual memory only counts the time. Values do not move.
- Instructions never miss a cache. They have their own path, always ready.

## 8. The code

Plain JavaScript modules, with no libraries and no build.

| File | What it does |
|---|---|
| [compiler.js](compiler.js) | Tokenizer, parser and instruction generator |
| [machine.js](machine.js) | Memory, instructions, garbage collector, devices and interrupts |
| [cpu.js](cpu.js) | Pipeline. Turns the work of each instruction into cycles |
| [cache.js](cache.js) | Data cache and the rules for two cores |
| [predictor.js](predictor.js) | Branch predictor |
| [mmu.js](mmu.js) | Pages, frames and TLB |
| [timeline.js](timeline.js) | Back one cycle |
| [state.js](state.js) | Saves and loads the machine as JSON |
| [ui.js](ui.js) | Console, memory tables and buttons |
| [apps.js](apps.js) | Programs of `load apps` |
| [tabs.js](tabs.js), [menu.js](menu.js), [dom.js](dom.js) | Tabs, the menu of apps, and helpers to make elements |
| [hardware.js](hardware.js), [chart.js](chart.js), [source.js](source.js), [tree.js](tree.js) | Hardware, Pipeline and Code tabs, and the tree |
| [nodes.js](nodes.js) | Common functions to walk the tree |
| [names.js](names.js) | Names, scopes and known types |
| [optimizer.js](optimizer.js) | Optimizer of the tree |
| [assembler.js](assembler.js) | Instructions to bytes |
| [picture.js](picture.js) | Image of the tree in each format |
| [bits.js](bits.js), [adder.js](adder.js), [caches.js](caches.js) | Bits, ALU and Cache tabs |
| [pages.js](pages.js), [devices.js](devices.js), [cores.js](cores.js) | Pages, Screen and Cores tabs |

The HTML is in [`_includes/auda.html`](../../../_includes/auda.html), the style in [`home.css`](../../css/pages/home.css) and the texts in [`i18n.yml`](../../../_data/i18n.yml).

Read in this order. `compiler.js` and `machine.js` are the whole language. `cpu.js` and `cache.js` add time to it. The other files show what these four do.

Three ideas explain most of the code.

- **The machine does not know the hardware.** It runs one instruction in `step()`. When `trace` is a list, it writes there each memory access and each ALU operation. The processor reads the list and gives a cycle to each item.
- **Going back is running again.** The timeline keeps copies of the world from time to time. To go back one cycle it takes the copy before it and repeats the cycles, with the same keys.
- **The saved file has source code, not instructions.** Loading compiles it again and checks every pointer, so a file changed by hand cannot leave the machine in an impossible state.

The machine works without the screen. Open the console of the browser on the site and try this.

```js
const { Machine } = await import('/assets/js/auda/machine.js');
const m = new Machine();
m.load('for i = 1 to 3 { i * i }');
m.run();
m.output;    // ['1', '4', '9']
```

## License

[BSD-2-Clause](../../LICENSE).
