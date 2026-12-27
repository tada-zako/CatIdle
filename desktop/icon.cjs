// BGRA pixels shared by the tray and Windows executable.
const sprite = [
  '................',
  '.##..........##.',
  '.#p#........#p#.',
  '.#pp########pp#.',
  '.#ppbbbbbbbwpp#.',
  '.#bbbllbbbwwwb#.',
  '#bbblllllbbwbbb#',
  '#bbblbllblbbbbb#',
  '#bb###bbbb###bb#',
  '#b#wrr#bb#wgg#b#',
  '#bbrrrbbbbgggbb#',
  '#bpbbbbbbbbbbpb#',
  '.#bbb#b##b#bbb#.',
  '..#bbb#bb#bbb#..',
  '...##bbbbbb##...',
  '.....######.....',
]
const colors = {
  '#': '281637',
  b: '9997eb',
  p: 'ffd2dd',
  l: 'e9c0ff',
  r: 'ff638b',
  g: 'ffcb51',
  w: 'ffffee',
}
module.exports = function bitmap(size) {
  const buf = Buffer.alloc(size * size * 4)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const rgb = colors[sprite[Math.floor((y * 16) / size)][Math.floor((x * 16) / size)]]
      if (rgb) buf.writeUInt32LE(parseInt(rgb, 16) + 0xff000000, (x + y * size) * 4)
    }
  return buf
}
