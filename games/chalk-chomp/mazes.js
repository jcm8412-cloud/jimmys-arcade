/* Chalk Chomp's mazes, played in this order and then looped.
   To add one, add an object to the list. Every row must be the same width. Characters:
     #  wall             .  small dot          o  big dot (4 per maze)
     (space) path with no dot                  P  where Chomper starts
     S  a dot, and the spot where snacks appear (near the middle)
     D  inside the Dust Bunnies' den           -  the den's door (the tile above it must be path)
   A path tile on the left edge with another on the right edge of the same row is a tunnel: walking
   off one side comes out of the other. Paths should have no dead ends, so there's always a way out.
   look: "blocks" fills the walls like colorful toy blocks; "hedge" fills them like leafy bushes. */
window.CHOMP = window.CHOMP || {};

CHOMP.MAZES = [
  {
    id: "playroom",
    name: "The Playroom",
    look: "blocks",
    line: "#9fd3e8",
    rows: [
      "###############",
      "#.............#",
      "#o##.#####.##o#",
      "#.##.#####.##.#",
      "#.............#",
      "#.##.##.##.##.#",
      "#.##.......##.#",
      "#....##-##....#",
      "#.##.#DDD#.##.#",
      "#.##.#####.##.#",
      "#.##...S...##.#",
      "#....##.##....#",
      "#.##.##.##.##.#",
      "#o##...P...##o#",
      "#.##.#####.##.#",
      "#.............#",
      "###############"
    ]
  },
  {
    id: "backyard",
    name: "The Backyard",
    look: "hedge",
    line: "#b8e986",
    rows: [
      "#################",
      "#...#.......#...#",
      "#.#.#.#####.#.#.#",
      "#o#...#...#...#o#",
      "#.#.###.#.###.#.#",
      "#...#.......#...#",
      "###.#.#####.#.###",
      "#...............#",
      "#.###.##-##.###.#",
      " ...#.#DDD#.#... ",
      "#.#.#.#####.#.#.#",
      "#.#.....S.....#.#",
      "#.#.###.#.###.#.#",
      "#...#...#...#...#",
      "###.#.#.#.#.#.###",
      "#.....#...#.....#",
      "#o###.#####.###o#",
      "#.......P.......#",
      "#################"
    ]
  }
];
