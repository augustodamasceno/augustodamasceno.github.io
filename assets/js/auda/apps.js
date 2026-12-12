/*
  Auda Apps

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Auda apps: programs ready to load, from the simplest to the most complex.
   `t` has the texts of the language of the page. `screen` is true when the program draws on the screen, and `keys` when it reads the keyboard. */
export const APPS = [
  { name: 'hello', code: (t) => `# ${t.hello}
print("${t.hi}")
a = 6
b = 7
print(a * b)` },

  { name: 'table', code: (t) => `# ${t.table}
n = 7
for i = 1 to 10 {
  print(str(n) + " x " + str(i) + " = " + str(n * i))
}` },

  { name: 'fizzbuzz', code: (t) => `# ${t.fizzbuzz}
for i = 1 to 15 {
  if i % 15 == 0 { print("FizzBuzz") }
  else if i % 3 == 0 { print("Fizz") }
  else if i % 5 == 0 { print("Buzz") }
  else { print(i) }
}` },

  { name: 'fibonacci', code: (t) => `# ${t.fibonacci}
f = [0, 1]
for i = 2 to 20 { push(f, f[i - 1] + f[i - 2]) }
print(f)` },

  { name: 'factorial', code: (t) => `# ${t.factorial}
factorial(n) = if n < 2 then 1 else n * factorial(n - 1)
for i = 1 to 10 { print(factorial(i)) }` },

  { name: 'primes', code: (t) => `# ${t.primes}
prime = []
for i = 0 to 100 { push(prime, i > 1) }
for i = 2 to 10 {
  if prime[i] {
    j = i * i
    while j <= 100 {
      prime[j] = false
      j = j + i
    }
  }
}
found = []
for i = 0 to 100 { if prime[i] { push(found, i) } }
print(found)` },

  { name: 'sort', code: (t) => `# ${t.sort}
l = [42, 7, 19, 3, 88, 25, 1, 64]
print(l)
sort(l) = {
  for i = 1 to len(l) - 1 {
    for j = 0 to len(l) - 1 - i {
      if l[j] > l[j + 1] {
        old = l[j]
        l[j] = l[j + 1]
        l[j + 1] = old
      }
    }
  }
}
sort(l)
print(l)` },

  { name: 'hanoi', code: (t) => `# ${t.hanoi}
moves = [0]
hanoi(n, from, over, dest) = {
  if n > 0 {
    hanoi(n - 1, from, dest, over)
    moves[0] = moves[0] + 1
    print("${t.disk} " + str(n) + ": " + from + " > " + dest)
    hanoi(n - 1, over, from, dest)
  }
}
hanoi(4, "A", "B", "C")
print(moves[0])` },

  { name: 'colors', screen: true, code: (t) => `# ${t.colors}
for y = 0 to 15 {
  for x = 0 to 15 {
    pixel(x, y, (floor(x / 2) + floor(y / 2)) % 8)
  }
}` },

  { name: 'timer', screen: true, code: (t) => `# ${t.timer}
n = [0]
tick() = {
  if n[0] < 256 { memset(0x3000 + 8 * n[0], 3) }
  n[0] = n[0] + 1
}
every(500, tick)
for i = 1 to 10000 {
  if i % 50 == 0 { wait(20) }
}
every(0, nil)
print(n[0])` },

  { name: 'ball', screen: true, code: (t) => `# ${t.ball}
x = 3
y = 8
dx = 1
dy = 1
for i = 1 to 300 {
  pixel(x, y, 0)
  if x + dx < 0 or x + dx > 15 { dx = -dx }
  if y + dy < 0 or y + dy > 15 { dy = -dy }
  x = x + dx
  y = y + dy
  pixel(x, y, 2)
  wait(60)
}` },

  { name: 'life', screen: true, code: (t) => `# ${t.life}
now = []
later = []
for i = 1 to 256 {
  push(now, 0)
  push(later, 0)
}
at(x, y) = now[16 * (y % 16) + x % 16]
near(x, y) = at(x - 1, y - 1) + at(x, y - 1) + at(x + 1, y - 1) + at(x - 1, y) + at(x + 1, y) + at(x - 1, y + 1) + at(x, y + 1) + at(x + 1, y + 1)
put(x, y) = { now[16 * y + x] = 1 }
# ${t.life_start}
put(8, 6)
put(9, 6)
put(7, 7)
put(8, 7)
put(8, 8)
for turn = 1 to 150 {
  for y = 0 to 15 {
    for x = 0 to 15 {
      pixel(x, y, 4 * at(x, y))
      n = near(x, y)
      later[16 * y + x] = if n == 3 or n == 2 and at(x, y) == 1 then 1 else 0
    }
  }
  old = now
  now = later
  later = old
  wait(100)
}` },

  { name: 'snake', screen: true, keys: true, code: (t) => `# ${t.snake}
screen = 0x3000
body = []              # ${t.snake_body}
for i = 1 to 256 { push(body, 0) }
way = [1, 1]           # ${t.snake_way}
start = [false]
seed = [1]

see(p) = memget(screen + 8 * p)
paint(p, color) = memset(screen + 8 * p, color)

# ${t.snake_dice}
dice(n) = {
  seed[0] = (seed[0] * 75 + 74) % 65537
  return seed[0] % n
}
food() = {
  p = dice(256)
  while see(p) != 0 { p = (p + 1) % 256 }
  paint(p, 3)
}

# ${t.snake_turn}
turn() = {
  k = key()
  move = 0
  if k == 37 { move = -1 }
  if k == 38 { move = -16 }
  if k == 39 { move = 1 }
  if k == 40 { move = 16 }
  if move != 0 and move != -way[0] { way[1] = move }
  if k == 32 { start[0] = true }
}

# ${t.snake_ahead}
ahead(p, move) = {
  if move == 1 and p % 16 == 15 { return -1 }
  if move == -1 and p % 16 == 0 { return -1 }
  p = p + move
  if p < 0 or p > 255 { return -1 }
  return p
}

play() = {
  for p = 0 to 255 { paint(p, 0) }
  for i = 0 to 2 {
    body[i] = 130 + i
    paint(130 + i, 4)
  }
  head = 2
  tail = 0
  size = 3
  way[0] = 1
  way[1] = 1
  food()
  while true {
    for i = 1 to max(4, 9 - floor(size / 6)) { wait(20) }
    way[0] = way[1]
    p = ahead(body[head], way[0])
    ate = p >= 0 and see(max(p, 0)) == 3
    if not ate {
      paint(body[tail], 0)
      tail = (tail + 1) % 256
    }
    if p < 0 { break }
    if see(p) == 4 { break }
    paint(body[head], 4)
    paint(p, 1)
    head = (head + 1) % 256
    body[head] = p
    if ate {
      size = size + 1
      if size < 256 { food() }
    }
  }
  # ${t.snake_over}
  for i = 0 to 255 { if see(i) == 4 or see(i) == 1 { paint(i, 5) } }
  return size - 3
}

onkey(turn)
print("${t.snake_begin}")
while true {
  while not start[0] {
    seed[0] = (seed[0] + 1) % 65536
    wait(20)
  }
  points = play()
  start[0] = false
  print("${t.snake_points} " + str(points) + ". ${t.snake_again}")
}` },
];
